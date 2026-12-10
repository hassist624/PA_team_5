/**
 * A사이트·B사이트가 공유하는 localStorage 저장소
 * 같은 출처(권장: 로컬 서버 http://localhost)에서 storage 이벤트 + BroadcastChannel로 실시간 교류
 */

const STORAGE_KEY = "pa-mvp-shared-v2";
const SYNC_CHANNEL = "pa-mvp-sync";

function getDefaultState() {
  return {
    demands: JSON.parse(JSON.stringify(SEED_DEMANDS)).map(normalizeDemandSeed),
    decisions: JSON.parse(JSON.stringify(SEED_DECISIONS)).map(function (d) {
      return Object.assign({}, d, { status: normalizeStatus(d.status) });
    }),
    feedbacks: [],
    feedbackSeq: 0,
    extraOpinions: JSON.parse(JSON.stringify(SEED_EXTRA_OPINIONS)).map(
      normalizeExtraOpinionSeed
    ),
    extraOpinionSeq: SEED_EXTRA_OPINIONS.length,
    demandSeq: SEED_DEMANDS.length,
    decisionSeq: SEED_DECISIONS.length,
    archivedMetrics: { total: 0, reviewed: 0, improved: 0 },
    updatedAt: Date.now(),
    lastActor: "system",
  };
}

function normalizeDemandSeed(d) {
  return {
    id: d.id,
    grade: d.grade,
    career: d.career,
    subject: d.subject,
    reason: d.reason,
    authorName: d.authorName || "시드 데이터",
    schoolId: d.schoolId || "",
    accountHash: d.accountHash || null,
    createdAt: d.createdAt,
  };
}

function normalizeExtraOpinionSeed(o) {
  var copy = Object.assign({}, o);
  delete copy.anonId;
  if (!copy.authorName) copy.authorName = "시드 데이터";
  if (copy.schoolId == null) copy.schoolId = "";
  return copy;
}

function migrateState(parsed) {
  if (!parsed.demands || !parsed.decisions) return getDefaultState();
  parsed.decisions = parsed.decisions.map(function (d) {
    return Object.assign({}, d, { status: normalizeStatus(d.status) });
  });
  parsed.demands = parsed.demands.map(function (d) {
    var copy = Object.assign({}, d);
    if (copy.studentKey) delete copy.studentKey;
    if (!copy.authorName) {
      if (copy.accountHash && typeof findUserByAccountHash === "function") {
        var u = findUserByAccountHash(copy.accountHash);
        if (u) {
          copy.authorName = u.name;
          copy.schoolId = copy.schoolId || u.schoolId;
        }
      }
      if (!copy.authorName) {
        copy.authorName = "시드 데이터";
      }
    }
    if (copy.schoolId == null) copy.schoolId = "";
    delete copy.anonId;
    return copy;
  });
  if (!parsed.feedbacks) parsed.feedbacks = [];
  if (!parsed.feedbackSeq) parsed.feedbackSeq = parsed.feedbacks.length;
  if (!parsed.extraOpinions) parsed.extraOpinions = [];
  parsed.extraOpinions = parsed.extraOpinions.map(function (o) {
    var copy = Object.assign({}, o);
    if (!copy.authorName) {
      if (copy.accountHash && typeof findUserByAccountHash === "function") {
        var u = findUserByAccountHash(copy.accountHash);
        if (u) {
          copy.authorName = u.name;
          copy.schoolId = copy.schoolId || u.schoolId;
        }
      }
      if (!copy.authorName) {
        copy.authorName = "시드 데이터";
      }
    }
    if (copy.schoolId == null) copy.schoolId = "";
    delete copy.anonId;
    return copy;
  });
  if (!parsed.extraOpinionSeq) {
    parsed.extraOpinionSeq = parsed.extraOpinions.length;
  }
  if (!parsed.demandSeq) parsed.demandSeq = parsed.demands.length;
  if (!parsed.decisionSeq) parsed.decisionSeq = parsed.decisions.length;
  if (!parsed.archivedMetrics || typeof parsed.archivedMetrics !== "object") {
    parsed.archivedMetrics = { total: 0, reviewed: 0, improved: 0 };
  } else {
    parsed.archivedMetrics = {
      total: Number(parsed.archivedMetrics.total) || 0,
      reviewed: Number(parsed.archivedMetrics.reviewed) || 0,
      improved: Number(parsed.archivedMetrics.improved) || 0,
    };
  }
  delete parsed.sessionKey;
  delete parsed.lastSubmitFingerprint;
  return parsed;
}

function loadState() {
  try {
    var legacy = localStorage.getItem("pa-mvp-v1");
    var raw = localStorage.getItem(STORAGE_KEY);
    if (!raw && legacy) {
      var migrated = migrateState(JSON.parse(legacy));
      migrated.updatedAt = Date.now();
      migrated.lastActor = "migrate";
      saveState(migrated, "migrate");
      localStorage.removeItem("pa-mvp-v1");
      return migrated;
    }
    if (!raw) {
      var state = getDefaultState();
      saveState(state, "system");
      return state;
    }
    return migrateState(JSON.parse(raw));
  } catch (e) {
    return getDefaultState();
  }
}

function saveState(state, actor) {
  state.updatedAt = Date.now();
  state.lastActor = actor || state.lastActor || "unknown";
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  broadcastSync(state);
}

function resetState(actor) {
  localStorage.removeItem(STORAGE_KEY);
  var state = getDefaultState();
  saveState(state, actor || "reset");
  return state;
}

function nextDemandId(state) {
  state.demandSeq += 1;
  return "DEM-" + String(state.demandSeq).padStart(3, "0");
}

function nextDecisionId(state) {
  state.decisionSeq += 1;
  return "DEC-" + String(state.decisionSeq).padStart(3, "0");
}

function broadcastSync(state) {
  try {
    if (typeof BroadcastChannel === "undefined") return;
    if (!broadcastSync._ch) {
      broadcastSync._ch = new BroadcastChannel(SYNC_CHANNEL);
    }
    broadcastSync._ch.postMessage({
      type: "STATE_UPDATED",
      updatedAt: state.updatedAt,
      lastActor: state.lastActor,
      demandCount: state.demands.length,
      decisionCount: state.decisions.length,
      feedbackCount: (state.feedbacks || []).length,
      extraOpinionCount: (state.extraOpinions || []).length,
    });
  } catch (e) {
    /* ignore */
  }
}

function subscribeSharedState(onChange) {
  function reloadFromStorage() {
    onChange(loadState(), "storage");
  }

  window.addEventListener("storage", function (e) {
    if (e.key === STORAGE_KEY) reloadFromStorage();
  });

  try {
    if (typeof BroadcastChannel !== "undefined") {
      var ch = new BroadcastChannel(SYNC_CHANNEL);
      ch.onmessage = function () {
        reloadFromStorage();
      };
    }
  } catch (e) {
    /* ignore */
  }

  window.addEventListener("focus", reloadFromStorage);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") reloadFromStorage();
  });
}

function formatSyncTime(ts) {
  if (!ts) return "-";
  var d = new Date(ts);
  return (
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0") +
    " " +
    String(d.getHours()).padStart(2, "0") +
    ":" +
    String(d.getMinutes()).padStart(2, "0") +
    ":" +
    String(d.getSeconds()).padStart(2, "0")
  );
}

function isSharedOriginReady() {
  return location.protocol === "http:" || location.protocol === "https:";
}

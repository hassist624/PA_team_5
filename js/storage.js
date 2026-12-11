/**
 * 학생·교수·관리자 화면이 공유하는 Supabase 저장소
 * public.demands, public.decisions, public.extra_opinions
 * 누적 이행률은 public.archived_metrics(id = default)와 맞추고,
 * localStorage는 조회 실패 때 쓰는 보조 캐시입니다.
 */

const ARCHIVED_KEY = "pa-mvp-archived-metrics";
const SYNC_CHANNEL = "pa-mvp-sync";

var memoryState = null;
var snapshotState = null;
var memoryStamp = "";
var stateEpoch = 0;
var ignoreRemoteUntil = 0;
var selfBroadcast = 0;

function emptyArchivedMetrics() {
  return { total: 0, reviewed: 0, improved: 0 };
}

function normalizeArchivedMetrics(metrics) {
  var source = metrics || {};
  return {
    total: Number(source.total) || 0,
    reviewed: Number(source.reviewed) || 0,
    improved: Number(source.improved) || 0,
  };
}

function loadArchivedMetrics() {
  try {
    var raw = localStorage.getItem(ARCHIVED_KEY);
    if (!raw) return emptyArchivedMetrics();
    return normalizeArchivedMetrics(JSON.parse(raw));
  } catch (e) {
    return emptyArchivedMetrics();
  }
}

function saveArchivedMetrics(metrics) {
  localStorage.setItem(
    ARCHIVED_KEY,
    JSON.stringify(normalizeArchivedMetrics(metrics))
  );
}

function archivedMetricsChanged(before, after) {
  var prev = normalizeArchivedMetrics(before);
  var next = normalizeArchivedMetrics(after);
  return (
    prev.total !== next.total ||
    prev.reviewed !== next.reviewed ||
    prev.improved !== next.improved
  );
}

async function fetchArchivedMetrics() {
  var res = await getSupabase()
    .from("archived_metrics")
    .select("total, reviewed, improved")
    .eq("id", "default")
    .maybeSingle();
  if (res.error) throw res.error;
  if (!res.data) return emptyArchivedMetrics();
  return normalizeArchivedMetrics(res.data);
}

async function upsertArchivedMetrics(metrics) {
  var normalized = normalizeArchivedMetrics(metrics);
  saveArchivedMetrics(normalized);
  var res = await getSupabase()
    .from("archived_metrics")
    .upsert(
      {
        id: "default",
        total: normalized.total,
        reviewed: normalized.reviewed,
        improved: normalized.improved,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );
  if (res.error) throw res.error;
  return normalized;
}

function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

function isSeedAuthor(name) {
  return String(name || "").trim() === "시드 데이터";
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    String(value || "")
  );
}

function maxSeq(rows, prefix) {
  var max = 0;
  (rows || []).forEach(function (row) {
    var matched = String(row.id || "").match(
      new RegExp("^" + prefix + "(\\d+)$")
    );
    if (matched) max = Math.max(max, Number(matched[1]));
  });
  return max;
}

function bumpNumericId(id) {
  var matched = String(id || "").match(/^(.*?)(\d+)$/);
  if (!matched) return String(id || "ROW") + "-2";
  var digits = matched[2];
  var next = String(Number(digits) + 1).padStart(digits.length, "0");
  return matched[1] + next;
}

function syncSeqFromId(state, seqKey, id) {
  var matched = String(id || "").match(/(\d+)$/);
  if (!matched) return;
  var number = Number(matched[1]);
  if (number > (state[seqKey] || 0)) state[seqKey] = number;
}

function toTimestamptz(value) {
  if (!value) return new Date().toISOString();
  var text = String(value);
  if (/[zZ]$|[+-]\d\d:?\d\d$/.test(text)) return text;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(text)) {
    return text + "Z";
  }
  var parsed = new Date(text);
  if (isNaN(parsed.getTime())) return new Date().toISOString();
  return parsed.toISOString();
}

function contentStamp(state) {
  return JSON.stringify({
    demands: state.demands || [],
    decisions: state.decisions || [],
    extraOpinions: state.extraOpinions || [],
    archivedMetrics: normalizeArchivedMetrics(state.archivedMetrics),
  });
}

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
    archivedMetrics: emptyArchivedMetrics(),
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
    ownerId: d.ownerId || null,
    createdAt: d.createdAt,
    cancelled: !!d.cancelled,
    cancelledAt: d.cancelledAt || null,
    manualClusterId: d.manualClusterId || null,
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
        var user = findUserByAccountHash(copy.accountHash);
        if (user) {
          copy.authorName = user.name;
          copy.schoolId = copy.schoolId || user.schoolId;
        }
      }
      if (!copy.authorName) copy.authorName = "시드 데이터";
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
        var user = findUserByAccountHash(copy.accountHash);
        if (user) {
          copy.authorName = user.name;
          copy.schoolId = copy.schoolId || user.schoolId;
        }
      }
      if (!copy.authorName) copy.authorName = "시드 데이터";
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
  parsed.archivedMetrics = normalizeArchivedMetrics(parsed.archivedMetrics);
  delete parsed.sessionKey;
  delete parsed.lastSubmitFingerprint;
  return parsed;
}

function demandFromRow(row) {
  var authorName = row.author_name || "시드 데이터";
  var ownerId = row.owner_id || null;
  return {
    id: row.id,
    grade: row.grade,
    career: row.career,
    subject: row.subject,
    reason: row.reason,
    authorName: authorName,
    schoolId: row.school_id || "",
    ownerId: ownerId,
    accountHash: isSeedAuthor(authorName) ? "SEED" : ownerId,
    createdAt: row.created_at,
    cancelled: !!row.cancelled,
    cancelledAt: row.cancelled_at || null,
    manualClusterId: row.manual_cluster_id || null,
  };
}

function decisionFromRow(row) {
  return {
    id: row.id,
    clusterId: row.cluster_id,
    demandId: row.demand_id || null,
    status: normalizeStatus(row.status),
    reasonCode: row.reason_code,
    reasonText: row.reason_text,
    substituteCourseId: row.substitute_course_id || null,
    updatedAt: row.updated_at,
  };
}

function opinionFromRow(row) {
  var authorName = row.author_name || "시드 데이터";
  var ownerId = row.owner_id || null;
  return {
    id: row.id,
    clusterId: row.cluster_id,
    decisionId: row.decision_id || null,
    ownerId: ownerId,
    accountHash: isSeedAuthor(authorName) ? "SEED" : ownerId,
    authorName: authorName,
    schoolId: row.school_id || "",
    content: row.content,
    createdAt: row.created_at,
    professorConfirmed: !!row.professor_confirmed,
    confirmedAt: row.confirmed_at || null,
    professorReply: row.professor_reply || "",
    repliedAt: row.replied_at || null,
  };
}

function demandInsertPayload(demand, preserveOwner) {
  var payload = {
    id: demand.id,
    grade: Number(demand.grade),
    career: demand.career,
    subject: demand.subject,
    reason: demand.reason,
    author_name: demand.authorName || "시드 데이터",
    school_id: demand.schoolId || "",
    created_at: toTimestamptz(demand.createdAt),
    cancelled: !!demand.cancelled,
    cancelled_at: demand.cancelledAt ? toTimestamptz(demand.cancelledAt) : null,
    manual_cluster_id: demand.manualClusterId || null,
  };
  if (preserveOwner && isUuid(demand.ownerId)) payload.owner_id = demand.ownerId;
  return payload;
}

function demandUpdatePayload(demand) {
  return {
    grade: Number(demand.grade),
    career: demand.career,
    subject: demand.subject,
    reason: demand.reason,
    author_name: demand.authorName || "",
    school_id: demand.schoolId || "",
    cancelled: !!demand.cancelled,
    cancelled_at: demand.cancelledAt ? toTimestamptz(demand.cancelledAt) : null,
    manual_cluster_id: demand.manualClusterId || null,
  };
}

function demandSignature(demand) {
  return JSON.stringify(demandUpdatePayload(demand));
}

function decisionWritePayload(decision) {
  return {
    id: decision.id,
    cluster_id: decision.clusterId,
    demand_id: decision.demandId || null,
    status: normalizeStatus(decision.status),
    reason_code: decision.reasonCode,
    reason_text: decision.reasonText,
    substitute_course_id: decision.substituteCourseId || null,
    updated_at: toTimestamptz(decision.updatedAt),
  };
}

function decisionSignature(decision) {
  var payload = decisionWritePayload(decision);
  delete payload.id;
  return JSON.stringify(payload);
}

function opinionInsertPayload(opinion, preserveOwner) {
  var payload = {
    id: opinion.id,
    cluster_id: opinion.clusterId,
    decision_id: opinion.decisionId || null,
    author_name: opinion.authorName || "시드 데이터",
    school_id: opinion.schoolId || "",
    content: opinion.content,
    created_at: toTimestamptz(opinion.createdAt),
    professor_confirmed: !!opinion.professorConfirmed,
    confirmed_at: opinion.confirmedAt ? toTimestamptz(opinion.confirmedAt) : null,
    professor_reply: opinion.professorReply || "",
    replied_at: opinion.repliedAt ? toTimestamptz(opinion.repliedAt) : null,
  };
  if (preserveOwner && isUuid(opinion.ownerId)) payload.owner_id = opinion.ownerId;
  return payload;
}

function opinionUpdatePayload(opinion) {
  return {
    cluster_id: opinion.clusterId,
    decision_id: opinion.decisionId || null,
    author_name: opinion.authorName || "",
    school_id: opinion.schoolId || "",
    content: opinion.content,
    professor_confirmed: !!opinion.professorConfirmed,
    confirmed_at: opinion.confirmedAt ? toTimestamptz(opinion.confirmedAt) : null,
    professor_reply: opinion.professorReply || "",
    replied_at: opinion.repliedAt ? toTimestamptz(opinion.repliedAt) : null,
  };
}

function opinionSignature(opinion) {
  return JSON.stringify(opinionUpdatePayload(opinion));
}

function indexById(rows) {
  var map = {};
  (rows || []).forEach(function (row) {
    if (row && row.id) map[row.id] = row;
  });
  return map;
}

function throwIfError(result) {
  if (result && result.error) throw result.error;
}

async function insertWithIdRetry(table, payload, entity, state, seqKey) {
  var client = getSupabase();
  var res = await client.from(table).insert(payload);
  if (res.error && String(res.error.code) === "23505" && entity) {
    var nextId = bumpNumericId(entity.id);
    entity.id = nextId;
    payload = Object.assign({}, payload, { id: nextId });
    syncSeqFromId(state, seqKey, nextId);
    res = await client.from(table).insert(payload);
  }
  throwIfError(res);
}

async function updateRow(table, id, payload) {
  var res = await getSupabase().from(table).update(payload).eq("id", id);
  throwIfError(res);
}

async function deleteRow(table, id) {
  var res = await getSupabase().from(table).delete().eq("id", id);
  throwIfError(res);
}

async function deleteAllSharedRows() {
  var client = getSupabase();
  var opinions = await client.from("extra_opinions").delete().neq("id", "");
  throwIfError(opinions);
  var decisions = await client.from("decisions").delete().neq("id", "");
  throwIfError(decisions);
  var demands = await client.from("demands").delete().neq("id", "");
  throwIfError(demands);
}

async function persistDiff(previous, next, preserveOwner) {
  var prev = previous || {
    demands: [],
    decisions: [],
    extraOpinions: [],
  };
  var prevDemands = indexById(prev.demands);
  var nextDemands = indexById(next.demands);
  var prevDecisions = indexById(prev.decisions);
  var nextDecisions = indexById(next.decisions);
  var prevOpinions = indexById(prev.extraOpinions);
  var nextOpinions = indexById(next.extraOpinions);

  var ids = Object.keys(prevOpinions);
  for (var i = 0; i < ids.length; i++) {
    if (!nextOpinions[ids[i]]) await deleteRow("extra_opinions", ids[i]);
  }
  ids = Object.keys(prevDecisions);
  for (i = 0; i < ids.length; i++) {
    if (!nextDecisions[ids[i]]) await deleteRow("decisions", ids[i]);
  }
  ids = Object.keys(prevDemands);
  for (i = 0; i < ids.length; i++) {
    if (!nextDemands[ids[i]]) await deleteRow("demands", ids[i]);
  }

  var demandIds = Object.keys(nextDemands);
  for (i = 0; i < demandIds.length; i++) {
    var demand = nextDemands[demandIds[i]];
    var beforeDemand = prevDemands[demand.id];
    if (!beforeDemand) {
      await insertWithIdRetry(
        "demands",
        demandInsertPayload(demand, preserveOwner),
        demand,
        next,
        "demandSeq"
      );
    } else if (demandSignature(beforeDemand) !== demandSignature(demand)) {
      await updateRow("demands", demand.id, demandUpdatePayload(demand));
    }
  }

  var decisionIds = Object.keys(nextDecisions);
  for (i = 0; i < decisionIds.length; i++) {
    var decision = nextDecisions[decisionIds[i]];
    var beforeDecision = prevDecisions[decision.id];
    if (!beforeDecision) {
      await insertWithIdRetry(
        "decisions",
        decisionWritePayload(decision),
        decision,
        next,
        "decisionSeq"
      );
    } else if (decisionSignature(beforeDecision) !== decisionSignature(decision)) {
      var decisionUpdate = decisionWritePayload(decision);
      delete decisionUpdate.id;
      await updateRow("decisions", decision.id, decisionUpdate);
    }
  }

  var opinionIds = Object.keys(nextOpinions);
  for (i = 0; i < opinionIds.length; i++) {
    var opinion = nextOpinions[opinionIds[i]];
    var beforeOpinion = prevOpinions[opinion.id];
    if (!beforeOpinion) {
      await insertWithIdRetry(
        "extra_opinions",
        opinionInsertPayload(opinion, preserveOwner),
        opinion,
        next,
        "extraOpinionSeq"
      );
    } else if (opinionSignature(beforeOpinion) !== opinionSignature(opinion)) {
      await updateRow("extra_opinions", opinion.id, opinionUpdatePayload(opinion));
    }
  }
}

async function insertAllRows(state, preserveOwner) {
  var demands = state.demands || [];
  var decisions = state.decisions || [];
  var opinions = state.extraOpinions || [];
  var i;
  for (i = 0; i < demands.length; i++) {
    await insertWithIdRetry(
      "demands",
      demandInsertPayload(demands[i], preserveOwner),
      demands[i],
      state,
      "demandSeq"
    );
  }
  for (i = 0; i < decisions.length; i++) {
    await insertWithIdRetry(
      "decisions",
      decisionWritePayload(decisions[i]),
      decisions[i],
      state,
      "decisionSeq"
    );
  }
  for (i = 0; i < opinions.length; i++) {
    await insertWithIdRetry(
      "extra_opinions",
      opinionInsertPayload(opinions[i], preserveOwner),
      opinions[i],
      state,
      "extraOpinionSeq"
    );
  }
}

function applyFetchedState(demands, decisions, opinions, archivedMetrics) {
  var archived = archivedMetrics
    ? normalizeArchivedMetrics(archivedMetrics)
    : loadArchivedMetrics();
  var state = {
    demands: demands,
    decisions: decisions,
    feedbacks: [],
    feedbackSeq: 0,
    extraOpinions: opinions,
    extraOpinionSeq: maxSeq(opinions, "EO-"),
    demandSeq: maxSeq(demands, "DEM-"),
    decisionSeq: maxSeq(decisions, "DEC-"),
    archivedMetrics: archived,
    updatedAt: memoryState ? memoryState.updatedAt : Date.now(),
    lastActor: "remote",
  };
  var stamp = contentStamp(state);
  if (!memoryState || stamp !== memoryStamp) state.updatedAt = Date.now();
  memoryStamp = stamp;
  memoryState = state;
  snapshotState = cloneState(state);
  return memoryState;
}

function loadState() {
  return memoryState || applyFetchedState([], [], []);
}

async function refreshSharedState() {
  var epoch = stateEpoch;
  var client = getSupabase();
  var results = await Promise.all([
    client.from("demands").select("*").order("created_at", { ascending: true }),
    client.from("decisions").select("*").order("updated_at", { ascending: true }),
    client
      .from("extra_opinions")
      .select("*")
      .order("created_at", { ascending: true }),
    fetchArchivedMetrics()
      .then(function (metrics) {
        return { ok: true, metrics: metrics };
      })
      .catch(function () {
        return { ok: false, metrics: loadArchivedMetrics() };
      }),
  ]);
  if (epoch !== stateEpoch) return memoryState || loadState();
  throwIfError(results[0]);
  throwIfError(results[1]);
  throwIfError(results[2]);
  var archived = results[3].metrics;
  if (results[3].ok) saveArchivedMetrics(archived);
  return applyFetchedState(
    (results[0].data || []).map(demandFromRow),
    (results[1].data || []).map(decisionFromRow),
    (results[2].data || []).map(opinionFromRow),
    archived
  );
}

function markLocalWrite() {
  ignoreRemoteUntil = Date.now() + 1500;
}

async function saveState(state, actor) {
  stateEpoch += 1;
  markLocalWrite();
  state.lastActor = actor || state.lastActor || "unknown";
  try {
    await persistDiff(snapshotState, state, actor === "ADMIN-restore");
    if (
      archivedMetricsChanged(
        snapshotState && snapshotState.archivedMetrics,
        state.archivedMetrics
      )
    ) {
      saveArchivedMetrics(state.archivedMetrics);
    }
    memoryState = state;
    snapshotState = cloneState(state);
    memoryStamp = contentStamp(state);
    memoryState.updatedAt = Date.now();
    broadcastSync(memoryState);
    return memoryState;
  } catch (err) {
    stateEpoch += 1;
    try {
      await refreshSharedState();
    } catch (refreshErr) {
      /* 화면에는 원래 저장 오류를 보여 줍니다. */
    }
    throw err;
  }
}

async function resetState(actor) {
  stateEpoch += 1;
  markLocalWrite();
  try {
    await upsertArchivedMetrics(emptyArchivedMetrics());
    await deleteAllSharedRows();
    var seed = getDefaultState();
    await insertAllRows(seed, false);
    var refreshed = await refreshSharedState();
    refreshed.lastActor = actor || "reset";
    broadcastSync(refreshed);
    return refreshed;
  } catch (err) {
    stateEpoch += 1;
    try {
      await refreshSharedState();
    } catch (refreshErr) {
      /* 저장 오류를 우선 전달합니다. */
    }
    throw err;
  }
}

async function clearSharedData(archivedMetrics, actor) {
  stateEpoch += 1;
  markLocalWrite();
  try {
    await upsertArchivedMetrics(archivedMetrics);
    await deleteAllSharedRows();
    var refreshed = await refreshSharedState();
    refreshed.lastActor = actor || "clear";
    broadcastSync(refreshed);
    return refreshed;
  } catch (err) {
    stateEpoch += 1;
    try {
      await refreshSharedState();
    } catch (refreshErr) {
      /* 저장 오류를 우선 전달합니다. */
    }
    throw err;
  }
}

async function restoreSharedState(parsed, actor) {
  stateEpoch += 1;
  markLocalWrite();
  var restored = migrateState(parsed);
  try {
    await upsertArchivedMetrics(restored.archivedMetrics);
    await deleteAllSharedRows();
    await insertAllRows(restored, true);
    var refreshed = await refreshSharedState();
    refreshed.lastActor = actor || "ADMIN-restore";
    broadcastSync(refreshed);
    return refreshed;
  } catch (err) {
    stateEpoch += 1;
    try {
      await refreshSharedState();
    } catch (refreshErr) {
      /* 저장 오류를 우선 전달합니다. */
    }
    throw err;
  }
}

function nextDemandId(state) {
  state.demandSeq = Math.max(state.demandSeq || 0, maxSeq(state.demands, "DEM-"));
  state.demandSeq += 1;
  return "DEM-" + String(state.demandSeq).padStart(3, "0");
}

function nextDecisionId(state) {
  state.decisionSeq = Math.max(
    state.decisionSeq || 0,
    maxSeq(state.decisions, "DEC-")
  );
  state.decisionSeq += 1;
  return "DEC-" + String(state.decisionSeq).padStart(3, "0");
}

function broadcastSync(state) {
  try {
    if (typeof BroadcastChannel === "undefined") return;
    if (!broadcastSync._ch) {
      broadcastSync._ch = new BroadcastChannel(SYNC_CHANNEL);
    }
    selfBroadcast += 1;
    broadcastSync._ch.postMessage({
      type: "STATE_UPDATED",
      updatedAt: state.updatedAt,
      lastActor: state.lastActor,
      demandCount: (state.demands || []).length,
      decisionCount: (state.decisions || []).length,
      feedbackCount: (state.feedbacks || []).length,
      extraOpinionCount: (state.extraOpinions || []).length,
    });
  } catch (e) {
    /* ignore */
  }
}

function subscribeSharedState(onChange) {
  var timer = null;

  function schedule(source) {
    if (Date.now() < ignoreRemoteUntil) return;
    clearTimeout(timer);
    timer = setTimeout(function () {
      refreshSharedState()
        .then(function (next) {
          onChange(next, source || "remote");
        })
        .catch(function (err) {
          onChange(loadState(), "error", err);
        });
    }, 250);
  }

  window.addEventListener("focus", function () {
    schedule("focus");
  });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") schedule("focus");
  });

  try {
    if (typeof BroadcastChannel !== "undefined") {
      var channel = new BroadcastChannel(SYNC_CHANNEL);
      channel.onmessage = function () {
        if (selfBroadcast > 0) {
          selfBroadcast -= 1;
          return;
        }
        schedule("broadcast");
      };
    }
  } catch (e) {
    /* ignore */
  }

  try {
    getSupabase()
      .channel("pa-shared-" + Math.random().toString(36).slice(2))
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "demands" },
        function () {
          schedule("realtime");
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "decisions" },
        function () {
          schedule("realtime");
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "extra_opinions" },
        function () {
          schedule("realtime");
        }
      )
      .subscribe();
  } catch (e) {
    /* Realtime이 꺼져 있으면 새로고침과 화면 포커스로 다시 읽습니다. */
  }
}

function formatSyncTime(ts) {
  if (!ts) return "-";
  var d = new Date(ts);
  if (isNaN(d.getTime())) return String(ts);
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

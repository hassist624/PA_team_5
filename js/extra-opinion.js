/**
 * 추가 의견함 (공유 연계 모듈)
 * - 학생: 본인 수요가 「미반영」일 때만 주관식 추가 의견 제출
 * - 교수: 열람 · (선택) 피드백 · 확인 처리
 * - 확인(professorConfirmed) 여부는 학생·교수·관리자 화면에서 공통 표시
 *
 * 저장 위치: state.extraOpinions (localStorage pa-mvp-shared-v2)
 */

function nextExtraOpinionId(state) {
  state.extraOpinionSeq = (state.extraOpinionSeq || 0) + 1;
  return "EO-" + String(state.extraOpinionSeq).padStart(3, "0");
}

/** 교수 내부 상태 → 학생·공통 표시 라벨 */
function toPublicDecisionLabel(status) {
  var s = normalizeStatus(status);
  if (s === DECISION_STATUS.OPEN || s === DECISION_STATUS.REVISE) return "승인";
  if (s === DECISION_STATUS.REJECT) return "반려";
  if (s === "검토 중") return "검토 중";
  return s || "-";
}

function isRejectedDecision(status) {
  return normalizeStatus(status) === DECISION_STATUS.REJECT;
}

function isApprovedDecision(status) {
  var s = normalizeStatus(status);
  return s === DECISION_STATUS.OPEN || s === DECISION_STATUS.REVISE;
}

/**
 * 학생이 미반영(반려) 결과에 추가 의견 제출
 * 동일 로그인 + 동일 신청(demandId) 1회
 */
async function submitExtraOpinion(state, sessionOrHash, demandId, content) {
  var accountHash =
    typeof sessionOrHash === "string"
      ? sessionOrHash
      : sessionOrHash && sessionOrHash.accountHash;
  if (!accountHash) {
    return { ok: false, message: "로그인이 필요합니다." };
  }
  if (!demandId) {
    return { ok: false, message: "대상 신청이 없습니다." };
  }

  var authorName =
    typeof sessionOrHash === "object" && sessionOrHash
      ? sessionOrHash.displayName || ""
      : "";
  var schoolId =
    typeof sessionOrHash === "object" && sessionOrHash
      ? sessionOrHash.schoolId || sessionOrHash._schoolIdLocal || ""
      : "";
  if ((!authorName || !schoolId) && typeof findUserByAccountHash === "function") {
    var matched = findUserByAccountHash(accountHash);
    if (matched) {
      if (!authorName) authorName = matched.name;
      if (!schoolId) schoolId = matched.schoolId;
    }
  }

  var text = String(content || "").trim();
  if (text.length < 5) {
    return { ok: false, message: "추가 의견은 5자 이상 작성해 주세요." };
  }
  if (text.length > 800) {
    return { ok: false, message: "추가 의견은 800자 이내로 작성해 주세요." };
  }

  var demand = (state.demands || []).find(function (d) {
    return d && d.id === demandId && d.accountHash === accountHash && !d.cancelled;
  });
  if (!demand) {
    return {
      ok: false,
      message: "본인이 제출한 수요에 대해서만 추가 의견을 작성할 수 있습니다.",
    };
  }

  var decision = findDecisionForDemand(state.decisions || [], demand);
  if (!decision || !isRejectedDecision(decision.status)) {
    return {
      ok: false,
      message: "미반영(반려)으로 결정된 본인 수요에만 추가 의견을 제출할 수 있습니다.",
    };
  }

  if (!state.extraOpinions) state.extraOpinions = [];

  var dup = state.extraOpinions.some(function (o) {
    return o.accountHash === accountHash && o.demandId === demandId;
  });
  if (dup) {
    return {
      ok: false,
      message: "이 결과에 대한 추가 의견을 이미 제출했습니다.",
    };
  }

  var row = {
    id: nextExtraOpinionId(state),
    clusterId: assignClusterId(demand),
    demandId: demand.id,
    decisionId: decision.id,
    accountHash: accountHash,
    authorName: authorName || "시드 데이터",
    schoolId: schoolId || "",
    content: text,
    createdAt: new Date().toISOString(),
    professorConfirmed: false,
    confirmedAt: null,
    professorReply: "",
    repliedAt: null,
  };

  state.extraOpinions.push(row);
  try {
    await saveState(state, "A-extra-opinion");
  } catch (err) {
    return { ok: false, message: formatDbError(err) };
  }
  return {
    ok: true,
    message: "추가 의견이 제출되었습니다. 교수 확인 후 「확인」으로 표시됩니다.",
    opinion: { id: row.id },
  };
}

function hasExtraOpinion(state, accountHash, demandId) {
  if (!state.extraOpinions || !accountHash || !demandId) return false;
  return state.extraOpinions.some(function (o) {
    return o.accountHash === accountHash && o.demandId === demandId;
  });
}

function getExtraOpinionsForDisplay(state) {
  return (state.extraOpinions || [])
    .slice()
    .sort(function (a, b) {
      return String(b.createdAt).localeCompare(String(a.createdAt));
    })
    .map(function (o) {
      var meta = getClusterMeta(o.clusterId);
      var demand = o.demandId
        ? (state.demands || []).find(function (d) {
            return d && d.id === o.demandId;
          })
        : null;
      var decision =
        (o.decisionId &&
          (state.decisions || []).find(function (d) {
            return d.id === o.decisionId;
          })) ||
        findDecisionForCluster(state.decisions, o.clusterId);
      var authorLabel =
        typeof formatAuthorLabel === "function"
          ? formatAuthorLabel(o)
          : o.authorName || "시드 데이터";
      return {
        id: o.id,
        demandId: o.demandId || null,
        subjectName: demand ? demand.subject : "",
        clusterId: o.clusterId,
        clusterName: meta ? meta.name : o.clusterId,
        content: o.content,
        authorName: o.authorName || "시드 데이터",
        schoolId: o.schoolId || "",
        authorLabel: authorLabel,
        createdAt: o.createdAt,
        professorConfirmed: !!o.professorConfirmed,
        confirmedAt: o.confirmedAt,
        professorReply: o.professorReply || "",
        repliedAt: o.repliedAt,
        decisionStatus: decision ? normalizeStatus(decision.status) : null,
        publicLabel: decision
          ? toPublicDecisionLabel(decision.status)
          : "검토 중",
      };
    });
}

function getMyExtraOpinions(state, accountHash) {
  return getExtraOpinionsForDisplay(state).filter(function (o) {
    var raw = (state.extraOpinions || []).find(function (x) {
      return x.id === o.id;
    });
    return raw && raw.accountHash === accountHash;
  });
}

/** 교수 확인 처리 — 학생·교수·관리자 공통 표시용 플래그 */
async function confirmExtraOpinion(state, opinionId) {
  var row = (state.extraOpinions || []).find(function (o) {
    return o.id === opinionId;
  });
  if (!row) {
    return { ok: false, message: "추가 의견을 찾을 수 없습니다." };
  }
  if (row.professorConfirmed) {
    return { ok: true, message: "이미 확인 처리된 의견입니다.", opinion: row };
  }
  row.professorConfirmed = true;
  row.confirmedAt = new Date().toISOString();
  try {
    await saveState(state, "B-extra-confirm");
  } catch (err) {
    return { ok: false, message: formatDbError(err) };
  }
  return {
    ok: true,
    message: "확인 처리되었습니다. 학생·관리자 화면에도 「확인」으로 표시됩니다.",
    opinion: row,
  };
}

/** 교수 피드백(선택) */
async function replyExtraOpinion(state, opinionId, replyText) {
  var row = (state.extraOpinions || []).find(function (o) {
    return o.id === opinionId;
  });
  if (!row) {
    return { ok: false, message: "추가 의견을 찾을 수 없습니다." };
  }
  var text = String(replyText || "").trim();
  if (!text) {
    return { ok: false, message: "피드백 내용을 입력하거나, 비워 두려면 저장하지 마세요." };
  }
  if (text.length > 800) {
    return { ok: false, message: "피드백은 800자 이내로 작성해 주세요." };
  }
  row.professorReply = text;
  row.repliedAt = new Date().toISOString();
  // 피드백 저장 시 확인도 함께 처리
  if (!row.professorConfirmed) {
    row.professorConfirmed = true;
    row.confirmedAt = row.repliedAt;
  }
  try {
    await saveState(state, "B-extra-reply");
  } catch (err) {
    return { ok: false, message: formatDbError(err) };
  }
  return {
    ok: true,
    message: "피드백이 저장되었고 확인 처리되었습니다.",
    opinion: row,
  };
}

function countUnconfirmedExtraOpinions(state) {
  return (state.extraOpinions || []).filter(function (o) {
    return !o.professorConfirmed;
  }).length;
}

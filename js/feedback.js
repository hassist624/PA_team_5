/**
 * 만족도·재의견 (익명)
 * - 본인이 제출한 수요가 속한 결과에만 조사 가능
 * - 만족도 1~5 필수, 주관식 선택
 * - accountHash는 중복 방지·소유 확인용 (UI 미노출)
 */

function nextFeedbackId(state) {
  state.feedbackSeq = (state.feedbackSeq || 0) + 1;
  return "FB-" + String(state.feedbackSeq).padStart(3, "0");
}

function validateFeedback(payload) {
  var score = Number(payload.score);
  var comment = String(payload.comment || "").trim();
  var errors = {};
  if (![1, 2, 3, 4, 5].includes(score)) {
    errors.score = "만족도(1~5점)는 필수입니다.";
  }
  if (comment.length > 500) {
    errors.comment = "주관식은 500자 이내로 작성해 주세요.";
  }
  return {
    ok: Object.keys(errors).length === 0,
    errors: errors,
    value: { score: score, comment: comment },
  };
}

/**
 * 동일 로그인 + 동일 군집 1회만, 그리고 본인 제출 수요가 있을 때만 허용
 */
async function submitFeedback(state, accountHash, clusterId, payload) {
  if (!accountHash) {
    return { ok: false, message: "로그인이 필요합니다." };
  }
  if (!clusterId) {
    return { ok: false, message: "대상 군집이 없습니다." };
  }

  if (!studentOwnsContentInCluster(state, accountHash, clusterId)) {
    return {
      ok: false,
      message: "본인이 제출한 수요에 대해서만 만족도 조사를 할 수 있습니다.",
    };
  }

  var decision = findDecisionForCluster(state.decisions, clusterId);
  if (!decision) {
    return { ok: false, message: "아직 결정이 없는 항목에는 의견을 남길 수 없습니다." };
  }

  var checked = validateFeedback(payload);
  if (!checked.ok) {
    return {
      ok: false,
      message: "만족도를 선택해 주세요.",
      errors: checked.errors,
    };
  }

  if (!state.feedbacks) state.feedbacks = [];

  var dup = state.feedbacks.some(function (f) {
    return f.accountHash === accountHash && f.clusterId === clusterId;
  });
  if (dup) {
    return {
      ok: false,
      message: "동일 로그인으로 이 결과에 대한 만족도·재의견을 이미 제출했습니다.",
    };
  }

  var myDemands = getMyDemandsInCluster(state, accountHash, clusterId);
  var row = {
    id: nextFeedbackId(state),
    clusterId: clusterId,
    decisionId: decision.id,
    score: checked.value.score,
    comment: checked.value.comment,
    relatedDemandIds: myDemands.map(function (d) {
      return d.id;
    }),
    // 익명성: 학번/아이디 미저장. accountHash는 중복·소유 검사용(화면 비표시)
    accountHash: accountHash,
    createdAt: new Date().toISOString(),
  };

  state.feedbacks.push(row);
  try {
    await saveState(state, "A-feedback");
  } catch (err) {
    return { ok: false, message: formatDbError(err) };
  }
  return {
    ok: true,
    message: "익명 만족도·재의견이 제출되었습니다. 교수화면에서 확인할 수 있습니다.",
    feedback: { id: row.id, score: row.score },
  };
}

function hasSubmittedFeedback(state, accountHash, clusterId) {
  if (!state.feedbacks || !accountHash) return false;
  return state.feedbacks.some(function (f) {
    return f.accountHash === accountHash && f.clusterId === clusterId;
  });
}

/**
 * B사이트 공개용 집계 — 작성자 식별정보 없음
 */
function buildFeedbackSummaries(state) {
  var list = state.feedbacks || [];
  var byCluster = {};

  list.forEach(function (f) {
    if (!byCluster[f.clusterId]) {
      byCluster[f.clusterId] = {
        clusterId: f.clusterId,
        scores: [],
        comments: [],
      };
    }
    byCluster[f.clusterId].scores.push(f.score);
    if (f.comment) {
      byCluster[f.clusterId].comments.push({
        score: f.score,
        comment: f.comment,
        createdAt: f.createdAt,
      });
    }
  });

  return Object.keys(byCluster).map(function (cid) {
    var bucket = byCluster[cid];
    var meta = getClusterMeta(cid);
    var sum = bucket.scores.reduce(function (a, b) {
      return a + b;
    }, 0);
    var avg = bucket.scores.length ? sum / bucket.scores.length : 0;
    return {
      clusterId: cid,
      clusterName: meta ? meta.name : cid,
      count: bucket.scores.length,
      average: Math.round(avg * 10) / 10,
      distribution: [1, 2, 3, 4, 5].map(function (n) {
        return {
          score: n,
          count: bucket.scores.filter(function (s) {
            return s === n;
          }).length,
        };
      }),
      comments: bucket.comments,
    };
  });
}

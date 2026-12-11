/**
 * 기능3: 교수님 대시보드 · 교과목 추천 · 결정 저장
 * 개별 수요 단위 결정 및 군집 단위 결정 지원
 */

function findDecisionForCluster(decisions, clusterId) {
  // 최신 군집 단위 결정 우선 (개별 demandId 결정 제외)
  const list = (decisions || [])
    .filter(function (d) {
      return d.clusterId === clusterId && !d.demandId;
    })
    .sort(function (a, b) {
      return String(b.updatedAt).localeCompare(String(a.updatedAt));
    });
  return list[0] || null;
}

/**
 * 개별 수요(demand) 기준 결정 조회
 * - 개별 수요 ID(demandId)에 매칭된 결정이 있으면 최우선 적용
 * - 없으면 기존 군집(clusterId) 결정을 따름
 */
function findDecisionForDemand(decisions, demand) {
  if (!demand) return null;
  const list = (decisions || [])
    .filter(function (d) {
      return d.demandId && d.demandId === demand.id;
    })
    .sort(function (a, b) {
      return String(b.updatedAt).localeCompare(String(a.updatedAt));
    });
  if (list.length) return list[0];
  return findDecisionForCluster(decisions || [], assignClusterId(demand));
}

const EXTRA_SUBSTITUTE_OPTIONS = [
  { id: "ALT_OTHER_DEPT", name: "타과 수강 가능" },
  { id: "ALT_LIBERAL_ARTS", name: "교양 과목 수강 가능" },
];

function getCourseById(id) {
  if (!id) return null;
  const extra = EXTRA_SUBSTITUTE_OPTIONS.find(function (opt) {
    return opt.id === id;
  });
  if (extra) return extra;
  return (
    COURSES.concat(PEER_COURSES).find(function (c) {
      return c.id === id;
    }) || null
  );
}

function isValidSubstituteCourseId(id) {
  if (!id) return true;
  if (
    EXTRA_SUBSTITUTE_OPTIONS.some(function (opt) {
      return opt.id === id;
    })
  ) {
    return true;
  }
  return COURSES.some(function (c) {
    return c.id === id;
  });
}

function reasonLabel(code) {
  const found = REASON_CODES.find(function (r) {
    return r.code === code;
  });
  return found ? found.label : code || "-";
}

/**
 * 결과 조회용 공개 행 (학생 개인정보 비포함)
 * - 같은 군집 내 수요들이 서로 다른 개별 결정을 가진 경우 결정 그룹별로 분리해 정확히 표시
 */
function buildPublicResultRows(state) {
  const activeDemands = getActiveDemands(state.demands);
  const summaries = buildClusterSummaries(activeDemands);
  const rows = [];

  summaries
    .filter(function (c) {
      return c.count > 0;
    })
    .forEach(function (cluster) {
      const clusterDemands = getClusterDemands(activeDemands, cluster.id);
      const match = matchCoursesForCluster(cluster);
      const groups = {};
      const groupOrder = [];

      clusterDemands.forEach(function (d) {
        const dec = findDecisionForDemand(state.decisions || [], d);
        const key = dec
          ? [
              normalizeStatus(dec.status),
              dec.reasonCode || "",
              dec.reasonText || "",
              dec.substituteCourseId || "",
            ].join("|")
          : "PENDING";
        if (!groups[key]) {
          groups[key] = {
            decision: dec,
            count: 0,
            sampleSubjects: [],
          };
          groupOrder.push(key);
        }
        groups[key].count += 1;
        if (d.subject && groups[key].sampleSubjects.indexOf(d.subject) === -1) {
          groups[key].sampleSubjects.push(d.subject);
        }
      });

      groupOrder.forEach(function (key) {
        const g = groups[key];
        const decision = g.decision;
        const sub = decision ? getCourseById(decision.substituteCourseId) : null;
        rows.push({
          clusterId: cluster.id,
          clusterName: cluster.name,
          count: g.count,
          sampleSubjects: g.sampleSubjects,
          matchType: match.matchType,
          status: decision ? normalizeStatus(decision.status) : "검토 중",
          reasonCode: decision ? decision.reasonCode : null,
          reasonLabel: decision ? reasonLabel(decision.reasonCode) : "-",
          reasonText: decision ? decision.reasonText : "교수님 검토 대기 중",
          substituteName: sub ? courseDisplayName(sub) : "-",
          updatedAt: decision ? decision.updatedAt : null,
        });
      });
    });

  return rows;
}

/**
 * 교수님 결정 검증·저장
 * 상태: 개설 · 개편 · 미반영 (사유 필수)
 * - payload.demandIds가 비어 있거나 군집 내 유효 수요 전체와 같으면 군집 전체 결정으로 저장
 * - 일부 수요만 선택된 경우 선택한 모든 수요 항목에 개별 결정으로 일괄 저장
 */
async function saveProfessorDecision(state, payload) {
  const clusterId = payload.clusterId;
  const status = normalizeStatus(payload.status);
  const reasonCode = payload.reasonCode;
  const reasonText = String(payload.reasonText || "").trim();
  const substituteCourseId = payload.substituteCourseId || null;

  if (!clusterId) {
    return { ok: false, message: "군집을 선택하세요." };
  }
  if (
    ![
      DECISION_STATUS.OPEN,
      DECISION_STATUS.REVISE,
      DECISION_STATUS.REJECT,
    ].includes(status)
  ) {
    return { ok: false, message: "결정 상태를 선택하세요. (개설·개편·미반영)" };
  }

  if (!reasonCode || reasonText.length < 5) {
    return {
      ok: false,
      message: "사유 코드와 사유 문구(5자 이상)는 필수입니다.",
    };
  }

  const clusterDemands = getClusterDemands(state.demands, clusterId);
  const pendingDemands = clusterDemands.filter(function (d) {
    return !findDecisionForDemand(state.decisions || [], d);
  });

  if (!pendingDemands.length) {
    return {
      ok: false,
      message:
        "이 군집의 모든 수요가 처리 완료되었습니다. 수정이 필요하면 「결정내용·수정」 탭을 이용해 주세요.",
    };
  }

  const pendingIdSet = {};
  pendingDemands.forEach(function (d) {
    pendingIdSet[d.id] = true;
  });

  const rawSelected = Array.isArray(payload.demandIds) ? payload.demandIds : [];
  const selectedIds = [];
  rawSelected.forEach(function (id) {
    if (pendingIdSet[id] && selectedIds.indexOf(id) === -1) {
      selectedIds.push(id);
    }
  });

  const targetIds =
    selectedIds.length > 0
      ? selectedIds
      : pendingDemands.map(function (d) {
          return d.id;
        });

  const isFullClusterPending =
    targetIds.length === clusterDemands.length &&
    pendingDemands.length === clusterDemands.length;
  const now = new Date().toISOString();

  if (!isFullClusterPending) {
    targetIds.forEach(function (demandId) {
      const existingInd = (state.decisions || []).find(function (d) {
        return d.demandId === demandId;
      });
      if (existingInd) {
        existingInd.clusterId = clusterId;
        existingInd.status = status;
        existingInd.reasonCode = reasonCode;
        existingInd.reasonText = reasonText;
        existingInd.substituteCourseId = substituteCourseId;
        existingInd.updatedAt = now;
      } else {
        state.decisions.push({
          id: nextDecisionId(state),
          clusterId: clusterId,
          demandId: demandId,
          status: status,
          reasonCode: reasonCode,
          reasonText: reasonText,
          substituteCourseId: substituteCourseId,
          updatedAt: now,
        });
      }
    });

    try {
      await saveState(state, "B-professor");
    } catch (err) {
      return { ok: false, message: formatDbError(err) };
    }
    return {
      ok: true,
      message:
        "선택한 " +
        targetIds.length +
        "건의 수요에 결정과 사유가 일괄 저장되었습니다. 학생화면에 공개됩니다.",
    };
  }

  // 군집 전체가 미검토이고 전체 적용하는 경우: 군집 단위 결정 저장
  const existing = findDecisionForCluster(state.decisions, clusterId);
  if (existing) {
    existing.status = status;
    existing.reasonCode = reasonCode;
    existing.reasonText = reasonText;
    existing.substituteCourseId = substituteCourseId;
    existing.updatedAt = now;
  } else {
    state.decisions.push({
      id: nextDecisionId(state),
      clusterId: clusterId,
      demandId: null,
      status: status,
      reasonCode: reasonCode,
      reasonText: reasonText,
      substituteCourseId: substituteCourseId,
      updatedAt: now,
    });
  }

  try {
    await saveState(state, "B-professor");
  } catch (err) {
    return { ok: false, message: formatDbError(err) };
  }
  return {
    ok: true,
    message: "검토 결과가 저장되었습니다. 학생화면 결과 조회에 공개됩니다.",
  };
}

/**
 * 저장된 교수님 결정 수정 (「결정 내역·수정」 탭 전용)
 */
async function updateProfessorDecision(state, decisionId, payload) {
  const target = (state.decisions || []).find(function (d) {
    return d.id === decisionId;
  });
  if (!target) {
    return { ok: false, message: "수정할 결정 내역을 찾을 수 없습니다." };
  }

  const status = normalizeStatus(payload.status);
  const reasonCode = payload.reasonCode;
  const reasonText = String(payload.reasonText || "").trim();
  const substituteCourseId = payload.substituteCourseId || null;

  if (
    ![
      DECISION_STATUS.OPEN,
      DECISION_STATUS.REVISE,
      DECISION_STATUS.REJECT,
    ].includes(status)
  ) {
    return { ok: false, message: "결정 상태를 선택하세요. (개설·개편·미반영)" };
  }

  if (!reasonCode || reasonText.length < 5) {
    return {
      ok: false,
      message: "사유 코드와 사유 문구(5자 이상)는 필수입니다.",
    };
  }

  if (!isValidSubstituteCourseId(substituteCourseId)) {
    return {
      ok: false,
      message:
        "대체 수강 과목은 가천대 현행 과목 또는 타과·교양 수강 옵션 중에서만 선택할 수 있습니다.",
    };
  }

  target.status = status;
  target.reasonCode = reasonCode;
  target.reasonText = reasonText;
  target.substituteCourseId = substituteCourseId;
  target.updatedAt = new Date().toISOString();

  try {
    await saveState(state, "B-professor-edit");
  } catch (err) {
    return { ok: false, message: formatDbError(err) };
  }
  return {
    ok: true,
    message: "결정 내역이 수정되었습니다. 학생·관리자 화면에 즉시 반영됩니다.",
    decision: target,
  };
}

/**
 * 개별 수요 항목 단위 결정 수정·저장 (「결정내용·수정」 탭 세부 항목용)
 * - 해당 demandId의 개별 결정이 있으면 갱신
 * - 군집 단위 결정만 있거나 미검토 상태면 해당 demandId의 개별 결정으로 저장하여 다른 항목에 영향을 주지 않음
 */
async function updateDemandDecision(state, demandId, clusterId, payload) {
  if (!demandId) {
    return { ok: false, message: "수정할 수요 항목을 찾을 수 없습니다." };
  }

  const status = normalizeStatus(payload.status);
  const reasonCode = payload.reasonCode;
  const reasonText = String(payload.reasonText || "").trim();
  const substituteCourseId = payload.substituteCourseId || null;

  if (
    ![
      DECISION_STATUS.OPEN,
      DECISION_STATUS.REVISE,
      DECISION_STATUS.REJECT,
    ].includes(status)
  ) {
    return { ok: false, message: "결정 상태를 선택하세요. (개설·개편·미반영)" };
  }

  if (!reasonCode || reasonText.length < 5) {
    return {
      ok: false,
      message: "사유 코드와 사유 문구(5자 이상)는 필수입니다.",
    };
  }

  if (!isValidSubstituteCourseId(substituteCourseId)) {
    return {
      ok: false,
      message:
        "대체 수강 과목은 가천대 현행 과목 또는 타과·교양 수강 옵션 중에서만 선택할 수 있습니다.",
    };
  }

  const now = new Date().toISOString();
  let existing = (state.decisions || []).find(function (d) {
    return d.demandId === demandId;
  });

  if (existing) {
    existing.clusterId = clusterId || existing.clusterId;
    existing.status = status;
    existing.reasonCode = reasonCode;
    existing.reasonText = reasonText;
    existing.substituteCourseId = substituteCourseId;
    existing.updatedAt = now;
  } else {
    existing = {
      id: nextDecisionId(state),
      clusterId: clusterId,
      demandId: demandId,
      status: status,
      reasonCode: reasonCode,
      reasonText: reasonText,
      substituteCourseId: substituteCourseId,
      updatedAt: now,
    };
    state.decisions.push(existing);
  }

  try {
    await saveState(state, "B-professor-edit");
  } catch (err) {
    return { ok: false, message: formatDbError(err) };
  }
  return {
    ok: true,
    message: "결정 내용이 저장되었습니다. 학생·관리자 화면에 즉시 반영됩니다.",
    decision: existing,
  };
}

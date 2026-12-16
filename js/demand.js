/**
 * 기능1: 구조화 수요 입력 (기명 저장 · 동일 로그인 중복 금지)
 */

function validateDemandInput(form) {
  var errors = {};
  var grade = Number(form.grade);
  var career = String(form.career || "").trim();
  var subject = String(form.subject || "").trim();
  var reason = String(form.reason || "").trim();

  if (![1, 2, 3, 4].includes(grade)) {
    errors.grade = "학년을 선택하세요.";
  }
  if (!CAREERS.includes(career)) {
    errors.career = "희망 진로를 선택하세요.";
  }
  if (!subject) {
    errors.subject = "희망 분야·과목명을 입력하세요.";
  } else if (subject.length < 2) {
    errors.subject = "과목명은 2자 이상 입력하세요.";
  } else if (typeof isInvalidDemandText === "function" && isInvalidDemandText(subject)) {
    errors.subject =
      "자음 반복, 무의미한 단어(예: 아무거나, 없음, 테스트) 등은 입력할 수 없습니다. 구체적인 과목명이나 분야를 입력해 주세요.";
  }
  if (!reason) {
    errors.reason = "요청 사유를 입력하세요.";
  } else if (reason.length < 5) {
    errors.reason = "사유는 5자 이상 입력하세요.";
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors: errors,
    value: { grade: grade, career: career, subject: subject, reason: reason },
  };
}

function contentFingerprint(value) {
  return [value.career, value.subject, value.reason].join("|").toLowerCase();
}

/**
 * @param {object} state
 * @param {object} form
 * @param {object|string} sessionOrHash 로그인 세션 객체 또는 accountHash
 */
async function submitDemand(state, form, sessionOrHash) {
  var accountHash =
    typeof sessionOrHash === "string"
      ? sessionOrHash
      : sessionOrHash && sessionOrHash.accountHash;
  if (!accountHash) {
    return { ok: false, message: "로그인이 필요합니다.", errors: {} };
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

  var checked = validateDemandInput(form);
  if (!checked.ok) {
    return {
      ok: false,
      message: "필수 항목을 확인해 주세요.",
      errors: checked.errors,
    };
  }

  var fp = contentFingerprint(checked.value);
  var duplicated = state.demands.some(function (d) {
    if (d.accountHash !== accountHash) return false;
    return contentFingerprint(d) === fp;
  });

  if (duplicated) {
    return {
      ok: false,
      message: "동일 로그인으로 같은 내용의 수요를 이미 제출했습니다. (중복 금지)",
      errors: { subject: "중복 제출" },
    };
  }

  var demand = {
    id: nextDemandId(state),
    grade: checked.value.grade,
    career: checked.value.career,
    subject: checked.value.subject,
    reason: checked.value.reason,
    authorName: authorName || "시드 데이터",
    schoolId: schoolId || "",
    accountHash: accountHash,
    createdAt: new Date().toISOString(),
  };

  state.demands.push(demand);
  try {
    await saveState(state, "A-student");
  } catch (err) {
    return { ok: false, message: formatDbError(err), errors: {} };
  }

  return {
    ok: true,
    message: "수요가 접수되었습니다. 교수화면에 공유됩니다.",
    demand: {
      id: demand.id,
      authorName: demand.authorName,
      schoolId: demand.schoolId,
      subject: demand.subject,
    },
    count: state.demands.length,
  };
}

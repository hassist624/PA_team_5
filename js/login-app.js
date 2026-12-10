function $(id) {
  return document.getElementById(id);
}

function showToast(message, isError) {
  var el = $("toast");
  el.textContent = message;
  el.className = "toast show" + (isError ? " error" : "");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(function () {
    el.className = "toast";
  }, 2800);
}

function clearErrors() {
  ["schoolId", "password"].forEach(function (k) {
    var el = $("err-" + k);
    if (el) el.textContent = "";
  });
}

document.addEventListener("DOMContentLoaded", function () {
  var existing = getSession();
  if (existing) {
    location.replace(defaultHomeForRole(existing.role));
    return;
  }

  $("btn-reveal-pw").addEventListener("click", function () {
    var id = $("school-id").value;
    var pw = $("school-pw").value;
    var box = $("reveal-box");
    box.hidden = false;
    box.textContent =
      "입력 확인 — 아이디: 「" +
      (id || "(비어 있음)") +
      "」 / 비밀번호: 「" +
      (pw || "(비어 있음)") +
      "」";
    showToast("입력한 아이디·비밀번호를 아래에 표시했습니다");
  });

  $("login-form").addEventListener("submit", function (e) {
    e.preventDefault();
    clearErrors();
    var result = virtualLogin($("school-id").value, $("school-pw").value);
    if (!result.ok) {
      Object.keys(result.errors || {}).forEach(function (k) {
        var el = $("err-" + k);
        if (el) el.textContent = result.errors[k];
      });
      $("login-msg").textContent = result.message;
      $("login-msg").className = "form-msg error";
      showToast(result.message, true);
      return;
    }

    var home = defaultHomeForRole(result.session.role);
    $("login-msg").textContent =
      result.session.displayName +
      "님, " +
      ROLE_LABELS[result.session.role] +
      " 계정으로 확인되었습니다. " +
      (result.session.role === ROLES.STUDENT
        ? "학생화면"
        : result.session.role === ROLES.PROFESSOR
          ? "교수화면"
          : "관리자화면") +
      "으로 이동합니다.";
    $("login-msg").className = "form-msg ok";
    showToast("로그인 성공");

    setTimeout(function () {
      location.href = home;
    }, 450);
  });
});

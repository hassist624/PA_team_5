/**
 * Supabase Auth 로그인과 user_roles 기반 화면 접근
 * - 학생화면(a) / 교수화면(b) / 관리자화면(index)
 */

const AUTH_SESSION_KEY = "pa-mvp-auth-session";

const ROLES = {
  STUDENT: "student",
  PROFESSOR: "professor",
  ADMIN: "admin",
};

const ROLE_LABELS = {
  student: "학생",
  professor: "교수님",
  admin: "관리자",
};

const SITE_LABELS = {
  A: "학생화면",
  B: "교수화면",
  ADMIN: "관리자화면",
};

/** 아이디만 입력해도 로그인되도록 이메일로 바꿉니다. @가 있으면 그대로 사용합니다. */
const EMAIL_BY_SCHOOL_ID = {
  "202211111": "student1@gachon.test",
  "202211222": "student2@gachon.test",
  "202211333": "student3@gachon.test",
  "202211444": "student4@gachon.test",
  "202211555": "student5@gachon.test",
  "202211666": "student6@gachon.test",
  prof01: "prof01@gachon.test",
  admin: "admin@gachon.test",
};

/**
 * 작성자 표시 보조용 명부. 로그인 판별은 Supabase Auth와 user_roles가 담당합니다.
 */
const SCHOOL_DIRECTORY = [
  { schoolId: "202211111", name: "재학생 1", role: ROLES.STUDENT },
  { schoolId: "202211222", name: "재학생 2", role: ROLES.STUDENT },
  { schoolId: "202211333", name: "재학생 3", role: ROLES.STUDENT },
  { schoolId: "202211444", name: "재학생 4", role: ROLES.STUDENT },
  { schoolId: "202211555", name: "재학생 5", role: ROLES.STUDENT },
  { schoolId: "202211666", name: "재학생 6", role: ROLES.STUDENT },
  { schoolId: "prof01", name: "담당 교수님 1", role: ROLES.PROFESSOR },
  { schoolId: "admin", name: "학과 관리자", role: ROLES.ADMIN },
];

var supabaseClient = null;

function getSupabase() {
  if (supabaseClient) return supabaseClient;
  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    throw new Error("Supabase 라이브러리를 불러오지 못했습니다.");
  }
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    throw new Error("Supabase 설정이 없습니다.");
  }
  supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
  );
  return supabaseClient;
}

function formatDbError(error) {
  if (!error) return "데이터베이스 오류가 발생했습니다.";
  var code = error.code ? " (" + error.code + ")" : "";
  var msg = error.message || String(error);
  return "데이터베이스 오류" + code + ": " + msg;
}

function formatAuthError(error) {
  var msg = (error && error.message) || "로그인에 실패했습니다.";
  if (/invalid login credentials/i.test(msg)) {
    return "아이디 또는 비밀번호가 올바르지 않습니다. (" + msg + ")";
  }
  if (/email not confirmed/i.test(msg)) {
    return "이메일 인증이 끝나지 않은 계정입니다. (" + msg + ")";
  }
  return msg;
}

function simpleHash(text) {
  var s = String(text || "");
  var h = 2166136261;
  for (var i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ("0000000" + (h >>> 0).toString(16)).slice(-8).toUpperCase();
}

function normalizeRole(role) {
  var value = String(role || "").trim().toLowerCase();
  if (value === "student" || value === "학생") return ROLES.STUDENT;
  if (
    value === "professor" ||
    value === "prof" ||
    value === "교수" ||
    value === "교수님"
  ) {
    return ROLES.PROFESSOR;
  }
  if (value === "admin" || value === "administrator" || value === "관리자") {
    return ROLES.ADMIN;
  }
  return "";
}

function resolveLoginEmail(input) {
  var raw = String(input || "").trim();
  if (!raw) return "";
  if (raw.indexOf("@") !== -1) return raw.toLowerCase();
  return EMAIL_BY_SCHOOL_ID[raw.toLowerCase()] || (raw.toLowerCase() + "@p.kr");
}

function getSession() {
  try {
    var raw = sessionStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    var parsed = JSON.parse(raw);
    if (!parsed || !parsed.accountHash || !parsed.role) return null;
    return parsed;
  } catch (e) {
    return null;
  }
}

function findUserBySchoolId(schoolId) {
  var id = String(schoolId || "").trim().toLowerCase();
  if (!id) return null;
  for (var i = 0; i < SCHOOL_DIRECTORY.length; i++) {
    if (SCHOOL_DIRECTORY[i].schoolId.toLowerCase() === id) {
      return SCHOOL_DIRECTORY[i];
    }
  }
  return null;
}

function findUserByAccountHash(accountHash) {
  if (!accountHash) return null;
  for (var i = 0; i < SCHOOL_DIRECTORY.length; i++) {
    var user = SCHOOL_DIRECTORY[i];
    if (simpleHash(user.schoolId.toLowerCase()) === accountHash) {
      return user;
    }
  }
  return null;
}

/**
 * 교수·관리자 화면 표시용 작성자 라벨: "이름 (학번/아이디)" 또는 "시드 데이터"
 */
function formatAuthorLabel(item) {
  if (!item) return "시드 데이터";
  var name = String(item.authorName || "").trim();
  var sid = String(item.schoolId || "").trim();

  if (!name && sid) {
    var byId = findUserBySchoolId(sid);
    if (byId) name = byId.name;
  }
  if (!name && !sid && item.accountHash) {
    var byHash = findUserByAccountHash(item.accountHash);
    if (byHash) {
      name = byHash.name;
      sid = byHash.schoolId;
    }
  }

  if (name && sid) return name + " (" + sid + ")";
  if (name) return name;
  if (sid) return sid;
  return "시드 데이터";
}

function setSession(session) {
  sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
}

function clearSession() {
  sessionStorage.removeItem(AUTH_SESSION_KEY);
}

function sessionFromRoleRow(user, row) {
  var role = normalizeRole(row && row.role);
  if (!role) return null;
  var schoolId = (row && row.school_id) || "";
  var displayName = (row && row.display_name) || "";
  if (!displayName) {
    var listed = findUserBySchoolId(schoolId);
    if (listed) displayName = listed.name;
  }
  return {
    userId: user.id,
    email: (row && row.email) || user.email || "",
    accountHash: user.id,
    schoolId: schoolId,
    role: role,
    roleLabel: ROLE_LABELS[role] || role,
    displayName: displayName,
    loggedInAt: new Date().toISOString(),
  };
}

async function fetchRoleSession(user) {
  var roleRes = await getSupabase()
    .from("user_roles")
    .select("role, school_id, display_name, email")
    .eq("user_id", user.id)
    .limit(1);
  if (roleRes.error) throw roleRes.error;
  var row = roleRes.data && roleRes.data[0];
  return sessionFromRoleRow(user, row);
}

/**
 * 현재 Supabase 세션과 user_roles를 확인합니다.
 * 세션이 없으면 null, 역할 조회 실패는 오류를 던집니다.
 */
async function ensureSession() {
  var authRes = await getSupabase().auth.getSession();
  if (authRes.error) throw authRes.error;
  var session = authRes.data && authRes.data.session;
  var user = session && session.user;
  if (!user) {
    clearSession();
    return null;
  }
  var profile = await fetchRoleSession(user);
  if (!profile) {
    clearSession();
    return null;
  }
  setSession(profile);
  return profile;
}

async function loginWithPassword(schoolId, password) {
  var id = String(schoolId || "").trim();
  var pw = String(password || "");
  var errors = {};

  if (!id) errors.schoolId = "학교 아이디 또는 이메일을 입력하세요.";
  if (!pw) errors.password = "비밀번호를 입력하세요.";
  if (Object.keys(errors).length) {
    return { ok: false, message: "로그인 정보를 확인해 주세요.", errors: errors };
  }

  var email = resolveLoginEmail(id);
  if (!email) {
    return {
      ok: false,
      message: "등록된 아이디가 아닙니다. 아이디 또는 이메일을 확인해 주세요.",
      errors: { schoolId: "아이디 또는 이메일을 확인하세요." },
    };
  }

  var authRes = await getSupabase().auth.signInWithPassword({
    email: email,
    password: pw,
  });
  if (authRes.error || !authRes.data || !authRes.data.user) {
    return {
      ok: false,
      message: formatAuthError(authRes.error),
      errors: {
        schoolId: "로그인 정보를 확인하세요.",
        password: "로그인 정보를 확인하세요.",
      },
    };
  }

  try {
    var profile = await fetchRoleSession(authRes.data.user);
    if (!profile) {
      await getSupabase().auth.signOut();
      clearSession();
      return {
        ok: false,
        message:
          "로그인에는 성공했지만 public.user_roles에서 역할, 학번, 이름을 찾지 못했습니다.",
        errors: { schoolId: "역할 정보가 없습니다." },
      };
    }
    setSession(profile);
    return { ok: true, session: profile };
  } catch (err) {
    await getSupabase().auth.signOut().catch(function () {});
    clearSession();
    return {
      ok: false,
      message: formatDbError(err),
      errors: { schoolId: "역할 조회에 실패했습니다." },
    };
  }
}

async function logoutAndRedirect() {
  try {
    await getSupabase().auth.signOut();
  } catch (e) {
    /* 세션 삭제는 이어서 진행 */
  }
  clearSession();
  location.href = "login.html";
}

/**
 * site: "A" | "B" | "ADMIN"
 * 학생 → 학생화면만 / 교수 → 교수화면만 / 관리자 → 관리자화면 + 학생·교수화면
 */
function canAccessSite(session, site) {
  if (!session) return false;
  if (site === "A") {
    return session.role === ROLES.STUDENT || session.role === ROLES.ADMIN;
  }
  if (site === "B") {
    return session.role === ROLES.PROFESSOR || session.role === ROLES.ADMIN;
  }
  if (site === "ADMIN") {
    return session.role === ROLES.ADMIN;
  }
  return false;
}

async function requireAuth(site) {
  var session = await ensureSession();
  if (!session) {
    location.replace(
      "login.html?next=" +
        encodeURIComponent(location.pathname.split("/").pop() || "login.html")
    );
    return null;
  }
  if (!canAccessSite(session, site)) {
    alert(
      SITE_LABELS[site] +
        "에는 접근할 수 없습니다. 등록된 계정 권한에 맞는 화면으로 이동합니다."
    );
    location.replace(defaultHomeForRole(session.role));
    return null;
  }
  return session;
}

function defaultHomeForRole(role) {
  if (role === ROLES.PROFESSOR) return "b.html";
  if (role === ROLES.ADMIN) return "index.html";
  return "a.html";
}

document.addEventListener("DOMContentLoaded", function () {
  var menuBtn = document.getElementById("mobile-menu-btn");
  var closeBtn = document.getElementById("mobile-close-btn");
  var backdrop = document.getElementById("mobile-backdrop");
  if (!menuBtn || !closeBtn || !backdrop) return;

  function openSidebar() {
    document.body.classList.add("sidebar-open");
    backdrop.hidden = false;
    menuBtn.setAttribute("aria-expanded", "true");
  }

  function closeSidebar() {
    document.body.classList.remove("sidebar-open");
    backdrop.hidden = true;
    menuBtn.setAttribute("aria-expanded", "false");
  }

  menuBtn.addEventListener("click", openSidebar);
  closeBtn.addEventListener("click", closeSidebar);
  backdrop.addEventListener("click", closeSidebar);

  var tabButtons = document.querySelectorAll(
    ".portal-sidebar .tab-btn, .topbar .tab-btn"
  );
  for (var i = 0; i < tabButtons.length; i++) {
    tabButtons[i].addEventListener("click", closeSidebar);
  }
});

/**
 * 학교 등록 계정 기반 가상 로그인
 * - 접속 역할 선택 없음: 등록 정보로 학생/교수/관리자 자동 판별
 * - 학생화면(a) / 교수화면(b) / 관리자화면(index) 접근 분리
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

/**
 * 학교 사이트에 등록된 가상 계정 명부
 * (실습용 — 실제 학사 DB 대신 사용)
 */
const SCHOOL_DIRECTORY = [
  // 학생
  {
    schoolId: "202211111",
    password: "student1",
    name: "재학생 1",
    role: ROLES.STUDENT,
  },
  {
    schoolId: "202211222",
    password: "student2",
    name: "재학생 2",
    role: ROLES.STUDENT,
  },
  {
    schoolId: "202211333",
    password: "student3",
    name: "재학생 3",
    role: ROLES.STUDENT,
  },
  // 교수님
  {
    schoolId: "prof01",
    password: "prof01",
    name: "담당 교수님 1",
    role: ROLES.PROFESSOR,
  },
  {
    schoolId: "prof02",
    password: "prof02",
    name: "담당 교수님 2",
    role: ROLES.PROFESSOR,
  },
  // 학과 관리자
  {
    schoolId: "admin",
    password: "admin123",
    name: "학과 관리자",
    role: ROLES.ADMIN,
  },
];

function simpleHash(text) {
  var s = String(text || "");
  var h = 2166136261;
  for (var i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ("0000000" + (h >>> 0).toString(16)).slice(-8).toUpperCase();
}

function findRegisteredUser(schoolId, password) {
  var id = String(schoolId || "").trim().toLowerCase();
  var pw = String(password || "");
  for (var i = 0; i < SCHOOL_DIRECTORY.length; i++) {
    var u = SCHOOL_DIRECTORY[i];
    if (u.schoolId.toLowerCase() === id && u.password === pw) {
      return u;
    }
  }
  return null;
}

function getSession() {
  try {
    var raw = sessionStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    var parsed = JSON.parse(raw);
    if (!parsed || !parsed.accountHash || !parsed.role) return null;
    if (!parsed.schoolId && parsed._schoolIdLocal) {
      parsed.schoolId = parsed._schoolIdLocal;
    }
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
    var u = SCHOOL_DIRECTORY[i];
    if (simpleHash(u.schoolId.toLowerCase()) === accountHash) {
      return u;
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

/**
 * 등록 계정 확인 후 역할 자동 부여
 */
function virtualLogin(schoolId, password) {
  var id = String(schoolId || "").trim();
  var pw = String(password || "");
  var errors = {};

  if (!id) errors.schoolId = "학교 아이디를 입력하세요.";
  if (!pw) errors.password = "비밀번호를 입력하세요.";

  if (Object.keys(errors).length) {
    return { ok: false, message: "로그인 정보를 확인해 주세요.", errors: errors };
  }

  var user = findRegisteredUser(id, pw);
  if (!user) {
    return {
      ok: false,
      message: "학교 사이트에 등록되지 않았거나 아이디·비밀번호가 올바르지 않습니다.",
      errors: {
        schoolId: "등록 정보를 확인하세요.",
        password: "등록 정보를 확인하세요.",
      },
    };
  }

  var accountHash = simpleHash(user.schoolId.toLowerCase());
  var session = {
    accountHash: accountHash,
    schoolId: user.schoolId,
    role: user.role,
    roleLabel: ROLE_LABELS[user.role],
    displayName: user.name,
    loggedInAt: new Date().toISOString(),
    _schoolIdLocal: user.schoolId,
    _passwordLocal: pw,
  };
  setSession(session);
  return { ok: true, session: session };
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

function requireAuth(site) {
  var session = getSession();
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

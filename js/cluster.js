/**
 * 기능2: 규칙 기반 수요 군집화·요약 및 교과목 추천 매칭 (외부 AI API 없음)
 */

function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/\s+/g, "");
}

/** 취소되지 않은 유효 수요만 반환 (공통 집계·차트·추천 기준) */
function getActiveDemands(demands) {
  return (demands || []).filter(function (d) {
    return d && !d.cancelled;
  });
}

/** 비정상 입력(욕설·자음/모음 반복·동일문자 반복·숫자/기호만·의미 없는 입력) 판별 */
function isInvalidDemandText(subject) {
  const s = String(subject || "").trim();
  const compact = normalizeText(s);
  if (!compact || compact.length < 2) return true;
  // 한글(완성형)·영문자가 하나도 없는 경우 (숫자·기호·자음/모음만 입력)
  if (!/[a-z가-힣]/.test(compact)) return true;
  // 한글 자음·모음이 2회 이상 연속 포함되는 경우 (ㅋㅋㅋ, ㄱㅎ, ㅁㄴㅇㄹ 등)
  if (/[ㄱ-ㅎㅏ-ㅣ]{2,}/.test(compact)) return true;
  // 같은 글자가 3회 이상 반복 (ㅁㅁㅁ, aaa, 111 등)
  if (/(.)\1{2,}/.test(compact)) return true;
  // 욕설·비방 기본 필터
  const badWords = ["시발", "씨발", "병신", "지랄", "개새", "존나", "닥쳐", "미친놈", "꺼져", "fuck", "shit"];
  for (let i = 0; i < badWords.length; i++) {
    if (compact.indexOf(badWords[i]) !== -1) return true;
  }
  // 무의미·장난성 단어. 문장 안에 일부만 포함된 정상 과목명(예: AI 테스트 기법)은 통과.
  const meaninglessWords = [
    "아무거나",
    "아무거",
    "몰라",
    "몰라요",
    "모름",
    "없음",
    "없어요",
    "글쎄",
    "글쎄요",
    "그냥",
    "테스트",
    "test",
    "asdf",
    "qwer",
    "1234",
    "기타",
  ];
  const meaninglessSet = {};
  for (let m = 0; m < meaninglessWords.length; m++) {
    meaninglessSet[meaninglessWords[m]] = true;
  }
  if (meaninglessSet[compact]) return true;
  const tokens = s.toLowerCase().split(/\s+/).filter(function (token) {
    return token;
  });
  if (
    tokens.length > 0 &&
    tokens.every(function (token) {
      return !!meaninglessSet[token];
    })
  ) {
    return true;
  }
  // 공백 없이 무의미 단어만 이어 붙인 경우 (테스트테스트, 그냥없음)
  const wordsByLength = meaninglessWords.slice().sort(function (a, b) {
    return b.length - a.length;
  });
  let cursor = 0;
  let pieceCount = 0;
  while (cursor < compact.length) {
    let matched = "";
    for (let w = 0; w < wordsByLength.length; w++) {
      const word = wordsByLength[w];
      if (compact.indexOf(word, cursor) === cursor) {
        matched = word;
        break;
      }
    }
    if (!matched) {
      pieceCount = 0;
      break;
    }
    cursor += matched.length;
    pieceCount += 1;
  }
  if (pieceCount > 0 && cursor === compact.length) return true;
  return false;
}

/** 동적 군집 ID 생성 (24개 정규 군집에 걸리지 않는 정상 신규 과목 요청용) */
function makeDynamicClusterId(subject) {
  const clean = String(subject || "").trim().replace(/\s+/g, " ");
  return "DYN-" + clean;
}

function assignClusterId(demand) {
  if (demand && demand.manualClusterId) {
    return demand.manualClusterId;
  }

  const subjectRaw = String((demand && demand.subject) || "").trim();
  const reasonRaw = String((demand && demand.reason) || "").trim();

  if (isInvalidDemandText(subjectRaw)) {
    return "CLU-006";
  }

  const subjectNorm = normalizeText(subjectRaw);
  const reasonNorm = normalizeText(reasonRaw);
  const subjectTokens = extractTokens([subjectRaw]);
  const expandedSubject = expandWithSynonyms(subjectTokens);
  const reasonTokens = extractTokens([reasonRaw]);

  let bestId = null;
  let bestScore = 0;

  for (let i = 0; i < CLUSTER_RULES.length; i++) {
    const rule = CLUSTER_RULES[i];
    if (rule.id === "CLU-006") continue;
    let score = 0;
    for (let j = 0; j < rule.keywords.length; j++) {
      const kw = normalizeText(rule.keywords[j]);
      if (!kw) continue;
      if (subjectNorm.indexOf(kw) !== -1) {
        score += 6;
      } else if (
        expandedSubject.some(function (e) {
          return e.token === kw || e.token.indexOf(kw) !== -1 || kw.indexOf(e.token) !== -1;
        })
      ) {
        score += 3;
      } else if (
        reasonNorm.indexOf(kw) !== -1 &&
        reasonTokens.some(function (rt) {
          return rt === kw || rt.indexOf(kw) !== -1 || kw.indexOf(rt) !== -1;
        })
      ) {
        score += 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = rule.id;
    }
  }

  if (bestId && bestScore >= 3) return bestId;
  return makeDynamicClusterId(subjectRaw);
}

function getClusterMeta(clusterId) {
  if (clusterId && String(clusterId).indexOf("DYN-") === 0) {
    const name = String(clusterId).slice(4) || "신규 주제";
    return {
      id: clusterId,
      name: name,
      keywords: [name],
    };
  }
  return (
    CLUSTER_RULES.find(function (r) {
      return r.id === clusterId;
    }) || CLUSTER_RULES[CLUSTER_RULES.length - 1]
  );
}

/**
 * 수요 배열 → 군집 요약 배열 (빈도 내림차순)
 */
function buildClusterSummaries(demands) {
  const map = {};

  CLUSTER_RULES.forEach(function (rule) {
    map[rule.id] = {
      id: rule.id,
      name: rule.name,
      keywords: rule.keywords.slice(),
      count: 0,
      grades: { 1: 0, 2: 0, 3: 0, 4: 0 },
      careers: {},
      sampleSubjects: [],
      sampleReasons: [],
      demandIds: [],
    };
  });

  getActiveDemands(demands).forEach(function (d) {
    const cid = assignClusterId(d);
    if (!map[cid]) {
      const meta = getClusterMeta(cid);
      map[cid] = {
        id: meta.id,
        name: meta.name,
        keywords: (meta.keywords || []).slice(),
        count: 0,
        grades: { 1: 0, 2: 0, 3: 0, 4: 0 },
        careers: {},
        sampleSubjects: [],
        sampleReasons: [],
        demandIds: [],
      };
    }
    const bucket = map[cid];
    bucket.count += 1;
    bucket.demandIds.push(d.id);
    if (bucket.grades[d.grade] !== undefined) {
      bucket.grades[d.grade] += 1;
    }
    bucket.careers[d.career] = (bucket.careers[d.career] || 0) + 1;
    if (bucket.sampleSubjects.indexOf(d.subject) === -1) {
      bucket.sampleSubjects.push(d.subject);
    }
    if (d.reason && bucket.sampleReasons.indexOf(d.reason) === -1) {
      bucket.sampleReasons.push(d.reason);
    }
  });

  return Object.keys(map)
    .map(function (k) {
      return map[k];
    })
    .filter(function (c) {
      return c.count > 0;
    })
    .sort(function (a, b) {
      return b.count - a.count;
    });
}

/** 특정 군집에 속한 유효 수요 목록 */
function getClusterDemands(demands, clusterId) {
  return getActiveDemands(demands).filter(function (d) {
    return assignClusterId(d) === clusterId;
  });
}

/** 군집 이동 드롭다운용 옵션 목록 (정규 군집 전체 + 활성 동적 군집) */
function getClusterMoveOptions(demands) {
  const seen = {};
  const list = [];
  CLUSTER_RULES.forEach(function (rule) {
    if (!seen[rule.id]) {
      seen[rule.id] = true;
      list.push({ id: rule.id, name: rule.name });
    }
  });
  getActiveDemands(demands).forEach(function (d) {
    const cid = assignClusterId(d);
    if (cid && String(cid).indexOf("DYN-") === 0 && !seen[cid]) {
      seen[cid] = true;
      const meta = getClusterMeta(cid);
      list.push({ id: cid, name: (meta ? meta.name : cid) + " (신규)" });
    }
  });
  return list;
}

/** 수요 항목의 군집을 수동으로 이동하고 공유 상태에 저장 */
async function moveDemandCluster(state, demandId, targetClusterId, actor) {
  if (!demandId || !targetClusterId) {
    return { ok: false, message: "이동할 군집을 선택해 주세요." };
  }
  const demand = (state.demands || []).find(function (d) {
    return d.id === demandId;
  });
  if (!demand) {
    return { ok: false, message: "해당 수요 항목을 찾을 수 없습니다." };
  }
  const prevClusterId = assignClusterId(demand);
  if (prevClusterId === targetClusterId) {
    return { ok: false, message: "이미 해당 군집에 속해 있습니다." };
  }
  demand.manualClusterId = targetClusterId;
  try {
    await saveState(state, actor || "cluster-move");
  } catch (err) {
    return { ok: false, message: formatDbError(err) };
  }
  const meta = getClusterMeta(targetClusterId);
  return {
    ok: true,
    message:
      demand.id +
      " 항목을 「" +
      (meta ? meta.name : targetClusterId) +
      "」 군집으로 이동했습니다.",
    demand: demand,
  };
}

/** 해당 학생이 이 군집에 넣은 본인 유효 수요 목록 */
function getMyDemandsInCluster(state, accountHash, clusterId) {
  if (!accountHash) return [];
  return getActiveDemands(state.demands).filter(function (d) {
    return d.accountHash === accountHash && assignClusterId(d) === clusterId;
  });
}

/** 본인이 작성한 수요가 이 군집에 포함되는지 */
function studentOwnsContentInCluster(state, accountHash, clusterId) {
  return getMyDemandsInCluster(state, accountHash, clusterId).length > 0;
}

/** 주제별 유의어·연관어 확장 테이블 (글자가 달라도 같은 내용이면 매칭) */
const TOPIC_SYNONYMS = [
  ["국제정치", "국제관계", "외교", "글로벌", "국제협력", "국제기구", "국제통상", "세계화"],
  ["비교행정", "비교정부", "비교발전", "국제개발", "개발협력", "oda"],
  ["환경", "기후", "기후변화", "탄소", "에너지", "생태"],
  ["esg", "지속가능", "삶의질"],
  ["재난", "재난관리", "안전", "위기관리", "위험사회", "위험정책", "방재", "경찰", "경찰학", "경찰행정", "소방", "소방학", "치안", "범죄학", "교정학", "국방", "안보"],
  ["실무", "공문서", "보고서", "엑셀", "엑셀실습", "문서작성", "오피스", "프레젠테이션", "실무프로젝트", "현장실습", "캡스톤", "글쓰기"],
  ["복지", "보건", "보건의료", "의료", "건강", "사회정책", "인구", "저출산", "고령화", "이민", "난민", "젠더", "여성", "소수자"],
  ["ncs", "psat", "공직적격성", "공직적성", "공무원시험", "추리논증", "상황판단", "행정논술"],
  ["ai", "인공지능", "데이터", "빅데이터", "엑셀", "디지털", "프로그래밍", "코딩", "기계학습", "머신러닝", "전자정부", "gis"],
  ["조사방법", "사회과학방법론", "행정통계", "통계", "계량분석", "계량행정", "양적분석", "서베이", "정책실험"],
  ["도시", "도시정책", "도시계획", "스마트시티", "스마트도시", "공간", "주택", "부동산", "국토"],
  ["지역", "지역개발", "지방행정", "지방자치", "지방정부", "지방정치", "지방의회", "정부간관계", "지산학"],
  ["조직", "인사", "인력관리", "성과관리", "조직관리", "인사행정", "조직행태", "조직진단", "노사관계"],
  ["행정법", "공법", "판례", "법령", "행정소송", "소송", "헌법", "행정구제"],
  ["재정", "예산", "정부회계", "회계", "재무", "재무행정", "지방재정"],
  ["공공경제", "미시경제", "거시경제", "시장과정부", "정부와기업", "경제분석", "행동경제"],
  ["규제", "규제정책", "정부규제", "규제행정", "갈등", "갈등관리"],
  ["협상", "거버넌스", "시민사회", "시민참여", "비영리", "ngo", "사회적경제"],
  ["공공감사", "감사", "행정통제", "정부부패", "행정책임"],
  ["공공리더십", "리더십", "공직윤리", "행정윤리", "행정철학", "공공철학"],
  ["과학기술", "혁신정책", "산업정책", "산업기술", "지역산업"],
  ["문화정책", "문화행정", "미디어", "미디어정책"],
  ["공기업", "공공기관", "공공서비스"],
];

/** 매칭 시 제외할 일반 불용어 (과목명·사유에 흔히 등장해 오매칭을 유발하는 단어) */
const MATCH_STOPWORDS = {
  행정: true,
  정책: true,
  정치: true,
  관계: true,
  과목: true,
  강의: true,
  수업: true,
  개설: true,
  개편: true,
  필요: true,
  희망: true,
  준비: true,
  기초: true,
  심화: true,
  이론: true,
  사례: true,
  연구: true,
  관리: true,
  분석: true,
  분야: true,
  전공: true,
  학과: true,
  학생: true,
  교육: true,
  과정: true,
  공공: true,
  사회: true,
  문제: true,
  대비: true,
  요청: true,
  관련: true,
  배우: true,
  관심: true,
  시험: true,
};

/** 입력 텍스트에서 전체 정규화 문자열 + 공백·기호 분리 2글자 이상 토큰 추출 */
function extractTokens(list) {
  const seen = {};
  const out = [];
  function add(t) {
    if (!t || t.length < 2 || MATCH_STOPWORDS[t] || seen[t]) return;
    seen[t] = true;
    out.push(t);
  }
  (list || []).forEach(function (item) {
    const raw = String(item || "").toLowerCase();
    add(normalizeText(raw));
    raw
      .split(/[\s·,/()\-:+&]+/)
      .map(normalizeText)
      .forEach(add);
  });
  return out;
}

/** 유의어·연관어 테이블로 토큰 확장 */
function expandWithSynonyms(tokens) {
  const seen = {};
  const expanded = [];
  tokens.forEach(function (t) {
    if (!seen[t]) {
      seen[t] = true;
      expanded.push({ token: t, weight: 2 });
    }
  });
  TOPIC_SYNONYMS.forEach(function (group) {
    const normGroup = group.map(normalizeText);
    const matched = tokens.some(function (t) {
      return normGroup.some(function (g) {
        return t === g || t.indexOf(g) !== -1 || g.indexOf(t) !== -1;
      });
    });
    if (!matched) return;
    normGroup.forEach(function (g) {
      if (!seen[g]) {
        seen[g] = true;
        expanded.push({ token: g, weight: 1 });
      }
    });
  });
  return expanded;
}

/** DB에서 불러온 타대학 참고 과목. 추천 목록은 PEER_COURSES를 먼저 채우고, 이 목록은 부족할 때만 보충합니다. */
var DYNAMIC_PEER_COURSES = null;

function setDynamicPeerCourses(list) {
  DYNAMIC_PEER_COURSES = list && list.length ? list : null;
}

function isExcludedPeerDepartment(department) {
  var text = String(department || "");
  return (
    text.indexOf("경찰") !== -1 ||
    text.indexOf("보건") !== -1 ||
    text.indexOf("소방") !== -1
  );
}

/** 전국 DB만 걸러 반환합니다. 추천 목록 선정은 matchCoursesForCluster에서 PEER_COURSES를 먼저 채웁니다. */
function getRecommendationPeerCourses() {
  if (!DYNAMIC_PEER_COURSES || !DYNAMIC_PEER_COURSES.length) return PEER_COURSES;
  var filtered = DYNAMIC_PEER_COURSES.filter(function (course) {
    if (String(course.university || "").trim() === "가천대학교") return false;
    if (isExcludedPeerDepartment(course.department)) return false;
    return true;
  });
  return filtered.length ? filtered : PEER_COURSES;
}

/**
 * 과목 점수 계산
 * - 과목명(course.name) 직접 포함/일치에 높은 가중치 (+3배)
 * - course.keywords 일치에 기본 가중치 (+1배)
 * - course.description 토큰도 키워드와 같은 보조 점수로 반영
 */
function scoreCourseAgainstKeys(course, weightedKeys) {
  const nameNorm = normalizeText(course.name || "");
  const nameTokens = extractTokens([course.name || ""]);
  const keywordTokens = extractTokens(course.keywords || []);
  var descriptionTokens = [];
  if (course.description) {
    if (!course._descriptionTokenCache) {
      course._descriptionTokenCache = extractTokens([course.description]);
    }
    descriptionTokens = course._descriptionTokenCache;
  }

  let score = 0;
  weightedKeys.forEach(function (entry) {
    const ck = entry.token;
    const w = entry.weight;
    if (!ck) return;

    // 1) 과목명 직접 일치/포함 (+3배 가중치)
    if (nameNorm === ck || nameNorm.indexOf(ck) !== -1) {
      score += 6 * w;
    } else {
      for (let i = 0; i < nameTokens.length; i++) {
        const nt = nameTokens[i];
        if (nt === ck) {
          score += 5 * w;
          break;
        }
        if (ck.indexOf(nt) !== -1 || nt.indexOf(ck) !== -1) {
          score += 3 * w;
          break;
        }
      }
    }

    // 2) 키워드 일치 (+1배 가중치)
    for (let j = 0; j < keywordTokens.length; j++) {
      const ok = keywordTokens[j];
      if (ck === ok) {
        score += 2 * w;
        break;
      }
      if (ck.indexOf(ok) !== -1 || ok.indexOf(ck) !== -1) {
        score += 1 * w;
        break;
      }
    }

    // 3) 과목 설명 토큰도 키워드와 같은 보조 점수
    for (let d = 0; d < descriptionTokens.length; d++) {
      const descToken = descriptionTokens[d];
      if (ck === descToken) {
        score += 2 * w;
        break;
      }
      if (ck.indexOf(descToken) !== -1 || descToken.indexOf(ck) !== -1) {
        score += 1 * w;
        break;
      }
    }
  });
  return score;
}

function collapsePeersByName(scored) {
  var bestByName = {};
  var order = [];
  scored.forEach(function (hit) {
    var key = normalizeText(hit.course && hit.course.name);
    if (!key) return;
    if (!bestByName[key]) {
      bestByName[key] = hit;
      order.push(key);
      return;
    }
    if (hit.score > bestByName[key].score) bestByName[key] = hit;
  });
  return order
    .map(function (key) {
      return bestByName[key];
    })
    .sort(function (a, b) {
      return b.score - a.score;
    });
}

function peerCourseWithUniversityCount(course, universityMap) {
  var key = normalizeText(course && course.name);
  var universities = universityMap[key] ? Object.keys(universityMap[key]) : [];
  if (universities.length < 2) return course;
  var copy = Object.assign({}, course);
  var representative = String(course.university || "").trim() || universities[0];
  copy.university = representative + " 외 " + (universities.length - 1) + "개 대학";
  copy.department = "";
  return copy;
}

function addPeerUniversityNames(map, courses) {
  (courses || []).forEach(function (course) {
    var nameKey = normalizeText(course && course.name);
    if (!nameKey) return;
    if (!map[nameKey]) map[nameKey] = {};
    var university = String(course.university || "").trim();
    if (university) map[nameKey][university] = true;
  });
}

function scorePeerPool(pool, peerWeightedKeys) {
  return collapsePeersByName(
    (pool || [])
      .map(function (course) {
        return {
          course: course,
          score: scoreCourseAgainstKeys(course, peerWeightedKeys),
        };
      })
      .filter(function (hit) {
        return hit.score >= 6;
      })
  );
}

var MAX_ALL_RECOMMEND_COURSES = 15;

/**
 * PEER 과목이라도 같은 과목명의 DB 행이 있으면 설명·연도·학기·개설 구분을 합칩니다.
 */
function mergeDynamicCourseFields(course) {
  if (!course || !DYNAMIC_PEER_COURSES || !DYNAMIC_PEER_COURSES.length) return course;
  var key = normalizeText(course.name);
  if (!key) return course;
  var db = null;
  for (var i = 0; i < DYNAMIC_PEER_COURSES.length; i++) {
    var row = DYNAMIC_PEER_COURSES[i];
    if (row && normalizeText(row.name) === key) {
      db = row;
      break;
    }
  }
  if (!db) return course;
  var copy = Object.assign({}, course);
  if (db.description) copy.description = db.description;
  if (db.year != null && String(db.year).trim() !== "") copy.year = db.year;
  if (db.semester != null && String(db.semester).trim() !== "") copy.semester = db.semester;
  if (db.courseStatus) copy.courseStatus = db.courseStatus;
  return copy;
}

/**
 * 한 풀에서 조건에 맞는 추천 과목을 최대 15개까지 채웁니다.
 * 세부 수요 최고점 10점 이상, 군집 점수 6점 이상이면서 그 풀 최상위 점수의 65% 이상인 과목만 담습니다.
 */
function fillRecommendCoursesFromPool(pool, subjects, peerWeightedKeys, recommendCourses, pickedNames, peerUniversityMap) {
  if (!pool || !pool.length || recommendCourses.length >= MAX_ALL_RECOMMEND_COURSES) return [];
  var peerScored = scorePeerPool(pool, peerWeightedKeys);

  function pickCourse(course) {
    var nameKey = normalizeText(course && course.name);
    if (!course || !nameKey || pickedNames[nameKey] || recommendCourses.length >= MAX_ALL_RECOMMEND_COURSES) {
      return;
    }
    pickedNames[nameKey] = true;
    recommendCourses.push(
      mergeDynamicCourseFields(peerCourseWithUniversityCount(course, peerUniversityMap))
    );
  }

  if (subjects.length > 0) {
    subjects.forEach(function (subj) {
      var subTokens = extractTokens([subj]);
      if (!subTokens.length) return;
      var subKeys = expandWithSynonyms(subTokens);
      var best = null;
      var bestScore = 0;
      pool.forEach(function (course) {
        var sc = scoreCourseAgainstKeys(course, subKeys);
        if (sc > bestScore) {
          bestScore = sc;
          best = course;
        }
      });
      if (best && bestScore >= 10) pickCourse(best);
    });
  }

  if (peerScored.length > 0) {
    var topScore = peerScored[0].score;
    pickCourse(peerScored[0].course);
    for (var i = 1; i < peerScored.length && recommendCourses.length < MAX_ALL_RECOMMEND_COURSES; i++) {
      if (peerScored[i].score >= topScore * 0.65) pickCourse(peerScored[i].course);
    }
  }
  return peerScored;
}

/**
 * 군집 ↔ 교과목 매칭
 * - 개편 추천: 가천대 현행 과목과 핵심 주제·학생 입력 과목명이 맞을 때
 * - 개설 추천: 가천대에 대응 과목이 없을 때 → 현행란은 "-", 추천란에는 타대학 과목 1~3개
 */
function matchCoursesForCluster(cluster) {
  if (cluster.id === "CLU-006") {
    return {
      matchType: "개설 비추천",
      matchedCourse: null,
      recommendCourse: null,
      recommendCourses: [],
      allRecommendCourses: [],
      allHits: [],
    };
  }
  const coreList = (cluster.keywords || [])
    .concat([cluster.name || ""])
    .concat(cluster.sampleSubjects || []);

  // 현행 과목은 오매칭 방지를 위해 군집 핵심 키워드 + 학생 입력 과목명(subject) 중심으로만 판별
  const coreTokens = extractTokens(coreList);
  const currentWeightedKeys = expandWithSynonyms(coreTokens);

  // 타대학 추천은 요청 사유(reason)까지 보조 반영
  const peerWeightedKeys = currentWeightedKeys.slice();
  extractTokens(cluster.sampleReasons || []).forEach(function (t) {
    if (!peerWeightedKeys.some(function (w) { return w.token === t; })) {
      peerWeightedKeys.push({ token: t, weight: 1 });
    }
  });

  const currentScored = COURSES.map(function (course) {
    return { course: course, score: scoreCourseAgainstKeys(course, currentWeightedKeys) };
  })
    .filter(function (h) {
      return h.score >= 8;
    })
    .sort(function (a, b) {
      return b.score - a.score;
    });

  const peerUniversityMap = {};
  addPeerUniversityNames(peerUniversityMap, PEER_COURSES);
  addPeerUniversityNames(peerUniversityMap, DYNAMIC_PEER_COURSES);

  const recommendCourses = [];
  const pickedNames = {};
  const subjects = cluster.sampleSubjects || [];
  const peerScored = fillRecommendCoursesFromPool(
    PEER_COURSES,
    subjects,
    peerWeightedKeys,
    recommendCourses,
    pickedNames,
    peerUniversityMap
  );
  var dynamicScored = [];
  if (
    recommendCourses.length < MAX_ALL_RECOMMEND_COURSES &&
    DYNAMIC_PEER_COURSES &&
    DYNAMIC_PEER_COURSES.length
  ) {
    dynamicScored = fillRecommendCoursesFromPool(
      DYNAMIC_PEER_COURSES,
      subjects,
      peerWeightedKeys,
      recommendCourses,
      pickedNames,
      peerUniversityMap
    );
  }

  var allRecommendCourses = recommendCourses.slice(0, MAX_ALL_RECOMMEND_COURSES);
  var previewCourses = allRecommendCourses.slice(0, 3);

  let matchType;
  let primary = null;

  if (currentScored.length > 0) {
    primary = currentScored[0].course;
    matchType = "개편 추천";
  } else {
    matchType = "개설 추천";
    primary = null;
  }

  return {
    matchType: matchType,
    matchedCourse: primary,
    recommendCourse: previewCourses[0] || null,
    recommendCourses: previewCourses,
    allRecommendCourses: allRecommendCourses,
    allHits: currentScored.concat(peerScored, dynamicScored),
  };
}

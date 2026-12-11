/**
 * 5조 MVP — 가상 데이터 & 공통 상수
 * 외부 설치·API 없음. 식별정보는 비공개 원칙.
 */

const CAREERS = ["공무원", "공기업", "사기업", "대학원", "기타"];

const DECISION_STATUS = {
  OPEN: "개설",
  REVISE: "개편",
  REJECT: "미반영",
};

/** 이전 버전 호환 (반영 → 개설, 대체 → 미반영) */
function normalizeStatus(status) {
  if (status === "반영") return DECISION_STATUS.OPEN;
  if (status === "대체") return DECISION_STATUS.REJECT;
  return status;
}

const REASON_CODES = [
  {
    code: "OPEN_NEW",
    label: "신규 개설 반영",
    defaultText: "수요가 높아 신규 교과목 개설을 추진하기로 함.",
  },
  {
    code: "REVISE_CONTENT",
    label: "기존 과목 내용 개편 반영",
    defaultText: "기존 개설 교과목에 관련 내용 및 실습을 보강(개편)하기로 함.",
  },
  {
    code: "SUBSTITUTE_OTHER",
    label: "타과·교양과목 대체 수강 가능",
    defaultText: "현행 타과·교양 또는 연계 교과목 수강으로 대체 가능함.",
  },
  {
    code: "FACULTY_LIMIT",
    label: "교원·강사 여건 제약",
    defaultText: "전임교원 및 강사 여건상 신규 개설이 어려움.",
  },
  {
    code: "BUDGET_LIMIT",
    label: "예산·강의실 제약",
    defaultText: "예산 및 강의실 운영 여건상 신규 개설이 어려움.",
  },
  {
    code: "SIMILAR_EXISTS",
    label: "유사과목 기개설",
    defaultText: "유사한 내용을 다루는 교과목이 이미 개설되어 있음.",
  },
  {
    code: "OTHER",
    label: "기타",
    defaultText: "",
  },
];

/** 키워드 → 군집 매핑 규칙 (24개 정규 군집 + 1개 기타 군집, 외부 AI 대체) */
const CLUSTER_RULES = [
  {
    id: "CLU-001",
    name: "행정법·공법·법학",
    keywords: ["행정법", "공법", "판례", "법령", "행정소송", "행정구제", "헌법", "법학", "민법", "형법", "상법"],
  },
  {
    id: "CLU-002",
    name: "NCS·PSAT·공직시험",
    keywords: ["ncs", "psat", "공직적격성", "공직적성", "시험", "공무원시험", "정보해석", "상황판단", "추리논증", "행정논술"],
  },
  {
    id: "CLU-003",
    name: "도시·국토정책",
    keywords: ["도시", "도시행정", "도시정책", "도시계획", "스마트도시", "스마트시티", "주택", "커뮤니티개발", "국토", "공간"],
  },
  {
    id: "CLU-004",
    name: "AI·데이터·디지털정부",
    keywords: ["ai", "인공지능", "데이터", "빅데이터", "gis", "디지털", "전자정부", "e거버넌스", "4차산업혁명", "기계학습", "프로그래밍"],
  },
  {
    id: "CLU-005",
    name: "조직·인사·성과관리",
    keywords: ["조직", "조직행태", "조직구조", "조직진단", "인사", "인사행정", "인력관리", "노사관계", "성과관리", "성과"],
  },
  {
    id: "CLU-007",
    name: "조사방법론·행정통계·계량분석",
    keywords: ["조사방법", "사회과학방법론", "통계", "행정통계", "계량분석", "계량행정", "양적분석", "서베이", "정책실험"],
  },
  {
    id: "CLU-008",
    name: "정책학·정책분석·평가",
    keywords: ["정책학", "정책형성", "정책집행", "정책기획", "전략기획", "정책분석", "정책평가", "근거기반정책", "의사결정", "공공선택"],
  },
  {
    id: "CLU-009",
    name: "정부규제·갈등관리",
    keywords: ["규제", "규제정책", "정부규제", "규제행정", "규제관리", "갈등", "갈등관리"],
  },
  {
    id: "CLU-010",
    name: "공공감사·행정통제",
    keywords: ["감사", "공공감사", "행정통제", "정부부패", "행정책임"],
  },
  {
    id: "CLU-011",
    name: "협상·거버넌스·시민사회",
    keywords: ["협상", "거버넌스", "협력적거버넌스", "시민사회", "시민참여", "비영리", "ngo", "자원봉사", "사회적경제"],
  },
  {
    id: "CLU-012",
    name: "공공리더십·공직윤리",
    keywords: ["리더십", "공공리더십", "공직윤리", "행정윤리", "행정철학", "공공철학", "공공가치"],
  },
  {
    id: "CLU-013",
    name: "재정·예산·정부회계",
    keywords: ["재정", "재무", "재무행정", "예산", "정부회계", "지방재정"],
  },
  {
    id: "CLU-014",
    name: "공공경제·시장경제",
    keywords: ["공공경제", "미시경제", "거시경제", "시장과정부", "정부와기업", "경제분석", "행동경제"],
  },
  {
    id: "CLU-015",
    name: "지역·지방자치",
    keywords: ["지역", "지역개발", "지방행정", "지방자치", "지방정부", "지방정치", "지방의회", "정부간관계", "지산학"],
  },
  {
    id: "CLU-016",
    name: "복지·사회·인구정책",
    keywords: ["복지", "복지행정", "복지정책", "복지국가", "사회복지", "사회정책", "보건", "보건의료", "인구", "이민", "난민", "여성", "젠더", "소수자"],
  },
  {
    id: "CLU-017",
    name: "환경·기후·에너지정책",
    keywords: ["환경", "환경정책", "환경행정", "기후", "탄소", "에너지"],
  },
  {
    id: "CLU-018",
    name: "국제·외교·통상",
    keywords: ["국제", "국제정치", "국제관계", "외교", "글로벌", "국제통상", "세계화"],
  },
  {
    id: "CLU-019",
    name: "비교행정·국제개발협력",
    keywords: ["비교행정", "비교정부", "비교발전", "국제개발", "개발협력", "oda"],
  },
  {
    id: "CLU-020",
    name: "과학기술·산업정책",
    keywords: ["과학기술", "혁신정책", "산업정책", "산업기술", "지역산업"],
  },
  {
    id: "CLU-021",
    name: "문화·미디어정책",
    keywords: ["문화정책", "문화행정", "미디어", "미디어정책"],
  },
  {
    id: "CLU-022",
    name: "재난·위기관리·치안·안전행정",
    keywords: ["재난", "재난관리", "위기관리", "위험사회", "위험정책", "안전", "경찰", "경찰학", "경찰행정", "소방", "소방학", "치안", "범죄학", "교정학", "국방", "안보"],
  },
  {
    id: "CLU-023",
    name: "공기업·공공기관",
    keywords: ["공기업", "공공기관", "공공서비스"],
  },
  {
    id: "CLU-024",
    name: "ESG·지속가능경영",
    keywords: ["esg", "지속가능", "삶의질"],
  },
  {
    id: "CLU-025",
    name: "행정학 기초·이론·한국행정",
    keywords: ["행정학개론", "행정이론", "한국정부", "한국행정", "행정사", "민주주의", "관료제", "대통령"],
  },
  {
    id: "CLU-026",
    name: "행정실무·공문서·엑셀실습",
    keywords: ["실무", "공문서", "보고서", "엑셀", "엑셀실습", "문서작성", "오피스", "프레젠테이션", "실무프로젝트", "현장실습", "캡스톤"],
  },
  {
    id: "CLU-006",
    name: "기타·미분류",
    keywords: [],
  },
];

/**
 * 현행 과목: 가천대 법과대학 행정학과 개설과목 (공식 설명회 교육과정표 기준, 34과목)
 * 출처: 가천대 행정학과 개설과목.pdf
 */
const COURSES = [
  { id: "CRS-G01", name: "행정학개론", type: "전공", term: "1-1", keywords: ["행정", "기초", "개론"], source: "현행", university: "가천대학교" },
  { id: "CRS-G02", name: "행정과 경제", type: "전공", term: "1-1", keywords: ["경제", "행정"], source: "현행", university: "가천대학교" },
  { id: "CRS-G03", name: "정책학원론", type: "전공", term: "1-2", keywords: ["정책", "정책과정"], source: "현행", university: "가천대학교" },
  { id: "CRS-G04", name: "행정과 정치", type: "전공", term: "1-2", keywords: ["정치", "행정"], source: "현행", university: "가천대학교" },
  { id: "CRS-G05", name: "한국정부론", type: "전공", term: "2-1", keywords: ["정부", "한국"], source: "현행", university: "가천대학교" },
  { id: "CRS-G06", name: "인사행정론", type: "전공", term: "2-1", keywords: ["인사", "인사행정"], source: "현행", university: "가천대학교" },
  { id: "CRS-G07", name: "제도와 거버넌스", type: "전공", term: "2-1", keywords: ["제도", "거버넌스"], source: "현행", university: "가천대학교" },
  { id: "CRS-G08", name: "행정조직론", type: "전공", term: "2-1", keywords: ["조직", "조직관리", "행정조직"], source: "현행", university: "가천대학교" },
  { id: "CRS-G09", name: "행정법총론", type: "전공", term: "2-1", keywords: ["행정법", "공법", "법령", "판례", "행정소송"], source: "현행", university: "가천대학교" },
  { id: "CRS-G10", name: "공공인재개발론", type: "전공", term: "2-2", keywords: ["인재", "개발"], source: "현행", university: "가천대학교" },
  { id: "CRS-G11", name: "재무행정론", type: "전공", term: "2-2", keywords: ["재무", "예산", "재정"], source: "현행", university: "가천대학교" },
  { id: "CRS-G12", name: "지방행정론", type: "전공", term: "2-2", keywords: ["지방", "지역"], source: "현행", university: "가천대학교" },
  { id: "CRS-G13", name: "정부회계학", type: "전공", term: "2-2", keywords: ["회계", "정부"], source: "현행", university: "가천대학교" },
  { id: "CRS-G14", name: "현대행정이론", type: "전공", term: "2-2", keywords: ["행정이론", "현대행정"], source: "현행", university: "가천대학교" },
  { id: "CRS-G15", name: "복지행정론", type: "전공", term: "3-1", keywords: ["복지", "복지행정"], source: "현행", university: "가천대학교" },
  { id: "CRS-G16", name: "공공재정학", type: "전공", term: "3-1", keywords: ["재정", "공공재정"], source: "현행", university: "가천대학교" },
  { id: "CRS-G17", name: "정부간관계론", type: "전공", term: "3-1", keywords: ["정부간", "관계"], source: "현행", university: "가천대학교" },
  { id: "CRS-G18", name: "공공정책과정론", type: "전공", term: "3-1", keywords: ["정책과정", "공공정책"], source: "현행", university: "가천대학교" },
  { id: "CRS-G19", name: "행정조사방법론", type: "전공", term: "3-1", keywords: ["조사", "방법론", "통계"], source: "현행", university: "가천대학교" },
  { id: "CRS-G20", name: "P-실무프로젝트", type: "전공", term: "3-2", keywords: ["실무", "프로젝트"], source: "현행", university: "가천대학교" },
  { id: "CRS-G21", name: "공기업론", type: "전공", term: "3-2", keywords: ["공기업"], source: "현행", university: "가천대학교" },
  { id: "CRS-G22", name: "지방자치론", type: "전공", term: "3-2", keywords: ["지방자치", "자치"], source: "현행", university: "가천대학교" },
  { id: "CRS-G23", name: "공공조직행태론", type: "전공", term: "3-2", keywords: ["조직행태", "조직", "행태"], source: "현행", university: "가천대학교" },
  { id: "CRS-G24", name: "행정통계학", type: "전공", term: "3-2", keywords: ["통계", "데이터", "분석"], source: "현행", university: "가천대학교" },
  { id: "CRS-G25", name: "공공윤리와 리더십", type: "전공", term: "4-1", keywords: ["윤리", "리더십", "성과"], source: "현행", university: "가천대학교" },
  { id: "CRS-G26", name: "지방자치세미나", type: "전공", term: "4-1", keywords: ["지방자치", "세미나"], source: "현행", university: "가천대학교" },
  { id: "CRS-G27", name: "과학기술공공관리론", type: "전공", term: "4-1", keywords: ["과학기술", "공공관리"], source: "현행", university: "가천대학교" },
  { id: "CRS-G28", name: "행정개혁론", type: "전공", term: "4-1", keywords: ["개혁", "행정개혁"], source: "현행", university: "가천대학교" },
  { id: "CRS-G29", name: "공공갈등관리와 협상론", type: "전공", term: "4-2", keywords: ["갈등", "협상"], source: "현행", university: "가천대학교" },
  { id: "CRS-G30", name: "공공데이터관리론", type: "전공", term: "4-2", keywords: ["데이터", "디지털", "공공데이터", "ai", "엑셀", "빅데이터"], source: "현행", university: "가천대학교" },
  { id: "CRS-G31", name: "복지정책세미나", type: "전공", term: "4-2", keywords: ["복지정책", "복지"], source: "현행", university: "가천대학교" },
  { id: "CRS-G32", name: "정책분석평가론", type: "전공", term: "4-2", keywords: ["정책분석", "평가"], source: "현행", university: "가천대학교" },
  { id: "CRS-G33", name: "지역개발론", type: "전공", term: "4-2", keywords: ["지역", "도시", "개발", "도시정책"], source: "현행", university: "가천대학교" },
  { id: "CRS-G34", name: "행정사례세미나", type: "전공", term: "4-2", keywords: ["사례", "세미나"], source: "현행", university: "가천대학교" },
];

/**
 * 타대학 참고 과목: 주요대학 행정학과 개설과목.pdf 기반
 * university 필드에 참고 대학명 표기
 */
const PEER_COURSES = [
  // 1. 행정법·공법·법학
  { id: "CRS-P01", name: "행정법각론", type: "참고(타대학)", term: "-", keywords: ["행정법", "공법", "법령", "판례", "행정구제"], source: "타대학", university: "성균관대학교", department: "행정학과" },
  { id: "CRS-P02", name: "공공관리자를위한행정법Ⅰ·Ⅱ", type: "참고(타대학)", term: "-", keywords: ["행정법", "공법", "행정소송", "판례", "법령"], source: "타대학", university: "고려대학교", department: "행정학과" },
  { id: "CRS-P16", name: "소송과 실무", type: "참고(타대학)", term: "-", keywords: ["소송", "행정소송", "법령", "판례", "법률", "실무"], source: "타대학", university: "중앙대학교", department: "공공인재학부" },
  { id: "CRS-P17", name: "행정구제법", type: "참고(타대학)", term: "-", keywords: ["행정구제", "행정소송", "행정법", "공법", "권리구제"], source: "타대학", university: "부산대학교", department: "행정학과" },
  { id: "CRS-P18", name: "공법연습", type: "참고(타대학)", term: "-", keywords: ["공법", "헌법", "행정법", "판례", "법령"], source: "타대학", university: "세종대학교", department: "행정학과" },
  { id: "CRS-P19", name: "헌법", type: "참고(타대학)", term: "-", keywords: ["헌법", "공법", "기본권", "법령"], source: "타대학", university: "성균관대학교", department: "행정학과" },
  { id: "CRS-P61", name: "경찰행정학 1·2", type: "참고(타대학)", term: "-", keywords: ["경찰행정", "경찰", "치안", "공법", "형사법"], source: "타대학", university: "인하대학교", department: "행정학과" },

  // 2. NCS·PSAT·공직시험
  { id: "CRS-P03", name: "공직과 PSAT", type: "참고(타대학)", term: "-", keywords: ["psat", "시험", "공직", "공무원시험", "언어논리", "자료해석"], source: "타대학", university: "성균관대학교", department: "행정학과" },
  { id: "CRS-P04", name: "행정과 PSAT", type: "참고(타대학)", term: "-", keywords: ["psat", "시험", "공무원시험", "공직", "적성"], source: "타대학", university: "동국대학교", department: "행정학전공" },
  { id: "CRS-P20", name: "NCS특강", type: "참고(타대학)", term: "-", keywords: ["ncs", "취업", "시험", "직업기초능력", "공직시험"], source: "타대학", university: "인천대학교", department: "행정학과" },
  { id: "CRS-P21", name: "PSAT입문", type: "참고(타대학)", term: "-", keywords: ["psat", "공무원시험", "시험", "공직", "입문"], source: "타대학", university: "가톨릭대학교", department: "행정학과" },
  { id: "CRS-P05", name: "공직적격성론 1·2", type: "참고(타대학)", term: "-", keywords: ["공직적격성", "psat", "ncs", "시험", "공무원시험"], source: "타대학", university: "인하대학교", department: "행정학과" },
  { id: "CRS-P22", name: "추리논증", type: "참고(타대학)", term: "-", keywords: ["추리논증", "논리", "psat", "시험"], source: "타대학", university: "중앙대학교", department: "공공인재학부" },
  { id: "CRS-P23", name: "상황판단", type: "참고(타대학)", term: "-", keywords: ["상황판단", "psat", "ncs", "시험"], source: "타대학", university: "중앙대학교", department: "공공인재학부" },
  { id: "CRS-P62", name: "행정논술", type: "참고(타대학)", term: "-", keywords: ["행정논술", "논술", "시험", "공무원시험"], source: "타대학", university: "부산대학교", department: "행정학과" },

  // 3. 도시·국토정책
  { id: "CRS-P06", name: "스마트도시", type: "참고(타대학)", term: "-", keywords: ["도시", "스마트시티", "스마트도시", "도시정책", "공간"], source: "타대학", university: "성균관대학교", department: "행정학과" },
  { id: "CRS-P07", name: "도시정책론", type: "참고(타대학)", term: "-", keywords: ["도시", "도시정책", "도시계획", "공간"], source: "타대학", university: "중앙대학교", department: "공공인재학부" },
  { id: "CRS-P24", name: "도시계획론", type: "참고(타대학)", term: "-", keywords: ["도시계획", "도시", "공간", "국토"], source: "타대학", university: "고려대학교", department: "행정학과" },
  { id: "CRS-P25", name: "국토공간관리", type: "참고(타대학)", term: "-", keywords: ["국토", "공간", "도시", "부동산"], source: "타대학", university: "경희대학교", department: "행정학과" },
  { id: "CRS-P26", name: "주택과커뮤니티개발", type: "참고(타대학)", term: "-", keywords: ["주택", "부동산", "주거", "커뮤니티개발", "도시"], source: "타대학", university: "성균관대학교", department: "행정학과" },
  { id: "CRS-P27", name: "미래도시혁신과관리", type: "참고(타대학)", term: "-", keywords: ["도시", "미래도시", "스마트시티", "도시행정"], source: "타대학", university: "숭실대학교", department: "행정학부" },

  // 4. AI·데이터·디지털정부
  { id: "CRS-P08", name: "AI행정과데이터분석", type: "참고(타대학)", term: "-", keywords: ["ai", "인공지능", "데이터", "엑셀", "빅데이터", "디지털", "데이터분석"], source: "타대학", university: "한양대학교", department: "행정학과" },
  { id: "CRS-P09", name: "공공데이터사이언스개론", type: "참고(타대학)", term: "-", keywords: ["데이터", "데이터사이언스", "ai", "빅데이터", "분석"], source: "타대학", university: "중앙대학교", department: "공공인재학부" },
  { id: "CRS-P10", name: "기계학습과행정혁신", type: "참고(타대학)", term: "-", keywords: ["기계학습", "머신러닝", "ai", "인공지능", "데이터", "디지털"], source: "타대학", university: "고려대학교", department: "행정학과" },
  { id: "CRS-P11", name: "인공지능과공공정책", type: "참고(타대학)", term: "-", keywords: ["인공지능", "ai", "디지털", "데이터"], source: "타대학", university: "경희대학교", department: "행정학과" },
  { id: "CRS-P15", name: "디지털정부와정보체계", type: "참고(타대학)", term: "-", keywords: ["디지털", "디지털정부", "전자정부", "정보체계", "데이터", "e거버넌스"], source: "타대학", university: "성균관대학교", department: "행정학과" },
  { id: "CRS-P28", name: "행정데이터분석을위한프로그래밍", type: "참고(타대학)", term: "-", keywords: ["프로그래밍", "코딩", "파이썬", "데이터", "데이터분석", "ai"], source: "타대학", university: "고려대학교", department: "행정학과" },
  { id: "CRS-P30", name: "빅데이터 정책설계와 분석", type: "참고(타대학)", term: "-", keywords: ["빅데이터", "데이터", "데이터분석", "ai", "엑셀"], source: "타대학", university: "인하대학교", department: "행정학과" },
  { id: "CRS-P31", name: "GIS 기반 행정자료분석", type: "참고(타대학)", term: "-", keywords: ["gis", "공간데이터", "데이터", "자료분석", "지도"], source: "타대학", university: "부산대학교", department: "행정학과" },

  // 5. 조직·인사·성과관리
  { id: "CRS-P12", name: "조직행태론", type: "참고(타대학)", term: "-", keywords: ["조직", "조직행태", "성과", "조직관리"], source: "타대학", university: "연세대학교", department: "행정학과" },
  { id: "CRS-P13", name: "인력관리론", type: "참고(타대학)", term: "-", keywords: ["인사", "인력관리", "인사행정", "인적자원", "채용"], source: "타대학", university: "연세대학교", department: "행정학과" },
  { id: "CRS-P14", name: "성과관리론", type: "참고(타대학)", term: "-", keywords: ["성과", "성과관리", "조직", "평가"], source: "타대학", university: "한양대학교", department: "행정학과" },
  { id: "CRS-P33", name: "조직진단과 사례분석", type: "참고(타대학)", term: "-", keywords: ["조직진단", "조직", "조직구조", "성과"], source: "타대학", university: "가톨릭대학교", department: "행정학과" },
  { id: "CRS-P63", name: "공공노사관계론", type: "참고(타대학)", term: "-", keywords: ["노사관계", "인사", "인사행정", "노동", "조직"], source: "타대학", university: "이화여자대학교", department: "행정학과" },

  // 6. 조사방법론·행정통계·계량분석
  { id: "CRS-P29", name: "생성형 AI를 활용한 조사방법론", type: "참고(타대학)", term: "-", keywords: ["조사방법", "조사방법론", "통계", "ai", "서베이"], source: "타대학", university: "부산대학교", department: "행정학과" },
  { id: "CRS-P64", name: "행정통계분석", type: "참고(타대학)", term: "-", keywords: ["행정통계", "통계", "계량분석", "양적분석", "조사방법"], source: "타대학", university: "고려대학교", department: "행정학과" },
  { id: "CRS-P65", name: "행정계량분석", type: "참고(타대학)", term: "-", keywords: ["계량분석", "계량행정", "통계", "양적분석", "조사방법"], source: "타대학", university: "한양대학교", department: "행정학과" },
  { id: "CRS-P66", name: "서베이데이터수집론", type: "참고(타대학)", term: "-", keywords: ["서베이", "설문", "조사방법", "통계", "데이터"], source: "타대학", university: "한양대학교", department: "행정학과" },
  { id: "CRS-P67", name: "정책실험론", type: "참고(타대학)", term: "-", keywords: ["정책실험", "실험", "조사방법", "양적분석", "계량분석"], source: "타대학", university: "한양대학교", department: "행정학과" },

  // 7. 정책학·정책분석·평가
  { id: "CRS-P68", name: "근거기반정책론", type: "참고(타대학)", term: "-", keywords: ["근거기반정책", "정책분석", "정책평가", "정책학"], source: "타대학", university: "중앙대학교", department: "공공인재학부" },
  { id: "CRS-P32", name: "전략적기획과성과관리", type: "참고(타대학)", term: "-", keywords: ["전략기획", "정책기획", "성과관리", "정책평가"], source: "타대학", university: "성균관대학교", department: "행정학과" },
  { id: "CRS-P69", name: "공공의사결정론", type: "참고(타대학)", term: "-", keywords: ["의사결정", "정책학", "정책형성", "공공선택"], source: "타대학", university: "연세대학교", department: "행정학과" },
  { id: "CRS-P70", name: "정책집행론", type: "참고(타대학)", term: "-", keywords: ["정책집행", "정책학", "정책분석", "정책평가"], source: "타대학", university: "연세대학교", department: "행정학과" },
  { id: "CRS-P71", name: "공공선택론입문", type: "참고(타대학)", term: "-", keywords: ["공공선택", "의사결정", "정책학", "정책분석"], source: "타대학", university: "부산대학교", department: "행정학과" },

  // 8. 정부규제·갈등관리
  { id: "CRS-P56", name: "규제정책론", type: "참고(타대학)", term: "-", keywords: ["규제", "규제정책", "정부규제", "규제행정", "규제관리"], source: "타대학", university: "성균관대학교", department: "행정학과" },
  { id: "CRS-P72", name: "정부규제론", type: "참고(타대학)", term: "-", keywords: ["정부규제", "규제", "규제정책", "규제관리"], source: "타대학", university: "중앙대학교", department: "공공인재학부" },
  { id: "CRS-P57", name: "갈등관리와협상", type: "참고(타대학)", term: "-", keywords: ["갈등", "갈등관리", "협상", "조정"], source: "타대학", university: "고려대학교", department: "행정학과" },

  // 9. 공공감사·행정통제
  { id: "CRS-P73", name: "공공감사론", type: "참고(타대학)", term: "-", keywords: ["공공감사", "감사", "행정통제", "행정책임"], source: "타대학", university: "부산대학교", department: "행정학과" },
  { id: "CRS-P74", name: "행정통제와감사", type: "참고(타대학)", term: "-", keywords: ["행정통제", "감사", "공공감사", "행정책임"], source: "타대학", university: "전북대학교", department: "행정학과" },
  { id: "CRS-P75", name: "정부부패", type: "참고(타대학)", term: "-", keywords: ["정부부패", "부패", "청렴", "행정통제", "공공감사"], source: "타대학", university: "고려대학교", department: "행정학과" },

  // 10. 협상·거버넌스·시민사회
  { id: "CRS-P59", name: "비영리단체와 공공정책", type: "참고(타대학)", term: "-", keywords: ["비영리", "ngo", "시민사회", "거버넌스", "사회적경제"], source: "타대학", university: "중앙대학교", department: "공공인재학부" },
  { id: "CRS-P76", name: "협상의이론과기법", type: "참고(타대학)", term: "-", keywords: ["협상", "갈등", "조정", "거버넌스"], source: "타대학", university: "이화여자대학교", department: "행정학과" },
  { id: "CRS-P77", name: "시민사회와국정관리", type: "참고(타대학)", term: "-", keywords: ["시민사회", "시민참여", "거버넌스", "협력적거버넌스"], source: "타대학", university: "성균관대학교", department: "행정학과" },
  { id: "CRS-P78", name: "사회적경제정책론", type: "참고(타대학)", term: "-", keywords: ["사회적경제", "비영리", "시민사회", "협동조합", "거버넌스"], source: "타대학", university: "충북대학교", department: "행정학과" },

  // 11. 공공리더십·공직윤리
  { id: "CRS-P79", name: "공공리더십:이론과개발", type: "참고(타대학)", term: "-", keywords: ["공공리더십", "리더십", "공직윤리"], source: "타대학", university: "성균관대학교", department: "행정학과" },
  { id: "CRS-P80", name: "공공철학과윤리", type: "참고(타대학)", term: "-", keywords: ["공공철학", "행정철학", "공직윤리", "행정윤리"], source: "타대학", university: "고려대학교", department: "행정학과" },
  { id: "CRS-P81", name: "공직윤리론", type: "참고(타대학)", term: "-", keywords: ["공직윤리", "행정윤리", "윤리", "청렴"], source: "타대학", university: "한양대학교", department: "행정학과" },

  // 12. 재정·예산·정부회계
  { id: "CRS-P52", name: "예산과재무관리", type: "참고(타대학)", term: "-", keywords: ["예산", "재무", "재무행정", "재정", "정부회계"], source: "타대학", university: "고려대학교", department: "행정학과" },
  { id: "CRS-P54", name: "지방재정론", type: "참고(타대학)", term: "-", keywords: ["지방재정", "재정", "예산", "재무"], source: "타대학", university: "서울시립대학교", department: "행정학과" },
  { id: "CRS-P82", name: "정부회계와감사", type: "참고(타대학)", term: "-", keywords: ["정부회계", "회계", "예산", "재정", "감사"], source: "타대학", university: "고려대학교", department: "행정학과" },

  // 13. 공공경제·시장경제
  { id: "CRS-P53", name: "공공부문의경제적분석", type: "참고(타대학)", term: "-", keywords: ["공공경제", "경제분석", "미시경제", "거시경제", "시장과정부"], source: "타대학", university: "고려대학교", department: "행정학과" },
  { id: "CRS-P83", name: "정부와시장", type: "참고(타대학)", term: "-", keywords: ["시장과정부", "정부와기업", "공공경제", "경제"], source: "타대학", university: "고려대학교", department: "행정학과" },
  { id: "CRS-P60", name: "행동경제학과공공정책", type: "참고(타대학)", term: "-", keywords: ["행동경제", "공공경제", "경제분석", "시장과정부"], source: "타대학", university: "세종대학교", department: "행정학과" },

  // 14. 지역·지방자치
  { id: "CRS-P84", name: "지방정치와 지방의회", type: "참고(타대학)", term: "-", keywords: ["지방정치", "지방의회", "지방자치", "지방정부", "지방행정"], source: "타대학", university: "가톨릭대학교", department: "행정학과" },
  { id: "CRS-P85", name: "지산학 연계 캡스톤 디자인(지역문제 액션러닝)", type: "참고(타대학)", term: "-", keywords: ["지산학", "지역", "지역개발", "지방자치"], source: "타대학", university: "부산대학교", department: "행정학과" },
  { id: "CRS-P86", name: "지역사회개발론", type: "참고(타대학)", term: "-", keywords: ["지역개발", "지역", "지방자치", "지방행정"], source: "타대학", university: "숙명여자대학교", department: "행정학과" },

  // 15. 복지·사회·인구정책
  { id: "CRS-P42", name: "보건의료정책", type: "참고(타대학)", term: "-", keywords: ["보건", "보건의료", "의료", "건강", "복지", "사회정책"], source: "타대학", university: "가톨릭대학교", department: "행정학과" },
  { id: "CRS-P43", name: "인구정책론", type: "참고(타대학)", term: "-", keywords: ["인구", "저출산", "고령화", "청년", "복지", "사회정책"], source: "타대학", university: "서울시립대학교", department: "행정학과" },
  { id: "CRS-P44", name: "이민과난민정책", type: "참고(타대학)", term: "-", keywords: ["이민", "난민", "다문화", "사회정책", "인권"], source: "타대학", university: "경희대학교", department: "행정학과" },
  { id: "CRS-P45", name: "젠더거버넌스와정책", type: "참고(타대학)", term: "-", keywords: ["젠더", "여성", "성평등", "소수자", "사회정책"], source: "타대학", university: "성균관대학교", department: "행정학과" },
  { id: "CRS-P47", name: "소수자정책", type: "참고(타대학)", term: "-", keywords: ["소수자", "인권", "다문화", "복지", "사회정책"], source: "타대학", university: "고려대학교", department: "행정학과" },
  { id: "CRS-P87", name: "복지국가론", type: "참고(타대학)", term: "-", keywords: ["복지국가", "복지", "복지정책", "사회복지", "사회정책"], source: "타대학", university: "고려대학교", department: "행정학과" },

  // 16. 환경·기후·에너지정책
  { id: "CRS-P48", name: "환경정책과지속가능성", type: "참고(타대학)", term: "-", keywords: ["환경", "환경정책", "기후", "기후변화", "탄소", "에너지", "지속가능"], source: "타대학", university: "연세대학교", department: "행정학과" },
  { id: "CRS-P88", name: "환경거버넌스및환경정책", type: "참고(타대학)", term: "-", keywords: ["환경", "환경정책", "환경행정", "기후", "탄소", "에너지"], source: "타대학", university: "성균관대학교", department: "행정학과" },
  { id: "CRS-P89", name: "환경과자원정책론", type: "참고(타대학)", term: "-", keywords: ["환경", "환경정책", "에너지", "자원", "기후"], source: "타대학", university: "건국대학교 (서울)", department: "행정학과" },

  // 17. 국제·외교·통상
  { id: "CRS-P35", name: "글로벌이슈와정책", type: "참고(타대학)", term: "-", keywords: ["글로벌", "국제", "국제정치", "국제관계", "외교", "세계화"], source: "타대학", university: "광운대학교", department: "행정학과" },
  { id: "CRS-P36", name: "국제통상정책의이론과실제", type: "참고(타대학)", term: "-", keywords: ["국제통상", "통상", "무역", "국제", "외교", "국제정치", "글로벌"], source: "타대학", university: "연세대학교", department: "행정학과" },
  { id: "CRS-P39", name: "글로벌행정관리론", type: "참고(타대학)", term: "-", keywords: ["글로벌", "국제", "국제정치", "국제관계", "외교", "세계화"], source: "타대학", university: "성균관대학교", department: "행정학과" },
  { id: "CRS-P41", name: "글로벌경제의 법과 정책", type: "참고(타대학)", term: "-", keywords: ["글로벌", "국제통상", "국제", "외교", "국제정치", "세계화"], source: "타대학", university: "중앙대학교", department: "공공인재학부" },

  // 18. 비교행정·국제개발협력
  { id: "CRS-P34", name: "국제행정과개발협력", type: "참고(타대학)", term: "-", keywords: ["개발협력", "국제개발", "oda", "국제", "외교", "비교행정"], source: "타대학", university: "경희대학교", department: "행정학과" },
  { id: "CRS-P37", name: "ODA와글로벌거버넌스", type: "참고(타대학)", term: "-", keywords: ["oda", "국제개발", "개발협력", "글로벌", "국제협력"], source: "타대학", university: "건국대학교 (서울)", department: "행정학과" },
  { id: "CRS-P38", name: "비교정부", type: "참고(타대학)", term: "-", keywords: ["비교정부", "비교행정", "비교정치", "국제정치", "외교"], source: "타대학", university: "고려대학교", department: "행정학과" },
  { id: "CRS-P40", name: "비교발전행정론", type: "참고(타대학)", term: "-", keywords: ["비교발전", "비교행정", "국제개발", "개발협력", "oda"], source: "타대학", university: "연세대학교", department: "행정학과" },

  // 19. 과학기술·산업정책
  { id: "CRS-P90", name: "과학기술과혁신정책", type: "참고(타대학)", term: "-", keywords: ["과학기술", "혁신정책", "산업정책", "산업기술"], source: "타대학", university: "경희대학교", department: "행정학과" },
  { id: "CRS-P91", name: "산업정책론", type: "참고(타대학)", term: "-", keywords: ["산업정책", "산업기술", "과학기술", "지역산업"], source: "타대학", university: "연세대학교", department: "행정학과" },
  { id: "CRS-P92", name: "산업기술정책", type: "참고(타대학)", term: "-", keywords: ["산업기술", "과학기술", "산업정책", "혁신정책"], source: "타대학", university: "숭실대학교", department: "행정학부" },
  { id: "CRS-P93", name: "지역산업정책", type: "참고(타대학)", term: "-", keywords: ["지역산업", "산업정책", "과학기술", "지역"], source: "타대학", university: "충북대학교", department: "행정학과" },

  // 20. 문화·미디어정책
  { id: "CRS-P46", name: "문화정책론", type: "참고(타대학)", term: "-", keywords: ["문화정책", "문화행정", "문화", "예술", "콘텐츠"], source: "타대학", university: "연세대학교", department: "행정학과" },
  { id: "CRS-P94", name: "문화행정론", type: "참고(타대학)", term: "-", keywords: ["문화행정", "문화정책", "문화", "예술"], source: "타대학", university: "한양대학교", department: "행정학과" },
  { id: "CRS-P95", name: "미디어정책", type: "참고(타대학)", term: "-", keywords: ["미디어", "미디어정책", "방송", "언론", "콘텐츠"], source: "타대학", university: "가톨릭대학교", department: "행정학과" },

  // 21. 재난·위기관리·치안·안전행정
  { id: "CRS-P50", name: "재난관리론", type: "참고(타대학)", term: "-", keywords: ["재난", "재난관리", "안전", "위기관리", "소방", "방재", "치안"], source: "타대학", university: "성균관대학교", department: "행정학과" },
  { id: "CRS-P51", name: "위험사회와정책", type: "참고(타대학)", term: "-", keywords: ["위험사회", "위험정책", "재난", "위기관리", "안전", "안보"], source: "타대학", university: "고려대학교", department: "행정학과" },
  { id: "CRS-P96", name: "4차 산업혁명시대와 위기관리론", type: "참고(타대학)", term: "-", keywords: ["위기관리", "재난", "안전", "위험", "소방", "안보"], source: "타대학", university: "충북대학교", department: "행정학과" },
  { id: "CRS-P103", name: "경찰학", type: "참고(타대학)", term: "-", keywords: ["경찰", "경찰학", "경찰행정", "치안", "범죄학", "교정학", "안전"], source: "타대학", university: "인천대학교", department: "행정학과" },

  // 22. 공기업·공공기관
  { id: "CRS-P55", name: "공기업경영론", type: "참고(타대학)", term: "-", keywords: ["공기업", "공공기관", "공공서비스", "경영"], source: "타대학", university: "건국대학교 (서울)", department: "행정학과" },
  { id: "CRS-P97", name: "공공기관론", type: "참고(타대학)", term: "-", keywords: ["공공기관", "공기업", "공공서비스"], source: "타대학", university: "동국대학교", department: "행정학전공" },
  { id: "CRS-P98", name: "공공서비스론", type: "참고(타대학)", term: "-", keywords: ["공공서비스", "공공기관", "공기업"], source: "타대학", university: "건국대학교 (서울)", department: "행정학과" },

  // 23. ESG·지속가능경영
  { id: "CRS-P49", name: "ESG와삶의질향상", type: "참고(타대학)", term: "-", keywords: ["esg", "지속가능", "삶의질", "지속가능경영"], source: "타대학", university: "성균관대학교", department: "행정학과" },
  { id: "CRS-P99", name: "지속가능한커뮤니티개발(학석사공통과목)", type: "참고(타대학)", term: "-", keywords: ["지속가능", "esg", "커뮤니티개발", "삶의질"], source: "타대학", university: "성균관대학교", department: "행정학과" },

  // 24. 행정학 기초·이론·한국행정
  { id: "CRS-P58", name: "민주주의와행정", type: "참고(타대학)", term: "-", keywords: ["민주주의", "행정이론", "관료제", "한국행정"], source: "타대학", university: "고려대학교", department: "행정학과" },
  { id: "CRS-P100", name: "대통령과국정관리", type: "참고(타대학)", term: "-", keywords: ["대통령", "한국정부", "한국행정", "국정관리"], source: "타대학", university: "연세대학교", department: "행정학과" },
  { id: "CRS-P101", name: "관료제와민주주의", type: "참고(타대학)", term: "-", keywords: ["관료제", "민주주의", "행정이론", "한국행정"], source: "타대학", university: "연세대학교", department: "행정학과" },
  { id: "CRS-P102", name: "한국행정론", type: "참고(타대학)", term: "-", keywords: ["한국행정", "한국정부", "행정사", "행정학개론"], source: "타대학", university: "고려대학교", department: "행정학과" },

  // 25. 행정실무·공문서·엑셀실습
  { id: "CRS-P104", name: "캡스톤설계행정실무역량강화", type: "참고(타대학)", term: "-", keywords: ["실무", "공문서", "보고서", "캡스톤", "실무프로젝트", "문서작성", "엑셀", "오피스"], source: "타대학", university: "광운대학교", department: "행정학과" },
  { id: "CRS-P105", name: "텍스트분석과 논술", type: "참고(타대학)", term: "-", keywords: ["보고서", "공문서", "문서작성", "논술", "글쓰기", "프레젠테이션"], source: "타대학", university: "중앙대학교", department: "공공인재학부" },
  { id: "CRS-P106", name: "행정학현장실습", type: "참고(타대학)", term: "-", keywords: ["현장실습", "실무", "실무프로젝트", "인턴십", "캡스톤"], source: "타대학", university: "이화여자대학교", department: "행정학과" },
  { id: "CRS-P107", name: "공공문제해결실무", type: "참고(타대학)", term: "-", keywords: ["실무", "공문서", "보고서", "실무프로젝트", "엑셀실습", "프레젠테이션"], source: "타대학", university: "인천대학교", department: "행정학과" },
];

/** 화면 표시용 과목명 (타대학은 대학명·학과명 병기) */
function courseDisplayName(course) {
  if (!course) return "-";
  if (course.source === "타대학" && course.university) {
    var dept = course.department ? " " + course.department : "";
    return course.name + " (" + course.university + dept + ")";
  }
  return course.name;
}

/**
 * 초기 수요 샘플 (설문 기반 확장 가상데이터)
 * studentKey: 비식별 세션키 (학번 원문 저장 안 함)
 */
const SEED_DEMANDS = [
  {
    id: "DEM-001",
    grade: 3,
    career: "공무원",
    subject: "행정법 심화·판례",
    reason: "공직 준비에 행정법 판례 연습이 필요함",
    studentKey: "S-A1",
    createdAt: "2026-03-10T09:00:00",
  },
  {
    id: "DEM-002",
    grade: 2,
    career: "공무원",
    subject: "행정법",
    reason: "기본 행정법만으로는 부족, 심화 수업 희망",
    studentKey: "S-A2",
    createdAt: "2026-03-10T09:12:00",
  },
  {
    id: "DEM-003",
    grade: 4,
    career: "공무원",
    subject: "PSAT 대비",
    reason: "공직적격성평가 대비 교과 개설 요청",
    studentKey: "S-A3",
    createdAt: "2026-03-10T10:00:00",
  },
  {
    id: "DEM-004",
    grade: 3,
    career: "공기업",
    subject: "NCS 직업기초능력",
    reason: "공기업 NCS 준비가 혼자서는 어려움",
    studentKey: "S-B1",
    createdAt: "2026-03-10T10:20:00",
  },
  {
    id: "DEM-005",
    grade: 2,
    career: "공무원",
    subject: "PSAT·NCS",
    reason: "시험 대비 실습형 수업 필요",
    studentKey: "S-B2",
    createdAt: "2026-03-10T11:00:00",
  },
  {
    id: "DEM-006",
    grade: 3,
    career: "사기업",
    subject: "AI 데이터 실무",
    reason: "엑셀·데이터 분석 역량이 취업에 중요",
    studentKey: "S-C1",
    createdAt: "2026-03-10T11:30:00",
  },
  {
    id: "DEM-007",
    grade: 4,
    career: "사기업",
    subject: "엑셀·빅데이터",
    reason: "디지털 실무 과목이 부족함",
    studentKey: "S-C2",
    createdAt: "2026-03-11T09:00:00",
  },
  {
    id: "DEM-008",
    grade: 2,
    career: "대학원",
    subject: "도시정책",
    reason: "도시·공간 정책 연구 진학 희망",
    studentKey: "S-D1",
    createdAt: "2026-03-11T09:40:00",
  },
  {
    id: "DEM-009",
    grade: 3,
    career: "공기업",
    subject: "스마트시티·도시정책",
    reason: "공기업 도시개발 직무 관심",
    studentKey: "S-D2",
    createdAt: "2026-03-11T10:10:00",
  },
  {
    id: "DEM-010",
    grade: 4,
    career: "사기업",
    subject: "조직·성과관리",
    reason: "조직진단·성과관리 실무 학습 원함",
    studentKey: "S-E1",
    createdAt: "2026-03-11T11:00:00",
  },
  {
    id: "DEM-011",
    grade: 3,
    career: "공기업",
    subject: "인사행정",
    reason: "인사 직무 진로에 맞춰 심화 필요",
    studentKey: "S-E2",
    createdAt: "2026-03-11T13:00:00",
  },
  {
    id: "DEM-012",
    grade: 1,
    career: "공무원",
    subject: "행정법 입문 강화",
    reason: "1학년부터 공법 기초를 탄탄히 하고 싶음",
    studentKey: "S-A4",
    createdAt: "2026-03-11T14:00:00",
  },
  {
    id: "DEM-013",
    grade: 2,
    career: "대학원",
    subject: "공공데이터 AI",
    reason: "연구방법과 AI 도구를 함께 배우고 싶음",
    studentKey: "S-C3",
    createdAt: "2026-03-12T09:00:00",
  },
  {
    id: "DEM-014",
    grade: 4,
    career: "공무원",
    subject: "법령 해석·행정소송",
    reason: "실무형 행정법 수업이 필요",
    studentKey: "S-A5",
    createdAt: "2026-03-12T10:00:00",
  },
];

/** 초기 교수님 결정 샘플 (결과 조회용) */
const SEED_DECISIONS = [
  {
    id: "DEC-001",
    clusterId: "CLU-001",
    status: DECISION_STATUS.REVISE,
    reasonCode: "REVISE_CONTENT",
    reasonText: "기존 행정법 강의에 판례·소송 사례를 보강(개편)하기로 함",
    substituteCourseId: null,
    updatedAt: "2026-03-15T16:00:00",
  },
  {
    id: "DEC-002",
    clusterId: "CLU-002",
    status: DECISION_STATUS.REJECT,
    reasonCode: "FACULTY_LIMIT",
    reasonText: "전임교원·강사 여건상 시험대비 전용 과목 신규 개설 어려움. 특강으로 보완 검토",
    substituteCourseId: null,
    updatedAt: "2026-03-15T16:10:00",
  },
  {
    id: "DEC-003",
    clusterId: "CLU-004",
    status: DECISION_STATUS.REJECT,
    reasonCode: "SUBSTITUTE_OTHER",
    reasonText:
      "단기 신규 개설 대신 전자정부론·조사방법론과 연계하고, 타과·교양 대체 수강을 안내함",
    substituteCourseId: "CRS-G30",
    updatedAt: "2026-03-15T16:20:00",
  },
];

/**
 * 추가 의견함 샘플 (미반영/반려 결과에 대한 학생 추가 의견)
 * accountHash는 실습용 시드 — 실제 학생 제출분은 로그인 해시 사용
 */
const SEED_EXTRA_OPINIONS = [
  {
    id: "EO-001",
    clusterId: "CLU-002",
    decisionId: "DEC-002",
    accountHash: "SEED-DEMO",
    anonId: "익명-SEED",
    content:
      "시험 대비 전용 과목이 어렵다면, 특강이라도 학기당 2회 정례화해 주시면 좋겠습니다.",
    createdAt: "2026-03-16T10:00:00",
    professorConfirmed: false,
    confirmedAt: null,
    professorReply: "",
    repliedAt: null,
  },
];

/**
 * 학기 판별 유틸
 * - 3월 1일 ~ 8월 31일: 해당 연도 1학기 (YYYY-1)
 * - 9월 1일 ~ 다음 해 2월 말일: 해당 연도 2학기 (YYYY-2, 1~2월은 전년도 2학기)
 */
function getSemesterKey(dateInput) {
  if (!dateInput) return "";
  var d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return "";
  var year = d.getFullYear();
  var month = d.getMonth() + 1;
  if (month >= 3 && month <= 8) return year + "-1";
  if (month >= 9) return year + "-2";
  return year - 1 + "-2";
}

/**
 * 학기 선택 옵션 자동 생성
 * - 맨 위 기본 옵션: 전체 학기 (ALL)
 * - 2026년 1학기(2026-1), 2026년 2학기(2026-2) 기본 포함
 * - 현재 날짜 기준으로 매년 3월 1일마다 YYYY-1, 매년 9월 1일마다 YYYY-2 자동 추가
 */
function getAvailableSemesters(referenceDate) {
  var list = [
    { key: "ALL", label: "전체 학기" },
    { key: "2026-1", label: "2026년 1학기" },
    { key: "2026-2", label: "2026년 2학기" },
  ];
  var seen = { ALL: true, "2026-1": true, "2026-2": true };
  var now = referenceDate instanceof Date ? referenceDate : new Date();
  var curYear = now.getFullYear();
  var curMonth = now.getMonth() + 1;

  function addSemester(year, term) {
    var key = year + "-" + term;
    if (seen[key]) return;
    seen[key] = true;
    list.push({ key: key, label: year + "년 " + term + "학기" });
  }

  for (var y = 2027; y <= curYear; y++) {
    if (y < curYear) {
      addSemester(y, 1);
      addSemester(y, 2);
    } else {
      if (curMonth >= 3) addSemester(y, 1);
      if (curMonth >= 9) addSemester(y, 2);
    }
  }
  return list;
}

function buildSemesterOptionsHtml(selectedKey) {
  var sel = selectedKey || "ALL";
  return getAvailableSemesters()
    .map(function (opt) {
      return (
        '<option value="' +
        opt.key +
        '"' +
        (opt.key === sel ? " selected" : "") +
        ">" +
        opt.label +
        "</option>"
      );
    })
    .join("");
}

function matchesSemester(item, semesterKey) {
  if (!semesterKey || semesterKey === "ALL") return true;
  if (!item) return false;
  var ts = item.createdAt || item.updatedAt;
  return getSemesterKey(ts) === semesterKey;
}

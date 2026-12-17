/**
 * B사이트 — 교수님/관리자: 분석·결정 + 익명 만족도 열람
 */

var session = null;
var state = null;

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
  }, 3200);
}

function escapeHtml(str) {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function updateChrome() {
  $("demand-count").textContent = String(getActiveDemands(state.demands).length);
  var metrics = computeFulfillmentMetrics(state);
  $("completion-rate").textContent = String(metrics.reviewRate);
  // 교수는 학생화면·관리자화면 이동 불가. 관리자만 관리자화면 링크 표시.
  $("link-admin").hidden = session.role !== ROLES.ADMIN;

  var unconfirmed = countUnconfirmedExtraOpinions(state);
  var badge = $("extra-badge");
  if (unconfirmed > 0) {
    badge.hidden = false;
    badge.textContent = String(unconfirmed);
  } else {
    badge.hidden = true;
  }
}

function syncRecommendFilterButtons() {
  var current = renderProfessorDashboard._matchFilter || "ALL";
  document.querySelectorAll("#recommend-filter-bar [data-match-filter]").forEach(function (btn) {
    var on = btn.getAttribute("data-match-filter") === current;
    btn.classList.toggle("btn-primary", on);
    btn.classList.toggle("btn-ghost", !on);
    btn.classList.toggle("active", on);
  });
}

function applyRecommendFilter(filterValue) {
  var filter = filterValue || "ALL";
  var visible = 0;
  document.querySelectorAll("#match-cards .recommend-card").forEach(function (card) {
    var show = filter === "ALL" || card.dataset.matchType === filter;
    card.hidden = !show;
    if (show) visible += 1;
  });
  var empty = $("recommend-empty-msg");
  if (empty) empty.hidden = visible > 0;
}

function switchTab(tabId) {
  document.querySelectorAll(".tab-btn").forEach(function (btn) {
    btn.classList.toggle("active", btn.dataset.tab === tabId);
  });
  document.querySelectorAll(".panel").forEach(function (panel) {
    panel.classList.toggle("active", panel.id === "panel-" + tabId);
  });
  if (tabId === "metrics") renderMetricsBoard();
  if (tabId === "decisions") renderDecisionsHistory();
  if (tabId === "summary") reloadCurriculumSummaries();
  if (tabId === "extra") renderExtraBoard();
}

function showClusterMoveNotice() {
  var el = $("cluster-move-notice");
  if (!el) return;
  el.textContent = "군집 이동이 완료되었습니다.";
  el.hidden = false;

  if (showClusterMoveNotice._handler) {
    document.removeEventListener("click", showClusterMoveNotice._handler);
    showClusterMoveNotice._handler = null;
  }
  clearTimeout(showClusterMoveNotice._timer);
  showClusterMoveNotice._timer = setTimeout(function () {
    showClusterMoveNotice._handler = function () {
      el.hidden = true;
      showClusterMoveNotice._handler = null;
    };
    document.addEventListener("click", showClusterMoveNotice._handler, {
      once: true,
    });
  }, 0);
}

function renderExtraBoard() {
  var semesterEl = $("extra-semester");
  var semester = semesterEl ? semesterEl.value : "ALL";
  var onlyUnconfirmedEl = $("extra-only-unconfirmed");
  var onlyUnconfirmed = !!(onlyUnconfirmedEl && onlyUnconfirmedEl.checked);
  var all = getExtraOpinionsForDisplay(state);
  var list = all.filter(function (o) {
    if (!matchesSemester(o, semester)) return false;
    if (onlyUnconfirmed && o.professorConfirmed) return false;
    return true;
  });
  list.sort(function (a, b) {
    var aRank = a.professorConfirmed ? 1 : 0;
    var bRank = b.professorConfirmed ? 1 : 0;
    if (aRank !== bRank) return aRank - bRank;
    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  });
  var root = $("extra-board");
  if (!list.length) {
    root.innerHTML = onlyUnconfirmed
      ? '<p class="empty-block">미확인 추가 의견이 없습니다.</p>'
      : semester !== "ALL"
        ? '<p class="empty-block">선택한 학기에 제출된 추가 의견이 없습니다.</p>'
        : '<p class="empty-block">아직 제출된 추가 의견이 없습니다. 학생화면에서 미반영(반려) 건에 대해 추가 의견을 내면 여기에 표시됩니다.</p>';
    return;
  }

  root.innerHTML = list
    .map(function (o) {
      var confirmBadge = o.professorConfirmed
        ? '<span class="badge ok">확인</span>'
        : '<span class="badge pending">미확인</span>';
      var replyBlock = o.professorReply
        ? '<p><strong>교수 피드백:</strong> ' +
          escapeHtml(o.professorReply) +
          "</p>"
        : '<p class="muted">피드백 없음 (선택 사항)</p>';

      var title = o.subjectName || o.clusterName;
      var dateOnly = o.createdAt ? formatSyncTime(o.createdAt).slice(0, 10) : "-";
      var authorText = o.authorLabel || formatAuthorLabel(o);
      var confirmed = o.professorConfirmed === true;
      var replyValue = o.professorReply || "";
      var formHtml = confirmed
        ? '<div class="actions">' +
          '<span class="extra-confirmed-label" style="display:inline-flex;align-items:center;gap:0.3rem;padding:0.42rem 0.7rem;border-radius:999px;background:#f1f5f9;color:#475569;font-size:0.85rem;font-weight:600;border:1px solid #e2e8f0;user-select:none;cursor:default;">✓ 확인 완료</span>' +
          '<button type="button" class="btn btn-ghost btn-toggle-extra-reply">' +
          (o.professorReply ? "피드백 수정" : "피드백 작성") +
          "</button>" +
          "</div>" +
          '<div class="extra-reply-editor" hidden>' +
          '<textarea class="extra-reply" data-original="' +
          escapeHtml(replyValue) +
          '" placeholder="필요 시에만 작성">' +
          escapeHtml(replyValue) +
          "</textarea>" +
          '<div class="actions">' +
          '<button type="button" class="btn btn-primary btn-reply-extra">저장</button>' +
          '<button type="button" class="btn btn-ghost btn-cancel-extra-reply">취소</button>' +
          "</div>" +
          "</div>"
        : '<div class="field" style="margin-top:0.6rem">' +
          "<label>피드백 작성 (선택)</label>" +
          '<textarea class="extra-reply" placeholder="필요 시에만 작성"></textarea>' +
          "</div>" +
          '<div class="actions">' +
          '<button type="button" class="btn btn-primary btn-confirm-extra">확인</button>' +
          '<button type="button" class="btn btn-ghost btn-reply-extra">피드백 저장(+확인)</button>' +
          "</div>";
      return (
        '<article class="result-card" data-extra-id="' +
        escapeHtml(o.id) +
        '">' +
        "<header><div><h3>" +
        escapeHtml(title) +
        '</h3><p class="muted">' +
        escapeHtml(authorText) +
        " · " +
        escapeHtml(o.publicLabel) +
        " · " +
        escapeHtml(dateOnly) +
        "</p></div>" +
        confirmBadge +
        "</header>" +
        "<p>" +
        escapeHtml(o.content) +
        "</p>" +
        replyBlock +
        formHtml +
        '<p class="form-msg extra-msg"></p>' +
        "</article>"
      );
    })
    .join("");

  root.querySelectorAll(".btn-confirm-extra").forEach(function (btn) {
    btn.addEventListener("click", async function () {
      var card = btn.closest("[data-extra-id]");
      var id = card.getAttribute("data-extra-id");
      var result = await confirmExtraOpinion(state, id);
      state = loadState();
      card.querySelector(".extra-msg").textContent = result.message;
      card.querySelector(".extra-msg").className =
        "form-msg " + (result.ok ? "ok" : "error");
      showToast(result.message, !result.ok);
      if (result.ok) {
        updateChrome();
        renderExtraBoard();
      }
    });
  });

  root.querySelectorAll(".btn-toggle-extra-reply").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var card = btn.closest("[data-extra-id]");
      var editor = card && card.querySelector(".extra-reply-editor");
      if (!editor) return;
      editor.hidden = false;
      btn.hidden = true;
      var area = editor.querySelector(".extra-reply");
      if (area) area.focus();
    });
  });

  root.querySelectorAll(".btn-cancel-extra-reply").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var card = btn.closest("[data-extra-id]");
      var editor = card && card.querySelector(".extra-reply-editor");
      var area = editor && editor.querySelector(".extra-reply");
      var toggle = card && card.querySelector(".btn-toggle-extra-reply");
      if (area) area.value = area.getAttribute("data-original") || "";
      if (editor) editor.hidden = true;
      if (toggle) toggle.hidden = false;
    });
  });

  root.querySelectorAll(".btn-reply-extra").forEach(function (btn) {
    btn.addEventListener("click", async function () {
      var card = btn.closest("[data-extra-id]");
      var id = card.getAttribute("data-extra-id");
      var reply = card.querySelector(".extra-reply").value;
      var result = await replyExtraOpinion(state, id, reply);
      state = loadState();
      card.querySelector(".extra-msg").textContent = result.message;
      card.querySelector(".extra-msg").className =
        "form-msg " + (result.ok ? "ok" : "error");
      showToast(result.message, !result.ok);
      if (result.ok) {
        updateChrome();
        renderExtraBoard();
      }
    });
  });
}

/**
 * 현황·이행률
 * - 의견검토 및 결과공개율: 결정이 달린 유효 수요 / 전체 유효 수요
 * - 개선 조치율: 개설·개편 유효 수요 / 전체 유효 수요
 */
function computeFulfillmentMetrics(state, semesterKey) {
  var useAll = !semesterKey || semesterKey === "ALL";
  var demands = getActiveDemands(state.demands).filter(function (d) {
    return useAll || matchesSemester(d, semesterKey);
  });
  var archived = useAll
    ? (state && state.archivedMetrics) || {
        total: 0,
        reviewed: 0,
        improved: 0,
      }
    : { total: 0, reviewed: 0, improved: 0 };
  var currentReviewed = 0;
  var currentImproved = 0;

  demands.forEach(function (d) {
    var decision = findDecisionForDemand(state.decisions || [], d);
    if (!decision) return;
    var status = normalizeStatus(decision.status);
    currentReviewed += 1;
    if (status === DECISION_STATUS.OPEN || status === DECISION_STATUS.REVISE) {
      currentImproved += 1;
    }
  });

  var total = (Number(archived.total) || 0) + demands.length;
  var reviewed = (Number(archived.reviewed) || 0) + currentReviewed;
  var improved = (Number(archived.improved) || 0) + currentImproved;

  function pct(n) {
    if (!total) return 0;
    return Math.round((n / total) * 1000) / 10;
  }

  return {
    total: total,
    reviewed: reviewed,
    improved: improved,
    reviewRate: pct(reviewed),
    improveRate: pct(improved),
  };
}

function renderMetricsBoard() {
  var semesterEl = $("metrics-semester");
  var semester = semesterEl ? semesterEl.value : "ALL";
  var m = computeFulfillmentMetrics(state, semester);
  var cards = [
    {
      title: "의견검토 및 결과공개율",
      rate: m.reviewRate,
      detail: m.reviewed + "/" + m.total + "건",
    },
  ];

  $("metrics-board").innerHTML = cards
    .map(function (c) {
      var width = Math.max(0, Math.min(100, c.rate));
      return (
        '<article class="metric-card">' +
        "<h3>" +
        escapeHtml(c.title) +
        "</h3>" +
        '<p class="metric-rate">' +
        c.rate +
        "%</p>" +
        '<div class="metric-bar"><span style="width:' +
        width +
        '%"></span></div>' +
        '<p class="muted">' +
        escapeHtml(c.detail) +
        "</p>" +
        "</article>"
      );
    })
    .join("");

  renderMetricsResults();
}

function metricsStatusClass(label) {
  if (label === "검토 중") return "badge pending";
  if (label === "미반영") return "badge reject";
  return "badge ok";
}

function renderMetricsResults(openClusterId) {
  var root = $("metrics-result-cards");
  if (!root) return;
  if (openClusterId !== undefined) {
    renderMetricsResults._openClusterId = openClusterId;
  }
  var activeClusterId = renderMetricsResults._openClusterId || null;
  var filterEl = $("metrics-result-filter");
  var searchEl = $("metrics-result-search");
  var semesterEl = $("metrics-semester");
  var filter = filterEl ? filterEl.value : "ALL";
  var keyword = searchEl ? searchEl.value.trim().toLowerCase() : "";
  var semester = semesterEl ? semesterEl.value : "ALL";

  var activeDemands = getActiveDemands(state.demands).filter(function (d) {
    return matchesSemester(d, semester);
  });
  var summaries = buildClusterSummaries(activeDemands);

  var clusterGroups = [];
  summaries.forEach(function (cluster) {
    var demands = getClusterDemands(activeDemands, cluster.id);
    var items = demands
      .map(function (d) {
        var dec = findDecisionForDemand(state.decisions || [], d);
        var label = dec ? normalizeStatus(dec.status) : "검토 중";
        var sub = dec ? getCourseById(dec.substituteCourseId) : null;
        return {
          demand: d,
          status: label,
          reasonLabel: dec ? reasonLabel(dec.reasonCode) : "",
          reasonText: dec ? dec.reasonText || "" : "",
          substituteName: sub ? courseDisplayName(sub) : "",
        };
      })
      .filter(function (item) {
        if (filter !== "ALL") {
          if (filter === "PENDING" && item.status !== "검토 중") return false;
          if (filter !== "PENDING" && item.status !== filter) return false;
        }
        if (keyword) {
          var haystack = [
            cluster.name,
            item.demand.subject,
            item.demand.reason,
            item.reasonLabel,
            item.reasonText,
            formatAuthorLabel(item.demand),
            item.demand.authorName || "",
            item.demand.authorStudentId || "",
          ]
            .join(" ")
            .toLowerCase();
          if (haystack.indexOf(keyword) === -1) return false;
        }
        return true;
      });

    if (items.length) {
      clusterGroups.push({
        clusterId: cluster.id,
        clusterName: cluster.name,
        items: items,
      });
    }
  });

  if (!clusterGroups.length) {
    root.innerHTML = '<p class="empty-block">조건에 맞는 결과가 없습니다.</p>';
    return;
  }

  root.innerHTML = clusterGroups
    .map(function (group) {
      var isOpen = activeClusterId === group.clusterId;
      var sampleSubjects = [];
      var statusSet = {};
      group.items.forEach(function (it) {
        if (it.demand.subject && sampleSubjects.indexOf(it.demand.subject) === -1) {
          sampleSubjects.push(it.demand.subject);
        }
        statusSet[it.status] = true;
      });
      var uniqueStatuses = Object.keys(statusSet);
      var decidedCount = 0;
      var pendingCount = 0;
      group.items.forEach(function (it) {
        if (it.status === "검토 중" || it.status === "대기" || !it.status) pendingCount += 1;
        else decidedCount += 1;
      });
      var summaryStatus =
        uniqueStatuses.length === 1
          ? uniqueStatuses[0]
          : "부분 처리 (완료 " + decidedCount + " / 대기 " + pendingCount + ")";
      var summaryBadgeClass =
        uniqueStatuses.length === 1 ? metricsStatusClass(summaryStatus) : "badge sub";

      var detailsHtml = "";
      if (isOpen) {
        detailsHtml =
          '<div style="margin-top:0.85rem;display:grid;gap:0.65rem">' +
          group.items
            .map(function (it, idx) {
              var d = it.demand;
              var statusBody =
                it.status === "검토 중"
                  ? "<p style=\"margin:0.25rem 0 0\"><strong>검토 상태:</strong> 미검토 — 「결정」 탭에서 개설·개편·미반영 결정을 작성해 주세요.</p>"
                  : "<p style=\"margin:0.25rem 0 0\"><strong>공식 사유:</strong> " +
                    escapeHtml(it.reasonLabel) +
                    " — " +
                    escapeHtml(it.reasonText) +
                    "</p>";
              var subLine = it.substituteName
                ? '<p class="muted" style="margin:0.2rem 0 0">대체안내: ' +
                  escapeHtml(it.substituteName) +
                  "</p>"
                : "";
              return (
                '<div class="card-soft" style="padding:0.75rem 0.9rem">' +
                '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.5rem;flex-wrap:wrap">' +
                "<div>" +
                "<strong>" +
                (idx + 1) +
                ". " +
                escapeHtml(d.subject) +
                "</strong>" +
                '<p class="muted" style="margin:0.15rem 0 0">' +
                escapeHtml(formatAuthorLabel(d)) +
                " · " +
                escapeHtml(d.grade) +
                "학년 · " +
                escapeHtml(d.career) +
                "</p>" +
                "</div>" +
                '<span class="' +
                metricsStatusClass(it.status) +
                '">' +
                escapeHtml(it.status) +
                "</span>" +
                "</div>" +
                '<p style="margin:0.4rem 0 0.25rem"><strong>요청 사유:</strong> ' +
                escapeHtml(d.reason) +
                "</p>" +
                statusBody +
                subLine +
                "</div>"
              );
            })
            .join("") +
          "</div>";
      }

      return (
        '<article class="result-card" data-metrics-cluster="' +
        escapeHtml(group.clusterId) +
        '">' +
        '<header class="btn-toggle-metrics-cluster" data-toggle-metrics-cluster="' +
        escapeHtml(group.clusterId) +
        '" style="cursor:pointer">' +
        "<div><h3>" +
        escapeHtml(group.clusterName) +
        '</h3><p class="muted">' +
        group.items.length +
        "건 · " +
        (isOpen ? "클릭하여 접기" : "클릭하여 세부 항목 및 결정 내용 보기") +
        "</p></div>" +
        '<span class="' +
        summaryBadgeClass +
        '">' +
        escapeHtml(summaryStatus) +
        "</span>" +
        "</header>" +
        detailsHtml +
        "</article>"
      );
    })
    .join("");
}

var GRADE_COLORS = {
  1: "#172554",
  2: "#1e40af",
  3: "#64748b",
  4: "#bfdbfe",
};

function getAnalysisDemands() {
  var semesterEl = $("analysis-semester");
  var semester = semesterEl ? semesterEl.value : "ALL";
  return getActiveDemands(state.demands).filter(function (d) {
    return matchesSemester(d, semester);
  });
}

function clusterMiniBadgesHtml(cluster) {
  var match = matchCoursesForCluster(cluster);
  var matchLabel = match && match.matchedCourse ? "현행 유사과목 있음" : "신설 추천";
  return (
    '<span class="cluster-mini-badges">' +
    '<span class="cluster-mini-badge">' +
    matchLabel +
    "</span>" +
    "</span>"
  );
}

var KEYWORD_STOPWORDS = {
  그리고: 1,
  그러나: 1,
  하지만: 1,
  그래서: 1,
  때문에: 1,
  대한: 1,
  대해: 1,
  위한: 1,
  위해: 1,
  있는: 1,
  없는: 1,
  하는: 1,
  하여: 1,
  해서: 1,
  하면: 1,
  하고: 1,
  하며: 1,
  있습니다: 1,
  합니다: 1,
  입니다: 1,
  관련: 1,
  필요: 1,
  필요합니다: 1,
  개설: 1,
  과목: 1,
  교과목: 1,
  강의: 1,
  수업: 1,
  학생: 1,
  희망: 1,
  요청: 1,
  사유: 1,
  내용: 1,
  부분: 1,
  경우: 1,
  통해: 1,
  수강: 1,
  신청: 1,
  개편: 1,
  기존: 1,
  현재: 1,
  이번: 1,
  저희: 1,
  우리: 1,
  정말: 1,
  매우: 1,
  너무: 1,
};

function renderDetailKeywordSummary(demands, meta) {
  var el = $("detail-keyword-summary");
  if (!el) return;
  var counts = {};
  var labels = {};
  var hints = ((meta && meta.keywords) || []).slice().sort(function (a, b) {
    return String(b).length - String(a).length;
  });
  demands.forEach(function (demand) {
    var text = String((demand.subject || "") + " " + (demand.reason || ""))
      .toLowerCase()
      .trim();
    if (!text) return;
    var found = {};
    hints.forEach(function (keyword) {
      var raw = String(keyword || "").trim();
      var key = raw.toLowerCase();
      if (key.length < 2) return;
      if (text.indexOf(key) !== -1) found[key] = raw;
    });
    text.split(/[^0-9a-z가-힣]+/).forEach(function (token) {
      var word = String(token || "").replace(/(은|는|이|가|을|를|의|에|와|과|도|로|으로|에서|에게|만|부터|까지)$/, "");
      if (word.length < 2) word = String(token || "");
      if (word.length < 2 || KEYWORD_STOPWORDS[word]) return;
      var covered = Object.keys(found).some(function (key) {
        return key.indexOf(word) !== -1 || word.indexOf(key) !== -1;
      });
      if (!covered) found[word] = word;
    });
    Object.keys(found).forEach(function (key) {
      counts[key] = (counts[key] || 0) + 1;
      if (!labels[key]) labels[key] = found[key];
    });
  });
  var top = Object.keys(counts)
    .map(function (key) {
      return { word: labels[key] || key, count: counts[key], known: hints.some(function (keyword) {
        return String(keyword || "").toLowerCase() === key;
      }) };
    })
    .sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      if (a.known !== b.known) return a.known ? -1 : 1;
      return String(b.word).length - String(a.word).length;
    })
    .slice(0, 3);
  if (!top.length) {
    el.hidden = true;
    el.innerHTML = "";
    return;
  }
  el.hidden = false;
  el.innerHTML = top
    .map(function (item) {
      return (
        '<span class="keyword-chip">#' +
        escapeHtml(item.word) +
        " (" +
        item.count +
        "건)</span>"
      );
    })
    .join("");
}

function renderClusterCharts(summaries, scopedDemands) {
  var activeDemands = scopedDemands || getAnalysisDemands();
  var top5 = summaries.slice(0, 5);
  var rest = summaries.slice(5);
  var maxCount = top5.length ? top5[0].count : 1;
  var totalDemandCount = activeDemands.length;
  var detailOpen = $("cluster-detail") && !$("cluster-detail").hidden;
  var activeClusterId = openClusterDetail._activeId;

  $("cluster-bars").innerHTML = top5
    .map(function (c, idx) {
      var pct = Math.max(8, Math.round((c.count / maxCount) * 100));
      var sharePct = totalDemandCount ? Math.round((c.count / totalDemandCount) * 100) : 0;
      var clusterDemands = getClusterDemands(activeDemands, c.id);
      var pendingCount = 0;
      clusterDemands.forEach(function (d) {
        if (!findDecisionForDemand(state.decisions || [], d)) pendingCount += 1;
      });
      var statusBadgeHtml = pendingCount
        ? '<span class="cluster-mini-badge is-pending">미검토 ' + pendingCount + "건</span>"
        : '<span class="cluster-mini-badge is-done">검토 완료</span>';
      var rowClass = "bar-row" + (idx === 0 ? " is-top1" : "");
      if (detailOpen && activeClusterId === c.id) rowClass += " is-active";
      return (
        '<button type="button" class="' +
        rowClass +
        '" data-cluster="' +
        escapeHtml(c.id) +
        '" role="listitem">' +
        '<span class="bar-row-head">' +
        '<span class="bar-label-inline">' +
        '<span class="bar-rank">TOP ' +
        (idx + 1) +
        "</span>" +
        '<strong class="bar-name">' +
        escapeHtml(c.name) +
        "</strong>" +
        clusterMiniBadgesHtml(c) +
        statusBadgeHtml +
        "</span>" +
        '<span class="bar-count">' +
        c.count +
        "건 (" +
        sharePct +
        "%)</span>" +
        "</span>" +
        '<span class="bar-track"><span class="bar-fill" style="width:' +
        pct +
        '%"></span></span>' +
        "</button>"
      );
    })
    .join("") || '<p class="muted">수요 데이터가 없습니다.</p>';

  if (!rest.length) {
    $("cluster-rest").innerHTML = '<li class="muted">6위 이하 항목이 없습니다.</li>';
  } else {
    $("cluster-rest").innerHTML = rest
      .map(function (c, idx) {
        var subjects = (c.sampleSubjects || []).join(", ") || c.name;
        var restClass = "rest-item";
        if (detailOpen && activeClusterId === c.id) restClass += " is-active";
        return (
          '<li>' +
          '<button type="button" class="' +
          restClass +
          '" data-cluster="' +
          escapeHtml(c.id) +
          '">' +
          "<strong>" +
          (idx + 6) +
          "위 · " +
          escapeHtml(c.name) +
          "</strong>" +
          '<span class="muted">' +
          escapeHtml(subjects) +
          " · " +
          c.count +
          "건</span>" +
          "</button>" +
          "</li>"
        );
      })
      .join("");
  }

  document.querySelectorAll("[data-cluster]").forEach(function (el) {
    el.addEventListener("click", function () {
      openClusterDetail(el.getAttribute("data-cluster"));
    });
  });
}

function buildPieSlices(grades, total) {
  var colors = GRADE_COLORS;
  var slices = [];
  var cum = 0;
  [1, 2, 3, 4].forEach(function (g) {
    var n = grades[g] || 0;
    if (!n || !total) return;
    var start = cum / total;
    cum += n;
    var end = cum / total;
    slices.push({
      grade: g,
      count: n,
      ratio: Math.round((n / total) * 1000) / 10,
      start: start,
      end: end,
      color: colors[g],
    });
  });
  return slices;
}

function polarToCartesian(cx, cy, r, angle) {
  var rad = (angle - 0.25) * 2 * Math.PI;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSlice(cx, cy, r, start, end) {
  if (end - start >= 0.999) {
    return (
      "M " +
      cx +
      " " +
      (cy - r) +
      " A " +
      r +
      " " +
      r +
      " 0 1 1 " +
      cx +
      " " +
      (cy + r) +
      " A " +
      r +
      " " +
      r +
      " 0 1 1 " +
      cx +
      " " +
      (cy - r) +
      " Z"
    );
  }
  var s = polarToCartesian(cx, cy, r, start);
  var e = polarToCartesian(cx, cy, r, end);
  var large = end - start > 0.5 ? 1 : 0;
  return (
    "M " +
    cx +
    " " +
    cy +
    " L " +
    s.x +
    " " +
    s.y +
    " A " +
    r +
    " " +
    r +
    " 0 " +
    large +
    " 1 " +
    e.x +
    " " +
    e.y +
    " Z"
  );
}

function syncActiveClusterHighlight(clusterId) {
  document.querySelectorAll("#cluster-bars .bar-row, #cluster-rest .rest-item").forEach(function (el) {
    el.classList.toggle("is-active", el.getAttribute("data-cluster") === clusterId);
  });
}

function openClusterDetail(clusterId) {
  var demands = getClusterDemands(getAnalysisDemands(), clusterId);
  if (!demands.length) {
    openClusterDetail._activeId = null;
    $("cluster-detail").hidden = true;
    syncActiveClusterHighlight(null);
    return;
  }
  openClusterDetail._activeId = clusterId;
  var meta = getClusterMeta(clusterId);
  var total = demands.length;
  var grades = { 1: 0, 2: 0, 3: 0, 4: 0 };
  demands.forEach(function (d) {
    if (grades[d.grade] !== undefined) grades[d.grade] += 1;
  });

  $("detail-title").textContent =
    (meta ? meta.name : clusterId) + " · " + total + "건";
  renderDetailKeywordSummary(demands, meta);

  var slices = buildPieSlices(grades, total);
  var cx = 90;
  var cy = 90;
  var r = 78;
  var paths = slices
    .map(function (s) {
      return (
        '<path d="' +
        describeSlice(cx, cy, r, s.start, s.end) +
        '" fill="' +
        s.color +
        '" stroke="#ffffff" stroke-width="2"><title>' +
        s.grade +
        "학년 " +
        s.ratio +
        "%</title></path>"
      );
    })
    .join("");

  $("detail-pie").innerHTML =
    '<svg viewBox="0 0 180 180" class="pie-svg" aria-label="학년 비율 원형그래프">' +
    (paths ||
      '<circle cx="90" cy="90" r="78" fill="#e2e8f0"></circle>') +
    '<circle cx="90" cy="90" r="42" fill="#fff"></circle>' +
    '<text x="90" y="86" text-anchor="middle" class="pie-center-label">총</text>' +
    '<text x="90" y="106" text-anchor="middle" class="pie-center-value">' +
    total +
    "건</text>" +
    "</svg>";

  $("detail-pie-legend").innerHTML = [1, 2, 3, 4]
    .map(function (g) {
      var n = grades[g] || 0;
      var ratio = total ? Math.round((n / total) * 1000) / 10 : 0;
      return (
        "<li><span class='swatch' style='background:" +
        GRADE_COLORS[g] +
        "'></span>" +
        g +
        "학년 " +
        n +
        "명 (" +
        ratio +
        "%)</li>"
      );
    })
    .join("");

  var moveOptions = getClusterMoveOptions(state.demands);
  $("detail-reasons").innerHTML = demands.length
    ? demands
        .map(function (d, i) {
          var currentCid = assignClusterId(d);
          var authorLabel = formatAuthorLabel(d);
          var optionsHtml = moveOptions
            .map(function (opt) {
              var selected = opt.id === currentCid ? " selected" : "";
              return (
                '<option value="' +
                escapeHtml(opt.id) +
                '"' +
                selected +
                ">" +
                escapeHtml(opt.name) +
                "</option>"
              );
            })
            .join("");
          return (
            "<li>" +
            "<strong>" +
            (i + 1) +
            ". " +
            escapeHtml(d.subject) +
            "</strong>" +
            '<span class="muted"> · ' +
            escapeHtml(authorLabel) +
            " · " +
            d.grade +
            "학년 · " +
            escapeHtml(d.career) +
            "</span>" +
            "<p>" +
            escapeHtml(d.reason) +
            "</p>" +
            '<div class="move-cluster-row">' +
            '<select class="move-cluster-select" data-move-select="' +
            escapeHtml(d.id) +
            '" aria-label="이동할 군집 선택">' +
            optionsHtml +
            "</select>" +
            '<button type="button" class="btn btn-ghost btn-sm btn-move-cluster" data-move-demand-id="' +
            escapeHtml(d.id) +
            '">군집 이동</button>' +
            "</div>" +
            "</li>"
          );
        })
        .join("")
    : '<li class="muted">사유가 없습니다.</li>';

  var decideBtn = $("btn-go-decision");
  var recommendBtn = $("btn-go-recommend");
  if (decideBtn) decideBtn.setAttribute("data-go-decide-cluster", clusterId);
  if (recommendBtn) recommendBtn.setAttribute("data-go-recommend-cluster", clusterId);

  var decCluster = $("dec-cluster");
  if (decCluster) {
    var previousCluster = decCluster.value;
    decCluster.value = clusterId;
    var appliedCluster = decCluster.value === clusterId;
    renderDecisionDemandList(clusterId);
    if (appliedCluster && previousCluster !== clusterId) {
      if ($("dec-status")) $("dec-status").value = "";
      if ($("dec-reason-code")) $("dec-reason-code").value = "";
      syncReasonGuide("");
      if ($("dec-reason-text")) $("dec-reason-text").value = "";
      if ($("dec-substitute")) $("dec-substitute").value = "";
      if ($("dec-save-msg")) $("dec-save-msg").textContent = "";
    }
  }

  $("cluster-detail").hidden = false;
  $("cluster-detail").scrollIntoView({ behavior: "smooth", block: "nearest" });
  syncActiveClusterHighlight(clusterId);
}

function renderProfessorOverview(activeDemands, summaries) {
  var totalEl = $("prof-overview-total");
  if (!totalEl) return;
  var demands = activeDemands || [];
  var pending = 0;
  var decided = 0;
  var opened = 0;
  var revised = 0;
  var rejected = 0;
  demands.forEach(function (demand) {
    var decision = findDecisionForDemand(state.decisions || [], demand);
    if (!decision) {
      pending += 1;
      return;
    }
    decided += 1;
    var status = normalizeStatus(decision.status);
    if (status === DECISION_STATUS.OPEN) opened += 1;
    else if (status === DECISION_STATUS.REVISE) revised += 1;
    else if (status === DECISION_STATUS.REJECT) rejected += 1;
  });
  var top = summaries && summaries.length ? summaries[0] : null;
  var semesterEl = $("analysis-semester");
  var semester = semesterEl ? semesterEl.value : "ALL";
  var unconfirmed = (state.extraOpinions || []).filter(function (opinion) {
    return !opinion.professorConfirmed && matchesSemester(opinion, semester);
  }).length;
  totalEl.textContent = demands.length + "건";
  $("prof-overview-pending").textContent = pending + "건";
  $("prof-overview-decided").textContent = decided + "건";
  $("prof-overview-decided-detail").textContent =
    "개설 " + opened + " · 개편 " + revised + " · 미반영 " + rejected;
  $("prof-overview-top").textContent = top
    ? top.name + "(" + top.count + "건)"
    : "없음";
  $("prof-overview-extra").textContent = "미확인 추가 의견 " + unconfirmed + "건";
}

function decisionStatusBadge(demand) {
  var decision = findDecisionForDemand(state.decisions || [], demand);
  if (!decision) return '<span class="badge pending">검토 중</span>';
  var status = normalizeStatus(decision.status);
  var cls = "badge pending";
  if (status === DECISION_STATUS.OPEN) cls = "badge ok";
  else if (status === DECISION_STATUS.REVISE) cls = "badge revise";
  else if (status === DECISION_STATUS.REJECT) cls = "badge reject";
  return '<span class="' + cls + '">' + escapeHtml(status || "검토 중") + "</span>";
}

function renderAllDemandsList() {
  var root = $("all-demands-list");
  if (!root) return;
  var searchEl = $("all-demands-search");
  var keyword = searchEl ? searchEl.value.trim().toLowerCase() : "";
  var activeDemands = getAnalysisDemands();
  var summaries = buildClusterSummaries(activeDemands);
  if (!summaries.length) {
    root.innerHTML = '<p class="empty-block">표시할 수요 항목이 없습니다.</p>';
    return;
  }
  var html = summaries
    .map(function (cluster, idx) {
      var demands = getClusterDemands(activeDemands, cluster.id);
      if (keyword) {
        var nameHit = String(cluster.name || "").toLowerCase().indexOf(keyword) !== -1;
        if (!nameHit) {
          demands = demands.filter(function (demand) {
            var fields = [
              demand.subject,
              demand.reason,
              demand.career,
              formatAuthorLabel(demand),
            ];
            return fields.join("\n").toLowerCase().indexOf(keyword) !== -1;
          });
        }
        if (!demands.length) return "";
      }
      var cards = demands.length
        ? demands
            .map(function (demand) {
              return (
                '<article class="all-demand-card">' +
                '<div class="all-demand-card-head">' +
                "<strong>" +
                escapeHtml(demand.subject) +
                "</strong>" +
                decisionStatusBadge(demand) +
                "</div>" +
                '<p class="muted">' +
                escapeHtml(demand.grade) +
                "학년 · " +
                escapeHtml(demand.career) +
                " · " +
                escapeHtml(formatAuthorLabel(demand)) +
                "</p>" +
                "<p><strong>요청 사유:</strong> " +
                escapeHtml(demand.reason) +
                "</p>" +
                "</article>"
              );
            })
            .join("")
        : '<p class="muted">이 군집에 표시할 수요가 없습니다.</p>';
      return (
        '<section class="all-demands-group">' +
        "<h4>TOP " +
        (idx + 1) +
        " · " +
        escapeHtml(cluster.name) +
        ' <span class="chip">' +
        demands.length +
        "건</span></h4>" +
        '<div class="all-demands-group-list">' +
        cards +
        "</div>" +
        "</section>"
      );
    })
    .join("");
  root.innerHTML =
    html || '<p class="empty-block">검색 조건에 맞는 수요 항목이 없습니다.</p>';
}

function refreshAllDemandsIfOpen() {
  var list = $("all-demands-list");
  if (list && !list.hidden) renderAllDemandsList();
}

function focusRecommendCluster(clusterId) {
  var target = null;
  document.querySelectorAll("#match-cards .recommend-card").forEach(function (card) {
    card.classList.remove("is-focused");
    if (card.getAttribute("data-cluster-id") === clusterId) target = card;
  });
  if (!target) return;
  target.classList.add("is-focused");
  target.scrollIntoView({ behavior: "smooth", block: "center" });
  clearTimeout(focusRecommendCluster._timer);
  focusRecommendCluster._timer = setTimeout(function () {
    target.classList.remove("is-focused");
  }, 1600);
}

function renderRecommendDetailCard(course) {
  var university = String((course && course.university) || "").trim();
  var department = String((course && course.department) || "").trim();
  var place = [university, department].filter(Boolean).join(" · ") || "-";
  var term = formatRefCourseTerm(course || {});
  var status = String((course && course.courseStatus) || "").trim();
  var meta = place;
  if (term && term !== "-") meta += " · " + term;
  if (status) meta += " · " + status;
  var description = String((course && course.description) || "").trim();
  return (
    '<article class="recommend-detail-card">' +
    "<h4>" +
    escapeHtml((course && course.name) || "-") +
    "</h4>" +
    '<p class="muted">' +
    escapeHtml(meta) +
    "</p>" +
    (description ? "<p>" + escapeHtml(description) + "</p>" : "") +
    "</article>"
  );
}

function renderProfessorDashboard() {
  var activeDemands = getAnalysisDemands();
  var summaries = buildClusterSummaries(activeDemands);
  renderProfessorOverview(activeDemands, summaries);

  renderClusterCharts(summaries, activeDemands);

  if (openClusterDetail._activeId && !$("cluster-detail").hidden) {
    var activeClusterDemands = getClusterDemands(activeDemands, openClusterDetail._activeId);
    if (!activeClusterDemands.length) {
      openClusterDetail._activeId = null;
      $("cluster-detail").hidden = true;
    } else {
      openClusterDetail(openClusterDetail._activeId);
    }
  }

  var matchRoot = $("match-cards");
  if (matchRoot) {
    var matchFilter = renderProfessorDashboard._matchFilter || "ALL";
    matchRoot.innerHTML =
      summaries
          .map(function (c) {
            var match = matchCoursesForCluster(c);
            var badgeClass = "badge pending";
            if (match.matchType === "개설 추천") badgeClass = "badge revise";
            else if (match.matchType === "개편 추천") badgeClass = "badge ok";
            var currentHtml = match.matchedCourse
              ? escapeHtml(courseDisplayName(match.matchedCourse))
              : '<span class="muted">해당 과목 없음 (신규 개설 검토)</span>';
            var recommendHtml =
              match.recommendCourses && match.recommendCourses.length
                ? '<div class="course-chip-list">' +
                  match.recommendCourses
                    .map(function (course) {
                      return (
                        '<span class="course-chip">' +
                        escapeHtml(courseDisplayName(course)) +
                        "</span>"
                      );
                    })
                    .join("") +
                  "</div>"
                : "-";
            var allRecommend = match.allRecommendCourses || [];
            var openDetails = renderProfessorDashboard._openRecommendDetails || {};
            var detailOpen = !!openDetails[c.id];
            var detailToggleHtml =
              allRecommend.length > 3
                ? '<button type="button" class="btn btn-ghost btn-sm" data-toggle-recommend-detail="' +
                  escapeHtml(c.id) +
                  '" aria-expanded="' +
                  (detailOpen ? "true" : "false") +
                  '">' +
                  (detailOpen ? "추천 과목 접기" : "추천 과목 자세히 보기") +
                  "</button>"
                : "";
            var detailListHtml =
              allRecommend.length > 3
                ? '<div class="recommend-detail-list"' +
                  (detailOpen ? "" : " hidden") +
                  ">" +
                  allRecommend.map(renderRecommendDetailCard).join("") +
                  "</div>"
                : "";
            return (
              '<article class="recommend-card" data-cluster-id="' +
              escapeHtml(c.id) +
              '" data-match-type="' +
              escapeHtml(match.matchType) +
              '">' +
              '<header class="recommend-card-head">' +
              '<div class="recommend-card-title"><strong>' +
              escapeHtml(c.name) +
              '</strong><span class="chip">' +
              c.count +
              "건</span></div>" +
              '<span class="' +
              badgeClass +
              '">' +
              escapeHtml(match.matchType) +
              "</span>" +
              "</header>" +
              '<div class="recommend-compare">' +
              '<div class="recommend-col"><span class="recommend-col-label">현행 · 가천대 행정학과</span>' +
              currentHtml +
              "</div>" +
              '<div class="recommend-col"><span class="recommend-col-label">추천 · 타대학 참고 과목</span>' +
              recommendHtml +
              "</div>" +
              "</div>" +
              '<div class="recommend-card-actions">' +
              '<button type="button" class="btn btn-primary btn-sm" data-go-decide-cluster="' +
              escapeHtml(c.id) +
              '">이 군집 결정 작성 ↓</button>' +
              detailToggleHtml +
              "</div>" +
              detailListHtml +
              "</article>"
            );
          })
          .join("") +
      '<p class="empty-state" id="recommend-empty-msg" hidden>해당 조건에 맞는 추천 과목이 없습니다.</p>';
    applyRecommendFilter(matchFilter);
  }

  var select = $("dec-cluster");
  var prev = select.value;
  select.innerHTML =
    '<option value="">군집 선택</option>' +
    summaries
      .map(function (c) {
        return (
          '<option value="' +
          c.id +
          '">' +
          escapeHtml(c.name) +
          " (" +
          c.count +
          "건)</option>"
        );
      })
      .join("");
  if (prev) select.value = prev;
  renderDecisionDemandList(select.value);

  $("dec-substitute").innerHTML = buildSubstituteOptionsHtml(
    $("dec-substitute").value
  );
  refreshAllDemandsIfOpen();
}

function buildSubstituteOptionsHtml(selectedId) {
  var sel = selectedId || "";
  var courseOpts = COURSES.map(function (c) {
    return (
      '<option value="' +
      escapeHtml(c.id) +
      '"' +
      (c.id === sel ? " selected" : "") +
      ">" +
      escapeHtml(courseDisplayName(c)) +
      "</option>"
    );
  }).join("");
  var extraOpts =
    '<option value="ALT_OTHER_DEPT"' +
    (sel === "ALT_OTHER_DEPT" ? " selected" : "") +
    ">타과 수강 가능</option>" +
    '<option value="ALT_LIBERAL_ARTS"' +
    (sel === "ALT_LIBERAL_ARTS" ? " selected" : "") +
    ">교양 과목 수강 가능</option>";
  return '<option value="">해당 없음</option>' + courseOpts + extraOpts;
}

function getReasonDefaultText(code) {
  if (!code) return "";
  var found = REASON_CODES.find(function (r) {
    return r.code === code;
  });
  return found && typeof found.defaultText === "string" ? found.defaultText : "";
}

function syncReasonGuide(code) {
  var el = $("dec-reason-guide");
  if (!el) return;
  var found = code
    ? REASON_CODES.find(function (r) {
        return r.code === code;
      })
    : null;
  var guide = found && found.guide ? found.guide : "";
  if (!guide) {
    el.hidden = true;
    el.textContent = "";
    return;
  }
  el.hidden = false;
  el.textContent = guide;
}

function getSelectedDecisionDemandIds() {
  var list = $("dec-demands-list");
  if (!list) return [];
  var ids = [];
  list
    .querySelectorAll('input[type="checkbox"][data-dec-demand-id]:checked')
    .forEach(function (cb) {
      ids.push(cb.getAttribute("data-dec-demand-id"));
    });
  return ids;
}

function updateDecisionSelectionSummary(totalCount) {
  var summary = $("dec-demands-summary");
  if (!summary) return;
  var checkedCount = getSelectedDecisionDemandIds().length;
  if (!totalCount) {
    summary.textContent = "적용 대상 수요 선택 (0건)";
    return;
  }
  if (checkedCount === 0 || checkedCount === totalCount) {
    summary.textContent =
      "적용 대상 수요 선택 · 전체 적용 (" + totalCount + "건)";
  } else {
    summary.textContent =
      "적용 대상 수요 선택 · " + checkedCount + " / " + totalCount + "건 선택됨";
  }
}

function renderDecisionDemandList(clusterId) {
  var wrap = $("dec-demands-wrap");
  var listEl = $("dec-demands-list");
  var hintEl = $("dec-demands-hint");
  var btnSelectAll = $("btn-dec-select-all");
  var btnClearAll = $("btn-dec-clear-all");
  if (!wrap || !listEl) return;

  if (!clusterId) {
    wrap.hidden = true;
    listEl.innerHTML = "";
    return;
  }

  var allDemands = getClusterDemands(getAnalysisDemands(), clusterId);
  if (!allDemands.length) {
    wrap.hidden = true;
    listEl.innerHTML = "";
    return;
  }

  var pendingDemands = allDemands.filter(function (d) {
    return !findDecisionForDemand(state.decisions || [], d);
  });
  var completedCount = allDemands.length - pendingDemands.length;

  if (!pendingDemands.length) {
    if (btnSelectAll) btnSelectAll.hidden = true;
    if (btnClearAll) btnClearAll.hidden = true;
    if (hintEl) hintEl.hidden = true;
    var summary = $("dec-demands-summary");
    if (summary) {
      summary.textContent = "적용 대상 수요 선택 · 처리 완료 (" + allDemands.length + "건)";
    }
    listEl.innerHTML =
      '<p class="muted" style="margin:0">이 군집의 모든 수요가 처리 완료되었습니다. 수정이 필요하면 「결정내용·수정」 탭을 이용해 주세요.</p>';
    wrap.hidden = false;
    return;
  }

  if (btnSelectAll) btnSelectAll.hidden = false;
  if (btnClearAll) btnClearAll.hidden = false;
  if (hintEl) {
    hintEl.hidden = false;
    hintEl.textContent =
      "아무것도 선택하지 않거나 전체를 선택하면 군집 내 미처리 수요 전체에 적용됩니다.";
  }

  var prevChecked = {};
  getSelectedDecisionDemandIds().forEach(function (id) {
    prevChecked[id] = true;
  });

  listEl.innerHTML =
    (completedCount > 0
      ? '<p class="muted" style="margin:0 0 0.25rem">미검토 ' +
        pendingDemands.length +
        "건만 표시됩니다. (처리완료 " +
        completedCount +
        "건 제외)</p>"
      : "") +
    pendingDemands
      .map(function (d) {
        var authorLabel = formatAuthorLabel(d);
        var reasonShort = String(d.reason || "").trim();
        if (reasonShort.length > 60) {
          reasonShort = reasonShort.slice(0, 60) + "…";
        }
        var checkedAttr = prevChecked[d.id] ? " checked" : "";
        return (
          '<label class="dec-demand-item">' +
          '<input type="checkbox" data-dec-demand-id="' +
          escapeHtml(d.id) +
          '"' +
          checkedAttr +
          " />" +
          "<div>" +
          "<strong>" +
          escapeHtml(d.subject) +
          "</strong> " +
          '<span class="badge pending">미검토</span>' +
          '<span class="dec-demand-meta">' +
          escapeHtml(authorLabel) +
          " · " +
          escapeHtml(d.grade) +
          "학년 · " +
          escapeHtml(reasonShort) +
          "</span>" +
          "</div>" +
          "</label>"
        );
      })
      .join("");

  wrap.hidden = false;
  updateDecisionSelectionSummary(pendingDemands.length);
}

function getDemandsAppliedToDecision(decision) {
  var allDemands = state.demands || [];
  if (decision.demandId) {
    var single = allDemands.find(function (d) {
      return d.id === decision.demandId;
    });
    return single ? [single] : [];
  }
  return getActiveDemands(allDemands).filter(function (d) {
    if (assignClusterId(d) !== decision.clusterId) return false;
    var resolved = findDecisionForDemand(state.decisions || [], d);
    return resolved && resolved.id === decision.id;
  });
}

function buildDecisionEditFormHtml(demand, clusterId, dec) {
  var curStatus = dec ? normalizeStatus(dec.status) : "";
  var statusOpts =
    '<option value="">상태 선택</option>' +
    [DECISION_STATUS.OPEN, DECISION_STATUS.REVISE, DECISION_STATUS.REJECT]
      .map(function (s) {
        return (
          '<option value="' +
          escapeHtml(s) +
          '"' +
          (s === curStatus ? " selected" : "") +
          ">" +
          escapeHtml(s) +
          "</option>"
        );
      })
      .join("");

  var curReasonCode = dec ? dec.reasonCode || "" : "";
  var reasonOpts =
    '<option value="">사유 코드 선택</option>' +
    REASON_CODES.map(function (r) {
      return (
        '<option value="' +
        escapeHtml(r.code) +
        '"' +
        (r.code === curReasonCode ? " selected" : "") +
        ">" +
        escapeHtml(r.label) +
        "</option>"
      );
    }).join("");

  var subOpts = buildSubstituteOptionsHtml(dec ? dec.substituteCourseId : "");

  return (
    '<form class="decision-edit-form" data-edit-demand-id="' +
    escapeHtml(demand.id) +
    '" data-edit-cluster-id="' +
    escapeHtml(clusterId) +
    '" novalidate style="margin-top:0.75rem;padding-top:0.75rem;border-top:1px dashed var(--line)">' +
    '<div class="grid-2">' +
    "<div>" +
    '<div class="field"><label>결정 상태</label><select class="edit-status">' +
    statusOpts +
    "</select></div>" +
    '<div class="field"><label>사유 코드</label><select class="edit-reason-code">' +
    reasonOpts +
    "</select></div>" +
    "</div>" +
    "<div>" +
    '<div class="field"><label>안내할 대체 수강 과목 (선택)</label><select class="edit-substitute">' +
    subOpts +
    "</select></div>" +
    '<div class="field"><label>사유 문구</label><textarea class="edit-reason-text" placeholder="학생에게 공개될 공식 사유 (5자 이상)">' +
    escapeHtml(dec && dec.reasonText ? dec.reasonText : "") +
    "</textarea></div>" +
    "</div>" +
    "</div>" +
    '<div class="actions">' +
    '<button type="submit" class="btn btn-primary btn-sm">저장</button>' +
    '<button type="button" class="btn btn-ghost btn-sm btn-cancel-edit">취소</button>' +
    "</div>" +
    '<p class="form-msg edit-msg"></p>' +
    "</form>"
  );
}

function renderDecisionsHistory(editingDemandId, openClusterId) {
  var root = $("decisions-history-list");
  if (!root) return;
  if (editingDemandId !== undefined) {
    renderDecisionsHistory._editingDemandId = editingDemandId;
  }
  if (openClusterId !== undefined) {
    renderDecisionsHistory._openClusterId = openClusterId;
  }
  var activeEditDemandId = renderDecisionsHistory._editingDemandId || null;
  var activeClusterId = renderDecisionsHistory._openClusterId || null;
  var searchEl = $("decisions-search");
  var semesterEl = $("decisions-semester");
  var keyword = searchEl ? searchEl.value.trim().toLowerCase() : "";
  var semester = semesterEl ? semesterEl.value : "ALL";

  var activeDemands = getActiveDemands(state.demands).filter(function (d) {
    return matchesSemester(d, semester);
  });
  var summaries = buildClusterSummaries(activeDemands);

  if (!summaries.length) {
    root.innerHTML =
      semester !== "ALL"
        ? '<p class="empty-block">선택한 학기에 표시할 수요 군집이 없습니다.</p>'
        : '<p class="empty-block">표시할 수요 군집이 없습니다.</p>';
    return;
  }

  var filteredGroups = [];
  summaries.forEach(function (c) {
    var allClusterDemands = getClusterDemands(activeDemands, c.id);
    var clusterNameMatch =
      keyword && String(c.name || "").toLowerCase().indexOf(keyword) !== -1;
    var matchedDemands = keyword
      ? allClusterDemands.filter(function (d) {
          if (clusterNameMatch) return true;
          var dec = findDecisionForDemand(state.decisions || [], d);
          var statusLabel = dec ? normalizeStatus(dec.status) : "검토 중";
          var haystack = [
            c.name,
            d.subject,
            d.reason,
            formatAuthorLabel(d),
            d.authorName || "",
            d.authorStudentId || "",
            statusLabel,
            dec ? reasonLabel(dec.reasonCode) : "",
            dec ? dec.reasonText || "" : "",
          ]
            .join(" ")
            .toLowerCase();
          return haystack.indexOf(keyword) !== -1;
        })
      : allClusterDemands;

    if (matchedDemands.length) {
      filteredGroups.push({
        cluster: c,
        demands: matchedDemands,
      });
    }
  });

  if (!filteredGroups.length) {
    root.innerHTML =
      '<p class="empty-block">검색 조건에 맞는 결정 내역이 없습니다.</p>';
    return;
  }

  root.innerHTML = filteredGroups
    .map(function (group) {
      var c = group.cluster;
      var clusterDemands = group.demands;
      var completedCount = clusterDemands.filter(function (d) {
        return !!findDecisionForDemand(state.decisions || [], d);
      }).length;
      var pendingCount = clusterDemands.length - completedCount;
      var isOpen = activeClusterId === c.id;
      var statusCounts = { 개설: 0, 개편: 0, 미반영: 0, 대기: 0 };
      clusterDemands.forEach(function (d) {
        var dec = findDecisionForDemand(state.decisions || [], d);
        var label = dec ? normalizeStatus(dec.status) : "검토 중";
        if (label === "개설") statusCounts["개설"] += 1;
        else if (label === "개편") statusCounts["개편"] += 1;
        else if (label === "미반영") statusCounts["미반영"] += 1;
        else statusCounts["대기"] += 1;
      });
      var detailBadges = [
        ["개설", "badge ok"],
        ["개편", "badge revise"],
        ["미반영", "badge reject"],
        ["대기", "badge pending"],
      ]
        .filter(function (item) {
          return statusCounts[item[0]] > 0;
        })
        .map(function (item) {
          return (
            '<span class="' +
            item[1] +
            '">' +
            item[0] +
            " " +
            statusCounts[item[0]] +
            "</span>"
          );
        })
        .join("");
      var statusBadge =
        pendingCount === 0
          ? '<span class="badge ok">전체 처리완료</span>'
          : '<span class="badge pending">미처리 ' + pendingCount + "건</span>";

      var detailsHtml = "";
      if (isOpen) {
        detailsHtml =
          '<div class="dec-cluster-demands" style="margin-top:0.85rem;display:grid;gap:0.75rem">' +
          clusterDemands
            .map(function (d, idx) {
              var dec = findDecisionForDemand(state.decisions || [], d);
              var statusLabel = dec ? normalizeStatus(dec.status) : "검토 중";
              var subCourse = dec ? getCourseById(dec.substituteCourseId) : null;
              var isEditing = activeEditDemandId === d.id;
              return (
                '<div class="card-soft" style="padding:0.85rem 1rem" data-demand-item="' +
                escapeHtml(d.id) +
                '">' +
                '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.6rem;flex-wrap:wrap">' +
                "<div>" +
                "<strong>" +
                (idx + 1) +
                ". " +
                escapeHtml(d.subject) +
                "</strong>" +
                '<p class="muted" style="margin:0.2rem 0 0">' +
                escapeHtml(formatAuthorLabel(d)) +
                " · " +
                escapeHtml(d.grade) +
                "학년" +
                "</p>" +
                "</div>" +
                '<span class="' +
                metricsStatusClass(statusLabel) +
                '">' +
                escapeHtml(statusLabel) +
                "</span>" +
                "</div>" +
                '<p style="margin:0.45rem 0 0.35rem"><strong>요청 사유:</strong> ' +
                escapeHtml(d.reason) +
                "</p>" +
                (dec
                  ? '<p style="margin:0.2rem 0"><strong>사유 코드:</strong> ' +
                    escapeHtml(reasonLabel(dec.reasonCode)) +
                    "</p>" +
                    '<p style="margin:0.2rem 0"><strong>대체 수강 과목:</strong> ' +
                    escapeHtml(subCourse ? courseDisplayName(subCourse) : "해당 없음") +
                    "</p>" +
                    '<p style="margin:0.2rem 0"><strong>사유 문구:</strong> ' +
                    escapeHtml(dec.reasonText || "-") +
                    "</p>"
                  : '<p class="muted" style="margin:0.2rem 0">아직 저장된 결정이 없습니다. 아래 수정 버튼으로 바로 입력·저장할 수 있습니다.</p>') +
                '<div class="actions" style="margin-top:0.5rem">' +
                '<button type="button" class="btn btn-ghost btn-sm btn-edit-decision" data-edit-demand-id="' +
                escapeHtml(d.id) +
                '">' +
                (isEditing ? "편집 닫기" : "수정") +
                "</button>" +
                "</div>" +
                (isEditing ? buildDecisionEditFormHtml(d, c.id, dec) : "") +
                "</div>"
              );
            })
            .join("") +
          "</div>";
      }

      return (
        '<article class="result-card" data-decision-cluster="' +
        escapeHtml(c.id) +
        '">' +
        '<header class="btn-toggle-dec-cluster" data-toggle-cluster-id="' +
        escapeHtml(c.id) +
        '" style="cursor:pointer">' +
        "<div><h3>" +
        escapeHtml(c.name) +
        '</h3><p class="muted">전체 ' +
        clusterDemands.length +
        "건 · 처리완료 " +
        completedCount +
        "건 · " +
        (isOpen ? "클릭하여 접기" : "클릭하여 세부 수요 및 결정 내용 보기") +
        "</p></div>" +
        '<div class="dec-header-badges">' +
        statusBadge +
        detailBadges +
        "</div>" +
        "</header>" +
        detailsHtml +
        "</article>"
      );
    })
    .join("");
}

var curriculumSummaries = [];
var curriculumSummariesReady = false;
var summaryEditId = null;
var summarySaving = false;

function summaryFromRow(row) {
  return {
    id: row.id,
    semester: row.semester || "",
    subject: row.subject || "",
    status: normalizeStatus(row.status || ""),
    reasonText: row.reason_text || "",
    substituteName: row.substitute_name || "",
    clusterId: row.cluster_id || "",
    clusterName: row.cluster_name || "",
    demandId: row.demand_id || "",
    isManual: !!row.is_manual,
  };
}

function semesterOptionLabel(key) {
  var found = getAvailableSemesters().filter(function (opt) {
    return opt.key === key;
  })[0];
  return found ? found.label : key || "-";
}

function concreteSemesterOptionsHtml(selected) {
  return getAvailableSemesters()
    .filter(function (opt) {
      return opt.key !== "ALL";
    })
    .map(function (opt) {
      return (
        '<option value="' +
        escapeHtml(opt.key) +
        '"' +
        (opt.key === selected ? " selected" : "") +
        ">" +
        escapeHtml(opt.label) +
        "</option>"
      );
    })
    .join("");
}

function defaultConcreteSemester() {
  var filter = $("summary-semester");
  if (filter && filter.value && filter.value !== "ALL") return filter.value;
  var options = getAvailableSemesters().filter(function (opt) {
    return opt.key !== "ALL";
  });
  return options.length ? options[options.length - 1].key : "2026-2";
}

function fillConcreteSemesterSelect(el, selected) {
  if (!el) return;
  var value = selected || el.value;
  if (!value || value === "ALL") value = defaultConcreteSemester();
  el.innerHTML = concreteSemesterOptionsHtml(value);
  el.value = value;
}

function listOpenDecisionClusters() {
  var semesterEl = $("summary-semester");
  var semester = semesterEl ? semesterEl.value : "ALL";
  var active = getActiveDemands(state && state.demands).filter(function (demand) {
    return matchesSemester(demand, semester);
  });
  return buildClusterSummaries(active)
    .map(function (cluster) {
      var demands = getClusterDemands(active, cluster.id).filter(function (demand) {
        var decision = findDecisionForDemand(state.decisions || [], demand);
        if (!decision) return false;
        var status = normalizeStatus(decision.status);
        return status === DECISION_STATUS.OPEN || status === DECISION_STATUS.REVISE;
      });
      return { cluster: cluster, demands: demands };
    })
    .filter(function (group) {
      return group.demands.length > 0;
    });
}

function decisionSubstituteName(decision) {
  if (!decision || !decision.substituteCourseId) return "";
  var course = getCourseById(decision.substituteCourseId);
  return course ? courseDisplayName(course) : "";
}

function visibleCurriculumSummaries() {
  var semesterEl = $("summary-semester");
  var semester = semesterEl ? semesterEl.value : "ALL";
  if (!semester || semester === "ALL") return curriculumSummaries.slice();
  return curriculumSummaries.filter(function (item) {
    return item.semester === semester;
  });
}

function summaryHeadline(entry) {
  var title = entry.subject || "교과목";
  if (entry.status === DECISION_STATUS.OPEN) {
    return "「" + title + "」 과목이 추후 신규 교과목 개설로 확정되었습니다.";
  }
  return "「" + title + "」 과목이 추후 기존 교과목 개편으로 반영될 예정입니다.";
}

function summaryCardHtml(entry, editing) {
  if (editing) {
    return (
      '<article class="result-card" data-summary-id="' +
      escapeHtml(entry.id) +
      '">' +
      "<header><div><h3>요약 수정</h3>" +
      (entry.clusterName
        ? '<p class="muted">' + escapeHtml(entry.clusterName) + "</p>"
        : "") +
      "</div></header>" +
      '<div class="field"><label for="summary-edit-subject">과목명</label>' +
      '<input id="summary-edit-subject" type="text" value="' +
      escapeHtml(entry.subject) +
      '" /></div>' +
      '<div class="field"><label for="summary-edit-status">상태</label>' +
      '<select id="summary-edit-status">' +
      '<option value="개설"' +
      (entry.status === "개설" ? " selected" : "") +
      ">개설</option>" +
      '<option value="개편"' +
      (entry.status === "개편" ? " selected" : "") +
      ">개편</option></select></div>" +
      '<div class="field"><label for="summary-edit-reason">공식 사유</label>' +
      '<textarea id="summary-edit-reason" rows="3">' +
      escapeHtml(entry.reasonText) +
      "</textarea></div>" +
      '<div class="field"><label for="summary-edit-substitute">추가 안내사항 (선택)</label>' +
      '<input id="summary-edit-substitute" type="text" value="' +
      escapeHtml(entry.substituteName) +
      '" /></div>' +
      '<div class="actions">' +
      '<button type="button" class="btn btn-primary" data-summary-save="' +
      escapeHtml(entry.id) +
      '">저장</button>' +
      '<button type="button" class="btn btn-ghost" data-summary-cancel="' +
      escapeHtml(entry.id) +
      '">취소</button></div>' +
      '<p class="form-msg" id="summary-edit-msg"></p></article>'
    );
  }
  var subHtml = entry.substituteName
    ? '<p class="muted" style="margin:0.35rem 0 0"><strong>추가 안내사항:</strong> ' +
      escapeHtml(entry.substituteName) +
      "</p>"
    : "";
  return (
    '<article class="result-card" data-summary-id="' +
    escapeHtml(entry.id) +
    '">' +
    "<header><div><h3>" +
    escapeHtml(entry.subject || "-") +
    "</h3>" +
    (entry.clusterName
      ? '<p class="muted">' + escapeHtml(entry.clusterName) + "</p>"
      : "") +
    "</div>" +
    '<span class="badge ok">' +
    escapeHtml(entry.status) +
    "</span></header>" +
    '<p style="margin:0 0 0.45rem;font-weight:600">' +
    escapeHtml(summaryHeadline(entry)) +
    "</p>" +
    '<p style="margin:0"><strong>사유:</strong> ' +
    escapeHtml(entry.reasonText || "-") +
    "</p>" +
    subHtml +
    '<div class="actions" style="margin-top:0.75rem">' +
    '<button type="button" class="btn btn-ghost btn-sm" data-summary-edit="' +
    escapeHtml(entry.id) +
    '">수정</button>' +
    '<button type="button" class="btn btn-ghost btn-sm" data-summary-delete="' +
    escapeHtml(entry.id) +
    '">삭제</button></div></article>'
  );
}

function paintProfessorSummaryCards() {
  var root = $("summary-cards");
  if (!root || summaryEditId) return;
  if (!curriculumSummariesReady) {
    root.innerHTML = '<p class="empty-block">요약을 불러오는 중입니다.</p>';
    return;
  }
  var entries = visibleCurriculumSummaries();
  if (!entries.length) {
    root.innerHTML =
      '<p class="empty-block">아직 추후 개설 또는 개편으로 확정된 교과목이 없습니다.</p>';
    return;
  }
  root.innerHTML = entries
    .map(function (entry) {
      return summaryCardHtml(entry, summaryEditId === entry.id);
    })
    .join("");
}

function renderSummary() {
  refreshSummaryClusterOptions();
  paintProfessorSummaryCards();
}

async function fetchCurriculumSummaries() {
  var res = await getSupabase()
    .from("curriculum_summaries")
    .select(
      "id, semester, subject, status, reason_text, substitute_name, cluster_id, cluster_name, demand_id, is_manual, created_at"
    )
    .order("created_at", { ascending: false });
  if (res.error) throw res.error;
  curriculumSummaries = (res.data || []).map(summaryFromRow);
  curriculumSummariesReady = true;
  return curriculumSummaries;
}

function reloadCurriculumSummaries() {
  return fetchCurriculumSummaries()
    .then(function () {
      renderSummary();
    })
    .catch(function (err) {
      var root = $("summary-cards");
      if (root && !summaryEditId) {
        root.innerHTML =
          '<p class="empty-block">' + escapeHtml(formatDbError(err)) + "</p>";
      }
      showToast(formatDbError(err), true);
    });
}

function setSummaryFormMessage(id, message, isError) {
  var el = $(id);
  if (!el) return;
  el.textContent = message || "";
  el.className = "form-msg" + (message ? (isError ? " error" : " ok") : "");
}

function readSummaryDraft(prefix) {
  var subject = ($(prefix + "-subject") && $(prefix + "-subject").value || "").trim();
  var status = normalizeStatus($(prefix + "-status") && $(prefix + "-status").value);
  var reasonText = ($(prefix + "-reason") && $(prefix + "-reason").value || "").trim();
  var substituteName = (
    ($(prefix + "-substitute") && $(prefix + "-substitute").value) ||
    ""
  ).trim();
  if (!subject) return { ok: false, message: "과목명을 입력해 주세요." };
  if (status !== DECISION_STATUS.OPEN && status !== DECISION_STATUS.REVISE) {
    return { ok: false, message: "상태는 개설 또는 개편만 저장할 수 있습니다." };
  }
  if (!reasonText) return { ok: false, message: "공식 사유를 입력해 주세요." };
  return {
    ok: true,
    subject: subject,
    status: status,
    reasonText: reasonText,
    substituteName: substituteName,
  };
}

function newSummaryId() {
  return (
    "SUM-" +
    Date.now().toString(36) +
    "-" +
    Math.random().toString(36).slice(2, 8)
  );
}

async function insertCurriculumSummary(payload) {
  var now = new Date().toISOString();
  var res = await getSupabase()
    .from("curriculum_summaries")
    .insert(
      Object.assign({}, payload, {
        id: newSummaryId(),
        created_at: now,
        updated_at: now,
      })
    )
    .select("id");
  if (res.error) throw res.error;
}

async function updateCurriculumSummary(id, draft) {
  var res = await getSupabase()
    .from("curriculum_summaries")
    .update({
      subject: draft.subject,
      status: draft.status,
      reason_text: draft.reasonText,
      substitute_name: draft.substituteName || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (res.error) throw res.error;
}

async function deleteCurriculumSummary(id) {
  var res = await getSupabase().from("curriculum_summaries").delete().eq("id", id);
  if (res.error) throw res.error;
}

function resetSummaryPickDemand() {
  var demand = $("summary-demand");
  if (!demand) return;
  demand.innerHTML =
    '<option value="">세부 항목 선택</option><option value="__MANUAL__">직접입력</option>';
  demand.value = "";
  demand.disabled = true;
  var fields = $("summary-pick-fields");
  if (fields) fields.hidden = true;
  setSummaryFormMessage("summary-pick-msg", "");
}

function refreshSummaryClusterOptions() {
  var select = $("summary-cluster");
  if (!select || !state) return;
  var current = select.value;
  var groups = listOpenDecisionClusters();
  select.innerHTML =
    '<option value="">군집 선택</option>' +
    groups
      .map(function (group) {
        return (
          '<option value="' +
          escapeHtml(group.cluster.id) +
          '">' +
          escapeHtml(group.cluster.name) +
          " (" +
          group.demands.length +
          "건)</option>"
        );
      })
      .join("");
  var stillThere = groups.some(function (group) {
    return group.cluster.id === current;
  });
  select.value = stillThere ? current : "";
  if (!stillThere) resetSummaryPickDemand();
}

function fillSummaryDemandOptions(clusterId) {
  var demand = $("summary-demand");
  if (!demand) return;
  var group = listOpenDecisionClusters().filter(function (item) {
    return item.cluster.id === clusterId;
  })[0];
  var html = '<option value="">세부 항목 선택</option>';
  if (group) {
    group.demands.forEach(function (item) {
      var decision = findDecisionForDemand(state.decisions || [], item);
      var status = decision ? normalizeStatus(decision.status) : "";
      html +=
        '<option value="' +
        escapeHtml(item.id) +
        '">' +
        escapeHtml(item.subject || item.id) +
        (status ? " · " + escapeHtml(status) : "") +
        "</option>";
    });
  }
  html += '<option value="__MANUAL__">직접입력</option>';
  demand.innerHTML = html;
  demand.disabled = !clusterId;
  demand.value = "";
  var fields = $("summary-pick-fields");
  if (fields) fields.hidden = true;
  setSummaryFormMessage("summary-pick-msg", "");
}

function applySummaryDemandSelection() {
  var demandId = $("summary-demand") ? $("summary-demand").value : "";
  var fields = $("summary-pick-fields");
  if (!fields) return;
  if (!demandId) {
    fields.hidden = true;
    return;
  }
  fields.hidden = false;
  if (demandId === "__MANUAL__") {
    $("summary-pick-subject").value = "";
    $("summary-pick-status").value = DECISION_STATUS.OPEN;
    $("summary-pick-reason").value = "";
    $("summary-pick-substitute").value = "";
    return;
  }
  var group = listOpenDecisionClusters().filter(function (item) {
    return item.cluster.id === $("summary-cluster").value;
  })[0];
  var demand = group
    ? group.demands.filter(function (item) {
        return item.id === demandId;
      })[0]
    : null;
  var decision = demand ? findDecisionForDemand(state.decisions || [], demand) : null;
  $("summary-pick-subject").value = demand ? demand.subject || "" : "";
  $("summary-pick-status").value = decision
    ? normalizeStatus(decision.status)
    : DECISION_STATUS.OPEN;
  $("summary-pick-reason").value = decision ? decision.reasonText || "" : "";
  $("summary-pick-substitute").value = decisionSubstituteName(decision);
}

async function onSavePickedSummary(event) {
  event.preventDefault();
  if (summarySaving) return;
  var demandId = $("summary-demand") ? $("summary-demand").value : "";
  var clusterId = $("summary-cluster") ? $("summary-cluster").value : "";
  if (!clusterId || !demandId) {
    setSummaryFormMessage("summary-pick-msg", "군집과 세부 항목을 선택해 주세요.", true);
    return;
  }
  var draft = readSummaryDraft("summary-pick");
  if (!draft.ok) {
    setSummaryFormMessage("summary-pick-msg", draft.message, true);
    return;
  }
  var group = listOpenDecisionClusters().filter(function (item) {
    return item.cluster.id === clusterId;
  })[0];
  var isManual = demandId === "__MANUAL__";
  var demand = !isManual && group
    ? group.demands.filter(function (item) {
        return item.id === demandId;
      })[0]
    : null;
  var semester = "";
  if (isManual) {
    var filterEl = $("summary-semester");
    var filterValue = filterEl ? String(filterEl.value || "") : "";
    if (filterValue && filterValue !== "ALL") {
      semester = filterValue;
    } else {
      var firstDemand = group && group.demands[0];
      semester = firstDemand
        ? getSemesterKey(firstDemand.createdAt || firstDemand.updatedAt)
        : "";
      if (!semester) semester = defaultConcreteSemester();
    }
  } else {
    semester = getSemesterKey(demand && (demand.createdAt || demand.updatedAt));
    if (!semester) {
      setSummaryFormMessage("summary-pick-msg", "학기를 선택해 주세요.", true);
      return;
    }
  }
  summarySaving = true;
  try {
    await insertCurriculumSummary({
      semester: semester,
      subject: draft.subject,
      status: draft.status,
      reason_text: draft.reasonText,
      substitute_name: draft.substituteName || null,
      cluster_id: clusterId,
      cluster_name: group ? group.cluster.name : null,
      demand_id: isManual ? null : demandId,
      is_manual: isManual,
    });
    setSummaryFormMessage("summary-pick-msg", "요약을 저장했습니다.", false);
    fillSummaryDemandOptions(clusterId);
    await reloadCurriculumSummaries();
    showToast("추후 개편 요약을 저장했습니다");
  } catch (err) {
    setSummaryFormMessage("summary-pick-msg", formatDbError(err), true);
    showToast(formatDbError(err), true);
  } finally {
    summarySaving = false;
  }
}

async function onSaveCreatedSummary(event) {
  event.preventDefault();
  if (summarySaving) return;
  var draft = readSummaryDraft("summary-create");
  if (!draft.ok) {
    setSummaryFormMessage("summary-create-msg", draft.message, true);
    return;
  }
  var filterEl = $("summary-semester");
  var filterValue = filterEl ? String(filterEl.value || "") : "";
  var semester =
    filterValue && filterValue !== "ALL" ? filterValue : defaultConcreteSemester();
  summarySaving = true;
  try {
    await insertCurriculumSummary({
      semester: semester,
      subject: draft.subject,
      status: draft.status,
      reason_text: draft.reasonText,
      substitute_name: draft.substituteName || null,
      cluster_id: null,
      cluster_name: null,
      demand_id: null,
      is_manual: true,
    });
    $("summary-create-form").hidden = true;
    $("summary-create-subject").value = "";
    $("summary-create-reason").value = "";
    $("summary-create-substitute").value = "";
    setSummaryFormMessage("summary-create-msg", "");
    await reloadCurriculumSummaries();
    showToast("추후 개편 요약을 저장했습니다");
  } catch (err) {
    setSummaryFormMessage("summary-create-msg", formatDbError(err), true);
    showToast(formatDbError(err), true);
  } finally {
    summarySaving = false;
  }
}

function openSummaryEditor(id) {
  summaryEditId = id;
  var root = $("summary-cards");
  if (!root) return;
  var entries = visibleCurriculumSummaries();
  root.innerHTML = entries
    .map(function (entry) {
      return summaryCardHtml(entry, entry.id === id);
    })
    .join("");
}

async function saveSummaryEditor(id) {
  if (summarySaving) return;
  var draft = readSummaryDraft("summary-edit");
  if (!draft.ok) {
    setSummaryFormMessage("summary-edit-msg", draft.message, true);
    return;
  }
  summarySaving = true;
  try {
    await updateCurriculumSummary(id, draft);
    summaryEditId = null;
    await reloadCurriculumSummaries();
    showToast("요약을 수정했습니다");
  } catch (err) {
    setSummaryFormMessage("summary-edit-msg", formatDbError(err), true);
    showToast(formatDbError(err), true);
  } finally {
    summarySaving = false;
  }
}

async function removeSummary(id) {
  if (summarySaving) return;
  if (!confirm("이 개편 요약을 삭제할까요?")) return;
  summarySaving = true;
  try {
    await deleteCurriculumSummary(id);
    if (summaryEditId === id) summaryEditId = null;
    await reloadCurriculumSummaries();
    showToast("요약을 삭제했습니다");
  } catch (err) {
    showToast(formatDbError(err), true);
  } finally {
    summarySaving = false;
  }
}

function bindSummaryEditor() {
  var cluster = $("summary-cluster");
  if (cluster) {
    cluster.addEventListener("change", function () {
      if (!cluster.value) {
        resetSummaryPickDemand();
        return;
      }
      fillSummaryDemandOptions(cluster.value);
    });
  }
  var demand = $("summary-demand");
  if (demand) demand.addEventListener("change", applySummaryDemandSelection);
  var pickForm = $("summary-pick-form");
  if (pickForm) pickForm.addEventListener("submit", onSavePickedSummary);
  var createButton = $("btn-summary-create");
  if (createButton) {
    createButton.addEventListener("click", function () {
      var form = $("summary-create-form");
      if (!form) return;
      form.hidden = false;
      $("summary-create-status").value = DECISION_STATUS.OPEN;
      setSummaryFormMessage("summary-create-msg", "");
      var subject = $("summary-create-subject");
      if (subject) subject.focus();
    });
  }
  var cancelCreate = $("btn-summary-create-cancel");
  if (cancelCreate) {
    cancelCreate.addEventListener("click", function () {
      $("summary-create-form").hidden = true;
      setSummaryFormMessage("summary-create-msg", "");
    });
  }
  var createForm = $("summary-create-form");
  if (createForm) createForm.addEventListener("submit", onSaveCreatedSummary);
  var cards = $("summary-cards");
  if (cards) {
    cards.addEventListener("click", function (event) {
      var editBtn = event.target.closest("[data-summary-edit]");
      if (editBtn) {
        openSummaryEditor(editBtn.getAttribute("data-summary-edit"));
        return;
      }
      var deleteBtn = event.target.closest("[data-summary-delete]");
      if (deleteBtn) {
        removeSummary(deleteBtn.getAttribute("data-summary-delete"));
        return;
      }
      var cancelBtn = event.target.closest("[data-summary-cancel]");
      if (cancelBtn) {
        summaryEditId = null;
        paintProfessorSummaryCards();
        return;
      }
      var saveBtn = event.target.closest("[data-summary-save]");
      if (saveBtn) saveSummaryEditor(saveBtn.getAttribute("data-summary-save"));
    });
  }
}

async function onSaveDecision(e) {
  e.preventDefault();
  var result = await saveProfessorDecision(state, {
    clusterId: $("dec-cluster").value,
    demandIds: getSelectedDecisionDemandIds(),
    status: $("dec-status").value,
    reasonCode: $("dec-reason-code").value,
    reasonText: $("dec-reason-text").value,
    substituteCourseId: $("dec-substitute").value || null,
  });
  state = loadState();
  if (!result.ok) {
    showToast(result.message, true);
    $("dec-save-msg").textContent = result.message;
    $("dec-save-msg").className = "form-msg error";
    return;
  }
  $("dec-save-msg").textContent = result.message;
  $("dec-save-msg").className = "form-msg ok";
  updateChrome();
  showToast(result.message);
  renderProfessorDashboard();
  if ($("panel-decisions").classList.contains("active")) renderDecisionsHistory();
  if ($("panel-metrics").classList.contains("active")) renderMetricsBoard();
  if ($("panel-summary").classList.contains("active")) renderSummary();
}

function fillReasonCodes() {
  $("dec-reason-code").innerHTML =
    '<option value="">사유 코드 선택</option>' +
    REASON_CODES.map(function (r) {
      return '<option value="' + r.code + '">' + r.label + "</option>";
    }).join("");
}

function fillStatusOptions() {
  var statuses = [
    DECISION_STATUS.OPEN,
    DECISION_STATUS.REVISE,
    DECISION_STATUS.REJECT,
  ];
  $("dec-status").innerHTML =
    '<option value="">상태 선택</option>' +
    statuses
      .map(function (s) {
        return '<option value="' + s + '">' + s + "</option>";
      })
      .join("");
}

var referenceCoursesCache = null;
var referenceCoursesRequest = null;
var REF_COURSES_CACHE_KEY = "pa-ref-courses-v1";
var refCourseFiltered = [];
var refCourseVisible = 0;
var refCourseSearchSerial = 0;
var REF_COURSE_PAGE = 20;

function isSpecialReferenceDepartment(department) {
  var text = String(department || "");
  return (
    text.indexOf("경찰") !== -1 ||
    text.indexOf("보건") !== -1 ||
    text.indexOf("소방") !== -1
  );
}

function mapReferenceRowToCourse(row) {
  return {
    id: "REF-" + row.id,
    name: row.course_name || "",
    type: "참고(타대학)",
    term: row.year != null && row.year !== "" ? String(row.year) : "-",
    keywords: [],
    source: "타대학",
    university: row.university || "",
    department: row.department || "",
    description: row.description || "",
    year: row.year,
    semester: row.semester,
    courseStatus: row.course_status || "",
  };
}

function mapReferenceCoursesForPeers(rows) {
  return (rows || [])
    .map(mapReferenceRowToCourse)
    .filter(function (course) {
      if (!String(course.name || "").trim()) return false;
      if (String(course.university || "").trim() === "가천대학교") return false;
      if (isSpecialReferenceDepartment(course.department)) return false;
      return true;
    });
}

async function fetchAllReferenceCourses() {
  var client = getSupabase();
  var all = [];
  var offset = 0;
  var pageSize = 1000;
  while (offset < 20000) {
    var res = await client
      .from("reference_courses")
      .select(
        "id, year, semester, university, department, course_status, course_name, description"
      )
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (res.error) throw res.error;
    var rows = res.data || [];
    all = all.concat(rows);
    if (rows.length < pageSize) break;
    offset += pageSize;
  }
  return all;
}

function readReferenceCoursesSession() {
  try {
    var raw = sessionStorage.getItem(REF_COURSES_CACHE_KEY);
    if (!raw) return null;
    var parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed;
  } catch (e) {
    return null;
  }
}

function writeReferenceCoursesSession(rows) {
  try {
    sessionStorage.setItem(REF_COURSES_CACHE_KEY, JSON.stringify(rows));
  } catch (e) {
    /* 용량을 넘기면 메모리 캐시만 사용합니다. */
  }
}

function applyReferenceCourseRows(rows) {
  referenceCoursesCache = rows;
  if (typeof setDynamicPeerCourses === "function") {
    setDynamicPeerCourses(mapReferenceCoursesForPeers(rows));
  }
  return rows;
}

function loadReferenceCourses() {
  if (referenceCoursesCache) return Promise.resolve(referenceCoursesCache);
  if (referenceCoursesRequest) return referenceCoursesRequest;
  var cached = readReferenceCoursesSession();
  if (cached) return Promise.resolve(applyReferenceCourseRows(cached));
  referenceCoursesRequest = fetchAllReferenceCourses()
    .then(function (rows) {
      writeReferenceCoursesSession(rows);
      return applyReferenceCourseRows(rows);
    })
    .catch(function (err) {
      referenceCoursesRequest = null;
      throw err;
    });
  return referenceCoursesRequest;
}

function formatRefCourseTerm(row) {
  var parts = [];
  if (row.year != null && String(row.year).trim() !== "") {
    parts.push(String(row.year) + "년");
  }
  if (row.semester != null && String(row.semester).trim() !== "") {
    var semester = String(row.semester).trim();
    parts.push(/차$|학기$/.test(semester) ? semester : semester + "차");
  }
  return parts.join(" · ") || "-";
}

function renderReferenceCourseCard(row) {
  var gachon = String(row.university || "").trim() === "가천대학교";
  var badge = gachon
    ? '<span class="badge ok">가천대 현행</span>'
    : '<span class="badge sub">타대학 참고</span>';
  var description = String(row.description || "").trim();
  return (
    '<article class="result-card">' +
    "<header><div><h3>" +
    escapeHtml(row.course_name || "-") +
    "</h3><p class=\"muted\">" +
    escapeHtml(row.university || "-") +
    " · " +
    escapeHtml(row.department || "-") +
    " · " +
    escapeHtml(formatRefCourseTerm(row)) +
    " · 구분 " +
    escapeHtml(row.course_status || "-") +
    "</p></div>" +
    badge +
    "</header><p>" +
    escapeHtml(description || "등록된 과목 설명 없음") +
    "</p></article>"
  );
}

function renderReferenceCourseResults() {
  var list = $("ref-course-list");
  var more = $("btn-ref-course-more");
  var status = $("ref-course-status");
  if (!list || !status) return;
  var shown = refCourseFiltered.slice(0, refCourseVisible);
  if (!refCourseFiltered.length) {
    list.innerHTML = "";
    if (more) more.hidden = true;
    status.textContent = "조건에 맞는 참고 과목이 없습니다.";
    return;
  }
  list.innerHTML = shown.map(renderReferenceCourseCard).join("");
  if (more) more.hidden = refCourseVisible >= refCourseFiltered.length;
  status.textContent =
    "검색 결과 " +
    refCourseFiltered.length +
    "건 중 " +
    shown.length +
    "건을 표시합니다.";
}

function showMoreReferenceCourses() {
  refCourseVisible = Math.min(
    refCourseVisible + REF_COURSE_PAGE,
    refCourseFiltered.length
  );
  renderReferenceCourseResults();
}

function runReferenceCourseSearch() {
  var input = $("ref-course-search");
  var status = $("ref-course-status");
  var query = input ? String(input.value || "").trim() : "";
  var serial = ++refCourseSearchSerial;
  if (query.length < 2) {
    refCourseFiltered = [];
    refCourseVisible = 0;
    if ($("ref-course-list")) $("ref-course-list").innerHTML = "";
    if ($("btn-ref-course-more")) $("btn-ref-course-more").hidden = true;
    if (status) status.textContent = "검색어는 2자 이상 입력해 주세요.";
    return;
  }
  if (status) status.textContent = "참고 과목을 불러오는 중입니다.";
  loadReferenceCourses()
    .then(function (rows) {
      if (serial !== refCourseSearchSerial) return;
      var exclude = $("ref-exclude-special");
      var excludeSpecial = !exclude || exclude.checked;
      var keyword = query.toLowerCase();
      refCourseFiltered = (rows || []).filter(function (row) {
        if (excludeSpecial && isSpecialReferenceDepartment(row.department)) {
          return false;
        }
        var fields = [
          row.course_name,
          row.university,
          row.department,
          row.description,
        ];
        for (var i = 0; i < fields.length; i++) {
          if (String(fields[i] || "").toLowerCase().indexOf(keyword) !== -1) {
            return true;
          }
        }
        return false;
      });
      refCourseVisible = Math.min(REF_COURSE_PAGE, refCourseFiltered.length);
      renderReferenceCourseResults();
    })
    .catch(function (err) {
      if (serial !== refCourseSearchSerial) return;
      if (status) status.textContent = formatDbError(err);
      showToast(formatDbError(err), true);
    });
}

function resetReferenceCourseSearch() {
  refCourseSearchSerial += 1;
  refCourseFiltered = [];
  refCourseVisible = 0;
  var input = $("ref-course-search");
  var exclude = $("ref-exclude-special");
  var list = $("ref-course-list");
  var more = $("btn-ref-course-more");
  var status = $("ref-course-status");
  if (input) input.value = "";
  if (exclude) exclude.checked = true;
  if (list) list.innerHTML = "";
  if (more) more.hidden = true;
  if (status) {
    status.textContent = "과목명, 전공 주제 또는 대학명을 입력해 검색하세요.";
  }
}

function bindReferenceCourseSearch() {
  var input = $("ref-course-search");
  var button = $("btn-ref-course-search");
  var reset = $("btn-ref-course-reset");
  var exclude = $("ref-exclude-special");
  var more = $("btn-ref-course-more");
  if (button) button.addEventListener("click", runReferenceCourseSearch);
  if (reset) reset.addEventListener("click", resetReferenceCourseSearch);
  if (input) {
    input.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        runReferenceCourseSearch();
      }
    });
  }
  if (exclude) exclude.addEventListener("change", runReferenceCourseSearch);
  if (more) more.addEventListener("click", showMoreReferenceCourses);
}

function fillProfessorSemesterOptions() {
  [
    "analysis-semester",
    "decisions-semester",
    "metrics-semester",
    "summary-semester",
    "extra-semester",
  ].forEach(function (id) {
    var el = $(id);
    if (el && typeof buildSemesterOptionsHtml === "function") {
      el.innerHTML = buildSemesterOptionsHtml(el.value || "ALL");
    }
  });
}

document.addEventListener("DOMContentLoaded", function () {
  requireAuth("B")
    .then(function (authSession) {
      if (!authSession) return null;
      session = authSession;
      return refreshSharedState();
    })
    .then(function (loaded) {
      if (!loaded) return;
      state = loaded;
      fillReasonCodes();
      fillStatusOptions();
      fillProfessorSemesterOptions();
      updateChrome();
      renderProfessorDashboard();
      bindProfessorPage();
      reloadCurriculumSummaries();
      loadReferenceCourses()
        .then(function () {
          renderProfessorDashboard();
        })
        .catch(function (err) {
          showToast(formatDbError(err), true);
        });
    })
    .catch(function (err) {
      showToast(formatDbError(err), true);
    });
});

function bindProfessorPage() {
  bindReferenceCourseSearch();

  document.querySelectorAll(".tab-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      switchTab(btn.dataset.tab);
    });
  });

  $("decision-form").addEventListener("submit", onSaveDecision);
  $("btn-close-detail").addEventListener("click", function () {
    openClusterDetail._activeId = null;
    $("cluster-detail").hidden = true;
    syncActiveClusterHighlight(null);
  });
  var toggleAllDemands = $("btn-toggle-all-demands");
  if (toggleAllDemands) {
    toggleAllDemands.addEventListener("click", function () {
      var list = $("all-demands-list");
      if (!list) return;
      var open = list.hidden;
      list.hidden = !open;
      if (open) renderAllDemandsList();
      toggleAllDemands.setAttribute("aria-expanded", open ? "true" : "false");
      toggleAllDemands.textContent = open ? "모든 항목 접기" : "모든 항목 보기";
    });
  }
  document.addEventListener("click", function (e) {
    var detailToggle = e.target.closest("[data-toggle-recommend-detail]");
    if (detailToggle) {
      var detailCard = detailToggle.closest(".recommend-card");
      var detailList = detailCard && detailCard.querySelector(".recommend-detail-list");
      if (!detailList) return;
      var willOpen = detailList.hidden;
      detailList.hidden = !willOpen;
      detailToggle.setAttribute("aria-expanded", willOpen ? "true" : "false");
      detailToggle.textContent = willOpen ? "추천 과목 접기" : "추천 과목 자세히 보기";
      if (!renderProfessorDashboard._openRecommendDetails) {
        renderProfessorDashboard._openRecommendDetails = {};
      }
      var detailId = detailToggle.getAttribute("data-toggle-recommend-detail");
      if (willOpen) renderProfessorDashboard._openRecommendDetails[detailId] = true;
      else delete renderProfessorDashboard._openRecommendDetails[detailId];
      return;
    }
    var decideBtn = e.target.closest("[data-go-decide-cluster]");
    if (decideBtn) {
      var decideId = decideBtn.getAttribute("data-go-decide-cluster");
      if (!decideId) return;
      switchTab("decide");
      var select = $("dec-cluster");
      if (select) {
        select.value = decideId;
        renderDecisionDemandList(decideId);
      }
      if ($("dec-status")) $("dec-status").value = "";
      if ($("dec-reason-code")) $("dec-reason-code").value = "";
      syncReasonGuide("");
      if ($("dec-reason-text")) $("dec-reason-text").value = "";
      if ($("dec-substitute")) $("dec-substitute").value = "";
      if ($("dec-save-msg")) $("dec-save-msg").textContent = "";
      var form = $("decision-form");
      if (form) form.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    var recommendJump = e.target.closest("[data-go-recommend-cluster]");
    if (!recommendJump) return;
    var recommendId = recommendJump.getAttribute("data-go-recommend-cluster");
    if (!recommendId) return;
    if ((renderProfessorDashboard._matchFilter || "ALL") !== "ALL") {
      renderProfessorDashboard._matchFilter = "ALL";
      syncRecommendFilterButtons();
      applyRecommendFilter("ALL");
    }
    switchTab("recommend");
    focusRecommendCluster(recommendId);
  });
  var recommendFilterBar = $("recommend-filter-bar");
  if (recommendFilterBar) {
    recommendFilterBar.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-match-filter]");
      if (!btn || !recommendFilterBar.contains(btn)) return;
      renderProfessorDashboard._matchFilter = btn.getAttribute("data-match-filter") || "ALL";
      syncRecommendFilterButtons();
      applyRecommendFilter(renderProfessorDashboard._matchFilter);
    });
  }
  $("btn-refresh").addEventListener("click", function () {
    refreshSharedState()
      .then(function (next) {
        state = next;
        updateChrome();
        renderProfessorDashboard();
        renderDecisionsHistory();
        renderMetricsBoard();
        renderSummary();
        renderExtraBoard();
        reloadCurriculumSummaries();
        showToast("최신 공유 데이터를 불러왔습니다");
      })
      .catch(function (err) {
        showToast(formatDbError(err), true);
      });
  });
  $("btn-logout").addEventListener("click", function () {
    logoutAndRedirect();
  });

  $("dec-cluster").addEventListener("change", function () {
    var cid = $("dec-cluster").value;
    renderDecisionDemandList(cid);
    $("dec-status").value = "";
    $("dec-reason-code").value = "";
    syncReasonGuide("");
    $("dec-reason-text").value = "";
    $("dec-substitute").value = "";
    $("dec-save-msg").textContent = "";
  });

  $("dec-reason-code").addEventListener("change", function () {
    $("dec-reason-text").value = getReasonDefaultText($("dec-reason-code").value);
    syncReasonGuide($("dec-reason-code").value);
  });

  var historyRoot = $("decisions-history-list");
  if (historyRoot) {
    historyRoot.addEventListener("click", function (e) {
      var toggleHeader = e.target.closest(".btn-toggle-dec-cluster");
      if (toggleHeader) {
        var cid = toggleHeader.getAttribute("data-toggle-cluster-id");
        var nextCid =
          renderDecisionsHistory._openClusterId === cid ? null : cid;
        renderDecisionsHistory(null, nextCid);
        return;
      }
      var editBtn = e.target.closest(".btn-edit-decision");
      if (editBtn) {
        var demandId = editBtn.getAttribute("data-edit-demand-id");
        var nextId =
          renderDecisionsHistory._editingDemandId === demandId
            ? null
            : demandId;
        renderDecisionsHistory(nextId);
        return;
      }
      var cancelBtn = e.target.closest(".btn-cancel-edit");
      if (cancelBtn) {
        renderDecisionsHistory(null);
      }
    });

    historyRoot.addEventListener("change", function (e) {
      var reasonSelect = e.target.closest(".edit-reason-code");
      if (!reasonSelect) return;
      var form = reasonSelect.closest(".decision-edit-form");
      if (!form) return;
      var textarea = form.querySelector(".edit-reason-text");
      if (textarea) {
        textarea.value = getReasonDefaultText(reasonSelect.value);
      }
    });

    historyRoot.addEventListener("submit", async function (e) {
      var form = e.target.closest(".decision-edit-form");
      if (!form) return;
      e.preventDefault();
      var demandId = form.getAttribute("data-edit-demand-id");
      var clusterId = form.getAttribute("data-edit-cluster-id");
      var result = await updateDemandDecision(state, demandId, clusterId, {
        status: form.querySelector(".edit-status").value,
        reasonCode: form.querySelector(".edit-reason-code").value,
        substituteCourseId: form.querySelector(".edit-substitute").value || null,
        reasonText: form.querySelector(".edit-reason-text").value,
      });
      state = loadState();
      var msg = form.querySelector(".edit-msg");
      if (!result.ok) {
        if (msg) {
          msg.textContent = result.message;
          msg.className = "form-msg error";
        }
        showToast(result.message, true);
        return;
      }
      updateChrome();
      renderDecisionsHistory(null);
      renderProfessorDashboard();
      if ($("panel-metrics").classList.contains("active")) renderMetricsBoard();
      if ($("panel-summary").classList.contains("active")) renderSummary();
      showToast(result.message);
    });
  }

  var decListEl = $("dec-demands-list");
  if (decListEl) {
    decListEl.addEventListener("change", function () {
      var total = decListEl.querySelectorAll(
        'input[type="checkbox"][data-dec-demand-id]'
      ).length;
      updateDecisionSelectionSummary(total);
    });
  }

  var btnSelectAll = $("btn-dec-select-all");
  if (btnSelectAll) {
    btnSelectAll.addEventListener("click", function () {
      var boxes = $("dec-demands-list").querySelectorAll(
        'input[type="checkbox"][data-dec-demand-id]'
      );
      boxes.forEach(function (cb) {
        cb.checked = true;
      });
      updateDecisionSelectionSummary(boxes.length);
    });
  }

  var btnClearAll = $("btn-dec-clear-all");
  if (btnClearAll) {
    btnClearAll.addEventListener("click", function () {
      var boxes = $("dec-demands-list").querySelectorAll(
        'input[type="checkbox"][data-dec-demand-id]'
      );
      boxes.forEach(function (cb) {
        cb.checked = false;
      });
      updateDecisionSelectionSummary(boxes.length);
    });
  }

  $("detail-reasons").addEventListener("click", async function (e) {
    var btn = e.target.closest(".btn-move-cluster");
    if (!btn) return;
    var demandId = btn.getAttribute("data-move-demand-id");
    var row = btn.closest(".move-cluster-row");
    var select = row ? row.querySelector("select.move-cluster-select") : null;
    if (!select) return;
    var result = await moveDemandCluster(
      state,
      demandId,
      select.value,
      "B-professor-move"
    );
    state = loadState();
    if (result.ok) {
      updateChrome();
      renderProfessorDashboard();
      if ($("panel-decisions").classList.contains("active")) renderDecisionsHistory();
      if ($("panel-metrics").classList.contains("active")) renderMetricsBoard();
      if ($("panel-summary").classList.contains("active")) renderSummary();
      showClusterMoveNotice();
    } else {
      showToast(result.message, true);
    }
  });

  var analysisSemester = $("analysis-semester");
  if (analysisSemester) {
    analysisSemester.addEventListener("change", function () {
      openClusterDetail._activeId = null;
      $("cluster-detail").hidden = true;
      renderProfessorDashboard();
    });
  }
  var allDemandsSearch = $("all-demands-search");
  if (allDemandsSearch) {
    allDemandsSearch.addEventListener("input", function () {
      clearTimeout(renderAllDemandsList._searchTimer);
      renderAllDemandsList._searchTimer = setTimeout(function () {
        var list = $("all-demands-list");
        var toggle = $("btn-toggle-all-demands");
        if (allDemandsSearch.value.trim() && list && list.hidden) {
          list.hidden = false;
          if (toggle) {
            toggle.textContent = "모든 항목 접기";
            toggle.setAttribute("aria-expanded", "true");
          }
        }
        renderAllDemandsList();
      }, 150);
    });
  }
  var decisionsSemester = $("decisions-semester");
  if (decisionsSemester) {
    decisionsSemester.addEventListener("change", function () {
      renderDecisionsHistory(null, null);
    });
  }
  var decisionsSearch = $("decisions-search");
  if (decisionsSearch) {
    decisionsSearch.addEventListener("input", function () {
      renderDecisionsHistory(null, null);
    });
  }
  var metricsSemester = $("metrics-semester");
  if (metricsSemester) {
    metricsSemester.addEventListener("change", function () {
      renderMetricsResults._openClusterId = null;
      renderMetricsBoard();
    });
  }
  var metricsFilter = $("metrics-result-filter");
  if (metricsFilter) {
    metricsFilter.addEventListener("change", function () {
      renderMetricsResults(null);
    });
  }
  var metricsSearch = $("metrics-result-search");
  if (metricsSearch) {
    metricsSearch.addEventListener("input", function () {
      renderMetricsResults(null);
    });
  }
  var summarySemester = $("summary-semester");
  if (summarySemester) {
    summarySemester.addEventListener("change", function () {
      summaryEditId = null;
      reloadCurriculumSummaries();
    });
  }
  bindSummaryEditor();
  try {
    getSupabase()
      .channel("curriculum-summaries-" + Math.random().toString(36).slice(2))
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "curriculum_summaries" },
        function () {
          reloadCurriculumSummaries();
        }
      )
      .subscribe();
  } catch (e) {
    /* 실시간 구독이 없어도 저장 후 다시 조회합니다. */
  }
  var extraSemester = $("extra-semester");
  if (extraSemester) {
    extraSemester.addEventListener("change", function () {
      renderExtraBoard();
    });
  }
  var extraOnlyUnconfirmed = $("extra-only-unconfirmed");
  if (extraOnlyUnconfirmed) {
    extraOnlyUnconfirmed.addEventListener("change", function () {
      renderExtraBoard();
    });
  }
  var metricsCards = $("metrics-result-cards");
  if (metricsCards) {
    metricsCards.addEventListener("click", function (e) {
      var header = e.target.closest(".btn-toggle-metrics-cluster");
      if (!header) return;
      var cid = header.getAttribute("data-toggle-metrics-cluster");
      var nextCid = renderMetricsResults._openClusterId === cid ? null : cid;
      renderMetricsResults(nextCid);
    });
  }

  subscribeSharedState(function (next, source, err) {
    if (err) {
      showToast(formatDbError(err), true);
      return;
    }
    if (!state || next.updatedAt === state.updatedAt) return;
    state = next;
    updateChrome();
    if (
      $("panel-analysis").classList.contains("active") ||
      ($("panel-recommend") && $("panel-recommend").classList.contains("active")) ||
      ($("panel-decide") && $("panel-decide").classList.contains("active"))
    ) {
      renderProfessorDashboard();
    }
    if ($("panel-decisions").classList.contains("active")) renderDecisionsHistory();
    if ($("panel-metrics").classList.contains("active")) renderMetricsBoard();
    if ($("panel-summary").classList.contains("active")) renderSummary();
    if ($("panel-extra").classList.contains("active")) renderExtraBoard();
    showToast("공유 데이터가 갱신되었습니다");
  });
}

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
  var resetBtn = $("btn-reset");
  if (resetBtn) resetBtn.hidden = session.role !== ROLES.ADMIN;

  var unconfirmed = countUnconfirmedExtraOpinions(state);
  var badge = $("extra-badge");
  if (unconfirmed > 0) {
    badge.hidden = false;
    badge.textContent = String(unconfirmed);
  } else {
    badge.hidden = true;
  }
}

function switchTab(tabId) {
  document.querySelectorAll(".tab-btn").forEach(function (btn) {
    btn.classList.toggle("active", btn.dataset.tab === tabId);
  });
  document.querySelectorAll(".panel").forEach(function (panel) {
    panel.classList.toggle("active", panel.id === "panel-" + tabId);
  });
  if (tabId === "metrics") renderMetricsBoard();
  if (tabId === "analysis") renderProfessorDashboard();
  if (tabId === "decisions") renderDecisionsHistory();
  if (tabId === "summary") renderSummary();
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
  var all = getExtraOpinionsForDisplay(state);
  var list = all.filter(function (o) {
    return matchesSemester(o, semester);
  });
  var root = $("extra-board");
  if (!list.length) {
    root.innerHTML =
      semester !== "ALL"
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

      return (
        '<article class="result-card" data-extra-id="' +
        escapeHtml(o.id) +
        '">' +
        "<header><div><h3>" +
        escapeHtml(o.clusterName) +
        '</h3><p class="muted">' +
        escapeHtml(o.authorLabel || formatAuthorLabel(o)) +
        " · 학생표시 " +
        escapeHtml(o.publicLabel) +
        " · " +
        escapeHtml(o.createdAt) +
        "</p></div>" +
        confirmBadge +
        "</header>" +
        "<p>" +
        escapeHtml(o.content) +
        "</p>" +
        replyBlock +
        '<div class="field" style="margin-top:0.6rem">' +
        "<label>피드백 작성 (선택)</label>" +
        '<textarea class="extra-reply" placeholder="필요 시에만 작성"></textarea>' +
        "</div>" +
        '<div class="actions">' +
        '<button type="button" class="btn btn-primary btn-confirm-extra">확인</button>' +
        '<button type="button" class="btn btn-ghost btn-reply-extra">피드백 저장(+확인)</button>' +
        "</div>" +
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
    {
      title: "개선 조치율",
      rate: m.improveRate,
      detail: m.improved + "/" + m.total + "건",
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
      var summaryStatus =
        uniqueStatuses.length === 1 ? uniqueStatuses[0] : "혼합";
      var summaryBadgeClass =
        summaryStatus === "혼합" ? "badge sub" : metricsStatusClass(summaryStatus);

      var detailsHtml = "";
      if (isOpen) {
        detailsHtml =
          '<div style="margin-top:0.85rem;display:grid;gap:0.65rem">' +
          group.items
            .map(function (it, idx) {
              var d = it.demand;
              var statusBody =
                it.status === "검토 중"
                  ? "<p style=\"margin:0.25rem 0 0\"><strong>검토 상태:</strong> 미검토 — 「분석·결정」 탭에서 개설·개편·미반영 결정을 작성해 주세요.</p>"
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
        escapeHtml(sampleSubjects.join(", ") || "-") +
        " · " +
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
  1: "#0b5f6b",
  2: "#2a9d8f",
  3: "#c45c26",
  4: "#e9c46a",
};

function getAnalysisDemands() {
  var semesterEl = $("analysis-semester");
  var semester = semesterEl ? semesterEl.value : "ALL";
  return getActiveDemands(state.demands).filter(function (d) {
    return matchesSemester(d, semester);
  });
}

function renderClusterCharts(summaries, scopedDemands) {
  var searchEl = $("cluster-chart-search");
  var keyword = searchEl ? searchEl.value.trim().toLowerCase() : "";
  var activeDemands = scopedDemands || getAnalysisDemands();

  var filteredSummaries = keyword
    ? summaries.filter(function (c) {
        var clusterDemands = getClusterDemands(activeDemands, c.id);
        var parts = [c.name].concat(c.sampleSubjects || []);
        clusterDemands.forEach(function (d) {
          parts.push(d.subject || "", d.reason || "");
        });
        return parts.join(" ").toLowerCase().indexOf(keyword) !== -1;
      })
    : summaries;

  var top5 = filteredSummaries.slice(0, 5);
  var rest = filteredSummaries.slice(5);
  var maxCount = top5.length ? top5[0].count : 1;

  $("cluster-bars").innerHTML = top5
    .map(function (c, idx) {
      var pct = Math.max(8, Math.round((c.count / maxCount) * 100));
      return (
        '<button type="button" class="bar-row" data-cluster="' +
        escapeHtml(c.id) +
        '" role="listitem">' +
        '<span class="bar-label"><strong>TOP ' +
        (idx + 1) +
        "</strong> " +
        escapeHtml(c.name) +
        "</span>" +
        '<span class="bar-track"><span class="bar-fill" style="width:' +
        pct +
        '%"></span></span>' +
        '<span class="bar-count">' +
        c.count +
        "건</span>" +
        "</button>"
      );
    })
    .join("") ||
    (keyword
      ? '<p class="muted">검색 조건에 맞는 수요 군집이 없습니다.</p>'
      : '<p class="muted">수요 데이터가 없습니다.</p>');

  if (!rest.length) {
    $("cluster-rest").innerHTML =
      '<li class="muted">' +
      (keyword ? "검색 결과의 6위 이하 항목이 없습니다." : "6위 이하 항목이 없습니다.") +
      "</li>";
  } else {
    $("cluster-rest").innerHTML = rest
      .map(function (c, idx) {
        var subjects = (c.sampleSubjects || []).join(", ") || c.name;
        return (
          '<li>' +
          '<button type="button" class="rest-item" data-cluster="' +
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

function openClusterDetail(clusterId) {
  var demands = getClusterDemands(getAnalysisDemands(), clusterId);
  if (!demands.length) {
    openClusterDetail._activeId = null;
    $("cluster-detail").hidden = true;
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
        '"><title>' +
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
      '<circle cx="90" cy="90" r="78" fill="#d9e4ea"></circle>') +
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

  $("cluster-detail").hidden = false;
  $("cluster-detail").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function renderProfessorDashboard() {
  var activeDemands = getAnalysisDemands();
  var summaries = buildClusterSummaries(activeDemands);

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

  $("match-tbody").innerHTML = summaries
    .map(function (c) {
      var match = matchCoursesForCluster(c);
      return (
        "<tr>" +
        "<td>" +
        escapeHtml(c.name) +
        " <span class='muted'>(" +
        c.count +
        ")</span></td>" +
        "<td>" +
        escapeHtml(match.matchType) +
        "</td>" +
        "<td>" +
        escapeHtml(
          match.matchedCourse ? courseDisplayName(match.matchedCourse) : "-"
        ) +
        "</td>" +
        "<td>" +
        (match.recommendCourses && match.recommendCourses.length
          ? match.recommendCourses
              .map(function (course) {
                return escapeHtml(courseDisplayName(course));
              })
              .join("<br />")
          : "-") +
        "</td>" +
        "</tr>"
      );
    })
    .join("");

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
        statusBadge +
        "</header>" +
        detailsHtml +
        "</article>"
      );
    })
    .join("");
}

function renderSummary() {
  var root = $("summary-cards");
  if (!root) return;
  var semesterEl = $("summary-semester");
  var semester = semesterEl ? semesterEl.value : "ALL";

  var activeDemands = getActiveDemands(state.demands).filter(function (d) {
    return matchesSemester(d, semester);
  });
  var summaries = buildClusterSummaries(activeDemands);
  var entries = [];

  summaries.forEach(function (cluster) {
    var demands = getClusterDemands(activeDemands, cluster.id);
    var groups = {};
    var order = [];

    demands.forEach(function (d) {
      var dec = findDecisionForDemand(state.decisions || [], d);
      if (!dec) return;
      var st = normalizeStatus(dec.status);
      if (st !== DECISION_STATUS.OPEN && st !== DECISION_STATUS.REVISE) return;
      var key = [
        st,
        dec.reasonCode || "",
        dec.reasonText || "",
        dec.substituteCourseId || "",
      ].join("|");
      if (!groups[key]) {
        var sub = getCourseById(dec.substituteCourseId);
        groups[key] = {
          clusterName: cluster.name,
          status: st,
          subjects: [],
          reasonLabel: reasonLabel(dec.reasonCode),
          reasonText: dec.reasonText || "",
          substituteName: sub ? courseDisplayName(sub) : "",
        };
        order.push(key);
      }
      if (d.subject && groups[key].subjects.indexOf(d.subject) === -1) {
        groups[key].subjects.push(d.subject);
      }
    });

    order.forEach(function (k) {
      entries.push(groups[k]);
    });
  });

  if (!entries.length) {
    root.innerHTML =
      '<p class="empty-block">아직 다음 학기 개설 또는 개편으로 확정된 교과목이 없습니다.</p>';
    return;
  }

  root.innerHTML = entries
    .map(function (entry) {
      var summaryLine =
        entry.status === DECISION_STATUS.OPEN
          ? "「" +
            entry.clusterName +
            "」 수요가 다음 학기 신규 교과목 개설로 확정되었습니다."
          : "「" +
            entry.clusterName +
            "」 수요가 다음 학기 기존 교과목 개편으로 반영될 예정입니다.";
      var subHtml = entry.substituteName
        ? '<p class="muted" style="margin:0.35rem 0 0"><strong>대체·연계 수강 안내:</strong> ' +
          escapeHtml(entry.substituteName) +
          "</p>"
        : "";
      return (
        '<article class="result-card">' +
        "<header><div><h3>" +
        escapeHtml(entry.clusterName) +
        '</h3><p class="muted">대상 과목명: ' +
        escapeHtml(entry.subjects.join(", ") || "-") +
        "</p></div>" +
        '<span class="badge ok">' +
        escapeHtml(entry.status) +
        "</span></header>" +
        '<p style="margin:0 0 0.45rem;font-weight:600">' +
        escapeHtml(summaryLine) +
        "</p>" +
        '<p style="margin:0"><strong>교수 공식 사유:</strong> ' +
        escapeHtml(entry.reasonLabel) +
        " — " +
        escapeHtml(entry.reasonText) +
        "</p>" +
        subHtml +
        "</article>"
      );
    })
    .join("");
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

function bindReferenceCourseSearch() {
  var input = $("ref-course-search");
  var button = $("btn-ref-course-search");
  var exclude = $("ref-exclude-special");
  var more = $("btn-ref-course-more");
  if (button) button.addEventListener("click", runReferenceCourseSearch);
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
    $("cluster-detail").hidden = true;
  });
  $("btn-reset").addEventListener("click", function () {
    if (!session || session.role !== ROLES.ADMIN) {
      showToast("데이터 초기화는 관리자만 실행할 수 있습니다.", true);
      return;
    }
    if (!confirm("공유 가상 데이터를 초기화할까요?")) return;
    resetState("B-reset")
      .then(function (next) {
        state = next;
        updateChrome();
        renderProfessorDashboard();
        renderDecisionsHistory(null);
        renderMetricsBoard();
        renderSummary();
        renderExtraBoard();
        showToast("공유 데이터가 초기화되었습니다.");
      })
      .catch(function (err) {
        state = loadState();
        updateChrome();
        showToast(formatDbError(err), true);
      });
  });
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
    $("dec-reason-text").value = "";
    $("dec-substitute").value = "";
    $("dec-save-msg").textContent = "";
  });

  $("dec-reason-code").addEventListener("change", function () {
    $("dec-reason-text").value = getReasonDefaultText($("dec-reason-code").value);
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
  var clusterChartSearch = $("cluster-chart-search");
  if (clusterChartSearch) {
    clusterChartSearch.addEventListener("input", function () {
      var activeDemands = getAnalysisDemands();
      var summaries = buildClusterSummaries(activeDemands);
      renderClusterCharts(summaries, activeDemands);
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
      renderSummary();
    });
  }
  var extraSemester = $("extra-semester");
  if (extraSemester) {
    extraSemester.addEventListener("change", function () {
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
    if ($("panel-analysis").classList.contains("active")) renderProfessorDashboard();
    if ($("panel-decisions").classList.contains("active")) renderDecisionsHistory();
    if ($("panel-metrics").classList.contains("active")) renderMetricsBoard();
    if ($("panel-summary").classList.contains("active")) renderSummary();
    if ($("panel-extra").classList.contains("active")) renderExtraBoard();
    showToast("공유 데이터가 갱신되었습니다");
  });
}

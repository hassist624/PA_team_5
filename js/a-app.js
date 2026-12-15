/**
 * 학생화면 — 수요 제출, 내 신청, 현황·이행률, 추가 의견함
 * 공통 모듈(data.js, storage.js, extra-opinion.js)의 함수를 그대로 사용합니다.
 * 이행률 계산은 js/b-app.js의 computeFulfillmentMetrics와 같은 기준입니다.
 * 학생 화면은 b-app.js를 불러오지 않으므로 같은 계산을 이 파일에 둡니다.
 */

var session = null;
var state = null;

function $(id) {
  return document.getElementById(id);
}

function setText(id, text) {
  var el = $(id);
  if (el) el.textContent = text;
}

function showToast(message, isError) {
  var el = $("toast");
  if (!el) return;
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

function myDemands() {
  var hash = session && session.accountHash;
  if (!hash) return [];
  return (state.demands || []).filter(function (d) {
    return d.accountHash === hash;
  });
}

function decisionForDemand(demand) {
  if (!demand) return null;
  return findDecisionForDemand(state.decisions || [], demand);
}

/** 본인 신청 표시 상태: 대기 · 승인 · 반려 · 취소 */
function myDemandStatus(demand) {
  if (!demand) return "대기";
  if (demand.cancelled) return "취소";
  var decision = decisionForDemand(demand);
  if (!decision) return "대기";
  var status = normalizeStatus(decision.status);
  if (status === DECISION_STATUS.OPEN || status === DECISION_STATUS.REVISE) {
    return "승인";
  }
  if (status === DECISION_STATUS.REJECT) return "반려";
  return "대기";
}

function statusClass(label) {
  if (label === "검토 중" || label === "대기") return "badge pending";
  if (label === "취소") return "badge sub";
  if (label === "미반영" || label === "반려") return "badge reject";
  return "badge ok";
}

function updateChrome() {
  var metrics = computeFulfillmentMetrics(state);
  setText("demand-count", String(getActiveDemands(state.demands).length));
  setText("completion-rate", String(metrics.reviewRate));
  setText("my-demand-count", String(myDemands().length));
  var adminLink = $("link-admin");
  if (adminLink) adminLink.hidden = !session || session.role !== ROLES.ADMIN;
}

function renderActivePanel() {
  var mine = $("panel-mine");
  var result = $("panel-result");
  var summary = $("panel-summary");
  var inbox = $("panel-inbox");
  if (mine && mine.classList.contains("active")) renderMine();
  if (result && result.classList.contains("active")) renderResults();
  if (summary && summary.classList.contains("active")) renderSummary();
  if (inbox && inbox.classList.contains("active")) renderInbox();
}

function switchTab(tabId) {
  document.querySelectorAll(".tab-btn").forEach(function (btn) {
    btn.classList.toggle("active", btn.dataset.tab === tabId);
  });
  document.querySelectorAll(".panel").forEach(function (panel) {
    panel.classList.toggle("active", panel.id === "panel-" + tabId);
  });
  if (tabId === "mine") renderMine();
  if (tabId === "result") renderResults();
  if (tabId === "summary") refreshStudentSummaries();
  if (tabId === "inbox") renderInbox();
}

function clearFieldErrors() {
  ["grade", "career", "subject", "reason"].forEach(function (name) {
    var err = $("err-" + name);
    if (err) err.textContent = "";
    var field = document.querySelector('[name="' + name + '"]');
    if (field) field.classList.remove("invalid");
  });
}

function showFieldErrors(errors) {
  Object.keys(errors || {}).forEach(function (name) {
    var err = $("err-" + name);
    if (err) err.textContent = errors[name];
    var field = document.querySelector('[name="' + name + '"]');
    if (field) field.classList.add("invalid");
  });
}

async function onSubmitDemand(e) {
  e.preventDefault();
  clearFieldErrors();
  var result = await submitDemand(
    state,
    {
      grade: $("field-grade").value,
      career: $("field-career").value,
      subject: $("field-subject").value,
      reason: $("field-reason").value,
    },
    session
  );
  state = loadState();
  if (!result.ok) {
    showFieldErrors(result.errors);
    showToast(result.message, true);
    return;
  }
  $("demand-form").reset();
  updateChrome();
  $("submit-result").textContent =
    result.message + " · 접수번호 " + result.demand.id + " · 총 " + result.count + "건";
  showToast("수요가 교수화면에 공유되었습니다");
}

/**
 * 교수 화면 computeFulfillmentMetrics와 동일한 기준
 * - 의견검토 및 결과공개율: 결정이 있는 유효 수요 / 전체 유효 수요
 * - 개선 조치율: 개설·개편 유효 수요 / 전체 유효 수요
 * 수요가 0건이면 0% (0으로 나누지 않음)
 */
function computeFulfillmentMetrics(state) {
  var demands = getActiveDemands(state.demands);
  var archived = (state && state.archivedMetrics) || {
    total: 0,
    reviewed: 0,
    improved: 0,
  };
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

function paintKpi(name, rate, part, total) {
  setText("kpi-" + name + "-value", rate + "%");
  setText("kpi-" + name + "-meta", part + "/" + total + "건");
  var bar = $("kpi-" + name + "-bar");
  if (bar) {
    var width = Math.max(0, Math.min(100, Number(rate) || 0));
    bar.style.width = width + "%";
  }
}

function renderKpis() {
  var m = computeFulfillmentMetrics(state);
  paintKpi("review", m.reviewRate, m.reviewed, m.total);
}

function resultStatusLabel(row) {
  if (!row || row.status === "검토 중" || !row.status) return "검토 중";
  return normalizeStatus(row.status);
}

function renderResults(openClusterId) {
  renderKpis();
  var filterEl = $("result-filter");
  var searchEl = $("result-search");
  var root = $("result-cards");
  if (!root) return;
  if (openClusterId !== undefined) {
    renderResults._openClusterId = openClusterId;
  }
  var activeClusterId = renderResults._openClusterId || null;
  var filter = filterEl ? filterEl.value : "ALL";
  var keyword = searchEl ? searchEl.value.trim().toLowerCase() : "";

  var activeDemands = getActiveDemands(state.demands);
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
        summaryStatus === "혼합" ? "badge sub" : statusClass(summaryStatus);

      var detailsHtml = "";
      if (isOpen) {
        detailsHtml =
          '<div class="detail-list" style="margin-top:0.85rem">' +
          group.items
            .map(function (it, idx) {
              var d = it.demand;
              var reasonLine =
                it.status === "검토 중"
                  ? "<p><strong>공식 사유:</strong> 교수님 검토 대기 중</p>"
                  : "<p><strong>공식 사유:</strong> " +
                    escapeHtml(it.reasonLabel) +
                    " — " +
                    escapeHtml(it.reasonText) +
                    "</p>";
              var subLine = it.substituteName
                ? '<p class="muted" style="margin:0.2rem 0 0">대체안내: ' +
                  escapeHtml(it.substituteName) +
                  "</p>"
                : "";
              var rejectNote =
                it.status === "미반영"
                  ? '<p class="muted" style="margin:0.2rem 0 0">추가 의견은 「추가 의견함」에서 본인 신청만 제출할 수 있습니다.</p>'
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
                escapeHtml(d.grade) +
                "학년 · " +
                escapeHtml(d.career) +
                "</p>" +
                "</div>" +
                '<span class="' +
                statusClass(it.status) +
                '">' +
                escapeHtml(it.status) +
                "</span>" +
                "</div>" +
                '<p style="margin:0.4rem 0 0.25rem"><strong>요청 사유:</strong> ' +
                escapeHtml(d.reason) +
                "</p>" +
                reasonLine +
                subLine +
                rejectNote +
                "</div>"
              );
            })
            .join("") +
          "</div>";
      }

      return (
        '<article class="result-card" data-result-cluster="' +
        escapeHtml(group.clusterId) +
        '">' +
        '<header class="btn-toggle-result-cluster" data-toggle-result-cluster="' +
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

var studentCurriculumSummaries = [];
var studentSummariesReady = false;

function studentSummaryFromRow(row) {
  return {
    id: row.id,
    semester: row.semester || "",
    subject: row.subject || "",
    status: normalizeStatus(row.status || ""),
    reasonText: row.reason_text || "",
    substituteName: row.substitute_name || "",
    clusterName: row.cluster_name || "",
  };
}

function studentSemesterLabel(key) {
  var found = getAvailableSemesters().filter(function (opt) {
    return opt.key === key;
  })[0];
  return found ? found.label : key || "-";
}

function studentSummaryHeadline(entry) {
  var title = entry.subject || "교과목";
  if (entry.status === DECISION_STATUS.OPEN) {
    return "「" + title + "」 과목이 추후 신규 교과목 개설로 확정되었습니다.";
  }
  return "「" + title + "」 과목이 추후 기존 교과목 개편으로 반영될 예정입니다.";
}

function renderSummary() {
  var root = $("summary-cards");
  if (!root) return;
  if (!studentSummariesReady) {
    root.innerHTML = '<p class="empty-block">요약을 불러오는 중입니다.</p>';
    return;
  }
  if (!studentCurriculumSummaries.length) {
    root.innerHTML =
      '<p class="empty-block">아직 추후 개설 또는 개편으로 확정된 교과목이 없습니다.</p>';
    return;
  }
  root.innerHTML = studentCurriculumSummaries
    .map(function (entry) {
      var subHtml = entry.substituteName
        ? '<p class="muted" style="margin:0.35rem 0 0"><strong>추가 안내사항:</strong> ' +
          escapeHtml(entry.substituteName) +
          "</p>"
        : "";
      return (
        '<article class="result-card">' +
        "<header><div><h3>" +
        escapeHtml(entry.subject || "-") +
        "</h3>" +
        (entry.clusterName
          ? '<p class="muted">군집 ' + escapeHtml(entry.clusterName) + "</p>"
          : "") +
        "</div>" +
        '<span class="badge ok">' +
        escapeHtml(entry.status) +
        "</span></header>" +
        '<p style="margin:0 0 0.45rem;font-weight:600">' +
        escapeHtml(studentSummaryHeadline(entry)) +
        "</p>" +
        '<p style="margin:0"><strong>교수 공식 사유:</strong> ' +
        escapeHtml(entry.reasonText || "-") +
        "</p>" +
        subHtml +
        "</article>"
      );
    })
    .join("");
}

function refreshStudentSummaries() {
  return getSupabase()
    .from("curriculum_summaries")
    .select(
      "id, semester, subject, status, reason_text, substitute_name, cluster_name, created_at"
    )
    .order("created_at", { ascending: false })
    .then(function (res) {
      if (res.error) throw res.error;
      studentCurriculumSummaries = (res.data || []).map(studentSummaryFromRow);
      studentSummariesReady = true;
      renderSummary();
    })
    .catch(function (err) {
      var root = $("summary-cards");
      if (root) {
        root.innerHTML =
          '<p class="empty-block">' + escapeHtml(formatDbError(err)) + "</p>";
      }
      showToast(formatDbError(err), true);
    });
}

function renderMine() {
  var root = $("mine-cards");
  var filterEl = $("mine-filter");
  var semesterEl = $("mine-semester");
  if (!root) return;
  var filter = filterEl ? filterEl.value : "ALL";
  var semester = semesterEl ? semesterEl.value : "ALL";
  var all = myDemands().slice().sort(function (a, b) {
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });
  var rows = all.filter(function (d) {
    if (!matchesSemester(d, semester)) return false;
    if (filter === "ALL") return true;
    return myDemandStatus(d) === filter;
  });
  setText("mine-count", String(rows.length));

  if (!all.length) {
    root.innerHTML =
      '<p class="empty-block">아직 신청한 교과목이 없습니다. 「수요 입력」에서 제출해 주세요.</p>';
    return;
  }
  if (!rows.length) {
    root.innerHTML = '<p class="empty-block">선택한 조건에 맞는 신청이 없습니다.</p>';
    return;
  }

  root.innerHTML = rows
    .map(function (d) {
      var label = myDemandStatus(d);
      var decision = decisionForDemand(d);
      var cluster = getClusterMeta(assignClusterId(d));
      var decisionWord = decision ? normalizeStatus(decision.status) : "검토 전";
      var reason = "";
      if (label === "취소") {
        reason = "본인이 취소한 신청입니다. 내 신청 내역에는 취소로 남습니다.";
      } else if (!decision) {
        reason = "아직 학과 결정이 없습니다. 대기 중일 때만 취소할 수 있습니다.";
      } else {
        reason =
          "학과 결정: " +
          decisionWord +
          (decision.reasonText ? " — " + decision.reasonText : "");
      }
      var cancelBtn =
        label === "대기"
          ? '<div class="actions"><button type="button" class="btn btn-ghost" data-cancel-id="' +
            escapeHtml(d.id) +
            '">신청 취소</button></div>'
          : "";
      return (
        '<article class="result-card">' +
        "<header><div><h3>" +
        escapeHtml(d.subject) +
        '</h3><p class="muted">' +
        escapeHtml(d.grade) +
        "학년 · " +
        escapeHtml(d.career) +
        " · " +
        escapeHtml(cluster ? cluster.name : "-") +
        " · " +
        escapeHtml(formatSyncTime(d.createdAt)) +
        "</p></div>" +
        '<span class="' +
        statusClass(label) +
        '">' +
        escapeHtml(label) +
        "</span></header>" +
        "<p>" +
        escapeHtml(d.reason) +
        "</p>" +
        '<p class="muted">' +
        escapeHtml(reason) +
        "</p>" +
        cancelBtn +
        "</article>"
      );
    })
    .join("");
}

async function cancelMyDemand(demandId) {
  var demand = (state.demands || []).find(function (d) {
    return d.id === demandId;
  });
  if (!demand) {
    showToast("신청을 찾을 수 없습니다. 목록을 다시 불러 주세요.", true);
    renderMine();
    return;
  }
  if (!session || demand.accountHash !== session.accountHash) {
    showToast("본인 신청만 취소할 수 있습니다.", true);
    return;
  }
  if (demand.cancelled || myDemandStatus(demand) === "취소") {
    showToast("이미 취소된 신청입니다.", true);
    renderMine();
    return;
  }
  if (myDemandStatus(demand) !== "대기") {
    showToast("대기 상태인 신청만 취소할 수 있습니다.", true);
    renderMine();
    return;
  }
  demand.cancelled = true;
  demand.cancelledAt = new Date().toISOString();
  try {
    await saveState(state, "A-student-cancel");
  } catch (err) {
    state = loadState();
    updateChrome();
    renderMine();
    showToast(formatDbError(err), true);
    return;
  }
  state = loadState();
  updateChrome();
  renderMine();
  showToast("신청을 취소했습니다. 내 신청 내역에 취소로 남습니다.");
}

function rejectedOwnClusters() {
  var seen = {};
  var list = [];
  myDemands().forEach(function (d) {
    if (d.cancelled) return;
    var cid = assignClusterId(d);
    if (!cid || seen[cid]) return;
    var decision = findDecisionForDemand(state.decisions || [], d);
    if (!decision || !isRejectedDecision(decision.status)) return;
    seen[cid] = true;
    var meta = getClusterMeta(cid);
    list.push({
      clusterId: cid,
      clusterName: meta ? meta.name : cid,
      decision: decision,
    });
  });
  return list;
}

function opinionReadBadge(opinion) {
  if (opinion && opinion.professorConfirmed) {
    return '<span class="badge ok read-badge">확인 · 읽음</span>';
  }
  return '<span class="badge pending read-badge">미확인</span>';
}

function renderInbox() {
  var root = $("inbox-cards");
  if (!root) return;
  if (
    typeof getMyExtraOpinions !== "function" ||
    typeof submitExtraOpinion !== "function" ||
    typeof isRejectedDecision !== "function" ||
    typeof hasExtraOpinion !== "function"
  ) {
    setText("inbox-count", "0");
    setText("inbox-summary", "제출 0건 · 읽음 0건");
    root.innerHTML =
      '<p class="empty-block">추가 의견 기능을 불러오지 못했습니다. 페이지를 새로고침해 주세요.</p>';
    return;
  }

  var targets = rejectedOwnClusters();
  var mineOpinions = getMyExtraOpinions(state, session.accountHash);
  var readCount = mineOpinions.filter(function (o) {
    return o.professorConfirmed;
  }).length;
  setText("inbox-count", String(targets.length));
  setText("inbox-summary", "제출 " + mineOpinions.length + "건 · 읽음 " + readCount + "건");

  if (!targets.length && !mineOpinions.length) {
    root.innerHTML =
      '<p class="empty-block">미반영된 본인 신청이 없습니다. 반려된 뒤에 이 함에서 추가 의견을 낼 수 있습니다.</p>';
    return;
  }

  var targetIds = {};
  var html = targets
    .map(function (target) {
      targetIds[target.clusterId] = true;
      var submitted = hasExtraOpinion(
        state,
        session.accountHash,
        target.clusterId
      );
      var opinion = submitted
        ? mineOpinions.find(function (o) {
            return o.clusterId === target.clusterId;
          })
        : null;
      var body = opinion
        ? opinionView(opinion)
        : opinionForm(target.clusterId);
      return (
        '<article class="result-card">' +
        "<header><div><h3>" +
        escapeHtml(target.clusterName) +
        '</h3><p class="muted">학과 결정: 미반영' +
        (target.decision && target.decision.reasonText
          ? " — " + escapeHtml(target.decision.reasonText)
          : "") +
        "</p></div>" +
        (opinion ? opinionReadBadge(opinion) : '<span class="badge pending">의견 없음</span>') +
        "</header>" +
        body +
        "</article>"
      );
    })
    .join("");

  html += mineOpinions
    .filter(function (o) {
      return !targetIds[o.clusterId];
    })
    .map(function (o) {
      return (
        '<article class="result-card">' +
        "<header><div><h3>" +
        escapeHtml(o.clusterName) +
        '</h3><p class="muted">이전에 제출한 추가 의견</p></div>' +
        opinionReadBadge(o) +
        "</header>" +
        opinionView(o) +
        "</article>"
      );
    })
    .join("");

  root.innerHTML = html;
  root.querySelectorAll(".extra-opinion-form").forEach(function (form) {
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var clusterId = form.getAttribute("data-cluster");
      var textarea = form.querySelector(".eo-content");
      var result = await submitExtraOpinion(
        state,
        session,
        clusterId,
        textarea ? textarea.value : ""
      );
      state = loadState();
      var msg = form.querySelector(".eo-msg");
      if (msg) {
        msg.textContent = result.message;
        msg.className = "form-msg " + (result.ok ? "ok" : "error");
      }
      showToast(result.message, !result.ok);
      if (result.ok) {
        updateChrome();
        renderInbox();
      }
    });
  });
}

function opinionForm(clusterId) {
  return (
    '<form class="reconsider-form extra-opinion-form" data-cluster="' +
    escapeHtml(clusterId) +
    '">' +
    '<p class="muted">개설이 어렵다면 특강, 기존 과목 보강, 연계 수강처럼 다른 방안을 제안해 주세요. 5자 이상, 800자 이내이며 같은 결과에는 한 번만 제출됩니다.</p>' +
    '<div class="field"><label>추가 의견</label>' +
    '<textarea class="eo-content" placeholder="추가 의견을 작성해 주세요 (5자 이상)"></textarea></div>' +
    '<button type="submit" class="btn btn-primary">추가 의견 제출</button>' +
    '<p class="form-msg eo-msg"></p></form>'
  );
}

function opinionView(opinion) {
  var reply = opinion.professorReply
    ? "<p><strong>교수 피드백:</strong> " + escapeHtml(opinion.professorReply) + "</p>"
    : "";
  return (
    '<div class="reconsider-done">' +
    "<p>" +
    escapeHtml(opinion.content) +
    "</p>" +
    '<p class="muted">' +
    escapeHtml(opinion.id) +
    " · " +
    escapeHtml(formatSyncTime(opinion.createdAt)) +
    " · " +
    (opinion.professorConfirmed ? "교수 확인(읽음)" : "교수 확인 대기") +
    "</p>" +
    reply +
    "</div>"
  );
}

function fillCareerOptions() {
  var career = $("field-career");
  if (!career) return;
  career.innerHTML =
    '<option value="">선택</option>' +
    CAREERS.map(function (c) {
      return '<option value="' + c + '">' + c + "</option>";
    }).join("");
}

function fillMineSemesterOptions() {
  var el = $("mine-semester");
  if (!el || typeof buildSemesterOptionsHtml !== "function") return;
  el.innerHTML = buildSemesterOptionsHtml(el.value || "ALL");
}

document.addEventListener("DOMContentLoaded", function () {
  requireAuth("A")
    .then(function (authSession) {
      if (!authSession) return null;
      session = authSession;
      return refreshSharedState();
    })
    .then(function (loaded) {
      if (!loaded) return;
      state = loaded;
      fillCareerOptions();
      fillMineSemesterOptions();
      updateChrome();
      bindStudentPage();
      refreshStudentSummaries();
    })
    .catch(function (err) {
      showToast(formatDbError(err), true);
    });
});

function bindStudentPage() {

  document.querySelectorAll(".tab-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      switchTab(btn.dataset.tab);
    });
  });

  var form = $("demand-form");
  if (form) form.addEventListener("submit", onSubmitDemand);
  var resultFilter = $("result-filter");
  if (resultFilter) {
    resultFilter.addEventListener("change", function () {
      renderResults(null);
    });
  }
  var resultSearch = $("result-search");
  if (resultSearch) {
    resultSearch.addEventListener("input", function () {
      renderResults(null);
    });
  }
  var resultCards = $("result-cards");
  if (resultCards) {
    resultCards.addEventListener("click", function (e) {
      var header = e.target.closest(".btn-toggle-result-cluster");
      if (!header) return;
      var cid = header.getAttribute("data-toggle-result-cluster");
      var nextCid = renderResults._openClusterId === cid ? null : cid;
      renderResults(nextCid);
    });
  }
  var mineFilter = $("mine-filter");
  if (mineFilter) mineFilter.addEventListener("change", renderMine);
  var mineSemester = $("mine-semester");
  if (mineSemester) mineSemester.addEventListener("change", renderMine);
  var mineCards = $("mine-cards");
  if (mineCards) {
    mineCards.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-cancel-id]");
      if (!btn) return;
      cancelMyDemand(btn.getAttribute("data-cancel-id"));
    });
  }
  var refresh = $("btn-refresh");
  if (refresh) {
    refresh.addEventListener("click", function () {
      refreshSharedState()
        .then(function (next) {
          state = next;
          updateChrome();
          renderActivePanel();
          refreshStudentSummaries();
          showToast("최신 공유 데이터를 불러왔습니다");
        })
        .catch(function (err) {
          showToast(formatDbError(err), true);
        });
    });
  }
  var logout = $("btn-logout");
  if (logout) {
    logout.addEventListener("click", function () {
      logoutAndRedirect();
    });
  }

  try {
    getSupabase()
      .channel("curriculum-summaries-student-" + Math.random().toString(36).slice(2))
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "curriculum_summaries" },
        function () {
          refreshStudentSummaries();
        }
      )
      .subscribe();
  } catch (e) {
    /* 실시간 구독이 없어도 탭을 열 때 다시 조회합니다. */
  }

  subscribeSharedState(function (next, source, err) {
    if (err) {
      showToast(formatDbError(err), true);
      return;
    }
    if (!state || next.updatedAt === state.updatedAt) return;
    state = next;
    updateChrome();
    renderActivePanel();
    showToast("공유 데이터가 갱신되었습니다");
  });
}

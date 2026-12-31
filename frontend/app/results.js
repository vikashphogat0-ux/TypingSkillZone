import { api, readStudentToken } from "./api.js";
import { escapeHtml } from "./catalogue.js";
import { renderResultPage } from "./test.js?v=typing-engine-20261231-r13";
import { studentShell, bindStudentLogout } from "./student-shell.js";

const esc = escapeHtml;
const currentPath = typeof location !== "undefined" ? location.pathname : "/rebuild";
const ROOT = currentPath.startsWith("/rebuild") ? "/rebuild" : "";

function positiveId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function signInRedirect() {
  location.assign(ROOT + "/login?redirect=" + encodeURIComponent(location.pathname + location.search));
}

function guard() {
  if (readStudentToken()) return true;
  signInRedirect();
  return false;
}

function handlePageError(app, title, error, backLink = "") {
  if (error?.status === 401 || error?.status === 403) {
    signInRedirect();
    return;
  }
  app.innerHTML = studentShell(
    title,
    '<div class="notice" data-kind="error">' + esc(error?.message || "Unable to load this page.") + '</div>' + backLink
  );
  bindStudentLogout();
}
function csvCell(value) {
  const raw = value == null ? "" : String(value);
  const safe = /^[\s\u0000-\u001f]*[=+\-@|]|^[\t\r]/u.test(raw) ? "'" + raw : raw;
  return '"' + safe.replace(/"/g, '""') + '"';
}

function downloadCsv(filename, headers, rows) {
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows) lines.push(row.map(csvCell).join(","));
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}


export async function renderResults() {
  if (!guard()) return;
  const app = document.getElementById("app");
  app.innerHTML = '<div class="state-screen">Loading result history…</div>';

  try {
    const data = await api("/api/results?limit=100");
    const rows = (Array.isArray(data?.results) ? data.results : []).filter(result => positiveId(result.id));
    const list = rows.length ? rows.map(result =>
      '<a class="history-row" href="' + ROOT + '/results/' + positiveId(result.id) + '">' +
        '<span><strong>' + esc(result.exam_name || result.examination_code || "Typing examination") + '</strong><small>Passage ' + esc(result.passage_number ?? "—") + ' · ' + esc(result.created_at || "") + '</small></span>' +
        '<span><strong>' + esc(result.net_wpm ?? "—") + ' WPM</strong><small>' + esc(result.accuracy ?? "—") + '% accuracy</small></span>' +
        '<span class="history-status">' + esc(result.qualification || "Evaluated") + '</span><span class="history-arrow">→</span>' +
      '</a>'
    ).join("") : '<div class="notice">No completed results yet. Start a timed practice attempt to build your result history.</div>';

    app.innerHTML = studentShell(
      "Results",
      '<div class="student-section-head"><div><p class="section-kicker">VERIFIED ATTEMPT HISTORY</p><h2>Your results</h2><p>Each report is reconstructed from the saved attempt transcript and immutable exam-rule snapshot where available.</p></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="button button-small button-outline" type="button" id="refresh-results">Refresh</button><button class="button button-small button-outline" type="button" id="export-results-csv">Export CSV</button></div></div><div class="history-list">' + list + '</div>'
    );
    bindStudentLogout();
    document.getElementById("refresh-results")?.addEventListener("click", async event => {
      event.currentTarget.disabled = true;
      await renderResults();
    });
    document.getElementById("export-results-csv")?.addEventListener("click", () => {
      downloadCsv(
        "typing-results.csv",
        ["Date", "Exam", "Passage", "Net WPM", "Gross WPM", "Accuracy", "Status"],
        rows.map(result => [
          result.created_at || "",
          result.exam_name || result.examination_code || "Typing examination",
          result.passage_number ?? "",
          result.net_wpm ?? "",
          result.gross_wpm ?? "",
          result.accuracy ?? "",
          result.qualification || "Evaluated"
        ])
      );
    });
  } catch (error) {
    handlePageError(app, "Results", error);
  }
}

export async function renderResultDetail(resultId) {
  if (!guard()) return;
  const id = positiveId(resultId);
  const app = document.getElementById("app");
  if (!id) {
    app.innerHTML = studentShell("Result report", '<div class="notice" data-kind="error">The requested result identifier is invalid.</div><a class="button button-outline" href="' + ROOT + '/results">Back to results</a>');
    bindStudentLogout();
    return;
  }

  app.innerHTML = '<div class="state-screen">Loading result report…</div>';
  try {
    const report = await api("/api/results/" + encodeURIComponent(id) + "/analysis");
    const profileId = positiveId(report.result?.examination_profile_id) || 0;
    const passageId = positiveId(report.result?.passage_id) || 0;
    renderResultPage(report, report.referenceText || "", report.typedText || "", profileId, passageId);
  } catch (error) {
    handlePageError(app, "Result report", error, '<a class="button button-outline" href="' + ROOT + '/results">Back to results</a>');
  }
}

function renderTrend(rows) {
  const scored = rows
    .filter(result => Number.isFinite(Number(result.net_wpm)) && result.net_wpm !== null && result.net_wpm !== "")
    .slice(0, 12)
    .reverse();
  if (!scored.length) {
    return '<div class="notice">No verified net-speed values are available yet. Complete timed attempts to build a speed trend.</div>';
  }

  const maximum = Math.max(1, ...scored.map(result => Number(result.net_wpm)));
  return scored.map((result, index) => {
    const speed = Number(result.net_wpm);
    const height = Math.max(4, Math.round((speed / maximum) * 100));
    const label = result.exam_name || result.examination_code || "Typing examination";
    return '<div class="trend-column" title="' + esc(label) + ' · ' + esc(speed) + ' WPM"><span style="height:' + height + '%"></span><small>' + (index + 1) + '</small></div>';
  }).join("");
}

export async function renderAnalytics() {
  if (!guard()) return;
  const app = document.getElementById("app");
  app.innerHTML = '<div class="state-screen">Calculating your progress…</div>';

  const [summaryResult, historyResult] = await Promise.allSettled([
    api("/api/student/dashboard-summary"),
    api("/api/results?limit=100")
  ]);

  if (summaryResult.status === "rejected") {
    handlePageError(app, "Analytics", summaryResult.reason);
    return;
  }
  if (historyResult.status === "rejected" &&
      (historyResult.reason?.status === 401 || historyResult.reason?.status === 403)) {
    signInRedirect();
    return;
  }

  const summary = summaryResult.value.summary || {};
  const rows = historyResult.status === "fulfilled" && Array.isArray(historyResult.value?.results)
    ? historyResult.value.results.filter(result => positiveId(result.id))
    : [];
  const average = summary.averageNetWpm == null ? null : Number(summary.averageNetWpm);
  const best = summary.bestNetWpm == null ? null : Number(summary.bestNetWpm);
  const practiceSeconds = summary.practiceSeconds == null || summary.practiceSeconds === "" ? null : Number(summary.practiceSeconds);
  const distribution = [
    ["Completed attempts", summary.totalTests ?? 0],
    ["Practice time", practiceSeconds !== null && Number.isFinite(practiceSeconds) ? Math.round(practiceSeconds / 60) + " min" : "—"],
    ["Average net speed", Number.isFinite(average) ? average.toFixed(1) + " WPM" : "—"],
    ["Best net speed", Number.isFinite(best) ? best.toFixed(1) + " WPM" : "—"]
  ];
  const historyNotice = historyResult.status === "rejected"
    ? '<div class="notice" data-kind="warning">Recent attempt history is temporarily unavailable. Your verified account summary is still shown.</div>'
    : "";

  const content =
    '<div class="student-section-head"><div><p class="section-kicker">PERFORMANCE INSIGHTS</p><h2>Progress over time</h2><p>Metrics use verified server-scored attempts.</p></div></div>' +
    '<div class="student-metrics">' + distribution.map(([label, value]) =>
      '<article class="student-metric"><span>' + label + '</span><strong>' + esc(value) + '</strong><small>Verified account data</small></article>'
    ).join("") + '</div>' +
    historyNotice +
    '<section class="trend-panel"><div><h2>Recent net speed</h2><p>Latest completed attempts with a verified speed value, in chronological order.</p></div><div class="trend-chart">' + renderTrend(rows) + '</div></section>' +
    '<div class="notice" style="margin-top:18px">Accuracy and qualification trends are available in individual result reports. Legacy or unverifiable attempts are excluded from verified aggregate metrics.</div>';

  app.innerHTML = studentShell("Analytics", content);
  bindStudentLogout();
}

import { api, readStudentToken } from "./api.js";
import { studentShell, bindStudentLogout } from "./student-shell.js";
import { escapeHtml } from "./catalogue.js";

const esc = escapeHtml;
const currentPath = typeof location !== "undefined" ? location.pathname : "/rebuild";
const ROOT = currentPath.startsWith("/rebuild") ? "/rebuild" : "";

function signInRedirect() {
  location.assign(ROOT + "/login?redirect=" + encodeURIComponent(location.pathname + location.search));
}

function positiveId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function metric(label, value, note) {
  return '<article class="student-metric"><span>' + label + '</span><strong>' + value + '</strong><small>' + note + '</small></article>';
}
function computePracticeStreak(recent) {
  const dayMs = 86400000;
  const days = new Set();
  const list = Array.isArray(recent) ? recent : [];
  for (const item of list) {
    if (!item?.created_at) continue;
    const d = new Date(item.created_at);
    if (!Number.isFinite(d.getTime())) continue;
    days.add(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }
  if (!days.size) return { currentStreak: 0, bestStreak: 0, last7Days: 0 };
  const sorted = [...days].sort((a, b) => a - b);
  let bestStreak = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - sorted[i - 1] === dayMs) run += 1;
    else run = 1;
    if (run > bestStreak) bestStreak = run;
  }
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const latest = sorted[sorted.length - 1];
  let currentStreak = 0;
  if (today - latest <= dayMs) {
    let cursor = latest;
    while (days.has(cursor)) {
      currentStreak += 1;
      cursor -= dayMs;
    }
  }
  const cutoff = today - 6 * dayMs;
  let last7Days = 0;
  for (const item of list) {
    if (!item?.created_at) continue;
    const d = new Date(item.created_at);
    if (!Number.isFinite(d.getTime())) continue;
    const utc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    if (utc >= cutoff && utc <= today) last7Days += 1;
  }
  return { currentStreak, bestStreak, last7Days };
}

function langClass(language) {
  const raw = String(language || "").toLowerCase();
  if (raw.includes("hindi")) return " is-hindi";
  if (raw.includes("english")) return " is-english";
  return "";
}

function profileCard(profile, latest) {
  const id = positiveId(profile.id);
  if (!id) return "";
  const score = latest.get(id);
  const langRaw = String(profile.language || "Language not specified");
  const tags = [
    '<span class="profile-tag' + langClass(langRaw) + '">' + esc(langRaw) + '</span>',
    '<span class="profile-tag">' + esc(profile.keyboard || "Profile keyboard") + '</span>'
  ];
  return '<article class="student-profile-card">' +
    '<div class="profile-card-head"><span class="profile-card-kicker">' + esc(String(profile.exam_code || "EXAM")) + '</span><span class="student-profile-status">ACTIVE PROFILE</span></div>' +
    '<strong class="profile-card-title">' + esc(profile.exam_name || profile.exam_code) + '</strong>' +
    '<div class="profile-card-tags">' + tags.join("") + '</div>' +
    '<div class="student-profile-stats">' +
      '<span><small>Latest net speed</small><strong>' + (score?.netWpm == null ? "—" : esc(score.netWpm + " WPM")) + '</strong></span>' +
      '<span><small>Accuracy</small><strong>' + (score?.accuracy == null ? "—" : esc(Number(score.accuracy).toFixed(1) + "%")) + '</strong></span>' +
    '</div>' +
    '<div class="profile-card-foot">' +
      '<a class="profile-card-cta" href="' + ROOT + '/passages?profileId=' + id + '">▶ Open Passages</a>' +
      '<span class="profile-card-meta">' + (score?.netWpm == null ? "No attempts yet" : esc(score.netWpm + " WPM")) + '</span>' +
    '</div>' +
  '</article>';
}

function renderActivity(results, unavailable = false) {
  if (unavailable) {
    return '<div class="notice" data-kind="warning">Recent activity is temporarily unavailable. Your profile and performance summary are still available.</div>';
  }
  const rows = (Array.isArray(results) ? results : []).filter(result => positiveId(result.id)).slice(0, 5);
  if (!rows.length) {
    return '<div class="notice">Your completed test results will appear here after your first evaluated attempt.</div>';
  }
  return rows.map(result =>
    '<div class="activity-row">' +
      '<span><strong>' + esc(result.exam_name || result.examination_code || "Typing practice") + '</strong><small>Passage ' + esc(result.passage_number ?? "—") + ' · ' + esc(result.created_at || "") + '</small></span>' +
      '<span><strong>' + esc(result.net_wpm ?? "—") + ' WPM</strong><small>' + esc(result.accuracy ?? "—") + '% accuracy</small></span>' +
      '<a href="' + ROOT + '/results/' + positiveId(result.id) + '" aria-label="View result">→</a>' +
    '</div>'
  ).join("");
}

function renderDashboardError(error) {
  if (error?.status === 401 || error?.status === 403) {
    signInRedirect();
    return;
  }
  document.getElementById("app").innerHTML = studentShell(
    "Dashboard",
    '<div class="notice" data-kind="error">Unable to load your workspace: ' + esc(error.message) + '</div>'
  );
  bindStudentLogout();
}

export async function renderDashboard() {
  if (!readStudentToken()) {
    signInRedirect();
    return;
  }

  const [userResult, profileResult, summaryResult, resultsResult] = await Promise.allSettled([
    api("/api/user/profile"),
    api("/api/student/profiles"),
    api("/api/student/dashboard-summary"),
    api("/api/results?limit=5")
  ]);

  const requiredFailure = [userResult, profileResult, summaryResult].find(result => result.status === "rejected");
  if (requiredFailure) {
    renderDashboardError(requiredFailure.reason);
    return;
  }
  if (resultsResult.status === "rejected" &&
      (resultsResult.reason?.status === 401 || resultsResult.reason?.status === 403)) {
    signInRedirect();
    return;
  }

  const user = userResult.value;
  const profile = profileResult.value;
  const summary = summaryResult.value;
  const recent = resultsResult.status === "fulfilled" ? resultsResult.value?.results : [];
  const name = user.user?.name || "Student";
  const stats = summary.summary || {};
  const latest = new Map((summary.latestProfileResults || []).map(item => [Number(item.profileId), item]));
  const profileList = Array.isArray(profile.profiles) ? profile.profiles : [];

  const streak = computePracticeStreak(recent);
  const lastProfileId = positiveId(recent?.[0]?.examination_profile_id);
  const content =
    '<section class="welcome-panel"><div><p class="section-kicker">YOUR PREPARATION OVERVIEW</p><h2>Welcome back, ' + esc(name) + '.</h2><p>Choose one of your active exam profiles to continue with its published passages.</p></div><a class="button button-primary" href="' + ROOT + '/exams">Explore examinations →</a>' + (lastProfileId ? '<a class="button button-outline" href="' + ROOT + '/passages?profileId=' + lastProfileId + '">Resume last exam →</a>' : '') + '</section>' +
    '<div class="student-metrics">' +
      metric("Completed tests", esc(stats.totalTests ?? 0), "Verified attempts") +
      metric("Average net speed", stats.averageNetWpm == null ? "—" : esc(Number(stats.averageNetWpm).toFixed(1) + " WPM"), "Across verified results") +
      metric("Best net speed", stats.bestNetWpm == null ? "—" : esc(Number(stats.bestNetWpm).toFixed(1) + " WPM"), "Personal best") +
      metric("Average accuracy", stats.averageAccuracy == null ? "—" : esc(Number(stats.averageAccuracy).toFixed(1) + "%"), "Across verified results") +
    '</div>' +
    '<div class="student-metrics" style="margin-top:12px">' +
      metric("Current streak", esc(streak.currentStreak + (streak.currentStreak === 1 ? " day" : " days")), "Consecutive UTC practice days") +
      metric("Best streak", esc(streak.bestStreak + (streak.bestStreak === 1 ? " day" : " days")), "In loaded recent results") +
      metric("Last 7 days", esc(streak.last7Days), "Recent attempts") +
    '</div>' +
    '<div class="student-section-head"><div><p class="section-kicker">YOUR EXAMINATIONS</p><h2>Active exam profiles</h2><p>Profiles are created automatically when you start an examination. There is no manual profile-creation step.</p></div><a class="text-link" href="' + ROOT + '/exams">Browse all exams →</a></div>' +
    '<div class="student-profile-grid">' +
      (profileList.length ? profileList.map(item => profileCard(item, latest)).join("") :
        '<div class="notice">You have not started an examination yet. Browse the catalogue and select an exam to activate its default practice profile.</div>') +
    '</div>' +
    '<div class="student-section-head"><div><p class="section-kicker">RECENT ACTIVITY</p><h2>Latest results</h2></div><a class="text-link" href="' + ROOT + '/results">View result history →</a></div>' +
    '<section class="activity-panel">' + renderActivity(recent, resultsResult.status === "rejected") + '</section>';

  document.getElementById("app").innerHTML = studentShell("Dashboard", content);
  bindStudentLogout();
}

function renderProfilePicker(profiles) {
  const cards = profiles.map(profile => {
    const id = positiveId(profile.id);
    if (!id) return "";
    const langRaw = String(profile.language || "Language not specified");
    const tags = ['<span class="profile-tag' + langClass(langRaw) + '">' + esc(langRaw) + '</span>'];
    if (profile.keyboard) tags.push('<span class="profile-tag">' + esc(profile.keyboard) + '</span>');
    return '<article class="student-profile-card">' +
      '<div class="profile-card-head"><span class="profile-card-kicker">' + esc(String(profile.exam_code || "EXAM")) + '</span><span class="student-profile-status">ACTIVE PROFILE</span></div>' +
      '<strong class="profile-card-title">' + esc(profile.exam_name || profile.exam_code) + '</strong>' +
      '<div class="profile-card-tags">' + tags.join("") + '</div>' +
      '<div class="profile-card-foot">' +
        '<a class="profile-card-cta" href="' + ROOT + '/passages?profileId=' + id + '">▶ View Passages</a>' +
        '<span class="profile-card-meta">Passage library</span>' +
      '</div>' +
    '</article>';
  }).join("");
  return '<div class="student-section-head"><div><p class="section-kicker">SELECT AN ACTIVE PROFILE</p><h2>Your passage libraries</h2><p>Open an active exam profile to view its published passages.</p></div><a class="button button-outline button-small" href="' + ROOT + '/exams">Browse exams</a></div>' +
    '<div class="student-profile-grid">' + (cards || '<div class="notice">No active exam profiles yet. Select an examination from the catalogue to activate its practice profile.</div>') + '</div>';
}

function safeParseConfig(value) {
  if (!value) return {};
  if (typeof value === "object") return value;
  try {
    const parsed = JSON.parse(String(value));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function isPaperToScreenPassage(passage, profile) {
  const modeValues = [
    passage?.display_mode,
    passage?.mode,
    passage?.practice_mode,
    profile?.display_mode,
    profile?.mode
  ].map(v => String(v || "").toLowerCase());
  if (passage?.is_paper_to_screen === true || Number(passage?.is_paper_to_screen) === 1) return true;
  if (modeValues.some(v => v.includes("paper"))) return true;
  const config = safeParseConfig(passage?.profile_configuration || profile?.profile_configuration || profile?.configuration);
  const cfgMode = String(config?.displayMode || config?.display_mode || config?.practiceMode || "").toLowerCase();
  return cfgMode.includes("paper") || config?.paperToScreen === true;
}

function extractPassageMonth(passage) {
  const raw = passage?.published_at || passage?.created_at || passage?.updated_at || "";
  if (!raw) return "";
  const d = new Date(raw);
  if (!Number.isFinite(d.getTime())) return "";
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0");
}

function formatMonthLabel(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey;
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 1));
  try {
    return d.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
  } catch {
    return monthKey;
  }
}

function buildAttemptedPassageSet(results, profileId) {
  const set = new Set();
  const list = Array.isArray(results) ? results : [];
  for (const r of list) {
    const rProfileId = positiveId(r?.examination_profile_id);
    if (rProfileId && rProfileId !== profileId) continue;
    const pid = positiveId(r?.passage_id);
    if (pid) set.add(pid);
  }
  return set;
}

function normalizePrintableText(raw) {
  return String(raw ?? "").replace(/\r\n?/g, "\n");
}

async function fetchPassageWithContent(passage, profileId) {
  if (typeof passage?.content === "string" && passage.content.trim()) {
    return passage;
  }
  const passageId = positiveId(passage?.id);
  if (!passageId) return passage;
  try {
    const response = await api("/api/practice/passages/" + passageId + "?profileId=" + profileId);
    if (response?.passage && typeof response.passage === "object") {
      return { ...passage, ...response.passage };
    }
  } catch {
    // Fall back to metadata-only print if content endpoint fails
  }
  return passage;
}

function cleanupPrintSheet() {
  if (typeof document === "undefined") return;
  const existing = document.getElementById("passages-print-sheet");
  if (existing && typeof existing.remove === "function") existing.remove();
  if (document.body?.classList?.remove) {
    document.body.classList.remove("printing-passage-sheet");
  }
}

async function printPassagesSheet(items, profile, profileId, triggerBtn) {
  if (!items.length || typeof document === "undefined" || typeof document.createElement !== "function") return;
  const originalLabel = triggerBtn ? triggerBtn.textContent : "";
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.textContent = items.length === 1 ? "Preparing…" : "Preparing (" + items.length + ")…";
  }
  try {
    const fullPassages = await Promise.all(items.map(item => fetchPassageWithContent(item, profileId)));
    cleanupPrintSheet();

    const sheet = document.createElement("div");
    sheet.id = "passages-print-sheet";
    sheet.className = "passage-print-sheet";

    const examTitle = profile?.exam_name || profile?.exam_code || "Examination";
    const durationNum = Number(profile?.duration_minutes);
    const durationText = Number.isFinite(durationNum) && durationNum > 0
      ? durationNum + (durationNum === 1 ? " min" : " mins")
      : (profile?.duration_minutes || "—");

    sheet.innerHTML = fullPassages.map((passage, idx) => {
      const pid = positiveId(passage?.id) || (idx + 1);
      const pNum = positiveId(passage?.passage_number) || 0;
      const padded = String(pNum).padStart(2, "0");
      const title = passage?.title || ("Passage " + pNum);
      const words = passage?.word_count ?? passage?.passage_word_count ?? "—";
      const canonicalId = "Passage " + padded + " · Test ID #" + pid;
      const bodyText = normalizePrintableText(passage?.content || passage?.passage_text || "");
      const bodyHtml = bodyText
        ? '<div class="passage-print-body">' + esc(bodyText) + '</div>'
        : '<div class="passage-print-body is-empty">Passage text could not be loaded for printing.</div>';
      return '<article class="passage-print-page">' +
        '<header class="passage-print-header">' +
          '<div class="passage-print-exam">' + esc(examTitle) + '</div>' +
          '<div class="passage-print-meta">' +
            '<span><strong>' + esc(canonicalId) + '</strong></span>' +
            '<span>' + esc(title) + '</span>' +
            '<span>' + esc(words) + ' words</span>' +
            '<span>' + esc(durationText) + '</span>' +
          '</div>' +
        '</header>' +
        bodyHtml +
      '</article>';
    }).join("");

    document.body.appendChild(sheet);
    document.body.classList.add("printing-passage-sheet");

    const onAfterPrint = () => {
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("afterprint", onAfterPrint);
      }
      cleanupPrintSheet();
    };
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("afterprint", onAfterPrint);
    }
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
    setTimeout(onAfterPrint, 1500);
  } finally {
    if (triggerBtn) {
      triggerBtn.disabled = false;
      triggerBtn.textContent = originalLabel;
    }
  }
}

function renderPassageCards(passages, profileId, profile, attemptedIds = new Set()) {
  return passages.map(passage => {
    const passageId = positiveId(passage.id);
    if (!passageId) return "";
    const passageNumber = positiveId(passage.passage_number) || 0;
    const padded = String(passageNumber).padStart(2, "0");
    const title = passage.title || ("Passage " + passageNumber);
    const words = passage.word_count ?? passage.passage_word_count ?? "—";
    const lang = passage.language || profile.exam_language || "";
    const difficulty = passage.difficulty || "Standard";
    const attempted = attemptedIds.has(passageId);
    const paper = isPaperToScreenPassage(passage, profile);
    const month = extractPassageMonth(passage);
    const searchIndex = [padded, passageNumber, passageId, title, lang, difficulty, paper ? "paper-to-screen paper" : "", attempted ? "attempted" : ""].join(" ").toLowerCase();
    const metaParts = [esc(words) + ' words', esc(lang), esc(difficulty)];
    if (attempted) metaParts.push('Attempted');
    if (paper) metaParts.push('Paper-to-screen');
    return '<div class="passage-card-row" data-passage-id="' + passageId + '" data-attempted="' + (attempted ? "1" : "0") + '" data-paper="' + (paper ? "1" : "0") + '" data-month="' + esc(month) + '" data-search="' + esc(searchIndex) + '">' +
      '<a class="passage-card" href="' + ROOT + '/test/' + profileId + '/' + passageId + '">' +
        '<span class="passage-number">' + esc(padded) + '</span>' +
        '<span class="passage-card-copy"><strong>' + esc(title) + '</strong>' +
        '<small>' + metaParts.join(" · ") + '</small></span>' +
        '<span class="passage-card-arrow">Start timed test →</span></a>' +
      '<button type="button" class="button button-outline button-small passage-card-print" data-print-passage-id="' + passageId + '" aria-label="Print passage ' + esc(padded) + '">Print</button>' +
    '</div>';
  }).join("");
}

function buildPassageToolbar(validPassages, profile, attemptedIds) {
  const attemptedCount = validPassages.filter(p => attemptedIds.has(positiveId(p.id))).length;
  const unattemptedCount = validPassages.length - attemptedCount;
  const paperCount = validPassages.filter(p => isPaperToScreenPassage(p, profile)).length;
  const monthCounts = new Map();
  for (const p of validPassages) {
    const m = extractPassageMonth(p);
    if (m) monthCounts.set(m, (monthCounts.get(m) || 0) + 1);
  }
  const sortedMonths = [...monthCounts.keys()].sort().reverse();

  const chips = [
    '<button type="button" class="passage-filter-chip is-active" data-filter="all" aria-pressed="true">All (' + validPassages.length + ')</button>'
  ];
  if (attemptedCount > 0) {
    chips.push('<button type="button" class="passage-filter-chip" data-filter="attempted" aria-pressed="false">Attempted (' + attemptedCount + ')</button>');
  }
  if (attemptedCount > 0 && unattemptedCount > 0) {
    chips.push('<button type="button" class="passage-filter-chip" data-filter="not-attempted" aria-pressed="false">Not attempted (' + unattemptedCount + ')</button>');
  }
  if (paperCount > 0) {
    chips.push('<button type="button" class="passage-filter-chip" data-filter="paper" aria-pressed="false">Paper-to-screen (' + paperCount + ')</button>');
  }
  if (sortedMonths.length > 1) {
    for (const m of sortedMonths) {
      chips.push('<button type="button" class="passage-filter-chip" data-filter="month:' + esc(m) + '" aria-pressed="false">' + esc(formatMonthLabel(m)) + ' (' + monthCounts.get(m) + ')</button>');
    }
  }

  return '<div class="passage-library-toolbar" role="region" aria-label="Filter and print passages">' +
    '<div class="passage-toolbar-top">' +
      '<input type="search" id="passage-search-input" class="passage-search-input" placeholder="Search passages by title, number, or keyword..." aria-label="Search passages by title, number, or keyword">' +
      '<button type="button" id="passages-print-bundle" class="button button-outline button-small">Print visible set</button>' +
    '</div>' +
    '<div class="passage-filter-chips" role="group" aria-label="Filter passages">' + chips.join("") + '</div>' +
  '</div>';
}

export async function renderPassages() {
  if (!readStudentToken()) {
    signInRedirect();
    return;
  }

  const params = new URLSearchParams(location.search);
  const rawProfileId = params.get("profileId");
  const profileId = positiveId(params.get("profileId"));

  if (!profileId) {
    const invalidNotice = rawProfileId
      ? '<div class="notice" data-kind="warning">The requested profile ID is invalid. Please select one of your active exam profiles below.</div>'
      : "";
    try {
      const data = await api("/api/student/profiles");
      document.getElementById("app").innerHTML = studentShell("Passage library", invalidNotice + renderProfilePicker(Array.isArray(data.profiles) ? data.profiles : []));
      bindStudentLogout();
    } catch (error) {
      if (error?.status === 401 || error?.status === 403) {
        signInRedirect();
        return;
      }
      document.getElementById("app").innerHTML = studentShell("Passage library", '<div class="notice" data-kind="error">' + esc(error.message) + '</div>');
      bindStudentLogout();
    }
    return;
  }

  try {
    const [dataResult, resultsResult] = await Promise.allSettled([
      api("/api/practice/passages?profileId=" + profileId),
      api("/api/results?limit=100")
    ]);
    if (dataResult.status === "rejected") throw dataResult.reason;
    const data = dataResult.value;
    const profile = data.profile || {};
    const passages = Array.isArray(data.passages) ? data.passages : [];
    const validPassages = passages.filter(passage => positiveId(passage.id));
    const passageById = new Map(validPassages.map(p => [positiveId(p.id), p]));
    const attemptedIds = resultsResult.status === "fulfilled"
      ? buildAttemptedPassageSet(resultsResult.value?.results, profileId)
      : new Set();

    const cards = renderPassageCards(validPassages, profileId, profile, attemptedIds);
    const count = validPassages.length;
    const toolbar = count ? buildPassageToolbar(validPassages, profile, attemptedIds) : "";
    const content =
      '<div class="student-section-head"><div><p class="section-kicker">' + esc(profile.exam_code || "EXAM PROFILE") + '</p><h2>' + esc(profile.exam_name || "Examination") + '</h2><p>' +
      esc(profile.exam_language || "") + ' · ' + esc(profile.profile_keyboard || profile.exam_keyboard || "Configured keyboard") + ' · ' +
      esc(profile.duration_minutes || "—") + (Number(profile.duration_minutes) === 1 ? ' minute' : ' minutes') + '</p></div><a class="button button-outline button-small" href="' + ROOT + '/dashboard">Back to dashboard</a></div>' +
      '<div class="passage-library-summary"><strong id="passages-visible-count">' + count + '</strong><span>published passage' + (count === 1 ? "" : "s") + ' available for timed practice</span></div>' +
      toolbar +
      '<div class="passage-list">' + (count ? cards : '<div class="notice">No published passages are available for this exam profile yet. Please check back after the administrator publishes passage material.</div>') + '</div>' +
      (count ? '<div class="notice" id="passages-filter-empty" hidden>No passages match your current search or filter.</div>' : '');

    const appEl = document.getElementById("app");
    appEl.innerHTML = studentShell("Passage library", content);
    bindStudentLogout();

    if (count && typeof appEl.querySelector === "function" && typeof appEl.querySelectorAll === "function") {
      const searchInput = appEl.querySelector("#passage-search-input");
      const chips = Array.from(appEl.querySelectorAll(".passage-filter-chip"));
      const rows = Array.from(appEl.querySelectorAll(".passage-card-row"));
      const emptyNotice = appEl.querySelector("#passages-filter-empty");
      const visibleCountEl = appEl.querySelector("#passages-visible-count");
      const bundleBtn = appEl.querySelector("#passages-print-bundle");
      const printBtns = Array.from(appEl.querySelectorAll(".passage-card-print"));
      let activeFilter = "all";

      const getVisibleRows = () => rows.filter(row => !row.hidden);

      const applyFilters = () => {
        const query = String(searchInput?.value || "").trim().toLowerCase();
        let shown = 0;
        for (const row of rows) {
          const hay = String(row.getAttribute("data-search") || "");
          const isAttempted = row.getAttribute("data-attempted") === "1";
          const isPaper = row.getAttribute("data-paper") === "1";
          const month = row.getAttribute("data-month") || "";
          let matchesChip = true;
          if (activeFilter === "attempted") matchesChip = isAttempted;
          else if (activeFilter === "not-attempted") matchesChip = !isAttempted;
          else if (activeFilter === "paper") matchesChip = isPaper;
          else if (activeFilter.startsWith("month:")) matchesChip = month === activeFilter.slice(6);
          const matchesSearch = !query || hay.includes(query);
          const visible = matchesChip && matchesSearch;
          row.hidden = !visible;
          if (visible) shown += 1;
        }
        if (visibleCountEl) visibleCountEl.textContent = String(shown);
        if (emptyNotice) emptyNotice.hidden = shown > 0;
        if (bundleBtn) bundleBtn.disabled = shown === 0;
      };

      if (searchInput && typeof searchInput.addEventListener === "function") {
        searchInput.addEventListener("input", applyFilters);
      }
      for (const chip of chips) {
        if (typeof chip.addEventListener !== "function") continue;
        chip.addEventListener("click", () => {
          activeFilter = chip.getAttribute("data-filter") || "all";
          for (const c of chips) {
            const active = c === chip;
            c.classList?.toggle("is-active", active);
            c.setAttribute?.("aria-pressed", String(active));
          }
          applyFilters();
        });
      }
      if (bundleBtn && typeof bundleBtn.addEventListener === "function") {
        bundleBtn.addEventListener("click", () => {
          const visiblePassages = getVisibleRows()
            .map(row => passageById.get(positiveId(row.getAttribute("data-passage-id"))))
            .filter(Boolean);
          printPassagesSheet(visiblePassages, profile, profileId, bundleBtn);
        });
      }
      for (const btn of printBtns) {
        if (typeof btn.addEventListener !== "function") continue;
        btn.addEventListener("click", () => {
          const pid = positiveId(btn.getAttribute("data-print-passage-id"));
          const passage = passageById.get(pid);
          if (passage) printPassagesSheet([passage], profile, profileId, btn);
        });
      }
    }
  } catch (error) {
    if (error?.status === 401 || error?.status === 403) {
      signInRedirect();
      return;
    }
    document.getElementById("app").innerHTML = studentShell(
      "Passage library",
      '<div class="notice" data-kind="error">' + esc(error.message) + '</div><a class="button button-outline" href="' + ROOT + '/dashboard">Back to dashboard</a>'
    );
    bindStudentLogout();
  }
}

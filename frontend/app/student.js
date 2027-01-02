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
    '<div id="student-trial-banner" class="trial-banner" aria-live="polite" hidden></div><div id="student-streak-bar" class="streak-bar" aria-live="polite" hidden></div><div class="student-section-head"><div><p class="section-kicker">YOUR EXAMINATIONS</p><h2>Active exam profiles</h2><p>Profiles are created automatically when you start an examination. There is no manual profile-creation step.</p></div><a class="text-link" href="' + ROOT + '/exams">Browse all exams →</a></div>' +
    '<div class="student-profile-grid">' +
      (profileList.length ? profileList.map(item => profileCard(item, latest)).join("") :
        '<div class="notice">You have not started an examination yet. Browse the catalogue and select an exam to activate its default practice profile.</div>') +
    '</div>' +
    '<div class="student-section-head"><div><p class="section-kicker">RECENT ACTIVITY</p><h2>Latest results</h2></div><a class="text-link" href="' + ROOT + '/results">View result history →</a></div>' +
    '<section class="activity-panel">' + renderActivity(recent, resultsResult.status === "rejected") + '</section>';

  document.getElementById("app").innerHTML = studentShell("Dashboard", content); api("/api/student/subscription").then(sub => { const tb = document.getElementById("student-trial-banner"); if (!tb || !sub) return; if (sub.status === "active" || (sub.isPremium && !sub.isTrial)) { tb.innerHTML = '<span>\u2705 Active: <strong>' + esc(sub.planName || "Pro Plan") + '</strong> \u00b7 ' + esc(sub.daysLeft ?? sub.daysRemaining ?? 0) + ' days left</span><a class="trial-banner-cta" href="' + ROOT + '/pricing">Manage Plan</a>'; } else if (sub.isTrial || sub.status === "trialing") { tb.innerHTML = '<span>\u{1F389} 7-Day Free Demo Active \u00b7 ' + esc(sub.trialDaysLeft ?? sub.daysLeft ?? 0) + ' days left</span><a class="trial-banner-cta" href="' + ROOT + '/pricing">View Launch Offers \u2192</a>'; } else { tb.innerHTML = '<span>Free Plan \u00b7 1 daily passage unlocked \u00b7 Upgrade from \u20b950/mo for all 12 daily passages, PDFs &amp; Hard Sets \u2192</span><a class="trial-banner-cta" href="' + ROOT + '/pricing">Upgrade Now</a>'; } tb.hidden = false; }).catch(() => {}); api("/api/student/streak").then(d => { const bar = document.getElementById("student-streak-bar"); if (!bar || !d) return; const cur = Number(d.currentStreak ?? d.current_streak ?? d.streak?.currentStreak ?? 0); const lng = Number(d.longestStreak ?? d.longest_streak ?? d.bestStreak ?? d.streak?.longestStreak ?? cur); const tot = Number(d.totalAttempts ?? d.total_attempts ?? d.streak?.totalAttempts ?? 0); const rawDays = Array.isArray(d.last7Days || d.days || d.activity || d.streak?.last7Days) ? (d.last7Days || d.days || d.activity || d.streak?.last7Days) : []; const dots = Array.from({ length: 7 }, (_, i) => { const item = rawDays[i]; const active = typeof item === "boolean" ? item : Boolean(item && (item.active || Number(item.count || item.attempts || 0) > 0)); const label = (item && (item.date || item.day)) || ("Day " + (i + 1)); return '<span class="streak-dot' + (active ? " is-active" : "") + '" title="' + esc(String(label)) + '" aria-label="' + esc(String(label)) + (active ? " active" : " inactive") + '"></span>'; }).join(""); bar.innerHTML = '<div class="streak-bar-stats"><span><strong>Current Streak</strong> ' + esc(cur + (cur === 1 ? " day" : " days")) + '</span><span><strong>Longest Streak</strong> ' + esc(lng + (lng === 1 ? " day" : " days")) + '</span><span><strong>Total Attempts</strong> ' + esc(tot) + '</span></div><div class="streak-dots" aria-label="Last 7 days activity">' + dots + '</div>'; bar.hidden = false; }).catch(() => {});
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

const IST_ROLLOVER_OFFSET_MS = 1.5 * 3600 * 1000;

function parsePassageTimestamp(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(s);
  const normalized = !hasTz && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(s)
    ? s.replace(" ", "T") + "Z"
    : s;
  const d = new Date(normalized);
  return Number.isFinite(d.getTime()) ? d : null;
}

function getActivePracticeDayIst(now = new Date()) {
  const base = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(base.getTime())) return "";
  const shifted = new Date(base.getTime() - IST_ROLLOVER_OFFSET_MS);
  return shifted.getUTCFullYear() + "-" +
    String(shifted.getUTCMonth() + 1).padStart(2, "0") + "-" +
    String(shifted.getUTCDate()).padStart(2, "0");
}

function getPassagePracticeDayIst(p) {
  const raw = p?.scheduled_at || p?.scheduledAt || p?.published_at || p?.publishedAt || p?.created_at || p?.createdAt || "";
  const d = parsePassageTimestamp(raw);
  if (!d) return "";
  const shifted = new Date(d.getTime() - IST_ROLLOVER_OFFSET_MS);
  return shifted.getUTCFullYear() + "-" +
    String(shifted.getUTCMonth() + 1).padStart(2, "0") + "-" +
    String(shifted.getUTCDate()).padStart(2, "0");
}

function extractPassageMonth(passage) {
  const day = getPassagePracticeDayIst(passage);
  if (/^\d{4}-\d{2}-\d{2}$/.test(day)) return day.slice(0, 7);
  const raw = passage?.updated_at || "";
  const d = parsePassageTimestamp(raw);
  if (!d) return "";
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0");
}

function formatMonthHeading(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey || "Other Passages";
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 1));
  try {
    return d.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  } catch {
    return monthKey;
  }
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
      const canonicalId = "Passage " + padded + " · Test ID #" + pid; const packDate = new Date().toISOString().slice(0, 10); const targetWpm = profile?.target_wpm ?? profile?.minimum_wpm ?? profile?.min_wpm ?? "—";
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
        '</header><div class="print-pack-header"><span>Candidate Name: ______________</span> · <span>Date: ' + esc(packDate) + '</span> · <span>Roll No: ______________</span> · <span>Target: ' + esc(targetWpm) + ' WPM</span></div>' +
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

function renderPassageCards(passages, profileId, profile, attemptedIds = new Set(), sub = null) {
  return passages.map((passage, index) => {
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
    if (paper) metaParts.push('Paper-to-screen'); if (sub && !sub.isPremium && index >= 1) return '<div class="passage-card-row" data-passage-id="' + passageId + '" data-attempted="' + (attempted ? "1" : "0") + '" data-paper="' + (paper ? "1" : "0") + '" data-month="' + esc(month) + '" data-search="' + esc(searchIndex) + '"><a class="passage-card passage-locked-card" href="' + ROOT + '/pricing"><span class="passage-number">' + esc(padded) + '</span><span class="passage-card-copy"><strong>' + esc(title) + ' <span class="badge badge-pro">Pro</span></strong><small>' + metaParts.join(" · ") + '</small></span><span class="passage-card-arrow">Unlock Pro →</span></a></div>';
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
      '<button type="button" id="passages-print-bundle" class="button button-outline button-small">Print Today\'s Set</button>' +
    '</div>' +
    '<div class="passage-filter-chips" role="group" aria-label="Filter passages">' + chips.join("") + '</div>' +
  '</div>';
}

function bindPassageLeaderboard(root, profileId) { if (!root || typeof root.querySelector !== "function" || !profileId) return; const card = root.querySelector(".passage-leaderboard-card"); if (!card || typeof card.addEventListener !== "function") return; let loaded = false; card.addEventListener("toggle", async () => { if (!card.open || loaded) return; loaded = true; const body = card.querySelector(".passage-leaderboard-body"); if (!body) return; body.innerHTML = '<p class="muted">Loading leaderboard...</p>'; try { const data = await api("/api/student/leaderboard?profileId=" + encodeURIComponent(profileId)); const rows = Array.isArray(data?.entries || data?.leaderboard || data?.results || data?.rows) ? (data.entries || data.leaderboard || data.results || data.rows) : []; if (!rows.length) { body.innerHTML = '<p class="muted">No leaderboard entries yet for this profile today.</p>'; return; } body.innerHTML = '<table class="leaderboard-table"><thead><tr><th>Rank</th><th>Candidate</th><th>Net WPM</th><th>Accuracy</th><th>Status</th></tr></thead><tbody>' + rows.map((r, idx) => { const rank = r.rank ?? (idx + 1); const name = r.maskedName ?? r.masked_name ?? r.candidate ?? r.name ?? "Candidate"; const wpm = r.netWpm ?? r.net_wpm ?? r.wpm ?? "—"; const acc = r.accuracy ?? r.accuracy_pct ?? r.accuracyPercent ?? "—"; const qual = r.qualifying ?? r.qualified ?? r.status; const qualText = qual === true ? "Qualified" : qual === false ? "Not Qualified" : (qual || "—"); return '<tr><td>' + esc(rank) + '</td><td>' + esc(name) + '</td><td>' + esc(wpm) + '</td><td>' + esc(acc === "—" ? acc : acc + "%") + '</td><td>' + esc(qualText) + '</td></tr>'; }).join("") + '</tbody></table>'; } catch (e) { body.innerHTML = '<p class="muted">Leaderboard unavailable right now.</p>'; } }); } export function mountPassageLibrary(container, options = {}) { if (!container) return; const profile = options.profile || {}; const profileId = positiveId(profile.id); const passages = Array.isArray(options.passages) ? options.passages : []; const validPassages = passages.filter(passage => positiveId(passage.id)); const passageById = new Map(validPassages.map(p => [positiveId(p.id), p])); const attemptedIds = options.attemptedIds instanceof Set ? options.attemptedIds : new Set(); const sub = options.subscription || null; const activeDay = getActivePracticeDayIst(); const dailyPassages = validPassages.filter(p => getPassagePracticeDayIst(p) === activeDay); const dailyCount = dailyPassages.length; const allCount = validPassages.length; const monthGroups = new Map(); for (const p of validPassages) { const m = extractPassageMonth(p) || "unknown"; if (!monthGroups.has(m)) monthGroups.set(m, []); monthGroups.get(m).push(p); } const sortedMonthKeys = [...monthGroups.keys()].sort((a, b) => { if (a === "unknown") return 1; if (b === "unknown") return -1; return b.localeCompare(a); }); const dailyEmptyHtml = '<div class="passage-daily-empty" role="status"><strong>Today\'s 07:00 AM IST practice set isn\'t published yet.</strong><p>New daily passages roll over at 07:00 AM IST each morning. You can practice from the full archive in the meantime.</p><button type="button" class="button button-outline button-small" id="browse-all-passages-btn">Browse All Passages →</button></div>'; const dailyCardsHtml = dailyCount ? renderPassageCards(dailyPassages, profileId, profile, attemptedIds, sub) : dailyEmptyHtml; const allGroupedHtml = sortedMonthKeys.map(m => { const items = monthGroups.get(m) || []; const heading = m === "unknown" ? "Other Passages" : formatMonthHeading(m); return '<section class="passage-month-group" data-month-group="' + esc(m) + '"><h3 class="passage-month-heading">' + esc(heading) + '</h3>' + renderPassageCards(items, profileId, profile, attemptedIds, sub) + '</section>'; }).join(""); const tabsHtml = allCount ? '<div class="passage-library-tabs" role="tablist" aria-label="Passage views"><button type="button" role="tab" class="passage-library-tab is-active" data-tab="daily" aria-selected="true" aria-controls="passage-pane-daily">Daily Practice Passages (' + dailyCount + ')</button><button type="button" role="tab" class="passage-library-tab" data-tab="all" aria-selected="false" aria-controls="passage-pane-all">All Passages (' + allCount + ')</button></div>' : ""; const toolbar = allCount ? buildPassageToolbar(validPassages, profile, attemptedIds) : ""; container.innerHTML = '<div class="passage-library-summary"><strong id="passages-visible-count">' + allCount + '</strong> <span id="passages-visible-label">' + (allCount === 1 ? "published passage" : "published passages") + ' available · ' + dailyCount + ' in today\'s daily set</span></div>' + tabsHtml + toolbar + '<div class="passage-list">' + (allCount ? '<div class="passage-list-pane" id="passage-pane-daily" role="tabpanel" data-tab-pane="daily">' + dailyCardsHtml + '</div><div class="passage-list-pane" id="passage-pane-all" role="tabpanel" data-tab-pane="all" hidden>' + allGroupedHtml + '</div>' : '<div class="notice">No published passages are available for this exam profile yet. Please check back after the administrator publishes passage material.</div>') + '</div>' + (allCount ? '<div class="notice" id="passages-filter-empty" hidden>No passages match your current search or filter.</div><details class="passage-leaderboard-card" data-profile-id="' + esc(profileId || "") + '"><summary>Daily Leaderboard</summary><div class="passage-leaderboard-body"><p class="muted">Open to load today&#39;s rankings.</p></div></details>' : ""); if (!allCount || typeof container.querySelector !== "function" || typeof container.querySelectorAll !== "function") return; const searchInput = container.querySelector("#passage-search-input"); const tabBtns = Array.from(container.querySelectorAll(".passage-library-tab")); const dailyPane = container.querySelector("#passage-pane-daily"); const allPane = container.querySelector("#passage-pane-all"); const browseAllBtn = container.querySelector("#browse-all-passages-btn"); const chips = Array.from(container.querySelectorAll(".passage-filter-chip")); const monthGroupEls = Array.from(container.querySelectorAll(".passage-month-group")); const emptyNotice = container.querySelector("#passages-filter-empty"); const visibleCountEl = container.querySelector("#passages-visible-count"); const visibleLabelEl = container.querySelector("#passages-visible-label"); const bundleBtn = container.querySelector("#passages-print-bundle"); const printBtns = Array.from(container.querySelectorAll(".passage-card-print")); let activeTab = "daily"; let activeFilter = "all"; const getActivePane = () => (activeTab === "daily" ? dailyPane : allPane); const getActiveRows = () => { const pane = getActivePane(); return pane ? Array.from(pane.querySelectorAll(".passage-card-row")) : []; }; const getVisibleRows = () => getActiveRows().filter(row => !row.hidden); const applyFilters = () => { const query = String(searchInput?.value || "").trim().toLowerCase(); const paneRows = getActiveRows(); let shown = 0; for (const row of paneRows) { const hay = String(row.getAttribute("data-search") || ""); const isAttempted = row.getAttribute("data-attempted") === "1"; const isPaper = row.getAttribute("data-paper") === "1"; const month = row.getAttribute("data-month") || ""; let matchesChip = true; if (activeFilter === "attempted") matchesChip = isAttempted; else if (activeFilter === "not-attempted") matchesChip = !isAttempted; else if (activeFilter === "paper") matchesChip = isPaper; else if (activeFilter.startsWith("month:")) matchesChip = month === activeFilter.slice(6); const visible = matchesChip && (!query || hay.includes(query)); row.hidden = !visible; if (visible) shown += 1; } if (activeTab === "all") { for (const group of monthGroupEls) { group.hidden = !Array.from(group.querySelectorAll(".passage-card-row")).some(r => !r.hidden); } } const hasActiveFilter = Boolean(query) || activeFilter !== "all"; if (visibleCountEl) visibleCountEl.textContent = String(hasActiveFilter ? shown : allCount); if (visibleLabelEl) { visibleLabelEl.textContent = hasActiveFilter ? (shown === 1 ? "matching passage" : "matching passages") + " shown · " + allCount + " total published" : (allCount === 1 ? "published passage" : "published passages") + " available · " + dailyCount + " in today's daily set"; } if (emptyNotice) emptyNotice.hidden = paneRows.length === 0 || shown > 0; if (bundleBtn) { bundleBtn.textContent = activeTab === "daily" ? "Print Today's Set" : "Print Visible Set"; bundleBtn.disabled = shown === 0; } }; const switchTab = (nextTab) => { activeTab = nextTab === "all" ? "all" : "daily"; for (const btn of tabBtns) { const isActive = (btn.getAttribute("data-tab") || "daily") === activeTab; btn.classList?.toggle("is-active", isActive); btn.setAttribute?.("aria-selected", String(isActive)); } if (dailyPane) dailyPane.hidden = activeTab !== "daily"; if (allPane) allPane.hidden = activeTab !== "all"; applyFilters(); }; for (const btn of tabBtns) { if (typeof btn.addEventListener === "function") btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab") || "daily")); } if (browseAllBtn && typeof browseAllBtn.addEventListener === "function") browseAllBtn.addEventListener("click", () => switchTab("all")); if (searchInput && typeof searchInput.addEventListener === "function") searchInput.addEventListener("input", applyFilters); for (const chip of chips) { if (typeof chip.addEventListener !== "function") continue; chip.addEventListener("click", () => { activeFilter = chip.getAttribute("data-filter") || "all"; for (const c of chips) { const active = c === chip; c.classList?.toggle("is-active", active); c.setAttribute?.("aria-pressed", String(active)); } applyFilters(); }); } if (bundleBtn && typeof bundleBtn.addEventListener === "function") { bundleBtn.addEventListener("click", () => { const visiblePassages = getVisibleRows().map(row => passageById.get(positiveId(row.getAttribute("data-passage-id")))).filter(Boolean); printPassagesSheet(visiblePassages, profile, profileId, bundleBtn); }); } for (const btn of printBtns) { if (typeof btn.addEventListener !== "function") continue; btn.addEventListener("click", () => { const pid = positiveId(btn.getAttribute("data-print-passage-id")); const passage = passageById.get(pid); if (passage) printPassagesSheet([passage], profile, profileId, btn); }); } if (dailyCount === 0 && allCount > 0) switchTab("all"); else applyFilters(); bindPassageLeaderboard(container, profileId); if (!sub && readStudentToken()) { api("/api/student/subscription").then(fetchedSub => { if (fetchedSub && !fetchedSub.isPremium) { if (dailyPane && dailyCount) dailyPane.innerHTML = renderPassageCards(dailyPassages, profileId, profile, attemptedIds, fetchedSub); if (allPane) allPane.innerHTML = sortedMonthKeys.map(m => { const items = monthGroups.get(m) || []; const heading = m === "unknown" ? "Other Passages" : formatMonthHeading(m); return '<section class="passage-month-group" data-month-group="' + esc(m) + '"><h3 class="passage-month-heading">' + esc(heading) + '</h3>' + renderPassageCards(items, profileId, profile, attemptedIds, fetchedSub) + '</section>'; }).join(""); applyFilters(); } }).catch(() => {}); } } export async function renderPassages() {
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
    const [dataResult, resultsResult, subResult] = await Promise.allSettled([
      api("/api/practice/passages?profileId=" + profileId),
      api("/api/results?limit=100"), readStudentToken() ? api("/api/student/subscription") : Promise.resolve(null)
    ]);
    if (dataResult.status === "rejected") throw dataResult.reason; const sub = subResult.status === "fulfilled" ? subResult.value : null;
    const data = dataResult.value;
    const profile = data.profile || {};
    const passages = Array.isArray(data.passages) ? data.passages : [];
    const validPassages = passages.filter(passage => positiveId(passage.id));
    const passageById = new Map(validPassages.map(p => [positiveId(p.id), p]));
    const attemptedIds = resultsResult.status === "fulfilled"
      ? buildAttemptedPassageSet(resultsResult.value?.results, profileId)
      : new Set();

    const activeDay = getActivePracticeDayIst();
    const dailyPassages = validPassages.filter(p => getPassagePracticeDayIst(p) === activeDay);
    const dailyCount = dailyPassages.length;
    const allCount = validPassages.length;
    const monthGroups = new Map();
    for (const p of validPassages) {
      const m = extractPassageMonth(p) || "unknown";
      if (!monthGroups.has(m)) monthGroups.set(m, []);
      monthGroups.get(m).push(p);
    }
    const sortedMonthKeys = [...monthGroups.keys()].sort((a, b) => {
      if (a === "unknown") return 1;
      if (b === "unknown") return -1;
      return b.localeCompare(a);
    });
    const dailyEmptyHtml = '<div class="passage-daily-empty" role="status">' +
      '<strong>Today\'s 07:00 AM IST practice set isn\'t published yet.</strong>' +
      '<p>New daily passages roll over at 07:00 AM IST each morning. You can practice from the full archive in the meantime.</p>' +
      '<button type="button" class="button button-outline button-small" id="browse-all-passages-btn">Browse All Passages →</button>' +
    '</div>';
    const dailyCardsHtml = dailyCount
      ? renderPassageCards(dailyPassages, profileId, profile, attemptedIds, sub)
      : dailyEmptyHtml;
    const allGroupedHtml = sortedMonthKeys.map(m => {
      const items = monthGroups.get(m) || [];
      const heading = m === "unknown" ? "Other Passages" : formatMonthHeading(m);
      return '<section class="passage-month-group" data-month-group="' + esc(m) + '">' +
        '<h3 class="passage-month-heading">' + esc(heading) + '</h3>' +
        renderPassageCards(items, profileId, profile, attemptedIds, sub) +
      '</section>';
    }).join("");
    const tabsHtml = allCount
      ? '<div class="passage-library-tabs" role="tablist" aria-label="Passage views">' +
          '<button type="button" role="tab" class="passage-library-tab is-active" data-tab="daily" aria-selected="true" aria-controls="passage-pane-daily">Daily Practice Passages (' + dailyCount + ')</button>' +
          '<button type="button" role="tab" class="passage-library-tab" data-tab="all" aria-selected="false" aria-controls="passage-pane-all">All Passages (' + allCount + ')</button>' +
        '</div>'
      : '';
    const toolbar = allCount ? buildPassageToolbar(validPassages, profile, attemptedIds) : "";
    const content =
      '<div class="student-section-head"><div><p class="section-kicker">' + esc(profile.exam_code || "EXAM PROFILE") + '</p><h2>' + esc(profile.exam_name || "Examination") + '</h2><p>' +
      esc(profile.exam_language || "") + ' · ' + esc(profile.profile_keyboard || profile.exam_keyboard || "Configured keyboard") + ' · ' +
      esc(profile.duration_minutes || "—") + (Number(profile.duration_minutes) === 1 ? ' minute' : ' minutes') + '</p></div><a class="button button-outline button-small" href="' + ROOT + '/dashboard">Back to dashboard</a></div>' +
      '<div class="passage-library-summary"><strong id="passages-visible-count">' + allCount + '</strong> <span id="passages-visible-label">' + (allCount === 1 ? "published passage" : "published passages") + ' available · ' + dailyCount + ' in today\'s daily set</span></div>' +
      tabsHtml +
      toolbar +
      '<div class="passage-list">' +
        (allCount
          ? '<div class="passage-list-pane" id="passage-pane-daily" role="tabpanel" data-tab-pane="daily">' + dailyCardsHtml + '</div>' +
            '<div class="passage-list-pane" id="passage-pane-all" role="tabpanel" data-tab-pane="all" hidden>' + allGroupedHtml + '</div>'
          : '<div class="notice">No published passages are available for this exam profile yet. Please check back after the administrator publishes passage material.</div>') +
      '</div>' +
      (allCount ? '<div class="notice" id="passages-filter-empty" hidden>No passages match your current search or filter.</div><details class="passage-leaderboard-card" data-profile-id="' + esc(profileId || "") + '"><summary>Daily Leaderboard</summary><div class="passage-leaderboard-body"><p class="muted">Open to load today&#39;s rankings.</p></div></details>' : '');

    const appEl = document.getElementById("app");
    appEl.innerHTML = studentShell("Passage library", content);
    bindStudentLogout();

    if (allCount && typeof appEl.querySelector === "function" && typeof appEl.querySelectorAll === "function") {
      const searchInput = appEl.querySelector("#passage-search-input");
      const tabBtns = Array.from(appEl.querySelectorAll(".passage-library-tab"));
      const dailyPane = appEl.querySelector("#passage-pane-daily");
      const allPane = appEl.querySelector("#passage-pane-all");
      const browseAllBtn = appEl.querySelector("#browse-all-passages-btn");
      const chips = Array.from(appEl.querySelectorAll(".passage-filter-chip"));
      const monthGroupEls = Array.from(appEl.querySelectorAll(".passage-month-group"));
      const emptyNotice = appEl.querySelector("#passages-filter-empty");
      const visibleCountEl = appEl.querySelector("#passages-visible-count");
      const visibleLabelEl = appEl.querySelector("#passages-visible-label");
      const bundleBtn = appEl.querySelector("#passages-print-bundle");
      const printBtns = Array.from(appEl.querySelectorAll(".passage-card-print"));
      let activeTab = "daily";
      let activeFilter = "all";

      const getActivePane = () => (activeTab === "daily" ? dailyPane : allPane);
      const getActiveRows = () => {
        const pane = getActivePane();
        return pane ? Array.from(pane.querySelectorAll(".passage-card-row")) : [];
      };
      const getVisibleRows = () => getActiveRows().filter(row => !row.hidden);

      const applyFilters = () => {
        const query = String(searchInput?.value || "").trim().toLowerCase();
        const paneRows = getActiveRows();
        let shown = 0;
        for (const row of paneRows) {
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
        if (activeTab === "all") {
          for (const group of monthGroupEls) {
            const groupRows = Array.from(group.querySelectorAll(".passage-card-row"));
            group.hidden = !groupRows.some(r => !r.hidden);
          }
        }
        const hasActiveFilter = Boolean(query) || activeFilter !== "all"; if (visibleCountEl) visibleCountEl.textContent = String(hasActiveFilter ? shown : allCount);
        if (visibleLabelEl) {
          visibleLabelEl.textContent = hasActiveFilter ? (shown === 1 ? "matching passage" : "matching passages") + " shown · " + allCount + " total published" : (allCount === 1 ? "published passage" : "published passages") + " available · " + dailyCount + " in today's daily set";
        }
        if (emptyNotice) emptyNotice.hidden = paneRows.length === 0 || shown > 0;
        if (bundleBtn) {
          bundleBtn.textContent = activeTab === "daily" ? "Print Today\'s Set" : "Print Visible Set";
          bundleBtn.disabled = shown === 0;
        }
      };

      const switchTab = (nextTab) => {
        activeTab = nextTab === "all" ? "all" : "daily";
        for (const btn of tabBtns) {
          const isActive = (btn.getAttribute("data-tab") || "daily") === activeTab;
          btn.classList?.toggle("is-active", isActive);
          btn.setAttribute?.("aria-selected", String(isActive));
        }
        if (dailyPane) dailyPane.hidden = activeTab !== "daily";
        if (allPane) allPane.hidden = activeTab !== "all";
        applyFilters();
      };

      for (const btn of tabBtns) {
        if (typeof btn.addEventListener !== "function") continue;
        btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab") || "daily"));
      }
      if (browseAllBtn && typeof browseAllBtn.addEventListener === "function") {
        browseAllBtn.addEventListener("click", () => switchTab("all"));
      }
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
      if (dailyCount === 0 && allCount > 0) switchTab("all"); else applyFilters(); bindPassageLeaderboard(appEl, profileId);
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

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

function renderPassageCards(passages, profileId, profile) {
  return passages.map(passage => {
    const passageId = positiveId(passage.id);
    if (!passageId) return "";
    const passageNumber = positiveId(passage.passage_number) || 0;
    return '<a class="passage-card" href="' + ROOT + '/test/' + profileId + '/' + passageId + '">' +
      '<span class="passage-number">' + esc(String(passageNumber).padStart(2, "0")) + '</span>' +
      '<span class="passage-card-copy"><strong>' + esc(passage.title || ("Passage " + passageNumber)) + '</strong>' +
      '<small>' + esc(passage.word_count ?? passage.passage_word_count ?? "—") + ' words · ' + esc(passage.language || profile.exam_language || "") + ' · ' + esc(passage.difficulty || "Standard") + '</small></span>' +
      '<span class="passage-card-arrow">Start timed test →</span></a>';
  }).join("");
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
    const data = await api("/api/practice/passages?profileId=" + profileId);
    const profile = data.profile || {};
    const passages = Array.isArray(data.passages) ? data.passages : [];
    const cards = renderPassageCards(passages, profileId, profile);
    const count = passages.filter(passage => positiveId(passage.id)).length;
    const content =
      '<div class="student-section-head"><div><p class="section-kicker">' + esc(profile.exam_code || "EXAM PROFILE") + '</p><h2>' + esc(profile.exam_name || "Examination") + '</h2><p>' +
      esc(profile.exam_language || "") + ' · ' + esc(profile.profile_keyboard || profile.exam_keyboard || "Configured keyboard") + ' · ' +
      esc(profile.duration_minutes || "—") + (Number(profile.duration_minutes) === 1 ? ' minute' : ' minutes') + '</p></div><a class="button button-outline button-small" href="' + ROOT + '/dashboard">Back to dashboard</a></div>' +
      '<div class="passage-library-summary"><strong>' + count + '</strong><span>published passage' + (count === 1 ? "" : "s") + ' available for timed practice</span></div>' +
      '<div class="passage-list">' + (count ? cards : '<div class="notice">No published passages are available for this exam profile yet. Please check back after the administrator publishes passage material.</div>') + '</div>';

    document.getElementById("app").innerHTML = studentShell("Passage library", content);
    bindStudentLogout();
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

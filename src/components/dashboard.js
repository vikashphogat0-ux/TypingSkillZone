(() => {
  'use strict';

  const $ = (selector, parent = document) => parent.querySelector(selector);
  const token = (() => {
    try { return localStorage.getItem('tsz_auth_token'); } catch { return null; }
  })();

  if (!token) {
    location.replace('/login?redirect=' + encodeURIComponent(location.pathname + location.search));
    return;
  }

  let notice = $('#dashboard-data-notice');
  const showNotice = (message, kind = 'info') => {
    if (!notice) return;
    notice.hidden = false;
    notice.dataset.kind = kind;
    notice.textContent = message;
  };

  const apiGet = async (url) => {
    const response = await fetch(url, {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { const error = new Error(result.error || 'Unable to load ' + url); error.status = response.status; throw error; }
    return result;
  };

  const clearSession = () => {
    ['tsz_authenticated', 'tsz_auth_token', 'tsz_user_name', 'tsz_user_email'].forEach(key => {
      try { localStorage.removeItem(key); } catch {}
    });
  };

  const setText = (selector, value) => {
    const element = $(selector);
    if (element) element.textContent = value == null ? '' : String(value);
  };

  const escape = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  const number = value => Number.isFinite(Number(value)) ? Number(value) : 0;
  const metric = value => value === null || value === undefined || value === ''
    ? null
    : (Number.isFinite(Number(value)) ? Number(value) : null);
  const dateLabel = value => {
    const timestamp = dateValue(value);
    const date = Number.isFinite(timestamp) ? new Date(timestamp) : new Date(NaN);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };
  const relativeTime = value => {
    const timestamp = dateValue(value);
    const date = Number.isFinite(timestamp) ? new Date(timestamp) : new Date(NaN);
    if (Number.isNaN(date.getTime())) return '—';
    const days = Math.max(0, Math.floor((Date.now() - date.getTime()) / 86400000));
    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    return days + ' days ago';
  };
  const formatTime = seconds => {
    const minutes = Math.max(0, Math.round(number(seconds) / 60));
    const hours = Math.floor(minutes / 60);
    return hours ? hours + 'h ' + (minutes % 60) + 'm' : minutes + 'm';
  };

  async function apiGetRecentResults() {
    const data = await apiGet('/api/results?limit=250');
    return { results: Array.isArray(data.results) ? data.results : [], hasMore: data.hasMore === true };
  }

  let dashboardVerifiedResults = [];
  let dashboardHistoryTruncated = false;
  let dashboardChartPeriod = $('#chart-period')?.value || 'month';
  let chartResizeObserver = null;

  async function loadDashboard() {
    try {
      showNotice('Loading your account and practice history…');
      const profileResponse = await apiGet('/api/user/profile');
      const user = profileResponse.user || {};
      const privilegedRoles = new Set([
        'ADMIN', 'SUPER_ADMIN', 'EXAM_MANAGER', 'PASSAGE_MANAGER',
        'RESULT_MANAGER', 'STUDENT_SUPPORT', 'INSTITUTE_MANAGER'
      ]);
      if (privilegedRoles.has(String(user.role || '').toUpperCase())) {
        location.replace('/admin');
        return;
      }

      const [profileState, resultState, examState, summaryState] = await Promise.allSettled([
        apiGet('/api/student/profiles'),
        apiGetRecentResults(),
        apiGet('/api/exams'),
        apiGet('/api/student/dashboard-summary')
      ]);
      const profilesAvailable = profileState.status === 'fulfilled';
      const resultsAvailable = resultState.status === 'fulfilled';
      const summaryAvailable = summaryState.status === 'fulfilled';
      const profiles = profilesAvailable ? profileState.value.profiles || [] : [];
      const recentResults = resultsAvailable ? resultState.value.results : [];
      dashboardHistoryTruncated = resultsAvailable && resultState.value.hasMore;
      const verifiedResults = recentResults
        .filter(result => result.historical_integrity === 'verified')
        .sort((a, b) => dateValue(b.created_at) - dateValue(a.created_at));
      const qualificationResults = verifiedResults.filter(result =>
        result.practice_only !== true
        && String(result.source || 'exam').toLowerCase() !== 'practice'
        && String(result.qualification || '').trim().toLowerCase() !== 'practice only'
      );
      dashboardVerifiedResults = verifiedResults;
      const exams = examState.status === 'fulfilled' ? examState.value.exams || [] : [];
      const examById = new Map(exams.map(exam => [number(exam.id), exam]));
      const examByCode = new Map(exams.map(exam => [String(exam.code).toUpperCase(), exam]));
      const fallbackSpeeds = qualificationResults.map(result => metric(result.net_wpm)).filter(value => value !== null);
      const fallbackAccuracies = qualificationResults.map(result => metric(result.accuracy)).filter(value => value !== null);
      const averageMetric = values => values.length
        ? values.reduce((total, value) => total + value, 0) / values.length
        : null;
      const summary = summaryAvailable ? (summaryState.value.summary || {}) : {
        totalTests: qualificationResults.length,
        practiceSeconds: verifiedResults.reduce((total, result) => total + number(result.time_taken), 0),
        averageNetWpm: averageMetric(fallbackSpeeds),
        bestNetWpm: fallbackSpeeds.length ? Math.max(...fallbackSpeeds) : null,
        averageAccuracy: averageMetric(fallbackAccuracies)
      };

      updateAccount(user);
      const summaryScopeLabel = !summaryAvailable && dashboardHistoryTruncated ? ' · latest 250' : '';
      renderStats({
        totalTests: number(summary.totalTests),
        time: formatTime(summary.practiceSeconds),
        averageSpeed: summary.averageNetWpm,
        bestSpeed: summary.bestNetWpm,
        averageAccuracy: summary.averageAccuracy,
        profileCount: profiles.length,
        scopeLabel: summaryScopeLabel
      });
      const latestProfileResults = new Map((summaryAvailable ? summaryState.value.latestProfileResults || [] : []).map(item => [number(item.profileId), item]));
      renderProfiles(profiles, latestProfileResults, examById, !profilesAvailable);
      renderActivity(recentResults, examByCode);
      renderDashboardCharts(verifiedResults, dashboardChartPeriod);
      renderMistakeBreakdown(verifiedResults);
      renderWeekly(buildWeeklyActivity(verifiedResults));

      const unavailable = [];
      if (!profilesAvailable) unavailable.push('examination profiles');
      if (!resultsAvailable) unavailable.push('recent saved results');
      if (!summaryAvailable) unavailable.push('all-time performance totals');
      if (examState.status === 'rejected') unavailable.push('the examination catalogue');
      if (unavailable.length) {
        const partialHistoryNote = !summaryAvailable && dashboardHistoryTruncated
          ? ' Performance cards and charts are based on the latest 250 saved results, not complete all-time totals.'
          : '';
        showNotice('Some dashboard data could not be loaded: ' + unavailable.join(', ') + '. Available account and practice data are still shown.' + partialHistoryNote, 'warning');
      } else if (dashboardHistoryTruncated) {
        showNotice('All-time totals are complete. Charts and recent activity use your latest 250 saved results; open Results to browse the full history.', 'info');
      } else if (!profiles.length && !recentResults.length) {
        showNotice('Your account is ready. Choose an examination to begin organising practice.', 'info');
      } else {
        notice && (notice.hidden = true);
      }
    } catch (error) {
      if (error?.status === 401 || error?.status === 403) {
        clearSession();
        location.replace('/login?redirect=' + encodeURIComponent('/dashboard'));
        return;
      }
      showNotice(error?.message || 'Dashboard data is temporarily unavailable.', 'error');
      console.error('Dashboard data load failed:', error);
    }
  }

  function updateAccount(user) {
    const name = user.name || 'Student';
    const initial = name.charAt(0).toUpperCase();
    setText('#welcome-name', name.split(' ')[0]);
    setText('#sidebar-name', name);
    setText('#sidebar-plan', String(user.plan || 'free').replace(/^./, letter => letter.toUpperCase()));
    setText('#topbar-name', name);
    document.querySelectorAll('#sidebar-avatar, #topbar-avatar').forEach(node => { node.textContent = initial; });
    const completion = Math.max(0, Math.min(100, number(user.profileCompletion)));
    setText('#completion-percentage', completion + '%');
    const fill = $('#progress-fill');
    if (fill) fill.style.width = completion + '%';
    const completionMessage = $('#completion-message');
    if (completionMessage) {
      completionMessage.textContent = completion >= 100
        ? 'Your account details are up to date.'
        : 'Optional account details can be updated at any time; they are not required to start timed practice.';
    }
  }


  function renderStats(stats) {
    const grid = $('#stats-grid');
    if (!grid) return;
    const metric = (value, suffix) => value === null || value === undefined || !Number.isFinite(Number(value))
      ? '—'
      : (suffix === '%' ? Number(value).toFixed(1) + suffix : Math.round(Number(value)) + suffix);
    const entries = [
      ['Verified tests' + (stats.scopeLabel || ''), number(stats.totalTests), 'clipboard'],
      ['Practice time' + (stats.scopeLabel || ''), stats.time, 'clock'],
      ['Average net speed' + (stats.scopeLabel || ''), metric(stats.averageSpeed, ' WPM'), 'speed'],
      ['Best net speed' + (stats.scopeLabel || ''), metric(stats.bestSpeed, ' WPM'), 'trophy'],
      ['Average accuracy' + (stats.scopeLabel || ''), metric(stats.averageAccuracy, '%'), 'target'],
      ['Exam profiles', stats.profileCount, 'profile']
    ];
    const icons = {
      clipboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4.5h6M9 10h6M9 14h6M9 18h3"/></svg>',
      clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
      speed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 17a8 8 0 1 1 16 0"/><path d="m12 13 4-4M7 17h10"/></svg>',
      trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M8 4h8v4a4 4 0 0 1-8 0V4ZM8 6H4v2a4 4 0 0 0 4 4M16 6h4v2a4 4 0 0 1-4 4M12 12v5m-4 3h8m-6-3h4"/></svg>',
      target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg>',
      profile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>'
    };
    grid.replaceChildren(...entries.map(([label, value, icon]) => {
      const card = document.createElement('article');
      card.className = 'stat-card';
      const info = document.createElement('div'); info.className = 'stat-info';
      const val = document.createElement('div'); val.className = 'stat-value'; val.textContent = String(value);
      const lab = document.createElement('div'); lab.className = 'stat-label'; lab.textContent = label;
      info.append(val, lab);
      const iconEl = document.createElement('div'); iconEl.className = 'stat-icon stat-icon-' + icon;
      iconEl.setAttribute('aria-hidden', 'true'); iconEl.innerHTML = icons[icon] || '';
      card.append(iconEl, info);
      return card;
    }));
  }

  function renderProfiles(profiles, latestProfileResults, examById, unavailable = false) {
    const grid = $('#profiles-grid');
    if (!grid) return;
    grid.replaceChildren();
    if (!profiles.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = unavailable
        ? '<h3>Profiles temporarily unavailable</h3><p>Your saved results are shown separately. Try loading your examination profiles again later.</p><a class="btn btn-primary" href="/exams">Browse examinations</a>'
        : '<h3>Choose an examination to begin</h3><p>Browse the available examinations and open their published passages to practise.</p><a class="btn btn-primary" href="/exams">Browse examinations</a>';
      grid.appendChild(empty);
      return;
    }
    for (const profile of profiles) {
      const exam = examById.get(number(profile.exam_id));
      const latest = latestProfileResults.get(number(profile.id));
      const card = document.createElement('article'); card.className = 'card profile-card';
      const title = document.createElement('h3'); title.className = 'profile-exam'; title.textContent = exam?.name || profile.exam_name || profile.exam_code || 'Examination profile';
      const language = document.createElement('span'); language.className = 'profile-language'; language.textContent = profile.language || exam?.language || '—';
      const head = document.createElement('div'); head.className = 'profile-header';
      const info = document.createElement('div'); info.className = 'profile-info'; info.append(title, language);
      const progress = document.createElement('div'); progress.className = 'profile-progress-circle';
      const progressValue = Math.round(Math.max(0, Math.min(100, number(profile.progress))));
      progress.style.setProperty('--progress', progressValue + '%');
      progress.style.setProperty('--profile-color', '#1769FF');
      const progressText = document.createElement('span'); progressText.className = 'progress-text'; progressText.textContent = progressValue + '%';
      progress.appendChild(progressText); head.append(info, progress);
      const meta = document.createElement('div'); meta.className = 'profile-meta';
      const facts = [
        ['Profile progress', progressValue + '%'],
        ['Latest net speed', latest?.netWpm === null || latest?.netWpm === undefined ? '—' : number(latest.netWpm) + ' WPM'],
        ['Latest accuracy', latest?.accuracy === null || latest?.accuracy === undefined ? '—' : number(latest.accuracy) + '%']
      ];
      for (const [labelText, valueText] of facts) {
        const item = document.createElement('div'); item.className = 'meta-item';
        const value = document.createElement('span'); value.className = 'meta-value'; value.textContent = valueText;
        const label = document.createElement('span'); label.className = 'meta-label'; label.textContent = labelText;
        item.append(value, label); meta.appendChild(item);
      }
      const actions = document.createElement('div'); actions.className = 'profile-actions';
      const practice = document.createElement('a'); practice.className = 'btn btn-primary btn-sm';
      const examCode = exam?.code || profile.exam_code;
      practice.href = examCode ? '/passages?examCode=' + encodeURIComponent(examCode) : '/exams'; practice.textContent = 'Open passage library';
      const history = document.createElement('a'); history.className = 'btn btn-outline btn-sm';
      history.href = '/results?profileId=' + encodeURIComponent(profile.id); history.textContent = 'View results';
      actions.append(practice, history);
      card.append(head, meta, actions); grid.appendChild(card);
    }
  }

  function dateValue(value) {
    if (!value) return NaN;
    const raw = String(value).trim();
    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)
      ? raw.replace(' ', 'T') + 'Z'
      : raw;
    const timestamp = new Date(normalized).getTime();
    return Number.isFinite(timestamp) ? timestamp : NaN;
  }

  function renderActivity(results, examByCode) {
    const list = $('#activity-list');
    if (!list) return;
    list.replaceChildren();
    if (!results.length) {
      const empty = document.createElement('p'); empty.className = 'activity-empty';
      empty.textContent = 'Verified completed practice sessions will appear here.';
      list.appendChild(empty); return;
    }
    for (const result of results.slice(0, 6)) {
      const row = document.createElement('article'); row.className = 'activity-item';
      const content = document.createElement('div'); content.className = 'activity-content';
      const main = document.createElement('div'); main.className = 'activity-main';
      const exam = document.createElement('span'); exam.className = 'activity-exam';
      const code = String(result.examination_code || '').toUpperCase();
      exam.textContent = result.exam_name || examByCode.get(code)?.name || code || 'Practice';
      const passage = document.createElement('span'); passage.className = 'activity-passage';
      passage.textContent = 'Passage ' + String(result.passage_number || '—');
      main.append(exam, passage);
      const meta = document.createElement('div'); meta.className = 'activity-meta';
      const speed = document.createElement('span'); speed.className = 'activity-speed';
      speed.textContent = metric(result.net_wpm) === null ? 'Speed unavailable' : metric(result.net_wpm) + ' WPM';
      const accuracy = document.createElement('span'); accuracy.className = 'activity-accuracy';
      accuracy.textContent = result.accuracy === null || result.accuracy === undefined || !Number.isFinite(Number(result.accuracy))
        ? 'Accuracy unavailable'
        : Number(result.accuracy).toFixed(1) + '% accuracy';
      if (result.historical_integrity === 'verified') {
        meta.append(speed, accuracy);
      } else {
        const legacy = document.createElement('span'); legacy.className = 'activity-integrity';
        legacy.textContent = 'Historical score not revalidated';
        meta.appendChild(legacy);
      }
      content.append(main, meta);
      const timestamp = dateValue(result.created_at);
      const time = document.createElement('time'); time.className = 'activity-time';
      if (Number.isFinite(timestamp)) {
        time.dateTime = new Date(timestamp).toISOString();
        time.textContent = new Date(timestamp).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      } else {
        time.textContent = 'Date unavailable';
      }
      if (result.id) {
        const report = document.createElement('a');
        report.className = 'activity-report-link';
        report.href = '/results/' + encodeURIComponent(result.id);
        report.textContent = 'View report';
        row.append(content, time, report);
      } else {
        row.append(content, time);
      }
      list.appendChild(row);
    }
  }

  function getChartCanvas(containerId) {
    const container = $('#' + containerId);
    if (!container) return null;
    if (container.tagName === 'CANVAS') return container;
    let canvas = container.querySelector('canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', containerId.replace(/-/g, ' ') + ' chart');
      canvas.style.display = 'block';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      container.replaceChildren(canvas);
    }
    return canvas;
  }

  function getChartContext(containerId) {
    const canvas = getChartCanvas(containerId);
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    try { return canvas.getContext('2d'); } catch { return null; }
  }

  function drawLine(canvasId, values, unit) {
    const canvas = getChartCanvas(canvasId);
    const ctx = getChartContext(canvasId);
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(260, Math.round(rect.width || canvas.clientWidth || 260));
    const height = Math.max(170, Math.round(rect.height || canvas.clientHeight || 170));
    const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const finiteValues = values.filter(value => Number.isFinite(value));
    if (finiteValues.length < 2) {
      ctx.fillStyle = '#64748b'; ctx.font = '13px IBM Plex Sans'; ctx.textAlign = 'center';
      ctx.fillText(finiteValues.length ? 'One verified test with this metric in this period' : 'No verified metric data in this period', width / 2, height / 2);
      return;
    }
    const min = Math.min(...finiteValues), max = Math.max(...finiteValues), range = Math.max(1, max - min), pad = 30;
    ctx.strokeStyle = '#e7edf5';
    for (let index = 0; index <= 4; index += 1) {
      const y = pad + (height - pad * 2) * index / 4;
      ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(width - pad, y); ctx.stroke();
    }
    ctx.strokeStyle = '#1769FF'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    let segmentOpen = false;
    values.forEach((value, index) => {
      if (!Number.isFinite(value)) {
        segmentOpen = false;
        return;
      }
      const x = pad + (width - pad * 2) * index / Math.max(1, values.length - 1);
      const y = height - pad - (value - min) / range * (height - pad * 2);
      if (!segmentOpen) ctx.beginPath();
      if (!segmentOpen) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      ctx.stroke();
      segmentOpen = true;
    });
    ctx.fillStyle = '#66758B'; ctx.font = '10px IBM Plex Sans'; ctx.textAlign = 'center';
    ctx.fillText('Verified results · ' + unit, width / 2, height - 7);
  }

  function filterResultsForPeriod(results, period) {
    const days = ({ week: 7, month: 30, quarter: 90, year: 365 })[period] || 30;
    const cutoff = Date.now() - days * 86400000;
    return results.filter(result => {
      const timestamp = dateValue(result.created_at);
      return Number.isFinite(timestamp) && timestamp >= cutoff && timestamp <= Date.now() + 300000;
    }).sort((a, b) => dateValue(a.created_at) - dateValue(b.created_at));
  }

  function renderDashboardCharts(results, period) {
    const scoped = filterResultsForPeriod(results, period);
    drawLine('speed-chart', scoped.map(result => metric(result.net_wpm)), 'net WPM');
    drawLine('accuracy-chart', scoped.map(result => metric(result.accuracy)), 'accuracy %');
  }

  function renderMistakeBreakdown(results) {
    const legend = $('#error-legend');
    const canvas = getChartCanvas('error-chart');
    const ctx = getChartContext('error-chart');
    if (!canvas || !ctx) return;
    const categories = [
      ['Full mistakes', 'full_mistakes'],
      ['Half mistakes', 'half_mistakes'],
      ['Wrong words', 'wrong_words'],
      ['Omitted words', 'omitted_words']
    ];
    const totals = categories.map(([label, key]) => ({
      label,
      value: results.reduce((sum, result) => sum + (result[key] == null ? 0 : Math.max(0, number(result[key]))), 0),
      available: results.some(result => result[key] !== null && result[key] !== undefined)
    })).filter(item => item.available);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(220, Math.round(rect.width || canvas.clientWidth || 220));
    const height = Math.max(160, Math.round(rect.height || canvas.clientHeight || 160));
    const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, width, height);
    if (!totals.length) {
      if (legend) legend.textContent = 'Detailed mistake categories are not available for these saved attempts yet.';
      ctx.fillStyle = '#66758B'; ctx.font = '12px IBM Plex Sans'; ctx.textAlign = 'center';
      ctx.fillText('No detailed mistake data available', width / 2, height / 2);
      return;
    }
    if (legend) legend.textContent = totals.map(item => item.label + ': ' + item.value).join(' · ');
    const max = Math.max(1, ...totals.map(item => item.value));
    const rowHeight = Math.min(42, (height - 24) / totals.length);
    totals.forEach((item, index) => {
      const y = 12 + index * rowHeight;
      ctx.fillStyle = '#42536b'; ctx.font = '11px IBM Plex Sans'; ctx.textAlign = 'left';
      ctx.fillText(item.label, 4, y + 12);
      const barX = Math.min(112, Math.max(88, width * .38));
      const barWidth = Math.max(8, width - barX - 36);
      ctx.fillStyle = '#e8eef7'; ctx.fillRect(barX, y + 3, barWidth, 12);
      ctx.fillStyle = '#1769FF'; ctx.fillRect(barX, y + 3, barWidth * item.value / max, 12);
      ctx.fillStyle = '#17243B'; ctx.textAlign = 'right';
      ctx.fillText(String(item.value), width - 4, y + 13);
    });
  }

  function buildWeeklyActivity(results) {
    const now = new Date();
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - index));
      const key = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
      return { key, label: date.toLocaleDateString('en-IN', { weekday: 'short' }), count: 0 };
    });
    const buckets = new Map(days.map(day => [day.key, day]));
    results.forEach(result => {
      const timestamp = dateValue(result.created_at);
      if (!Number.isFinite(timestamp)) return;
      const date = new Date(timestamp);
      const key = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
      const bucket = buckets.get(key);
      if (bucket) bucket.count += 1;
    });
    return days;
  }

  function renderWeekly(days) {
    const canvas = getChartCanvas('weekly-chart');
    const ctx = getChartContext('weekly-chart');
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(260, Math.round(rect.width || canvas.clientWidth || 260));
    const height = Math.max(160, Math.round(rect.height || canvas.clientHeight || 160));
    const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, width, height);
    if (!days.length || days.every(day => day.count === 0)) {
      ctx.fillStyle = '#66758B'; ctx.font = '12px IBM Plex Sans'; ctx.textAlign = 'center';
      ctx.fillText('No verified tests in the last 7 days', width / 2, height / 2);
      return;
    }
    const max = Math.max(1, ...days.map(day => day.count)), pad = 22, gap = 10;
    const barWidth = Math.max(8, (width - pad * 2 - gap * 6) / 7);
    days.forEach((day, index) => {
      const barHeight = day.count / max * (height - pad * 2);
      const x = pad + index * (barWidth + gap), y = height - pad - barHeight;
      ctx.fillStyle = '#1769FF'; ctx.fillRect(x, y, barWidth, barHeight);
      ctx.fillStyle = '#66758B'; ctx.font = '10px IBM Plex Sans'; ctx.textAlign = 'center';
      ctx.fillText(day.label, x + barWidth / 2, height - 6);
    });
  }

  const dashboardSidebar=$('#sidebar'),dashboardOverlay=$('#sidebar-overlay'),mobileMenu=$('#mobile-menu-btn');
  const dashboardFocusable='a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  const isDashboardSidebarOpen=()=>Boolean(dashboardSidebar?.classList.contains('open'));
  const syncDashboardSidebarAccessibility=()=>{
    if(!dashboardSidebar)return;
    if(window.matchMedia?.('(max-width:1024px)').matches){
      const hidden=!isDashboardSidebarOpen();dashboardSidebar.inert=hidden;dashboardSidebar.setAttribute('aria-hidden',String(hidden));
    }else{dashboardSidebar.inert=false;dashboardSidebar.setAttribute('aria-hidden','false');}
  };
  const closeSidebar=(restoreFocus=true)=>{
    const wasOpen=isDashboardSidebarOpen();
    dashboardSidebar?.classList.remove('open');
    dashboardOverlay?.classList.remove('open');
    mobileMenu?.setAttribute('aria-expanded','false');
    mobileMenu?.setAttribute('aria-label','Open menu');
    document.body.style.overflow='';
    syncDashboardSidebarAccessibility();
    if(wasOpen&&restoreFocus)mobileMenu?.focus();
  };
  const openSidebar=()=>{
    if(!dashboardSidebar)return;
    dashboardSidebar.classList.add('open');
    dashboardOverlay?.classList.add('open');
    syncDashboardSidebarAccessibility();
    mobileMenu?.setAttribute('aria-expanded','true');
    mobileMenu?.setAttribute('aria-label','Close menu');
    document.body.style.overflow='hidden';
    dashboardSidebar.querySelector(dashboardFocusable)?.focus();
  };
  mobileMenu?.setAttribute('aria-controls','sidebar');
  syncDashboardSidebarAccessibility();
  const handleDashboardSidebarResize=()=>{
    if(!window.matchMedia?.('(max-width:1024px)').matches&&isDashboardSidebarOpen())closeSidebar(false);
    else syncDashboardSidebarAccessibility();
  };
  window.addEventListener('resize',handleDashboardSidebarResize,{passive:true});
  mobileMenu?.addEventListener('click',()=>isDashboardSidebarOpen()?closeSidebar():openSidebar());
  dashboardOverlay?.addEventListener('click',()=>closeSidebar());
  dashboardSidebar?.querySelectorAll('.sidebar-nav a').forEach(link=>link.addEventListener('click',()=>closeSidebar(false)));
  $('#sidebar-toggle')?.addEventListener('click',()=>{
    const collapsed=$('#sidebar')?.classList.toggle('collapsed');
    $('#sidebar-toggle')?.setAttribute('aria-expanded',String(!collapsed));
    $('#sidebar-toggle')?.setAttribute('aria-label',collapsed?'Expand sidebar':'Collapse sidebar');
    $('.dashboard-main')?.classList.toggle('sidebar-collapsed',Boolean(collapsed));
  });

  let dropdownOpen=false;
  const trigger=$('.user-trigger');
  const dropdown=$('.user-dropdown-topbar .dropdown-menu');
  trigger?.addEventListener('click',event=>{
    event.stopPropagation();dropdownOpen=!dropdownOpen;
    if(dropdown)dropdown.style.display=dropdownOpen?'block':'none';
    trigger.setAttribute('aria-expanded',String(dropdownOpen));
  });
  document.addEventListener('click',event=>{
    if(dropdownOpen&&!trigger?.contains(event.target)&&!dropdown?.contains(event.target)){
      dropdownOpen=false;if(dropdown)dropdown.style.display='none';trigger?.setAttribute('aria-expanded','false');
    }
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'){
      if(dropdownOpen){dropdownOpen=false;if(dropdown)dropdown.style.display='none';trigger?.setAttribute('aria-expanded','false');trigger?.focus();}
      if(isDashboardSidebarOpen()){event.preventDefault();closeSidebar();}
      return;
    }
    if(event.key!=='Tab'||!isDashboardSidebarOpen()||!dashboardSidebar)return;
    const focusable=[...dashboardSidebar.querySelectorAll(dashboardFocusable)].filter(node=>node.getClientRects().length);
    if(!focusable.length){event.preventDefault();return;}
    const first=focusable[0],last=focusable[focusable.length-1];
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  });
  document.querySelectorAll('.btn-logout, #sidebar-logout').forEach(button=>button.addEventListener('click',async()=>{
    if(button.disabled)return;
    button.disabled=true;
    const label=button.querySelector('span');
    if(label)label.textContent='Signing out…';
    try {
      await Promise.race([
        fetch('/api/auth/logout',{method:'POST',headers:{Authorization:'Bearer '+token,Accept:'application/json'},keepalive:true}),
        new Promise(resolve=>setTimeout(resolve,1200))
      ]);
    } catch {}
    clearSession();
    location.assign('/login');
  }));

  const dashboardSearches = [...document.querySelectorAll('.topbar-search input, #dashboard-search-mobile')];
  dashboardSearches.forEach(dashboardSearch => {
    dashboardSearch.addEventListener('input', () => {
      const query = dashboardSearch.value.trim().toLocaleLowerCase();
      const items = [...document.querySelectorAll('#profiles-grid .profile-card, #activity-list .activity-item')];
      const matches = items.filter(item => {
        const visible = !query || item.textContent.toLocaleLowerCase().includes(query);
        item.hidden = !visible;
        return visible;
      }).length;
      const searchStatus = dashboardSearch.parentElement?.querySelector('[aria-live="polite"]');
      if (searchStatus) {
        searchStatus.hidden = !query;
        searchStatus.textContent = query
          ? (matches ? matches + ' matching dashboard items.' : 'No matching profiles or recent activity.')
          : '';
      }
      dashboardSearches.filter(input => input !== dashboardSearch).forEach(input => {
        if (input.value !== dashboardSearch.value) input.value = dashboardSearch.value;
      });
    });
  });

  $('#chart-period')?.addEventListener('change', event => {
    dashboardChartPeriod = event.target.value;
    renderDashboardCharts(dashboardVerifiedResults, dashboardChartPeriod);
  });

  let chartResizeFrame = 0;
  const redrawDashboardCharts = () => {
    if (chartResizeFrame) cancelAnimationFrame(chartResizeFrame);
    chartResizeFrame = requestAnimationFrame(() => {
      renderDashboardCharts(dashboardVerifiedResults, dashboardChartPeriod);
      renderMistakeBreakdown(dashboardVerifiedResults);
      renderWeekly(buildWeeklyActivity(dashboardVerifiedResults));
      chartResizeFrame = 0;
    });
  };
  if (typeof ResizeObserver !== 'undefined') {
    chartResizeObserver = new ResizeObserver(redrawDashboardCharts);
    document.querySelectorAll('.chart-container').forEach(container => chartResizeObserver.observe(container));
  } else {
    window.addEventListener('resize', redrawDashboardCharts, { passive: true });
  }

  if(!notice && $('.dashboard-content')){
    const node=document.createElement('div');node.id='dashboard-data-notice';node.className='dashboard-data-notice';node.hidden=true;
    $('.dashboard-content').prepend(node);
    notice = node;
  }
  loadDashboard();
})();

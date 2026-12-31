(() => {
'use strict';

const $ = selector => document.querySelector(selector);
const token = (() => {
  try { return localStorage.getItem('tsz_auth_token'); } catch { return null; }
})();

const api = async url => {
  const response = await fetch(url, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Unable to load analytics.');
  return data;
};

const metric = value => value === null || value === undefined || value === ''
  ? null
  : (Number.isFinite(Number(value)) ? Number(value) : null);

function dateValue(value) {
  if (value === null || value === undefined || value === '') return NaN;
  const raw = String(value).trim();
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)
    ? raw.replace(' ', 'T') + 'Z'
    : raw;
  const timestamp = new Date(normalized).getTime();
  return Number.isFinite(timestamp) ? timestamp : NaN;
}

function canvasContext(id, height) {
  const canvas = $('#' + id);
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const width = Math.max(280, canvas.clientWidth || 280);
  const pixelRatio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  canvas.style.height = height + 'px';
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, width, height);
  return { canvas, context, width, height };
}

function drawLine(id, values, color, unit) {
  const chart = canvasContext(id, 210);
  if (!chart) return;
  const { context: ctx, width, height } = chart;
  const valid = values.filter(value => value !== null && Number.isFinite(value));
  const pad = { x: 30, y: 24 };

  if (valid.length < 2) {
    ctx.fillStyle = '#718096';
    ctx.font = '13px IBM Plex Sans';
    ctx.textAlign = 'center';
    ctx.fillText(
      valid.length ? 'One valid data point; add more to see a trend' : 'No verified metric data yet',
      width / 2,
      height / 2
    );
    if (valid.length === 1) {
      const index = values.findIndex(value => value !== null && Number.isFinite(value));
      const x = pad.x + (width - pad.x * 2) * index / Math.max(1, values.length - 1);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, height / 2 + 18, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const range = Math.max(1, max - min);
  ctx.strokeStyle = '#e6edf5';
  ctx.lineWidth = 1;
  for (let index = 0; index <= 4; index += 1) {
    const y = pad.y + (height - pad.y * 2) * index / 4;
    ctx.beginPath();
    ctx.moveTo(pad.x, y);
    ctx.lineTo(width - pad.x, y);
    ctx.stroke();
  }

  // Missing metrics stay as gaps. They must never be converted into zero-speed
  // or zero-accuracy observations, which would distort a candidate's trend.
  let segmentOpen = false;
  values.forEach((value, index) => {
    if (value === null || !Number.isFinite(value)) {
      segmentOpen = false;
      return;
    }
    const x = pad.x + (width - pad.x * 2) * index / Math.max(1, values.length - 1);
    const y = height - pad.y - (value - min) / range * (height - pad.y * 2);
    if (!segmentOpen) ctx.beginPath();
    if (!segmentOpen) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    segmentOpen = true;
  });

  ctx.fillStyle = '#718096';
  ctx.font = '10px IBM Plex Sans';
  ctx.textAlign = 'center';
  ctx.fillText('Recorded ' + unit.toLowerCase(), width / 2, height - 5);
}

function drawBars(id, buckets) {
  const chart = canvasContext(id, 180);
  if (!chart) return;
  const { context: ctx, width, height } = chart;
  if (!buckets.some(item => item.count > 0)) {
    ctx.fillStyle = '#718096';
    ctx.font = '13px IBM Plex Sans';
    ctx.textAlign = 'center';
    ctx.fillText('No attempts recorded in the last 6 weeks', width / 2, height / 2);
    return;
  }

  const max = Math.max(1, ...buckets.map(item => item.count));
  const pad = 26;
  const gap = 14;
  const barWidth = (width - pad * 2 - gap * (buckets.length - 1)) / buckets.length;
  buckets.forEach((item, index) => {
    const x = pad + index * (barWidth + gap);
    const barHeight = item.count / max * (height - pad * 2);
    const y = height - pad - barHeight;
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, barWidth, barHeight, 5);
    else ctx.rect(x, y, barWidth, barHeight);
    ctx.fill();
    ctx.fillStyle = '#65778f';
    ctx.font = '10px IBM Plex Sans';
    ctx.textAlign = 'center';
    ctx.fillText(item.label, x + barWidth / 2, height - 7);
    if (item.count) {
      ctx.fillStyle = '#fff';
      ctx.font = '600 10px IBM Plex Sans';
      ctx.fillText(String(item.count), x + barWidth / 2, y + 14);
    }
  });
}

async function fetchAllResults(url) {
  const results = [];
  let cursor = null;
  for (let page = 0; page < 1000; page += 1) {
    const pageUrl = new URL(url, location.origin);
    pageUrl.searchParams.set('limit', '250');
    if (cursor) pageUrl.searchParams.set('cursor', cursor);
    const data = await api(pageUrl.pathname + pageUrl.search);
    results.push(...(data.results || []));
    if (!data.hasMore) return results;
    if (!data.nextCursor || data.nextCursor === cursor) {
      throw new Error('Result history pagination returned an invalid cursor.');
    }
    cursor = data.nextCursor;
  }
  throw new Error('Result history is too large to load safely. Narrow the examination filter and try again.');
}

function buildWeeklyBuckets(verified) {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const buckets = Array.from({ length: 6 }, (_, index) => {
    const start = new Date(now);
    start.setDate(start.getDate() - (5 - index) * 7 - 6);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    return {
      start: start.getTime(),
      end: end.getTime(),
      count: 0,
      label: start.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
    };
  });
  verified.forEach(result => {
    const timestamp = dateValue(result.created_at);
    if (!Number.isFinite(timestamp)) return;
    const bucket = buckets.find(item => timestamp >= item.start && timestamp < item.end);
    if (bucket) bucket.count += 1;
  });
  return buckets;
}

let verifiedResults = [];

function renderCharts() {
  drawLine('speed-chart', verifiedResults.slice(-250).map(result => metric(result.net_wpm)), '#2563eb', 'Net WPM');
  drawLine('accuracy-chart', verifiedResults.slice(-250).map(result => metric(result.accuracy)), '#16845b', 'Accuracy');
  drawBars('weekly-chart', buildWeeklyBuckets(verifiedResults));
}

async function init() {
  if (!token) {
    location.replace('/login?redirect=' + encodeURIComponent('/analytics'));
    return;
  }

  const records = await fetchAllResults('/api/results');
  records.sort((left, right) => dateValue(left.created_at) - dateValue(right.created_at));
  verifiedResults = records.filter(result => result.historical_integrity === 'verified');

  const speeds = verifiedResults.map(result => metric(result.net_wpm)).filter(value => value !== null);
  const accuracies = verifiedResults.map(result => metric(result.accuracy)).filter(value => value !== null);
  const average = values => values.length
    ? values.reduce((total, value) => total + value, 0) / values.length
    : null;
  const speedAverage = average(speeds);
  const accuracyAverage = average(accuracies);

  $('#analytics-average-speed').textContent = speedAverage === null ? '—' : speedAverage.toFixed(1) + ' WPM';
  $('#analytics-best-speed').textContent = speeds.length ? Math.max(...speeds) + ' WPM' : '—';
  $('#analytics-average-accuracy').textContent = accuracyAverage === null ? '—' : accuracyAverage.toFixed(1) + '%';
  $('#speed-count').textContent = verifiedResults.length + ' verified attempts';
  $('#accuracy-count').textContent = verifiedResults.length + ' verified attempts';
  $('#speed-chart-note').textContent = 'Latest ' + Math.min(verifiedResults.length, 250) + ' verified attempts shown; attempts without a net-speed value are left blank.';
  $('#accuracy-chart-note').textContent = 'Latest ' + Math.min(verifiedResults.length, 250) + ' verified attempts shown; missing accuracy values are left blank and excluded from averages.';
  renderCharts();

  // The result-analysis endpoint reconstructs diagnostics from each saved
  // reference/transcript pair. Limit this to five recent linked attempts so
  // analytics remains lightweight and legacy rows remain safely excluded.
  const recentLinked = verifiedResults.slice().reverse()
    .filter(result => Number(result.practice_session_id) > 0)
    .slice(0, 5);
  const grid = $('#error-analysis-grid');
  const count = $('#error-analysis-count');
  const note = $('#error-analysis-note');
  grid.replaceChildren();

  if (!recentLinked.length) {
    count.textContent = 'No linked attempts';
    note.textContent = 'Complete a typing test to build an error-pattern analysis. Older results without a saved transcript are not included.';
    const empty = document.createElement('p');
    empty.className = 'student-muted';
    empty.textContent = 'No saved typing transcripts are available yet.';
    grid.append(empty);
    return;
  }

  const settled = await Promise.allSettled(recentLinked.map(async result => {
    const payload = await api('/api/results/' + encodeURIComponent(result.id) + '/analysis');
    return payload.analysis;
  }));
  const totals = {
    fullMistakes: 0,
    halfMistakes: 0,
    substitutions: 0,
    omissions: 0,
    extraWords: 0,
    capitalizationErrors: 0,
    punctuationErrors: 0,
    spacingErrors: 0,
    paragraphBreakErrors: 0,
    tabErrors: 0
  };
  let analysed = 0;
  for (const item of settled) {
    if (item.status !== 'fulfilled' || !item.value) continue;
    const analysis = item.value;
    const summary = analysis.summary || {};
    const words = analysis.wordStats || {};
    for (const key of Object.keys(totals)) {
      const value = key === 'fullMistakes' || key === 'halfMistakes' ? summary[key] : words[key];
      totals[key] += Number(value) || 0;
    }
    analysed += 1;
  }

  count.textContent = analysed + ' of ' + recentLinked.length + ' attempts analysed';
  note.textContent = 'Diagnostic totals from the ' + analysed + ' most recent saved attempts with a linked transcript. Full/half classifications help explain mistakes; official net speed and qualification continue to use each examination profile’s configured rules.';
  const labels = [
    ['Full mistakes', totals.fullMistakes],
    ['Half mistakes', totals.halfMistakes],
    ['Wrong-word substitutions', totals.substitutions],
    ['Omitted words', totals.omissions],
    ['Extra words', totals.extraWords],
    ['Capitalization differences', totals.capitalizationErrors],
    ['Punctuation differences', totals.punctuationErrors],
    ['Spacing errors', totals.spacingErrors],
    ['Paragraph-break errors', totals.paragraphBreakErrors],
    ['Tab errors', totals.tabErrors]
  ];
  labels.forEach(([label, value]) => {
    const card = document.createElement('article');
    card.className = 'student-card error-analysis-card';
    const title = document.createElement('span');
    title.className = 'error-analysis-label';
    title.textContent = label;
    const amount = document.createElement('strong');
    amount.textContent = Number(value).toLocaleString('en-IN');
    card.append(title, amount);
    grid.append(card);
  });
  if (!analysed) {
    const empty = document.createElement('p');
    empty.className = 'student-muted';
    empty.textContent = 'Detailed error analysis is not available for these attempts.';
    grid.append(empty);
  }
}

init().catch(error => {
  const notice = $('#student-notice');
  if (notice) {
    notice.hidden = false;
    notice.dataset.kind = 'error';
    notice.textContent = error?.message || 'Unable to load analytics.';
  }
});

window.addEventListener('resize', () => {
  if (verifiedResults.length) renderCharts();
}, { passive: true });

})();

(() => {
'use strict';
const $ = (selector) => document.querySelector(selector);
const token = (() => { try { return localStorage.getItem('tsz_admin_auth_token'); } catch { return null; } })();
const events = [];
const maxEvents = 50;
const safePath = (value) => {
  try {
    const url = new URL(value, location.origin);
    return url.origin === location.origin ? url.pathname : url.origin;
  } catch { return 'unknown request'; }
};
function record(kind, detail) {
  events.unshift({ kind, detail: String(detail || 'Unknown error').slice(0, 500), at: new Date().toLocaleTimeString() });
  if (events.length > maxEvents) events.length = maxEvents;
  renderEvents();
}
function renderEvents() {
  const target = $('#diag-events');
  target.replaceChildren();
  if (!events.length) {
    const empty = document.createElement('div');
    empty.className = 'diag-empty';
    empty.textContent = 'No browser errors recorded in this page session.';
    target.append(empty);
    return;
  }
  for (const event of events) {
    const row = document.createElement('div');
    row.className = 'diag-event';
    const strong = document.createElement('strong');
    strong.textContent = event.kind + ' · ' + event.at + ' — ';
    row.append(strong, document.createTextNode(event.detail));
    target.append(row);
  }
}
window.addEventListener('error', (event) => {
  record('JavaScript error', (event.message || 'Script error') + (event.filename ? ' · ' + safePath(event.filename) : '') + (event.lineno ? ':' + event.lineno : ''));
});
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  record('Unhandled promise rejection', reason?.message || String(reason || 'Promise rejected'));
});
const nativeFetch = window.fetch.bind(window);
window.fetch = async (...args) => {
  const path = safePath(typeof args[0] === 'string' ? args[0] : args[0]?.url || '');
  try {
    const response = await nativeFetch(...args);
    if (!response.ok) record('HTTP request failed', path + ' returned ' + response.status);
    return response;
  } catch (error) {
    record('Network request failed', path + ' · ' + (error?.message || 'Network error'));
    throw error;
  }
};
function renderChecks(checks) {
  const target = $('#diag-checks');
  target.replaceChildren();
  for (const check of checks || []) {
    const row = document.createElement('div');
    row.className = 'diag-check';
    const detail = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = check.name;
    const description = document.createElement('small');
    description.textContent = check.detail;
    detail.append(title, description);
    const state = document.createElement('span');
    state.className = 'diag-state';
    state.dataset.status = check.status;
    state.textContent = check.status;
    row.append(detail, state);
    target.append(row);
  }
}
async function load() {
  const button = $('#diag-refresh');
  button.disabled = true;
  $('#diag-message').textContent = 'Running read-only server checks…';
  try {
    const response = await nativeFetch('/api/admin/diagnostics', {
      cache: 'no-store',
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Diagnostics request failed with HTTP ' + response.status);
    const summary = data.summary || {};
    $('#diag-status').textContent = String(data.status || 'unknown').toUpperCase();
    $('#diag-passed').textContent = String(summary.passed ?? 0);
    $('#diag-warnings').textContent = String(summary.warnings ?? 0);
    $('#diag-failed').textContent = String(summary.failed ?? 0);
    const checked=new Date(data.checkedAt); $('#diag-checked-at').textContent = 'Last checked: ' + (Number.isNaN(checked.getTime()) ? 'Unavailable' : checked.toLocaleString('en-IN'));
    $('#diag-message').textContent = summary.failed ? 'Some system checks need attention.' : summary.warnings ? 'System checks completed with warnings.' : 'All server-side checks passed.';
    renderChecks(data.checks);
  } catch (error) {
    $('#diag-status').textContent = 'UNAVAILABLE';
    $('#diag-message').textContent = error?.message || 'Unable to retrieve diagnostics.';
    record('Diagnostics unavailable', error?.message || 'Unable to retrieve diagnostics.');
  } finally {
    button.disabled = false;
  }
}
if (!token) {
  location.replace('/admin/login?redirect=' + encodeURIComponent('/admin/diagnostics'));
  return;
}
$('#diag-refresh').addEventListener('click', load);
$('#diag-clear').addEventListener('click', () => { events.length = 0; renderEvents(); });
load();
})();

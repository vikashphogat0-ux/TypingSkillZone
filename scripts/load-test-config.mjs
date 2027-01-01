const MAX_VUS = 5000;
const MAX_INTERVAL_SECONDS = 3600;
const K6_DURATION = /^\d+(?:\.\d+)?(?:ms|s|m|h)$/;

function positiveInteger(value, fallback, maximum, name) {
  const parsed = value === undefined || value === '' ? fallback : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new RangeError(`${name} must be an integer from 1 to ${maximum}.`);
  }
  return parsed;
}

function duration(value, fallback, name) {
  const parsed = value || fallback;
  if (!K6_DURATION.test(parsed) || Number.parseFloat(parsed) <= 0) {
    throw new TypeError(`${name} must be a positive k6 duration such as 30s, 5m, or 1h.`);
  }
  return parsed;
}

export function readLoadTestConfig(env = {}) {
  const rawBaseUrl = String(env.BASE_URL || '').trim();
  if (!rawBaseUrl) {
    throw new Error('Set BASE_URL explicitly. Load tests must never choose a target implicitly.');
  }

  let target;
  try {
    target = new URL(rawBaseUrl);
  } catch {
    throw new TypeError('BASE_URL must be a valid absolute URL.');
  }

  if (target.username || target.password || target.search || target.hash) {
    throw new TypeError('BASE_URL must not contain credentials, query parameters, or a fragment.');
  }

  const localTarget = ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname);
  if (target.protocol !== 'https:' && !(localTarget && target.protocol === 'http:')) {
    throw new TypeError('BASE_URL must use HTTPS except for a local test target.');
  }

  const productionTarget = target.hostname === 'typingskillzone.in'
    || target.hostname.endsWith('.typingskillzone.in');
  if (productionTarget && env.ALLOW_PRODUCTION_LOAD_TEST !== 'true') {
    throw new Error('Production load testing requires ALLOW_PRODUCTION_LOAD_TEST=true.');
  }

  return Object.freeze({
    baseUrl: target.toString().replace(/\/+$/, ''),
    vus: positiveInteger(env.VUS, 10, MAX_VUS, 'VUS'),
    requestIntervalSeconds: positiveInteger(
      env.REQUEST_INTERVAL_SECONDS,
      60,
      MAX_INTERVAL_SECONDS,
      'REQUEST_INTERVAL_SECONDS'
    ),
    rampUpDuration: duration(env.RAMP_UP_DURATION, '30s', 'RAMP_UP_DURATION'),
    holdDuration: duration(env.HOLD_DURATION || env.DURATION, '30s', 'HOLD_DURATION'),
    rampDownDuration: duration(env.RAMP_DOWN_DURATION, '30s', 'RAMP_DOWN_DURATION')
  });
}

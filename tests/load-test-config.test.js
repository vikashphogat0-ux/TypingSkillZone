import test from 'node:test';
import assert from 'node:assert/strict';
import { readLoadTestConfig } from '../scripts/load-test-config.mjs';

test('load testing requires an explicit URL and defaults to a low-rate ramped profile', () => {
  assert.throws(() => readLoadTestConfig({}), /Set BASE_URL explicitly/);
  assert.deepEqual(readLoadTestConfig({ BASE_URL: 'http://127.0.0.1:8787/' }), {
    baseUrl: 'http://127.0.0.1:8787',
    vus: 10,
    requestIntervalSeconds: 60,
    rampUpDuration: '30s',
    holdDuration: '30s',
    rampDownDuration: '30s'
  });
});

test('production load tests require an explicit opt-in and secure target URL', () => {
  assert.throws(
    () => readLoadTestConfig({ BASE_URL: 'https://typingskillzone.in' }),
    /ALLOW_PRODUCTION_LOAD_TEST=true/
  );
  assert.equal(readLoadTestConfig({
    BASE_URL: 'https://typingskillzone.in',
    ALLOW_PRODUCTION_LOAD_TEST: 'true'
  }).baseUrl, 'https://typingskillzone.in');
  assert.throws(() => readLoadTestConfig({ BASE_URL: 'http://staging.example.test' }), /must use HTTPS/);
  assert.throws(() => readLoadTestConfig({ BASE_URL: 'https://user:pass@example.test' }), /must not contain credentials/);
});

test('load test concurrency, interval, and ramp durations are bounded and validated', () => {
  assert.equal(readLoadTestConfig({
    BASE_URL: 'https://staging.example.test',
    VUS: '5000',
    REQUEST_INTERVAL_SECONDS: '60',
    RAMP_UP_DURATION: '15m',
    HOLD_DURATION: '30m',
    RAMP_DOWN_DURATION: '15m'
  }).vus, 5000);
  assert.throws(() => readLoadTestConfig({ BASE_URL: 'https://staging.example.test', VUS: '5001' }), /VUS must be/);
  assert.throws(() => readLoadTestConfig({ BASE_URL: 'https://staging.example.test', REQUEST_INTERVAL_SECONDS: '0' }), /REQUEST_INTERVAL_SECONDS must be/);
  assert.throws(() => readLoadTestConfig({ BASE_URL: 'https://staging.example.test', HOLD_DURATION: 'later' }), /HOLD_DURATION must be/);
  assert.throws(() => readLoadTestConfig({ BASE_URL: 'https://staging.example.test', HOLD_DURATION: '0s' }), /HOLD_DURATION must be/);
});

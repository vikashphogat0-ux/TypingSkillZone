import http from 'k6/http';
import { check, sleep } from 'k6';
import { readLoadTestConfig } from './load-test-config.mjs';

const config = readLoadTestConfig(__ENV);

export const options = {
  scenarios: {
    website_readiness: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: config.rampUpDuration, target: config.vus },
        { duration: config.holdDuration, target: config.vus },
        { duration: config.rampDownDuration, target: 0 }
      ],
      gracefulRampDown: '30s'
    }
  },
  thresholds: {
    http_req_duration: [{
      threshold: 'p(95)<500',
      abortOnFail: true,
      delayAbortEval: '2m'
    }],
    http_req_failed: [{
      threshold: 'rate<0.01',
      abortOnFail: true,
      delayAbortEval: '1m'
    }]
  }
};

const endpoints = [
  { path: '/', expectedStatus: 200 },
  { path: '/exams', expectedStatus: 200 },
  { path: '/api/health', expectedStatus: 200 },
  { path: '/api/exams', expectedStatus: 200 }
];

export default function () {
  for (const endpoint of endpoints) {
    const response = http.get(`${config.baseUrl}${endpoint.path}`, {
      tags: { endpoint: endpoint.path },
      timeout: '15s'
    });
    const checks = {
      [`${endpoint.path} status is ${endpoint.expectedStatus}`]: result => result.status === endpoint.expectedStatus
    };
    if (endpoint.path === '/api/exams') {
      checks['catalogue contains all 41 active profiles'] = result => {
        try {
          return JSON.parse(result.body).exams?.length === 41;
        } catch {
          return false;
        }
      };
    }
    check(response, checks);
  }

  sleep(config.requestIntervalSeconds);
}

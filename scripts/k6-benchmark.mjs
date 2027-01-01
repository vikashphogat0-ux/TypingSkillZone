import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = (__ENV.BASE_URL || 'https://typingskillzone.in').replace(/\/+$/, '');
const VUS = Number(__ENV.VUS || 10);
const DURATION = __ENV.DURATION || '30s';

export const options = {
  vus: VUS,
  duration: DURATION,
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
  },
};

export default function () {
  const endpoints = [
    { path: '/', expectedStatus: 200 },
    { path: '/exams', expectedStatus: 200 },
    { path: '/api/exams', expectedStatus: 200 },
  ];

  for (const endpoint of endpoints) {
    const res = http.get(`${BASE_URL}${endpoint.path}`, {
      tags: { endpoint: endpoint.path },
    });
    check(res, {
      [`${endpoint.path} status is ${endpoint.expectedStatus}`]: (r) => r.status === endpoint.expectedStatus,
    });
  }

  sleep(1);
}

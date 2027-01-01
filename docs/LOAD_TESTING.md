# Load testing

The k6 benchmark exercises public route availability and the public exam catalogue. It does not create accounts, start typing sessions, or write results, so it is a read-only capacity check rather than proof of authenticated end-to-end session capacity.

Set the target explicitly. The runner ramps traffic gradually, checks the API returns all 41 approved profiles, paces each virtual user by 60 seconds by default, and aborts after sustained latency or error-threshold breaches.

```sh
BASE_URL=https://staging.example.test \
VUS=5000 \
RAMP_UP_DURATION=15m \
HOLD_DURATION=30m \
RAMP_DOWN_DURATION=15m \
REQUEST_INTERVAL_SECONDS=60 \
npm run loadtest
```

This profile creates up to roughly 333 requests per second while holding 5,000 virtual users (four requests per user per 60-second iteration). Use a distributed k6 runner for this scale; a single small VM is not a reliable generator. Confirm Cloudflare Worker and D1 quotas, dashboards, alerts, and an operator abort procedure before running.

Production targets are rejected unless `ALLOW_PRODUCTION_LOAD_TEST=true` is explicitly set. Do not use that override without an approved test window and an operator monitoring the production dashboards. A production test may affect real users and incur platform usage.

# Isolated staging validation

This branch is used to validate the current remediation candidate on the isolated Cloudflare staging Worker and staging D1 database. The staging workflow checks the homepage, `/api/health`, and `/api/exams` after deployment. It must never bind the production D1 database, production secrets, custom production domain, or scheduled production triggers.

Email delivery is intentionally disabled in this staging run. Registration, verification-email delivery, payment checkout, and authenticated student workflows require separate test credentials and controlled end-to-end testing before production promotion.

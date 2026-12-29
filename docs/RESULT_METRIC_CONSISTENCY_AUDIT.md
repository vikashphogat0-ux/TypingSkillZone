# Persisted result metric consistency audit

This release adds a deterministic comparison between reconstructed typing-attempt
scores and the values persisted when the attempt was submitted.

## Comparisons

- Persisted gross WPM, elapsed time, and qualification are checked independently.
- Typed keystrokes, the session qualification, and the error-analysis-enabled flag are checked when recorded in
  the session's `input_metrics` telemetry.
- When error analysis was performed, available persisted scoring telemetry is also
  checked, including net WPM, accuracy, error totals, raw and ignored errors,
  mistake breakdowns, penalty strokes, marks, deductions, and qualification gates.
- An insufficient attempt still checks the base attempt metrics but does not compare
  error-derived fields that were not evaluated.
- Legacy rows without optional telemetry remain comparable on fields they actually
  contain; absent historical fields are not treated as mismatches.

Numeric values use a 0.01 tolerance to account for persisted decimal precision.
The audit returns a consistency status, mismatched fields, and the exact list of
fields checked. It does not modify historical result rows or recalculate stored
results in place.

## Verification

Regression coverage includes matching AHC marks and deductions, persisted scoring
drift, insufficient attempts, legacy rows with missing telemetry, and keystroke
or qualification mismatches. The full CI pipeline also runs the complete D1
migration chain, catalogue and asset checks, all-page audit, parser and regression
suite, and Chromium browser smoke tests.

Production promotion is gated by the standard CI-triggered deployment workflow.
The existing Cloudflare D1 binding and production data remain unchanged by this
result-consistency audit.

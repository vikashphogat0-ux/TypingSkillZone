import { getAiimsCreProfile } from './aiims-cre-config.js';
import { getAhcTypingProfile } from './ahc-typing-config.js';
import { getDelhiPoliceHcmProfile } from './delhi-police-hcm-config.js';
import { getDelhiPoliceAwotpoProfile } from './delhi-police-awotpo-config.js';
import { getNativeExamProfile } from './native-exam-profiles.js';
import { getUpPoliceTypingProfile } from './up-police-typing-config.js';

function readObject(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value !== 'string') return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Resolve server-side duration and early-completion policy from the active
 * examination profile. Free practice is deliberately not time-gated.
 */
export function resolveTimedSessionPolicy({ exam = {}, attemptMode = 'exam' } = {}) {
  const requestedMode = String(attemptMode).toLowerCase();
  const native = getNativeExamProfile(exam);
  // practiceOnly controls the qualification label, not whether the profile is timed.
  const practice = requestedMode === 'practice';
  const mock = requestedMode === 'mock' && !practice;
  const stored = readObject(exam.profile_configuration ?? exam.exam_profile_configuration);
  const timed = readObject(stored.timed_practice);
  const aiims = getAiimsCreProfile(exam);
  const ahc = getAhcTypingProfile(exam);
  const hcm = getDelhiPoliceHcmProfile(exam);
  const awotpo = getDelhiPoliceAwotpoProfile(exam);
  const upPolice = getUpPoliceTypingProfile(exam);

  const configuredDuration = mock && native?.mockDurationSeconds
    ? native.mockDurationSeconds
    : native?.durationSeconds
    ?? aiims?.durationSeconds
    ?? ahc?.durationSeconds
    ?? hcm?.durationSeconds
    ?? awotpo?.durationSeconds
    ?? upPolice?.durationSeconds
    ?? timed.durationSeconds
    ?? exam.duration_seconds
    ?? (Number(exam.duration_minutes) > 0 ? Number(exam.duration_minutes) * 60 : null);
  const durationSeconds = configuredDuration == null ? null : Number(configuredDuration);

  if (!practice && (!Number.isFinite(durationSeconds) || durationSeconds <= 0)) {
    throw new RangeError('Timed examination profile must define a positive duration.');
  }

  const explicitEarlySubmit = [
    timed.allowEarlySubmission,
    stored.allowEarlySubmission,
    stored.allow_early_submission
  ].find(value => typeof value === 'boolean');

  return Object.freeze({
    attemptMode: practice ? 'practice' : String(attemptMode),
    isTimed: !practice,
    durationSeconds: practice ? null : durationSeconds,
    allowEarlySubmission: practice || (explicitEarlySubmit ?? ahc?.allowEarlySubmission) === true,
    earlySubmissionPolicy: practice ? 'practice-unrestricted'
      : explicitEarlySubmit === true || (explicitEarlySubmit === undefined && ahc?.allowEarlySubmission === true)
        ? 'profile-explicitly-allowed' : 'blocked-by-default'
  });
}

/**
 * Validate a completion attempt against server timestamps. Pass ISO timestamps
 * or epoch-millisecond numbers; never pass a client-reported elapsed duration.
 */
export function evaluateTimedSessionCompletion({
  startedAt,
  now = Date.now(),
  durationSeconds,
  allowEarlySubmission = false,
  attemptMode = 'exam'
} = {}) {
  if (String(attemptMode).toLowerCase() === 'practice') {
    return { allowed: true, reason: 'practice-unrestricted', elapsedSeconds: null, remainingSeconds: 0 };
  }

  const startMs = typeof startedAt === 'number' ? startedAt : Date.parse(startedAt);
  const nowMs = typeof now === 'number' ? now : Date.parse(now);
  const duration = Number(durationSeconds);
  if (!Number.isFinite(startMs) || !Number.isFinite(nowMs) || nowMs < startMs) {
    throw new RangeError('Valid server start and current timestamps are required.');
  }
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new RangeError('Timed examination duration must be positive.');
  }

  const elapsedSeconds = Math.floor((nowMs - startMs) / 1000);
  const remainingSeconds = Math.max(0, duration - elapsedSeconds);
  const allowed = allowEarlySubmission === true || remainingSeconds === 0;
  return {
    allowed,
    reason: allowed ? (remainingSeconds === 0 ? 'duration-expired' : 'early-submission-permitted')
      : 'early-submission-blocked',
    elapsedSeconds: Math.min(duration, elapsedSeconds),
    remainingSeconds
  };
}

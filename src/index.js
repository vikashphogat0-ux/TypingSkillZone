import { TRIAL_DAYS, FREE_DAILY_PASSAGE_LIMIT, listPublicPlans, getPlanByCode, ensureSubscriptionTables, getUserEntitlement, activateSubscription } from './plans.js';
import { createRazorpayOrder, verifyRazorpaySignature } from './razorpay.js';
import { verifyRazorpayWebhookSignature } from './razorpay.js';
import { getOrderRateLimitKey, checkAndRecordOrderRateLimit } from './razorpay-rate-limit.js';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { createDb } from './db.js';
import { authMiddleware, adminMiddleware, studentMiddleware, signJWT , verifyJWT} from './middleware/auth.js';
import { getLoginRateLimitKey, isLoginRateLimited, recordFailedLogin } from './middleware/auth-rate-limit.js';
import { analyzeTyping, evaluateTyping, countKeystrokes } from './typing-evaluator.js';
import { isCompleteRetypePass } from './retype-policy.js';
import { getAiimsCreProfile, evaluateAiimsCreTyping, applyAiimsCreQualification } from './aiims-cre-config.js';
import { getAhcTypingProfile, evaluateAhcTyping, countPassageWords } from './ahc-typing-config.js';
import { getDelhiPoliceHcmProfile, evaluateDelhiPoliceHcmTyping } from './delhi-police-hcm-config.js';
import { getUpPoliceTypingProfile, evaluateUpPoliceTyping } from './up-police-typing-config.js';
import { getDelhiPoliceAwotpoProfile, evaluateDelhiPoliceAwotpoTyping } from './delhi-police-awotpo-config.js';
import { getNativeExamProfile, isApprovedNativeExamProfileCode, evaluateNativeExamTyping } from './native-exam-profiles.js';
import { validateExamPassageRules } from './passage-validation.js';
import { getPracticeInputPolicy, getInputModeForDisplayMode } from './practice-profile-policy.js';
import { resolveTimedSessionPolicy, evaluateTimedSessionCompletion } from './timed-session-policy.js';
import { registerLegacyPageRedirects } from './legacy-page-redirects.js';
import { compareStoredAttemptMetrics } from './result-metric-consistency.js';
import { getDailyProfileFormatConfig, isHindiExam, istTomorrowDateString } from './daily-passage-config.js';
import { fetchHindiNewsCorpus, fetchTheHinduNewsCorpus, generateDailyPassageContent, getDailySchedulerHealth, runDailyAutoScheduler } from './daily-passage-generator.js';
const isApprovedExamProfileCode = code => {
  const normalized = String(code || '').trim().toUpperCase();
  return Boolean(
    isApprovedNativeExamProfileCode(normalized)
    || getAiimsCreProfile(normalized)
    || getAhcTypingProfile(normalized)
    || getDelhiPoliceHcmProfile(normalized)
    || getUpPoliceTypingProfile(normalized)
  );
};

const app = new Hono();
const PUBLIC_API_CACHE_CONTROL = 'public, max-age=60, s-maxage=60, stale-while-revalidate=300';

function publicApiCacheKey(c) {
  return new Request(c.req.url, { method: 'GET' });
}

async function readPublicApiCache(c) {
  const cache = globalThis.caches?.default;
  if (!cache) return null;
  try {
    return await cache.match(publicApiCacheKey(c));
  } catch (error) {
    console.warn('Public API cache read failed:', error?.message || error);
    return null;
  }
}

function cachePublicApiResponse(c, response) {
  response.headers.set('Cache-Control', PUBLIC_API_CACHE_CONTROL);
  const cache = globalThis.caches?.default;
  const executionContext = c.executionCtx;
  if (cache && executionContext?.waitUntil) {
    executionContext.waitUntil(
      cache.put(publicApiCacheKey(c), response.clone())
        .catch(error => console.warn('Public API cache write failed:', error?.message || error))
    );
  }
  return response;
}

app.use('*', cors({
  origin: (origin, c) => {
    const allowedOrigins = String(c.env.FRONTEND_URL || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    if (!origin) return allowedOrigins[0] || '';
    return allowedOrigins.includes(origin) ? origin : '';
  },
  credentials: true
}));

app.use('/api/*', async (c, next) => {
  try {
    c.set('db', createDb(c.env.DB));
  } catch (error) {
   console.error('Database initialization failed:', error?.message || error);
    return c.json({ error: 'Database service is not configured.' }, 503);
  }
  await next();
});

app.get('/api/health', async (c) => {
  try {
    const databaseCheck = await c.get('db').prepare(
      "SELECT 1 AS db_ok, EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'examinations') AS schema_ok"
    ).first();
    if (!databaseCheck || Number(databaseCheck.db_ok) !== 1 || Number(databaseCheck.schema_ok) !== 1) {
      throw new Error('Database readiness query returned an unexpected result.');
    }
    return c.json({
      status: 'ok',
      database: 'cloudflare-d1',
      timestamp: new Date().toISOString()
    });
  } catch {
    return c.json({
      status: 'degraded',
      database: 'unavailable',
      timestamp: new Date().toISOString()
    }, 503);
  }
});

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  mobile: z.string().trim().regex(/^\+?[0-9 ()-]{8,20}$/)
    .transform((value) => value.replace(/[ ()-]/g, '')),
  password: z.string().min(8).max(128),
  termsAccepted: z.literal(true),
  referralCode: z.string().trim().max(50).optional(),
  marketingOptIn: z.boolean().optional().default(false)
}).strict();

const loginSchema = z.object({
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(128),
  rememberMe: z.boolean().optional().default(false)
}).strict();

const resendSchema = z.object({
  email: z.string().trim().email().transform((value) => value.toLowerCase())
}).strict();

const forgotPasswordSchema = resendSchema;

const resetPasswordSchema = z.object({
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  token: z.string().min(32).max(256),
  password: z.string().min(8).max(128)
}).strict();

const verifyEmailSchema = z.object({
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  code: z.string().regex(/^\d{6}$/)
}).strict();

const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  mobile: z.string().trim().regex(/^\+?[0-9 ()-]{8,20}$/).transform((value) => value.replace(/[ ()-]/g, '')).nullable().optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
    const date = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, { message: 'Date of birth must be a valid calendar date.' }).nullable().optional(),
  gender: z.enum(['male', 'female', 'other', 'prefer-not']).nullable().optional(),
  state: z.string().trim().max(100).nullable().optional(),
  district: z.string().trim().max(100).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  candidateCategory: z.enum(['UR', 'EWS', 'OBC', 'SC', 'ST', 'ESM', 'OH', 'HH', 'VH', 'PWD-OTHERS']).nullable().optional()
}).strict().refine((data) => Object.keys(data).length > 0, {
  message: 'At least one profile field must be supplied.'
});

const profileSchema = z.object({
  examId: z.number().int().positive(),
  language: z.string().trim().min(1).max(40),
  keyboard: z.string().trim().min(1).max(40),
  krutiDevBranchPermitted: z.boolean().optional(),
  priority: z.number().int().min(1).max(10).optional(),
  qualification: z.string().trim().max(200).optional()
}).strict();

const practiceSessionSchema = z.object({
  passageId: z.number().int().positive(),
  passageNumber: z.number().int().positive(),
  examProfileId: z.number().int().positive(),
  attemptMode: z.enum(['exam', 'mock']).default('exam')
}).strict();

const sessionUpdateSchema = z.object({
  typedText: z.string().max(200000).optional(),
  inputMetrics: z.object({
    textInputEvents: z.number().int().min(0).max(200000),
    backspacePresses: z.number().int().min(0).max(200000),
    deletePresses: z.number().int().min(0).max(200000),
    enterPresses: z.number().int().min(0).max(200000),
    tabPresses: z.number().int().min(0).max(200000),
    retypePasses: z.number().int().min(0).max(10).optional(),
    completedPassLengths: z.array(z.number().int().min(1).max(200000)).max(10).optional(),
    displayMode: z.enum(['screen-to-screen', 'highlighted', 'paper-to-screen', 'unhighlighted']).optional()
  }).strict().optional(),
  status: z.enum(['active', 'completed', 'abandoned']).optional()
}).strict().refine((data) => Object.keys(data).length > 0, {
  message: 'At least one session field must be supplied.'
});

const resultSchema = z.object({
  examinationProfileId: z.number().int().positive(),
  examinationCode: z.string().trim().min(1).max(64),
  passageId: z.number().int().positive(),
  passageNumber: z.number().int().positive(),
  sessionId: z.number().int().positive()
}).strict();

const instituteSchema = z.object({
  name: z.string().trim().min(1).max(160),
  code: z.string().trim().min(1).max(64),
  adminName: z.string().trim().min(1).max(120),
  adminEmail: z.string().trim().email(),
  adminPhone: z.string().trim().max(30).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(500).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  pincode: z.string().trim().max(20).optional(),
  plan: z.string().trim().max(40).optional(),
  settings: z.object({
    allowStudentSignup: z.boolean().optional(),
    requireApproval: z.boolean().optional(),
    customPassages: z.boolean().optional(),
    whiteLabel: z.boolean().optional()
  }).strict().optional()
}).strict();

const adminRoleAssignmentSchema = z.object({
  role: z.enum(['SUPER_ADMIN', 'ADMIN', 'EXAM_MANAGER', 'PASSAGE_MANAGER', 'RESULT_MANAGER', 'STUDENT_SUPPORT', 'INSTITUTE_MANAGER', 'USER'])
}).strict();

const adminStudentStatusSchema = z.object({
  status: z.enum(['active', 'pending', 'suspended', 'inactive'])
}).strict();

const examinationSchema = z.object({
  code: z.string().trim().min(2).max(64).regex(/^[A-Za-z0-9_-]+$/).transform((value) => value.toUpperCase()),
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(500).optional(),
  language: z.string().trim().min(2).max(40),
  keyboard: z.string().trim().min(2).max(40),
  durationMinutes: z.number().int().min(1).max(180).default(10),
  passingWpm: z.number().int().min(0).max(500).default(30),
  passingAccuracy: z.number().finite().min(0).max(100).default(90),
  status: z.enum(['active', 'inactive']).default('active'),
  displayOrder: z.number().int().min(0).max(10000).default(0),
  evaluationMode: z.enum(['character', 'word']).default('character'),
  errorPenalty: z.number().finite().min(0).max(100).default(1),
  maxErrors: z.number().int().min(0).max(100000).nullable().optional(),
  backspaceAllowed: z.boolean().default(true),
  deleteAllowed: z.boolean().default(false),
  arrowKeysAllowed: z.boolean().default(false),
  pasteDisabled: z.boolean().default(true),
  showErrorsLive: z.boolean().default(true),
  passageFormat: z.enum(['continuous', 'paragraph', 'tabbed']).default('continuous'),
  inputMode: z.enum(['paper-to-screen', 'screen-to-screen']).default('paper-to-screen'),
  profileConfiguration: z.record(z.string(), z.unknown()).optional()
}).strict();

const examinationUpdateSchema = examinationSchema.partial().strict().refine(
  (data) => Object.keys(data).length > 0,
  { message: 'At least one examination field must be supplied.' }
);

const instituteUpdateSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  adminName: z.string().trim().min(1).max(120).optional(),
  adminEmail: z.string().trim().email().optional(),
  adminPhone: z.string().trim().max(30).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(500).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  pincode: z.string().trim().max(20).optional(),
  plan: z.string().trim().max(40).optional(),
  status: z.enum(['active', 'pending', 'suspended', 'inactive']).optional(),
  settings: z.object({ allowStudentSignup: z.boolean().optional(), requireApproval: z.boolean().optional(), customPassages: z.boolean().optional(), whiteLabel: z.boolean().optional() }).strict().optional()
}).strict().refine((data) => Object.keys(data).length > 0, { message: 'At least one institute field must be supplied.' });

const formatterConfigSchema = z.object({
  paragraphSpacing: z.number().min(0).max(48).default(16),
  paragraphSeparator: z.enum(['single', 'double']).default('double'),
  lineSpacing: z.number().min(1).max(3).default(1.9),
  tabWidth: z.number().int().min(2).max(16).default(8),
  textAlign: z.enum(['left', 'center', 'right', 'justify']).default('left'),
  indentation: z.number().min(0).max(80).default(0),
  fontSize: z.number().min(10).max(24).default(16),
  fontFamily: z.enum(['auto', 'times-new-roman', 'ibm-plex-mono', 'arial', 'courier-new', 'noto-sans-devanagari', 'mangal']).default('auto'),
  containerWidth: z.number().int().min(480).max(1200).default(1180)
}).strict().default({
  paragraphSpacing: 16, paragraphSeparator: 'double', lineSpacing: 1.9, tabWidth: 8,
  textAlign: 'left', indentation: 0, fontSize: 16, fontFamily: 'auto', containerWidth: 1180
});

const passageFormats = ['normal', 'continuous', 'paragraph', 'tabbed', 'linebreak', 'custom'];
const passageSourceFormats = ['manual', 'txt', 'docx', 'doc', 'pdf', 'html', 'rtf', 'md', 'csv'];

const passageSchema = z.object({
  examId: z.number().int().positive(),
  passageNumber: z.number().int().positive().max(100000),
  title: z.string().trim().min(2).max(180),
  content: z.string().min(40).max(250000),
  originalContent: z.string().min(40).max(250000).optional(),
  sourceFilename: z.string().trim().max(255).optional(),
  sourceMimeType: z.string().trim().max(120).optional(),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  sourceFormat: z.enum(passageSourceFormats).default('manual'),
  language: z.string().trim().min(2).max(40),
  month: z.number().int().min(1).max(12).optional(),
  year: z.number().int().min(2000).max(2200).optional(),
  format: z.enum(passageFormats).default('continuous'),
  formatterConfig: formatterConfigSchema,
  difficulty: z.enum(['easy', 'standard', 'hard']).default('standard'),
  estimatedDurationSeconds: z.number().int().min(1).max(86400).optional(),
  status: z.enum(['draft', 'published', 'scheduled', 'archived']).default('draft'),
  scheduledAt: z.string().datetime({ offset: true }).optional(),
  displayOrder: z.number().int().min(0).max(100000).default(0)
}).strict().refine(
  (data) => data.status === 'scheduled'
    ? Boolean(data.scheduledAt && Date.parse(data.scheduledAt) > Date.now())
    : !data.scheduledAt,
  { message: 'Scheduled passages require a future publication date and time.' }
);

const passageUpdateSchema = z.object({
  passageNumber: z.number().int().positive().max(100000).optional(),
  title: z.string().trim().min(2).max(180).optional(),
  content: z.string().min(40).max(250000).optional(),
  originalContent: z.string().min(40).max(250000).optional(),
  replaceSource: z.boolean().optional().default(false),
  sourceChangeReason: z.string().trim().min(5).max(300).optional(),
  sourceFilename: z.string().trim().max(255).optional(),
  sourceMimeType: z.string().trim().max(120).optional(),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  sourceFormat: z.enum(passageSourceFormats).optional(),
  month: z.number().int().min(1).max(12).nullable().optional(),
  year: z.number().int().min(2000).max(2200).nullable().optional(),
  language: z.string().trim().min(2).max(40).optional(),
  status: z.enum(['draft', 'published', 'scheduled', 'archived']).optional(),
  format: z.enum(passageFormats).optional(),
  formatterConfig: formatterConfigSchema.optional(),
  difficulty: z.enum(['easy', 'standard', 'hard']).optional(),
  estimatedDurationSeconds: z.number().int().min(1).max(86400).nullable().optional(),
  scheduledAt: z.string().datetime({ offset: true }).nullable().optional(),
  displayOrder: z.number().int().min(0).max(100000).optional()
}).strict().refine(
  (data) => Object.keys(data).some((key) => !['replaceSource', 'sourceChangeReason'].includes(key)),
  { message: 'At least one passage field must be supplied.' }
).refine(
  (data) => {
    if (data.status === 'scheduled') return typeof data.scheduledAt === 'string' && Date.parse(data.scheduledAt) > Date.now();
    if (typeof data.scheduledAt === 'string') return data.status === undefined && Date.parse(data.scheduledAt) > Date.now();
    return true;
  },
  { message: 'Scheduled passages require a future publication date and time; clear the schedule or choose a future time.' }
);

const passageImportSchema = z.object({
  examId: z.number().int().positive(),
  language: z.string().trim().min(2).max(40),
  month: z.number().int().min(1).max(12).optional(),
  year: z.number().int().min(2000).max(2200).optional(),
  passageNumber: z.number().int().positive().max(100000).optional(),
  estimatedDurationSeconds: z.number().int().min(1).max(86400).optional(),
  format: z.enum(passageFormats).default('continuous'),
  formatterConfig: formatterConfigSchema,
  difficulty: z.enum(['easy', 'standard', 'hard']).default('standard'),
  files: z.array(z.object({
    title: z.string().trim().min(2).max(180).optional(),
    titleMode: z.enum(['auto', 'manual']).default('manual'),
    originalContent: z.string().min(40).max(250000),
    content: z.string().min(40).max(250000),
    sourceFilename: z.string().trim().min(1).max(255),
    sourceMimeType: z.string().trim().max(120).optional(),
    sourceSha256: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
    sourceFormat: z.enum(passageSourceFormats).default('txt'),
    format: z.enum(passageFormats).optional(),
    formatterConfig: formatterConfigSchema.optional(),
    difficulty: z.enum(['easy', 'standard', 'hard']).optional()
  }).strict().refine(
    (file) => file.titleMode === 'auto' || Boolean(file.title && file.title.trim().length >= 2),
    { message: 'A custom title is required when automatic title generation is disabled.' }
  )).min(1).max(10)
}).strict();

const passageBatchImportSchema = z.object({
  groups: z.array(z.object({
    examId: z.number().int().positive(),
    language: z.string().trim().min(2).max(40),
    month: z.number().int().min(1).max(12).optional(),
    year: z.number().int().min(2000).max(2200).optional(),
    estimatedDurationSeconds: z.number().int().min(1).max(86400).optional(),
    format: z.enum(passageFormats).default('continuous'),
    formatterConfig: formatterConfigSchema,
    difficulty: z.enum(['easy', 'standard', 'hard']).default('standard'),
  files: z.array(z.object({
    title: z.string().trim().min(2).max(180).optional(),
    titleMode: z.enum(['auto', 'manual']).default('manual'),
    originalContent: z.string().min(40).max(250000),
    content: z.string().min(40).max(250000),
    sourceFilename: z.string().trim().min(1).max(255),
    sourceMimeType: z.string().trim().max(120).optional(),
    sourceSha256: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
    sourceFormat: z.enum(passageSourceFormats).default('txt'),
    format: z.enum(passageFormats).optional(),
    formatterConfig: formatterConfigSchema.optional(),
    difficulty: z.enum(['easy', 'standard', 'hard']).optional()
  }).strict().refine(
    (file) => file.titleMode === 'auto' || Boolean(file.title && file.title.trim().length >= 2),
    { message: 'A custom title is required when automatic title generation is disabled.' }
  )).min(1).max(10)
  }).strict().refine((group) => group.files.length <= 10, {
    message: 'Each profile group is limited to 10 files per import request.'
  })).min(1).max(25)
}).strict().refine((data) => new Set(data.groups.map((group) => group.examId)).size === data.groups.length, {
  message: 'Each examination profile must appear only once in a batch.'
});



const resumablePassageBatchImportSchema = z.object({
  batchId: z.string().uuid(),
  groups: z.array(z.object({
    examId: z.number().int().positive(),
    language: z.string().trim().min(2).max(40),
    month: z.number().int().min(1).max(12).optional(),
    year: z.number().int().min(2000).max(2200).optional(),
    estimatedDurationSeconds: z.number().int().min(1).max(86400).optional(),
    format: z.enum(passageFormats).default('continuous'),
    formatterConfig: formatterConfigSchema,
    difficulty: z.enum(['easy', 'standard', 'hard']).default('standard'),
    files: z.array(z.object({
      title: z.string().trim().min(2).max(180).optional(),
      titleMode: z.enum(['auto', 'manual']).default('manual'),
      originalContent: z.string().min(40).max(250000),
      content: z.string().min(40).max(250000),
      sourceFilename: z.string().trim().min(1).max(255),
      sourceMimeType: z.string().trim().max(120).optional(),
      sourceSha256: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
      sourceFormat: z.enum(passageSourceFormats).default('txt'),
      format: z.enum(passageFormats).optional(),
      formatterConfig: formatterConfigSchema.optional(),
      difficulty: z.enum(['easy', 'standard', 'hard']).optional(),
      clientFileId: z.string().uuid()
    }).strict()).min(1).max(10).refine(
      files => new Set(files.map(file => file.clientFileId)).size === files.length,
      { message: 'Candidate IDs must be unique within each profile request.' }
    )
  }).strict()).min(1).max(25)
}).strict().refine(
  data => new Set(data.groups.map(group => group.examId)).size === data.groups.length,
  { message: 'Each examination profile must appear only once in a batch request.' }
).refine(
  data => {
    const ids = data.groups.flatMap(group => group.files.map(file => file.clientFileId));
    return new Set(ids).size === ids.length;
  },
  { message: 'Candidate IDs must be unique across the entire batch request.' }
);

const passageAssignmentSchema = z.object({
  targets: z.array(z.object({
    type: z.enum(['student','profile','exam','institute','batch','group','plan']),
    id: z.string().trim().min(1).max(160)
  }).strict()).min(1).max(250),
  startsAt: z.string().datetime({ offset: true }).optional(),
  endsAt: z.string().datetime({ offset: true }).optional()
}).strict().refine(
  (data) => !data.startsAt || !data.endsAt || Date.parse(data.endsAt) > Date.parse(data.startsAt),
  { message: 'Assignment end time must be later than its start time.' }
);

const passageBulkStatusSchema = z.object({
  passageIds: z.array(z.number().int().positive()).min(1).max(100),
  status: z.enum(['draft','published','archived'])
}).strict().refine(
  (data) => new Set(data.passageIds).size === data.passageIds.length,
  { message: 'Passage IDs must be unique.' }
);

const studentGroupSchema = z.object({
  name: z.string().trim().min(2).max(120),
  groupType: z.enum(['group','batch']).default('group'),
  instituteId: z.number().int().positive().nullable().optional(),
  description: z.string().trim().max(300).optional()
}).strict();

const studentGroupMembersSchema = z.object({
  userIds: z.array(z.number().int().positive()).min(1).max(250)
}).strict();

const instituteMembersSchema = z.object({
  userIds: z.array(z.number().int().positive()).min(1).max(250),
  batchName: z.string().trim().min(1).max(120).optional()
}).strict();


const passageBulkAssignmentSchema = z.object({
  passageIds: z.array(z.number().int().positive()).min(1).max(100),
  targets: passageAssignmentSchema.shape.targets,
  startsAt: z.string().datetime({ offset: true }).optional(),
  endsAt: z.string().datetime({ offset: true }).optional()
}).strict().refine(
  (data) => !data.startsAt || !data.endsAt || Date.parse(data.endsAt) > Date.parse(data.startsAt),
  { message: 'Assignment end time must be later than its start time.' }
);

const passageDeleteSchema = z.object({
  confirm: z.literal(true),
  reason: z.string().trim().max(300).optional()
}).strict();

function timestampAfterSeconds(seconds) {
  return new Date(Date.now() + seconds * 1000).toISOString().slice(0, 19).replace('T', ' ');
}

function validateTimedPracticePassage(profile, passage) {
  const expectedLanguage = String(profile?.exam_language ?? profile?.language ?? '').trim().toLowerCase();
  const passageLanguage = String(passage?.language ?? '').trim().toLowerCase();
  if (expectedLanguage && passageLanguage && expectedLanguage !== passageLanguage) {
    return 'Passage language does not match the selected examination profile.';
  }
  return validateExamPassageRules(profile, passage?.content, passage?.format, passage?.formatter_config);
}

function passageTextMetrics(value) {
  const text = String(value || '');
  const words = text.match(/\S+/gu) || [];
  const paragraphs = text.replace(/\r\n?/g, '\n').split(/\n\s*\n/u).filter((part) => part.trim()).length;
  return {
    wordCount: words.length,
    characterCount: Array.from(text).length,
    paragraphCount: paragraphs
  };
}

async function isPassageAvailableToStudent(db, passageId, profile, userId) {
  // Once a passage has any assignment policy, only currently matching active
  // assignments grant access. Deactivating every rule must not make it public.
  const hasRules = await db.prepare(
    "SELECT id FROM passage_assignments WHERE passage_id = ? AND target_type <> 'plan' LIMIT 1"
  ).bind(passageId).first();
  if (!hasRules) return true;

  const matched = await db.prepare(
    "SELECT pa.id FROM passage_assignments pa " +
    "LEFT JOIN institute_memberships im ON im.user_id = ? AND im.status = 'active' " +
    "LEFT JOIN student_group_members gm ON gm.user_id = ? " +
    "LEFT JOIN student_groups sg ON sg.id = gm.group_id AND sg.status = 'active' " +
    "WHERE pa.passage_id = ? AND pa.status = 'active' " +
    "AND (pa.starts_at IS NULL OR pa.starts_at <= datetime('now')) " +
    "AND (pa.ends_at IS NULL OR pa.ends_at > datetime('now')) " +
    "AND ((pa.target_type = 'student' AND pa.target_id = CAST(? AS TEXT)) " +
    "OR (pa.target_type = 'profile' AND pa.target_id = CAST(? AS TEXT)) " +
    "OR (pa.target_type = 'exam' AND pa.target_id = CAST(? AS TEXT)) " +
    "OR (pa.target_type = 'institute' AND pa.target_id = CAST(im.institute_id AS TEXT)) " +
    "OR (pa.target_type = 'batch' AND pa.target_id = CAST(im.institute_id AS TEXT) || ':' || im.batch_name) " +
    "OR (pa.target_type = 'group' AND pa.target_id = CAST(sg.id AS TEXT))) LIMIT 1"
  ).bind(userId, userId, passageId, userId, profile.id, profile.exam_id).first();
  return Boolean(matched);
}

function passageInsertValues(data, userId, exam, passageNumber) {
  const sourceContent = data.originalContent ?? data.content;
  const metrics = passageTextMetrics(data.content);
  const estimatedDurationSeconds = data.estimatedDurationSeconds ??
    Math.max(60, Math.ceil((metrics.wordCount / Math.max(Number(exam.passing_wpm) || 30, 1)) * 60));
  return {
    examId: data.examId,
    passageNumber,
    title: data.title,
    content: data.content,
    originalContent: sourceContent,
    language: data.language,
    format: data.format,
    difficulty: data.difficulty,
    wordCount: metrics.wordCount,
    characterCount: metrics.characterCount,
    paragraphCount: metrics.paragraphCount,
    estimatedDurationSeconds,
    status: data.status || 'draft',
    scheduledAt: data.scheduledAt ? dateForSql(data.scheduledAt) : null,
    displayOrder: data.displayOrder ?? passageNumber,
    formatterConfig: JSON.stringify(data.formatterConfig || {}),
    sourceFilename: data.sourceFilename || null,
    sourceMimeType: data.sourceMimeType || null,
    sourceSha256: data.sourceSha256 || null,
    sourceFormat: data.sourceFormat || 'manual',
    month: data.month ?? null,
    year: data.year ?? null,
    createdBy: userId
  };
}

async function insertPassage(db, data, userId, exam, passageNumber) {
  const value = passageInsertValues(data, userId, exam, passageNumber);
  const inserted = await db.prepare(
    "INSERT INTO passages (exam_id, passage_number, title, content, language, format, difficulty, word_count, status, display_order, created_by, created_at, updated_at, source_content, source_filename, source_mime_type, source_sha256, source_format, month, year, character_count, paragraph_count, estimated_duration_seconds, formatter_config, source_version, scheduled_at, published_at) " +
    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, CASE WHEN ? = 'published' THEN datetime('now') ELSE NULL END)"
  ).bind(
    value.examId, value.passageNumber, value.title, value.content, value.language,
    value.format, value.difficulty, value.wordCount, value.status, value.displayOrder,
    value.createdBy, value.originalContent, value.sourceFilename, value.sourceMimeType,
    value.sourceSha256, value.sourceFormat, value.month, value.year, value.characterCount,
    value.paragraphCount, value.estimatedDurationSeconds, value.formatterConfig,
    value.scheduledAt, value.status
  ).run();
  return await db.prepare(
    "SELECT p.*, e.code AS exam_code, e.name AS exam_name, e.profile_configuration AS exam_profile_configuration FROM passages p JOIN examinations e ON e.id = p.exam_id WHERE p.id = ?"
  ).bind(inserted.meta.last_row_id).first();
}

function randomVerificationCode() {
  const value = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
  return String(value).padStart(6, '0');
}

async function hashVerificationCode(code, secret) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const digest = new Uint8Array(await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode('typing-skill-zone:email-verification:' + code)
  ));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function hashPasswordResetToken(token, secret) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const digest = new Uint8Array(await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode('typing-skill-zone:password-reset:' + token)
  ));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function passageContentFingerprint(value) {
  const digest = new Uint8Array(await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(String(value ?? ''))
  ));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}

function randomOpaqueToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function hashSessionToken(token) {
  const digest = new Uint8Array(await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token)
  ));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function issueAuthSession(db, c, user, rememberMe = false) {
  await db.prepare("DELETE FROM user_sessions WHERE user_id = ? AND expires_at <= datetime('now')")
    .bind(Number(user.id)).run();
  const sessionId = randomOpaqueToken();
  const lifetimeSeconds = rememberMe ? 30 * 24 * 60 * 60 : 24 * 60 * 60;
  const token = await signJWT({ userId: Number(user.id), jti: sessionId }, c.env.JWT_SECRET, lifetimeSeconds);
  const tokenHash = await hashSessionToken(token);
  const expiresAt = new Date(Date.now() + lifetimeSeconds * 1000)
    .toISOString().replace('T', ' ').replace('Z', '');

  await db.prepare(
    'INSERT INTO user_sessions (user_id, token_id, token_hash, expires_at, ip_address, user_agent, remember_me) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).bind(
    Number(user.id),
    sessionId,
    tokenHash,
    expiresAt,
    c.req.header('CF-Connecting-IP') || null,
    (c.req.header('User-Agent') || '').slice(0, 500) || null,
    Boolean(rememberMe)
  ).run();

  return token;
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const hash = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    key,
    256
  ));
  const saltHex = Array.from(salt, (byte) => byte.toString(16).padStart(2, '0')).join('');
  const hashHex = Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return saltHex + ':' + hashHex;
}

function constantTimeHexEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string' || left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

async function sendPasswordResetEmail(env, email, name, token) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM || !env.FRONTEND_URL) {
    throw new Error('Password reset email is not configured.');
  }

  const resetUrl = new URL('/reset-password', env.FRONTEND_URL || 'https://typingskillzone.in');
  resetUrl.searchParams.set('email', email);
  resetUrl.searchParams.set('token', token);
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.RESEND_API_KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [email],
      subject: 'Reset your Typing Skill Zone password',
      text: 'Hello ' + name + ',\n\nUse the following link to reset your Typing Skill Zone password. This link expires in one hour and can be used only once:\n\n' + resetUrl.toString() + '\n\nIf you did not request a password reset, you can ignore this email.'
    })
  });

  if (!response.ok) throw new Error('Password reset email provider rejected the request.');
}

async function sendVerificationEmail(env, email, name, code) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    throw new Error('Email verification is not configured.');
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.RESEND_API_KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [email],
      subject: 'Your Typing Skill Zone verification code',
      text: 'Hello ' + name + ',\n\nYour 6-digit Typing Skill Zone verification code is: ' + code +
        '\n\nThis code expires in 24 hours and can be used only once. If you did not create this account, ignore this email.'
    })
  });

  if (!response.ok) {
    throw new Error('Verification email provider rejected the request.');
  }
}

async function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2 || !/^[a-f0-9]{32}$/i.test(parts[0]) ||
      !/^[a-f0-9]{64}$/i.test(parts[1])) return false;

  const salt = new Uint8Array(parts[0].match(/.{2}/g).map((byte) => parseInt(byte, 16)));
  const expected = new Uint8Array(parts[1].match(/.{2}/g).map((byte) => parseInt(byte, 16)));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derived = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    key,
    256
  ));

  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) {
    difference |= expected[index] ^ derived[index];
  }
  return difference === 0;
}

app.post('/api/auth/register', zValidator('json', registerSchema), async (c) => {
  const db = c.get('db');
  const { name, email, mobile, password, termsAccepted, referralCode, marketingOptIn } = c.req.valid('json');

  if (!c.env.RESEND_API_KEY || !c.env.EMAIL_FROM || !c.env.JWT_SECRET || c.env.JWT_SECRET.length < 32) {
    return c.json({ error: 'Email verification or authentication is not configured. Registration is temporarily unavailable.' }, 503);
  }

  const existing = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (existing) return c.json({ error: 'User already exists.' }, 409);
  if (mobile) {
    const existingMobile = await db.prepare('SELECT id FROM users WHERE mobile = ?').bind(mobile).first();
    if (existingMobile) return c.json({ error: 'This mobile number is already linked to another account.' }, 409);
  }

  const passwordHash = await hashPassword(password);
  const code = randomVerificationCode();
  const insert = await db.prepare(
    "INSERT INTO users (name, email, mobile, password, role, status, terms_accepted_at, referral_code, marketing_opt_in, created_at, updated_at) VALUES (?, ?, ?, ?, 'USER', 'pending', ?, ?, ?, datetime('now'), datetime('now'))"
  ).bind(name, email, mobile, passwordHash, termsAccepted ? timestampAfterSeconds(0) : null, referralCode || null, Boolean(marketingOptIn)).run();

  const userId = insert.meta?.last_row_id;
  if (!userId) return c.json({ error: 'Unable to create account.' }, 500);

  await db.prepare(
    "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE code = 'USER' ON CONFLICT(user_id, role_id) DO NOTHING RETURNING user_id"
  ).bind(userId).run();

  await db.prepare(
    'INSERT INTO email_verifications (user_id, code_hash, attempts, expires_at) VALUES (?, ?, 0, ?)'
  ).bind(userId, await hashVerificationCode(code, c.env.JWT_SECRET), timestampAfterSeconds(24 * 60 * 60)).run();

  try {
    await sendVerificationEmail(c.env, email, name, code);
  } catch {
    return c.json({
      success: true,
      verificationRequired: true,
      message: 'Account created, but the verification email could not be sent. Use resend verification after the 60-second cooldown.'
    }, 201);
  }

  return c.json({
    success: true,
    verificationRequired: true,
    message: 'Check your email for the 6-digit verification code. The code expires in 24 hours and can be used only once.'
  }, 201);
});

app.post('/api/auth/resend-verification', zValidator('json', resendSchema), async (c) => {
  const db = c.get('db');
  const { email } = c.req.valid('json');

  if (!c.env.RESEND_API_KEY || !c.env.EMAIL_FROM || !c.env.JWT_SECRET || c.env.JWT_SECRET.length < 32) {
    return c.json({ error: 'Email verification is not configured.' }, 503);
  }

  const user = await db.prepare(
    "SELECT id, name, status FROM users WHERE email = ?"
  ).bind(email).first();

  // Avoid disclosing whether an address has an account.
  if (!user || String(user.status).toLowerCase() !== 'pending') {
    return c.json({ success: true, message: 'If the account needs verification, an email will be sent.' });
  }

  const code = randomVerificationCode();
  const updated = await db.prepare(
    "UPDATE users SET updated_at = datetime('now') WHERE id = ? AND status = 'pending' AND updated_at <= datetime('now', '-60 seconds')"
  ).bind(user.id).run();

  if (updated.meta?.changes !== 1) {
    return c.json({ success: true, message: 'If the account needs verification, an email will be sent.' });
  }

  await db.prepare(
    "UPDATE email_verifications SET consumed_at = datetime('now') WHERE user_id = ? AND consumed_at IS NULL"
  ).bind(user.id).run();
  await db.prepare(
    'INSERT INTO email_verifications (user_id, code_hash, attempts, expires_at) VALUES (?, ?, 0, ?)'
  ).bind(user.id, await hashVerificationCode(code, c.env.JWT_SECRET), timestampAfterSeconds(24 * 60 * 60)).run();

  try {
    await sendVerificationEmail(c.env, email, user.name, code);
  } catch {
    await db.prepare(
      "UPDATE email_verifications SET consumed_at = datetime('now') WHERE user_id = ? AND consumed_at IS NULL"
    ).bind(user.id).run();
    return c.json({ error: 'Unable to send verification email. Try again later.' }, 502);
  }

  return c.json({ success: true, message: 'If the account needs verification, an email will be sent.' });
});

app.post('/api/auth/verify-email', zValidator('json', verifyEmailSchema), async (c) => {
  const db = c.get('db');
  const { email, code } = c.req.valid('json');

  if (!c.env.JWT_SECRET || c.env.JWT_SECRET.length < 32) {
    return c.json({ error: 'Authentication service is not configured.' }, 503);
  }

  const user = await db.prepare(
    "SELECT id, name, email, role FROM users WHERE email = ? AND status = 'pending'"
  ).bind(email).first();

  if (!user) return c.json({ error: 'Verification code is invalid or expired.' }, 400);

  const verification = await db.prepare(
    "SELECT id, code_hash, attempts FROM email_verifications WHERE user_id = ? AND consumed_at IS NULL AND expires_at > datetime('now') ORDER BY created_at DESC LIMIT 1"
  ).bind(user.id).first();
  if (!verification) {
    return c.json({ error: 'Verification code is invalid or expired.' }, 400);
  }
  if (Number(verification.attempts) >= 5) {
    return c.json({ error: 'Too many incorrect verification attempts. Request a new code after the resend cooldown.', attemptsRemaining: 0 }, 429);
  }

  const suppliedHash = await hashVerificationCode(code, c.env.JWT_SECRET);
  if (!constantTimeHexEqual(verification.code_hash, suppliedHash)) {
    const attempt = await db.prepare(
      "UPDATE email_verifications SET attempts = attempts + 1, consumed_at = CASE WHEN attempts + 1 >= 5 THEN datetime('now') ELSE consumed_at END WHERE id = ? AND consumed_at IS NULL AND expires_at > datetime('now')"
    ).bind(verification.id).run();
    const attempts = Number(verification.attempts) + (attempt.meta?.changes === 1 ? 1 : 0);
    return c.json({
      error: attempts >= 5 ? 'Too many incorrect verification attempts. Request a new code after the resend cooldown.' : 'Verification code is invalid or expired.',
      attemptsRemaining: Math.max(0, 5 - attempts)
    }, attempts >= 5 ? 429 : 400);
  }

  const consumed = await db.prepare(
    "UPDATE email_verifications SET consumed_at = datetime('now') WHERE id = ? AND consumed_at IS NULL AND expires_at > datetime('now') AND code_hash = ?"
  ).bind(verification.id, verification.code_hash).run();
  if (consumed.meta?.changes !== 1) {
    return c.json({ error: 'Verification code is invalid or expired.' }, 400);
  }

  const updated = await db.prepare(
    "UPDATE users SET status = 'active', updated_at = datetime('now') WHERE id = ? AND email = ? AND status = 'pending'"
  ).bind(user.id, email).run();
  if (updated.meta?.changes !== 1) {
    return c.json({ error: 'Account could not be activated. Please contact support.' }, 409);
  }

  const token = await issueAuthSession(db, c, user, false);
  return c.json({
    success: true,
    user: { id: user.id, name: user.name, email: user.email, role: user.role, status: 'active' },
    token,
    expiresIn: 86400
  });
});

app.post('/api/auth/login', zValidator('json', loginSchema), async (c) => {
  if (!c.env.JWT_SECRET || c.env.JWT_SECRET.length < 32) {
    return c.json({ error: 'Authentication service is not configured.' }, 503);
  }
  const db = c.get('db');
  const { email, password, rememberMe } = c.req.valid('json');
  const rateLimitKey = await getLoginRateLimitKey(c.req.header('CF-Connecting-IP'), c.env.JWT_SECRET);
  if (rateLimitKey && await isLoginRateLimited(db, rateLimitKey)) {
    return c.json({ error: 'Too many sign-in attempts from this network. Try again in 15 minutes.' }, 429);
  }
  const user = await db.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();

  if (!user || !(await verifyPassword(password, user.password))) {
    if (rateLimitKey && await recordFailedLogin(db, rateLimitKey)) {
      return c.json({ error: 'Too many sign-in attempts from this network. Try again in 15 minutes.' }, 429);
    }
    return c.json({ error: 'Invalid credentials.' }, 401);
  }
  const adminRoles = new Set(['SUPER_ADMIN', 'ADMIN', 'EXAM_MANAGER', 'PASSAGE_MANAGER', 'RESULT_MANAGER', 'STUDENT_SUPPORT', 'INSTITUTE_MANAGER']);
  if (adminRoles.has(String(user.role || 'USER').toUpperCase())) {
    return c.json({ error: 'Administrator account detected. Please sign in at /admin/login.' }, 403);
  }
  if (String(user.status || '').toLowerCase() !== 'active') {
    return c.json({ error: 'Please verify your email before signing in.' }, 403);
  }

  await db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ? AND (last_login_at IS NULL OR last_login_at < datetime('now', '-10 minutes'))")
    .bind(user.id).run();

  const token = await issueAuthSession(db, c, user, rememberMe);
  return c.json({
    success: true,
    user: { id: user.id, name: user.name, email: user.email, role: user.role, status: user.status },
    token,
    expiresIn: rememberMe ? 2592000 : 86400
  });
});

app.post('/api/admin/auth/login', zValidator('json', loginSchema), async (c) => {
  if (!c.env.JWT_SECRET || c.env.JWT_SECRET.length < 32) {
    return c.json({ error: 'Authentication service is not configured.' }, 503);
  }
  const db = c.get('db');
  const { email, password, rememberMe } = c.req.valid('json');
  const rateLimitKey = await getLoginRateLimitKey(c.req.header('CF-Connecting-IP'), c.env.JWT_SECRET);
  if (rateLimitKey && await isLoginRateLimited(db, rateLimitKey)) {
    return c.json({ error: 'Too many sign-in attempts from this network. Try again in 15 minutes.' }, 429);
  }
  const user = await db.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
  if (!user || !(await verifyPassword(password, user.password))) {
    if (rateLimitKey && await recordFailedLogin(db, rateLimitKey)) {
      return c.json({ error: 'Too many sign-in attempts from this network. Try again in 15 minutes.' }, 429);
    }
    return c.json({ error: 'Invalid administrator credentials.' }, 401);
  }
  const adminRoles = new Set(['SUPER_ADMIN', 'ADMIN', 'EXAM_MANAGER', 'PASSAGE_MANAGER', 'RESULT_MANAGER', 'STUDENT_SUPPORT', 'INSTITUTE_MANAGER']);
  if (!adminRoles.has(String(user.role || 'USER').toUpperCase())) {
    return c.json({ error: 'This sign-in is restricted to administrator accounts. Use the regular sign-in page.' }, 403);
  }
  if (String(user.status || '').toLowerCase() !== 'active') {
    return c.json({ error: 'Administrator account is inactive. Contact the system owner.' }, 403);
  }
  await db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ? AND (last_login_at IS NULL OR last_login_at < datetime('now', '-10 minutes'))").bind(user.id).run();
  const token = await issueAuthSession(db, c, user, rememberMe);
  return c.json({
    success: true,
    user: { id: user.id, name: user.name, email: user.email, role: user.role, status: user.status },
    token,
    expiresIn: rememberMe ? 2592000 : 86400
  });
});

app.post('/api/auth/logout', authMiddleware, async (c) => {
  const db = c.get('db');
  await db.prepare(
    "UPDATE user_sessions SET revoked_at = datetime('now') WHERE token_id = ? AND user_id = ? AND revoked_at IS NULL"
  ).bind(c.get('authSessionId'), c.get('user').userId).run();
  return c.json({ success: true, message: 'You have been signed out.' });
});

app.post('/api/auth/logout-all', authMiddleware, async (c) => {
  const db = c.get('db');
  await db.prepare(
    "UPDATE user_sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL"
  ).bind(c.get('user').userId).run();
  return c.json({ success: true, message: 'All active sessions have been signed out.' });
});

app.get('/api/auth/sessions', authMiddleware, async (c) => {
  const sessions = await c.get('db').prepare(
    "SELECT id, created_at, last_seen_at, expires_at, ip_address, user_agent, remember_me, CASE WHEN token_id = ? THEN 1 ELSE 0 END AS is_current FROM user_sessions WHERE user_id = ? AND revoked_at IS NULL AND expires_at > datetime('now') ORDER BY last_seen_at DESC"
  ).bind(c.get('authSessionId'), c.get('user').userId).all();
  return c.json({ success: true, sessions: sessions.results || [] });
});

app.delete('/api/auth/sessions/:sessionId', authMiddleware, async (c) => {
  const sessionId = Number(c.req.param('sessionId'));
  if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
    return c.json({ error: 'Invalid session ID.' }, 400);
  }  const changed = await c.get('db').prepare(
    "UPDATE user_sessions SET revoked_at = datetime('now') WHERE id = ? AND user_id = ? AND revoked_at IS NULL"
  ).bind(sessionId, c.get('user').userId).run();
  if (changed.meta?.changes !== 1) return c.json({ error: 'Session not found.' }, 404);
  return c.json({ success: true });
});

app.post('/api/auth/forgot-password', zValidator('json', forgotPasswordSchema), async (c) => {
  const db = c.get('db');
  const { email } = c.req.valid('json');
  const genericResponse = { success: true, message: 'If an active account exists for this email, a reset link will be sent.' };

  if (!c.env.RESEND_API_KEY || !c.env.EMAIL_FROM || !c.env.JWT_SECRET || c.env.JWT_SECRET.length < 32 || !c.env.FRONTEND_URL) {
    return c.json({ error: 'Password reset is temporarily unavailable.' }, 503);
  }

  const user = await db.prepare(
    "SELECT id, name FROM users WHERE email = ? AND status = 'active'"
  ).bind(email).first();
  if (!user) return c.json(genericResponse, 202);

  const cooledDown = await db.prepare(
    "UPDATE users SET updated_at = datetime('now') WHERE id = ? AND status = 'active' AND updated_at <= datetime('now', '-60 seconds')"
  ).bind(user.id).run();
  if (cooledDown.meta?.changes !== 1) return c.json(genericResponse, 202);

  const token = randomOpaqueToken();
  const tokenHash = await hashPasswordResetToken(token, c.env.JWT_SECRET);
  const reset = await db.prepare(
    'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)'
  ).bind(user.id, tokenHash, timestampAfterSeconds(60 * 60)).run();

  try {
    await sendPasswordResetEmail(c.env, email, user.name, token);
  } catch {
    await db.prepare(
      "UPDATE password_resets SET used_at = datetime('now') WHERE id = ? AND used_at IS NULL"
    ).bind(reset.meta?.last_row_id).run();
  }
  return c.json(genericResponse, 202);
});

app.post('/api/auth/reset-password', zValidator('json', resetPasswordSchema), async (c) => {
  const db = c.get('db');
  const { email, token, password } = c.req.valid('json');
  if (!c.env.JWT_SECRET || c.env.JWT_SECRET.length < 32) {
    return c.json({ error: 'Authentication service is not configured.' }, 503);
  }

  const tokenHash = await hashPasswordResetToken(token, c.env.JWT_SECRET);
  const reset = await db.prepare(
    "SELECT pr.id AS reset_id, u.id AS user_id FROM password_resets pr JOIN users u ON u.id = pr.user_id WHERE u.email = ? AND u.status = 'active' AND pr.token_hash = ? AND pr.used_at IS NULL AND pr.expires_at > datetime('now')"
  ).bind(email, tokenHash).first();
  if (!reset) {
    return c.json({ error: 'This password reset link is invalid or has expired.' }, 400);
  }

  const passwordHash = await hashPassword(password);
  // Atomically claim this reset and invalidate every other outstanding reset link
  // for the same account. Only the request holding a still-valid token can claim.
  const claimed = await db.prepare(
    "UPDATE password_resets SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL AND EXISTS (SELECT 1 FROM password_resets AS requested WHERE requested.id = ? AND requested.user_id = ? AND requested.token_hash = ? AND requested.used_at IS NULL AND requested.expires_at > datetime('now'))"
  ).bind(reset.user_id, reset.reset_id, reset.user_id, tokenHash).run();
  if (Number(claimed.meta?.changes || 0) < 1) {
    return c.json({ error: 'This password reset link is invalid or has expired.' }, 400);
  }

  const updated = await db.prepare(
    "UPDATE users SET password = ?, updated_at = datetime('now') WHERE id = ? AND email = ? AND status = 'active'"
  ).bind(passwordHash, reset.user_id, email).run();
  if (updated.meta?.changes !== 1) {
    return c.json({ error: 'The reset token was consumed, but the account could not be updated. Request a new reset link.' }, 409);
  }
  await db.prepare(
    "UPDATE user_sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL"
  ).bind(reset.user_id).run();
  return c.json({ success: true, message: 'Your password has been reset. Please sign in again on your devices.' });
});

app.use('/api/user/*', authMiddleware, studentMiddleware);
app.use('/api/student/*', authMiddleware, studentMiddleware);
app.use('/api/practice/*', authMiddleware, studentMiddleware);
app.use('/api/results', authMiddleware, studentMiddleware);
app.use('/api/results/*', authMiddleware, studentMiddleware);
// Active examination metadata is public; profile and practice data remain authenticated.

app.get('/api/user/profile', async (c) => {
  const db = c.get('db');
  const userId = c.get('user').userId;
  const user = await db.prepare(
    'SELECT id, name, email, mobile, date_of_birth, gender, state, district, address, candidate_category, role, status, created_at FROM users WHERE id = ?'
  ).bind(userId).first();
  const profile = await db.prepare(
    'SELECT * FROM student_profiles WHERE user_id = ? ORDER BY created_at DESC LIMIT 1'
  ).bind(userId).first();

  if (!user) return c.json({ error: 'User not found.' }, 404);
  const personalFields = [
    user.name, user.email, user.mobile, user.date_of_birth,
    user.gender, user.state, user.district, user.address
  ];
  const profileCompletion = Math.round(
    personalFields.filter((value) => value !== null && value !== undefined && String(value).trim() !== '').length /
    personalFields.length * 100
  );

  return c.json({
    success: true,
    user: {
      ...user,
      profileCompletion,
      plan: profile?.plan || 'free'
    }
  });
});

app.put('/api/user/profile', zValidator('json', profileUpdateSchema), async (c) => {
  const db = c.get('db');
  const userId = c.get('user').userId;
  const data = c.req.valid('json');
  const columns = {
    name: 'name',
    mobile: 'mobile',
    dateOfBirth: 'date_of_birth',
    gender: 'gender',
    state: 'state',
    district: 'district',
    address: 'address',
    candidateCategory: 'candidate_category'
  };
  const assignments = [];
  const values = [];
  for (const [field, column] of Object.entries(columns)) {
    if (data[field] !== undefined) {
      assignments.push(column + ' = ?');
      values.push(data[field] || null);
    }
  }
  if (!assignments.length) return c.json({ error: 'No profile changes were supplied.' }, 400);
  assignments.push("updated_at = datetime('now')");
  values.push(userId);
  try {
    await db.prepare('UPDATE users SET ' + assignments.join(', ') + ' WHERE id = ?')
      .bind(...values).run();
  } catch (error) {
    if (data.mobile && String(error?.message || '').toLowerCase().includes('unique')) {
      return c.json({ error: 'This mobile number is already linked to another account.' }, 409);
    }
    throw error;
  }

  const user = await db.prepare(
    'SELECT id, name, email, mobile, date_of_birth, gender, state, district, address, candidate_category, role, status, created_at FROM users WHERE id = ?'
  ).bind(userId).first();
  return c.json({ success: true, user, emailChangeRequiresVerification: true });
});

app.get('/api/admin/students', authMiddleware, adminMiddleware, async (c) => {
  const rawLimit = Number(c.req.query('limit') || 100);
  const limit = Number.isSafeInteger(rawLimit) ? Math.min(Math.max(rawLimit, 1), 250) : 100;
  const rawSearch = String(c.req.query('q') || '').trim().toLowerCase().slice(0, 120);
  const db = c.get('db');
  await ensureSubscriptionTables(db);
  let query = 'SELECT u.id, u.name, u.email, u.role, u.status, u.created_at, u.updated_at, ' +
    '(SELECT COUNT(*) FROM student_profiles sp WHERE sp.user_id = u.id) AS profile_count, ' +
    '(SELECT COUNT(*) FROM results r WHERE r.student_id = u.id) AS result_count, ' +
    'us.plan_code AS subscription_plan_code, us.status AS subscription_status, ' +
    'us.ends_at AS subscription_ends_at, us.razorpay_payment_id AS subscription_payment_id ' +
    'FROM users u LEFT JOIN user_subscriptions us ON us.user_id = u.id';
  const values = [];
  if (rawSearch) { query += ' WHERE lower(u.name) LIKE ? OR lower(u.email) LIKE ?'; values.push('%' + rawSearch + '%', '%' + rawSearch + '%'); }
  query += ' ORDER BY u.created_at DESC LIMIT ?'; values.push(limit);
  const students = await c.get('db').prepare(query).bind(...values).all();
  return c.json({ success: true, students: students.results || [] });
});

app.get('/api/admin/students/:studentId/payments', authMiddleware, adminMiddleware, async (c) => {
  const studentId = Number(c.req.param('studentId'));
  if (!Number.isSafeInteger(studentId) || studentId <= 0) return c.json({ error: 'Invalid student ID.' }, 400);
  const db = c.get('db');
  await ensureSubscriptionTables(db);
  const [subscription, orders] = await Promise.all([
    db.prepare('SELECT user_id, plan_code, status, starts_at, ends_at, razorpay_payment_id, updated_at FROM user_subscriptions WHERE user_id = ? LIMIT 1').bind(studentId).first(),
    db.prepare('SELECT id, user_id, plan_code, razorpay_order_id, razorpay_payment_id, amount_paise, currency, status, receipt, created_at, paid_at FROM payment_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').bind(studentId).all(),
  ]);
  return c.json({ success: true, subscription: subscription || null, orders: orders.results || [] });
});

app.post('/api/admin/students/:studentId/subscription', authMiddleware, adminMiddleware, async (c) => {
  const studentId = Number(c.req.param('studentId'));
  if (!Number.isSafeInteger(studentId) || studentId <= 0) return c.json({ error: 'Invalid student ID.' }, 400);
  let body = {};
  try { body = await c.req.json(); } catch { body = {}; }
  const planCode = String(body?.planCode || 'annual').trim().toLowerCase();
  const plan = getPlanByCode(planCode);
  if (!plan) return c.json({ error: 'Invalid plan code.' }, 400);
  const hasDuration = body?.durationDays !== undefined && body?.durationDays !== null && String(body.durationDays).trim() !== '';
  let durationDays = null;
  if (hasDuration) {
    durationDays = Number(body.durationDays);
    if (!Number.isSafeInteger(durationDays) || durationDays < 1 || durationDays > 3650) {
      return c.json({ error: 'durationDays must be an integer between 1 and 3650.' }, 400);
    }
  }
  const cleanPaymentId = String(body?.paymentId || '').trim().slice(0, 120);
  const db = c.get('db');
  await ensureSubscriptionTables(db);
  const user = await db.prepare('SELECT id FROM users WHERE id = ? LIMIT 1').bind(studentId).first();
  if (!user) return c.json({ error: 'Student not found.' }, 404);
  let subscription = null;
  if (durationDays !== null) {
    const now = Date.now();
    const startsAt = new Date(now).toISOString();
    const endsAt = new Date(now + durationDays * 86400000).toISOString();
    const storedPaymentId = cleanPaymentId || 'admin_grant';
    await db.prepare(
      "INSERT INTO user_subscriptions (user_id, plan_code, status, starts_at, ends_at, razorpay_payment_id, updated_at) VALUES (?, ?, 'active', ?, ?, ?, datetime('now')) ON CONFLICT(user_id) DO UPDATE SET plan_code = excluded.plan_code, status = 'active', starts_at = excluded.starts_at, ends_at = excluded.ends_at, razorpay_payment_id = excluded.razorpay_payment_id, updated_at = datetime('now')"
    ).bind(studentId, plan.code, startsAt, endsAt, storedPaymentId).run();
    subscription = await db.prepare('SELECT user_id, plan_code, status, starts_at, ends_at, razorpay_payment_id, updated_at FROM user_subscriptions WHERE user_id = ? LIMIT 1').bind(studentId).first();
  } else {
    subscription = await activateSubscription(db, { userId: studentId, planCode: plan.code, razorpayPaymentId: cleanPaymentId || 'admin_grant' });
  }
  if (/^pay_/.test(cleanPaymentId)) {
    await db.prepare("UPDATE payment_orders SET status = 'paid', paid_at = COALESCE(paid_at, datetime('now')) WHERE razorpay_payment_id = ?").bind(cleanPaymentId).run();
  }
  return c.json({ success: true, subscription });
});

app.delete('/api/admin/students/:studentId/subscription', authMiddleware, adminMiddleware, async (c) => {
  const studentId = Number(c.req.param('studentId'));
  if (!Number.isSafeInteger(studentId) || studentId <= 0) return c.json({ error: 'Invalid student ID.' }, 400);
  const db = c.get('db');
  await ensureSubscriptionTables(db);
  await db.prepare('DELETE FROM user_subscriptions WHERE user_id = ?').bind(studentId).run();
  return c.json({ success: true, revoked: true });
});

app.patch('/api/admin/students/:studentId', authMiddleware, adminMiddleware, zValidator('json', adminStudentStatusSchema), async (c) => {
  const studentId = Number(c.req.param('studentId'));
  if (!Number.isSafeInteger(studentId) || studentId <= 0) return c.json({ error: 'Invalid student ID.' }, 400);
  if (studentId === Number(c.get('user').userId)) return c.json({ error: 'You cannot change your own account status here.' }, 400);
  const { status } = c.req.valid('json');
  const updated = await c.get('db').prepare("UPDATE users SET status = ?, updated_at = datetime('now') WHERE id = ? AND role = 'USER'").bind(status, studentId).run();
  if (updated.meta?.changes !== 1) return c.json({ error: 'Student not found or cannot be changed.' }, 404);
  const student = await c.get('db').prepare('SELECT id, name, email, role, status, created_at, updated_at FROM users WHERE id = ?').bind(studentId).first();
  return c.json({ success: true, student });
});

app.get('/api/admin/roles', authMiddleware, adminMiddleware, async (c) => {
  const db = c.get('db');
  const [roles, grants, counts] = await Promise.all([
    db.prepare('SELECT id, code, name, description, is_system FROM roles ORDER BY id').all(),
    db.prepare('SELECT rp.role_id, p.code, p.description FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id ORDER BY p.code').all(),
    db.prepare('SELECT role, COUNT(*) AS user_count FROM users GROUP BY role').all()
  ]);
  const grantsByRole = new Map();
  for (const grant of grants.results || []) {
    if (!grantsByRole.has(Number(grant.role_id))) grantsByRole.set(Number(grant.role_id), []);
    grantsByRole.get(Number(grant.role_id)).push({ code: grant.code, description: grant.description });
  }
  const countByRole = new Map((counts.results || []).map(item => [String(item.role).toUpperCase(), Number(item.user_count)]));
  const result = (roles.results || []).map(role => ({
    ...role,
    user_count: countByRole.get(String(role.code).toUpperCase()) || 0,
    permissions: grantsByRole.get(Number(role.id)) || []
  }));
  return c.json({ success: true, roles: result });
});

app.patch('/api/admin/users/:userId/role', authMiddleware, adminMiddleware, zValidator('json', adminRoleAssignmentSchema), async (c) => {
  const userId = Number(c.req.param('userId'));
  if (!Number.isSafeInteger(userId) || userId <= 0) return c.json({ error: 'Invalid user ID.' }, 400);
  const actor = c.get('user');
  if (actor.role !== 'SUPER_ADMIN') {
    return c.json({ error: 'Only a Super Admin can assign account roles.' }, 403);
  }
  const { role } = c.req.valid('json');
  if (actor.userId === userId) return c.json({ error: 'You cannot change your own role.' }, 400);

  const db = c.get('db');
  const target = await db.prepare('SELECT id, name, email, role, status FROM users WHERE id = ?').bind(userId).first();
  if (!target) return c.json({ error: 'User not found.' }, 404);
  const roleRecord = await db.prepare('SELECT id, code FROM roles WHERE code = ?').bind(role).first();
  if (!roleRecord) return c.json({ error: 'The selected role is not configured.' }, 400);

  await db.prepare('UPDATE users SET role = ?, updated_at = datetime(\'now\') WHERE id = ?')
    .bind(role, userId).run();
  await db.prepare('INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES (?, ?, ?) ON CONFLICT(user_id, role_id) DO NOTHING RETURNING user_id')
    .bind(userId, roleRecord.id, actor.userId).run();
  await db.prepare('DELETE FROM user_roles WHERE user_id = ? AND role_id <> ?')
    .bind(userId, roleRecord.id).run();
  await db.prepare("UPDATE user_sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL")
    .bind(userId).run();

  const updated = await db.prepare('SELECT id, name, email, role, status FROM users WHERE id = ?').bind(userId).first();
  return c.json({ success: true, user: updated, message: 'Role updated. The user must sign in again.' });
});

app.get('/api/admin/reports/exam-summary', authMiddleware, adminMiddleware, async (c) => { const db = c.get('db'); const examIdParam = String(c.req.query('examId') || '').trim(); const fromParam = String(c.req.query('from') || '').trim(); const toParam = String(c.req.query('to') || '').trim(); const conditions = []; const params = []; if (examIdParam !== '') { const eid = Number(examIdParam); if (!Number.isSafeInteger(eid) || eid <= 0) return c.json({ error: 'Invalid examId.' }, 400); conditions.push('COALESCE(sp.exam_id, e.id) = ?'); params.push(eid); } if (fromParam !== '') { if (!/^\d{4}-\d{2}-\d{2}$/.test(fromParam)) return c.json({ error: 'Invalid from date.' }, 400); conditions.push('date(r.created_at) >= ?'); params.push(fromParam); } if (toParam !== '') { if (!/^\d{4}-\d{2}-\d{2}$/.test(toParam)) return c.json({ error: 'Invalid to date.' }, 400); conditions.push('date(r.created_at) <= ?'); params.push(toParam); } const whereSql = conditions.length ? 'WHERE ' + conditions.join(' AND ') : ''; const baseFrom = 'FROM results r LEFT JOIN users u ON u.id = r.student_id LEFT JOIN student_profiles sp ON sp.id = r.examination_profile_id LEFT JOIN examinations e ON e.code = r.examination_code ' + whereSql; const agg = await db.prepare(`SELECT COUNT(*) AS totalAttempts, COUNT(DISTINCT r.student_id) AS uniqueStudents, AVG(r.net_wpm) AS avgNetWpm, MAX(r.net_wpm) AS maxNetWpm, AVG(r.accuracy) AS avgAccuracy, SUM(CASE WHEN LOWER(COALESCE(r.qualification, '')) = 'qualified' THEN 1 ELSE 0 END) AS passCount ${baseFrom}`).bind(...params).first(); const totalAttempts = Number(agg?.totalAttempts || 0); const passCount = Number(agg?.passCount || 0); const summary = { totalAttempts, uniqueStudents: Number(agg?.uniqueStudents || 0), avgNetWpm: agg?.avgNetWpm != null ? Number(Number(agg.avgNetWpm).toFixed(2)) : 0, maxNetWpm: agg?.maxNetWpm != null ? Number(Number(agg.maxNetWpm).toFixed(2)) : 0, avgAccuracy: agg?.avgAccuracy != null ? Number(Number(agg.avgAccuracy).toFixed(2)) : 0, passCount, passRate: totalAttempts > 0 ? Number(((passCount / totalAttempts) * 100).toFixed(2)) : 0 }; const { results: topRows = [] } = await db.prepare(`SELECT r.id, r.student_id, r.net_wpm, r.gross_wpm, r.accuracy, r.qualification, r.created_at, r.examination_code, u.name AS student_name, u.email AS student_email, COALESCE(e.name, r.examination_code) AS exam_name ${baseFrom} ORDER BY r.net_wpm DESC, r.accuracy DESC, r.created_at ASC LIMIT 25`).bind(...params).all(); const topPerformers = topRows.map(row => ({ id: row.id, studentId: row.student_id, studentName: row.student_name || 'Student', studentEmail: row.student_email || '', examName: row.exam_name || '', examinationCode: row.examination_code || '', netWpm: row.net_wpm, grossWpm: row.gross_wpm, accuracy: row.accuracy, qualified: String(row.qualification || '').toLowerCase() === 'qualified', createdAt: row.created_at })); return c.json({ success: true, summary, topPerformers }); }); app.get('/api/admin/audit-logs', authMiddleware, adminMiddleware, async (c) => {
  const rawLimit = Number(c.req.query('limit') || 100);
  const limit = Number.isSafeInteger(rawLimit) ? Math.min(Math.max(rawLimit, 1), 250) : 100;
  const logs = await c.get('db').prepare(
    'SELECT id, actor_user_id, action, resource_type, resource_id, before_data, after_data, ip_address, user_agent, correlation_id, created_at FROM admin_audit_logs ORDER BY created_at DESC LIMIT ?'
  ).bind(limit).all();
  return c.json({ success: true, logs: logs.results || [] });
});

app.get('/api/admin/exam-profiles', authMiddleware, adminMiddleware, async (c) => {
  const profiles = await c.get('db').prepare('SELECT sp.id, sp.user_id, u.name AS student_name, u.email AS student_email, sp.exam_id, e.code AS exam_code, e.name AS exam_name, e.status AS exam_status, sp.language, sp.keyboard, sp.priority, sp.qualification, sp.progress, sp.status, sp.plan, sp.profile_completion, sp.created_at, sp.updated_at FROM student_profiles sp JOIN users u ON u.id = sp.user_id JOIN examinations e ON e.id = sp.exam_id ORDER BY sp.created_at DESC LIMIT 250').all();
  return c.json({ success: true, profiles: (profiles.results || []).filter(profile => profile.exam_status === 'active' && isApprovedExamProfileCode(profile.exam_code)) });
});

app.get('/api/admin/exams', authMiddleware, adminMiddleware, async (c) => {
  const exams = await c.get('db').prepare('SELECT * FROM examinations ORDER BY display_order, name').all();
  const items = (exams.results || []).filter(exam => isApprovedExamProfileCode(exam.code)).map(exam => {
    const resolved = {};
    const native = getNativeExamProfile(exam);
    const aiims = getAiimsCreProfile(exam);
    const ahc = getAhcTypingProfile(exam);
    const delhiHcm = getDelhiPoliceHcmProfile(exam);
    const upPolice = getUpPoliceTypingProfile(exam);
    if (native) resolved.native_exam_config = native;
    if (aiims) resolved.aiims_cre_config = aiims;
    if (ahc) resolved.ahc_typing_config = ahc;
    if (delhiHcm) resolved.delhi_police_hcm_config = delhiHcm;
    if (upPolice) resolved.up_police_typing_config = upPolice;
    return { ...exam, resolved_configuration: resolved };
  });
  return c.json({ success: true, exams: items });
});

app.post('/api/admin/exams', authMiddleware, adminMiddleware, async (c) => {
  return c.json({ error: 'Creating examination profiles is disabled. Configure an existing approved profile instead.' }, 405);
});

app.patch('/api/admin/exams/:examId', authMiddleware, adminMiddleware, zValidator('json', examinationUpdateSchema), async (c) => {
  const examId = Number(c.req.param('examId'));
  if (!Number.isSafeInteger(examId) || examId <= 0) return c.json({ error: 'Invalid examination ID.' }, 400);
  const data = c.req.valid('json');
  const currentExam = await c.get('db').prepare('SELECT code FROM examinations WHERE id = ?').bind(examId).first();
  if (!currentExam) return c.json({ error: 'Examination not found.' }, 404);
  if (!isApprovedExamProfileCode(data.code || currentExam.code)) return c.json({ error: 'Only document-approved exam profiles can be configured or activated.' }, 400);
  const identity = await c.get('db').prepare('SELECT code, language FROM examinations WHERE id = ?').bind(examId).first();
  if ((data.code !== undefined && data.code !== identity.code) || (data.language !== undefined && data.language !== identity.language)) return c.json({ error: 'Examination profile code and language are immutable. Configure operational settings without changing profile identity.' }, 400);
  if (data.profileConfiguration !== undefined) {
    const current = await c.get('db').prepare('SELECT code, language FROM examinations WHERE id = ?').bind(examId).first();
    if (!current) return c.json({ error: 'Examination not found.' }, 404);
    if (String(current.code).startsWith('AHC_')) {
      const candidate = getAhcTypingProfile({ code: current.code, profile_configuration: data.profileConfiguration });
      if (!candidate || candidate.language !== current.language || candidate.inputMode !== 'screen-to-screen' || (current.language === 'Hindi' && (candidate.keyboardOptions.length !== 1 || candidate.keyboardOptions[0] !== 'Mangal Inscript')) || candidate.wordHighlightingEnabled !== false || candidate.errorHighlightingEnabled !== false || candidate.autoScrollEnabled !== false || candidate.backspaceAllowed !== true || (String(current.code).startsWith('AHC_STENO_') && (candidate.shorthandComponent?.status !== 'pending' || candidate.shorthandComponent?.maximumMarks !== 50)) || !Number.isInteger(candidate.durationSeconds) || candidate.durationSeconds < 60 || candidate.durationSeconds % 60 !== 0 || !Number.isInteger(candidate.targetWords) || candidate.targetWords < 1 || !Number.isFinite(candidate.minimumNetWpm) || candidate.minimumNetWpm < 0 || candidate.minimumNetWpm > 500 || !Number.isFinite(candidate.maximumMarks) || candidate.maximumMarks <= 0 || !Number.isFinite(candidate.minimumMarks) || candidate.minimumMarks < 0 || candidate.minimumMarks > candidate.maximumMarks || !candidate.passageFormats.length || candidate.passageFormats.some(value => !['normal','continuous','paragraph','tabbed'].includes(value)) || !Array.isArray(candidate.keyboardOptions) || ['wordHighlightingEnabled','errorHighlightingEnabled','autoScrollEnabled','backspaceAllowed'].some(field => typeof candidate[field] !== 'boolean')) {
        return c.json({ error: 'AHC TypingSkillZone practice configuration is invalid. Check duration, target words, speed, marks, keyboard and interface settings.' }, 400);
      }
    }
    if (String(current.code).startsWith('AIIMS_CRE_')) {
      const candidate = getAiimsCreProfile({ code: current.code, profile_configuration: data.profileConfiguration });
      if (!candidate || !Number.isInteger(candidate.durationSeconds) || candidate.durationSeconds < 60 || candidate.durationSeconds % 60 !== 0 || !Number.isInteger(candidate.minimumKeystrokes) || candidate.minimumKeystrokes < 1 || (candidate.minimumNetWpm !== null && (!Number.isFinite(candidate.minimumNetWpm) || candidate.minimumNetWpm < 0 || candidate.minimumNetWpm > 500)) || !Number.isFinite(candidate.penaltyStrokesPerMistake) || candidate.penaltyStrokesPerMistake < 0 || !candidate.passageFormats.length || candidate.passageFormats.some(value => !['paragraph', 'tabbed'].includes(value)) || !Array.isArray(candidate.keyboardOptions) || !Array.isArray(candidate.posts) || ['wordHighlightingEnabled', 'errorHighlightingEnabled', 'autoScrollEnabled', 'backspaceAllowed'].some(field => typeof candidate[field] !== 'boolean')) {
        return c.json({ error: 'AIIMS CRE configuration is invalid. Check duration, keystroke/WPM gates, penalty, keyboard options and passage formats.' }, 400);
      }
    }
    if (String(current.code).startsWith('DELHI_POLICE_HCM_')) {
      const candidate = getDelhiPoliceHcmProfile({ code: current.code, profile_configuration: data.profileConfiguration });
      const expectedLanguage = String(current.code).endsWith('_HI') ? 'Hindi' : 'English';
      if (!candidate || candidate.language !== expectedLanguage || !candidate.configurationValid
        || candidate.durationSeconds !== 600
        || candidate.minimumWords !== (expectedLanguage === 'Hindi' ? 350 : 400)
        || candidate.minimumNetWpm !== (expectedLanguage === 'Hindi' ? 25 : 30)
        || candidate.minimumKeystrokes !== (expectedLanguage === 'Hindi' ? 1750 : 2000)
        || candidate.maximumMarks !== 25 || candidate.minimumMarks !== 10
        || candidate.inputMode !== 'paper-to-screen'
        || candidate.backspaceAllowed !== true || candidate.retypeAllowed !== true
        || candidate.evaluationMode !== 'whole-word' || candidate.errorPenaltyWpm !== 1) {
        return c.json({ error: 'Delhi Police HCM configuration is invalid. Check language, 10-minute duration, passage minimum, net-WPM threshold, marks, input mode, editing and whole-word scoring rules.' }, 400);
      }
    }
    if (String(current.code).startsWith('UP_POLICE_')) {
      const override = data.profileConfiguration?.up_police_typing_config || {};
      const baseProfile = getUpPoliceTypingProfile(current.code);
      const keyboardOptionsAllowed = override.keyboardOptions === undefined ||
        (Array.isArray(override.keyboardOptions) &&
          JSON.stringify(override.keyboardOptions) === JSON.stringify(baseProfile?.keyboardOptions));
      const defaultKeyboardAllowed = override.defaultKeyboard === undefined ||
        override.defaultKeyboard === baseProfile?.defaultKeyboard;
      const numberWithin = (value, min, max) => value == null || (Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max);
      if (!baseProfile || !keyboardOptionsAllowed || !defaultKeyboardAllowed ||
          (override.durationSeconds !== undefined && (!Number.isInteger(Number(override.durationSeconds)) || Number(override.durationSeconds) < 60 || Number(override.durationSeconds) > 10800)) ||
          !numberWithin(override.minimumWpm ?? override.minimumNetWpm, 0, 500) ||
          !numberWithin(override.accuracyThreshold, 0, 100) ||
          (override.backspaceAllowed !== undefined && typeof override.backspaceAllowed !== 'boolean')) {
        return c.json({ error: 'UP Police profile configuration is invalid. Keyboard layouts must match the approved language-specific keyboard for this profile; check duration, speed, accuracy and editing controls.' }, 400);
      }
    }
    if (String(current.code).startsWith('CAPF_') || String(current.code).startsWith('SSC_') || String(current.code).startsWith('RRB_')) {
      const candidate = getNativeExamProfile({ code: current.code, profile_configuration: data.profileConfiguration });
      const base = getNativeExamProfile(current.code);
      const numberWithin = (value, min, max) => value == null || (Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max);
      const integerWithin = (value, min, max) => value == null || (Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max);
      const allowedFormats = Array.isArray(base?.passageFormats) ? base.passageFormats : [];
      const validFormats = Array.isArray(candidate?.passageFormats) && candidate.passageFormats.length > 0 &&
        candidate.passageFormats.every(value => allowedFormats.includes(value));
      const allowedModes = Array.isArray(base?.inputModeOptions) && base.inputModeOptions.length ? base.inputModeOptions : [base?.inputMode].filter(Boolean);
      const nativeOverride = data.profileConfiguration?.native_exam_config || {};
      const validMode = (!candidate?.inputMode || allowedModes.includes(candidate.inputMode)) &&
        (nativeOverride.inputMode === undefined || allowedModes.includes(nativeOverride.inputMode));
      const validModeOptions = nativeOverride.inputModeOptions === undefined || (
        Array.isArray(nativeOverride.inputModeOptions) && nativeOverride.inputModeOptions.length > 0 &&
        nativeOverride.inputModeOptions.every(value => allowedModes.includes(value))
      );
      const validCompletionPolicy = base?.requireFullPassageCompletion !== true ||
        nativeOverride.requireFullPassageCompletion === undefined || nativeOverride.requireFullPassageCompletion === true;
      const validEditingControls = [
        'backspaceRule', 'backspaceAllowed', 'deleteAllowed',
        'arrowKeysAllowed', 'pasteDisabled', 'retypeAllowed'
      ].every(key => nativeOverride[key] === undefined || nativeOverride[key] === base?.[key]);
      const validScoringOverrides = [
        ['errorAllowancePercentage', 0, 100, false],
        ['errorRelaxationPercentage', 0, 100, false],
        ['excessErrorPenaltyWords', 0, 1000, true]
      ].every(([key, minimum, maximum, integer]) => {
        if (nativeOverride[key] === undefined) return true;
        const value = Number(nativeOverride[key]);
        return Number.isFinite(value) && value >= minimum && value <= maximum && (!integer || Number.isInteger(value));
      });
      const booleans = ['backspaceAllowed','deleteAllowed','arrowKeysAllowed','pasteDisabled','wordHighlightingEnabled','errorHighlightingEnabled','autoScrollEnabled','retypeAllowed','keyboardLockedAtStart','languageChoiceLocked','fontFamilyLocked','practiceOnly','requireFullPassageCompletion'];
      const invalidBoolean = booleans.some(field => candidate?.[field] !== undefined && typeof candidate[field] !== 'boolean');
      const allowedKeyboards = Array.isArray(base?.keyboardOptions) ? base.keyboardOptions : [];
      const invalidKeyboard = !Array.isArray(candidate?.keyboardOptions) || candidate.keyboardOptions.length > 8 ||
        (allowedKeyboards.length > 0 && candidate.keyboardOptions.length === 0) ||
        candidate.keyboardOptions.some(value => typeof value !== 'string' || !value.trim() || value.length > 64 || !allowedKeyboards.includes(value)) ||
        (candidate.defaultKeyboard != null && !candidate.keyboardOptions.includes(candidate.defaultKeyboard));
      const allowedFonts = Array.isArray(base?.fontFamilyOptions) ? base.fontFamilyOptions : [];
      const invalidFont = !Array.isArray(candidate?.fontFamilyOptions) ||
        (allowedFonts.length > 0 && candidate.fontFamilyOptions.length === 0) ||
        candidate.fontFamilyOptions.some(value => typeof value !== 'string' || !value.trim() || value.length > 64 || !allowedFonts.includes(value)) ||
        (candidate.defaultFontFamily != null && !candidate.fontFamilyOptions.includes(candidate.defaultFontFamily));
      const allowedCategories = base?.errorLimitsByCategory && typeof base.errorLimitsByCategory === 'object'
        ? Object.keys(base.errorLimitsByCategory) : [];
      const invalidCategoryLimits = candidate?.errorLimitsByCategory != null &&
        (allowedCategories.length === 0 || typeof candidate.errorLimitsByCategory !== 'object' || Array.isArray(candidate.errorLimitsByCategory) ||
         Object.entries(candidate.errorLimitsByCategory).some(([category, value]) =>
           !allowedCategories.includes(category) || !numberWithin(value, 0, 100)));
      if (!candidate || !validFormats || !validMode || !validModeOptions || !validCompletionPolicy || !validEditingControls || !validScoringOverrides || invalidBoolean || invalidKeyboard || invalidFont || invalidCategoryLimits ||
          !integerWithin(candidate.durationSeconds, 60, 10800) ||
          (candidate.durationSeconds != null && Number(candidate.durationSeconds) % 60 !== 0) ||
          !numberWithin(candidate.minimumWpm, 0, 500) || !numberWithin(candidate.minimumNetWpm, 0, 500) ||
          !numberWithin(candidate.minimumKeystrokesPerHour, 0, 1000000) ||
          !numberWithin(candidate.minimumNetKeystrokesPerHour, 0, 1000000) ||
          !integerWithin(candidate.minimumKeystrokes, 1, 1000000) ||
          !integerWithin(candidate.minimumAttemptedWords, 1, 100000) ||
          !integerWithin(candidate.targetWords, 1, 100000) ||
          !numberWithin(candidate.maximumErrorPercentage, 0, 100) ||
          !numberWithin(candidate.errorAllowancePercentage, 0, 100) ||
          !numberWithin(candidate.errorRelaxationPercentage, 0, 100) ||
          !integerWithin(candidate.excessErrorPenaltyWords, 0, 1000)) {
        return c.json({ error: 'Native examination profile configuration is invalid. Check duration, scoring thresholds, keyboard options, passage formats and interface controls.' }, 400);
      }
    }
  }
  const columns = { code: 'code', name: 'name', description: 'description', language: 'language', keyboard: 'keyboard', durationMinutes: 'duration_minutes', passingWpm: 'passing_wpm', passingAccuracy: 'passing_accuracy', evaluationMode: 'evaluation_mode', errorPenalty: 'error_penalty', maxErrors: 'max_errors', backspaceAllowed: 'backspace_allowed', deleteAllowed: 'delete_allowed', arrowKeysAllowed: 'arrow_keys_allowed', pasteDisabled: 'paste_disabled', showErrorsLive: 'show_errors_live', passageFormat: 'passage_format', inputMode: 'input_mode', status: 'status', displayOrder: 'display_order', profileConfiguration: 'profile_configuration' };
  const booleanFields = new Set(['backspaceAllowed', 'deleteAllowed', 'arrowKeysAllowed', 'pasteDisabled', 'showErrorsLive']);
  const assignments = []; const values = [];
  for (const [key, column] of Object.entries(columns)) if (data[key] !== undefined) { assignments.push(column + ' = ?'); values.push(booleanFields.has(key) ? (data[key] ? 1 : 0) : key === 'profileConfiguration' ? JSON.stringify(data[key]) : data[key]); }
  values.push(examId);
  try {
    const updated = await c.get('db').prepare('UPDATE examinations SET ' + assignments.join(', ') + ' WHERE id = ?').bind(...values).run();
    if (updated.meta?.changes !== 1) return c.json({ error: 'Examination not found.' }, 404);
  } catch (error) {
    if (String(error?.message || '').toLowerCase().includes('unique')) return c.json({ error: 'An examination with this code already exists.' }, 409);
    throw error;
  }
  const exam = await c.get('db').prepare('SELECT * FROM examinations WHERE id = ?').bind(examId).first();
  return c.json({ success: true, exam });
});

app.get('/api/admin/diagnostics', authMiddleware, adminMiddleware, async (c) => {
  const db = c.get('db');
  const checks = [];
  const check = (name, status, detail) => checks.push({ name, status, detail });
  try {
    const result = await db.prepare('SELECT 1 AS ok').first();
    check('Cloudflare D1 connection', Number(result?.ok) === 1 ? 'ok' : 'failed',
      Number(result?.ok) === 1 ? 'Database query completed successfully.' : 'Database health query returned an unexpected value.');
  } catch {
    check('Cloudflare D1 connection', 'failed', 'Database health query failed.');
  }
  const requiredTables = ['users', 'examinations', 'passages', 'student_profiles', 'practice_sessions', 'results', 'admin_audit_logs'];
  try {
    const tableRows = await db.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('users','examinations','passages','student_profiles','practice_sessions','results','admin_audit_logs')"
    ).all();
    const available = new Set((tableRows.results || []).map(row => row.name));
    for (const table of requiredTables) {
      check('Database table: ' + table, available.has(table) ? 'ok' : 'failed',
        available.has(table) ? 'Required application table is present.' : 'Required application table is missing.');
    }
  } catch {
    check('Database schema inspection', 'failed', 'Unable to inspect the application schema.');
  }
  try {
    const counts = await db.prepare(
      "SELECT (SELECT COUNT(*) FROM examinations WHERE status = 'active') AS active_examinations, (SELECT COUNT(*) FROM passages WHERE status = 'published') AS published_passages, (SELECT COUNT(*) FROM passages WHERE status = 'draft') AS draft_passages, (SELECT COUNT(*) FROM passages WHERE status = 'scheduled') AS scheduled_passages"
    ).first();
    check('Active examination catalogue', Number(counts?.active_examinations) > 0 ? 'ok' : 'warning',
      Number(counts?.active_examinations || 0) + ' active examination profile(s).');
    check('Published passage availability', Number(counts?.published_passages) > 0 ? 'ok' : 'warning',
      Number(counts?.published_passages || 0) + ' published passage(s) available.');
    check('Draft and scheduled passages', 'info',
      Number(counts?.draft_passages || 0) + ' draft; ' + Number(counts?.scheduled_passages || 0) + ' scheduled.');
  } catch {
    check('Application data summary', 'failed', 'Unable to read examination and passage summary.');
  }
  const failed = checks.filter(item => item.status === 'failed').length;
  const warnings = checks.filter(item => item.status === 'warning').length;
  return c.json({
    success: failed === 0,
    status: failed ? 'degraded' : warnings ? 'attention' : 'healthy',
    checkedAt: new Date().toISOString(),
    checks,
    summary: { total: checks.length, passed: checks.filter(item => item.status === 'ok').length, warnings, failed }
  });
});

app.get('/api/admin/dashboard', authMiddleware, adminMiddleware, async (c) => {
  const db = c.get('db');
  const counts = await db.prepare("SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM users WHERE status = 'active') AS active_users, (SELECT COUNT(*) FROM users WHERE status = 'pending') AS pending_users, (SELECT COUNT(*) FROM examinations) AS examinations, (SELECT COUNT(*) FROM examinations WHERE status = 'active') AS active_examinations, (SELECT COUNT(*) FROM institutes) AS institutes, (SELECT COUNT(*) FROM passages) AS passages, (SELECT COUNT(*) FROM passages WHERE status = 'published') AS published_passages, (SELECT COUNT(*) FROM results) AS results").first();
  const activity = await db.prepare("SELECT 'user' AS kind, id, name AS label, email AS detail, status, created_at FROM users ORDER BY created_at DESC LIMIT 5").all();
  const recentResults = await db.prepare("SELECT r.id, r.examination_code, r.net_wpm, r.accuracy, r.created_at, u.name AS student_name FROM results r JOIN users u ON u.id = r.student_id ORDER BY r.created_at DESC LIMIT 8").all();
  const roles = await db.prepare('SELECT role, COUNT(*) AS user_count FROM users GROUP BY role ORDER BY role').all();
  return c.json({ success: true, counts: counts || {}, roles: roles.results || [], activity: activity.results || [], recentResults: recentResults.results || [] });
});

async function resolvePassageAssignmentTarget(db, target) {
  const id = String(target.id);
  if (target.type === 'student') {
    return Boolean(await db.prepare('SELECT id FROM users WHERE id = ?').bind(Number(id)).first());
  }
  if (target.type === 'profile') {
    return Boolean(await db.prepare('SELECT id FROM student_profiles WHERE id = ?').bind(Number(id)).first());
  }
  if (target.type === 'exam') {
    return Boolean(await db.prepare('SELECT id FROM examinations WHERE id = ?').bind(Number(id)).first());
  }
  if (target.type === 'institute') {
    return Boolean(await db.prepare('SELECT id FROM institutes WHERE id = ?').bind(Number(id)).first());
  }
  if (target.type === 'group') {
    return Boolean(await db.prepare("SELECT id FROM student_groups WHERE id = ? AND status = 'active'").bind(Number(id)).first());
  }
  if (target.type === 'batch') {
    const separator = id.indexOf(':');
    if (separator < 1) return false;
    const instituteId = Number(id.slice(0, separator));
    const batchName = id.slice(separator + 1);
    if (!Number.isSafeInteger(instituteId) || !batchName) return false;
    return Boolean(await db.prepare("SELECT id FROM institute_memberships WHERE institute_id = ? AND batch_name = ? AND status = 'active' LIMIT 1").bind(instituteId, batchName).first());
  }
  return target.type === 'plan' && ['free','basic','standard','pro','premium','institute'].includes(id.toLowerCase());
}

function dateForSql(value) {
  return value ? new Date(value).toISOString().slice(0, 19).replace('T', ' ') : null;
}

async function assignPassageTargets(db, passageId, targets, actorId, startsAt, endsAt) {
  let inserted = 0;
  const invalid = [];
  for (const target of targets) {
    if (!(await resolvePassageAssignmentTarget(db, target))) {
      invalid.push(target.type + ':' + target.id);
      continue;
    }
    await db.prepare(
      "INSERT INTO passage_assignments (passage_id, target_type, target_id, starts_at, ends_at, status, created_by, created_at, updated_at) " +
      "VALUES (?, ?, ?, ?, ?, 'active', ?, datetime('now'), datetime('now')) " +
      "ON CONFLICT(passage_id, target_type, target_id) DO UPDATE SET starts_at = excluded.starts_at, ends_at = excluded.ends_at, status = 'active', updated_at = datetime('now')"
    ).bind(passageId, target.type, String(target.id), dateForSql(startsAt), dateForSql(endsAt), actorId).run();
    inserted += 1;
  }
  return { inserted, invalid };
}

app.get('/api/admin/passages', authMiddleware, adminMiddleware, async (c) => {
  const rawLimit = Number(c.req.query('limit') || 250);
  const limit = Number.isSafeInteger(rawLimit) ? Math.min(Math.max(rawLimit, 1), 2000) : 250;
  const query = String(c.req.query('q') || '').trim().slice(0, 100);
  const status = String(c.req.query('status') || 'all');
  const examId = Number(c.req.query('examId') || 0);
  const month = Number(c.req.query('month') || 0);
  const year = Number(c.req.query('year') || 0);
  const rows = await c.get('db').prepare(
    "SELECT p.*, e.code AS exam_code, e.name AS exam_name FROM passages p JOIN examinations e ON e.id = p.exam_id " +
    "WHERE (? = 'all' OR p.status = ?) AND (? = 0 OR p.exam_id = ?) AND (? = 0 OR p.month = ?) AND (? = 0 OR p.year = ?) " +
    "AND (? = '' OR lower(p.title) LIKE lower(?) OR lower(e.name) LIKE lower(?) OR CAST(p.passage_number AS TEXT) LIKE ?) " +
    "ORDER BY e.display_order, p.year DESC, p.month DESC, p.display_order, p.passage_number LIMIT ?"
  ).bind(status, status, examId, examId, month, month, year, year, query, '%' + query + '%', '%' + query + '%', '%' + query + '%', limit).all();
  const countRow = await c.get('db').prepare("SELECT COUNT(*) AS total FROM passages p JOIN examinations e ON e.id = p.exam_id WHERE (? = 'all' OR p.status = ?) AND (? = 0 OR p.exam_id = ?) AND (? = 0 OR p.month = ?) AND (? = 0 OR p.year = ?) AND (? = '' OR lower(p.title) LIKE lower(?) OR lower(e.name) LIKE lower(?) OR CAST(p.passage_number AS TEXT) LIKE ?)").bind(status, status, examId, examId, month, month, year, year, query, '%' + query + '%', '%' + query + '%', '%' + query + '%').first(); return c.json({ success: true, passages: rows.results || [], total: Number(countRow?.total || 0) });
});

app.get('/api/admin/passages/:passageId/versions', authMiddleware, adminMiddleware, async (c) => {
  const passageId = Number(c.req.param('passageId'));
  if (!Number.isSafeInteger(passageId) || passageId <= 0) return c.json({ error: 'Invalid passage ID.' }, 400);
  const rows = await c.get('db').prepare(
    'SELECT id, passage_id, version_number, source_filename, source_mime_type, source_sha256, source_format, change_reason, created_by, created_at, length(source_content) AS character_count FROM passage_source_versions WHERE passage_id = ? ORDER BY version_number DESC'
  ).bind(passageId).all();
  return c.json({ success: true, versions: rows.results || [] });
});

app.get('/api/admin/passages/next-number', authMiddleware, adminMiddleware, async (c) => {
  const examId = Number(c.req.query('examId'));
  if (!Number.isSafeInteger(examId) || examId <= 0) return c.json({ error: 'A valid examination profile is required.' }, 400);
  const exam = await c.get('db').prepare('SELECT id FROM examinations WHERE id = ?').bind(examId).first();
  if (!exam) return c.json({ error: 'Examination not found.' }, 404);
  const highest = await c.get('db').prepare('SELECT MAX(passage_number) AS last_number FROM passages WHERE exam_id = ?').bind(examId).first();
  return c.json({ success: true, nextNumber: Number(highest?.last_number || 0) + 1 });
});

app.post('/api/admin/passages/import', authMiddleware, adminMiddleware, zValidator('json', passageImportSchema), async (c) => {
  const db = c.get('db');
  const data = c.req.valid('json');
  const exam = await db.prepare('SELECT id, language, name, code, profile_configuration FROM examinations WHERE id = ?').bind(data.examId).first();
  if (!exam) return c.json({ error: 'Examination not found.' }, 404);
  if (String(exam.code || '').startsWith('AIIMS_CRE_')) {
    const storedConfiguration = await db.prepare('SELECT profile_configuration FROM examinations WHERE id = ?').bind(data.examId).first();
    exam.profile_configuration = storedConfiguration?.profile_configuration || '{}';
  }
  if (String(exam.language).toLowerCase() !== data.language.toLowerCase()) return c.json({ error: 'Passage language must match the examination language.' }, 400);
  const highest = await db.prepare('SELECT MAX(passage_number) AS last_number FROM passages WHERE exam_id = ?').bind(data.examId).first();
  let nextNumber = data.passageNumber || (Number(highest?.last_number || 0) + 1);
  const created = [];
  const rejected = [];
  for (const [fileIndex, file] of data.files.entries()) {
    let candidateNumber = nextNumber;
    try {
      const fileFormat = file.format || data.format;
      const aiimsValidationError = validateExamPassageRules(exam, file.content, fileFormat, file.formatterConfig || data.formatterConfig);
      if (aiimsValidationError) throw new Error(aiimsValidationError);
      let passage = null;
      // The unique database constraint is the final concurrency guard. If
      // another administrator wins the same number, retry the next one.
      while (!passage && candidateNumber <= 100000) {
        const occupied = await db.prepare(
          'SELECT id FROM passages WHERE exam_id = ? AND passage_number = ? LIMIT 1'
        ).bind(data.examId, candidateNumber).first();
        if (occupied) {
          candidateNumber += 1;
          continue;
        }
        // Canonical title for every passage uploaded under the selected examination profile.
        const generatedTitle = String(exam.name || exam.code || 'Examination').trim() +
          ' - Passage ' + String(candidateNumber).padStart(2, '0');
        try {
          passage = await insertPassage(db, {
            examId: data.examId,
            passageNumber: candidateNumber,
            title: generatedTitle,
            content: file.content,
            originalContent: file.originalContent,
            sourceFilename: file.sourceFilename,
            sourceMimeType: file.sourceMimeType,
            sourceSha256: file.sourceSha256,
            sourceFormat: file.sourceFormat,
            language: data.language,
            month: data.month,
            year: data.year,
            format: file.format || data.format,
            formatterConfig: file.formatterConfig || data.formatterConfig,
            difficulty: file.difficulty || data.difficulty,
            estimatedDurationSeconds: data.estimatedDurationSeconds,
            status: 'draft',
            displayOrder: candidateNumber
          }, c.get('user').userId, exam, candidateNumber);
        } catch (insertError) {
          const message = String(insertError?.message || insertError);
          const isNumberConflict = /passage_number|passages_exam_id_passage_number/i.test(message) &&
            /(unique|duplicate|constraint)/i.test(message);
          if (!isNumberConflict) throw insertError;
          candidateNumber += 1;
        }
      }
      if (!passage) throw new Error('No unused passage number remains for this examination.');
      created.push(passage);
      nextNumber = candidateNumber + 1;
    } catch (error) {
      // Do not repeatedly retry a failed number for later files in this batch.
      nextNumber = Math.min(100001, Math.max(nextNumber, candidateNumber + 1));
      rejected.push({ index: fileIndex, filename: file.sourceFilename, error: String(error?.message || 'Import failed') });
    }
  }
  return c.json({ success: rejected.length === 0, imported: created.length, rejected, passages: created }, rejected.length ? 207 : 201);
});

app.post('/api/admin/passages/import-batch', authMiddleware, adminMiddleware, zValidator('json', passageBatchImportSchema), async (c) => {
  const db = c.get('db');
  const data = c.req.valid('json');
  const groupResults = [];
  const allCreated = [];
  for (const group of data.groups) {
    const created = [];
    const rejected = [];
    const skipped = [];
    try {
      const exam = await db.prepare(
        'SELECT id, language, name, code, profile_configuration FROM examinations WHERE id = ?'
      ).bind(group.examId).first();
      if (!exam) throw new Error('Examination profile not found.');
      if (!isApprovedExamProfileCode(exam.code)) throw new Error('This examination profile is not approved for passage imports.');
      if (String(exam.language || '').trim().toLowerCase() !== group.language.trim().toLowerCase()) {
        throw new Error('Passage language must match the examination profile language.');
      }
      if (String(exam.code || '').startsWith('AIIMS_CRE_')) {
        exam.profile_configuration = exam.profile_configuration || '{}';
      }
      const highest = await db.prepare(
        'SELECT MAX(passage_number) AS last_number FROM passages WHERE exam_id = ?'
      ).bind(group.examId).first();
      let nextNumber = Number(highest?.last_number || 0) + 1;
      for (const [fileIndex, file] of group.files.entries()) {
        let candidateNumber = nextNumber;
        try {
          if (file.sourceSha256) {
            const existing = await db.prepare(
              'SELECT id, passage_number, title, status FROM passages WHERE exam_id = ? AND source_sha256 = ? AND source_content = ? LIMIT 1'
            ).bind(group.examId, file.sourceSha256.toLowerCase(), file.originalContent).first();
            if (existing) {
              skipped.push({ index: fileIndex, filename: file.sourceFilename, passageId: Number(existing.id), passageNumber: Number(existing.passage_number), reason: 'This source file was already imported into this profile.' });
              continue;
            }
          }
          const fileFormat = file.format || group.format;
          const fileConfig = file.formatterConfig || group.formatterConfig;
          const validationError = validateExamPassageRules(exam, file.content, fileFormat, fileConfig);
          if (validationError) throw new Error(validationError);
          let passage = null;
          while (!passage && candidateNumber <= 100000) {
            const occupied = await db.prepare(
              'SELECT id FROM passages WHERE exam_id = ? AND passage_number = ? LIMIT 1'
            ).bind(group.examId, candidateNumber).first();
            if (occupied) { candidateNumber += 1; continue; }
            const generatedTitle = String(exam.name || exam.code || 'Examination').trim() +
              ' - Passage ' + String(candidateNumber).padStart(2, '0');
            try {
              passage = await insertPassage(db, {
                examId: group.examId,
                passageNumber: candidateNumber,
                title: generatedTitle,
                content: file.content,
                originalContent: file.originalContent,
                sourceFilename: file.sourceFilename,
                sourceMimeType: file.sourceMimeType,
                sourceSha256: file.sourceSha256?.toLowerCase(),
                sourceFormat: file.sourceFormat,
                language: group.language,
                month: group.month,
                year: group.year,
                format: fileFormat,
                formatterConfig: fileConfig,
                difficulty: file.difficulty || group.difficulty,
                estimatedDurationSeconds: group.estimatedDurationSeconds,
                status: 'draft',
                displayOrder: candidateNumber
              }, c.get('user').userId, exam, candidateNumber);
            } catch (insertError) {
              const message = String(insertError?.message || insertError);
              const numberConflict = /passage_number|passages_exam_id_passage_number/i.test(message) &&
                /(unique|duplicate|constraint)/i.test(message);
              if (!numberConflict) throw insertError;
              candidateNumber += 1;
            }
          }
          if (!passage) throw new Error('No unused passage number remains for this profile.');
          created.push(passage);
          nextNumber = candidateNumber + 1;
        } catch (error) {
          // Failed candidates do not consume passage numbers; only a successful
          // insert advances nextNumber below. The next valid file may reuse this slot.
          rejected.push({ index: fileIndex, filename: file.sourceFilename, error: String(error?.message || 'Import failed') });
        }
      }
      groupResults.push({ examId: group.examId, examCode: exam.code, examName: exam.name, imported: created.length, skipped: skipped.length, rejected: rejected.length, passages: created, skippedFiles: skipped, rejectedFiles: rejected });
      allCreated.push(...created);
    } catch (error) {
      const message = String(error?.message || 'Profile import failed');
      const existingExam = await db.prepare('SELECT id FROM examinations WHERE id = ?').bind(group.examId).first();
      for (const file of group.files) {
        try {
          const fingerprint = await passageContentFingerprint(file.originalContent);
          await db.prepare(
            "INSERT OR IGNORE INTO passage_import_batch_files (batch_id, client_file_id, exam_id, source_filename, source_sha256, content_fingerprint) VALUES (?, ?, ?, ?, ?, ?)"
          ).bind(batchId, file.clientFileId, existingExam?.id ?? null, file.sourceFilename, file.sourceSha256?.toLowerCase() || null, fingerprint).run();
          await db.prepare(
            "UPDATE passage_import_batch_files SET status = 'failed', error_message = ?, lease_until = NULL, lease_token = NULL, updated_at = datetime('now') WHERE batch_id = ? AND client_file_id = ? AND status = 'pending' AND passage_id IS NULL"
          ).bind(message.slice(0, 500), batchId, file.clientFileId).run();
        } catch {
          // Preserve the original group failure in the response. A later retry
          // can register the candidate again if checkpoint storage was unavailable.
        }
      }
      groupResults.push({ examId: group.examId, imported: 0, skipped: 0, rejected: group.files.length, passages: [], skippedFiles: [], rejectedFiles: group.files.map((file, index) => ({ index, filename: file.sourceFilename, error: message })) });
    }
  }
  const imported = allCreated.length;
  const rejected = groupResults.reduce((sum, group) => sum + group.rejected, 0);
  const skipped = groupResults.reduce((sum, group) => sum + group.skipped, 0);
  return c.json({ success: rejected === 0, imported, skipped, rejected, groups: groupResults }, rejected ? 207 : 201);
});

app.post('/api/admin/passages/import-batch-resumable', authMiddleware, adminMiddleware, zValidator('json', resumablePassageBatchImportSchema), async (c) => {
  const db = c.get('db');
  const data = c.req.valid('json');
  const userId = Number(c.get('user').userId);
  const batchId = data.batchId;
  await db.prepare(
    "INSERT OR IGNORE INTO passage_import_batches (batch_id, created_by, expected_files, expires_at) VALUES (?, ?, 0, datetime('now', '+7 days'))"
  ).bind(batchId, userId).run();
  const ownedBatch = await db.prepare(
    'SELECT batch_id, status, expires_at FROM passage_import_batches WHERE batch_id = ? AND created_by = ?'
  ).bind(batchId, userId).first();
  if (!ownedBatch) return c.json({ error: 'Import batch is unavailable.' }, 404);
  if (Date.parse(String(ownedBatch.expires_at).replace(' ', 'T') + 'Z') <= Date.now()) {
    await db.prepare(
      "UPDATE passage_import_batches SET status = 'expired', updated_at = datetime('now') WHERE batch_id = ? AND created_by = ?"
    ).bind(batchId, userId).run();
    return c.json({ error: 'This import batch has expired. Start a new batch to continue.' }, 410);
  }
  await db.prepare(
    "UPDATE passage_import_batches SET status = 'processing', updated_at = datetime('now') WHERE batch_id = ? AND created_by = ?"
  ).bind(batchId, userId).run();

  const groupResults = [];
  const allCreated = [];
  for (const group of data.groups) {
    const created = [], rejected = [], skipped = [];
    try {
      const exam = await db.prepare(
        'SELECT id, language, name, code, profile_configuration FROM examinations WHERE id = ?'
      ).bind(group.examId).first();
      if (!exam) throw new Error('Examination profile not found.');
      if (!isApprovedExamProfileCode(exam.code)) throw new Error('This examination profile is not approved for passage imports.');
      if (String(exam.language || '').trim().toLowerCase() !== group.language.trim().toLowerCase()) {
        throw new Error('Passage language must match the examination profile language.');
      }
      for (const [fileIndex, file] of group.files.entries()) {
        const clientFileId = file.clientFileId;
        const sourceHash = file.sourceSha256?.toLowerCase() || null;
        const contentFingerprint = await passageContentFingerprint(file.originalContent);
        let claimed = false;
        const leaseToken = crypto.randomUUID();
        try {
          await db.prepare(
            "INSERT OR IGNORE INTO passage_import_batch_files (batch_id, client_file_id, exam_id, source_filename, source_sha256, content_fingerprint) VALUES (?, ?, ?, ?, ?, ?)"
          ).bind(batchId, clientFileId, group.examId, file.sourceFilename, sourceHash, contentFingerprint).run();
          let checkpoint = await db.prepare(
            'SELECT f.*, p.passage_number FROM passage_import_batch_files f LEFT JOIN passages p ON p.id = f.passage_id WHERE f.batch_id = ? AND f.client_file_id = ?'
          ).bind(batchId, clientFileId).first();
          const checkpointMismatch = () => !checkpoint ||
            Number(checkpoint.exam_id) !== Number(group.examId) ||
            checkpoint.source_filename !== file.sourceFilename ||
            (checkpoint.source_sha256 || null) !== sourceHash ||
            checkpoint.content_fingerprint !== contentFingerprint;
          if (checkpointMismatch() && checkpoint?.status === 'failed' && !checkpoint.passage_id) {
            // A failed candidate has no committed passage; allow the admin to
            // correct its source/profile and retry without leaving a dead checkpoint.
            await db.prepare(
              "UPDATE passage_import_batch_files SET exam_id = ?, source_filename = ?, source_sha256 = ?, content_fingerprint = ?, status = 'pending', error_message = NULL, lease_until = NULL, updated_at = datetime('now') WHERE batch_id = ? AND client_file_id = ? AND status = 'failed' AND passage_id IS NULL"
            ).bind(group.examId, file.sourceFilename, sourceHash, contentFingerprint, batchId, clientFileId).run();
            checkpoint = await db.prepare(
              'SELECT f.*, p.passage_number FROM passage_import_batch_files f LEFT JOIN passages p ON p.id = f.passage_id WHERE f.batch_id = ? AND f.client_file_id = ?'
            ).bind(batchId, clientFileId).first();
          }
          if (checkpointMismatch()) {
            throw new Error('This candidate ID is already bound to different source metadata. Create a new import candidate.');
          }
          if (['imported', 'skipped'].includes(checkpoint.status) && checkpoint.passage_id) {
            skipped.push({ index: fileIndex, filename: file.sourceFilename, passageId: Number(checkpoint.passage_id), passageNumber: Number(checkpoint.passage_number || 0) || null, reason: 'This candidate was already processed; the saved result was reused.', status: checkpoint.status });
            continue;
          }
          const claim = await db.prepare(
            "UPDATE passage_import_batch_files SET status = 'processing', lease_until = datetime('now', '+5 minutes'), lease_token = ?, error_message = NULL, updated_at = datetime('now') WHERE batch_id = ? AND client_file_id = ? AND (status IN ('pending','failed') OR (status = 'processing' AND lease_until <= datetime('now')))"
          ).bind(leaseToken, batchId, clientFileId).run();
          if (Number(claim.meta?.changes || 0) !== 1) {
            checkpoint = await db.prepare(
              'SELECT status FROM passage_import_batch_files WHERE batch_id = ? AND client_file_id = ?'
            ).bind(batchId, clientFileId).first();
            throw new Error(checkpoint?.status === 'processing' ? 'This candidate is currently being imported by another request. Retry after a short wait.' : 'This candidate cannot be claimed for import.');
          }
          claimed = true;

          if (sourceHash) {
            const existing = await db.prepare(
              'SELECT id, passage_number FROM passages WHERE exam_id = ? AND source_sha256 = ? AND source_content = ? LIMIT 1'
            ).bind(group.examId, sourceHash, file.originalContent).first();
            if (existing) {
              await db.prepare(
                "UPDATE passage_import_batch_files SET status = 'skipped', passage_id = ?, lease_until = NULL, lease_token = NULL, updated_at = datetime('now') WHERE batch_id = ? AND client_file_id = ? AND lease_token = ?"
              ).bind(existing.id, batchId, clientFileId, leaseToken).run();
              skipped.push({ index: fileIndex, filename: file.sourceFilename, passageId: Number(existing.id), passageNumber: Number(existing.passage_number), reason: 'This source file was already imported into this profile.', status: 'skipped' });
              continue;
            }
          }

          const fileFormat = file.format || group.format;
          const fileConfig = file.formatterConfig || group.formatterConfig;
          const validationError = validateExamPassageRules(exam, file.content, fileFormat, fileConfig);
          if (validationError) throw new Error(validationError);
          const highest = await db.prepare(
            'SELECT MAX(passage_number) AS last_number FROM passages WHERE exam_id = ?'
          ).bind(group.examId).first();
          let candidateNumber = Number(highest?.last_number || 0) + 1;
          let insertedPassageId = null;
          while (!insertedPassageId && candidateNumber <= 100000) {
            const occupied = await db.prepare(
              'SELECT id FROM passages WHERE exam_id = ? AND passage_number = ? LIMIT 1'
            ).bind(group.examId, candidateNumber).first();
            if (occupied) { candidateNumber += 1; continue; }
            const generatedTitle = String(exam.name || exam.code || 'Examination').trim() +
              ' - Passage ' + String(candidateNumber).padStart(2, '0');
            const value = passageInsertValues({
              examId: group.examId, title: generatedTitle, content: file.content,
              originalContent: file.originalContent, sourceFilename: file.sourceFilename,
              sourceMimeType: file.sourceMimeType, sourceSha256: sourceHash,
              sourceFormat: file.sourceFormat, language: group.language, month: group.month,
              year: group.year, format: fileFormat, formatterConfig: fileConfig,
              difficulty: file.difficulty || group.difficulty,
              estimatedDurationSeconds: group.estimatedDurationSeconds,
              status: 'draft', displayOrder: candidateNumber
            }, userId, exam, candidateNumber);
            const insertSql = "INSERT INTO passages (exam_id, passage_number, title, content, language, format, difficulty, word_count, status, display_order, created_by, created_at, updated_at, source_content, source_filename, source_mime_type, source_sha256, source_format, month, year, character_count, paragraph_count, estimated_duration_seconds, formatter_config, source_version, scheduled_at, published_at) " +
              "SELECT ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, datetime('now'), datetime('now'), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, NULL WHERE EXISTS (SELECT 1 FROM passage_import_batch_files WHERE batch_id = ? AND client_file_id = ? AND lease_token = ?)";
            const insertStatement = db.prepare(insertSql).bind(
              value.examId, value.passageNumber, value.title, value.content, value.language,
              value.format, value.difficulty, value.wordCount, value.displayOrder, value.createdBy,
              value.originalContent, value.sourceFilename, value.sourceMimeType, value.sourceSha256,
              value.sourceFormat, value.month, value.year, value.characterCount, value.paragraphCount,
              value.estimatedDurationSeconds, value.formatterConfig, value.scheduledAt, batchId, clientFileId, leaseToken
            );
            const checkpointStatement = db.prepare(
              "UPDATE passage_import_batch_files SET status = 'imported', passage_id = (SELECT id FROM passages WHERE exam_id = ? AND passage_number = ?), lease_until = NULL, lease_token = NULL, error_message = NULL, updated_at = datetime('now') WHERE batch_id = ? AND client_file_id = ? AND lease_token = ?"
            ).bind(group.examId, candidateNumber, batchId, clientFileId, leaseToken);
            const results = await db.batch([insertStatement, checkpointStatement]);
            if (Number(results?.[0]?.meta?.changes || 0) === 1 && Number(results?.[1]?.meta?.changes || 0) === 1) {
              const saved = await db.prepare(
                'SELECT id FROM passages WHERE exam_id = ? AND passage_number = ?'
              ).bind(group.examId, candidateNumber).first();
              insertedPassageId = Number(saved?.id || 0) || null;
            } else {
              throw new Error('The import claim expired before the passage could be committed. Retry this candidate.');
            }
            if (!insertedPassageId) throw new Error('The passage checkpoint did not return a saved passage.');
          }
          if (!insertedPassageId) throw new Error('No unused passage number remains for this profile.');
          const passage = await db.prepare(
            "SELECT p.*, e.code AS exam_code, e.name AS exam_name, e.profile_configuration AS exam_profile_configuration FROM passages p JOIN examinations e ON e.id = p.exam_id WHERE p.id = ?"
          ).bind(insertedPassageId).first();
          created.push(passage);
        } catch (error) {
          if (claimed) {
            await db.prepare(
              "UPDATE passage_import_batch_files SET status = 'failed', error_message = ?, lease_until = NULL, lease_token = NULL, updated_at = datetime('now') WHERE batch_id = ? AND client_file_id = ? AND lease_token = ?"
            ).bind(String(error?.message || 'Import failed').slice(0, 500), batchId, clientFileId, leaseToken).run();
          }
          rejected.push({ index: fileIndex, filename: file.sourceFilename, error: String(error?.message || 'Import failed') });
        }
      }
      groupResults.push({ examId: group.examId, examCode: exam.code, examName: exam.name, imported: created.length, skipped: skipped.length, rejected: rejected.length, passages: created, skippedFiles: skipped, rejectedFiles: rejected });
      allCreated.push(...created);
    } catch (error) {
      const message = String(error?.message || 'Profile import failed');
      groupResults.push({ examId: group.examId, imported: 0, skipped: 0, rejected: group.files.length, passages: [], skippedFiles: [], rejectedFiles: group.files.map((file, index) => ({ index, filename: file.sourceFilename, error: message })) });
    }
  }
  const imported = allCreated.length;
  const rejected = groupResults.reduce((sum, group) => sum + group.rejected, 0);
  const skipped = groupResults.reduce((sum, group) => sum + group.skipped, 0);
  const checkpointState = await db.prepare(
    "SELECT SUM(CASE WHEN status IN ('pending','processing') THEN 1 ELSE 0 END) AS active, SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed, SUM(CASE WHEN status IN ('imported','skipped') THEN 1 ELSE 0 END) AS finished FROM passage_import_batch_files WHERE batch_id = ?"
  ).bind(batchId).first();
  const batchStatus = Number(checkpointState?.active || 0) > 0 ? 'processing'
    : Number(checkpointState?.failed || 0) > 0 && Number(checkpointState?.finished || 0) > 0 ? 'partial'
    : Number(checkpointState?.failed || 0) > 0 ? 'failed' : 'completed';
  await db.prepare(
    "UPDATE passage_import_batches SET status = ?, updated_at = datetime('now') WHERE batch_id = ? AND created_by = ?"
  ).bind(batchStatus, batchId, userId).run();
  return c.json({ success: rejected === 0, batchId, batchStatus, imported, skipped, rejected, groups: groupResults }, rejected ? 207 : 201);
});

app.get('/api/admin/passages/import-batches/:batchId', authMiddleware, adminMiddleware, async (c) => {
  const batchId = c.req.param('batchId');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(batchId)) {
    return c.json({ error: 'Invalid import batch ID.' }, 400);
  }
  const db = c.get('db');
  const batch = await db.prepare(
    'SELECT batch_id, status, expected_files, created_at, updated_at, expires_at FROM passage_import_batches WHERE batch_id = ? AND created_by = ?'
  ).bind(batchId, Number(c.get('user').userId)).first();
  if (!batch) return c.json({ error: 'Import batch not found.' }, 404);
  const files = await db.prepare(
    'SELECT f.client_file_id, f.exam_id, f.source_filename, f.source_sha256, f.status, f.passage_id, p.passage_number, f.error_message, f.updated_at FROM passage_import_batch_files f LEFT JOIN passages p ON p.id = f.passage_id WHERE f.batch_id = ? ORDER BY f.id'
  ).bind(batchId).all();
  return c.json({ batch, files: files.results || [] });
});

app.post('/api/admin/passages/bulk-status', authMiddleware, adminMiddleware, zValidator('json', passageBulkStatusSchema), async (c) => {
  const db = c.get('db');
  const { passageIds, status } = c.req.valid('json');
  const placeholders = passageIds.map(() => '?').join(',');
  const selected = await db.prepare(
    'SELECT p.id, p.content, p.format, p.formatter_config, e.code AS exam_code, e.profile_configuration FROM passages p JOIN examinations e ON e.id = p.exam_id WHERE p.id IN (' + placeholders + ')'
  ).bind(...passageIds).all();
  const passages = selected.results || [];
  if (passages.length !== passageIds.length) {
    const foundIds = new Set(passages.map(p => Number(p.id)));
    const missing = passageIds.filter(id => !foundIds.has(id));
    return c.json({ error: 'One or more selected passages could not be found. No passages were updated.', missing }, 404);
  }
  if (status === 'published') {
    const rejected = passages.map(p => ({ passageId: Number(p.id), error: validateExamPassageRules({ code: p.exam_code, profile_configuration: p.profile_configuration }, p.content, p.format, p.formatter_config) })).filter(item => item.error);
    if (rejected.length) return c.json({ error: 'One or more examination passages do not meet their profile requirements.', rejected }, 400);
  }
  const publishedAt = status === 'published' ? ", published_at = COALESCE(published_at, datetime('now')), scheduled_at = NULL" : ", scheduled_at = NULL";
  const result = await db.prepare(
    "UPDATE passages SET status = ?, updated_at = datetime('now')" + publishedAt + " WHERE id IN (" + placeholders + ")"
  ).bind(status, ...passageIds).run();
  const updated = Number(result.meta?.changes || 0);
  return c.json({ success: updated === passageIds.length, updated });
});

app.post('/api/admin/passages/bulk-assign', authMiddleware, adminMiddleware, zValidator('json', passageBulkAssignmentSchema), async (c) => {
  const db = c.get('db');
  const data = c.req.valid('json');
  let total = 0;
  const invalid = [];
  for (const passageId of data.passageIds) {
    const existing = await db.prepare('SELECT id FROM passages WHERE id = ?').bind(passageId).first();
    if (!existing) {
      invalid.push({ passageId, error: 'Passage not found.' });
      continue;
    }
    const result = await assignPassageTargets(db, passageId, data.targets, c.get('user').userId, data.startsAt, data.endsAt);
    total += result.inserted;
    if (result.invalid.length) invalid.push({ passageId, invalidTargets: result.invalid });
  }
  return c.json({ success: invalid.length === 0, assigned: total, invalid }, total ? 200 : 400);
});

app.get('/api/admin/passages/groups', authMiddleware, adminMiddleware, async (c) => {
  const rows = await c.get('db').prepare(
    "SELECT g.*, i.name AS institute_name, (SELECT COUNT(*) FROM student_group_members gm WHERE gm.group_id = g.id) AS member_count FROM student_groups g LEFT JOIN institutes i ON i.id = g.institute_id ORDER BY g.name LIMIT 500"
  ).all();
  return c.json({ success: true, groups: rows.results || [] });
});

app.post('/api/admin/passages/groups', authMiddleware, adminMiddleware, zValidator('json', studentGroupSchema), async (c) => {
  const db = c.get('db');
  const data = c.req.valid('json');
  if (data.instituteId) {
    const institute = await db.prepare('SELECT id FROM institutes WHERE id = ?').bind(data.instituteId).first();
    if (!institute) return c.json({ error: 'Institute not found.' }, 404);
  }
  const inserted = await db.prepare(
    "INSERT INTO student_groups (name, group_type, institute_id, description, status, created_by) VALUES (?, ?, ?, ?, 'active', ?)"
  ).bind(data.name, data.groupType, data.instituteId || null, data.description || null, c.get('user').userId).run();
  const group = await db.prepare('SELECT * FROM student_groups WHERE id = ?').bind(inserted.meta.last_row_id).first();
  return c.json({ success: true, group }, 201);
});

app.put('/api/admin/passages/groups/:groupId/members', authMiddleware, adminMiddleware, zValidator('json', studentGroupMembersSchema), async (c) => {
  const groupId = Number(c.req.param('groupId'));
  if (!Number.isSafeInteger(groupId) || groupId <= 0) return c.json({ error: 'Invalid group ID.' }, 400);
  const db = c.get('db');
  const group = await db.prepare("SELECT id FROM student_groups WHERE id = ? AND status = 'active'").bind(groupId).first();
  if (!group) return c.json({ error: 'Group not found.' }, 404);
  const { userIds } = c.req.valid('json');
  const valid = await db.prepare('SELECT id FROM users WHERE id IN (' + userIds.map(() => '?').join(',') + ')').bind(...userIds).all();
  const validIds = new Set((valid.results || []).map((row) => Number(row.id)));
  for (const userId of userIds) if (validIds.has(userId)) {
    await db.prepare('INSERT INTO student_group_members (group_id, user_id, added_by) VALUES (?, ?, ?) ON CONFLICT(group_id, user_id) DO NOTHING').bind(groupId, userId, c.get('user').userId).run();
  }
  return c.json({ success: true, added: validIds.size, invalid: userIds.filter((id) => !validIds.has(id)) });
});

app.post('/api/admin/passages/memberships', authMiddleware, adminMiddleware, zValidator('json', instituteMembersSchema), async (c) => {
  const db = c.get('db');
  const data = c.req.valid('json');
  const instituteId = Number(c.req.query('instituteId'));
  if (!Number.isSafeInteger(instituteId) || instituteId <= 0) return c.json({ error: 'A valid instituteId query parameter is required.' }, 400);
  const institute = await db.prepare('SELECT id FROM institutes WHERE id = ?').bind(instituteId).first();
  if (!institute) return c.json({ error: 'Institute not found.' }, 404);
  const valid = await db.prepare('SELECT id FROM users WHERE id IN (' + data.userIds.map(() => '?').join(',') + ')').bind(...data.userIds).all();
  const validIds = new Set((valid.results || []).map((row) => Number(row.id)));
  for (const userId of data.userIds) if (validIds.has(userId)) {
    await db.prepare(      "INSERT INTO institute_memberships (institute_id, user_id, batch_name, status, added_by) VALUES (?, ?, ?, 'active', ?) ON CONFLICT DO UPDATE SET status = 'active', updated_at = datetime('now')"
    ).bind(instituteId, userId, data.batchName || null, c.get('user').userId).run();
  }
  return c.json({ success: true, added: validIds.size, invalid: data.userIds.filter((id) => !validIds.has(id)) });
});

app.post('/api/admin/passages/:passageId/publish', authMiddleware, adminMiddleware, async (c) => {
  const passageId = Number(c.req.param('passageId'));
  const db = c.get('db');
  const passage = await db.prepare('SELECT p.content, p.format, p.formatter_config, e.code AS exam_code, e.profile_configuration FROM passages p JOIN examinations e ON e.id = p.exam_id WHERE p.id = ?').bind(passageId).first();
  if (!passage) return c.json({ error: 'Passage not found.' }, 404);
  const aiimsValidationError = validateExamPassageRules({ code: passage.exam_code, profile_configuration: passage.profile_configuration }, passage.content, passage.format, passage.formatter_config);
  if (aiimsValidationError) return c.json({ error: aiimsValidationError }, 400);
  const result = await db.prepare(
    "UPDATE passages SET status = 'published', published_at = COALESCE(published_at, datetime('now')), scheduled_at = NULL, updated_at = datetime('now') WHERE id = ?"
  ).bind(passageId).run();
  if (result.meta?.changes !== 1) return c.json({ error: 'Passage not found.' }, 404);
  return c.json({ success: true });
});

app.post('/api/admin/passages/:passageId/unpublish', authMiddleware, adminMiddleware, async (c) => {
  const passageId = Number(c.req.param('passageId'));
  const result = await c.get('db').prepare(
    "UPDATE passages SET status = 'draft', scheduled_at = NULL, updated_at = datetime('now') WHERE id = ?"
  ).bind(passageId).run();
  if (result.meta?.changes !== 1) return c.json({ error: 'Passage not found.' }, 404);
  return c.json({ success: true });
});

app.post('/api/admin/passages/:passageId/schedule', authMiddleware, adminMiddleware, async (c) => {
  const passageId = Number(c.req.param('passageId'));
  const db = c.get('db');
  const passage = await db.prepare('SELECT p.content, p.format, p.formatter_config, e.code AS exam_code, e.profile_configuration FROM passages p JOIN examinations e ON e.id = p.exam_id WHERE p.id = ?').bind(passageId).first();
  if (!passage) return c.json({ error: 'Passage not found.' }, 404);
  const aiimsValidationError = validateExamPassageRules({ code: passage.exam_code, profile_configuration: passage.profile_configuration }, passage.content, passage.format, passage.formatter_config);
  if (aiimsValidationError) return c.json({ error: aiimsValidationError }, 400);
  const body = await c.req.json().catch(() => ({}));
  const scheduledAt = typeof body.scheduledAt === 'string' && !Number.isNaN(Date.parse(body.scheduledAt)) ? dateForSql(body.scheduledAt) : null;
  if (!scheduledAt || Date.parse(scheduledAt.replace(' ', 'T') + 'Z') <= Date.now()) return c.json({ error: 'Choose a future publication date and time.' }, 400);
  const result = await db.prepare(
    "UPDATE passages SET status = 'scheduled', scheduled_at = ?, updated_at = datetime('now') WHERE id = ?"
  ).bind(scheduledAt, passageId).run();
  if (result.meta?.changes !== 1) return c.json({ error: 'Passage not found.' }, 404);
  return c.json({ success: true, scheduledAt });
});

app.post('/api/admin/passages/:passageId/duplicate', authMiddleware, adminMiddleware, async (c) => {
  const passageId = Number(c.req.param('passageId'));
  if (!Number.isSafeInteger(passageId) || passageId <= 0) return c.json({ error: 'Invalid passage ID.' }, 400);
  const db = c.get('db');
  const current = await db.prepare('SELECT p.*, e.language AS exam_language, e.passing_wpm FROM passages p JOIN examinations e ON e.id = p.exam_id WHERE p.id = ?').bind(passageId).first();
  if (!current) return c.json({ error: 'Passage not found.' }, 404);
  const highest = await db.prepare('SELECT MAX(passage_number) AS last_number FROM passages WHERE exam_id = ?').bind(current.exam_id).first();
  const passageNumber = Number(highest?.last_number || 0) + 1;
  const passage = await insertPassage(db, {
    examId: current.exam_id,
    passageNumber,
    title: current.title + ' (Copy)',
    content: current.content,
    originalContent: current.source_content ?? current.content,
    sourceFilename: current.source_filename,
    sourceMimeType: current.source_mime_type,
    sourceSha256: current.source_sha256,
    sourceFormat: current.source_format || 'manual',
    language: current.language,
    month: current.month,
    year: current.year,
    format: current.format,
    formatterConfig: (() => { try { const parsed = JSON.parse(current.formatter_config || '{}'); return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}; } catch { return {}; } })(),
    difficulty: current.difficulty,
    status: 'draft',
    displayOrder: passageNumber
  }, c.get('user').userId, current, passageNumber);
  return c.json({ success: true, passage }, 201);
});

app.delete('/api/admin/passages/:passageId/assignments/:assignmentId', authMiddleware, adminMiddleware, async (c) => {
  const passageId = Number(c.req.param('passageId'));
  const assignmentId = Number(c.req.param('assignmentId'));
  if (!Number.isSafeInteger(passageId) || passageId <= 0 || !Number.isSafeInteger(assignmentId) || assignmentId <= 0) return c.json({ error: 'Invalid assignment.' }, 400);
  const result = await c.get('db').prepare(
    "UPDATE passage_assignments SET status = 'inactive', updated_at = datetime('now') WHERE id = ? AND passage_id = ?"
  ).bind(assignmentId, passageId).run();
  if (result.meta?.changes !== 1) return c.json({ error: 'Assignment not found.' }, 404);
  return c.json({ success: true });
});

app.get('/api/admin/passages/:passageId/assignments', authMiddleware, adminMiddleware, async (c) => {
  const passageId = Number(c.req.param('passageId'));
  if (!Number.isSafeInteger(passageId) || passageId <= 0) return c.json({ error: 'Invalid passage ID.' }, 400);
  const rows = await c.get('db').prepare(
    'SELECT * FROM passage_assignments WHERE passage_id = ? ORDER BY created_at DESC'
  ).bind(passageId).all();
  return c.json({ success: true, assignments: rows.results || [] });
});

app.post('/api/admin/passages/:passageId/assignments', authMiddleware, adminMiddleware, zValidator('json', passageAssignmentSchema), async (c) => {
  const passageId = Number(c.req.param('passageId'));
  if (!Number.isSafeInteger(passageId) || passageId <= 0) return c.json({ error: 'Invalid passage ID.' }, 400);
  const db = c.get('db');
  const passage = await db.prepare('SELECT id FROM passages WHERE id = ?').bind(passageId).first();
  if (!passage) return c.json({ error: 'Passage not found.' }, 404);
  const data = c.req.valid('json');
  const result = await assignPassageTargets(db, passageId, data.targets, c.get('user').userId, data.startsAt, data.endsAt);
  return c.json({ success: result.invalid.length === 0, ...result }, result.invalid.length ? 207 : 200);
});

app.delete('/api/admin/passages/:passageId', authMiddleware, adminMiddleware, zValidator('json', passageDeleteSchema), async (c) => {
  const passageId = Number(c.req.param('passageId'));
  if (!Number.isSafeInteger(passageId) || passageId <= 0) return c.json({ error: 'Invalid passage ID.' }, 400);
  const db = c.get('db');
  // Delete only when no attempt references exist at the instant of deletion.
  // Session creation revalidates publication in its INSERT SELECT.
  const deleted = await db.prepare(
    'DELETE FROM passages WHERE id = ? AND NOT EXISTS (SELECT 1 FROM results WHERE passage_id = ?) AND NOT EXISTS (SELECT 1 FROM practice_sessions WHERE passage_id = ?)'
  ).bind(passageId, passageId, passageId).run();
  if (Number(deleted.meta?.changes || 0) === 1) {
    return c.json({ success: true, deleted: true });
  }
  const passage = await db.prepare('SELECT id FROM passages WHERE id = ?').bind(passageId).first();
  if (!passage) return c.json({ error: 'Passage not found.' }, 404);
  const refs = await db.prepare(
    'SELECT (SELECT COUNT(*) FROM results WHERE passage_id = ?) AS results, (SELECT COUNT(*) FROM practice_sessions WHERE passage_id = ?) AS sessions'
  ).bind(passageId, passageId).first();
  if (Number(refs?.results || 0) || Number(refs?.sessions || 0)) {
    await db.prepare("UPDATE passages SET status = 'archived', scheduled_at = NULL, updated_at = datetime('now') WHERE id = ?").bind(passageId).run();
    return c.json({ success: true, archived: true, message: 'Passage has historical attempts and was archived instead of deleted.' });
  }
  return c.json({ error: 'Passage could not be deleted. Reload and try again.' }, 409);
});

app.post('/api/admin/passages/:passageId/restore-source/:versionId', authMiddleware, adminMiddleware, async (c) => {
  const passageId = Number(c.req.param('passageId'));
  const versionId = Number(c.req.param('versionId'));
  if (!Number.isSafeInteger(passageId) || passageId <= 0 || !Number.isSafeInteger(versionId) || versionId <= 0) return c.json({ error: 'Invalid source version.' }, 400);
  const db = c.get('db');
  const version = await db.prepare('SELECT * FROM passage_source_versions WHERE id = ? AND passage_id = ?').bind(versionId, passageId).first();
  if (!version) return c.json({ error: 'Source version not found.' }, 404);
  const current = await db.prepare('SELECT * FROM passages WHERE id = ?').bind(passageId).first();
  if (!current) return c.json({ error: 'Passage not found.' }, 404);
  const currentVersion = Number(current.source_version || 1);
  const newVersion = currentVersion + 1;
  const restoredFormat = version.source_format || (version.source_filename && version.source_filename.includes('.') ? version.source_filename.split('.').pop().toLowerCase() : current.source_format || 'manual');
  // D1 batch is transactional. Both statements are conditional on the version
  // observed above, so a concurrent restore cannot create a duplicate snapshot
  // or overwrite a newer source revision.
  const results = await db.batch([
    db.prepare(
      'INSERT INTO passage_source_versions (passage_id, version_number, source_content, source_filename, source_mime_type, source_sha256, source_format, change_reason, created_by) SELECT id, ?, COALESCE(source_content, content), source_filename, source_mime_type, source_sha256, COALESCE(source_format, \'manual\'), ?, ? FROM passages WHERE id = ? AND COALESCE(source_version, 1) = ?'
    ).bind(currentVersion, 'Snapshot before source version restore', c.get('user').userId, passageId, currentVersion),
    db.prepare(
      "UPDATE passages SET source_content = ?, source_filename = ?, source_mime_type = ?, source_sha256 = ?, source_format = ?, source_version = ?, source_reviewed_at = datetime('now'), updated_at = datetime('now') WHERE id = ? AND COALESCE(source_version, 1) = ? AND EXISTS (SELECT 1 FROM passage_source_versions WHERE passage_id = ? AND version_number = ?)"
    ).bind(version.source_content, version.source_filename, version.source_mime_type, version.source_sha256, restoredFormat, newVersion, passageId, currentVersion, passageId, currentVersion)
  ]);
  if (Number(results?.[0]?.meta?.changes || 0) !== 1 || Number(results?.[1]?.meta?.changes || 0) !== 1) {
    return c.json({ error: 'The passage source changed during restoration. Reload the source history and try again.' }, 409);
  }
  return c.json({ success: true, restoredVersion: version.version_number, sourceVersion: newVersion });
});

app.post('/api/admin/passages', authMiddleware, adminMiddleware, zValidator('json', passageSchema), async (c) => {
  const db = c.get('db');
  const data = c.req.valid('json');
  const exam = await db.prepare('SELECT id, language, name, code FROM examinations WHERE id = ?').bind(data.examId).first();
  if (!exam) return c.json({ error: 'Examination not found.' }, 404);
  if (String(exam.code || '').startsWith('AIIMS_CRE_')) {
    const storedConfiguration = await db.prepare('SELECT profile_configuration FROM examinations WHERE id = ?').bind(data.examId).first();
    exam.profile_configuration = storedConfiguration?.profile_configuration || '{}';
  }
  if (String(exam.language).toLowerCase() !== data.language.toLowerCase()) return c.json({ error: 'Passage language must match the examination language.' }, 400);
  const aiimsValidationError = validateExamPassageRules(exam, data.content, data.format, data.formatterConfig);
  if (aiimsValidationError) return c.json({ error: aiimsValidationError }, 400);
  try {
    const passage = await insertPassage(db, data, c.get('user').userId, exam, data.passageNumber);
    return c.json({ success: true, passage }, 201);
  } catch (error) {
    if (String(error?.message || '').toLowerCase().includes('unique')) return c.json({ error: 'This passage number is already used for the selected examination.' }, 409);
    throw error;
  }
});

app.patch('/api/admin/passages/:passageId', authMiddleware, adminMiddleware, zValidator('json', passageUpdateSchema), async (c) => {
  const passageId = Number(c.req.param('passageId'));
  if (!Number.isSafeInteger(passageId) || passageId <= 0) return c.json({ error: 'Invalid passage ID.' }, 400);
  const db = c.get('db');
  const data = c.req.valid('json');
  const current = await db.prepare('SELECT p.*, e.language AS exam_language, e.code AS exam_code, e.profile_configuration AS profile_configuration FROM passages p JOIN examinations e ON e.id = p.exam_id WHERE p.id = ?').bind(passageId).first();
  if (!current) return c.json({ error: 'Passage not found.' }, 404);
  const language = data.language ?? current.language;
  if (String(language).toLowerCase() !== String(current.exam_language).toLowerCase()) return c.json({ error: 'Passage language must match the examination language.' }, 400);
  const aiimsValidationError = validateExamPassageRules({ code: current.exam_code, profile_configuration: current.profile_configuration }, data.content ?? current.content, data.format ?? current.format, data.formatterConfig ?? current.formatter_config);
  if (aiimsValidationError) return c.json({ error: aiimsValidationError }, 400);

  if (data.originalContent !== undefined) {
    if (!data.replaceSource || !data.sourceChangeReason) {
      return c.json({ error: 'Original source is read-only. Confirm Replace original source and provide a reason to change it.' }, 400);
    }
    // The source snapshot is written together with the guarded passage update below.
    // Keeping these operations in one D1 batch prevents partial history updates.
  } else if (data.replaceSource) {
    return c.json({ error: 'Supply new original source text to replace the original source.' }, 400);
  }

  const columns = {
    passageNumber: 'passage_number', title: 'title', content: 'content',
    language: 'language', format: 'format', difficulty: 'difficulty',
    status: 'status', displayOrder: 'display_order', month: 'month', year: 'year',
    sourceFilename: 'source_filename', sourceMimeType: 'source_mime_type',
    sourceSha256: 'source_sha256', sourceFormat: 'source_format',
    estimatedDurationSeconds: 'estimated_duration_seconds'
  };
  const assignments = [];
  const values = [];
  for (const [key, column] of Object.entries(columns)) {
    if (data[key] !== undefined) { assignments.push(column + ' = ?'); values.push(data[key]); }
  }
  if (data.originalContent !== undefined) {
    assignments.push('source_content = ?'); values.push(data.originalContent);
    assignments.push('source_version = ?'); values.push(Number(current.source_version || 1) + 1);
    assignments.push("source_reviewed_at = datetime('now')");
  }
  if (data.formatterConfig !== undefined) { assignments.push('formatter_config = ?'); values.push(JSON.stringify(data.formatterConfig)); }
  if (data.content !== undefined) {
    const metrics = passageTextMetrics(data.content);
    assignments.push('word_count = ?'); values.push(metrics.wordCount);
    assignments.push('character_count = ?'); values.push(metrics.characterCount);
    assignments.push('paragraph_count = ?'); values.push(metrics.paragraphCount);
  }
  if (data.status === 'published') {
    assignments.push("published_at = COALESCE(published_at, datetime('now'))");
    assignments.push('scheduled_at = NULL');
  } else if (data.status === 'draft' || data.status === 'archived') {
    assignments.push('scheduled_at = NULL');
  }
  if (data.scheduledAt !== undefined) {
    assignments.push('scheduled_at = ?'); values.push(dateForSql(data.scheduledAt));
    if (data.scheduledAt) {
      assignments.push("status = 'scheduled'");
    } else if (data.status === undefined) {
      assignments.push("status = 'draft'");
    }
  }
  assignments.push("updated_at = datetime('now')");
  values.push(passageId);
  try {
    let updated;
    if (data.originalContent !== undefined) {
      const oldVersion = Number(current.source_version || 1);
      const snapshot = db.prepare(
        'INSERT OR IGNORE INTO passage_source_versions (passage_id, version_number, source_content, source_filename, source_mime_type, source_sha256, source_format, change_reason, created_by) SELECT id, ?, COALESCE(source_content, content), source_filename, source_mime_type, source_sha256, COALESCE(source_format, \'manual\'), ?, ? FROM passages WHERE id = ? AND COALESCE(source_version, 1) = ?'
      ).bind(oldVersion, data.sourceChangeReason, c.get('user').userId, passageId, oldVersion);
      const update = db.prepare('UPDATE passages SET ' + assignments.join(', ') + ' WHERE id = ? AND COALESCE(source_version, 1) = ? AND EXISTS (SELECT 1 FROM passage_source_versions WHERE passage_id = ? AND version_number = ?)')
        .bind(...values, oldVersion, passageId, oldVersion);
      const results = await db.batch([snapshot, update]);
      updated = results?.[1];
      if (Number(updated?.meta?.changes || 0) !== 1) {
        return c.json({ error: 'The passage source changed during replacement. Reload it and try again.' }, 409);
      }
    } else {
      updated = await db.prepare('UPDATE passages SET ' + assignments.join(', ') + ' WHERE id = ?').bind(...values).run();
      if (updated.meta?.changes !== 1) return c.json({ error: 'Passage not found.' }, 404);
    }
  } catch (error) {
    if (String(error?.message || '').toLowerCase().includes('unique')) return c.json({ error: 'This passage number is already used for the selected examination.' }, 409);
    throw error;
  }
  const passage = await db.prepare('SELECT * FROM passages WHERE id = ?').bind(passageId).first();
  return c.json({ success: true, passage });
});
app.post('/api/admin/daily-generator/generate', authMiddleware, adminMiddleware, async (c) => { const body = await c.req.json().catch(() => ({})); const examId = Number(body.examId); if (!Number.isSafeInteger(examId) || examId <= 0) return c.json({ error: 'Invalid exam ID.' }, 400); const { date, slotId = 'morning', difficulty, variantOffset = 0 } = body; const validSlots = ['morning', 'afternoon', 'evening']; if (!validSlots.includes(slotId)) return c.json({ error: 'Invalid slotId.' }, 400); if (date !== undefined && date !== null && date !== '' && (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date))) return c.json({ error: 'Invalid date format. Expected YYYY-MM-DD.' }, 400); const validDifficulties = ['standard', 'hard']; if (difficulty !== undefined && difficulty !== null && difficulty !== '' && !validDifficulties.includes(difficulty)) return c.json({ error: 'Invalid difficulty.' }, 400); const db = c.get('db'); const exam = await db.prepare("SELECT * FROM examinations WHERE id = ? AND status = 'active'").bind(examId).first(); if (!exam) return c.json({ error: 'Active examination not found.' }, 404); const offset = Number(variantOffset) || 0; const isEnglish = !isHindiExam(exam); const corpus = isEnglish ? await fetchTheHinduNewsCorpus(offset) : await fetchHindiNewsCorpus(offset); const generated = generateDailyPassageContent(exam, date || istTomorrowDateString(), slotId, offset, difficulty || (slotId === 'evening' ? 'hard' : 'standard'), corpus); return c.json({ success: true, examId: exam.id, examCode: exam.code, examName: exam.name, ...generated, config: getDailyProfileFormatConfig(exam) }); });
app.post('/api/admin/daily-generator/run-batch', authMiddleware, adminMiddleware, async (c) => { const body = await c.req.json().catch(() => ({})); const { examIds, date, slot = 'full' } = body; const validSlots = ['morning', 'afternoon', 'evening']; const slotIds = slot === 'full' ? validSlots : (validSlots.includes(slot) ? [slot] : null); if (!slotIds) return c.json({ error: 'Invalid slot.' }, 400); if (date !== undefined && date !== null && date !== '' && (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date))) return c.json({ error: 'Invalid date format. Expected YYYY-MM-DD.' }, 400); let normalizedExamIds; if (Array.isArray(examIds) && examIds.length > 0) { normalizedExamIds = examIds.map(Number).filter(n => Number.isSafeInteger(n) && n > 0); if (normalizedExamIds.length === 0) return c.json({ success: false, error: 'No valid examIds provided' }, 400); } const db = c.get('db'); const result = await runDailyAutoScheduler(db, { targetDateIst: date || istTomorrowDateString(), examIds: normalizedExamIds, slotIds }); return c.json({ success: true, ...result }); }); app.get('/api/admin/daily-generator/health', authMiddleware, adminMiddleware, async (c) => { const db = c.get('db'); const health = await getDailySchedulerHealth(db); return c.json({ success: true, ...health }); }); app.patch('/api/admin/passages/:passageId/quick-update', authMiddleware, adminMiddleware, async (c) => { const passageId = Number(c.req.param('passageId')); if (!Number.isSafeInteger(passageId) || passageId <= 0) return c.json({ error: 'Invalid passage ID.' }, 400); const body = await c.req.json().catch(() => ({})); const { difficulty, status, scheduledAt } = body || {}; const validDifficulties = ['easy', 'standard', 'hard']; const validStatuses = ['draft', 'published', 'scheduled', 'archived']; const assignments = []; const values = []; if (difficulty !== undefined) { if (!validDifficulties.includes(difficulty)) return c.json({ error: 'Invalid difficulty.' }, 400); assignments.push('difficulty = ?'); values.push(difficulty); } if (status !== undefined) { if (!validStatuses.includes(status)) return c.json({ error: 'Invalid status.' }, 400); assignments.push('status = ?'); values.push(status); if (status === 'published') { assignments.push("published_at = COALESCE(published_at, datetime('now'))"); assignments.push('scheduled_at = NULL'); } else if (status === 'draft' || status === 'archived') { assignments.push('scheduled_at = NULL'); } } if (scheduledAt !== undefined && status !== 'published' && status !== 'draft' && status !== 'archived') { if (scheduledAt === null || scheduledAt === '') { assignments.push('scheduled_at = NULL'); } else { const parsed = new Date(scheduledAt); if (Number.isNaN(parsed.getTime())) return c.json({ error: 'Invalid scheduledAt timestamp.' }, 400); assignments.push('scheduled_at = ?'); values.push(dateForSql(parsed.toISOString())); } } if (assignments.length === 0) return c.json({ error: 'No valid fields provided to update.' }, 400); const db = c.get('db'); const existing = await db.prepare('SELECT id FROM passages WHERE id = ?').bind(passageId).first(); if (!existing) return c.json({ error: 'Passage not found.' }, 404); assignments.push("updated_at = datetime('now')"); values.push(passageId); await db.prepare('UPDATE passages SET ' + assignments.join(', ') + ' WHERE id = ?').bind(...values).run(); const passage = await db.prepare('SELECT * FROM passages WHERE id = ?').bind(passageId).first(); return c.json({ success: true, passage }); });

app.get('/api/practice/passages', async (c) => {
  const profileId = Number(c.req.query('profileId'));
  if (!Number.isSafeInteger(profileId) || profileId <= 0) return c.json({ error: 'Select an examination profile first.' }, 400);
  const userId = c.get('user').userId;
  const profile = await c.get('db').prepare("SELECT sp.id AS profile_id, sp.exam_id, sp.plan, sp.language AS profile_language, sp.keyboard AS profile_keyboard, sp.progress, e.code AS exam_code, e.name AS exam_name, e.language AS exam_language, e.keyboard AS exam_keyboard, e.duration_minutes, e.passing_wpm, e.passing_accuracy, e.evaluation_mode, e.error_penalty, e.max_errors, e.backspace_allowed, e.delete_allowed, e.arrow_keys_allowed, e.paste_disabled, e.show_errors_live, e.passage_format, e.input_mode, e.profile_configuration FROM student_profiles sp JOIN examinations e ON e.id = sp.exam_id WHERE sp.id = ? AND sp.user_id = ? AND sp.status = 'active' AND e.status = 'active'").bind(profileId, userId).first();
  if (!profile) return c.json({ error: 'Active examination profile not found.' }, 404);
  const rows = await c.get('db').prepare("SELECT id, exam_id, passage_number, title, content, language, format, formatter_config, difficulty, word_count, status, display_order, month, year, character_count, estimated_duration_seconds, scheduled_at, published_at, created_at, updated_at FROM passages WHERE exam_id = ? ORDER BY display_order, passage_number LIMIT 500").bind(profile.exam_id).all();
  const aiimsConfig = getAiimsCreProfile(profile);
  const ahcConfig = getAhcTypingProfile(profile);
  const delhiPoliceHcmConfig = getDelhiPoliceHcmProfile(profile);
  const upPoliceConfig = getUpPoliceTypingProfile(profile);
  const nativeExamConfig = getNativeExamProfile(profile);
  const allPassages = rows.results || [];
  const availability = {
    totalPassages: allPassages.length,
    publishedPassages: allPassages.filter(item => item.status === 'published').length,
    draftPassages: allPassages.filter(item => item.status === 'draft').length,
    scheduledPassages: allPassages.filter(item => item.status === 'scheduled').length,
    archivedPassages: allPassages.filter(item => item.status === 'archived').length,
    restrictedPassages: 0,
    incompatiblePassages: 0,
    eligiblePassages: 0,
    rejectionReasons: []
  };
  if (ahcConfig) profile.ahc_typing_config = { duration_seconds: ahcConfig.durationSeconds, target_words: ahcConfig.targetWords, minimum_net_wpm: ahcConfig.minimumNetWpm, maximum_marks: ahcConfig.maximumMarks, minimum_marks: ahcConfig.minimumMarks, keyboard_options: ahcConfig.keyboardOptions, passage_formats: ahcConfig.passageFormats, word_highlighting_enabled: ahcConfig.wordHighlightingEnabled, error_highlighting_enabled: ahcConfig.errorHighlightingEnabled, auto_scroll_enabled: ahcConfig.autoScrollEnabled, backspace_allowed: ahcConfig.backspaceAllowed, input_mode: ahcConfig.inputMode };
  if (nativeExamConfig) profile.native_exam_config = nativeExamConfig; { const resolvedDurationSeconds = Number(nativeExamConfig?.durationSeconds || resolveTimedSessionPolicy({ exam: profile })?.durationSeconds); if (Number.isFinite(resolvedDurationSeconds) && resolvedDurationSeconds > 0) { profile.duration_seconds = resolvedDurationSeconds; profile.duration_minutes = Math.round(resolvedDurationSeconds / 60); } }
  if (delhiPoliceHcmConfig) profile.delhi_police_hcm_config = { ...delhiPoliceHcmConfig, duration_seconds: delhiPoliceHcmConfig.durationSeconds, minimum_words: delhiPoliceHcmConfig.minimumWords, minimum_keystrokes: delhiPoliceHcmConfig.minimumKeystrokes, minimum_net_wpm: delhiPoliceHcmConfig.minimumNetWpm, maximum_marks: delhiPoliceHcmConfig.maximumMarks, minimum_marks: delhiPoliceHcmConfig.minimumMarks, keyboard_options: delhiPoliceHcmConfig.keyboardOptions, input_mode: delhiPoliceHcmConfig.inputMode };
  if (upPoliceConfig) profile.up_police_typing_config = { ...upPoliceConfig, duration_seconds: upPoliceConfig.durationSeconds, minimum_net_wpm: upPoliceConfig.minimumNetWpm, accuracy_threshold: upPoliceConfig.accuracyThreshold, target_words: upPoliceConfig.targetWords, keyboard_options: upPoliceConfig.keyboardOptions };
  if (aiimsConfig) profile.aiims_cre_config = {
    duration_seconds: aiimsConfig.durationSeconds,
    minimum_keystrokes: aiimsConfig.minimumKeystrokes,
    minimum_net_wpm: aiimsConfig.minimumNetWpm,
    penalty_strokes_per_mistake: aiimsConfig.penaltyStrokesPerMistake,
    keyboard_options: aiimsConfig.keyboardOptions,
    passage_formats: aiimsConfig.passageFormats,
    word_highlighting_enabled: aiimsConfig.wordHighlightingEnabled,
    error_highlighting_enabled: aiimsConfig.errorHighlightingEnabled,
    auto_scroll_enabled: aiimsConfig.autoScrollEnabled,
    backspace_allowed: aiimsConfig.backspaceAllowed
  };
  const visible = [];
  for (const passage of allPassages) {
    if (passage.status !== 'published') continue;
    // Every published passage for this examination is visible to every student.
    // Timed-test evaluation still applies the selected profile's official rules.
    const keystrokeCount = countKeystrokes(passage.content || '');
    const passageWordCount = countPassageWords(passage.content || '');
    const { content, ...summary } = passage;
    visible.push({
      ...summary,
      word_count: passageWordCount,
      passage_word_count: passageWordCount,
      keystroke_count: keystrokeCount,
      ...(aiimsConfig ? {
        keystroke_count: keystrokeCount,
        minimum_keystrokes: aiimsConfig.minimumKeystrokes,
        duration_seconds: aiimsConfig.durationSeconds,
        qualifying_net_wpm: aiimsConfig.minimumNetWpm
      } : {}),
      ...(ahcConfig ? {
        target_words: ahcConfig.targetWords,
        passage_word_count: passageWordCount,
        duration_seconds: ahcConfig.durationSeconds,
        qualifying_net_wpm: ahcConfig.minimumNetWpm,
        maximum_marks: ahcConfig.maximumMarks,
        minimum_marks: ahcConfig.minimumMarks
      } : {})
    });
  }
  availability.eligiblePassages = visible.length;
  return c.json({ success: true, profile, passages: visible, availability });
});

app.get('/api/practice/passages/:passageId', async (c) => {
  const passageId = Number(c.req.param('passageId'));
  const profileId = Number(c.req.query('profileId'));
  if (!Number.isSafeInteger(passageId) || passageId <= 0 || !Number.isSafeInteger(profileId) || profileId <= 0) return c.json({ error: 'Invalid passage or examination profile.' }, 400);
  const result = await c.get('db').prepare("SELECT p.id, p.exam_id, p.passage_number, p.title, p.content, p.language, p.format, p.difficulty, p.word_count, p.status, p.formatter_config, p.character_count, p.paragraph_count, sp.id AS profile_id, sp.plan AS profile_plan, sp.language AS profile_language, sp.keyboard AS profile_keyboard, u.candidate_category, e.code AS exam_code, e.language AS exam_language, e.name AS exam_name, e.duration_minutes, e.passing_wpm, e.passing_accuracy, e.evaluation_mode, e.error_penalty, e.max_errors, e.backspace_allowed, e.delete_allowed, e.arrow_keys_allowed, e.paste_disabled, e.show_errors_live, e.passage_format AS exam_passage_format, e.input_mode, e.profile_configuration FROM passages p JOIN student_profiles sp ON sp.exam_id = p.exam_id JOIN users u ON u.id = sp.user_id JOIN examinations e ON e.id = sp.exam_id WHERE p.id = ? AND sp.id = ? AND sp.user_id = ? AND sp.status = 'active' AND p.status = 'published' AND e.status = 'active'").bind(passageId, profileId, c.get('user').userId).first();
  if (!result) return c.json({ error: 'Passage not found for the selected examination profile.' }, 404);
  // Published passages remain accessible regardless of legacy assignment or
  // passage-validation metadata; the timed evaluator enforces profile rules.
  const nativeExamConfig = getNativeExamProfile(result);
  if (nativeExamConfig) result.native_exam_config = nativeExamConfig;
  return c.json({ success: true, passage: result });
});

app.get('/api/admin/me', authMiddleware, adminMiddleware, async (c) => {
  const user = await c.get('db').prepare(
    "SELECT id, name, email, role, status FROM users WHERE id = ? AND status = 'active'"
  ).bind(c.get('user').userId).first();
  if (!user) return c.json({ error: 'Admin account not found.' }, 404);
  return c.json({ success: true, user });
});

app.get('/api/exams', async (c) => {
  const cached = await readPublicApiCache(c);
  if (cached) return cached;
  const exams = await c.get('db').prepare(
    "SELECT * FROM examinations WHERE status = 'active' ORDER BY display_order"
  ).all();
  const items = (exams.results || []).filter(exam => isApprovedExamProfileCode(exam.code)).map(exam => {
    const config = getAiimsCreProfile(exam);
    const ahcConfig = getAhcTypingProfile(exam);
    const delhiPoliceHcmConfig = getDelhiPoliceHcmProfile(exam);
    const upPoliceConfig = getUpPoliceTypingProfile(exam);
    const nativeExamConfig = getNativeExamProfile(exam);
    return {
      ...exam,
      ...(nativeExamConfig ? { native_exam_config: nativeExamConfig } : {}), ...(() => { const resolvedDurationSeconds = Number(nativeExamConfig?.durationSeconds || resolveTimedSessionPolicy({ exam })?.durationSeconds); return Number.isFinite(resolvedDurationSeconds) && resolvedDurationSeconds > 0 ? { duration_seconds: resolvedDurationSeconds, duration_minutes: Math.round(resolvedDurationSeconds / 60) } : {}; })(),
      ...(config ? {
        aiims_cre_config: {
          duration_seconds: config.durationSeconds,
          minimum_keystrokes: config.minimumKeystrokes,
          minimum_net_wpm: config.minimumNetWpm,
          minimum_net_keystrokes_per_hour: config.minimumNetKeystrokesPerHour,
          penalty_strokes_per_mistake: config.penaltyStrokesPerMistake,
          keyboard_options: config.keyboardOptions,
          passage_formats: config.passageFormats,
          posts: config.posts,
          word_highlighting_enabled: config.wordHighlightingEnabled,
          error_highlighting_enabled: config.errorHighlightingEnabled,
          auto_scroll_enabled: config.autoScrollEnabled,
          backspace_allowed: config.backspaceAllowed
        }
      } : {}),
      ...(ahcConfig ? { ahc_typing_config: { ...ahcConfig, duration_seconds: ahcConfig.durationSeconds, target_words: ahcConfig.targetWords, minimum_net_wpm: ahcConfig.minimumNetWpm, maximum_marks: ahcConfig.maximumMarks, minimum_marks: ahcConfig.minimumMarks, keyboard_options: ahcConfig.keyboardOptions, passage_formats: ahcConfig.passageFormats, input_mode: ahcConfig.inputMode } } : {}),
      ...(delhiPoliceHcmConfig ? { delhi_police_hcm_config: { ...delhiPoliceHcmConfig, duration_seconds: delhiPoliceHcmConfig.durationSeconds, minimum_words: delhiPoliceHcmConfig.minimumWords, minimum_keystrokes: delhiPoliceHcmConfig.minimumKeystrokes, minimum_net_wpm: delhiPoliceHcmConfig.minimumNetWpm, maximum_marks: delhiPoliceHcmConfig.maximumMarks, minimum_marks: delhiPoliceHcmConfig.minimumMarks, keyboard_options: delhiPoliceHcmConfig.keyboardOptions, input_mode: delhiPoliceHcmConfig.inputMode } } : {}),
      ...(upPoliceConfig ? { up_police_typing_config: { ...upPoliceConfig, duration_seconds: upPoliceConfig.durationSeconds, minimum_net_wpm: upPoliceConfig.minimumNetWpm, accuracy_threshold: upPoliceConfig.accuracyThreshold, target_words: upPoliceConfig.targetWords, keyboard_options: upPoliceConfig.keyboardOptions } } : {})
    };
  });
  return cachePublicApiResponse(c, c.json({ success: true, exams: items }));
});

app.get('/api/exams/:code', async (c) => {
  const cached = await readPublicApiCache(c);
  if (cached) return cached;
  const exam = await c.get('db').prepare(
    "SELECT * FROM examinations WHERE code = ? AND status = 'active'"
  ).bind(c.req.param('code')).first();
  if (!exam || !isApprovedExamProfileCode(exam.code)) return c.json({ error: 'Exam not found.' }, 404);
  const config = getAiimsCreProfile(exam);
  const ahcConfig = getAhcTypingProfile(exam);
  const delhiPoliceHcmConfig = getDelhiPoliceHcmProfile(exam);
  const upPoliceConfig = getUpPoliceTypingProfile(exam);
  const nativeExamConfig = getNativeExamProfile(exam);
  if (nativeExamConfig) exam.native_exam_config = nativeExamConfig; { const resolvedDurationSeconds = Number(nativeExamConfig?.durationSeconds || resolveTimedSessionPolicy({ exam })?.durationSeconds); if (Number.isFinite(resolvedDurationSeconds) && resolvedDurationSeconds > 0) { exam.duration_seconds = resolvedDurationSeconds; exam.duration_minutes = Math.round(resolvedDurationSeconds / 60); } }
  if (delhiPoliceHcmConfig) exam.delhi_police_hcm_config = { ...delhiPoliceHcmConfig, duration_seconds: delhiPoliceHcmConfig.durationSeconds, minimum_words: delhiPoliceHcmConfig.minimumWords, minimum_keystrokes: delhiPoliceHcmConfig.minimumKeystrokes, minimum_net_wpm: delhiPoliceHcmConfig.minimumNetWpm, maximum_marks: delhiPoliceHcmConfig.maximumMarks, minimum_marks: delhiPoliceHcmConfig.minimumMarks, keyboard_options: delhiPoliceHcmConfig.keyboardOptions, input_mode: delhiPoliceHcmConfig.inputMode };
  if (ahcConfig) exam.ahc_typing_config = { ...ahcConfig, duration_seconds: ahcConfig.durationSeconds, target_words: ahcConfig.targetWords, minimum_net_wpm: ahcConfig.minimumNetWpm, maximum_marks: ahcConfig.maximumMarks, minimum_marks: ahcConfig.minimumMarks, keyboard_options: ahcConfig.keyboardOptions, passage_formats: ahcConfig.passageFormats, input_mode: ahcConfig.inputMode };
  if (upPoliceConfig) exam.up_police_typing_config = { ...upPoliceConfig, duration_seconds: upPoliceConfig.durationSeconds, minimum_net_wpm: upPoliceConfig.minimumNetWpm, accuracy_threshold: upPoliceConfig.accuracyThreshold, target_words: upPoliceConfig.targetWords, keyboard_options: upPoliceConfig.keyboardOptions };
  if (config) exam.aiims_cre_config = {
    ...config,
    duration_seconds: config.durationSeconds,
    minimum_keystrokes: config.minimumKeystrokes,
    minimum_net_wpm: config.minimumNetWpm,
    minimum_net_keystrokes_per_hour: config.minimumNetKeystrokesPerHour,
    penalty_strokes_per_mistake: config.penaltyStrokesPerMistake,
    keyboard_options: config.keyboardOptions,
    passage_formats: config.passageFormats
  };
  return cachePublicApiResponse(c, c.json({ success: true, exam }));
});

app.get('/api/student/profiles', async (c) => {
  const profiles = await c.get('db').prepare(
    "SELECT sp.*, e.name AS exam_name, e.code AS exam_code, e.status AS exam_status, e.duration_minutes, e.passing_wpm, e.passing_accuracy FROM student_profiles sp JOIN examinations e ON e.id = sp.exam_id WHERE sp.user_id = ? ORDER BY sp.created_at DESC"
  ).bind(c.get('user').userId).all();
  return c.json({ success: true, profiles: (profiles.results || []).filter(profile => profile.exam_status === 'active' && isApprovedExamProfileCode(profile.exam_code)).map(profile => { const nativeExamConfig = getNativeExamProfile(profile); const resolvedDurationSeconds = Number(nativeExamConfig?.durationSeconds || resolveTimedSessionPolicy({ exam: profile })?.durationSeconds); return Number.isFinite(resolvedDurationSeconds) && resolvedDurationSeconds > 0 ? { ...profile, duration_seconds: resolvedDurationSeconds, duration_minutes: Math.round(resolvedDurationSeconds / 60) } : profile; }) });
});

app.post('/api/student/profiles/ensure', zValidator('json', z.object({ examId: z.number().int().positive() }).strict()), async (c) => {
  const db = c.get('db');
  const userId = c.get('user').userId;
  const { examId } = c.req.valid('json');
  const exam = await db.prepare("SELECT id, language, keyboard, code, profile_configuration FROM examinations WHERE id = ? AND status = 'active'").bind(examId).first();
  if (!exam || !isApprovedExamProfileCode(exam.code)) return c.json({ error: 'Active approved examination not found.' }, 404);
  let profile = await db.prepare("SELECT * FROM student_profiles WHERE user_id = ? AND exam_id = ? AND status = 'active'").bind(userId, examId).first();
  if (!profile) {
    const aiimsConfig = getAiimsCreProfile(exam);
    const upPoliceConfig = getUpPoliceTypingProfile(exam);
    const nativeExamConfig = getNativeExamProfile(exam);
    const defaultKeyboard = nativeExamConfig?.defaultKeyboard || aiimsConfig?.keyboardOptions?.[0]?.replace(/ \(branch-permitted only\)$/i, '') || upPoliceConfig?.defaultKeyboard || upPoliceConfig?.keyboardOptions?.[0] || exam.keyboard;
    if (defaultKeyboard.toLowerCase() === 'kruti dev 010') {
      return c.json({ error: 'This examination’s default keyboard requires confirmation from the relevant exam branch or authority. Contact the examination authority before starting practice.' }, 409);
    }
    const inserted = await db.prepare("INSERT INTO student_profiles (user_id, exam_id, language, keyboard, priority, progress, status, created_at, updated_at) VALUES (?, ?, ?, ?, 1, 0, 'active', datetime('now'), datetime('now'))").bind(userId, examId, exam.language, defaultKeyboard).run();
    profile = await db.prepare("SELECT * FROM student_profiles WHERE id = ? AND user_id = ?").bind(inserted.meta.last_row_id, userId).first();
  }
  return c.json({ success: true, profile }, profile ? 200 : 500);
});

app.post('/api/student/profiles', zValidator('json', profileSchema), async (c) => {
  const db = c.get('db');
  const userId = c.get('user').userId;
  const data = c.req.valid('json');

  const exam = await db.prepare(
    "SELECT id, language, keyboard, code, profile_configuration FROM examinations WHERE id = ? AND status = 'active'"
  ).bind(data.examId).first();
  if (!exam || !isApprovedExamProfileCode(exam.code)) return c.json({ error: 'Active approved examination not found.' }, 404);
  const aiimsConfig = getAiimsCreProfile(exam);
  const ahcConfig = getAhcTypingProfile(exam);
  const delhiPoliceHcmConfig = getDelhiPoliceHcmProfile(exam);
  const upPoliceConfig = getUpPoliceTypingProfile(exam);
  const nativeExamConfig = getNativeExamProfile(exam);
  const keyboardSource = [
    nativeExamConfig?.keyboardOptions,
    aiimsConfig ? [...new Set([...(aiimsConfig.keyboardOptions || []), ...(aiimsConfig.branchRestrictedKeyboardOptions || [])])] : null,
    ahcConfig?.keyboardOptions,
    delhiPoliceHcmConfig?.keyboardOptions,
    upPoliceConfig?.keyboardOptions
  ].find(options => Array.isArray(options) && options.length) || [String(exam.keyboard)];
  const allowedKeyboardOptions = keyboardSource.map(option => {
    const source = String(option);
    const suffix = ' (branch-permitted only)';
    const branchPermittedOnly = source.toLowerCase().endsWith(suffix);
    return {
      value: branchPermittedOnly ? source.slice(0, -suffix.length) : source,
      branchPermittedOnly
    };
  });
  const selectedKeyboardOption = allowedKeyboardOptions.find(option => option.value.toLowerCase() === data.keyboard.toLowerCase());
  const keyboardAllowed = Boolean(selectedKeyboardOption);
  const requiresKrutiBranchPermission = selectedKeyboardOption?.branchPermittedOnly === true;
  if (String(exam.language).toLowerCase() !== data.language.toLowerCase() || !keyboardAllowed) {
    return c.json({ error: 'Language and keyboard must match an available examination configuration.' }, 400);
  }
  if (requiresKrutiBranchPermission && data.krutiDevBranchPermitted !== true) {
    return c.json({ error: 'This keyboard layout may be selected only when the relevant exam branch or authority permits it. Confirm permission to continue.' }, 400);
  }
  const existing = await db.prepare("SELECT id FROM student_profiles WHERE user_id = ? AND exam_id = ? AND status = 'active'").bind(userId, data.examId).first();
  if (existing) return c.json({ error: 'An active profile for this examination already exists.' }, 409);

  const inserted = await db.prepare(
    "INSERT INTO student_profiles (user_id, exam_id, language, keyboard, priority, qualification, progress, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, 'active', datetime('now'), datetime('now'))"
  ).bind(userId, data.examId, data.language, data.keyboard, data.priority || 1, data.qualification || '').run();

  const profile = await db.prepare('SELECT * FROM student_profiles WHERE id = ? AND user_id = ?')
    .bind(inserted.meta.last_row_id, userId).first();
  return c.json({ success: true, profile }, 201);
});

app.post('/api/practice/sessions', zValidator('json', practiceSessionSchema), async (c) => {
  const db = c.get('db');
  const userId = c.get('user').userId;
  const data = c.req.valid('json');

  const profile = await db.prepare(
    "SELECT sp.id, sp.exam_id, sp.plan, e.code AS exam_code, e.name AS exam_name, e.language AS exam_language, e.input_mode, e.profile_configuration, e.duration_minutes, e.evaluation_mode, e.error_penalty, e.max_errors, e.passing_wpm, e.passing_accuracy, u.candidate_category FROM student_profiles sp JOIN examinations e ON e.id = sp.exam_id JOIN users u ON u.id = sp.user_id WHERE sp.id = ? AND sp.user_id = ? AND sp.status = 'active' AND e.status = 'active'"
  ).bind(data.examProfileId, userId).first();
  if (!profile || !isApprovedExamProfileCode(profile.exam_code)) return c.json({ error: 'Active approved examination profile not found.' }, 404);

  const upPoliceProfile = getUpPoliceTypingProfile(profile);
  const intervalMinutes = Number(upPoliceProfile?.interTestIntervalMinutes) || 0;
  const oppositeLanguageCode = profile.exam_code === 'UP_POLICE_COMPUTER_OPERATOR_EN'
    ? 'UP_POLICE_COMPUTER_OPERATOR_HI'
    : profile.exam_code === 'UP_POLICE_COMPUTER_OPERATOR_HI'
      ? 'UP_POLICE_COMPUTER_OPERATOR_EN'
      : null;
  if (intervalMinutes > 0 && oppositeLanguageCode) {
    const previousLanguageTest = await db.prepare(
      "SELECT CAST(strftime('%s', 'now') - strftime('%s', ps.ended_at) AS INTEGER) AS seconds_since_completion FROM practice_sessions ps JOIN student_profiles sp ON sp.id = ps.exam_profile_id JOIN examinations e ON e.id = sp.exam_id WHERE ps.student_id = ? AND ps.status = 'completed' AND ps.attempt_mode IN ('exam', 'mock') AND ps.ended_at IS NOT NULL AND e.code = ? ORDER BY ps.ended_at DESC LIMIT 1"
    ).bind(userId, oppositeLanguageCode).first();
    const secondsSinceCompletion = Number(previousLanguageTest?.seconds_since_completion);
    const intervalSeconds = intervalMinutes * 60;
    if (previousLanguageTest && Number.isFinite(secondsSinceCompletion) && secondsSinceCompletion < intervalSeconds) {
      const retryAfterSeconds = Math.max(1, intervalSeconds - Math.max(0, secondsSinceCompletion));
      return c.json({
        error: 'Wait ' + Math.ceil(retryAfterSeconds / 60) + ' more minute(s) before starting the other UP Police Computer Operator language test.',
        code: 'UP_POLICE_INTER_TEST_INTERVAL',
        retryAfterSeconds
      }, 429);
    }
  }

  const passage = await db.prepare(
    "SELECT id, passage_number, content, language, format, formatter_config FROM passages WHERE id = ? AND exam_id = ? AND status = 'published'"
  ).bind(data.passageId, profile.exam_id).first();
  if (!passage || Number(passage.passage_number) !== data.passageNumber) {
    return c.json({ error: 'Published passage does not belong to the selected examination profile.' }, 404);
  }
  // Any published passage belonging to this active examination is eligible.
  const nativeExamConfig = getNativeExamProfile(profile);
  const attemptMode = data.attemptMode === 'mock' ? 'mock' : 'exam';

  const attemptRulesSnapshot = {
    snapshot_version: 1,
    code: String(profile.exam_code).toUpperCase(),
    exam_name: profile.exam_name || null,
    exam_language: profile.exam_language || passage.language,
    input_mode: profile.input_mode || null,
    profile_configuration: profile.profile_configuration || '{}',
    duration_minutes: Number(profile.duration_minutes) || null,
    evaluation_mode: profile.evaluation_mode || null,
    error_penalty: profile.error_penalty ?? 1,
    max_errors: profile.max_errors ?? null,
    passing_wpm: profile.passing_wpm ?? 0,
    passing_accuracy: profile.passing_accuracy ?? 0,
    candidate_category: profile.candidate_category || null,
    inter_test_interval_minutes: intervalMinutes || null
  };
  // Store the exact passage and examination rules selected for this attempt.
  // The SELECT captures passage text atomically with session creation.
  const inserted = await db.prepare(
    "INSERT INTO practice_sessions (student_id, exam_profile_id, passage_id, passage_number, started_at, attempt_mode, typing_started_at, status, reference_text_snapshot, passage_language_snapshot, attempt_rules_snapshot) SELECT ?, ?, p.id, p.passage_number, datetime('now'), ?, NULL, 'active', p.content, p.language, ? FROM passages p WHERE p.id = ? AND p.exam_id = ? AND p.passage_number = ? AND p.status = 'published'"
  ).bind(userId, data.examProfileId, attemptMode, JSON.stringify(attemptRulesSnapshot), data.passageId, profile.exam_id, data.passageNumber).run();
  if (Number(inserted.meta?.changes || 0) !== 1) {
    return c.json({ error: 'Published passage does not belong to the selected examination profile.' }, 404);
  }

  const session = await db.prepare(
    'SELECT * FROM practice_sessions WHERE id = ? AND student_id = ?'
  ).bind(inserted.meta.last_row_id, userId).first();
  return c.json({ success: true, session }, 201);
});

app.post('/api/practice/sessions/:sessionId/start', async (c) => {
  const db = c.get('db');
  const userId = c.get('user').userId;
  const sessionId = Number(c.req.param('sessionId'));
  if (!Number.isSafeInteger(sessionId) || sessionId <= 0) return c.json({ error: 'Invalid practice session.' }, 400);

  const session = await db.prepare(
    'SELECT id, status, typing_started_at, datetime(\'now\') AS server_now FROM practice_sessions WHERE id = ? AND student_id = ?'
  ).bind(sessionId, userId).first();
  if (!session) return c.json({ error: 'Practice session not found.' }, 404);
  if (session.status !== 'active') return c.json({ error: 'Only an active practice session can be started.' }, 409);

  if (!session.typing_started_at) {
    await db.prepare(
      "UPDATE practice_sessions SET typing_started_at = datetime('now'), last_activity_at = datetime('now') WHERE id = ? AND student_id = ? AND status = 'active' AND typing_started_at IS NULL"
    ).bind(sessionId, userId).run();
  }
  const updated = await db.prepare(
    'SELECT id, status, typing_started_at, datetime(\'now\') AS server_now FROM practice_sessions WHERE id = ? AND student_id = ?'
  ).bind(sessionId, userId).first();
  if (!updated || updated.status !== 'active' || !updated.typing_started_at) {
    return c.json({ error: 'Could not establish the server-side typing start time.' }, 409);
  }
  return c.json({ success: true, session: updated });
});

app.patch('/api/practice/sessions/:sessionId', zValidator('json', sessionUpdateSchema), async (c) => {
  const db = c.get('db');
  const userId = c.get('user').userId;
  const sessionId = Number(c.req.param('sessionId'));
  if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
    return c.json({ error: 'Invalid practice session.' }, 400);
  }

  const data = c.req.valid('json');
  const currentSession = applyAttemptSnapshot(await db.prepare(
    "SELECT ps.id, ps.status, ps.attempt_mode, ps.typing_started_at, ps.reference_text_snapshot, ps.passage_language_snapshot, ps.attempt_rules_snapshot, e.code, e.input_mode, e.profile_configuration, e.duration_minutes, e.evaluation_mode, e.error_penalty, e.max_errors, e.passing_wpm, e.passing_accuracy, p.content AS reference_text, p.language AS passage_language FROM practice_sessions ps JOIN student_profiles sp ON sp.id = ps.exam_profile_id JOIN examinations e ON e.id = sp.exam_id LEFT JOIN passages p ON p.id = ps.passage_id WHERE ps.id = ? AND ps.student_id = ? AND (p.exam_id = sp.exam_id OR p.id IS NULL)"
  ).bind(sessionId, userId).first());
  if (!currentSession || !isApprovedExamProfileCode(currentSession.code)) return c.json({ error: 'Practice session not found.' }, 404);
  if (data.status === 'completed' && currentSession.historical_integrity !== 'verified') {
    return c.json({
      error: 'This attempt has a missing or invalid immutable exam-rules snapshot. Its score cannot be verified; restart the attempt before continuing.',
      code: 'ATTEMPT_RULES_SNAPSHOT_INVALID'
    }, 409);
  }
  if (currentSession.status !== 'active') return c.json({ error: 'Practice session is already closed.' }, 409);

  if (data.inputMetrics?.displayMode && currentSession.attempt_mode !== 'practice') {
    const ahcConfig = getAhcTypingProfile(currentSession);
    const delhiPoliceHcmConfig = getDelhiPoliceHcmProfile(currentSession);
    const policy = getPracticeInputPolicy({
      ...currentSession,
      ahc_typing_config: ahcConfig ? { input_mode: ahcConfig.inputMode } : undefined,
      delhi_police_hcm_config: delhiPoliceHcmConfig || undefined
    });
    const selectedInputMode = getInputModeForDisplayMode(data.inputMetrics.displayMode);
    if (!selectedInputMode || !policy.allowedModes.includes(selectedInputMode)) {
      return c.json({ error: 'Selected typing interface is not permitted by this examination profile. Use ' + policy.examMode + '.' }, 400);
    }
  }

  let authoritative = null;
  let elapsedSeconds = null;
  let completionEndedAt = null;
  if (data.status === 'completed') {
    if (typeof data.typedText !== 'string') {
      return c.json({ error: 'The completed attempt must include its final typing transcript.' }, 400);
    }
    if (!currentSession.typing_started_at) {
      return c.json({ error: 'This attempt has no server-recorded typing start time. Restart the attempt using the latest TypingSkillZone version.', code: 'SERVER_START_TIME_MISSING' }, 409);
    }

    let timedPolicy;
    try {
      timedPolicy = resolveTimedSessionPolicy({ exam: currentSession, attemptMode: currentSession.attempt_mode });
      const startText = String(currentSession.typing_started_at).replace(' ', 'T');
      const startedAt = Date.parse(startText.endsWith('Z') ? startText : startText + 'Z');
      // Use D1's clock for both scoring and the persisted completion timestamp.
      // This prevents Worker/D1 clock skew from changing the saved elapsed time.
      const databaseClock = await db.prepare("SELECT datetime('now') AS server_now").first();
      completionEndedAt = String(databaseClock?.server_now || '');
      const endText = completionEndedAt.replace(' ', 'T');
      const now = Date.parse(endText.endsWith('Z') ? endText : endText + 'Z');
      if (!Number.isFinite(startedAt) || !Number.isFinite(now) || now < startedAt) {
        throw new RangeError('Invalid server timing data.');
      }
      elapsedSeconds = Math.max(1, Math.floor((now - startedAt) / 1000));
      if (timedPolicy.isTimed) elapsedSeconds = Math.min(timedPolicy.durationSeconds, elapsedSeconds);
      const completion = evaluateTimedSessionCompletion({
        startedAt,
        now,
        durationSeconds: timedPolicy.durationSeconds,
        allowEarlySubmission: timedPolicy.allowEarlySubmission,
        attemptMode: currentSession.attempt_mode
      });
      if (!completion.allowed) {
        return c.json({
          error: 'This timed examination cannot be submitted before its configured duration expires.',
          reason: completion.reason,
          remainingSeconds: completion.remainingSeconds
        }, 409);
      }
      authoritative = deriveSavedAttemptMetrics(
        {
          ...currentSession,
          time_taken: elapsedSeconds,
          input_metrics: JSON.stringify({
            ...(data.inputMetrics || {}),
            retypePasses: Number(data.inputMetrics?.retypePasses) || 0
          })
        },
        currentSession.reference_text,
        data.typedText
      );
      if (!authoritative.score) return c.json({ error: authoritative.result?.historical_integrity_reason || 'The server could not calculate a score for this attempt.' }, 409);
    } catch (error) {
      return c.json({ error: error?.message || 'Timed session or scoring policy is invalid.' }, 409);
    }
  }

  const assignments = [];
  const values = [];
  if (data.typedText !== undefined) {
    assignments.push('typed_text = ?');
    values.push(data.typedText);
  }
  if (data.status !== undefined) {
    assignments.push('status = ?');
    values.push(data.status);
  }

  const telemetry = data.inputMetrics ? {
    textInputEvents: data.inputMetrics.textInputEvents,
    backspacePresses: data.inputMetrics.backspacePresses,
    deletePresses: data.inputMetrics.deletePresses,
    enterPresses: data.inputMetrics.enterPresses,
    tabPresses: data.inputMetrics.tabPresses,
    retypePasses: Number(data.inputMetrics.retypePasses) || 0,
    completedPassLengths: Array.isArray(data.inputMetrics.completedPassLengths) ? data.inputMetrics.completedPassLengths : [],
    displayMode: data.inputMetrics.displayMode || null,
    attemptMode: currentSession.attempt_mode
  } : {};
  if (authoritative) {
    const score = authoritative.score;
    Object.assign(telemetry, {
      typedKeystrokes: authoritative.metrics.typedKeystrokes,
      fullMistakes: authoritative.metrics.fullMistakes,
      halfMistakes: authoritative.metrics.halfMistakes,
      totalMistakes: authoritative.metrics.totalMistakes,
      penaltyStrokes: authoritative.metrics.penaltyStrokes,
      minimumKeystrokes: authoritative.metrics.minimumKeystrokes,
      marksObtained: authoritative.metrics.marksObtained,
      maximumMarks: authoritative.metrics.maximumMarks,
      minimumMarks: authoritative.metrics.minimumMarks,
      wrongWords: authoritative.metrics.wrongWords,
      omittedWords: authoritative.metrics.omittedWords,
      correctWords: authoritative.metrics.correctWords,
      minimumNetWPM: authoritative.metrics.minimumNetWPM,
      minimumWPM: authoritative.metrics.minimumWPM,
      deductionPerError: authoritative.metrics.deductionPerError,
      qualification: score.attemptStatus === 'insufficient-attempt' ? 'Insufficient Attempt' : score.practiceOnly ? 'Practice Only' : score.qualified ? 'Qualified' : 'Not Qualified',
      practiceOnly: score.practiceOnly === true,
      attemptStatus: score.attemptStatus ?? null,
      errorCheckingPerformed: score.errorCheckingPerformed !== false,
      scoringStrategy: score.scoringStrategy || null,
      serverScored: true
    });
    assignments.push('gross_wpm = ?', 'net_wpm = ?', 'accuracy = ?', 'total_errors = ?', 'input_metrics = ?');
    values.push(score.grossWPM, score.netWPM, score.accuracy, score.errorCount, JSON.stringify(telemetry));
  } else if (data.inputMetrics) {
    assignments.push('input_metrics = ?');
    values.push(JSON.stringify(telemetry));
  }

  if (assignments.length === 0) return c.json({ error: 'No session fields supplied.' }, 400);
  assignments.push("last_activity_at = datetime('now')");
  if (data.status === 'completed') {
    assignments.push('ended_at = ?');
    values.push(completionEndedAt);
  } else if (data.status === 'abandoned') {
    assignments.push("ended_at = datetime('now')");
  }

  values.push(sessionId, userId);
  const updated = await db.prepare(
    "UPDATE practice_sessions SET " + assignments.join(', ') + " WHERE id = ? AND student_id = ? AND status = 'active'"
  ).bind(...values).run();
  if (updated.meta?.changes !== 1) {
    return c.json({ error: 'Practice session is not active or could not be updated.' }, 409);
  }

  const session = await db.prepare(
    'SELECT * FROM practice_sessions WHERE id = ? AND student_id = ?'
  ).bind(sessionId, userId).first();
  return c.json({ success: true, session, ...(authoritative ? { score: authoritative.score, result: authoritative.result } : {}) });
});

app.get('/api/results', async (c) => {
  const userId = c.get('user').userId;
  const limitValue = Number(c.req.query('limit') || 100);
  const limit = Number.isSafeInteger(limitValue) ? Math.min(Math.max(limitValue, 1), 250) : 100;
  const requestedProfileId = c.req.query('profileId') ?? c.req.query('examProfileId');
  const profileId = requestedProfileId === undefined ? null : Number(requestedProfileId);
  if (requestedProfileId !== undefined && (!Number.isSafeInteger(profileId) || profileId <= 0)) {
    return c.json({ error: 'Invalid examination profile filter.' }, 400);
  }

  let cursor = null;
  const cursorValue = c.req.query('cursor');
  if (cursorValue) {
    try {
      const decoded = JSON.parse(atob(cursorValue));
      if (!decoded || typeof decoded.createdAt !== 'string' || !Number.isSafeInteger(decoded.id)
        || decoded.id <= 0 || !Number.isFinite(Date.parse(decoded.createdAt))) throw new Error('Invalid cursor');
      cursor = decoded;
    } catch {
      return c.json({ error: 'Invalid result-history cursor.' }, 400);
    }
  }

  const rows = await c.get('db').prepare(
    'SELECT r.*, ps.attempt_mode AS attempt_mode, ps.typed_text, ps.input_metrics, ps.reference_text_snapshot, ps.passage_language_snapshot, ps.attempt_rules_snapshot, e.code AS exam_code, p.content AS reference_text, p.title AS passage_title, e.name AS exam_name, e.language AS exam_language, e.evaluation_mode, e.error_penalty, e.max_errors, e.passing_wpm, e.passing_accuracy, e.profile_configuration ' +
    'FROM results r LEFT JOIN practice_sessions ps ON ps.id = r.practice_session_id AND ps.student_id = r.student_id ' +
    'LEFT JOIN passages p ON p.id = r.passage_id LEFT JOIN examinations e ON e.code = r.examination_code ' +
    'WHERE r.student_id = ? AND (? IS NULL OR r.examination_profile_id = ?) ' +
    'AND (? IS NULL OR r.created_at < ? OR (r.created_at = ? AND r.id < ?)) ' +
    'ORDER BY r.created_at DESC, r.id DESC LIMIT ?'
  ).bind(userId, profileId, profileId, cursor ? cursor.createdAt : null,
    cursor ? cursor.createdAt : null, cursor ? cursor.createdAt : null,
    cursor ? cursor.id : null, limit + 1).all();

  const fetched = rows.results || [];
  const hasMore = fetched.length > limit;
  const pageRows = hasMore ? fetched.slice(0, limit) : fetched;
  const results = pageRows.map((row) => {
    const typedText = row.typed_text === null || row.typed_text === undefined
      ? null
      : String(row.typed_text);
    const referenceText = row.reference_text_snapshot === null || row.reference_text_snapshot === undefined
      ? null
      : String(row.reference_text_snapshot);
    return deriveSavedAttemptMetrics(row, referenceText, typedText).result;
  });
  const last = pageRows[pageRows.length - 1];
  const nextCursor = hasMore && last
    ? btoa(JSON.stringify({ createdAt: last.created_at, id: Number(last.id) }))
    : null;
  return c.json({ success: true, results, hasMore, nextCursor });
});

app.get('/api/public/leaderboard', async (c) => { const db = c.get('db'); const limitRaw = Number(c.req.query('limit') || 10); const limit = Number.isSafeInteger(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 25) : 10; const examIdParam = String(c.req.query('examId') || '').trim(); const { results: rawExams = [] } = await db.prepare("SELECT id, code, name FROM examinations WHERE status = 'active' ORDER BY display_order, name").all(); const profiles = rawExams.filter(e => isApprovedExamProfileCode(e.code)).map(e => ({ id: e.id, code: e.code, name: e.name })); let resolvedExam = null; if (examIdParam !== '') { const eid = Number(examIdParam); if (!Number.isSafeInteger(eid) || eid <= 0) return c.json({ error: 'Invalid examId.' }, 400); resolvedExam = profiles.find(p => Number(p.id) === eid) || await db.prepare("SELECT id, code, name FROM examinations WHERE id = ? LIMIT 1").bind(eid).first(); } else if (profiles.length) { resolvedExam = profiles[0]; } if (!resolvedExam) return c.json({ success: true, profiles, examId: null, examName: null, entries: [] }); const { results: rows = [] } = await db.prepare("SELECT r.student_id, r.net_wpm, r.gross_wpm, r.accuracy, r.created_at, u.name, u.email FROM results r JOIN users u ON u.id = r.student_id LEFT JOIN student_profiles sp ON sp.id = r.examination_profile_id WHERE (sp.exam_id = ? OR r.examination_code = ?) GROUP BY r.student_id HAVING r.net_wpm = MAX(r.net_wpm) ORDER BY r.net_wpm DESC, r.accuracy DESC, r.created_at ASC LIMIT ?").bind(Number(resolvedExam.id), String(resolvedExam.code || ''), limit).all(); const maskName = (name, email) => { const raw = String(name || '').trim(); if (raw) { const parts = raw.split(/\s+/).filter(Boolean); return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0]; } const local = String(email || '').split('@')[0] || 'Learner'; return local.length > 2 ? `${local.slice(0, 2)}***` : `${local[0] || 'L'}***`; }; const entries = rows.map(row => ({ displayName: maskName(row.name, row.email), netWpm: row.net_wpm, grossWpm: row.gross_wpm, accuracy: row.accuracy, createdAt: row.created_at })); return c.json({ success: true, profiles, examId: Number(resolvedExam.id), examName: resolvedExam.name, entries }); }); app.get('/api/student/leaderboard', authMiddleware, async (c) => { const db = c.get('db'); const examIdParam = c.req.query('examId'); const profileIdParam = c.req.query('profileId'); const passageIdParam = c.req.query('passageId'); const conditions = []; const params = []; let resolvedExamId = null; if (examIdParam !== undefined && examIdParam !== '') { const eid = Number(examIdParam); if (!Number.isSafeInteger(eid) || eid <= 0) return c.json({ error: 'Invalid examId.' }, 400); resolvedExamId = eid; } else if (profileIdParam !== undefined && profileIdParam !== '') { const pid = Number(profileIdParam); if (!Number.isSafeInteger(pid) || pid <= 0) return c.json({ error: 'Invalid profileId.' }, 400); const profile = await db.prepare('SELECT exam_id FROM student_profiles WHERE id = ?').bind(pid).first(); if (!profile || !profile.exam_id) return c.json({ success: true, entries: [] }); resolvedExamId = Number(profile.exam_id); } if (resolvedExamId !== null) { conditions.push('sp.exam_id = ?'); params.push(resolvedExamId); } if (passageIdParam !== undefined && passageIdParam !== '') { const psgId = Number(passageIdParam); if (!Number.isSafeInteger(psgId) || psgId <= 0) return c.json({ error: 'Invalid passageId.' }, 400); conditions.push('r.passage_id = ?'); params.push(psgId); } const whereSql = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : ''; const sql = `SELECT r.net_wpm, r.gross_wpm, r.accuracy, r.qualification, r.created_at, r.passage_id, sp.exam_id, u.name FROM results r JOIN users u ON u.id = r.student_id LEFT JOIN student_profiles sp ON sp.id = r.examination_profile_id ${whereSql} ORDER BY r.net_wpm DESC, r.accuracy DESC, r.created_at ASC LIMIT 25`; const { results: rows = [] } = await db.prepare(sql).bind(...params).all(); const entries = rows.map((row) => { const rawName = String(row.name || 'Student').trim(); const parts = rawName.split(/\s+/).filter(Boolean); const displayName = parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : (parts[0] || 'Student'); return { displayName, netWpm: row.net_wpm, grossWpm: row.gross_wpm, accuracy: row.accuracy, qualified: String(row.qualification || '').toLowerCase() === 'qualified', createdAt: row.created_at, passageId: row.passage_id, examId: row.exam_id }; }); return c.json({ success: true, entries }); }); app.get('/api/student/streak', authMiddleware, async (c) => { const userId = c.get('user').userId; const db = c.get('db'); const { results: rows = [] } = await db.prepare('SELECT created_at FROM results WHERE student_id = ? ORDER BY created_at DESC LIMIT 500').bind(userId).all(); const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000; const toIstDateStr = (value) => { const raw = String(value || '').trim(); if (!raw) return null; const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`; const ms = Date.parse(normalized); if (Number.isNaN(ms)) return null; return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10); }; const uniqueDatesSet = new Set(); for (const row of rows) { const d = toIstDateStr(row.created_at); if (d) uniqueDatesSet.add(d); } const todayMs = Date.now() + IST_OFFSET_MS; const dateStrFromOffset = (daysAgo) => new Date(todayMs - daysAgo * 86400000).toISOString().slice(0, 10); const todayIst = dateStrFromOffset(0); const yesterdayIst = dateStrFromOffset(1); let currentStreak = 0; if (uniqueDatesSet.has(todayIst) || uniqueDatesSet.has(yesterdayIst)) { let cursorOffset = uniqueDatesSet.has(todayIst) ? 0 : 1; while (uniqueDatesSet.has(dateStrFromOffset(cursorOffset))) { currentStreak += 1; cursorOffset += 1; } } const sortedDates = Array.from(uniqueDatesSet).sort(); let longestStreak = 0; let running = 0; let prevMs = null; for (const dateStr of sortedDates) { const currMs = Date.parse(`${dateStr}T00:00:00Z`); if (prevMs !== null && Math.round((currMs - prevMs) / 86400000) === 1) { running += 1; } else { running = 1; } if (running > longestStreak) longestStreak = running; prevMs = currMs; } const last7Days = []; for (let i = 6; i >= 0; i -= 1) { const date = dateStrFromOffset(i); last7Days.push({ date, active: uniqueDatesSet.has(date) }); } return c.json({ success: true, currentStreak, longestStreak, totalAttempts: rows.length, last7Days }); }); app.get('/api/student/dashboard-summary', async (c) => {
  const userId = c.get('user').userId;
  // Practice activity is retained, but practice-only attempts never enter
  // official examination counts, averages, best scores, or profile highlights.
  const activityAttemptConditions = [
    'ps.reference_text_snapshot IS NOT NULL',
    'length(trim(ps.reference_text_snapshot)) > 0',
    'r.time_taken IS NOT NULL',
    'CAST(r.time_taken AS REAL) > 0',
    "CASE WHEN json_valid(ps.attempt_rules_snapshot) = 1 THEN CASE WHEN json_type(ps.attempt_rules_snapshot) = 'object' THEN ((lower(COALESCE(r.source, 'exam')) = 'practice' OR lower(COALESCE(ps.attempt_mode, 'exam')) = 'practice') OR (CAST(r.time_taken AS REAL) <= CAST(json_extract(ps.attempt_rules_snapshot, '$.duration_minutes') AS REAL) * 60 AND (CAST(r.time_taken AS REAL) = CAST(json_extract(ps.attempt_rules_snapshot, '$.duration_minutes') AS REAL) * 60 OR COALESCE(json_extract(json_extract(ps.attempt_rules_snapshot, '$.profile_configuration'), '$.timed_practice.allowEarlySubmission'), json_extract(json_extract(ps.attempt_rules_snapshot, '$.profile_configuration'), '$.allowEarlySubmission'), json_extract(json_extract(ps.attempt_rules_snapshot, '$.profile_configuration'), '$.allow_early_submission'), CASE WHEN json_extract(ps.attempt_rules_snapshot, '$.code') IN ('AHC_RO_ARO_EN', 'AHC_RO_ARO_HI_MANGAL', 'AHC_COMPUTER_ASSISTANT_EN', 'AHC_COMPUTER_ASSISTANT_HI_MANGAL') THEN 1 ELSE 0 END, 0) = 1))) ELSE 0 END ELSE 0 END = 1",
    'json_valid(ps.attempt_rules_snapshot) = 1',
    "json_type(ps.attempt_rules_snapshot) = 'object'",
    "(json_type(ps.attempt_rules_snapshot, '$.snapshot_version') IS NULL OR json_type(ps.attempt_rules_snapshot, '$.snapshot_version') = 'null' OR json_extract(ps.attempt_rules_snapshot, '$.snapshot_version') = 1)",
    "json_type(ps.attempt_rules_snapshot, '$.code') = 'text'",
    "length(trim(json_extract(ps.attempt_rules_snapshot, '$.code'))) > 0",
    "json_type(ps.attempt_rules_snapshot, '$.duration_minutes') IN ('integer', 'real')",
    "CAST(json_extract(ps.attempt_rules_snapshot, '$.duration_minutes') AS REAL) > 0",
    "json_type(ps.attempt_rules_snapshot, '$.evaluation_mode') = 'text'",
    "json_extract(ps.attempt_rules_snapshot, '$.evaluation_mode') IN ('character', 'word')",
    "json_type(ps.attempt_rules_snapshot, '$.error_penalty') IN ('integer', 'real')",
    "(json_type(ps.attempt_rules_snapshot, '$.max_errors') IS NULL OR json_type(ps.attempt_rules_snapshot, '$.max_errors') IN ('null', 'integer', 'real'))",
    "json_type(ps.attempt_rules_snapshot, '$.passing_wpm') IN ('integer', 'real')",
    "json_type(ps.attempt_rules_snapshot, '$.passing_accuracy') IN ('integer', 'real')",
    "json_valid(json_extract(ps.attempt_rules_snapshot, '$.profile_configuration')) = 1",
    "json_type(json_extract(ps.attempt_rules_snapshot, '$.profile_configuration')) = 'object'"
  ];
  const activityWhereSql = activityAttemptConditions.map(condition => '   AND ' + condition).join('\n');
  const qualificationWhereSql = [
    ...activityAttemptConditions,
    "lower(COALESCE(r.source, 'exam')) <> 'practice'",
    "lower(COALESCE(ps.attempt_mode, 'exam')) <> 'practice'",
    "lower(trim(COALESCE(r.qualification, ''))) <> 'practice only'"
  ].map(condition => '   AND ' + condition).join('\n');
  const joins = [
    '  FROM results r',
    '  JOIN practice_sessions ps',
    '    ON ps.id = r.practice_session_id',
    '   AND ps.student_id = r.student_id',
    ' WHERE r.student_id = ?'
  ].join('\n');
  const summarySql = [
    'SELECT COUNT(*) AS total_tests,',
    '       AVG(r.net_wpm) AS average_net_wpm,',
    '       MAX(r.net_wpm) AS best_net_wpm,',
    '       AVG(r.accuracy) AS average_accuracy',
    joins,
    qualificationWhereSql
  ].join('\n');
  const practiceTimeSql = [
    'SELECT COALESCE(SUM(r.time_taken), 0) AS practice_seconds',
    joins,
    activityWhereSql
  ].join('\n');
  const db = c.get('db');
  const [summary, practiceTime] = await Promise.all([
    db.prepare(summarySql).bind(userId).first(),
    db.prepare(practiceTimeSql).bind(userId).first()
  ]);
  const latestProfileSql = [
    'SELECT examination_profile_id, net_wpm, accuracy',
    '  FROM (',
    '    SELECT r.examination_profile_id, r.net_wpm, r.accuracy,',
    '           ROW_NUMBER() OVER (PARTITION BY r.examination_profile_id ORDER BY r.created_at DESC, r.id DESC) AS latest_rank',
    '      FROM results r',
    '      JOIN practice_sessions ps',
    '        ON ps.id = r.practice_session_id',
    '       AND ps.student_id = r.student_id',
    '     WHERE r.student_id = ?',
    qualificationWhereSql,
    '  )',
    ' WHERE latest_rank = 1'
  ].join('\n');
  const latestProfileRows = await db.prepare(latestProfileSql).bind(userId).all();
  const latestProfileResults = (latestProfileRows.results || []).map(row => ({
    profileId: Number(row.examination_profile_id),
    netWpm: row.net_wpm === null || row.net_wpm === undefined ? null : Number(row.net_wpm),
    accuracy: row.accuracy === null || row.accuracy === undefined ? null : Number(row.accuracy)
  })).filter(row => Number.isSafeInteger(row.profileId) && row.profileId > 0);
  const totalTests = Number(summary?.total_tests) || 0;
  const finiteOrNull = value => value === null || value === undefined || !Number.isFinite(Number(value))
    ? null
    : Number(value);
  return c.json({
    success: true,
    summary: {
      totalTests,
      practiceSeconds: Number(practiceTime?.practice_seconds) || 0,
      averageNetWpm: totalTests ? finiteOrNull(summary?.average_net_wpm) : null,
      bestNetWpm: totalTests ? finiteOrNull(summary?.best_net_wpm) : null,
      averageAccuracy: totalTests ? finiteOrNull(summary?.average_accuracy) : null
    },
    latestProfileResults
  });
});

app.get('/api/practice/sessions', async (c) => {
  const userId = c.get('user').userId;
  const sessions = await c.get('db').prepare(
    'SELECT * FROM practice_sessions WHERE student_id = ? ORDER BY started_at DESC LIMIT 100'
  ).bind(userId).all();
  return c.json({ success: true, sessions: sessions.results || [] });
});

function readAttemptRulesSnapshot(record) {
  if (!record || typeof record !== 'object') return { status: 'legacy_unverified', snapshot: null };
  let snapshot = record.attempt_rules_snapshot;
  if (typeof snapshot === 'string') {
    try { snapshot = JSON.parse(snapshot); } catch { return { status: 'snapshot_invalid', snapshot: null }; }
  }
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return { status: snapshot == null ? 'legacy_unverified' : 'snapshot_invalid', snapshot: null };
  }
  const configuration = snapshot.profile_configuration;
  let parsedConfiguration = configuration;
  if (typeof configuration === 'string') {
    try { parsedConfiguration = JSON.parse(configuration); } catch {
      return { status: 'snapshot_invalid', snapshot: null };
    }
  }
  const valid = (snapshot.snapshot_version == null || snapshot.snapshot_version === 1)
    && typeof snapshot.code === 'string' && snapshot.code.trim().length > 0
    && Number.isFinite(Number(snapshot.duration_minutes)) && Number(snapshot.duration_minutes) > 0
    && ['character', 'word'].includes(snapshot.evaluation_mode)
    && Number.isFinite(Number(snapshot.error_penalty))
    && (snapshot.max_errors == null || Number.isFinite(Number(snapshot.max_errors)))
    && Number.isFinite(Number(snapshot.passing_wpm))
    && Number.isFinite(Number(snapshot.passing_accuracy))
    && parsedConfiguration && typeof parsedConfiguration === 'object' && !Array.isArray(parsedConfiguration);
  if (!valid) return { status: 'snapshot_invalid', snapshot: null };
  return { status: 'verified', snapshot: { ...snapshot, profile_configuration: parsedConfiguration } };
}

function applyAttemptSnapshot(record) {
  if (!record || typeof record !== 'object') return record;
  const integrity = readAttemptRulesSnapshot(record);
  if (integrity.status !== 'verified') {
    return { ...record, historical_integrity: integrity.status };
  }
  return {
    ...record,
    ...integrity.snapshot,
    historical_integrity: 'verified',
    reference_text: record.reference_text_snapshot,
    passage_language: record.passage_language_snapshot ?? record.passage_language
  };
}

function deriveSavedAttemptMetrics(record, referenceText, typedText) {
  const integrity = readAttemptRulesSnapshot(record);
  record = applyAttemptSnapshot(record);
  referenceText = record.reference_text_snapshot;
  if (integrity.status !== 'verified' || typeof referenceText !== 'string' || !referenceText.trim()) {
    const result = {
      ...record,
      historical_integrity: integrity.status === 'snapshot_invalid' ? 'snapshot_invalid' : 'legacy_unverified',
      historical_integrity_reason: integrity.status !== 'verified'
        ? 'The original exam-rule snapshot is missing or invalid.'
        : 'The original passage snapshot is missing.',
      reconstruction_available: false,
      typed_text_available: false
    };
    delete result.typed_text;
    delete result.reference_text;
    delete result.reference_text_snapshot;
    delete result.passage_language_snapshot;
    delete result.attempt_rules_snapshot;
    delete result.input_metrics;
    return { result, analysis: null, score: null, metrics: null };
  }  if (typedText === null || typedText === undefined) {
    let savedInputMetrics = {};
    try {
      const parsedInputMetrics = record.input_metrics && typeof record.input_metrics === 'string'
        ? JSON.parse(record.input_metrics)
        : record.input_metrics; savedInputMetrics = parsedInputMetrics && typeof parsedInputMetrics === 'object' && !Array.isArray(parsedInputMetrics) ? parsedInputMetrics : {};
    } catch { savedInputMetrics = {}; }
    const nativeProfile = getNativeExamProfile(record);
    const hcmProfile = getDelhiPoliceHcmProfile(record);
    const upPoliceProfile = getUpPoliceTypingProfile(record);
    const retypePasses = (nativeProfile?.retypeAllowed === true || hcmProfile?.retypeAllowed === true || upPoliceProfile?.retypeAllowed === true)
      ? Math.min(10, Math.max(0, Number(savedInputMetrics.retypePasses) || 0))
      : 0;
    const retypeUnverified = retypePasses > 0;
    const result = {
      ...record,
      historical_integrity: retypeUnverified ? 'retype_unverified' : 'verified',
      historical_integrity_reason: retypeUnverified
        ? 'The saved retype attempt has no transcript available to verify its pass boundaries.'
        : record.historical_integrity_reason ?? null,
      reconstruction_available: false,
      typed_text_available: false
    };
    delete result.typed_text;
    delete result.reference_text;
    delete result.input_metrics;
    return { result, analysis: null, score: null, metrics: null };
  }
  const source = String(referenceText);
  const transcript = String(typedText);
  const aiimsProfile = getAiimsCreProfile(record);
  const ahcProfile = getAhcTypingProfile(record);
  const upPoliceProfile = getUpPoliceTypingProfile(record);
  const delhiPoliceHcmProfile = getDelhiPoliceHcmProfile(record);
  const delhiPoliceAwotpoProfile = getDelhiPoliceAwotpoProfile(record);
  const nativeExamProfile = getNativeExamProfile(record);
  let savedInputMetrics = {};
  try {
    const parsedInputMetrics = record.input_metrics && typeof record.input_metrics === 'string'
      ? JSON.parse(record.input_metrics)
      : record.input_metrics; savedInputMetrics = parsedInputMetrics && typeof parsedInputMetrics === 'object' && !Array.isArray(parsedInputMetrics) ? parsedInputMetrics : {};
  } catch { savedInputMetrics = {}; }
  const retypePasses = (nativeExamProfile?.retypeAllowed === true || delhiPoliceHcmProfile?.retypeAllowed === true || upPoliceProfile?.retypeAllowed === true)
    ? Math.min(10, Math.max(0, Number(savedInputMetrics.retypePasses) || 0))
    : 0;
  const completedPassLengths = Array.isArray(savedInputMetrics.completedPassLengths)
    ? savedInputMetrics.completedPassLengths : null;
  let fullPassageCompleted = false;
  let retypeBoundaryError = null;
  if (retypePasses > 0 && !completedPassLengths) {
    retypeBoundaryError = 'This retype attempt predates verified pass-boundary telemetry and cannot be safely realigned.';
  } else if (completedPassLengths) {
    if (completedPassLengths.length !== retypePasses) {
      retypeBoundaryError = 'Completed passage boundaries do not match the recorded retype count.';
    } else {
      let offset = 0;
      for (const length of completedPassLengths) {
        const completedPass = transcript.slice(offset, offset + length);
        if (completedPass.length !== length) {
          retypeBoundaryError = 'A completed retype pass is missing from the saved transcript.';
          break;
        }
        const passAnalysis = analyzeTyping(source, completedPass);
        if (!isCompleteRetypePass(passAnalysis)) {
          retypeBoundaryError = 'A recorded completed retype pass does not contain a complete passage attempt.';
          break;
        }
        offset += length;
        if (transcript[offset] !== ' ') {
          retypeBoundaryError = 'Completed retype passes must be separated by one space.';
          break;
        }
        offset += 1;
      }
    }
  }
  if (retypeBoundaryError) {
    const result = {
      ...record,
      historical_integrity: 'retype_unverified',
      historical_integrity_reason: retypeBoundaryError,
      reconstruction_available: false,
      typed_text_available: true
    };
    delete result.typed_text;
    delete result.reference_text;
    delete result.reference_text_snapshot;
    delete result.passage_language_snapshot;
    delete result.attempt_rules_snapshot;
    delete result.input_metrics;
    return { result, analysis: null, score: null, metrics: null };
  }
  const recordedDuration = record.time_taken === null || record.time_taken === undefined
    ? null
    : Number(record.time_taken);
  const savedAttemptMode = String(record.attempt_mode || (
    record.source === 'practice' ? 'practice' : record.source === 'mock' ? 'mock' : 'exam'
  )).toLowerCase();
  let timedPolicy = null;
  try {
    timedPolicy = resolveTimedSessionPolicy({
      exam: record,
      attemptMode: savedAttemptMode
    });
  } catch { timedPolicy = null; }
  const configuredDuration = Number(timedPolicy?.durationSeconds);
  const timingIntegrityError = recordedDuration === null ||
      !Number.isFinite(recordedDuration) || recordedDuration <= 0
    ? 'The saved attempt has an invalid elapsed duration and cannot be accurately reconstructed.'
    : timedPolicy.isTimed && (!Number.isFinite(configuredDuration) || configuredDuration <= 0)
      ? 'The saved attempt has no valid configured duration and cannot be accurately reconstructed.'
      : timedPolicy.isTimed && timedPolicy.allowEarlySubmission !== true && recordedDuration !== configuredDuration
        ? 'The saved attempt duration does not match the configured fixed examination duration.'
        : timedPolicy.isTimed && timedPolicy.allowEarlySubmission === true && recordedDuration > configuredDuration
          ? 'The saved attempt duration exceeds the configured early-submission window.'
          : null;
  if (timingIntegrityError) {
    const result = {
      ...record,
      historical_integrity: 'timing_unverified',
      historical_integrity_reason: timingIntegrityError,
      reconstruction_available: false,
      typed_text_available: true
    };
    delete result.typed_text;
    delete result.reference_text;
    delete result.reference_text_snapshot;
    delete result.passage_language_snapshot;
    delete result.attempt_rules_snapshot;
    delete result.input_metrics;
    return { result, analysis: null, score: null, metrics: null };
  }
  const scoringSource = retypePasses ? Array(retypePasses + 1).fill(source).join(' ') : source;
  const analysis = analyzeTyping(scoringSource, transcript);
  // Completion is determined across every reference copy, including the final
  // pass after any retype; an earlier completed pass cannot qualify an unfinished last pass.
  fullPassageCompleted = isCompleteRetypePass(analysis);
  let score = delhiPoliceAwotpoProfile
    ? evaluateDelhiPoliceAwotpoTyping({ analysis, typedText: transcript, durationSeconds: Number(record.time_taken) || delhiPoliceAwotpoProfile.durationSeconds, profile: delhiPoliceAwotpoProfile })
    : delhiPoliceHcmProfile
    ? evaluateDelhiPoliceHcmTyping({ analysis, typedText: transcript, durationSeconds: delhiPoliceHcmProfile.durationSeconds, profile: delhiPoliceHcmProfile })
    : ahcProfile
    ? evaluateAhcTyping({ analysis, durationSeconds: Number(record.time_taken) || ahcProfile.durationSeconds, profile: ahcProfile })
    : aiimsProfile
    ? applyAiimsCreQualification(evaluateAiimsCreTyping({
        typedKeystrokes: countKeystrokes(transcript),
        analysis,
        durationSeconds: aiimsProfile.durationSeconds,
        penaltyStrokesPerMistake: aiimsProfile.penaltyStrokesPerMistake
      }), record)
    : upPoliceProfile
    ? evaluateUpPoliceTyping({ analysis, durationSeconds: Number(record.time_taken) || upPoliceProfile.durationSeconds, profile: upPoliceProfile })
    : nativeExamProfile
    ? evaluateNativeExamTyping({ analysis, typedText: transcript, durationSeconds: Number(record.time_taken) || nativeExamProfile.durationSeconds, profile: nativeExamProfile, candidateCategory: record.candidate_category || record.category || null, fullPassageCompleted })
    : evaluateTyping({
        expectedText: source,
        typedText: transcript,
        elapsedSeconds: Number(record.time_taken) || 1,
        evaluationMode: record.evaluation_mode || 'character',
        errorPenalty: record.error_penalty ?? 1,
        maxErrors: record.max_errors ?? null,
        requiredNetWPM: Number(record.passing_wpm) || 0,
        minAccuracy: Number(record.passing_accuracy) || 0
      });
  score.time_taken = Number(record.time_taken) || Number(score.elapsed) || null;
  if (savedAttemptMode === 'practice') {
    score.practiceOnly = true;
    score.qualified = false;
    score.qualificationOnly = false;
  }
  const reconstructedQualification = score.attemptStatus === 'insufficient-attempt'
    ? 'Insufficient Attempt'
    : score.practiceOnly ? 'Practice Only' : score.qualified ? 'Qualified' : 'Not Qualified';
  const storedMetricAudit = compareStoredAttemptMetrics({
    record,
    score,
    qualification: reconstructedQualification,
    typedKeystrokes: countKeystrokes(transcript)
  });
  const storedMetricMismatches = storedMetricAudit.mismatches;
  const storedMetricsConsistency = storedMetricAudit.consistency;
  const keystrokes = countKeystrokes(transcript);
  const result = {
    ...record,
    historical_integrity: 'verified',
    reconstruction_available: score.errorCheckingPerformed !== false,
    stored_gross_wpm: record.gross_wpm,
    stored_net_wpm: record.net_wpm,
    stored_accuracy: record.accuracy,
    stored_total_errors: record.total_errors,
    stored_qualification: record.qualification,
    stored_metrics_consistency: storedMetricsConsistency,
    stored_metric_mismatches: storedMetricMismatches,
    stored_metrics_checked_fields: storedMetricAudit.checkedFields,
    gross_wpm: score.grossWPM,
    net_wpm: score.errorCheckingPerformed === false ? null : score.netWPM,
    accuracy: score.errorCheckingPerformed === false ? null : score.accuracy,
    total_errors: score.errorCheckingPerformed === false ? null : score.errorCount,
    full_mistakes: score.errorCheckingPerformed === false ? null : score.fullMistakes ?? analysis.summary.fullMistakes,
    half_mistakes: score.errorCheckingPerformed === false ? null : score.halfMistakes ?? analysis.summary.halfMistakes,
    total_mistakes: score.errorCheckingPerformed === false ? null : score.totalMistakes ?? analysis.summary.totalMistakes,
    penalty_strokes: score.errorCheckingPerformed === false ? null : score.penaltyStrokes ?? null,
    minimum_keystrokes: score.minimumKeystrokes ?? null,
    minimum_net_wpm: score.minimumNetWPM ?? null,
    minimum_wpm: score.minimumWPM ?? null,
    minimum_accuracy: score.minimumAccuracy ?? null,
    accuracy_gate_met: score.accuracyGateMet ?? null,
    speed_gate_met: score.speedGateMet ?? null,
    minimum_keystrokes_per_hour: score.minimumKeystrokesPerHour ?? null,
    minimum_net_keystrokes_per_hour: score.minimumNetKeystrokesPerHour ?? null,
    category_used: score.categoryUsed ?? null,
    category_required: score.categoryRequired === true,
    category_status: score.categoryStatus ?? null,
    maximum_error_percentage: score.maximumErrorPercentage ?? null,
    retype_passes: retypePasses,
    marks_obtained: score.marksObtained ?? null,
    maximum_marks: score.maximumMarks ?? null,
    minimum_marks: score.minimumMarks ?? null,
    keystroke_gate_met: score.keystrokeGateMet ?? null,
    error_allowance_percentage: score.errorAllowancePercentage ?? null,
    ignored_errors: score.errorCheckingPerformed === false ? null : score.ignoredErrors ?? null,
    excess_errors: score.errorCheckingPerformed === false ? null : score.excessErrors ?? null,
    penalty_words: score.errorCheckingPerformed === false ? null : score.penaltyWords ?? null,
    raw_errors: score.errorCheckingPerformed === false ? null : score.rawErrors ?? null,
    deduction_per_error: score.deductionPerError ?? null,
    total_deduction: score.errorCheckingPerformed === false ? null : score.totalDeduction ?? null,
    ignored_extra_words: score.ignoredExtraWords ?? null,
    scored_extra_words: score.scoredExtraWords ?? null,
    wrong_words: score.errorCheckingPerformed === false ? null : score.wrongWords ?? null,
    omitted_words: score.errorCheckingPerformed === false ? null : score.omittedWords ?? null,
    correct_words: score.errorCheckingPerformed === false ? null : score.correctWords ?? null,
    qualification: score.attemptStatus === 'insufficient-attempt' ? 'Insufficient Attempt' : score.practiceOnly ? 'Practice Only' : score.qualified ? 'Qualified' : 'Not Qualified',
    practice_only: score.practiceOnly === true,
    qualification_only: score.qualificationOnly === true,
    scoring_strategy: score.scoringStrategy || null,
    error_percentage: score.errorCheckingPerformed === false ? null : score.errorPercentage ?? null,
    error_checking_performed: score.errorCheckingPerformed !== false,
    attempt_status: score.attemptStatus ?? null,
    typed_keystrokes: keystrokes,
    words_at_keystrokes: Math.round(keystrokes / 5),
    tentative_wpm: score.grossWPM,
    typed_words: analysis.wordStats.typedWords,
    word_mistakes: score.errorCheckingPerformed === false ? null : analysis.summary.wordErrorCount,
    unattempted_words: analysis.wordStats.unattemptedWords,
    typed_text_available: true
  };
  delete result.typed_text;
  delete result.reference_text;
  delete result.reference_text_snapshot;
  delete result.passage_language_snapshot;
  delete result.attempt_rules_snapshot;
  delete result.input_metrics;
  return {
    result,
    analysis: score.errorCheckingPerformed === false ? null : analysis,
    score,
    scoringReference: scoringSource,
    metrics: {
      typedKeystrokes: keystrokes,
      typedWords: analysis.wordStats.typedWords,
      correctWords: score.errorCheckingPerformed === false ? null : analysis.wordStats.exactWords,
      incorrectWords: score.errorCheckingPerformed === false ? null : analysis.summary.wordErrorCount,
      tentativeWPM: score.grossWPM,
      actualWPM: score.errorCheckingPerformed === false ? null : score.netWPM,
      accuracy: score.errorCheckingPerformed === false ? null : score.accuracy,
      errors: score.errorCheckingPerformed === false ? null : score.errorCount,
      durationSeconds: score.elapsed,
      language: record.passage_language || record.exam_language || '—',
      evaluationMode: delhiPoliceAwotpoProfile ? 'Delhi Police AWO/TPO 2025 English word-processing qualifying test' : delhiPoliceHcmProfile ? 'Delhi Police HCM one-word/one-WPM scoring' : ahcProfile ? 'AHC word-level marks scoring' : aiimsProfile ? 'AIIMS CRE full/half mistake scoring' : nativeExamProfile ? nativeExamProfile.scoringStrategy : (record.evaluation_mode || 'character'),
      errorPenalty: aiimsProfile ? 50 : Number(record.error_penalty ?? 1),
      fullMistakes: score.errorCheckingPerformed === false ? null : score.fullMistakes ?? analysis.summary.fullMistakes,
      halfMistakes: score.errorCheckingPerformed === false ? null : score.halfMistakes ?? analysis.summary.halfMistakes,
      totalMistakes: score.errorCheckingPerformed === false ? null : score.totalMistakes ?? analysis.summary.totalMistakes,
      penaltyStrokes: score.errorCheckingPerformed === false ? null : score.penaltyStrokes ?? null,
      minimumKeystrokes: score.minimumKeystrokes ?? null,
      keystrokeGateMet: score.keystrokeGateMet ?? null,
      grossKeystrokesPerHour: score.grossKeystrokesPerHour ?? null,
      netKeystrokesPerHour: score.netKeystrokesPerHour ?? null,
      minimumNetKeystrokesPerHour: score.minimumNetKeystrokesPerHour ?? null,
      minimumKeystrokesPerHour: score.minimumKeystrokesPerHour ?? null,
      correctKeystrokesPerHour: score.correctKeystrokesPerHour ?? null,
      minimumAccuracy: score.minimumAccuracy ?? null,
      accuracyGateMet: score.accuracyGateMet ?? null,
      wpmGateMet: score.wpmGateMet ?? null,
      kdpHGateMet: score.kdpHGateMet ?? null,
      minimumAttemptedWords: score.minimumAttemptedWords ?? null,
      minimumWordsMet: score.minimumWordsMet ?? null,
      fullPassageCompleted: score.fullPassageCompleted ?? null,
      errorPercentage: score.errorPercentage ?? null,
      errorLimit: score.errorLimit ?? score.maximumErrorPercentage ?? null,
      errorGateMet: score.errorGateMet ?? null,
      errorAllowancePercentage: score.errorAllowancePercentage ?? null,
      ignoredErrors: score.ignoredErrors ?? null,
      excessErrors: score.excessErrors ?? null,
      penaltyWords: score.penaltyWords ?? null,
      rawErrors: score.rawErrors ?? null,
      minimumNetWPM: score.minimumNetWPM ?? null,
      minimumWPM: score.minimumWPM ?? null,
      deductionPerError: score.deductionPerError ?? (delhiPoliceHcmProfile ? 1 : null),
      totalDeduction: score.totalDeduction ?? null,
      marksObtained: score.marksObtained ?? null,
      maximumMarks: score.maximumMarks ?? null,
      minimumMarks: score.minimumMarks ?? null,
      speedGateMet: score.speedGateMet ?? null,
      marksGateMet: score.marksGateMet ?? null,
      wrongWords: score.wrongWords ?? null,
      omittedWords: score.omittedWords ?? null,
      extraWords: score.extraWords ?? null,
      ignoredExtraWords: score.ignoredExtraWords ?? null,
      scoredExtraWords: score.scoredExtraWords ?? null,
      scoringStrategy: score.scoringStrategy || null,
      categoryUsed: score.categoryUsed ?? null,
      categoryRequired: score.categoryRequired === true,
      categoryStatus: score.categoryStatus ?? null,
      maximumErrorPercentage: score.maximumErrorPercentage ?? null,
      qualified: score.qualified,
      practiceOnly: score.practiceOnly === true,
      attemptStatus: score.attemptStatus ?? null,
      qualification: score.attemptStatus === 'insufficient-attempt' ? 'Insufficient Attempt' : score.practiceOnly === true ? 'Practice Only' : score.qualified ? 'Qualified' : 'Not Qualified',
      errorCheckingPerformed: score.errorCheckingPerformed !== false
    }
  };
}

app.get('/api/results/:resultId/analysis', async (c) => {
  const userId = c.get('user').userId;
  const resultId = Number(c.req.param('resultId'));
  if (!Number.isSafeInteger(resultId) || resultId <= 0) {
    return c.json({ error: 'Invalid result record.' }, 400);
  }

  const record = await c.get('db').prepare(
    `SELECT r.*,
            ps.attempt_mode AS attempt_mode,
            ps.typed_text,
            ps.input_metrics,
            ps.reference_text_snapshot,
            ps.passage_language_snapshot,
            ps.attempt_rules_snapshot,
            p.title AS passage_title,
            p.content AS reference_text,
            p.language AS passage_language,
            e.code AS exam_code,
            e.name AS exam_name,
            e.language AS exam_language,
            e.evaluation_mode,
            e.error_penalty,
            e.max_errors,
            e.passing_wpm,
            e.passing_accuracy,
            e.profile_configuration
       FROM results r
       LEFT JOIN practice_sessions ps
         ON ps.id = r.practice_session_id
        AND ps.student_id = r.student_id
       LEFT JOIN passages p ON p.id = r.passage_id
       LEFT JOIN examinations e ON e.code = r.examination_code
      WHERE r.id = ? AND r.student_id = ?`
  ).bind(resultId, userId).first();

  if (!record) return c.json({ error: 'Result record not found.' }, 404);
  let inputMetrics = {};
  try {
    const parsed = record.input_metrics ? JSON.parse(record.input_metrics) : {}; inputMetrics = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    inputMetrics = {};
  }
  const savedReference = record.reference_text_snapshot ?? null;
  const referenceText = savedReference === null || savedReference === undefined
    ? null
    : String(savedReference);
  const typedText = record.typed_text === null || record.typed_text === undefined
    ? null
    : String(record.typed_text);
  const derived = deriveSavedAttemptMetrics(record, referenceText, typedText);
  const combinedMetrics = { ...inputMetrics, ...(derived.metrics || {}) };

  return c.json({
    success: true,
    result: derived.result,
    referenceText: derived.scoringReference ?? referenceText,
    typedText,
    inputMetrics: combinedMetrics,
    metrics: derived.score,
    analysis: derived.analysis
  });
});

app.post('/api/results', zValidator('json', resultSchema), async (c) => {
  const db = c.get('db');
  const userId = c.get('user').userId;
  const data = c.req.valid('json');

  const profile = await db.prepare(
    "SELECT sp.id, sp.exam_id, sp.plan, e.code FROM student_profiles sp JOIN examinations e ON e.id = sp.exam_id WHERE sp.id = ? AND sp.user_id = ?"
  ).bind(data.examinationProfileId, userId).first();
  if (!profile) return c.json({ error: 'Active examination profile not found.' }, 404);
  if (String(profile.code).toUpperCase() !== data.examinationCode.toUpperCase()) {
    return c.json({ error: 'Examination code does not match the selected profile.' }, 400);
  }

  // A completed attempt remains valid after its passage is archived or edited.
  // The completed session owns the passage/profile relationship and its immutable snapshot.
  const session = applyAttemptSnapshot(await db.prepare(
    "SELECT ps.id, ps.student_id, ps.exam_profile_id, ps.passage_id, ps.passage_number, ps.status, ps.attempt_mode, ps.typing_started_at, ps.ended_at, ps.typed_text, ps.input_metrics, ps.reference_text_snapshot, ps.passage_language_snapshot, ps.attempt_rules_snapshot, ps.gross_wpm, ps.net_wpm, ps.accuracy, ps.total_errors, e.code, e.profile_configuration, e.duration_minutes, e.evaluation_mode, e.error_penalty, e.max_errors, e.passing_wpm, e.passing_accuracy, p.content AS reference_text, p.language AS passage_language FROM practice_sessions ps JOIN student_profiles sp ON sp.id = ps.exam_profile_id JOIN examinations e ON e.id = sp.exam_id LEFT JOIN passages p ON p.id = ps.passage_id WHERE ps.id = ? AND ps.student_id = ? AND ps.exam_profile_id = ? AND ps.passage_id = ? AND ps.passage_number = ? AND ps.status = 'completed' AND (p.exam_id = sp.exam_id OR p.id IS NULL)"
  ).bind(data.sessionId, userId, data.examinationProfileId, data.passageId, data.passageNumber).first());
  if (!session) return c.json({ error: 'A matching completed server-scored session is required to save a result.' }, 409);
  if (session.historical_integrity !== 'verified') {
    return c.json({ error: 'This completed attempt has no valid immutable examination-rules snapshot. Its result cannot be saved or certified.' , code: 'ATTEMPT_RULES_SNAPSHOT_INVALID' }, 409);
  }
  if (!session.typing_started_at || !session.ended_at || typeof session.typed_text !== 'string') {
    return c.json({ error: 'The completed session is missing its server timing or transcript data.' }, 409);
  }

  const existing = await db.prepare(
    'SELECT id FROM results WHERE practice_session_id = ? AND student_id = ? LIMIT 1'
  ).bind(data.sessionId, userId).first();
  if (existing) return c.json({ error: 'A result has already been saved for this session.', resultId: existing.id }, 409);

  const parseServerTimestamp = (value) => {
    const normalized = String(value || '').replace(' ', 'T');
    const timestamp = Date.parse(normalized.endsWith('Z') ? normalized : normalized + 'Z');
    if (!Number.isFinite(timestamp)) throw new RangeError('Invalid server session timestamp.');
    return timestamp;
  };
  let timeTaken;
  let derived;
  try {
    const elapsed = Math.max(1, Math.floor((parseServerTimestamp(session.ended_at) - parseServerTimestamp(session.typing_started_at)) / 1000));
    const policy = resolveTimedSessionPolicy({ exam: session, attemptMode: session.attempt_mode });
    timeTaken = policy.isTimed ? Math.min(policy.durationSeconds, elapsed) : elapsed;
    derived = deriveSavedAttemptMetrics({ ...session, time_taken: timeTaken }, session.reference_text, session.typed_text);
  } catch (error) {
    return c.json({ error: error?.message || 'Server scoring could not be reproduced.' }, 409);
  }
  if (!derived.score) return c.json({ error: 'The server could not reproduce the completed session score.' }, 409);

  const score = derived.score;
  const source = ['exam', 'mock', 'practice'].includes(session.attempt_mode) ? session.attempt_mode : 'practice';
  const inserted = await db.prepare(
    "INSERT OR IGNORE INTO results (student_id, examination_profile_id, examination_code, passage_id, passage_number, gross_wpm, net_wpm, accuracy, total_errors, qualification, time_taken, source, practice_session_id, created_at) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now') WHERE NOT EXISTS (SELECT 1 FROM results WHERE practice_session_id = ? AND student_id = ?)"
  ).bind(
    userId, data.examinationProfileId, String(profile.code).toUpperCase(), data.passageId,
    data.passageNumber, score.grossWPM, score.netWPM, score.accuracy, score.errorCount,
    score.attemptStatus === 'insufficient-attempt' ? 'Insufficient Attempt' : score.practiceOnly ? 'Practice Only' : score.qualified ? 'Qualified' : 'Not Qualified', timeTaken, source, data.sessionId,
    data.sessionId, userId
  ).run();
  if (inserted.meta?.changes !== 1) {
    return c.json({ error: 'A result has already been saved for this session.' }, 409);
  }

  const created = await db.prepare('SELECT * FROM results WHERE id = ? AND student_id = ?')
    .bind(inserted.meta.last_row_id, userId).first();
  return c.json({ success: true, result: created }, 201);
});

app.use('/api/institutes*', authMiddleware, adminMiddleware);

app.get('/api/institutes', async (c) => {
  const institutes = await c.get('db').prepare(
    'SELECT * FROM institutes ORDER BY registered_at DESC'
  ).all();
  return c.json({ success: true, institutes: institutes.results || [] });
});

app.post('/api/institutes', zValidator('json', instituteSchema), async (c) => {
  const db = c.get('db');
  const data = c.req.valid('json');
  const inserted = await db.prepare(
    'INSERT INTO institutes (name, code, admin_name, admin_email, admin_phone, email, phone, address, city, state, pincode, plan, settings, registered_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime(\'now\'))'
  ).bind(
    data.name,
    data.code,
    data.adminName,
    data.adminEmail,
    data.adminPhone || '',
    data.email || '',
    data.phone || '',
    data.address || '',
    data.city || '',
    data.state || '',
    data.pincode || '',
    data.plan || 'basic',
    JSON.stringify(data.settings || {
      allowStudentSignup: false,
      requireApproval: true,
      customPassages: false,
      whiteLabel: false
    })
  ).run();

  const institute = await db.prepare('SELECT * FROM institutes WHERE id = ?')
    .bind(inserted.meta.last_row_id).first();
  return c.json({ success: true, institute }, 201);
});

const serveRebuildApp = (c) => c.env.ASSETS.fetch(new Request(new URL('/frontend/index.html', c.req.url), {
  method: 'GET',
  headers: c.req.raw.headers
}));
const cleanFrontendRoutes = [
  '/', '/rebuild', '/rebuild/*', '/about', '/contact', '/privacy', '/terms', '/resources', '/faq', '/pricing', '/subscription',
  '/login', '/register', '/forgot-password', '/reset-password', '/dashboard', '/practice', '/passages',
  '/learn', '/exams', '/exams/:code', '/results', '/results/:resultId',
  '/analytics', '/profile', '/test/:profileId/:passageId',
  '/admin/login', '/admin', '/admin/passages', '/admin/profiles', '/admin/institutes',
  '/admin/profiles/:profileId', '/admin/students',
  '/admin/student-profiles', '/admin/roles', '/admin/audit', '/admin/reports', '/admin/diagnostics'
];
registerLegacyPageRedirects(app);
for (const route of cleanFrontendRoutes) app.get(route, serveRebuildApp);

app.patch('/api/institutes/:instituteId', zValidator('json', instituteUpdateSchema), async (c) => {
  const instituteId = Number(c.req.param('instituteId'));
  if (!Number.isSafeInteger(instituteId) || instituteId <= 0) return c.json({ error: 'Invalid institute ID.' }, 400);
  const data = c.req.valid('json');
  const columns = { name: 'name', adminName: 'admin_name', adminEmail: 'admin_email', adminPhone: 'admin_phone', email: 'email', phone: 'phone', address: 'address', city: 'city', state: 'state', pincode: 'pincode', plan: 'plan', status: 'status', settings: 'settings' };
  const assignments = []; const values = [];
  for (const [key, column] of Object.entries(columns)) {
    if (data[key] !== undefined) { assignments.push(column + ' = ?'); values.push(key === 'settings' ? JSON.stringify(data.settings) : data[key]); }
  }
  assignments.push("updated_at = datetime('now')"); values.push(instituteId);
  const updated = await c.get('db').prepare('UPDATE institutes SET ' + assignments.join(', ') + ' WHERE id = ?').bind(...values).run();
  if (updated.meta?.changes !== 1) return c.json({ error: 'Institute not found.' }, 404);
  const institute = await c.get('db').prepare('SELECT * FROM institutes WHERE id = ?').bind(instituteId).first();
  return c.json({ success: true, institute });
});



app.onError((error, c) => {
  console.error('Worker request failed:', error);
  return c.json({ error: 'Internal server error.' }, 500);
});

app.notFound((c) => c.json({ error: 'Not found.' }, 404));

export async function publishDueScheduledPassages(db) {
  const due = await db.prepare(
    "SELECT p.id, p.content, p.format, p.formatter_config, e.code AS exam_code, e.profile_configuration " +
    "FROM passages p JOIN examinations e ON e.id = p.exam_id " +
    "WHERE p.status = 'scheduled' AND p.scheduled_at IS NOT NULL AND p.scheduled_at <= datetime('now')"
  ).all();

  let published = 0;
  let returnedToDraft = 0;
  for (const passage of due.results || []) {
    const validationError = validateExamPassageRules(
      { code: passage.exam_code, profile_configuration: passage.profile_configuration },
      passage.content,
      passage.format,
      passage.formatter_config
    );
    if (validationError) {
      const result = await db.prepare(
        "UPDATE passages SET status = 'draft', scheduled_at = NULL, updated_at = datetime('now') WHERE id = ? AND status = 'scheduled'"
      ).bind(passage.id).run();
      returnedToDraft += Number(result.meta?.changes || 0);
      console.warn('Scheduled passage reverted to draft due to validation failure:', { passageId: passage.id, reason: validationError });
      continue;
    }
    const result = await db.prepare(
      "UPDATE passages SET status = 'published', published_at = COALESCE(published_at, datetime('now')), scheduled_at = NULL, updated_at = datetime('now') WHERE id = ? AND status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= datetime('now')"
    ).bind(passage.id).run();
    published += Number(result.meta?.changes || 0);
  }
  return { published, returnedToDraft };
}

app.scheduled = async (controller, env) => {
  const db = createDb(env.DB);
  await publishDueScheduledPassages(db); try { if (new Date(controller?.scheduledTime || Date.now()).getUTCMinutes() % 10 === 0) { await runDailyAutoScheduler(db, { autoCron: true }); } } catch (error) { console.error("Daily auto scheduler failed:", error); }
};
async function getOptionalUserId(c) { try { const h = c.req.header('Authorization') || ''; const m = /^Bearer\s+([^\s]+)$/i.exec(h); if (!m || !c.env?.JWT_SECRET) return null; const p = await verifyJWT(m[1], c.env.JWT_SECRET); return p && Number.isSafeInteger(p.userId) && p.userId > 0 ? p.userId : null; } catch { return null; } }
app.get('/api/plans', (c) => { c.header('Cache-Control', 'public, max-age=300'); return c.json({ success: true, trialDays: TRIAL_DAYS, freeDailyPassageLimit: FREE_DAILY_PASSAGE_LIMIT, plans: listPublicPlans() }); });
app.get('/api/student/subscription', authMiddleware, async (c) => { try { const db = c.get('db'); const u = c.get('user') || {}; const userId = u.userId ?? u.id; let userRow = u.created_at ? { id: userId, created_at: u.created_at } : null; if (!userRow && db && userId != null) { userRow = await db.prepare('SELECT id, created_at FROM users WHERE id = ? LIMIT 1').bind(userId).first(); } const subscription = await getUserEntitlement(db, userRow || { id: userId }); return c.json({ success: true, subscription }); } catch (err) { return c.json({ success: false, error: err?.message || 'Internal server error.' }, 500); } });
app.post('/api/create-order', async (c) => { try { const body = await c.req.json(); const { amount, currency = 'INR', receipt, planCode } = body || {}; let plan = null; let orderAmount; if (planCode !== undefined && planCode !== null && String(planCode).trim() !== '') { plan = getPlanByCode(planCode); if (!plan) return c.json({ success: false, error: 'Invalid plan code.' }, 400); orderAmount = plan.amountPaise; } else { orderAmount = Number(amount); if (!Number.isSafeInteger(orderAmount) || orderAmount < 100) return c.json({ success: false, error: 'Invalid amount. Must be an integer >= 100 paise.' }, 400); } const db = c.get('db'); const userId = await getOptionalUserId(c); const rateKey = await getOrderRateLimitKey(userId, c.req.header('CF-Connecting-IP')); if (db && rateKey) { const rl = await checkAndRecordOrderRateLimit(db, rateKey); if (rl.limited) { c.header('Retry-After', String(rl.retryAfterSeconds)); return c.json({ success: false, error: 'Too many order requests. Please wait a few minutes and try again.' }, 429); } } const order = await createRazorpayOrder(c.env, { amount: orderAmount, currency, receipt }); try { if (db) { await ensureSubscriptionTables(db); await db.prepare('INSERT OR IGNORE INTO payment_orders (user_id, plan_code, razorpay_order_id, amount_paise, currency, status, receipt) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(userId, plan ? plan.code : null, order.order_id, order.amount, order.currency || currency, 'created', receipt || null).run(); } } catch (dbErr) { console.warn('Could not persist payment_orders record:', dbErr?.message || 'unknown error'); } return c.json({ success: true, order_id: order.order_id, amount: order.amount, currency: order.currency, key_id: order.key_id, planCode: plan ? plan.code : null }, 200); } catch (err) { const status = [400, 401, 503].includes(err?.status) ? err.status : 500; return c.json({ success: false, error: err?.message || 'Internal server error.' }, status); } });
app.post('/api/verify-payment', async (c) => { try { const body = await c.req.json(); const result = await verifyRazorpaySignature(c.env, body || {}); if (!result.valid) { return c.json({ success: false, verified: false, error: 'Payment signature verification failed.' }, 400); } let subscription = null; try { const db = c.get('db'); if (db) { await ensureSubscriptionTables(db); const order = await db.prepare('SELECT user_id, plan_code FROM payment_orders WHERE razorpay_order_id = ? LIMIT 1').bind(result.order_id).first(); await db.prepare("UPDATE payment_orders SET status = 'paid', razorpay_payment_id = ?, paid_at = datetime('now') WHERE razorpay_order_id = ?").bind(result.payment_id, result.order_id).run(); const authUserId = await getOptionalUserId(c); const userId = order?.user_id ?? authUserId; const resolvedPlanCode = order?.plan_code || (body?.planCode ? String(body.planCode).trim().toLowerCase() : null); if (userId != null && resolvedPlanCode && getPlanByCode(resolvedPlanCode)) { subscription = await activateSubscription(db, { userId, planCode: resolvedPlanCode, razorpayPaymentId: result.payment_id }); } } } catch (dbErr) { console.warn('Could not update payment_orders or activate subscription:', dbErr?.message || 'unknown error'); } return c.json({ success: true, verified: true, order_id: result.order_id, payment_id: result.payment_id, subscription }, 200); } catch (err) { const status = [400, 401, 503].includes(err?.status) ? err.status : 500; return c.json({ success: false, verified: false, error: err?.message || 'Internal server error.' }, status); } });
app.post('/api/webhooks/razorpay', async (c) => { try { const rawBody = await c.req.text(); const signature = c.req.header('X-Razorpay-Signature') || c.req.header('x-razorpay-signature'); const { valid } = await verifyRazorpayWebhookSignature(c.env, rawBody, signature); if (!valid) { return c.json({ success: false, error: 'Invalid webhook signature.' }, 400); } let payload; try { payload = JSON.parse(rawBody); } catch { return c.json({ success: false, error: 'Invalid JSON payload.' }, 400); } const event = payload?.event; const payment = payload?.payload?.payment?.entity; const db = c.get('db'); if (event === 'payment.captured') { let order = null; let activated = false; if (db && payment?.order_id) { await ensureSubscriptionTables(db); order = await db.prepare('SELECT user_id, plan_code, status FROM payment_orders WHERE razorpay_order_id = ? LIMIT 1').bind(payment.order_id).first(); if (order && order.status !== 'paid') { await db.prepare("UPDATE payment_orders SET status = 'paid', razorpay_payment_id = ?, paid_at = datetime('now') WHERE razorpay_order_id = ?").bind(payment.id || null, payment.order_id).run(); if (order.user_id != null && order.plan_code && getPlanByCode(order.plan_code)) { await activateSubscription(db, { userId: order.user_id, planCode: order.plan_code, razorpayPaymentId: payment.id }); activated = true; } } } return c.json({ success: true, event: 'payment.captured', order_id: payment?.order_id || null, payment_id: payment?.id || null, alreadyProcessed: order?.status === 'paid', activated }, 200); } if (event === 'payment.failed') { if (db && payment?.order_id) { await ensureSubscriptionTables(db); await db.prepare("UPDATE payment_orders SET status = 'failed' WHERE razorpay_order_id = ? AND status = 'created'").bind(payment.order_id).run(); } return c.json({ success: true, event: 'payment.failed', order_id: payment?.order_id || null }, 200); } return c.json({ success: true, ignored: true, event: payload?.event || null }, 200); } catch (err) { const status = [400, 401, 503].includes(err?.status) ? err.status : 500; return c.json({ success: false, error: err?.message || 'Internal server error.' }, status); } });
export default app;

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { createDb } from './db.js';
import { authMiddleware, adminMiddleware, signJWT } from './middleware/auth.js';

const app = new Hono();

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

app.use('*', async (c, next) => {
  try {
    c.set('db', createDb(c.env.DB));
  } catch {
    return c.json({ error: 'Database service is not configured.' }, 503);
  }
  await next();
});

app.get('/api/health', (c) => c.json({
  status: 'ok',
  timestamp: new Date().toISOString()
}));

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(128)
}).strict();

const loginSchema = z.object({
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(128)
}).strict();

const resendSchema = z.object({
  email: z.string().trim().email().transform((value) => value.toLowerCase())
}).strict();

const verifyEmailSchema = z.object({
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  code: z.string().regex(/^\d{6}$/)
}).strict();

const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100)
}).strict();

const profileSchema = z.object({
  examId: z.number().int().positive(),
  language: z.string().trim().min(1).max(40),
  keyboard: z.string().trim().min(1).max(40),
  priority: z.number().int().min(1).max(10).optional(),
  qualification: z.string().trim().max(200).optional()
}).strict();

const practiceSessionSchema = z.object({
  passageId: z.number().int().positive(),
  passageNumber: z.number().int().positive(),
  examProfileId: z.number().int().positive()
}).strict();

const sessionUpdateSchema = z.object({
  grossWPM: z.number().finite().min(0).max(1000).optional(),
  netWPM: z.number().finite().min(0).max(1000).optional(),
  accuracy: z.number().finite().min(0).max(100).optional(),
  errors: z.number().int().min(0).max(100000).optional(),
  typedText: z.string().max(200000).optional(),
  status: z.enum(['active', 'completed', 'abandoned']).optional()
}).strict();

const resultSchema = z.object({
  examinationProfileId: z.number().int().positive(),
  examinationCode: z.string().trim().min(1).max(64),
  passageId: z.number().int().positive(),
  passageNumber: z.number().int().positive(),
  grossWPM: z.number().finite().min(0).max(1000),
  netWPM: z.number().finite().min(0).max(1000),
  accuracy: z.number().finite().min(0).max(100),
  errors: z.number().int().min(0).max(100000),
  qualification: z.string().trim().min(1).max(40),
  timeTaken: z.number().int().positive().max(86400),
  source: z.enum(['mock', 'practice', 'exam']).optional()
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

function constantTimeHexEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string' || left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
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
  const { name, email, password } = c.req.valid('json');

  if (!c.env.RESEND_API_KEY || !c.env.EMAIL_FROM || !c.env.JWT_SECRET || c.env.JWT_SECRET.length < 32) {
    return c.json({ error: 'Email verification or authentication is not configured. Registration is temporarily unavailable.' }, 503);
  }

  const existing = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (existing) return c.json({ error: 'User already exists.' }, 409);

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
  const code = randomVerificationCode();
  const tokenRecord = JSON.stringify({
    hash: await hashVerificationCode(code, c.env.JWT_SECRET),
    attempts: 0
  });

  const insert = await db.prepare(
    "INSERT INTO users (name, email, password, email_verification_token, role, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'USER', 'pending', datetime('now'), datetime('now'))"
  ).bind(name, email, saltHex + ':' + hashHex, tokenRecord).run();

  const userId = insert.meta?.last_row_id;
  if (!userId) return c.json({ error: 'Unable to create account.' }, 500);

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
    message: 'Check your email for a verification link. The link expires in 24 hours.'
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
  const tokenRecord = JSON.stringify({
    hash: await hashVerificationCode(code, c.env.JWT_SECRET),
    attempts: 0
  });
  const updated = await db.prepare(
    "UPDATE users SET email_verification_token = ?, updated_at = datetime('now') WHERE id = ? AND status = 'pending' AND updated_at <= datetime('now', '-60 seconds')"
  ).bind(tokenRecord, user.id).run();

  if (updated.meta?.changes !== 1) {
    return c.json({ success: true, message: 'If the account needs verification, an email will be sent.' });
  }

  try {
    await sendVerificationEmail(c.env, email, user.name, code);
  } catch {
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
    "SELECT id, name, email, role, email_verification_token FROM users WHERE email = ? AND status = 'pending' AND updated_at >= datetime('now', '-24 hours')"
  ).bind(email).first();

  if (!user || !user.email_verification_token) {
    return c.json({ error: 'Verification code is invalid or expired.' }, 400);
  }

  let record;
  try {
    record = JSON.parse(user.email_verification_token);
  } catch {
    return c.json({ error: 'Verification code is invalid or expired.' }, 400);
  }
  if (!record || typeof record.hash !== 'string' || !Number.isInteger(record.attempts)) {
    return c.json({ error: 'Verification code is invalid or expired.' }, 400);
  }

  const suppliedHash = await hashVerificationCode(code, c.env.JWT_SECRET);
  if (!constantTimeHexEqual(record.hash, suppliedHash)) {
    const attempts = record.attempts + 1;
    const nextToken = attempts >= 5 ? null : JSON.stringify({ hash: record.hash, attempts });
    await db.prepare(
      "UPDATE users SET email_verification_token = ? WHERE id = ? AND email_verification_token = ? AND status = 'pending' AND updated_at >= datetime('now', '-24 hours')"
    ).bind(nextToken, user.id, user.email_verification_token).run();
    return c.json({
      error: attempts >= 5 ? 'Too many incorrect verification attempts. Request a new code after the resend cooldown.' : 'Verification code is invalid or expired.',
      attemptsRemaining: Math.max(0, 5 - attempts)
    }, attempts >= 5 ? 429 : 400);
  }

  const updated = await db.prepare(
    "UPDATE users SET status = 'active', email_verification_token = NULL, updated_at = datetime('now') WHERE id = ? AND email = ? AND email_verification_token = ? AND status = 'pending' AND updated_at >= datetime('now', '-24 hours')"
  ).bind(user.id, email, user.email_verification_token).run();

  if (updated.meta?.changes !== 1) {
    return c.json({ error: 'Verification code is invalid or expired.' }, 400);
  }

  const token = await signJWT({ userId: user.id }, c.env.JWT_SECRET);
  return c.json({
    success: true,
    user: { id: user.id, name: user.name, email: user.email, role: user.role, status: 'active' },
    token
  });
});

app.post('/api/auth/login', zValidator('json', loginSchema), async (c) => {
  if (!c.env.JWT_SECRET || c.env.JWT_SECRET.length < 32) {
    return c.json({ error: 'Authentication service is not configured.' }, 503);
  }
  const db = c.get('db');
  const { email, password } = c.req.valid('json');
  const user = await db.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();

  if (!user || !(await verifyPassword(password, user.password))) {
    return c.json({ error: 'Invalid credentials.' }, 401);
  }
  if (String(user.status || '').toLowerCase() !== 'active') {
    return c.json({ error: 'Please verify your email before signing in.' }, 403);
  }

  await db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?")
    .bind(user.id).run();

  const token = await signJWT({ userId: user.id }, c.env.JWT_SECRET);
  return c.json({
    success: true,
    user: { id: user.id, name: user.name, email: user.email, role: user.role, status: user.status },
    token
  });
});

app.use('/api/user/*', authMiddleware);
app.use('/api/student/*', authMiddleware);
app.use('/api/practice/*', authMiddleware);
app.use('/api/results', authMiddleware);
app.use('/api/exams*', authMiddleware);

app.get('/api/user/profile', async (c) => {
  const db = c.get('db');
  const userId = c.get('user').userId;
  const user = await db.prepare(
    'SELECT id, name, email, role, status, created_at FROM users WHERE id = ?'
  ).bind(userId).first();
  const profile = await db.prepare(
    'SELECT * FROM student_profiles WHERE user_id = ? ORDER BY created_at DESC LIMIT 1'
  ).bind(userId).first();

  if (!user) return c.json({ error: 'User not found.' }, 404);
  return c.json({
    success: true,
    user: {
      ...user,
      profileCompletion: profile?.profile_completion || 0,
      plan: profile?.plan || 'free'
    }
  });
});

app.put('/api/user/profile', zValidator('json', profileUpdateSchema), async (c) => {
  const db = c.get('db');
  const userId = c.get('user').userId;
  const { name } = c.req.valid('json');

  await db.prepare("UPDATE users SET name = ?, updated_at = datetime('now') WHERE id = ?")
    .bind(name, userId).run();
  const user = await db.prepare(
    'SELECT id, name, email, role, status FROM users WHERE id = ?'
  ).bind(userId).first();

  return c.json({ success: true, user, emailChangeRequiresVerification: true });
});

app.get('/api/exams', async (c) => {
  const exams = await c.get('db').prepare(
    "SELECT * FROM examinations WHERE status = 'active' ORDER BY display_order"
  ).all();
  return c.json({ success: true, exams: exams.results || [] });
});

app.get('/api/exams/:code', async (c) => {
  const exam = await c.get('db').prepare(
    "SELECT * FROM examinations WHERE code = ? AND status = 'active'"
  ).bind(c.req.param('code')).first();
  if (!exam) return c.json({ error: 'Exam not found.' }, 404);
  return c.json({ success: true, exam });
});

app.get('/api/student/profiles', async (c) => {
  const profiles = await c.get('db').prepare(
    'SELECT * FROM student_profiles WHERE user_id = ? ORDER BY created_at DESC'
  ).bind(c.get('user').userId).all();
  return c.json({ success: true, profiles: profiles.results || [] });
});

app.post('/api/student/profiles', zValidator('json', profileSchema), async (c) => {
  const db = c.get('db');
  const userId = c.get('user').userId;
  const data = c.req.valid('json');

  const exam = await db.prepare(
    "SELECT id FROM examinations WHERE id = ? AND status = 'active'"
  ).bind(data.examId).first();
  if (!exam) return c.json({ error: 'Active examination not found.' }, 404);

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
    "SELECT id FROM student_profiles WHERE id = ? AND user_id = ? AND status = 'active'"
  ).bind(data.examProfileId, userId).first();
  if (!profile) return c.json({ error: 'Active examination profile not found.' }, 404);

  const inserted = await db.prepare(
    "INSERT INTO practice_sessions (student_id, exam_profile_id, passage_id, passage_number, started_at, status) VALUES (?, ?, ?, ?, datetime('now'), 'active')"
  ).bind(userId, data.examProfileId, data.passageId, data.passageNumber).run();

  const session = await db.prepare(
    'SELECT * FROM practice_sessions WHERE id = ? AND student_id = ?'
  ).bind(inserted.meta.last_row_id, userId).first();
  return c.json({ success: true, session }, 201);
});

app.patch('/api/practice/sessions/:sessionId', zValidator('json', sessionUpdateSchema), async (c) => {
  const db = c.get('db');
  const userId = c.get('user').userId;
  const sessionId = Number(c.req.param('sessionId'));
  if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
    return c.json({ error: 'Invalid practice session.' }, 400);
  }

  const data = c.req.valid('json');
  const columns = {
    grossWPM: 'gross_wpm',
    netWPM: 'net_wpm',
    accuracy: 'accuracy',
    errors: 'total_errors',
    typedText: 'typed_text',
    status: 'status'
  };
  const assignments = [];
  const values = [];

  for (const [key, column] of Object.entries(columns)) {
    if (data[key] !== undefined) {
      assignments.push(column + ' = ?');
      values.push(data[key]);
    }
  }
  if (assignments.length === 0) return c.json({ error: 'No session fields supplied.' }, 400);

  assignments.push("last_activity_at = datetime('now')");
  if (data.status === 'completed' || data.status === 'abandoned') {
    assignments.push("ended_at = datetime('now')");
  }

  values.push(sessionId, userId);
  const updated = await db.prepare(
    'UPDATE practice_sessions SET ' + assignments.join(', ') + ' WHERE id = ? AND student_id = ?'
  ).bind(...values).run();

  if (updated.meta?.changes !== 1) {
    return c.json({ error: 'Practice session not found.' }, 404);
  }

  const session = await db.prepare(
    'SELECT * FROM practice_sessions WHERE id = ? AND student_id = ?'
  ).bind(sessionId, userId).first();
  return c.json({ success: true, session });
});

app.post('/api/results', zValidator('json', resultSchema), async (c) => {
  const db = c.get('db');
  const userId = c.get('user').userId;
  const data = c.req.valid('json');

  const profile = await db.prepare(
    "SELECT sp.id, e.code FROM student_profiles sp JOIN examinations e ON e.id = sp.exam_id WHERE sp.id = ? AND sp.user_id = ? AND sp.status = 'active' AND e.status = 'active'"
  ).bind(data.examinationProfileId, userId).first();

  if (!profile) return c.json({ error: 'Active examination profile not found.' }, 404);
  if (String(profile.code).toUpperCase() !== data.examinationCode.toUpperCase()) {
    return c.json({ error: 'Examination code does not match the selected profile.' }, 400);
  }

  const inserted = await db.prepare(
    "INSERT INTO results (student_id, examination_profile_id, examination_code, passage_id, passage_number, gross_wpm, net_wpm, accuracy, total_errors, qualification, time_taken, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))"
  ).bind(
    userId,
    data.examinationProfileId,
    String(profile.code).toUpperCase(),
    data.passageId,
    data.passageNumber,
    data.grossWPM,
    data.netWPM,
    data.accuracy,
    data.errors,
    data.qualification,
    data.timeTaken,
    data.source || 'mock'
  ).run();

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

app.onError((error, c) => {
  console.error('Worker request failed:', error);
  return c.json({ error: 'Internal server error.' }, 500);
});

app.notFound((c) => c.json({ error: 'Not found.' }, 404));

export default app;

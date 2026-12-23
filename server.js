// Express Server for Typing Skill Zone
// Professional: PostgreSQL via Prisma only (no MongoDB dependency)

// Initialize required modules
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const morgan = require('morgan');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { body, validationResult } = require('express-validator');

// Initialize Prisma Client for PostgreSQL
const prisma = new PrismaClient();

// Initialize Express app
const app = express();
const port = process.env.PORT || 5000;

// Security middleware
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));
app.use(morgan('dev'));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Rate limiting: 100 requests per 15 minutes
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per window
  message: { error: 'Too many requests, please try again later.' }
});
app.use('/api/', limiter);

// === API Routes ===

// === Auth Routes ===

// POST /api/auth/register - User registration with validation
app.post('/api/auth/register', async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, email, password } = req.body;

    // Check if user exists
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }

    // Hash password
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    // Generate verification token
    const verificationToken = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        emailVerificationToken: verificationToken,
        role: 'USER',
        status: 'pending'
      }
    });

    // Generate JWT
    const token = jwt.sign(
      { userId: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.status(201).json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status
      },
      token
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/auth/login - User login with credential verification
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Update last login
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() }
    });

    const token = jwt.sign(
      { userId: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status
      },
      token
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// === Protected Routes Middleware ===

// JWT authentication middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Token expired or invalid.' });
    }
    req.user = user;
    next();
  });
};

// Admin middleware - role-based access control
const authorize = (roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Insufficient permissions.' });
  }
  next();
};

// === User Routes ===

// GET /api/user/profile - Get user profile with student profile inclusion
app.get('/api/user/profile', authenticateToken, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      include: {
        studentProfile: true
      }
    });

    res.json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        profileCompletion: user.studentProfile?.profileCompletion || 0,
        plan: user.studentProfile?.plan || 'free'
      }
    });
  } catch (error) {
    console.error('Profile error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/user/profile - Update user profile
app.put('/api/user/profile', authenticateToken, async (req, res) => {
  try {
    const updates = req.body;
    const updated = await prisma.user.update({
      where: { id: req.user.userId },
      data: { ...updates }
    });

    res.json({
      success: true,
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        status: updated.status
      }
    });
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// === Exam Routes ===

// GET /api/exams - Get active exams
app.get('/api/exams', authenticateToken, authorize(['USER', 'ADMIN']), async (req, res) => {
  try {
    const exams = await prisma.examination.findMany({
      where: { status: 'active' },
      orderBy: { displayOrder: 1 }
    });

    res.json({
      success: true,
      exams
    });
  } catch (error) {
    console.error('Exams error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/exams/:code - Get exam by code
app.get('/api/exams/:code', authenticateToken, authorize(['USER', 'ADMIN']), async (req, res) => {
  try {
    const exam = await prisma.examination.findOne({ where: { code: req.params.code } });

    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    res.json({
      success: true,
      exam
    });
  } catch (error) {
    console.error('Exam detail error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// === Student Profile Routes ===

// GET /api/student/profiles - Get student profiles
app.get('/api/student/profiles', authenticateToken, authorize(['USER', 'ADMIN']), async (req, res) => {
  try {
    const profiles = await prisma.studentProfile.findMany({
      where: { userId: req.user.userId },
      orderBy: { createdAt: 'desc' }
    });

    res.json({
      success: true,
      profiles
    });
  } catch (error) {
    console.error('Student profiles error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/student/profiles - Create student profile
app.post('/api/student/profiles', authenticateToken, authorize(['USER', 'ADMIN']), async (req, res) => {
  try {
    const { examId, language, keyboard, priority, qualification } = req.body;

    const profile = await prisma.studentProfile.create({
      data: {
        userId: req.user.userId,
        examId,
        language,
        keyboard,
        priority,
        qualification,
        progress: 0,
        status: 'active'
      }
    });

    res.status(201).json({
      success: true,
      profile
    });
  } catch (error) {
    console.error('Create profile error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// === Practice Session Routes ===

// POST /api/practice/sessions - Create practice session
app.post('/api/practice/sessions', authenticateToken, authorize(['USER', 'ADMIN']), async (req, res) => {
  try {
    const { passageId, passageNumber, examProfileId } = req.body;

    const session = await prisma.practiceSession.create({
      data: {
        studentId: req.user.userId,
        examProfileId,
        passageId,
        passageNumber,
        startedAt: new Date(),
        status: 'active'
      }
    });

    res.status(201).json({
      success: true,
      session
    });
  } catch (error) {
    console.error('Practice session error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// PATCH /api/practice/sessions/:sessionId - Update practice session
app.patch('/api/practice/sessions/:sessionId', authenticateToken, authorize(['USER', 'ADMIN']), async (req, res) => {
  try {
    const { grossWPM, netWPM, accuracy, errors, typedText } = req.body;

    const session = await prisma.practiceSession.update({
      where: { id: req.params.sessionId },
      data: {
        grossWPM,
        netWPM,
        accuracy,
        totalErrors: errors,
        typedText,
        lastActivityAt: new Date(),
        status: req.body.status || 'active'
      }
    });

    res.json({
      success: true,
      session
    });
  } catch (error) {
    console.error('Practice session update error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// === Results Routes ===

// POST /api/results - Create result
app.post('/api/results', authenticateToken, authorize(['USER', 'ADMIN']), async (req, res) => {
  try {
    const { examinationProfileId, examinationCode, passageId, passageNumber, grossWPM, netWPM, accuracy, errors, qualification, timeTaken, source } = req.body;

    const result = await prisma.result.create({
      data: {
        studentId: req.user.userId,
        examinationProfileId,
        examinationCode,
        passageId,
        passageNumber,
        grossWPM,
        netWPM,
        accuracy,
        totalErrors: errors,
        qualification,
        timeTaken,
        source: source || 'mock',
        createdAt: new Date()
      }
    });

    res.status(201).json({
      success: true,
      result
    });
  } catch (error) {
    console.error('Result creation error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// === Institute Routes ===

// GET /api/institutes - Get all institutes
app.get('/api/institutes', authenticateToken, authorize(['ADMIN']), async (req, res) => {
  try {
    const institutes = await prisma.institute.findMany({
      orderBy: { registeredAt: 'desc' }
    });

    res.json({
      success: true,
      institutes
    });
  } catch (error) {
    console.error('Institutes error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/institutes - Create institute
app.post('/api/institutes', authenticateToken, authorize(['ADMIN']), async (req, res) => {
  try {
    const { name, code, adminName, adminEmail, adminPhone, email, phone, address, city, state, pincode, plan, settings } = req.body;

    const institute = await prisma.institute.create({
      data: {
        name,
        code,
        adminName,
        adminEmail,
        adminPhone,
        email,
        phone,
        address,
        city,
        state,
        pincode,
        plan,
        settings: settings || {
          allowStudentSignup: false,
          requireApproval: true,
          customPassages: false,
          whiteLabel: false
        }
      }

      res.status(201).json({
        success: true,
        institute
      });
    } catch (error) {
      console.error('Institute creation error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
});

// Start Server
const startServer = async () => {
  try {
    // Connect to PostgreSQL via Prisma
    await prisma.$connect();

    console.log('📦 Prisma connected to PostgreSQL');

    app.listen(port, () => {
      console.log(`🚀 Typing Skill Zone API running on port ${port}`);
      console.log(`🌐 Environment: ${process.env.NODE_ENV || 'development'}`);
    });
  } catch (error) {
    console.error('❌ Server startup error:', error);
    process.exit(1);
  }
};

startServer();

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('🛑 Shutting down gracefully...');
  await prisma.$disconnect();
  process.exit(0);
});
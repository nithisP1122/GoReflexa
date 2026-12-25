import dotenv from 'dotenv';
dotenv.config();

import express, { Request, Response } from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';
import { connectDB } from './config/db';
import { getMailerConfigSummary } from './config/mailer';
import { assertJwtSecretConfigured } from './config/jwtConfig';
import { errorHandler } from './middleware/errorMiddleware';
import authRoutes from './routes/authRoutes';
import habitRoutes from './routes/habitRoutes';
import proofRoutes from './routes/proofRoutes';
import achievementRoutes from './routes/achievementRoutes';
import notificationRoutes from './routes/notificationRoutes';
import userRoutes from './routes/userRoutes';
import adminRoutes from './routes/adminRoutes';
import adminInvitationRoutes from './routes/adminInvitationRoutes';
import friendRoutes from './routes/friendRoutes';
import paymentRoutes from './routes/paymentRoutes';
import profileRoutes from './routes/profileRoutes';
import squadRoutes from './routes/squadRoutes';
import messageRoutes from './routes/messageRoutes';
import callRoutes from './routes/callRoutes';
import realtimeRoutes from './routes/realtimeRoutes';
import cronRoutes from './routes/cronRoutes';
import storageRoutes from './routes/storageRoutes';
import appVersionRoutes from './routes/appVersionRoutes';
import socialRoutes from './routes/socialRoutes';
import storyRoutes from './routes/storyRoutes';
import lifestyleRoutes from './routes/lifestyleRoutes';
import communityRoutes from './routes/communityRoutes';
import goalCoachRoutes from './routes/goalCoachRoutes';
import alarmRoutes from './routes/alarmRoutes';
import contactRoutes from './routes/contactRoutes';
import activityRoutes from './routes/activityRoutes';
import { seedDatabase } from './utils/seed';
import { startScheduler } from './utils/scheduler';
import { ensureAllUsersHaveDisplayId } from './utils/idGenerator';

const app = express();
app.disable('x-powered-by');
const PORT = process.env.PORT || 5000;

// Baseline HTTP security headers across all API responses
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), payment=()');
  next();
});

// Lightweight zero-dependency gzip response compression for JSON/text payloads >= 1KB
// Automatically skips SSE streams (/api/realtime) and already-compressed responses.
app.use((req, res, next) => {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (!acceptEncoding.includes('gzip') || req.path.startsWith('/api/realtime')) {
    return next();
  }

  const originalJson = res.json.bind(res);
  res.json = ((body: any) => {
    try {
      if (res.headersSent) return originalJson(body);
      const serialized = JSON.stringify(body);
      if (!serialized || Buffer.byteLength(serialized, 'utf8') < 1024) {
        return originalJson(body);
      }
      const compressed = zlib.gzipSync(Buffer.from(serialized, 'utf8'), { level: 6 });
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', String(compressed.length));
      return res.send(compressed);
    } catch {
      return originalJson(body);
    }
  }) as any;

  next();
});

// Configure CORS
const normalizeOrigin = (o?: string) => (o ? o.trim().replace(/\/+$/, '') : '');
const customCorsOrigins = process.env.CORS_ALLOWED_ORIGINS
  ? process.env.CORS_ALLOWED_ORIGINS.split(',').map((o) => normalizeOrigin(o))
  : [];

const allowedOrigins = [
  'https://app.goreflexa.com',
  'https://admin.goreflexa.com',
  'https://goreflexa.com',
  'https://www.goreflexa.com',
  'capacitor://localhost',
  'http://localhost',
  'http://localhost:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:3001',
  normalizeOrigin(process.env.CLIENT_URL),
  normalizeOrigin(process.env.ADMIN_URL),
  ...customCorsOrigins,
].filter(Boolean) as string[];

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps, curl, or server-to-server)
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    // Allow localhost origins in non-production
    if (process.env.NODE_ENV !== 'production' && origin.startsWith('http://localhost')) {
      return callback(null, true);
    }
    if (process.env.NODE_ENV === 'production') {
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    }
    return callback(null, true); // Dev-friendly permissive
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'Accept',
    'Origin',
    'X-Skip-Cache',
    'Cache-Control',
  ],
  credentials: true,
  optionsSuccessStatus: 204,
  maxAge: 86400,
};

// 1. CORS middleware registered FIRST - before ANY routes or database checks
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Explicit preflight handler ensuring 204 No Content for all OPTIONS requests
app.use((req, res, next) => {
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

// Ensure MongoDB connection is active for every non-OPTIONS request (critical for serverless cold-starts)
app.use(async (req, res, next) => {
  if (req.method === 'OPTIONS') {
    return next();
  }
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
});

// In-process background tasks (local development / long-lived servers only)
if (!process.env.VERCEL && process.env.NODE_ENV !== 'test') {
  connectDB().then(() => {
    ensureAllUsersHaveDisplayId().catch((err) => console.warn('[AutoID] Non-fatal error:', err.message));
    seedDatabase().catch((err) => console.warn('[AutoSeed] Non-fatal error:', err.message));
    startScheduler();
  });
}

app.use(
  express.json({
    limit: '10mb',
    verify: (req, _res, buf) => {
      (req as any).rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Lightweight NoSQL operator injection sanitizer (strips keys starting with '$' or containing '.')
const sanitizeNoSqlObject = (value: any): any => {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeNoSqlObject(item));
  }
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(value)) {
    if (k.startsWith('$') || k.includes('.')) continue;
    clean[k] = sanitizeNoSqlObject(v);
  }
  return clean;
};

app.use((req, _res, next) => {
  // Preserve webhook payload structure verbatim (already authenticated by HMAC-SHA256)
  if (!req.path.startsWith('/api/payment/webhook')) {
    if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      req.body = sanitizeNoSqlObject(req.body);
    }
    if (req.query && typeof req.query === 'object') {
      req.query = sanitizeNoSqlObject(req.query);
    }
  }
  next();
});

// Legacy /uploads serving: serve local file if exists (dev); otherwise provide brand SVG fallback for profiles/covers
const uploadsDir = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.resolve(process.cwd(), 'uploads');
if (fs.existsSync(uploadsDir)) {
  app.use('/uploads', express.static(uploadsDir));
}

// Fallback for missing/ephemeral legacy upload paths (prevent broken images in production)
app.use('/uploads', (req: Request, res: Response) => {
  const reqPath = req.path || '';
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=86400');

  if (reqPath.includes('profile') || reqPath.includes('avatar')) {
    res.setHeader('Content-Type', 'image/svg+xml');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
      <rect width="128" height="128" rx="64" fill="#2E3036"/>
      <circle cx="64" cy="48" r="18" fill="#9CA3AF"/>
      <path d="M32 104c0-17.67 14.33-32 32-32s32 14.33 32 32" fill="#9CA3AF"/>
    </svg>`;
    res.status(200).send(svg);
    return;
  }

  if (reqPath.includes('cover')) {
    res.setHeader('Content-Type', 'image/svg+xml');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400" viewBox="0 0 1200 400">
      <defs>
        <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#1E1F23"/>
          <stop offset="100%" stop-color="#2C2D31"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="400" fill="url(#g)"/>
    </svg>`;
    res.status(200).send(svg);
    return;
  }

  res.status(404).json({
    success: false,
    message: 'Media file not found on server storage',
  });
});

// Health check endpoint
app.get('/api/health', (req: Request, res: Response) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    app: 'GoReflexa API Server',
  });
});

// Mount Routes
app.use('/api/storage', storageRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/habits', habitRoutes);
app.use('/api/proofs', proofRoutes);
app.use('/api/gamification', achievementRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin/invitations', adminInvitationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/friends', friendRoutes);
app.use('/api/payment', paymentRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/squad', squadRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/calls', callRoutes);
app.use('/api/realtime', realtimeRoutes);
app.use('/api/cron', cronRoutes);
app.use('/api/app-version', appVersionRoutes);
app.use('/api/social', socialRoutes);
app.use('/api/stories', storyRoutes);
app.use('/api/lifestyle', lifestyleRoutes);
app.use('/api/communities', communityRoutes);
app.use('/api/goals', goalCoachRoutes);
app.use('/api/alarms', alarmRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/activity', activityRoutes);

// 404 Route Handler
app.use('*', (req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `Resource not found on endpoint: ${req.method} ${req.originalUrl}`,
  });
});

// Centralized error handling
app.use(errorHandler);

let server: any;
if (process.env.NODE_ENV !== 'test' && !process.env.VERCEL && require.main === module) {
  try {
    assertJwtSecretConfigured();
  } catch (err: any) {
    console.error(`[GoReflexa Backend] Startup configuration error: ${err?.message || 'JWT_SECRET is missing.'}`);
    process.exit(1);
  }
  server = app.listen(PORT, () => {
    const mailerSummary = getMailerConfigSummary();
    console.log(`\n🚀 [GoReflexa Backend] API server listening on http://localhost:${PORT}`);
    console.log(`📦 Health Check: http://localhost:${PORT}/api/health`);
    console.log(`🌐 Allowed Clients: ${allowedOrigins.join(', ')}`);
    if (mailerSummary.configured) {
      console.log(
        `📧 [Mailer] Primary=${mailerSummary.primary.provider} (${mailerSummary.primary.configured ? mailerSummary.primary.from : 'not configured'}) | Backup=smtp (${mailerSummary.backup.configured ? `${mailerSummary.backup.host}:${mailerSummary.backup.port}` : 'not configured'})`
      );
    } else {
      console.warn(
        `⚠️  [Mailer] Email service NOT configured (set RESEND_API_KEY + EMAIL_FROM, and backup SMTP credentials missing=[${mailerSummary.backup.missingFields.join(', ')}]). Registration & Password-Reset OTP emails will fail.\n`
      );
    }
  });
}

export default app;

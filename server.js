/**
 * server.js
 * WK Community OS - Unified Monolith Server (Express.js)
 * Serves backend API routes and static React frontend with SPA fallback.
 */

require('dotenv').config();

const express = require('express');
const path = require('path');
const cors = require('cors');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const { checkDatabase } = require('./src/db/check');
const { autoPatchDatabase } = require('./src/db/auto_patch');
const pool = require('./src/db/pool');

const app = express();
const PORT = process.env.PORT || 3000;

// Run database auto-patch on startup to ensure schema compatibility & standard accounts
if (process.env.NODE_ENV !== 'test') {
  autoPatchDatabase().catch(err => console.warn('[AutoPatch] Startup warn:', err.message));
}

// Trust 1 level of proxy (Hostinger reverse proxy)
app.set('trust proxy', 1);

// ==========================================
// SECURITY CONFIGURATION (HELMET)
// ==========================================
app.use(helmet({
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'", "blob:"],
      workerSrc: ["'self'", "blob:"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: ["'self'", "data:", "blob:", "https:"],
      mediaSrc: ["'self'", "data:", "blob:"],
      connectSrc: [
        "'self'",
        "data:",
        "blob:",
        "https://fastly.jsdelivr.net",
        "https://cdn.jsdelivr.net",
        "https://fonts.googleapis.com",
        "https://fonts.gstatic.com",
        "https://*.googleapis.com",
        "https://*.gstatic.com",
        "https://bumiwarga.online",
        "https://*.bumiwarga.online",
        process.env.FRONTEND_ORIGIN || "http://localhost:5173",
        "http://localhost:3000"
      ]
    }
  }
}));

// ==========================================
// RATE LIMITING
// ==========================================
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300, // Limit each IP to 300 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Terlalu banyak permintaan dari IP ini, coba lagi nanti.' }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // Limit each IP to 30 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Terlalu banyak percobaan login yang gagal, coba lagi beberapa saat lagi.' }
});

const activationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // Limit each IP to 30 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Terlalu banyak percobaan aktivasi, coba lagi beberapa saat lagi.' }
});

// Apply global limiter to all routes
app.use(globalLimiter);

// ==========================================
// CORS CONFIGURATION (STRICT POLICY)
// ==========================================
app.use(
  cors({
    origin: function (origin, callback) {
      // Allow same-origin requests (undefined/null origin) or matching FRONTEND_ORIGIN.
      // In a monolith, the React frontend is served from the same domain so origin is often absent.
      if (!origin || origin === process.env.FRONTEND_ORIGIN || process.env.NODE_ENV !== 'production') {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);

// Hardened Body Parser (Patched with inflate: false against decompression DoS)
app.use(express.json({ limit: '15mb', inflate: false }));
app.use(express.urlencoded({ extended: true, limit: '15mb', inflate: false }));

// ==========================================
// SESSION CONFIGURATION (MySQL-Backed with MemoryStore Fallback)
// ==========================================
let sessionStore = undefined;
if (process.env.NODE_ENV !== 'test') {
  try {
    const MySQLStore = require('express-mysql-session')(session);
    sessionStore = new MySQLStore({
    clearExpired: true,
    checkExpirationInterval: 15 * 60 * 1000, // Bersihkan session expired setiap 15 menit
    expiration: 24 * 60 * 60 * 1000, // Session berlaku 24 jam
    createDatabaseTable: true,
    schema: {
      tableName: 'sessions',
      columnNames: {
        session_id: 'session_id',
        expires: 'expires',
        data: 'data'
      }
    }
  }, pool);

  // Prevent uncaught EventEmitter error from terminating Node.js process
  sessionStore.on('error', (err) => {
    console.warn('[SessionStore] MySQL session warning:', err.message);
  });
  console.log('[SessionStore] MySQL session store active.');
} catch (err) {
  console.warn('[SessionStore] MySQL session store unavailable, falling back to MemoryStore:', err.message);
  sessionStore = undefined;
  }
}

const isProduction = process.env.NODE_ENV === 'production';
const fallbackSecret = 'wk-community-os-super-secret-key-2026';

if (isProduction && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET === fallbackSecret || process.env.SESSION_SECRET.trim().length < 32)) {
  console.error('[CRITICAL SECURITY ERROR] Production environment requires process.env.SESSION_SECRET to be configured with a strong secret key (min. 32 chars). Halting server startup.');
  process.exit(1);
}

const sessionConfig = {
  key: 'wk_session_id',
  secret: process.env.SESSION_SECRET || fallbackSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: isProduction,
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    sameSite: 'lax'
  }
};

if (sessionStore) {
  sessionConfig.store = sessionStore;
}

app.use(session(sessionConfig));

// Multi-Tenant Scope Guard (attaches req.tenantScope & blocks cross-tenant query spoofing)
const { attachTenantScope } = require('./src/middleware/tenant.middleware');
app.use('/api', attachTenantScope);

// ==========================================
// API ROUTES CONFIGURATION
// ==========================================
// Mount auth limit specifically for login
app.use('/api/auth/login', authLimiter);

// Mount real API routes
app.use('/api/auth', require('./src/routes/auth.routes'));
app.use('/api/warga', require('./src/routes/warga.routes'));
app.use('/api/kk', require('./src/routes/kk.routes'));
app.use('/api/pengaduan', require('./src/routes/pengaduan.routes'));
app.use('/api/pbb', require('./src/routes/pbb.routes'));
app.use('/api/posyandu', require('./src/routes/posyandu.routes'));
app.use('/api/dokumen', require('./src/routes/dokumen.routes'));
app.use('/api/bansos', require('./src/routes/bansos.routes'));
app.use('/api/desil', require('./src/routes/desil.routes'));
app.use('/api/completeness', require('./src/routes/completeness.routes'));
app.use('/api/fasilitas', require('./src/routes/fasilitas.routes'));
app.use('/api/notifikasi', require('./src/routes/notifikasi.routes'));
app.use('/api/users', require('./src/routes/user.routes'));
app.use('/api/wilayah', require('./src/routes/wilayah.routes'));
app.use('/api/analytics', require('./src/routes/analytics.routes'));
const integrasiRoutes = require('./src/routes/integrasi.routes');
app.use('/api/integrasi', integrasiRoutes);
app.use('/api/v1/partner', integrasiRoutes.partnerRouter);
app.use('/api/whatsapp', require('./src/routes/whatsapp.routes'));
app.use('/api/keuangan', require('./src/routes/keuangan.routes'));
app.use('/api/rw', require('./src/routes/rw.routes'));
app.use('/api/aparatur', require('./src/routes/aparatur.routes'));
app.use('/api/ai/kanaya', require('./src/routes/kanaya.routes'));
app.use('/api/scanner', require('./src/routes/scanner.routes'));
// Lightweight non-blocking SuperAdmin telemetry, APM & Maintenance Mode hook
const superadminRoutes = require('./src/routes/superadmin.routes');
const liveOpsService = require('./src/services/live_ops.service');
app.use('/api', (req, res, next) => {
  const startMs = Date.now();
  const u = req.session && req.session.user;

  // Enforce Maintenance Mode (exempt auth, superadmin, and superadmin users)
  const isExempt = req.path.startsWith('/auth') || req.path.startsWith('/superadmin') || u?.role === 'superadmin';
  if (!isExempt && liveOpsService.isMaintenanceBlocked(u?.kelurahan, u?.kode_kelurahan)) {
    return res.status(503).json({
      success: false,
      maintenance: true,
      message: liveOpsService.getMaintenanceState().message
    });
  }

  res.on('finish', () => {
    try {
      const latencyMs = Date.now() - startMs;
      const actor = req.session && req.session.user;
      liveOpsService.recordHttpRequest({
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        latencyMs,
        user: actor
      });
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !req.path.startsWith('/superadmin')) {
        const mod = (req.path.split('/')[1] || 'api').toLowerCase();
        superadminRoutes.activityFeed.record({
          tenantId: actor?.kelurahan || null,
          module: mod,
          action: `${req.method} ${req.path}`,
          userId: actor?.id || null,
          role: actor?.role || 'guest',
          summary: `${actor?.username || 'guest'} (${actor?.role || 'guest'}) -> ${req.method} /api${req.path} [${res.statusCode}]`,
          metadata: { statusCode: res.statusCode, latencyMs, kelurahan: actor?.kelurahan || null }
        });
      }
    } catch (_err) {
      // Non-blocking telemetry
    }
  });
  return next();
});

app.use('/api/superadmin', superadminRoutes);
app.use('/api/activation', activationLimiter, require('./src/routes/activation.routes'));

// Pure MySQL REST Routes (No hardcoded mock data)
console.log(`[Bumi Warga] API routes mounted cleanly. Connected to MySQL database.`);

// ==========================================
// HEALTH CHECK ENDPOINT
// ==========================================
app.get('/health', async (req, res) => {
  const dbStatus = await checkDatabase();
  res.json({
    status: 'ok',
    service: 'WK Community OS',
    environment: process.env.NODE_ENV || 'development',
    uptime: process.uptime(),
    database: dbStatus,
  });
});

// ==========================================
// STATIC FRONTEND SERVING (MONOLITH)
// ==========================================
// Serve compiled Vite frontend from the public directory
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html') || filePath.endsWith('sw.js')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
  }
}));

// SPA Fallback Route - MUST be the last route before error handler
app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) {
    return next(); // Skip SPA fallback for missing API endpoints
  }
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ==========================================
// GLOBAL ERROR HANDLER
// ==========================================
app.use((err, req, res, next) => {
  console.error('[Global Error]', err.message);
  try {
    superadminRoutes.errorTelemetry.captureError(err, {
      module: (req.path && req.path.split('/')[2]) || 'server',
      action: `${req.method || 'REQ'} ${req.path || '/'}`,
      severity: (err.status || err.statusCode || 500) >= 500 ? 'CRITICAL' : 'ERROR',
      userId: req.session?.user?.id || null
    });
  } catch (_e) {}
  
  if (res.headersSent) {
    return next(err);
  }

  const statusCode = err.status || err.statusCode || 500;
  
  const response = {
    success: false,
    message: process.env.NODE_ENV === 'production' 
      ? 'Terjadi kesalahan pada server.' 
      : (err.message || 'Terjadi kesalahan pada server.')
  };

  // Only expose stack trace in non-production environments
  if (process.env.NODE_ENV !== 'production') {
    response.stack = err.stack;
  }

  res.status(statusCode).json(response);
});

// Start Server
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`[WK Community OS] Monolith server is running on http://localhost:${PORT}`);
  });
}

module.exports = app;

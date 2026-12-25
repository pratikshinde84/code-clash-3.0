require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/auth.routes');
const eventsModule = require('./routes/events.routes');
const attemptRoutes = require('./routes/attempts.routes');
const adminRoutes = require('./routes/admin.routes');
const { wrapRouter } = require('./lib/async');

const app = express();

const ALLOWED_ORIGINS = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // allow requests with no origin (curl, Postman, server-to-server)
      if (!origin) return callback(null, true);
      if (
        ALLOWED_ORIGINS.includes(origin) ||
        /https?:\/\/.*\.vercel\.app$/.test(origin) ||
        /https?:\/\/.*\.onrender\.com$/.test(origin) ||
        origin === 'http://localhost:5173' ||
        origin === 'http://localhost:3000'
      ) {
        return callback(null, origin);
      }
      return callback(new Error(`CORS: origin ${origin} not allowed`));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', wrapRouter(authRoutes));
app.use('/api/events', wrapRouter(eventsModule.router));
app.use('/api/attempts', wrapRouter(attemptRoutes));
app.use('/api/admin', wrapRouter(adminRoutes));

// keep 404 semantics for unknown API paths
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

app.use((err, _req, res, _next) => {
  console.error(err && err.message ? err.message : err);
  res.status(500).json({ error: 'Unexpected server error.' });
});

module.exports = app;

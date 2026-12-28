const path = require('path');
const express = require('express');
const createAuth = require('./auth');
const createLimiter = require('./limiter');
const store = require('./store');
const { execute } = require('../core/handlers');

const PUBLIC_DIR = path.join(__dirname, '../public');
const PAGE_ROLES = { doctor: 'doctor', pharmacy: 'pharmacist', admin: 'admin' };

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'"
].join('; ');

function createApp({ allowDemo = false, secureCookies = false, trustProxy = false } = {}) {
  const app = express();
  const auth = createAuth({ allowDemo, secureCookies });
  const pinAttempts = createLimiter({ max: 5, windowMs: 15 * 60 * 1000 });

  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  for (const [page, role] of Object.entries(PAGE_ROLES)) {
    app.get(`/${page}.html`, (req, res, next) => {
      res.setHeader('Cache-Control', 'no-store');
      if (auth.getRole(req) !== role) return res.redirect(`/login.html?role=${role}`);
      next();
    });
  }
  app.use(express.static(PUBLIC_DIR));

  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '100kb' }));

  app.post('/api/login', auth.login);
  app.post('/api/logout', auth.logout);

  app.use('/api', (req, res, next) => {
    execute({ store, role: auth.getRole(req), pinAttempts }, req.method, req.baseUrl + req.path, req.body)
      .then(({ status, body }) => res.status(status).json(body))
      .catch(next);
  });

  app.get('*', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.status >= 400 && err.status < 500) {
      return res.status(err.status).json({ error: 'Invalid request' });
    }
    console.error(err.message);
    res.status(500).json({ error: 'Server error' });
  });

  return app;
}

module.exports = createApp;

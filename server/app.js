// Express application: security middleware, routes, error handling.
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const { AppError } = require('./util');
const { today } = require('./logic');

function createApp({ db, demo = false, quiet = false, limits = {}, mailer = require('./mailer').createMailer() }) {
  const app = express();
  app.set('trust proxy', 1);            // correct behind a tunnel / reverse proxy (HTTPS cookies, rate limits)
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: { directives: { 'default-src': ["'self'"], 'script-src': ["'self'"], 'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:'], 'object-src': ["'none'"], 'frame-ancestors': ["'none'"], 'upgrade-insecure-requests': null } } }));
  app.use(express.json({ limit: '100kb' }));

  if (!quiet) app.use((req, res, next) => {                 // minimal log: never logs request bodies (privacy)
    const t = Date.now(); res.on('finish', () => { if (req.path.startsWith('/api')) console.log(`${new Date().toISOString()} ${req.method} ${req.path} ${res.statusCode} ${Date.now() - t}ms`); }); next();
  });

  const getToday = () => today(Number(db.prepare("SELECT value FROM settings WHERE key = 'offset'").get()?.value || 0) * (demo ? 1 : 0));
  const rl = (max, windowMs, msg) => rateLimit({ windowMs, limit: max, standardHeaders: true, legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ error: msg }) });
  app.use('/api', rl(limits.api ?? 600, 60_000, 'Too many requests. Please wait a minute and try again.'));
  app.use('/api/auth/login', rl(limits.auth ?? 20, 15 * 60_000, 'Too many login attempts. Try again in 15 minutes.'));
  app.use('/api/auth/forgot', rl(limits.auth ?? 5, 15 * 60_000, 'Too many reset requests. Try again in 15 minutes.'));
  app.use('/api/auth/reset', rl(limits.auth ?? 10, 15 * 60_000, 'Too many attempts. Try again in 15 minutes.'));
  app.use('/api/auth/register', rl(limits.auth ?? 20, 15 * 60_000, 'Too many sign-up attempts. Try again later.'));

  // CSRF guard: browsers cannot send this custom header from another site without our permission.
  app.use('/api', (req, res, next) => (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.get('x-requested-with') === 'DecisionJournal'
    ? next() : next(new AppError(403, 'Request blocked for your safety. Reload the page and try again.'))));

  const auth = require('./routes/auth')(db, mailer);
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.get('/api/config', (req, res) => res.json({ demo, today: getToday() }));
  app.use('/api/auth', auth.router);
  app.use('/api/decisions', auth.requireAuth, require('./routes/decisions')(db, getToday));
  app.use('/api/reviews', auth.requireAuth, require('./routes/reviews')(db, getToday));
  app.use('/api/admin', auth.requireAuth, require('./routes/admin')(db));
  app.use('/api', auth.requireAuth, require('./routes/analysis')(db, getToday));
  app.use('/api', auth.requireAuth, require('./routes/extras')(db, getToday, demo));
  app.use('/api', (req, res, next) => next(new AppError(404, 'That address does not exist.')));

  app.use('/vendor/chart.js', express.static(path.join(__dirname, '..', 'node_modules', 'chart.js', 'dist', 'chart.umd.js'), { maxAge: '7d' }));
  app.use(express.static(path.join(__dirname, '..', 'public'), { setHeaders: (res, p) => { if (p.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache'); } }));
  app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

  // Central error handler: friendly message to the user, details only in the server log.
  app.use((err, req, res, next) => {
    if (err instanceof AppError) return res.status(err.status).json({ error: err.message, fields: err.details });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'The data sent was not valid.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That is too much text to save at once.' });
    const ref = Math.random().toString(36).slice(2, 8).toUpperCase();
    console.error(`[error ${ref}]`, err);
    res.status(500).json({ error: `Something went wrong on our side. Please try again. (Reference ${ref})` });
  });
  return app;
}
module.exports = { createApp };

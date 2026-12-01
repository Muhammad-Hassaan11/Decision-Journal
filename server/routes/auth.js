// Authentication: register, login, logout, profile (FR-01..04, FR-23).
const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { AppError, hash, parseBody } = require('../util');
const { registerSchema, z } = require('../logic');

const COOKIE = 'dj_sid';
const DAY = 86400000;
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10); // keeps login timing similar for unknown emails

const CODE_TTL = 15 * 60000, MAX_TRIES = 5;

module.exports = function authRoutes(db, mailer) {
  const r = express.Router();

  function startSession(req, res, userId) {
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)').run(hash(token), userId, Date.now() + 7 * DAY);
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 7 * DAY, path: '/' });
  }
  const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role || 'user' });

  // Middleware used by every protected route.
  function requireAuth(req, res, next) {
    const token = (req.headers.cookie || '').split(';').map((s) => s.trim()).find((s) => s.startsWith(COOKIE + '='));
    if (!token) return next(new AppError(401, 'Please log in to continue.'));
    const row = db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?')
      .get(hash(decodeURIComponent(token.slice(COOKIE.length + 1))), Date.now());
    if (!row) return next(new AppError(401, 'Your session has ended. Please log in again.'));
    if (row.disabled) return next(new AppError(401, 'This account has been disabled. Contact the administrator.'));
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    if (!row.last_seen || row.last_seen < new Date(Date.now() - 5 * 60000).toISOString().slice(0, 19).replace('T', ' ')) db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(now, row.id);
    req.user = row; req.sessionHash = hash(decodeURIComponent(token.slice(COOKIE.length + 1)));
    next();
  }

  r.post('/register', (req, res) => {
    const d = parseBody(registerSchema, req.body);
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(d.email)) throw new AppError(409, 'This email is already registered. Try logging in.', { email: 'Already registered.' });
    const info = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?,?,?)').run(d.name, d.email, bcrypt.hashSync(d.password, 12));
    startSession(req, res, info.lastInsertRowid);
    res.status(201).json({ user: { id: info.lastInsertRowid, name: d.name, email: d.email }, message: 'Account created. Welcome!' });
  });

  r.post('/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) throw new AppError(400, 'Enter your email and password.');
    const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    const ok = bcrypt.compareSync(password, u ? u.password_hash : DUMMY_HASH);
    if (!u || !ok) throw new AppError(401, 'Email or password is incorrect.');
    if (u.disabled) throw new AppError(403, 'This account has been disabled. Contact the administrator.');
    startSession(req, res, u.id);
    res.json({ user: publicUser(u) });
  });

  // ---- Forgot password: email a 6-digit code (FR: account recovery) ----
  const codeHash = (userId, code) => hash(`${userId}:${code}`);
  r.post('/forgot', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new AppError(400, 'Enter a valid email address.', { email: 'Enter a valid email address.' });
    const generic = { message: 'If an account exists for this email, we have sent a 6-digit code to it. It is valid for 15 minutes.' };
    const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!u) return res.json(generic);                                   // never reveal which emails are registered
    const recent = db.prepare('SELECT created_at FROM password_resets WHERE user_id = ? AND used = 0 ORDER BY id DESC LIMIT 1').get(u.id);
    if (recent && Date.now() - recent.created_at < 60000) return res.json(generic);   // at most one email per minute
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    db.prepare('UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0').run(u.id);   // older codes stop working
    db.prepare('INSERT INTO password_resets (user_id, code_hash, expires_at, created_at) VALUES (?,?,?,?)').run(u.id, codeHash(u.id, code), Date.now() + CODE_TTL, Date.now());
    try {
      await mailer.send({ to: u.email, subject: `Your Decision Journal reset code: ${code}`,
        text: `Hi ${u.name},\n\nYour password reset code is: ${code}\n\nIt expires in 15 minutes. If you did not ask for this, you can ignore this email; your password stays the same.\n\nDecision Journal`,
        html: `<div style="font-family:system-ui,sans-serif;max-width:460px;margin:auto;color:#253A32"><h2 style="font-weight:600">Reset your password</h2><p>Hi ${u.name.replace(/[<>&"]/g, '')},</p><p>Use this code to choose a new password. It expires in 15 minutes.</p><p style="font-size:30px;letter-spacing:8px;font-weight:700;background:#E6EEE9;color:#253A32;padding:14px 18px;border-radius:10px;text-align:center">${code}</p><p style="color:#718096;font-size:13px">If you did not ask for this, ignore this email. Your password stays the same.</p></div>` });
    } catch (e) {
      console.error('Email sending failed:', e.message);
      throw new AppError(502, 'We could not send the email right now. Please try again in a few minutes.');
    }
    res.json(generic);
  });

  r.post('/reset', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase(), code = String(req.body?.code || '').trim();
    if (!/^\d{6}$/.test(code)) throw new AppError(400, 'Enter the 6-digit code from the email.', { code: 'Enter the 6-digit code.' });
    const password = parseBody(z.object({ password: registerSchema.shape.password }), { password: req.body?.password }).password;
    const bad = () => new AppError(400, 'This code is wrong or has expired. Request a new one.', { code: 'Wrong or expired code.' });
    const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!u) throw bad();
    const row = db.prepare('SELECT * FROM password_resets WHERE user_id = ? AND used = 0 AND expires_at > ? ORDER BY id DESC LIMIT 1').get(u.id, Date.now());
    if (!row) throw bad();
    if (row.code_hash !== codeHash(u.id, code)) {
      db.prepare('UPDATE password_resets SET attempts = attempts + 1, used = CASE WHEN attempts + 1 >= ? THEN 1 ELSE 0 END WHERE id = ?').run(MAX_TRIES, row.id);
      throw bad();
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(password, 12), u.id);
    db.prepare('UPDATE password_resets SET used = 1 WHERE user_id = ?').run(u.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);      // log out every other device
    startSession(req, res, u.id);
    res.json({ user: publicUser(u), message: 'Your password has been changed. You are now logged in.' });
  });

  r.post('/logout', requireAuth, (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.sessionHash);
    res.clearCookie(COOKIE, { path: '/' });
    res.json({ message: 'You have been logged out.' });
  });

  r.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

  r.put('/profile', requireAuth, (req, res) => {
    const schema = z.object({ name: registerSchema.shape.name, email: registerSchema.shape.email, current_password: z.string().optional() });
    const d = parseBody(schema, req.body);
    if (d.email !== req.user.email) {
      if (!d.current_password || !bcrypt.compareSync(d.current_password, req.user.password_hash)) throw new AppError(400, 'Enter your current password to change your email.', { current_password: 'Required to change email.' });
      if (db.prepare('SELECT 1 FROM users WHERE email = ? AND id != ?').get(d.email, req.user.id)) throw new AppError(409, 'That email is already used by another account.');
    }
    db.prepare('UPDATE users SET name = ?, email = ? WHERE id = ?').run(d.name, d.email, req.user.id);
    res.json({ user: { id: req.user.id, name: d.name, email: d.email, role: req.user.role || 'user' }, message: 'Profile updated.' });
  });

  return { router: r, requireAuth };
};

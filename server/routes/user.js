'use strict';
const crypto = require('crypto');
const { sendJSON, fail, readBody } = require('../lib/http');
const { hashPassword, verifyPassword, signToken, requireUser, currentUser } = require('../lib/auth');

module.exports = (ctx) => {
  const { router, store } = ctx;
  const db = () => store.data;

  const publicUser = u => ({ id: u.id, email: u.email, name: u.name || '', createdAt: u.createdAt });

  router.post('/api/auth/register', async (req, res) => {
    const body = await readBody(req).catch(() => null);
    if (!body) return fail(res, 400, 'طلب غير صالح');
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(res, 400, 'بريد غير صالح');
    if (password.length < 6) return fail(res, 400, 'كلمة المرور 6 أحرف على الأقل');
    if (db().users.some(u => u.email === email)) return fail(res, 409, 'البريد مسجّل مسبقًا');
    const user = {
      id: crypto.randomUUID(), email, name: String(body.name || '').slice(0, 40),
      password: hashPassword(password), createdAt: new Date().toISOString(), admin: false,
    };
    db().users.push(user); store.save();
    sendJSON(res, 201, { ok: true, token: signToken({ uid: user.id }), user: publicUser(user) });
  });

  router.post('/api/auth/login', async (req, res) => {
    const body = await readBody(req).catch(() => null);
    if (!body) return fail(res, 400, 'طلب غير صالح');
    const email = String(body.email || '').trim().toLowerCase();
    const user = db().users.find(u => u.email === email);
    if (!user || !verifyPassword(String(body.password || ''), user.password)) {
      return fail(res, 401, 'بيانات الدخول غير صحيحة');
    }
    sendJSON(res, 200, { ok: true, token: signToken({ uid: user.id }), user: publicUser(user) });
  });

  router.get('/api/me', async (req, res) => {
    const u = currentUser(req, store);
    if (!u) return fail(res, 401, 'غير مسجّل');
    sendJSON(res, 200, {
      ok: true, user: publicUser(u),
      favorites: db().favorites[u.id] || [],
      progress: db().progress[u.id] || {},
    });
  });

  router.post('/api/me/favorites', async (req, res) => {
    const u = requireUser(req, res, store); if (!u) return;
    const body = await readBody(req).catch(() => null);
    if (!body || !body.item || !body.item.id) return fail(res, 400, 'عنصر غير صالح');
    const list = db().favorites[u.id] = db().favorites[u.id] || [];
    const i = list.findIndex(x => x.id === body.item.id);
    if (body.remove || i >= 0) { if (i >= 0) list.splice(i, 1); }
    else list.unshift({ ...body.item, addedAt: Date.now() });
    if (list.length > 200) list.length = 200;
    store.save();
    sendJSON(res, 200, { ok: true, favorites: list });
  });

  router.post('/api/me/progress', async (req, res) => {
    const u = requireUser(req, res, store); if (!u) return;
    const body = await readBody(req).catch(() => null);
    if (!body || !body.key) return fail(res, 400, 'مفتاح مطلوب');
    const p = db().progress[u.id] = db().progress[u.id] || {};
    p[body.key] = { t: Number(body.t) || 0, pct: Math.max(0, Math.min(100, Number(body.pct) || 0)), at: Date.now(), item: body.item || p[body.key]?.item };
    const keys = Object.keys(p);
    if (keys.length > 300) keys.slice(0, keys.length - 300).forEach(k => delete p[k]);
    store.save();
    sendJSON(res, 200, { ok: true, count: Object.keys(p).length });
  });
};

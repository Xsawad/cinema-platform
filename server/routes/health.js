'use strict';
const { sendJSON } = require('../lib/http');
const archive = require('../lib/sources/archive');
const tvmaze = require('../lib/sources/tvmaze');

module.exports = (ctx) => {
  /** فحص فوري بلا لمس المصادر — تستخدمه الواجهة لمعرفة وضع التشغيل. */
  ctx.router.get('/api/ping', (req, res) => {
    sendJSON(res, 200, { ok: true, app: 'cinema-platform', version: ctx.version, ts: Date.now() });
  });

  ctx.router.get('/api/health', async (req, res) => {
    const started = Date.now();
    const cached = ctx.cache.get('health:checks', 20000);
    if (cached) {
      return sendJSON(res, 200, {
        ok: true, app: 'cinema-platform', version: ctx.version, uptime: Math.round(process.uptime()),
        ms: Date.now() - started, node: process.version, cached: true,
        sources: cached, cache: ctx.cache.stats(), users: ctx.store.data.users.length,
      });
    }
    const checks = await Promise.allSettled([archive.health(), tvmaze.health()]);
    const [ia, tv] = checks.map(r => r.status === 'fulfilled' ? r.value : { ok: false, ms: 0, error: String(r.reason && r.reason.message) });
    const sources = {
      archive: { name: 'Internet Archive', ...ia },
      tvmaze: { name: 'TVMaze', ...tv },
    };
    ctx.cache.set('health:checks', sources);
    sendJSON(res, 200, {
      ok: true, app: 'cinema-platform', version: ctx.version, uptime: Math.round(process.uptime()),
      ms: Date.now() - started, node: process.version,
      sources,
      cache: ctx.cache.stats(),
      users: ctx.store.data.users.length,
    });
  });
};

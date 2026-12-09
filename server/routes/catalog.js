'use strict';
const { sendJSON, fail } = require('../lib/http');
const archive = require('../lib/sources/archive');
const { proxyFetch } = require('../lib/fetchjson');
const tvmaze = require('../lib/sources/tvmaze');
const tmdb = require('../lib/sources/tmdb');

const HOME_ROWS = [
  { key: 'features', note: 'Internet Archive', rows: 16 },
  { key: 'silent', note: 'Internet Archive', rows: 14 },
  { key: 'cartoons', note: 'Internet Archive', rows: 14 },
  { key: 'tv', note: 'Internet Archive', rows: 14 },
];
const HOME_TTL = 1000 * 60 * 30;

module.exports = (ctx) => {
  const { router, cache } = ctx;

  /** صفوف الصفحة الرئيسية — تُبنى بالتوازي وتُخزَّن في الكاش. */
  router.get('/api/home', async (req, res) => {
    const rows = await Promise.all(HOME_ROWS.map(async def => {
      const col = archive.COLLECTIONS[def.key];
      try {
        const ck = 'home:' + def.key;
        let data = cache.get(ck, HOME_TTL);
        if (!data) {
          data = await archive.search(col.q, { rows: def.rows });
          if (data.items.length) cache.set(ck, data);   // لا تخزّن نتيجة فارغة
        }
        return { key: def.key, title: col.title, note: def.note, items: data.items };
      } catch (e) {
        return { key: def.key, title: col.title, note: def.note, items: [], error: e.message };
      }
    }));
    sendJSON(res, 200, { ok: true, rows, generated: new Date().toISOString() });
  });

  /** بحث موحّد في المصدرين. */
  router.get('/api/search', async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const q = (url.searchParams.get('q') || '').trim();
    const type = url.searchParams.get('type') || 'all';
    if (q.length < 2) return fail(res, 400, 'اكتب حرفين على الأقل');
    const key = 'search:' + q.toLowerCase() + ':' + type;
    let data = cache.get(key, 1000 * 60 * 20);
    if (!data) {
      const [ia, tv, metadata] = await Promise.allSettled([
        archive.search(`(title:(${JSON.stringify(q)}) OR ${JSON.stringify(q)}) AND mediatype:movies`, { rows: 20 }),
        tvmaze.search(q),
        tmdb.search(q),
      ]);
      const candidates = []
        .concat(ia.status === 'fulfilled' ? ia.value.items : [])
        .concat(tv.status === 'fulfilled' ? tv.value : [])
        .concat(metadata.status === 'fulfilled' ? metadata.value : []);
      const seen = new Set();
      data = candidates.filter(item => {
        const key = `${String(item.title || '').toLocaleLowerCase()}|${item.year || ''}`;
        if (!item.title || seen.has(key)) return false;
        seen.add(key); return true;
      });
      if (data.length) cache.set(key, data);   // نتيجة فارغة = لا تُخزَّن
    }
    const filtered = type === 'all' ? data : data.filter(i => i.type === type);
    sendJSON(res, 200, { ok: true, q, count: filtered.length, items: filtered });
  });

  /** تفاصيل عنصر + حلقاته. */
  router.get('/api/items/:id', async (req, res) => {
    const { id } = req.params;
    try {
      if (id.startsWith('ia:')) {
        const data = await cache.wrap('item:' + id, 1000 * 60 * 60 * 12,
          () => archive.meta(id.slice(3)));
        return sendJSON(res, 200, { ok: true, item: data });
      }
      if (id.startsWith('tv:')) {
        const showId = id.slice(3);
        const show = await cache.wrap('tvshow:' + showId, 1000 * 60 * 60 * 6, async () => {
          const r = await tvmaze.search(String(showId));
          return r[0] || null;
        });
        if (!show) return fail(res, 404, 'غير موجود');
        return sendJSON(res, 200, { ok: true, item: show });
      }
      if (id.startsWith('tmdb:')) {
        const [, kind, tmdbId] = id.split(':');
        if (!['movie', 'tv'].includes(kind) || !/^\d+$/.test(tmdbId || '')) return fail(res, 400, 'معرّف TMDB غير صالح');
        const data = await cache.wrap('tmdb:item:' + kind + ':' + tmdbId, 1000 * 60 * 60 * 12, () => tmdb.details(kind, tmdbId));
        if (!data) return fail(res, 404, 'بيانات TMDB غير متاحة');
        return sendJSON(res, 200, { ok: true, item: data });
      }
      return fail(res, 400, 'معرّف غير معروف');
    } catch (e) {
      return fail(res, 502, 'تعذّر جلب التفاصيل: ' + e.message);
    }
  });

  router.get('/api/items/:id/episodes', async (req, res) => {
    const { id } = req.params;
    try {
      if (id.startsWith('tv:')) {
        const eps = await cache.wrap('tveps:' + id, 1000 * 60 * 60 * 6, () => tvmaze.episodes(id.slice(3)));
        const now = Date.now();
        const episodes = eps.map(episode => {
          const released = episode.airstamp ? Date.parse(episode.airstamp) <= now : Boolean(episode.airdate && Date.parse(episode.airdate + 'T23:59:59Z') <= now);
          return { ...episode, availability: released ? 'released' : 'upcoming', playable: false,
            status: released ? 'Released' : 'Upcoming', metadataStatus: 'Metadata Available',
            playbackStatus: 'Playback Unavailable', license: 'بيانات فقط — TVmaze' };
        });
        return sendJSON(res, 200, { ok: true, episodes });
      }
      if (id.startsWith('ia:')) {
        const item = await cache.wrap('item:' + id, 1000 * 60 * 60 * 12, () => archive.meta(id.slice(3)));
        return sendJSON(res, 200, { ok: true, episodes: item.episodes || [] });
      }
      return fail(res, 400, 'معرّف غير معروف');
    } catch (e) {
      return fail(res, 502, e.message);
    }
  });

  /**
   * بروكسي صور: يمرّر بوسترات المصادر عبر السيرفر.
   * يحل مشكلة الحجب وCORS ويسمح بتخزين مؤقت.
   */
  router.get('/api/img', async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const target = url.searchParams.get('u') || '';
    let host = '';
    try { host = new URL(target).hostname; } catch { return fail(res, 400, 'رابط غير صالح'); }
    const allowed = /(^|\.)archive\.org$|(^|\.)tvmaze\.com$|(^|\.)tmdb\.org$/i;
    if (!allowed.test(host)) return fail(res, 403, 'مضيف غير مسموح');
    try {
      const up = await proxyFetch(target, { headers: { 'User-Agent': 'CinemaPlatform/3.0' } });
      if (!up.ok || !up.body) return fail(res, 502, 'تعذّر جلب الصورة');
      const type = up.headers.get('content-type') || 'image/jpeg';
      if (!/^image\//.test(type)) return fail(res, 415, 'ليس صورة');
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'public, max-age=86400' });
      const reader = up.body.getReader();
      const pump = () => reader.read().then(({ done, value }) => {
        if (done) return res.end();
        if (!res.write(Buffer.from(value))) return res.once('drain', pump);
        pump();
      }).catch(() => res.end());
      pump();
    } catch (e) { fail(res, 502, e.message); }
  });

  /** مصادر متاحة للمستخدم. */
  router.get('/api/sources', async (req, res) => {
    sendJSON(res, 200, {
      ok: true,
      sources: [
        { id: 'archive', name: 'Internet Archive', free: true, key: false, playable: true,
          desc: 'أفلام ومسلسلات ملكية عامة مع ملفات MP4 جاهزة للتشغيل.' },
        { id: 'tvmaze', name: 'TVMaze', free: true, key: false, playable: false,
          desc: 'بيانات المسلسلات والحلقات وتواريخ البث.' },
        { id: 'tmdb', name: 'TMDB', free: true, key: true, enabled: tmdb.enabled(), playable: false,
          desc: 'بيانات وصفية اختيارية للأفلام والمسلسلات والبوسترات والتقييمات؛ لا يوفر ملفات تشغيل.' },
      ],
    });
    router.get('/api/trending', async (req, res) => {
      if (!tmdb.enabled()) return sendJSON(res, 200, { ok: true, enabled: false, items: [] });
      const items = await cache.wrap('tmdb:trending', 1000 * 60 * 30, () => tmdb.trending());
      sendJSON(res, 200, { ok: true, enabled: true, items });
    });
  });
};

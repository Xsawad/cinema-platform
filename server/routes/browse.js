'use strict';
const { sendJSON, fail } = require('../lib/http');
const archive = require('../lib/sources/archive');

const SORTS = {
  popular: 'downloads desc',
  recent: 'addeddate desc',
  title: 'titleSorter asc',
  oldest: 'year asc',
};

module.exports = (ctx) => {
  const { router, cache } = ctx;

  /** قائمة المجموعات المتاحة للتصفح. */
  router.get('/api/collections', async (req, res) => {
    const items = Object.entries(archive.COLLECTIONS).map(([key, c]) => ({
      key, title: c.title, query: c.q,
    }));
    sendJSON(res, 200, { ok: true, collections: items });
  });

  /** تصفّح مجموعة مع صفحات وترتيب. */
  router.get('/api/browse', async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const key = url.searchParams.get('c') || 'features';
    const page = Math.max(1, Math.min(50, Number(url.searchParams.get('page')) || 1));
    const sort = SORTS[url.searchParams.get('sort')] || SORTS.popular;
    const col = archive.COLLECTIONS[key];
    if (!col) return fail(res, 404, 'مجموعة غير معروفة');
    const ck = `browse:${key}:${page}:${sort}`;
    try {
      let data = cache.get(ck, 1000 * 60 * 30);
      if (!data) {
        data = await archive.search(col.q, { rows: 24, page, sort });
        if (data.items.length) cache.set(ck, data);
      }
      sendJSON(res, 200, {
        ok: true, key, title: col.title, page, sort: url.searchParams.get('sort') || 'popular',
        total: data.total, pages: Math.min(50, Math.ceil(data.total / 24) || 1),
        items: data.items,
      });
    } catch (e) { fail(res, 502, 'تعذّر جلب المجموعة: ' + e.message); }
  });
};

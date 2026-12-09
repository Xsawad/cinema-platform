'use strict';
/**
 * اختبار شامل: يشغّل السيرفر على منفذ مؤقت، يفحص الـAPI والواجهة، ثم يوقفه.
 * التشغيل: npm test
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.join(__dirname, '..');
const PORT = process.env.TEST_PORT || 8099;
const BASE = `http://127.0.0.1:${PORT}`;
let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => {
  if (cond) { pass++; console.log('  ✔ ' + name); }
  else { fail++; console.log('  ✘ ' + name + (extra ? ' → ' + extra : '')); }
};
const j = async (p, opt) => {
  const r = await fetch(BASE + p, opt);
  const t = await r.text();
  let body = null; try { body = JSON.parse(t); } catch {}
  return { status: r.status, headers: r.headers, body, text: t };
};

(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cinema-'));
  const child = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], {
    env: { ...process.env, PORT: String(PORT), SECRET: 'test-secret', ADMIN_TOKEN: 'adm-test', LOG_LEVEL: 'error' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverErr = '';
  child.stderr.on('data', d => { serverErr += d.toString(); });

  const waitUp = async () => {
    for (let i = 0; i < 40; i++) {
      try { const r = await fetch(BASE + '/api/health'); if (r.ok) return true; } catch {}
      await new Promise(r => setTimeout(r, 250));
    }
    return false;
  };

  try {
    ok(await waitUp(), 'السيرفر يبدأ ويعمل');
    if (!(await waitUp())) throw new Error('server did not start: ' + serverErr.slice(0, 400));

    console.log('\n[1] الصحة والثابتة');
    const health = await j('/api/health');
    ok(health.status === 200 && health.body.ok === true, 'GET /api/health = 200');
    ok(health.body.sources && 'archive' in health.body.sources, 'تقرير المصادر موجود');
    const sources = await j('/api/sources');
    ok(sources.status === 200 && sources.body.sources.some(s => s.id === 'tmdb' && s.playable === false), 'TMDB بيانات وصفية فقط ولا يوفّر تشغيلًا');
    const trending = await j('/api/trending');
    ok(trending.status === 200 && Array.isArray(trending.body.items), 'واجهة الاتجاهات تستجيب عند تفعيل TMDB أو تعطيله');
    const page = await j('/');
    ok(page.status === 200 && /<html/i.test(page.text), 'الصفحة الرئيسية تُخدم');
    ok((page.headers.get('x-content-type-options') || '') === 'nosniff', 'هيدرات الأمان مضبوطة');
    const css = await j('/assets/app.css');
    ok(css.status === 200 && css.text.length > 1000, 'ملف CSS يُخدم');
    const missing = await j('/nope-xyz');
    ok(missing.status === 200 && /<html/i.test(missing.text), 'مسار غير معروف يرجع الواجهة (SPA)');
    const api404 = await j('/api/nope');
    ok(api404.status === 404 && api404.body.ok === false, 'مسار API غير موجود = 404 JSON');

    console.log('\n[2] المصادر الحقيقية');
    const home = await j('/api/home');
    const rows = (home.body && home.body.rows) || [];
    ok(home.status === 200 && rows.length >= 4, `GET /api/home = ${rows.length} صفوف`);
    const firstRow = rows.find(r => (r.items || []).length);
    ok(!!firstRow, 'صف واحد على الأقل فيه عناصر حقيقية',
      rows.map(r => r.key + ':' + (r.items || []).length + (r.error ? '!' : '')).join(' '));
    let sample = firstRow && firstRow.items[0];

    const search = await j('/api/search?q=chaplin');
    ok(search.status === 200 && search.body.count > 0, `GET /api/search?q=chaplin = ${search.body && search.body.count} نتيجة`);
    const shortQ = await j('/api/search?q=a');
    ok(shortQ.status === 400, 'استعلام قصير يُرفض بـ400');

    // نجرّب عدة عناصر حتى نجد واحدًا بملف فيديو فعلي
    let detail = null, sampleOk = null;
    for (const cand of (firstRow ? firstRow.items.slice(0, 6) : [])) {
      const r = await j('/api/items/' + encodeURIComponent(cand.id));
      if (r.status === 200 && r.body.item && r.body.item.videoUrl) { detail = r; sampleOk = cand; break; }
    }
    ok(!!detail, 'تفاصيل عنصر واحد على الأقل تعيد رابط فيديو');
    if (detail) {
      ok(/\/api\/stream\//.test(detail.body.item.streamPath || ''), 'مسار البث عبر السيرفر موجود');

      const streamPath = detail.body.item.streamPath;
      const head = await fetch(BASE + streamPath, { headers: { Range: 'bytes=0-1023' } });
      ok(head.status === 206, `بث Range يعيد 206 (حصلنا ${head.status})`);
      const buf = Buffer.from(await head.arrayBuffer());
      ok(buf.length > 0 && buf.length <= 1024, `حجم المقطع ${buf.length} بايت`);
      ok((head.headers.get('content-type') || '').includes('video'), 'نوع المحتوى فيديو');
    }
    if (sampleOk) { sample = sampleOk; }

    console.log('\n[3] الحسابات والمزامنة');
    const email = 'test' + Date.now() + '@example.com';
    const reg = await j('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'secret123' }) });
    ok(reg.status === 201 && reg.body.token, 'تسجيل حساب جديد');
    const token = reg.body.token;
    const dup = await j('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'secret123' }) });
    ok(dup.status === 409, 'منع تكرار البريد');
    const badLogin = await j('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'wrong' }) });
    ok(badLogin.status === 401, 'كلمة مرور خاطئة = 401');
    const login = await j('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'secret123' }) });
    ok(login.status === 200 && login.body.token, 'تسجيل الدخول');

    const auth = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
    const noAuth = await j('/api/me');
    ok(noAuth.status === 401, 'منع الوصول بلا توكن');
    const fake = await j('/api/me', { headers: { Authorization: 'Bearer abc.def' } });
    ok(fake.status === 401, 'رفض توكن مزوّر');

    if (sample) {
      const fav = await j('/api/me/favorites', { method: 'POST', headers: auth, body: JSON.stringify({ item: sample }) });
      ok(fav.status === 200 && fav.body.favorites.length === 1, 'إضافة للمفضلة عبر الـAPI');
      const me = await j('/api/me', { headers: { Authorization: 'Bearer ' + token } });
      ok(me.body.favorites.length === 1, 'المفضلة تُقرأ من الحساب');
      const prog = await j('/api/me/progress', { method: 'POST', headers: auth, body: JSON.stringify({ key: sample.id, t: 42, pct: 12, item: sample }) });
      ok(prog.status === 200, 'حفظ تقدّم المشاهدة');
    }

    console.log('\n[4] التصفح والتوثيق');
    const cols = await j('/api/collections');
    ok(cols.status === 200 && (cols.body.collections || []).length >= 4, 'GET /api/collections يعيد المجموعات');
    const browse = await j('/api/browse?c=cartoons&page=1&sort=popular');
    ok(browse.status === 200 && browse.body.items.length > 0, `GET /api/browse يعيد ${browse.body && browse.body.items.length} عنصرًا`);
    ok(browse.body.total > 0 && browse.body.pages >= 1, 'بيانات الصفحات (total/pages) موجودة');
    const b2 = await j('/api/browse?c=cartoons&page=2&sort=popular');
    const ids1 = new Set((browse.body.items || []).map(i => i.id));
    ok(b2.status === 200 && (b2.body.items || []).every(i => !ids1.has(i.id)), 'الصفحة الثانية مختلفة عن الأولى');
    const badCol = await j('/api/browse?c=nope');
    ok(badCol.status === 404, 'مجموعة غير معروفة = 404');
    const docs = await j('/api/docs');
    ok(docs.status === 200 && docs.body.endpoints.length >= 15, `توثيق الـAPI يعرض ${docs.body && docs.body.endpoints.length} نقطة`);

    console.log('\n[5] الإدارة');
    const noAdmin = await j('/api/admin/stats');
    ok(noAdmin.status === 403, 'لوحة الإدارة محمية');
    const admin = await j('/api/admin/stats', { headers: { 'x-admin-token': 'adm-test' } });
    ok(admin.status === 200 && admin.body.users >= 1, 'إحصاءات الإدارة تعمل');
    const uList = await j('/api/admin/users', { headers: { 'x-admin-token': 'adm-test' } });
    ok(uList.status === 200 && uList.body.users.every(u => !('password' in u)), 'قائمة المستخدمين بلا كلمات مرور');
    ok(admin.body.cache && typeof admin.body.cache.hitRate === 'number', 'مقاييس الكاش متاحة');

    console.log('\n[6] الكاش');
    const t0 = Date.now();
    await j('/api/search?q=chaplin');
    const t1 = Date.now();
    ok(t1 - t0 < 1500, `الطلب الثاني من الكاش أسرع (${t1 - t0} مللي ثانية)`);
    const h2 = await j('/api/health');
    ok(h2.body.cache.hitRate > 0, `نسبة إصابة الكاش ${h2.body.cache.hitRate}%`);
  } catch (e) {
    fail++; console.log('  ✘ استثناء: ' + e.message);
  } finally {
    child.kill('SIGTERM');
    await new Promise(r => setTimeout(r, 400));
    if (!child.killed) child.kill('SIGKILL');
  }

  console.log(`\nالنتيجة: ${pass} ناجح، ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})();

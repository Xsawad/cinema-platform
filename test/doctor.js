'use strict';
/** فحص سريع للبيئة قبل التشغيل: node، الشبكة، المصادر. */
const archive = require('../server/lib/sources/archive');
const tvmaze = require('../server/lib/sources/tvmaze');

(async () => {
  const line = (ok, msg) => console.log((ok ? '✔' : '✘') + ' ' + msg);
  line(Number(process.versions.node.split('.')[0]) >= 18, 'Node.js ' + process.version);
  for (const [name, mod] of [['Internet Archive', archive], ['TVMaze', tvmaze]]) {
    const t0 = Date.now();
    try {
      const r = await mod.health();
      line(r.ok, `${name}: ${r.ok ? 'متصل' : 'استجابة فارغة'} (${Date.now() - t0} مللي ثانية)`);
    } catch (e) { line(false, `${name}: ${e.message}`); }
  }
  console.log('\nإن ظهرت ✘ في الشبكة: تحقق من الاتصال أو اضبط HTTPS_PROXY.');
})();

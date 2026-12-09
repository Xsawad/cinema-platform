'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store } = require('../server/lib/store');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cinema-store-'));
const file = path.join(dir, 'data', 'db.json');
try {
  const store = new Store(file);
  store.data.users.push({ id: 'persisted', email: 'user@example.test' });
  store._dirty = true;
  store.flush();
  assert.strictEqual(new Store(file).data.users[0].id, 'persisted', 'data survives a new Store instance');

  store.data.users.push({ id: 'newer', email: 'newer@example.test' });
  store._dirty = true;
  store.flush();
  assert.ok(fs.existsSync(file + '.bak'), 'previous database version is kept as backup');
  fs.writeFileSync(file, '{invalid json');
  const recovered = new Store(file);
  assert.strictEqual(recovered.data.users.length, 1, 'corrupt database recovers from backup');
  assert.strictEqual(recovered.data.users[0].id, 'persisted');
  console.log('✔ Store persistence, backup, and recovery');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

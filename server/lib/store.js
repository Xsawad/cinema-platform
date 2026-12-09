'use strict';
const fs = require('fs');
const path = require('path');
const log = require('./logger');

const EMPTY = { users: [], favorites: {}, progress: {}, settings: { featured: [], trackedShows: [] }, syncLog: [] };

/** مخزن JSON صغير بكتابة ذرية واستعادة من نسخة احتياطية واحدة. */
class Store {
  constructor(file) {
    this.file = file;
    this.data = JSON.parse(JSON.stringify(EMPTY));
    this._dirty = false;
    this._timer = null;
    this.load();
  }

  load() {
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      this.data = { ...JSON.parse(JSON.stringify(EMPTY)), ...JSON.parse(raw) };
      this.data.settings = { ...EMPTY.settings, ...(this.data.settings || {}) };
    } catch (error) {
      const backup = this.file + '.bak';
      try {
        this.data = { ...JSON.parse(JSON.stringify(EMPTY)), ...JSON.parse(fs.readFileSync(backup, 'utf8')) };
        this.data.settings = { ...EMPTY.settings, ...(this.data.settings || {}) };
        log.warn('store recovered from backup', backup);
        try { fs.renameSync(this.file, this.file + '.corrupt-' + Date.now()); } catch {}
        this._dirty = true;
        this.flush();
      } catch {
        if (error.code !== 'ENOENT') log.error('store load failed; starting empty', error.message);
        this.data = JSON.parse(JSON.stringify(EMPTY));
      }
    }
  }

  save() {
    this._dirty = true;
    if (this._timer) return;
    this._timer = setTimeout(() => { this._timer = null; this.flush(); }, 400).unref();
  }

  flush() {
    if (!this._dirty) return;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      const fd = fs.openSync(tmp, 'w', 0o600);
      try { fs.writeFileSync(fd, JSON.stringify(this.data, null, 1)); fs.fsyncSync(fd); }
      finally { fs.closeSync(fd); }
      if (fs.existsSync(this.file)) {
        const previous = this.file + '.bak';
        const rotation = previous + '.tmp';
        fs.copyFileSync(this.file, rotation);
        fs.renameSync(rotation, previous);
      }
      fs.renameSync(tmp, this.file);
      this._dirty = false;
    } catch (e) { log.error('store flush failed', e.message); }
  }
}
module.exports = { Store };

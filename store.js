// Storage. Words live in localStorage (small, saved instantly).
// Photos live in IndexedDB, which has far more room.
'use strict';

const DATA_KEY = 'notepin-v2';
const OLD_KEY = 'notepin-v1';
const RESCUE_PREFIX = 'notepin-rescued-';
const MOODS = ['Happy', 'Calm', 'Focused', 'Tired', 'Unsure', 'Low'];
const THEMES = ['auto', 'lavender', 'rose', 'sage', 'midnight'];

const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);

function dayKey(d = new Date()) {
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
function shiftDay(key, days) {
  const d = new Date(key + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return dayKey(d);
}

function safeLink(value) {
  try {
    const u = new URL(String(value).trim());
    return ['http:', 'https:'].includes(u.protocol) ? u.href : '';
  } catch { return ''; }
}

// ---- Cleaning: everything loaded or restored passes through here ----
const list = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const text = (v, max = 200) => typeof v === 'string' ? v.slice(0, max) : '';
const day = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(v + 'T12:00:00').getTime()) ? v : '';
const ident = v => typeof v === 'string' && v ? v.slice(0, 80) : uid();
const stamp = v => Number.isFinite(v) ? v : 0;

function cleanImage(img) {
  if (!img || typeof img !== 'object') return null;
  const ok = u => typeof u === 'string' && u.startsWith('https://i.pinimg.com/') ? u : '';
  const small = ok(img.small), large = ok(img.large) || small;
  if (!large) return null;
  return { small: small || large, large, w: Math.max(1, Number(img.w) || 2), h: Math.max(1, Number(img.h) || 3) };
}
function cleanPin(p) {
  return {
    id: ident(p.id), title: text(p.title, 160) || 'Saved idea', note: text(p.note, 2000), url: safeLink(p.url),
    image: cleanImage(p.image), tint: /^#[0-9a-f]{6}$/i.test(p.tint) ? p.tint : '', photo: text(p.photo, 80), added: stamp(p.added)
  };
}
function cleanData(d) {
  const src = d && typeof d === 'object' ? d : {};
  const out = {
    version: 2,
    name: text(src.name, 40),
    theme: THEMES.includes(src.theme) ? src.theme : 'auto',
    welcomed: Boolean(src.welcomed),
    lastBackup: stamp(src.lastBackup),
    lastBoard: text(src.lastBoard, 80),
    boards: list(src.boards).map(b => ({ id: ident(b.id), name: text(b.name, 80) || 'Untitled board', color: Math.abs(Math.trunc(Number(b.color) || 0)) % 4, pins: list(b.pins).map(cleanPin) })),
    goals: list(src.goals).map(g => ({
      id: ident(g.id), name: text(g.name, 100) || 'Untitled goal', why: text(g.why, 500), date: day(g.date), board: text(g.board, 80), doneAt: stamp(g.doneAt),
      tasks: list(g.tasks).map(t => ({ id: ident(t.id), name: text(t.name, 140) || 'Step', done: Boolean(t.done), doneAt: stamp(t.doneAt) })),
      inspiration: list(g.inspiration).map(cleanPin)
    })),
    habits: list(src.habits).map(h => ({ id: ident(h.id), name: text(h.name, 60) || 'Ritual', days: [...new Set((Array.isArray(h.days) ? h.days : []).filter(day))].sort().slice(-800) })),
    entries: list(src.entries).map(e => ({
      id: ident(e.id), title: text(e.title, 120), date: day(e.date) || dayKey(), mood: MOODS.includes(e.mood) ? e.mood : '', body: text(e.body, 100000), goal: text(e.goal, 80),
      prompt: text(e.prompt, 200), photos: (Array.isArray(e.photos) ? e.photos : []).filter(x => typeof x === 'string').slice(0, 12), inspiration: list(e.inspiration).map(cleanPin), created: stamp(e.created)
    })),
    moods: {},
    follows: list(src.follows).map(f => ({ path: text(f.path, 160), name: text(f.name, 80) })).filter(f => /^[^/?#]+(\/[^/?#]+)?$/.test(f.path))
  };
  for (const [k, v] of Object.entries(src.moods && typeof src.moods === 'object' ? src.moods : {})) if (day(k) && MOODS.includes(v)) out.moods[k] = v;
  sortEntries(out);
  return out;
}
function sortEntries(d) {
  d.entries.sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
}

// ---- Photos ----
const Photos = {
  _db: null,
  _urls: new Map(),
  open() {
    this._db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open('notepin', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('photos');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { this._db = null; reject(req.error); };
    });
    return this._db;
  },
  async run(mode, fn) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('photos', mode);
      const req = fn(tx.objectStore('photos'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error || req.error);
    });
  },
  async add(blob, id = uid()) { await this.run('readwrite', s => s.put(blob, id)); return id; },
  get(id) { return this.run('readonly', s => s.get(id)); },
  async url(id) {
    if (this._urls.has(id)) return this._urls.get(id);
    const blob = await this.get(id);
    if (!blob) return '';
    const url = URL.createObjectURL(blob);
    this._urls.set(id, url);
    return url;
  },
  // Removes photos nothing refers to any more. Skipped while rescued data exists.
  async tidy(data) {
    if (Store.rescued().length) return;
    const used = Store.photoIds(data);
    const keys = await this.run('readonly', s => s.getAllKeys());
    for (const k of keys) if (!used.has(k)) await this.run('readwrite', s => s.delete(k));
  }
};

const toDataUrl = blob => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});
function fromDataUrl(value) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(value || '');
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: m[1] });
}

// ---- The store ----
const Store = {
  data: cleanData({}),
  problem: '',

  async load() {
    let raw = null, old = null;
    try { raw = localStorage.getItem(DATA_KEY); old = localStorage.getItem(OLD_KEY); }
    catch { this.problem = 'This browser is blocking storage, so nothing can be saved. Turn off Private Browsing and reload.'; return; }
    if (raw) {
      const parsed = this.parse(raw);
      if (parsed) this.data = cleanData(parsed);
      else this.rescue(raw, DATA_KEY);
      return;
    }
    if (old) {
      const parsed = this.parse(old);
      if (!parsed) return this.rescue(old, OLD_KEY);
      try {
        this.data = await this.upgrade(parsed);
        // The old copy is only removed once the new one is safely written.
        if (this.save()) localStorage.removeItem(OLD_KEY);
      } catch {
        this.data = cleanData(parsed);
        this.problem = 'Your photos could not be moved to the new storage. Your original data is untouched. Reload to try again.';
        this.save = () => false;
      }
    }
  },
  parse(raw) {
    try {
      const d = JSON.parse(raw);
      return d && Array.isArray(d.boards) && Array.isArray(d.goals) && Array.isArray(d.entries) ? d : null;
    } catch { return null; }
  },
  // Unreadable data is set aside, never overwritten.
  rescue(raw, key) {
    try {
      localStorage.removeItem(key);
      localStorage.setItem(RESCUE_PREFIX + Date.now(), raw);
    } catch {
      try { localStorage.setItem(key, raw); } catch { /* original write path is unavailable too */ }
      this.save = () => false;
    }
    this.problem = 'Your saved data could not be read. It has been set aside, and you can download it from Settings.';
  },
  rescued() {
    try { return Object.keys(localStorage).filter(k => k.startsWith(RESCUE_PREFIX)); } catch { return []; }
  },
  save() {
    try {
      localStorage.setItem(DATA_KEY, JSON.stringify(this.data));
      this.problem = '';
      return true;
    } catch {
      this.problem = 'Your last change was not saved because storage is full or blocked. Export a backup from Settings now.';
      return false;
    }
  },

  photoIds(d) {
    const ids = new Set();
    const pin = p => p.photo && ids.add(p.photo);
    d.boards.forEach(b => b.pins.forEach(pin));
    d.goals.forEach(g => g.inspiration.forEach(pin));
    d.entries.forEach(e => { e.photos.forEach(x => ids.add(x)); e.inspiration.forEach(pin); });
    return ids;
  },

  // Version 1 kept photos inside the text data. Move each one out, once.
  async upgrade(d) {
    const moved = new Map();
    const move = async value => {
      if (!value) return '';
      if (moved.has(value)) return moved.get(value);
      const blob = fromDataUrl(value);
      const id = blob ? await Photos.add(blob) : '';
      moved.set(value, id);
      return id;
    };
    const pins = async items => { for (const p of list(items)) p.photo = await move(p.photo); };
    for (const b of list(d.boards)) await pins(b.pins);
    for (const g of list(d.goals)) await pins(g.inspiration);
    for (const e of list(d.entries)) {
      const id = await move(e.photo);
      e.photos = id ? [id] : [];
      delete e.photo;
      await pins(e.inspiration);
    }
    return cleanData(d);
  },

  async backup() {
    const photos = {};
    for (const id of this.photoIds(this.data)) {
      const blob = await Photos.get(id);
      if (blob) photos[id] = await toDataUrl(blob);
    }
    return JSON.stringify({ app: 'notepin', version: 2, exported: new Date().toISOString(), data: this.data, photos });
  },
  async readBackup(raw) {
    let file;
    try { file = JSON.parse(raw); } catch { throw Error('This file is not a NotePin backup.'); }
    if (file?.app === 'notepin' && this.parse(JSON.stringify(file.data ?? null))) {
      const photos = Object.entries(file.photos || {}).map(([id, v]) => [id, fromDataUrl(v)]).filter(([, b]) => b);
      return { data: cleanData(file.data), photos };
    }
    const old = this.parse(raw);
    if (!old) throw Error('This file is not a NotePin backup.');
    return { data: null, old, photos: [] };
  },
  async restore(backup, mode) {
    for (const [id, blob] of backup.photos) await Photos.add(blob, id);
    const incoming = backup.data || await this.upgrade(structuredClone(backup.old));
    if (mode === 'replace') { this.data = { ...incoming, welcomed: true }; return this.save(); }
    const d = this.data;
    const merge = (mine, theirs) => { const have = new Set(mine.map(x => x.id)); theirs.forEach(x => { if (!have.has(x.id)) mine.push(x); }); };
    incoming.boards.forEach(b => { const mine = d.boards.find(x => x.id === b.id); if (mine) merge(mine.pins, b.pins); else d.boards.push(b); });
    merge(d.goals, incoming.goals);
    merge(d.entries, incoming.entries);
    merge(d.habits, incoming.habits);
    d.moods = { ...incoming.moods, ...d.moods };
    incoming.follows.forEach(f => { if (!d.follows.some(x => x.path === f.path)) d.follows.push(f); });
    sortEntries(d);
    return this.save();
  }
};

// Shrinks a chosen photo so hundreds of them fit comfortably.
async function preparePhoto(file) {
  if (file.size > 40 * 1024 * 1024) throw Error('Choose a photo smaller than 40 MB.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.82));
    if (!blob) throw Error();
    return blob;
  } catch { throw Error('That photo could not be opened. Try a JPEG or PNG.'); }
  finally { URL.revokeObjectURL(url); }
}

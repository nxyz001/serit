'use strict';
// Kullanıcı kayıtları: şifreli ana dosya + iki yedek. Okunamayan dosyanın üzerine asla yazılmaz.
const fs = require('fs'), path = require('path');
const V = require('./vault');
const MAIN = 'kayit.bin', RECENT = 'kayit.yedek.bin', DAILY = 'kayit.gunluk.bin', LEGACY = 'serit.json';
const RECENT_MS = 10 * 60e3, DAILY_MS = 24 * 3600e3;
const BAD_KEY = new Set(['__proto__', 'constructor', 'prototype']);
const num = (v, d = 0) => Number.isFinite(+v) ? +v : d;
const obj = o => o && typeof o === 'object' && !Array.isArray(o) ? o : {};
const map = (o, f) => { const r = {}; for (const [k, v] of Object.entries(obj(o))) { if (BAD_KEY.has(k)) continue; const x = f(v); if (x !== undefined) r[k] = x; } return r; };
const KINDS = new Set(['opening', 'ending', 'recap']);

const cleanProgress = p => p && typeof p === 'object' ? { t: Math.max(0, num(p.t)), d: Math.max(0, num(p.d)), w: !!p.w, at: num(p.at) } : undefined;
const cleanMarks = l => Array.isArray(l) ? l.map(Number).filter(x => Number.isFinite(x) && x >= 0).sort((a, b) => a - b).slice(0, 2000) : undefined;
const SETTINGS = { skip: v => typeof v === 'boolean', night: v => typeof v === 'boolean', subs: v => typeof v === 'boolean', volume: v => typeof v === 'number' && v >= 0 && v <= 1 };
const okSetting = (k, v) => Object.hasOwn(SETTINGS, k) && SETTINGS[k](v);

function clean(raw) {
  const o = obj(raw), settings = { skip: true, volume: 1, night: false, subs: true };
  for (const [k, v] of Object.entries(obj(o.settings))) if (okSetting(k, v)) settings[k] = v;
  return {
    roots: (Array.isArray(o.roots) ? o.roots : []).filter(r => r && typeof r.path === 'string' && r.path).map(r => ({ path: r.path, type: ['anime', 'series', 'movie'].includes(r.type) ? r.type : 'anime' })),
    settings, progress: map(o.progress, cleanProgress), marks: map(o.marks, cleanMarks),
    titles: map(o.titles, t => typeof t === 'string' ? t : undefined), last: typeof o.last === 'string' ? o.last : null,
    segs: map(o.segs, l => Array.isArray(l) ? l.filter(s => s && KINDS.has(s.kind) && Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start).map(s => ({ start: s.start, end: s.end, kind: s.kind })) : undefined),
    repSig: map(o.repSig, s => typeof s === 'string' ? s : undefined), files: map(o.files, s => typeof s === 'string' ? s : undefined), sealed: !!o.sealed,
  };
}

// Klasör taşınınca kayıt anahtarı değişir. Aynı adlı tek bir sahipsiz kayıt varsa kaldığın yeri ve işaretleri yeni yere kopyala.
// "01.mkv" gibi her dizide olabilecek adlar yanlış eşleşmesin diye dışarıda bırakılır.
function carry(data, live) {
  const name = k => k.slice(k.indexOf('|') + 1), own = new Set(live), count = new Map(); let n = 0;
  for (const k of own) count.set(name(k), (count.get(name(k)) || 0) + 1);
  for (const box of [data.progress, data.marks]) {
    const old = new Map(); for (const k of Object.keys(box)) if (!own.has(k)) old.set(name(k), old.has(name(k)) ? null : k);
    for (const k of own) { const m = name(k), o = old.get(m); if (!o || Object.hasOwn(box, k) || count.get(m) > 1 || !/\p{L}{3}/u.test(m.replace(/\.[^.]+$/, '').replace(/b[öo]l[üu]m|episode|sezon|season/gi, ''))) continue; box[k] = structuredClone(box[o]); n++; }
  }
  return n;
}

class Store {
  constructor(dir, key) { this.dir = dir; this.key = key; this.data = null; this.notice = null; this.frozen = false; this.legacy = false; this.dirty = false; this.failed = false; this.hold = false; }
  p(n) { return path.join(this.dir, n); }
  read(n) { // { data } | { none } | { bad }
    let b, e0; for (let i = 0; i < 4; i++) try { b = fs.readFileSync(this.p(n)); break; } catch (e) { if (e.code === 'ENOENT') return { none: true }; e0 = e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60); }
    if (!b) return { bad: e0 };
    try { const o = JSON.parse(V.open(this.key, n, b).toString('utf8')); if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('biçim'); return { data: clean(o) }; } catch (e) { return { bad: e }; }
  }
  load() {
    const bad = [];
    for (const n of [MAIN, RECENT, DAILY, LEGACY]) {
      const r = this.read(n); if (r.none) continue; if (r.bad) { bad.push(n); continue; }
      this.data = r.data; this.from = n; break;
    }
    // bozuk dosyaları sakla; kenara alınamıyorsa üzerine yazma
    for (const n of bad) try { fs.renameSync(this.p(n), this.p(`bozuk-${Date.now()}-${n}`)); } catch { if (n === MAIN) this.frozen = true; }
    this.legacy = fs.existsSync(this.p(LEGACY));
    if (!this.data) { this.data = clean({}); if (bad.length) this.notice = 'Kayıt dosyan okunamadı ve yedeği de yok. Bozuk dosya silinmedi, kenara alındı. Klasörünü yeniden seç.'; }
    else if (bad.includes(MAIN)) this.notice = 'Kayıt dosyan bozulmuştu, son yedekten açıldı. Son birkaç dakikanın kaydı eksik olabilir.';
    if (this.frozen) this.notice = 'Kayıt dosyana şu an ulaşılamıyor. Zarar görmesin diye bu oturumda kayıt yapılmayacak. Şerit\'i kapatıp yeniden aç.';
    return this.data;
  }
  backup(n, age) {
    let m = 0; try { m = fs.statSync(this.p(n)).mtimeMs; } catch {}
    if (Date.now() - m < age && Date.now() >= m) return;
    if (!this.read(MAIN).data) return; // yalnızca sağlam dosya yedeklenir
    this.write(n, this.read(MAIN).data);
  }
  write(n, data) { V.writeAtomic(this.p(n), V.seal(this.key, n, Buffer.from(JSON.stringify(data)))); }
  flush() { // true: yazıldı
    if (this.frozen) return false; if (this.hold) { this.dirty = true; return true; } // hold: anahtar henüz diske inmedi, bellekte beklet
    try { this.backup(RECENT, RECENT_MS); this.backup(DAILY, DAILY_MS); this.write(MAIN, this.data); this.dirty = false; this.failed = false; return true; }
    catch (e) { this.dirty = true; this.failed = true; return false; }
  }
  // Şifresiz eski kaydı, ancak yenisi diskten doğru okunuyorsa siler.
  dropLegacy() {
    if (!this.legacy || this.frozen || !this.key) return false; const r = this.read(MAIN); if (!r.data) return false;
    try { fs.unlinkSync(this.p(LEGACY)); try { fs.unlinkSync(this.p(LEGACY + '.yeni')); } catch {} this.legacy = false; return true; } catch { return false; }
  }
}
module.exports = { Store, carry, clean, cleanProgress, cleanMarks, okSetting };

'use strict';
const { app, BrowserWindow, ipcMain, dialog, protocol, shell, Menu, session, safeStorage, powerMonitor } = require('electron');
const path = require('path'), fs = require('fs'), fsp = require('fs/promises'), os = require('os'), crypto = require('crypto');
const { Readable } = require('stream');
const { Worker } = require('worker_threads');
const { scanAll, idOf, exists } = require('./lib/library'), { VIDEO_EXT } = require('./lib/parse');
const SUBS = require('./lib/subs'), STREAM = require('./lib/stream'), YEDEK = require('./lib/yedek');
const V = require('./lib/vault'), KEY = require('./lib/key');
const { Store, carry, move, cleanPref, cleanEp, cleanSegs, TYPES, cleanProgress, cleanMarks, okSetting, clean } = require('./lib/store');

// "Birlikte aç" ile gelen video yolları
function videoArgs(l) { return l.filter(a => typeof a === 'string' && !/^-/.test(a) && path.isAbsolute(a) && VIDEO_EXT.has(path.extname(a).toLowerCase())).slice(0, 1); }
// Deneme araçları (F12, ayrı profil, uzaktan denetim) yalnızca geliştirirken açık; yayın paketinde kapalı.
const TEST = !app.isPackaged || require('./package.json').seritTest === true;
if (!TEST) {
  const ALLOW = /^--(updated|force-run|disable-gpu|force-device-scale-factor=[\d.]+)$/;
  if (process.argv.slice(1).some(a => /^(-|\/)/.test(a) && !ALLOW.test(a))) { app.relaunch({ args: videoArgs(process.argv.slice(1)) }); app.exit(0); }
}
if (TEST && process.env.SERIT_USERDATA) app.setPath('userData', process.env.SERIT_USERDATA);
protocol.registerSchemesAsPrivileged([{ scheme: 'serit', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
const FIRST = app.requestSingleInstanceLock(); if (!FIRST) app.quit(); else KEY.repairOs(app.getPath('userData'));

const FFMPEG = app.isPackaged ? path.join(process.resourcesPath, 'bin', 'ffmpeg.exe') : path.join(__dirname, 'bin', 'ffmpeg.exe');
const VERSION = 4; // lib/analyze.js ile aynı
let win, DIR, STORE, K = null, rec = null, data, notice = null, items = [], scanning = false, again = false;
const byId = new Map(), keys = new Set(), sha = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);

/* ---------- kayıt ---------- */
function loadStore() {
  const dir = app.getPath('userData'), k = KEY.loadKey(dir, safeStorage); K = k.key; rec = k.rec || null;
  STORE = new Store(dir, K); STORE.hold = !!rec; data = STORE.load(); notice = STORE.notice;
  if (k.lost && !notice) notice = 'Bu bilgisayarın kayıt anahtarı açılamadı. Eski kayıtların silinmedi ama okunamıyor.';
  if (k.off && !notice) notice = 'Windows şifrelemesi kullanılamıyor. Kayıtların bu oturumda şifresiz tutuluyor.';
  if (STORE.legacy && K) data.sealed = false;
  STORE.flush();
}
let saveT = null;
function save(now) {
  clearTimeout(saveT);
  const w = () => {
    const was = STORE.failed; if (STORE.flush()) { if (was) { notice = null; push(); } return; }
    if (!STORE.frozen) { if (!was) { notice = 'Kayıtlar diske yazılamıyor. Diskte yer kaldığından emin ol; Şerit yeniden deneyecek.'; push(); } if (!now) saveT = setTimeout(w, 15000); }
  };
  if (now) w(); else saveT = setTimeout(w, 400);
}
// Anahtar zinciri diske tam inmeden şifresiz eski dosyalara dokunma: güç kesilirse kayıt okunamaz kalırdı.
let settled = false;
async function settle() {
  if (settled || !K || !KEY.rememberOs(app.getPath('userData'), rec)) return false; settled = true;
  if (rec) { rec = null; STORE.hold = false; STORE.flush(); }
  if (STORE.legacy && STORE.flush()) STORE.dropLegacy();
  if (!data.sealed) try { const { left } = await run({ type: 'seal' }); if (!left) { data.sealed = true; save(); } } catch (e) { console.error('şifreleme', e); }
  return true;
}

/* ---------- kütüphane ---------- */
const send = (c, p) => { if (win && !win.isDestroyed()) win.webContents.send(c, p); };
let pushT = null; const push = () => { clearTimeout(pushT); pushT = setTimeout(() => send('state', state()), 60); };
const metaOf = new Map();
function readMeta(id) {
  if (metaOf.has(id)) return metaOf.get(id);
  let m = null; try { m = JSON.parse(V.get(K, DIR, id + '.json', data.sealed)); if (m.v !== VERSION || !(m.duration > 0) || !(m.n > 0) || !Array.isArray(m.scenes)) m = null; } catch {}
  metaOf.set(id, m); return m;
}
// Okunamayan çözümleme dosyası: sil, yeniden çıkar.
function broken(id) { if (active.has(id) || !byId.has(id)) return; dropAnalysis([id]); push(); pump(); }
function dropAnalysis(ids) {
  const S = new Set(ids); if (!S.size) return;
  let L = []; try { L = fs.readdirSync(DIR); } catch {}
  for (const f of L) { const m = /^([0-9a-f]{16})[._]/.exec(f); if (m && S.has(m[1])) try { fs.unlinkSync(path.join(DIR, f)); } catch {} }
  for (const id of S) { metaOf.delete(id); delete data.segs[id]; delete data.files[id]; delete data.prints[id]; }
  for (const [k, sig] of Object.entries(data.repSig)) if (sig.split(',').some(x => S.has(x))) { delete data.repSig[k]; const it = items.find(i => i.id === k); if (it) it.repSig = null; }
  save();
}
// Taşınan ya da adı değişen video: boyutu ve tarihi aynıysa çözümlemesini yeniden çıkarma, yeni kimliğine geçir.
const idFor = (p, e) => sha(p.toLowerCase() + '|' + e.size + '|' + Math.round(e.mtime)), printOf = e => e.size + '|' + Math.round(e.mtime);
async function follow() {
  const live = new Set(items.flatMap(it => it.episodes.map(e => e.id))), old = new Map(), want = new Map(); let L = null, n = 0;
  for (const [id, p] of Object.entries(data.prints)) if (!live.has(id)) old.set(p, old.has(p) ? null : id);
  for (const m of moved) for (const it of items) if (!it.single && it.root === m.to.path) for (const e of it.episodes) { const id = idFor(path.join(m.from.path, path.relative(m.to.path, e.path)), e); if (!live.has(id)) old.set(printOf(e), id); } // 1.0'dan kalan, izi olmayan kayıtlar
  for (const it of items) for (const e of it.episodes) if (old.get(printOf(e)) && !readMeta(e.id)) want.set(printOf(e), want.has(printOf(e)) ? null : e.id);
  for (const [p, id] of want) {
    const was = old.get(p); if (!id || !was || active.has(was) || active.has(id)) continue; if (!L) try { L = await fsp.readdir(DIR); } catch { return; }
    try { // .json en son: yarıda kalırsa hazır sayılmasın
      if (!L.includes(was + '.json')) continue;
      for (const f of L.filter(f => f.startsWith(was) && /^[._]/.test(f.slice(16))).sort((a, b) => a.endsWith('.json') - b.endsWith('.json'))) { const to = id + f.slice(16); V.put(K, DIR, to, V.open(K, f, await fsp.readFile(path.join(DIR, f)), data.sealed)); await fsp.unlink(path.join(DIR, f)); }
      if (data.segs[was]) data.segs[id] = data.segs[was]; for (const [k, s] of Object.entries(data.repSig)) data.repSig[k] = s.replace(was, id); for (const b of [data.segs, data.files, data.prints]) delete b[was]; metaOf.delete(was); metaOf.delete(id); n++;
    } catch (e) { console.error('çözümleme taşınamadı', e.message); }
  }
  if (n) save(); return n;
}
// Artık olmayan videoların küçük resimleri diskte kalmasın. Eksik okunan ya da takılı olmayan klasöre dokunma.
function tidy(status) {
  const live = new Map(); for (const it of items) for (const e of it.episodes) live.set(e.id, it.root);
  const roots = new Set(data.roots.map(r => r.path)), full = r => status[r] && [...live.values()].includes(r);
  let fresh = false; for (const [id, r] of live) if (data.files[id] !== r) { data.files[id] = r; fresh = true; } for (const it of items) for (const e of it.episodes) if (data.prints[e.id] !== printOf(e)) { data.prints[e.id] = printOf(e); fresh = true; } if (fresh) save();
  const gone = Object.entries(data.files).filter(([id, r]) => !live.has(id) && (!roots.has(r) || full(r))).map(x => x[0]);
  if (data.roots.length && data.roots.every(r => full(r.path))) { let L = []; try { L = fs.readdirSync(DIR); } catch {} for (const f of L) { const m = /^([0-9a-f]{16})[._]/.exec(f); if (m && !live.has(m[1]) && !gone.includes(m[1])) gone.push(m[1]); } }
  dropAnalysis(gone.filter(id => !active.has(id)));
}
function state() {
  return {
    scanning, notice, sys: app.getLocale(), open: pending, secret, queue: queue(), roots: data.roots.map(r => ({ ...r, ok: rootOk.get(r.path) !== false })), settings: data.settings, last: data.last,
    series: items.map(it => ({
      id: it.id, type: it.type, year: it.year, pref: data.prefs[it.id] || null, single: !!it.single, added: it.addedAt, renamed: !!data.fix.title[it.id],
      title: data.fix.title[it.id] || (/^[A-Z0-9 !:'-]+$/.test(data.titles[it.id] || '') ? null : data.titles[it.id]) || it.title,
      eps: it.episodes.map(e => { const m = readMeta(e.id); return { id: e.id, key: e.key, n: e.episode, season: e.season, name: e.name.replace(/\.[^.]+$/, ''), meta: m, status: m ? 'ready' : errors.has(e.id) ? 'error' : active.has(e.id) ? 'work' : 'wait', progress: data.progress[e.key] || null, marks: data.marks[e.key] || [], fixed: !!data.fix.segs[e.key], segs: data.fix.segs[e.key] || data.segs[e.id] || [] }; }),
    })),
  };
}
/* ---------- klasörler ---------- */
const rootOk = new Map(); let moved = [], extra = [], pending = null, openN = 0, secret = false;
// Harici disk ya da ağ klasörü çıkıp takılınca kendiliğinden fark et
async function checkRoots() { let ch = false; for (const r of [...data.roots]) { const ok = await exists(r.path); if (rootOk.get(r.path) !== ok) { if (rootOk.has(r.path)) ch = true; rootOk.set(r.path, ok); } } return ch; }
function changeRoot(from, to) { const r = data.roots.find(x => x.path === from); if (!r) return; const old = { ...r }, rel = p => path.relative(from, p).toLowerCase(), snap = items.filter(it => !it.single && it.root === from).map(it => ({ id: it.id, eps: it.episodes.map(e => [rel(e.path), e.key]) })); Object.assign(r, to); data.roots = data.roots.filter((x, i, L) => L.findIndex(y => y.path === x.path) === i); moved.push({ from: old, to: { ...r }, snap }); save(); watch(); rescan(); }
// Kütüphanede olmayan tek video: listeye geçici eklenir
async function openFile(p) {
  p = path.resolve(p); let st; try { st = await fsp.stat(p); } catch { return; } if (!st.isFile()) return;
  while (scanning) await new Promise(r => setTimeout(r, 100));
  const find = () => { for (const it of items) { const e = it.episodes.find(x => x.path.toLowerCase() === p.toLowerCase()); if (e) return [it, e]; } }; let f = find();
  if (!f) { const name = path.basename(p), id = idOf('tek', path.dirname(p), name); extra = [...extra.filter(x => x.id !== id), { id, gk: name, kind: 'movie', type: 'movie', single: true, root: path.dirname(p), title: name.replace(/\.[^.]+$/, ''), year: null, addedAt: st.mtimeMs, episodes: [{ path: p, name, size: st.size, mtime: st.mtimeMs, season: 1, episode: null, subs: await sideSubs(p), key: id + '|' + name }] }]; await rescan(); f = find(); }
  if (f) { pending = { n: ++openN, s: f[0].id, e: f[1].id }; push(); }
}
async function sideSubs(p) { const b = path.basename(p, path.extname(p)).toLowerCase(), d = path.dirname(p); try { return (await fsp.readdir(d)).filter(n => /\.(srt|vtt|ass|ssa)$/i.test(n) && n.toLowerCase().startsWith(b)).slice(0, 20).map(n => ({ path: path.join(d, n), name: n, lang: /(^|[._\s-])(tr|tur|turkish|türkçe)([._\s-]|$)/i.test(n) ? 'TR' : '' })); } catch { return []; } }

// Bir klasörün yeni yeri belli olunca, onunla birlikte taşınmış diğer kayıp klasörleri de bul
async function together(from, to) {
  let a = path.resolve(from).split(path.sep), b = path.resolve(to).split(path.sep); while (a.length > 1 && b.length > 1 && a.at(-1).toLowerCase() === b.at(-1).toLowerCase()) { a = a.slice(0, -1); b = b.slice(0, -1); }
  const pa = a.join(path.sep) + path.sep, pb = b.join(path.sep) + path.sep; for (const r of [...data.roots]) if (r.path !== to && rootOk.get(r.path) === false && r.path.toLowerCase().startsWith(pa.toLowerCase())) { const n = path.join(pb, r.path.slice(pa.length)); if (await exists(n)) changeRoot(r.path, { path: n }); }
}
// Klasör görünürken değiştiyse dosya yoluna göre, görünmezken değiştiyse adına göre eşle
function pairs(m) {
  const now = items.filter(it => !it.single && it.root === m.to.path); if (!m.snap.length) return [now.flatMap(it => it.episodes.map(e => [idOf(m.from.type, m.from.path, it.gk) + '|' + e.name, e.key])), now.map(it => [idOf(m.from.type, m.from.path, it.gk), it.id])];
  const at = new Map(now.flatMap(it => it.episodes.map(e => [path.relative(m.to.path, e.path).toLowerCase(), [e.key, it.id]]))), eps = [], series = [];
  for (const s of m.snap) { const to = new Set(); for (const [rel, key] of s.eps) { const x = at.get(rel); if (x) { eps.push([key, x[0]]); to.add(x[1]); } } if (to.size === 1 && !(m.from.type !== 'movie' && m.to.type === 'movie')) series.push([s.id, [...to][0]]); } return [eps, series];
}
async function rescan() {
  if (scanning) { again = true; return; }
  scanning = true; push();
  try {
    await checkRoots(); const r = await scanAll(data.roots); const seen = new Set();
    items = [];
    for (const it of [...r.items, ...extra]) {
      if (data.fix.type[it.id]) it.type = data.fix.type[it.id]; let re = false; for (const e of it.episodes) { const f = data.fix.ep[e.key]; if (f) { if (f.n != null) e.episode = f.n; if (f.season != null) e.season = f.season; re = true; } }
      if (re) it.episodes.sort((a, b) => (a.season === 0) - (b.season === 0) || a.season - b.season || (a.episode ?? 1e9) - (b.episode ?? 1e9));
      it.episodes = it.episodes.filter(e => { const k = e.path.toLowerCase(); if (seen.has(k)) return false; seen.add(k); e.id = idFor(e.path, e); byId.set(e.id, e); keys.add(e.key); return true; });
      if (it.episodes.length) items.push(it);
    }
    items.sort((a, b) => b.addedAt - a.addedAt); await follow(); tidy(r.status);
    if (moved.length) { const left = []; let n = 0; for (const m of moved) { if (!r.status[m.to.path]) { left.push(m); continue; } n += move(data, ...pairs(m)); } moved = left; if (n) { save(); again = true; } }
    if (carry(data, items.flatMap(it => it.episodes.map(e => e.key)))) save();
  } catch (e) { console.error(e); }
  scanning = false; push();
  if (again) { again = false; return rescan(); }
  pump(); for (const it of items) maybeRepeats(it);
}
const watchers = []; let watchT = null;
function watch() {
  while (watchers.length) watchers.pop().close();
  for (const r of data.roots) try { const w = fs.watch(r.path, { recursive: true }, () => { clearTimeout(watchT); watchT = setTimeout(rescan, 3000); }); w.on('error', () => {}); watchers.push(w); } catch {}
}

/* ---------- analiz kuyruğu ---------- */
const active = new Map(), errors = new Map(), pool = []; let jobN = 0; const jobs = new Map();
function worker() {
  let w = pool.find(x => !x.busy); if (w) return w;
  w = { busy: false, t: new Worker(path.join(__dirname, 'lib', 'worker.js'), { workerData: { ffmpeg: FFMPEG, dir: DIR, key: K } }) };
  const dead = e => { // işçi çökerse işi beklemede bırakma
    const i = pool.indexOf(w); if (i >= 0) pool.splice(i, 1);
    for (const [n, j] of jobs) if (j.w === w) { jobs.delete(n); j.no(e instanceof Error ? e : new Error('Çözümleme durdu')); }
  };
  w.t.on('message', m => {
    if (m.type === 'chunk') return send('chunk', m);
    const j = jobs.get(m.job); if (!j) return; jobs.delete(m.job); w.busy = false;
    m.type === 'done' ? j.ok(m) : j.no(new Error(m.error));
  });
  w.t.on('error', dead); w.t.on('exit', dead);
  pool.push(w); return w;
}
const run = msg => new Promise((ok, no) => { const w = worker(); w.busy = true; const job = ++jobN; jobs.set(job, { ok, no, w }); w.t.postMessage({ ...msg, job }); });
const LANES = os.cpus().length >= 12 ? 2 : 1;
let focusSeries = null, focusEp = null, paused = false, took = 0, tookN = 0;
const onBattery = () => { try { return powerMonitor.isOnBatteryPower(); } catch { return false; } };
function queue() { let left = 0, total = 0; for (const it of items) for (const e of it.episodes) { total++; if (!readMeta(e.id) && !errors.has(e.id)) left++; } const saver = data.settings.battery && onBattery(); return { left, total, saver, eta: tookN ? Math.round(took / tookN * left / LANES) : 0 }; }
async function pump() {
  const saver = data.settings.battery && onBattery(); if (paused || !data.settings.analyze || active.size >= (saver ? 1 : LANES)) return;
  const order = [...items].sort((a, b) => (b.id === focusSeries) - (a.id === focusSeries));
  let ep = null;
  const want = byId.get(focusEp); if (want && !readMeta(want.id) && !active.has(want.id) && !errors.has(want.id)) ep = want;
  if (!ep && !saver) for (const it of order) { // pilde yalnızca bakılan bölüm
    ep = it.episodes.find(e => !readMeta(e.id) && !active.has(e.id) && !errors.has(e.id)); if (ep) break; }
  if (!ep) return;
  active.set(ep.id, true); push(); pump();
  // indirme sürüyorsa bekle: boyut değişiyorsa sonra tekrar tara
  try {
    const a = (await fsp.stat(ep.path)).size;
    if (Date.now() - ep.mtime < 60000) { await new Promise(r => setTimeout(r, 4000)); if ((await fsp.stat(ep.path)).size !== a) { active.delete(ep.id); setTimeout(rescan, 15000); return; } }
    const t0 = Date.now(); await run({ type: 'analyze', id: ep.id, file: ep.path }); metaOf.delete(ep.id); took += (Date.now() - t0) / 1000; tookN++;
  } catch (e) { if (!fs.existsSync(ep.path)) { active.delete(ep.id); setTimeout(rescan, 2000); return; } errors.set(ep.id, e.message); } // disk çıkarıldıysa dosya suçlu değil
  active.delete(ep.id); push(); pump();
  const it = items.find(i => i.episodes.some(e => e.id === ep.id)); if (it) maybeRepeats(it);
}
const repBusy = new Set();
async function maybeRepeats(it) {
  if (it.type === 'movie' || repBusy.has(it.id)) return;
  const eps = it.episodes.filter(e => readMeta(e.id) && e.season !== 0); const sig = eps.map(e => e.id).join();
  if (eps.length < 2 || it.repSig === sig || data.repSig[it.id] === sig) return;
  repBusy.add(it.id);
  try {
    for (const season of new Set(eps.map(e => e.season))) {
      const list = eps.filter(e => e.season === season); if (list.length < 2) continue;
      const { segs, bad } = await run({ type: 'repeats', strict: data.sealed, live: [...byId.keys()], eps: list.map(e => ({ id: e.id, duration: readMeta(e.id).duration })) });
      if (bad) { repBusy.delete(it.id); bad.forEach(broken); return; }
      Object.assign(data.segs, segs);
    }
    it.repSig = sig; data.repSig[it.id] = sig; save(); push();
  } catch (e) { it.repSig = sig; console.error('tekrar', e); }
  repBusy.delete(it.id); maybeRepeats(it);
}

/* ---------- serit:// ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.bin': 'application/octet-stream', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mkv': 'video/x-matroska', '.webm': 'video/webm', '.mov': 'video/quicktime' };
async function serve(fp, req, cache = 'no-store') {
  let st; try { st = await fsp.stat(fp); } catch { return new Response('', { status: 404 }); }
  const h = { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': cache };
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  if (!m) return new Response(Readable.toWeb(fs.createReadStream(fp)), { headers: { ...h, 'Content-Length': String(st.size) } });
  let a = m[1] ? +m[1] : Math.max(0, st.size - +m[2]), b = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
  if (a > b) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + st.size } });
  return new Response(Readable.toWeb(fs.createReadStream(fp, { start: a, end: b })), { status: 206, headers: { ...h, 'Content-Length': String(b - a + 1), 'Content-Range': `bytes ${a}-${b}/${st.size}` } });
}
const UI = new Set(['index.html', 'style.css', 'app.js', 'player.js', 'scene.js', 'dil.js', 'en.js', 'akis.js', 'altyazi.js', 'pencere.js']);
const trackOf = new Map();
function tracks(id) { if (!trackOf.has(id)) { if (trackOf.size > 200) trackOf.clear(); trackOf.set(id, STREAM.info(FFMPEG, byId.get(id).path)); } return trackOf.get(id); }
async function handle(req) {
  const no = c => new Response('', { status: c }); let u, p;
  try { u = new URL(req.url); p = decodeURIComponent(u.pathname).split('/').filter(Boolean); } catch { return no(400); }
  if (u.host !== 'app' || req.method !== 'GET') return no(403);
  if (p[0] === 'ui' && UI.has(p[1])) return serve(path.join(__dirname, 'ui', p[1]), req);
  const m = p[0] === 'data' && /^([0-9a-f]{16})(_\d+)?\.(bin|jpg)$/.exec(p[1] || '');
  if (m) try {
    const b = V.open(K, p[1], await fsp.readFile(path.join(DIR, p[1])), data.sealed), meta = readMeta(m[1]);
    if (m[3] === 'bin' ? !meta || b.length !== meta.n * (meta.rows * 3 + 1) : b.length < 100 || b.readUInt16BE(0) !== 0xffd8) throw new Error('içerik bozuk');
    return new Response(b, { headers: { 'Content-Type': MIME['.' + m[3]], 'Cache-Control': 'no-store' } });
  } catch (e) { broken(m[1]); return no(404); }
  if (p[0] === 'akis' && byId.has(p[1])) {
    const q = k => { const n = Number(u.searchParams.get(k)); return Number.isFinite(n) ? n : 0; }, f = await tracks(p[1]).catch(() => null); if (!f || !f.video) return no(404);
    const s = q('s') | 0, ch = STREAM.open(FFMPEG, byId.get(p[1]).path, f, { t: Math.max(0, Math.min(q('t'), 864e2)), a: Math.max(0, Math.min(q('a') | 0, 99)), sub: f.subs[s] && s >= 0 && f.subs[s].kind === 'image' ? s : -1, lv: q('l') === 2 ? 2 : 1 });
    if (req.signal) req.signal.addEventListener('abort', () => ch.stdout.destroy()); return new Response(Readable.toWeb(ch.stdout), { headers: { 'Content-Type': 'video/mp4', 'Cache-Control': 'no-store' } });
  }
  if (p[0] === 'media' && byId.has(p[1])) return serve(byId.get(p[1]).path, req);
  return no(404);
}

/* ---------- pencere ---------- */
const ask = async (save, o) => { const f = TEST && process.env.SERIT_SEC; if (f) { const p = fs.readFileSync(f, 'utf8').trim(); return { canceled: !p, filePath: p, filePaths: [p] }; } return save ? dialog.showSaveDialog(win, o) : dialog.showOpenDialog(win, o); }; // denemede pencere yerine dosyadaki yol
const L = (tr, en) => { const l = data.settings.lang; return (l === 'auto' ? /^tr/i.test(app.getLocale()) : l === 'tr') ? tr : en; };
let crashes = 0;
function create() {
  win = new BrowserWindow({
    width: 1440, height: 860, minWidth: 980, minHeight: 620, show: false, backgroundColor: '#d3dadd', title: 'Şerit', icon: path.join(__dirname, 'build', 'icon.png'),
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#16202b', height: 40 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, devTools: TEST, additionalArguments: TEST ? ['--serit-deneme'] : [], backgroundThrottling: !(TEST && process.env.SERIT_USERDATA) },
  });
  Menu.setApplicationMenu(null);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, u) => { if (u !== 'serit://app/ui/index.html') e.preventDefault(); });
  win.webContents.on('will-attach-webview', e => e.preventDefault());
  win.webContents.on('render-process-gone', (e, d) => { if (d.reason !== 'clean-exit' && ++crashes <= 3) win.loadURL('serit://app/ui/index.html'); });
  if (TEST) win.webContents.on('before-input-event', (e, i) => { if (i.key === 'F12' && i.type === 'keyDown') win.webContents.toggleDevTools(); });
  win.once('ready-to-show', () => { if (!(TEST && process.env.SERIT_USERDATA)) win.maximize(); win.show(); });
  win.on('enter-full-screen', () => send('full', true)); win.on('leave-full-screen', () => send('full', false));
  win.loadURL('serit://app/ui/index.html');
}
app.on('second-instance', (e, argv) => { const f = videoArgs(argv.slice(1)); if (f[0] && data) openFile(f[0]); if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(async () => {
  if (!FIRST) return;
  // Uygulama internete hiç çıkmaz; arayüzden gelen her izin isteği reddedilir.
  const ses = session.defaultSession; ses.setPermissionRequestHandler((w, p, cb) => cb(false)); ses.setPermissionCheckHandler(() => false);
  ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(serit|blob|data|devtools|chrome-extension):/.test(d.url) }));
  ses.on('will-download', e => e.preventDefault());
  app.setAppUserModelId('local.serit.app');
  DIR = path.join(app.getPath('userData'), 'analiz'); fs.mkdirSync(DIR, { recursive: true });
  loadStore(); protocol.handle('serit', handle);
  const on = (n, f) => ipcMain.handle(n, (e, ...a) => { const s = e.senderFrame; if (!win || !s || s !== win.webContents.mainFrame || !s.url.startsWith('serit://app/ui/')) throw new Error('izin yok'); return f(...a); });
  on('state', state);
  on('pick', async () => {
    const r = await ask(false, { title: L('Video klasörünü seç', 'Choose your video folder'), properties: ['openDirectory'] });
    if (r.canceled) return false;
    const p = r.filePaths[0]; if (!data.roots.some(x => x.path === p)) data.roots.push({ path: p, type: /film|movie/i.test(path.basename(p)) ? 'movie' : 'anime' });
    save(); watch(); rescan(); return true;
  });
  on('drop-root', p => { data.roots = data.roots.filter(r => r.path !== p); save(); watch(); rescan(); });
  on('root-move', async p => { if (!data.roots.some(r => r.path === p)) return false; const r = await ask(false, { title: L('Klasörün yeni yerini göster', 'Show where the folder is now'), properties: ['openDirectory'] }); if (r.canceled) return false; const to = path.resolve(r.filePaths[0]); changeRoot(p, { path: to }); await together(p, to); return true; });
  on('root-type', (p, type) => { if (TYPES.includes(type)) changeRoot(p, { type }); });
  on('set', (k, v) => { if (okSetting(k, v)) { data.settings[k] = v; save(); push(); if (k === 'analyze' || k === 'battery') pump(); } });
  on('pref', (id, p) => { if (items.some(i => i.id === id)) { data.prefs[id] = cleanPref(p); save(); push(); } });
  on('segs', (key, l) => { if (!keys.has(key)) return; const s = l && cleanSegs(l); if (s) data.fix.segs[key] = s; else delete data.fix.segs[key]; save(); push(); });
  on('fix-series', (id, o) => { if (!items.some(i => i.id === id) || !o) return; if ('title' in o) { const s = String(o.title || '').trim().slice(0, 200); if (s) data.fix.title[id] = s; else delete data.fix.title[id]; } if (TYPES.includes(o.type)) data.fix.type[id] = o.type; save(); rescan(); });
  on('fix-ep', (key, o) => { if (!keys.has(key)) return; const f = cleanEp({ ...data.fix.ep[key], ...o }); if (f) data.fix.ep[key] = f; else delete data.fix.ep[key]; save(); rescan(); });
  on('watched', (l, yes) => { for (const k of Array.isArray(l) ? l : []) if (keys.has(k)) data.progress[k] = cleanProgress({ ...data.progress[k], ...(yes ? {} : { t: 0 }), w: !!yes, at: yes ? Date.now() : 0 }); save(); push(); });
  on('secret', v => { secret = !!v; push(); });
  on('opened', n => { if (pending && pending.n === n) pending = null; });
  on('export', async pw => {
    const r = await ask(true, { title: L('Kayıtları yedekle', 'Back up records'), defaultPath: path.join(app.getPath('documents'), 'Serit-yedek-' + new Date().toISOString().slice(0, 10) + '.serit'), filters: [{ name: 'Şerit', extensions: ['serit'] }] }); if (r.canceled || !r.filePath) return null;
    await fsp.writeFile(r.filePath, await YEDEK.pack(data, String(pw || ''))); return path.basename(r.filePath);
  });
  let picked = null;
  on('import', async pw => {
    if (pw == null) { const r = await ask(false, { title: L('Yedek dosyasını seç', 'Choose a backup file'), properties: ['openFile'], filters: [{ name: 'Şerit', extensions: ['serit'] }] }); if (r.canceled) return { cancel: true }; if ((await fsp.stat(r.filePaths[0])).size > 50e6) return { error: 'bad' }; picked = await fsp.readFile(r.filePaths[0]); }
    if (!picked) return { cancel: true }; const r = await YEDEK.unpack(picked, pw); if (r.need || r.error) return { need: r.need, error: r.error }; picked = null;
    STORE.write('kayit.geri-oncesi.bin', data); const n = clean(r.data); for (const k of ['segs', 'files', 'prints', 'repSig', 'sealed']) n[k] = data[k]; STORE.data = data = n; save(true); watch(); rescan(); return { ok: Object.keys(n.progress).length };
  });
  on('forget', () => { data.progress = {}; data.last = null; save(true); for (const f of ['kayit.yedek.bin', 'kayit.gunluk.bin', 'kayit.geri-oncesi.bin']) try { fs.unlinkSync(STORE.p(f)); } catch {} push(); });
  on('wipe', async () => { // her şeyi sil ve sıfırdan başla
    wiping = true; clearTimeout(saveT); STORE.frozen = true; paused = true; STREAM.stop(); await Promise.all(pool.map(w => { w.t.postMessage({ type: 'stop' }); return new Promise(r => setTimeout(() => w.t.terminate().then(r, r), 400)); }));
    const dir = app.getPath('userData'); for (const f of fs.readdirSync(dir)) if (/^(kayit\.|bozuk-|acilamayan-|anahtar\.|serit\.json)/.test(f)) try { fs.unlinkSync(path.join(dir, f)); } catch {}
    try { fs.rmSync(DIR, { recursive: true, force: true, maxRetries: 5 }); } catch {} await Promise.race([Promise.all([session.defaultSession.clearStorageData(), session.defaultSession.clearCache()]).catch(() => {}), new Promise(r => setTimeout(r, 1500))]);
    app.relaunch({ args: app.isPackaged ? [] : [__dirname] }); app.exit(0);
  });
  on('about', () => ({ version: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome, os: os.version() + ' ' + os.release(), ram: Math.round(os.totalmem() / 2 ** 30), gpu: app.getGPUFeatureStatus(), series: items.length, eps: byId.size, errors: [...new Set(errors.values())].slice(0, 5).map(x => String(x).replace(/[A-Z]:\\[^\n]*|\\\\[^\n]*/gi, '…').slice(0, 200)) }));
  on('license', k => { const f = { ffmpeg: path.join(path.dirname(FFMPEG), 'FFMPEG.txt'), lgpl: path.join(path.dirname(FFMPEG), 'LGPL-3.0.txt'), chromium: path.join(path.dirname(process.execPath), 'LICENSES.chromium.html') }[k]; if (f) shell.openPath(f); });
  on('focus', (id, ep) => { id = String(id); ep = String(ep); focusSeries = id; focusEp = ep; if (data.last !== id) { data.last = id; if (!secret) save(); } pump(); });
  on('progress', (key, p) => { if (!keys.has(key) || !p || secret) return; data.progress[key] = cleanProgress({ ...p, at: Date.now() }); save(); push(); });
  on('marks', (key, l) => { if (!keys.has(key)) return; data.marks[key] = cleanMarks(l) || []; save(); push(); });
  on('tracks', async id => { if (!byId.has(id)) return null; const f = await tracks(id); return { video: f.video, duration: f.duration, copy: !!f.video && STREAM.level({ ...f, box: false }, 0) === 1, audio: f.audio, levels: f.audio.length ? f.audio.map(a => STREAM.level(f, a.i)) : [STREAM.level(f, 0)], subs: SUBS.list(byId.get(id), f) }; });
  on('sub', (id, s) => byId.has(id) ? SUBS.load(FFMPEG, byId.get(id), String(s)) : []);
  on('external', id => { if (byId.has(id)) shell.openPath(byId.get(id).path); });
  on('retry', id => { errors.delete(id); push(); pump(); });
  on('playing', v => { paused = !!v; if (!v) STREAM.stop(); pump(); }); // izlerken yeni analiz başlatma
  on('notice-ok', () => { notice = null; push(); });
  on('full', v => { win.setFullScreen(!!v); });
  on('lights', on => { try { win.setTitleBarOverlay({ color: '#00000000', symbolColor: on ? '#16202b' : '#ffffff', height: 40 }); } catch {} });
  on('shot', async (name, buf) => {
    buf = Buffer.from(buf); if (buf.length > 200e6 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error('resim değil');
    const d = path.join(app.getPath('pictures'), 'Şerit'); await fsp.mkdir(d, { recursive: true });
    const f = path.join(d, String(name).replace(/[\\/:*?"<>|\x00-\x1f]/g, '.').slice(0, 150) + '.png'); await fsp.writeFile(f, buf); return f;
  });
  on('reveal', f => { f = path.resolve(String(f)); if (path.dirname(f) === path.join(app.getPath('pictures'), 'Şerit') && /\.png$/i.test(f)) shell.showItemInFolder(f); });
  create(); watch(); rescan(); const f0 = videoArgs(process.argv.slice(1)); if (f0[0]) openFile(f0[0]);
  setInterval(async () => { if (!scanning && await checkRoots()) { watch(); rescan(); } }, 10000);
  for (const n of ['on-battery', 'on-ac']) powerMonitor.on(n, () => { push(); pump(); });
  const t = setInterval(async () => { if (await settle() || settled || !K) clearInterval(t); }, 1000);
});
let wiping = false;
app.on('before-quit', () => { STREAM.stop(); if (STORE && !wiping) { if (STORE.hold) { KEY.rememberOs(app.getPath('userData'), rec, true); STORE.hold = false; } save(true); } for (const w of pool) w.t.postMessage({ type: 'stop' }); });
app.on('window-all-closed', () => app.quit());

'use strict';
const { app, BrowserWindow, ipcMain, dialog, protocol, shell, Menu, session, safeStorage } = require('electron');
const path = require('path'), fs = require('fs'), fsp = require('fs/promises'), os = require('os'), crypto = require('crypto');
const { Readable } = require('stream');
const { Worker } = require('worker_threads');
const { scanAll } = require('./lib/library');
const SUBS = require('./lib/subs');
const V = require('./lib/vault'), KEY = require('./lib/key');
const { Store, carry, cleanProgress, cleanMarks, okSetting } = require('./lib/store');

// Deneme araçları (F12, ayrı profil, uzaktan denetim) yalnızca geliştirirken açık; yayın paketinde kapalı.
const TEST = !app.isPackaged || require('./package.json').seritTest === true;
if (!TEST) {
  const ALLOW = /^--(updated|force-run|disable-gpu|force-device-scale-factor=[\d.]+)$/;
  if (process.argv.slice(1).some(a => /^(-|\/)/.test(a) && !ALLOW.test(a))) { app.relaunch({ args: [] }); app.exit(0); }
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
  for (const id of S) { metaOf.delete(id); delete data.segs[id]; delete data.files[id]; }
  for (const [k, sig] of Object.entries(data.repSig)) if (sig.split(',').some(x => S.has(x))) { delete data.repSig[k]; const it = items.find(i => i.id === k); if (it) it.repSig = null; }
  save();
}
// Artık olmayan videoların küçük resimleri diskte kalmasın. Eksik okunan ya da takılı olmayan klasöre dokunma.
function tidy(status) {
  const live = new Map(); for (const it of items) for (const e of it.episodes) live.set(e.id, it.root);
  const roots = new Set(data.roots.map(r => r.path)), full = r => status[r] && [...live.values()].includes(r);
  let fresh = false; for (const [id, r] of live) if (data.files[id] !== r) { data.files[id] = r; fresh = true; } if (fresh) save();
  const gone = Object.entries(data.files).filter(([id, r]) => !live.has(id) && (!roots.has(r) || full(r))).map(x => x[0]);
  if (data.roots.length && data.roots.every(r => full(r.path))) { let L = []; try { L = fs.readdirSync(DIR); } catch {} for (const f of L) { const m = /^([0-9a-f]{16})[._]/.exec(f); if (m && !live.has(m[1]) && !gone.includes(m[1])) gone.push(m[1]); } }
  dropAnalysis(gone.filter(id => !active.has(id)));
}
function state() {
  return {
    scanning, notice, roots: data.roots, settings: data.settings, last: data.last,
    series: items.map(it => ({
      id: it.id, type: it.type, year: it.year,
      title: (/^[A-Z0-9 !:'-]+$/.test(data.titles[it.id] || '') ? null : data.titles[it.id]) || it.title,
      eps: it.episodes.map(e => { const m = readMeta(e.id); return { id: e.id, key: e.key, n: e.episode, season: e.season, name: e.name.replace(/\.[^.]+$/, ''), meta: m, status: m ? 'ready' : errors.has(e.id) ? 'error' : active.has(e.id) ? 'work' : 'wait', progress: data.progress[e.key] || null, marks: data.marks[e.key] || [], segs: data.segs[e.id] || [] }; }),
    })),
  };
}
async function rescan() {
  if (scanning) { again = true; return; }
  scanning = true; push();
  try {
    const r = await scanAll(data.roots); const seen = new Set();
    items = [];
    for (const it of r.items) {
      it.episodes = it.episodes.filter(e => { const k = e.path.toLowerCase(); if (seen.has(k)) return false; seen.add(k); e.id = sha(k + '|' + e.size + '|' + Math.round(e.mtime)); byId.set(e.id, e); keys.add(e.key); return true; });
      if (it.episodes.length) items.push(it);
    }
    items.sort((a, b) => b.addedAt - a.addedAt); tidy(r.status);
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
let focusSeries = null, focusEp = null, paused = false;
async function pump() {
  if (paused || active.size >= LANES) return;
  const order = [...items].sort((a, b) => (b.id === focusSeries) - (a.id === focusSeries));
  let ep = null;
  const want = byId.get(focusEp); if (want && !readMeta(want.id) && !active.has(want.id) && !errors.has(want.id)) ep = want;
  if (!ep) for (const it of order) { ep = it.episodes.find(e => !readMeta(e.id) && !active.has(e.id) && !errors.has(e.id)); if (ep) break; }
  if (!ep) return;
  active.set(ep.id, true); push(); pump();
  // indirme sürüyorsa bekle: boyut değişiyorsa sonra tekrar tara
  try {
    const a = (await fsp.stat(ep.path)).size;
    if (Date.now() - ep.mtime < 60000) { await new Promise(r => setTimeout(r, 4000)); if ((await fsp.stat(ep.path)).size !== a) { active.delete(ep.id); setTimeout(rescan, 15000); return; } }
    await run({ type: 'analyze', id: ep.id, file: ep.path }); metaOf.delete(ep.id);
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
const UI = new Set(['index.html', 'style.css', 'app.js', 'player.js', 'scene.js']);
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
  if (p[0] === 'media' && byId.has(p[1])) return serve(byId.get(p[1]).path, req);
  return no(404);
}

/* ---------- pencere ---------- */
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
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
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
    const r = await dialog.showOpenDialog(win, { title: 'Video klasörünü seç', properties: ['openDirectory'] });
    if (r.canceled) return false;
    const p = r.filePaths[0]; if (!data.roots.some(x => x.path === p)) data.roots.push({ path: p, type: /film|movie/i.test(path.basename(p)) ? 'movie' : 'anime' });
    save(); watch(); rescan(); return true;
  });
  on('drop-root', p => { data.roots = data.roots.filter(r => r.path !== p); save(); watch(); rescan(); });
  on('set', (k, v) => { if (okSetting(k, v)) { data.settings[k] = v; save(); push(); } });
  on('focus', (id, ep) => { id = String(id); ep = String(ep); focusSeries = id; focusEp = ep; if (data.last !== id) { data.last = id; save(); } pump(); });
  on('progress', (key, p) => { if (!keys.has(key) || !p) return; data.progress[key] = cleanProgress({ ...p, at: Date.now() }); save(); push(); });
  on('marks', (key, l) => { if (!keys.has(key)) return; data.marks[key] = cleanMarks(l) || []; save(); push(); });
  on('subs', id => byId.has(id) ? SUBS.list(FFMPEG, byId.get(id)) : []);
  on('sub', (id, s) => byId.has(id) ? SUBS.load(FFMPEG, byId.get(id), String(s)) : []);
  on('external', id => { if (byId.has(id)) shell.openPath(byId.get(id).path); });
  on('retry', id => { errors.delete(id); push(); pump(); });
  on('playing', v => { paused = !!v; pump(); }); // izlerken yeni analiz başlatma
  on('notice-ok', () => { notice = null; push(); });
  on('full', v => { win.setFullScreen(!!v); });
  on('lights', on => { try { win.setTitleBarOverlay({ color: '#00000000', symbolColor: on ? '#16202b' : '#ffffff', height: 40 }); } catch {} });
  on('shot', async (name, buf) => {
    buf = Buffer.from(buf); if (buf.length > 200e6 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error('resim değil');
    const d = path.join(app.getPath('pictures'), 'Şerit'); await fsp.mkdir(d, { recursive: true });
    const f = path.join(d, String(name).replace(/[\\/:*?"<>|\x00-\x1f]/g, '.').slice(0, 150) + '.png'); await fsp.writeFile(f, buf); return f;
  });
  on('reveal', f => { f = path.resolve(String(f)); if (path.dirname(f) === path.join(app.getPath('pictures'), 'Şerit') && /\.png$/i.test(f)) shell.showItemInFolder(f); });
  create(); watch(); rescan();
  const t = setInterval(async () => { if (await settle() || settled || !K) clearInterval(t); }, 1000);
});
app.on('before-quit', () => { if (STORE) { if (STORE.hold) { KEY.rememberOs(app.getPath('userData'), rec, true); STORE.hold = false; } save(true); } for (const w of pool) w.t.postMessage({ type: 'stop' }); });
app.on('window-all-closed', () => app.quit());

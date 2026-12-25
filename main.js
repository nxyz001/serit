'use strict';
const { app, BrowserWindow, ipcMain, dialog, protocol, shell, Menu, nativeImage } = require('electron');
const path = require('path'), fs = require('fs'), fsp = require('fs/promises'), os = require('os'), crypto = require('crypto');
const { Readable } = require('stream');
const { Worker } = require('worker_threads');
const { scanAll } = require('./lib/library');
const { VIDEO_EXT } = require('./lib/parse');
const SUBS = require('./lib/subs');

if (process.env.SERIT_USERDATA) app.setPath('userData', process.env.SERIT_USERDATA);
protocol.registerSchemesAsPrivileged([{ scheme: 'serit', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();

const FFMPEG = app.isPackaged ? path.join(process.resourcesPath, 'bin', 'ffmpeg.exe') : path.join(__dirname, 'bin', 'ffmpeg.exe');
const VERSION = 4; // lib/analyze.js ile aynı
let win, DIR, STORE, data, items = [], scanning = false, again = false;
const byId = new Map(), sha = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);

/* ---------- kayıt ---------- */
function loadStore() {
  STORE = path.join(app.getPath('userData'), 'serit.json');
  const base = { roots: [], settings: { skip: true, volume: 1, night: false, subs: true }, progress: {}, marks: {}, titles: {}, segs: {}, last: null };
  try { data = { ...base, ...JSON.parse(fs.readFileSync(STORE, 'utf8')) }; data.settings = { ...base.settings, ...data.settings }; } catch { data = base; importSeyir(); }
}
// İlk açılışta Seyir'in klasörlerini ve kaldığın yerleri yalnızca OKUR; oraya hiçbir şey yazmaz.
function importSeyir() {
  if (process.env.SERIT_NO_IMPORT) return;
  try {
    const s = JSON.parse(fs.readFileSync(path.join(app.getPath('appData'), 'Seyir', 'seyir-kayit.json'), 'utf8'));
    data.roots = (s.settings.roots || []).map(r => ({ path: r.path, type: r.type }));
    for (const [k, p] of Object.entries(s.progress || {})) data.progress[k] = { t: p.t, d: p.d, w: !!p.w, at: p.at };
    for (const [k, m] of Object.entries(s.meta || {})) if (m && m.status === 'ok') data.titles[k] = m.title;
    data.imported = true;
  } catch {}
}
let saveT = null;
function save(now) {
  clearTimeout(saveT);
  const w = () => { const t = STORE + '.yeni'; fs.writeFileSync(t, JSON.stringify(data)); fs.renameSync(t, STORE); };
  if (now) w(); else saveT = setTimeout(w, 400);
}

/* ---------- kütüphane ---------- */
const send = (c, p) => { if (win && !win.isDestroyed()) win.webContents.send(c, p); };
let pushT = null; const push = () => { clearTimeout(pushT); pushT = setTimeout(() => send('state', state()), 60); };
const metaOf = new Map();
function readMeta(id) {
  if (metaOf.has(id)) return metaOf.get(id);
  let m = null; try { m = JSON.parse(fs.readFileSync(path.join(DIR, id + '.json'), 'utf8')); if (m.v !== VERSION) m = null; } catch {}
  metaOf.set(id, m); return m;
}
function state() {
  return {
    scanning, roots: data.roots, settings: data.settings, last: data.last, imported: !!data.imported,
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
      it.episodes = it.episodes.filter(e => { const k = e.path.toLowerCase(); if (seen.has(k)) return false; seen.add(k); e.id = sha(k + '|' + e.size + '|' + Math.round(e.mtime)); byId.set(e.id, e); return true; });
      if (it.episodes.length) items.push(it);
    }
    items.sort((a, b) => b.addedAt - a.addedAt);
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
  w = { busy: false, t: new Worker(path.join(__dirname, 'lib', 'worker.js'), { workerData: { ffmpeg: FFMPEG, dir: DIR } }) };
  w.t.on('message', m => {
    if (m.type === 'chunk') return send('chunk', m);
    const j = jobs.get(m.job); if (!j) return; jobs.delete(m.job); w.busy = false;
    m.type === 'done' ? j.ok(m) : j.no(new Error(m.error));
  });
  w.t.on('error', e => console.error('worker', e));
  pool.push(w); return w;
}
const run = msg => new Promise((ok, no) => { const w = worker(); w.busy = true; const job = ++jobN; jobs.set(job, { ok, no }); w.t.postMessage({ ...msg, job }); });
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
  } catch (e) { errors.set(ep.id, e.message); }
  active.delete(ep.id); push(); pump();
  const it = items.find(i => i.episodes.some(e => e.id === ep.id)); if (it) maybeRepeats(it);
}
const repBusy = new Set();
async function maybeRepeats(it) {
  if (it.type === 'movie' || repBusy.has(it.id)) return;
  const eps = it.episodes.filter(e => readMeta(e.id) && e.season !== 0); const sig = eps.map(e => e.id).join();
  if (eps.length < 2 || it.repSig === sig || (data.repSig || {})[it.id] === sig) return;
  repBusy.add(it.id);
  try {
    for (const season of new Set(eps.map(e => e.season))) {
      const list = eps.filter(e => e.season === season); if (list.length < 2) continue;
      const { segs } = await run({ type: 'repeats', eps: list.map(e => ({ id: e.id, duration: readMeta(e.id).duration })) });
      Object.assign(data.segs, segs);
    }
    it.repSig = sig; (data.repSig = data.repSig || {})[it.id] = sig; save(); push();
  } catch (e) { it.repSig = sig; console.error('tekrar', e); }
  repBusy.delete(it.id); maybeRepeats(it);
}

/* ---------- serit:// ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.bin': 'application/octet-stream', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mkv': 'video/x-matroska', '.webm': 'video/webm', '.mov': 'video/quicktime' };
async function serve(fp, req, cache = 'no-cache') {
  let st; try { st = await fsp.stat(fp); } catch { return new Response('', { status: 404 }); }
  const h = { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': cache };
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  if (!m) return new Response(Readable.toWeb(fs.createReadStream(fp)), { headers: { ...h, 'Content-Length': String(st.size) } });
  let a = m[1] ? +m[1] : Math.max(0, st.size - +m[2]), b = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
  if (a > b) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + st.size } });
  return new Response(Readable.toWeb(fs.createReadStream(fp, { start: a, end: b })), { status: 206, headers: { ...h, 'Content-Length': String(b - a + 1), 'Content-Range': `bytes ${a}-${b}/${st.size}` } });
}
function handle(req) {
  const p = decodeURIComponent(new URL(req.url).pathname).split('/').filter(Boolean);
  if (p[0] === 'ui') return serve(path.join(__dirname, 'ui', path.basename(p[1] || '')), req, 'no-store');
  if (p[0] === 'data' && /^[0-9a-f]{16}(_\d+)?\.(bin|jpg)$/.test(p[1] || '')) return serve(path.join(DIR, p[1]), req);
  if (p[0] === 'media' && byId.has(p[1])) return serve(byId.get(p[1]).path, req);
  return new Response('', { status: 404 });
}

/* ---------- pencere ---------- */
function create() {
  win = new BrowserWindow({
    width: 1440, height: 860, minWidth: 980, minHeight: 620, show: false, backgroundColor: '#d3dadd', title: 'Şerit', icon: path.join(__dirname, 'build', 'icon.png'),
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#16202b', height: 40 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: !process.env.SERIT_USERDATA },
  });
  Menu.setApplicationMenu(null);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, u) => { if (u !== 'serit://app/ui/index.html') e.preventDefault(); });
  win.webContents.on('before-input-event', (e, i) => { if (i.key === 'F12' && i.type === 'keyDown') win.webContents.toggleDevTools(); });
  win.once('ready-to-show', () => { if (!process.env.SERIT_USERDATA) win.maximize(); win.show(); });
  win.on('enter-full-screen', () => send('full', true)); win.on('leave-full-screen', () => send('full', false));
  win.loadURL('serit://app/ui/index.html');
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(async () => {
  app.setAppUserModelId('local.serit.app');
  DIR = path.join(app.getPath('userData'), 'analiz'); fs.mkdirSync(DIR, { recursive: true });
  loadStore(); save(); protocol.handle('serit', handle);
  const on = (n, f) => ipcMain.handle(n, (e, ...a) => f(...a));
  on('state', state);
  on('pick', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Video klasörünü seç', properties: ['openDirectory'] });
    if (r.canceled) return false;
    const p = r.filePaths[0]; if (!data.roots.some(x => x.path === p)) data.roots.push({ path: p, type: /film|movie/i.test(path.basename(p)) ? 'movie' : 'anime' });
    save(); watch(); rescan(); return true;
  });
  on('drop-root', p => { data.roots = data.roots.filter(r => r.path !== p); save(); watch(); rescan(); });
  on('set', (k, v) => { if (k in data.settings) { data.settings[k] = v; save(); push(); } });
  on('focus', (id, ep) => { focusSeries = id; focusEp = ep; if (data.last !== id) { data.last = id; save(); } pump(); });
  on('progress', (key, p) => { data.progress[key] = { t: +p.t || 0, d: +p.d || 0, w: !!p.w, at: Date.now() }; save(); push(); });
  on('marks', (key, l) => { data.marks[key] = (l || []).map(Number).filter(Number.isFinite).sort((a, b) => a - b); save(); push(); });
  on('subs', id => byId.has(id) ? SUBS.list(FFMPEG, byId.get(id)) : []);
  on('sub', (id, s) => byId.has(id) ? SUBS.load(FFMPEG, byId.get(id), String(s)) : []);
  on('external', id => { if (byId.has(id)) shell.openPath(byId.get(id).path); });
  on('retry', id => { errors.delete(id); push(); pump(); });
  on('playing', v => { paused = v; pump(); }); // izlerken yeni analiz başlatma
  on('full', v => { win.setFullScreen(!!v); });
  on('lights', on => { try { win.setTitleBarOverlay({ color: '#00000000', symbolColor: on ? '#16202b' : '#ffffff', height: 40 }); } catch {} });
  on('shot', async (name, buf) => {
    const d = path.join(app.getPath('pictures'), 'Şerit'); await fsp.mkdir(d, { recursive: true });
    const f = path.join(d, String(name).replace(/[\\/:*?"<>|]/g, '.') + '.png'); await fsp.writeFile(f, Buffer.from(buf)); return f;
  });
  on('reveal', f => { if (String(f).startsWith(path.join(app.getPath('pictures'), 'Şerit'))) shell.showItemInFolder(f); });
  create(); watch(); rescan();
});
app.on('before-quit', () => { save(true); for (const w of pool) w.t.postMessage({ type: 'stop' }); });
app.on('window-all-closed', () => app.quit());

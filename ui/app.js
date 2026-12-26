import { Scene, L, zOf } from './scene.js';
import { openPlayer, closePlayer, playerOpen } from './player.js';
import { el, t, useLang, pct, missing } from './dil.js';
import { titles, list, roots, settings, refresh } from './pencere.js';
export const $ = s => document.querySelector(s);
export const clock = s => { s = Math.max(0, Math.round(s)); const h = s / 3600 | 0, m = (s % 3600) / 60 | 0, x = String(s % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + x : m + ':' + x; };
export const span = s => { const m = Math.round(s / 60), h = m / 60 | 0; return h ? t('{0} sa', h) + (m % 60 ? ' ' + t('{0} dk', m % 60) : '') : t('{0} dk', Math.max(1, m)); };
const exact = s => { s = Math.round(s); const m = s / 60 | 0; return ((m ? t('{0} dk', m) + ' ' : '') + (s % 60 ? t('{0} sn', s % 60) : '')).trim(); };
export const SEG = { opening: 'Opening', ending: 'Ending', recap: 'Özet' };
export const S = { state: null, serie: null, focus: 0, pos: 0, data: new Map(), filter: null };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/* ---------- veri ---------- */
const ROWS = 18;
function cardsOf(dur) { const step = Math.max(dur < 240 ? 2 : 4, Math.ceil(dur / 480 / 2) * 2); return { step, cards: Math.max(3, Math.ceil(dur / step)) }; }
function blank(ep, dur) { const { step, cards } = cardsOf(dur); return { id: ep.id, dur, step, cards, h: new Float32Array(cards).fill(.02), g: new Float32Array(cards).fill(1), has: new Uint8Array(cards), rgba: new Uint8Array(cards * ROWS * 4).fill(255), loud: null, cols: null, n: 0, hit: null, up: true }; }
function fillCards(d, from, to) {
  for (let c = Math.floor(from / 2 / d.step); c < d.cards; c++) {
    const i = Math.min(d.n - 1, Math.round((c + .5) * d.step * 2 - 2)); if (i < from && d.has[c]) continue; if (c * d.step * 2 >= to) break;
    if (i < 0) continue; for (let r = 0; r < ROWS; r++) { const o = (i * ROWS + r) * 3, q = (r * d.cards + c) * 4; d.rgba[q] = d.cols[o]; d.rgba[q + 1] = d.cols[o + 1]; d.rgba[q + 2] = d.cols[o + 2]; }
    d.has[c] = 1;
  }
  d.up = true;
}
function loudness(d, l) {
  const s = [...l].sort((a, b) => a - b), top = Math.max(30, s[s.length * .97 | 0]); d.loud = new Float32Array(d.cards);
  for (let c = 0; c < d.cards; c++) { let m = 0, k = 0; for (let i = c * d.step * 2; i < (c + 1) * d.step * 2 && i < l.length; i++) { m += l[i]; k++; } d.loud[c] = .16 + .98 * Math.pow(Math.min(1, m / Math.max(1, k) / top), 1.5); }
}
export async function load(ep) {
  const d0 = S.data.get(ep.id); if (d0 && (d0.full || d0.loading)) return d0;
  if (!ep.meta) { if (!d0) S.data.set(ep.id, blank(ep, 1420)); return S.data.get(ep.id); }
  const d = d0 && Math.abs(d0.dur - ep.meta.duration) < 2 ? d0 : blank(ep, ep.meta.duration); d.loading = true; S.data.set(ep.id, d);
  const r = await fetch('serit://app/data/' + ep.id + '.bin').catch(() => null); if (!r || !r.ok) { S.data.delete(ep.id); return d; } // bozuk çözümleme yeniden yapılır
  const b = new Uint8Array(await r.arrayBuffer()), n = ep.meta.n;
  d.n = n; d.cols = b.subarray(0, n * ROWS * 3); d.raw = b.subarray(n * ROWS * 3); loudness(d, d.raw); fillCards(d, 0, n); d.full = true; d.loading = false; if (S.filter) match(d); wake(); return d;
}
window.api.onChunk(m => {
  let d = S.data.get(m.id);
  if (!d || d.dur === 1420 && !d.live) { const ep = eps().find(e => e.id === m.id); if (!ep) return; d = blank(ep, m.total / 2); S.data.set(m.id, d); }
  if (d.full) return; d.live = true; d.n = m.total;
  if (!d.cols) d.cols = new Uint8Array(m.total * ROWS * 3);
  if (m.sound) loudness(d, m.sound); if (m.cols) { d.cols.set(m.cols, m.from * ROWS * 3); d.pct = m.to / m.total; fillCards(d, m.from, m.to); }
  wake(); labels(); if (cur() && cur().id === m.id) info();
});

/* ---------- durum ---------- */
export const eps = () => S.serie ? S.serie.eps : [];
export const cur = () => eps()[S.focus];
export const numOf = ep => S.serie.type === 'movie' ? '' : (S.serie.eps.some(e => e.season !== ep.season) ? (ep.season || t('Ö')) + 'x' : '') + (ep.n ?? '');
const skipped = ep => ep.segs.reduce((a, s) => a + s.end - s.start, 0);
const kept = (ep, from = 0) => { const D = ep.meta.duration; let t = D - from; if (S.state.settings.skip) for (const s of ep.segs) t -= Math.max(0, s.end - Math.max(from, s.start)); return Math.max(0, t); };
export const seen = ep => { const p = ep.progress, e = ep.segs.find(s => s.kind === 'ending'); return !!p && (p.w || !!(e && p.t >= e.start - 3)); };
export const resume = ep => { const p = ep.progress; if (p && !seen(ep) && p.t > 20) return p.t; let t = 0; if (S.state.settings.skip) for (const s of ep.segs) if (s.start < t + 12) t = Math.max(t, s.end); return t; };
let first = true;
function apply(st) {
  const old = S.serie && S.serie.id, keep = cur() && cur().id; S.state = st;
  S.serie = st.series.find(s => s.id === (old || st.last)) || st.series[0] || null;
  $('#uyari').hidden = !st.notice; if (st.notice) $('#uyari').replaceChildren(el('span', { textContent: t(st.notice) }), el('button', { textContent: t('Tamam'), on: { click: () => api.noticeOk() } }));
  $('#empty').hidden = !!S.serie || st.scanning; $('#info').hidden = $('#sum').hidden = !S.serie; $('#title').hidden = $('#bColor').hidden = $('#bList').hidden = $('#dip').hidden = !S.serie;
  const lost = st.roots.filter(r => !r.ok).length; $('#bRoots').textContent = lost ? t('Klasörler ({0} bulunamıyor)', lost) : t('Klasörler'); refresh();
  if (!S.serie) { $('#empty').replaceChildren(el('h1', { textContent: lost ? t('Video klasörün yerinde yok') : st.roots.length ? t('Bu klasörlerde video yok') : t('Videolarının durduğu klasörü seç') }), el('p', { textContent: lost ? t('Harici diskteyse diski tak, Şerit kendisi fark eder. Taşıdıysan yeni yerini göster; kaldığın yerler korunur.') : t('Şerit her bölümü bir kez okur; renklerini, sesini ve tekrar eden kısımlarını çıkarır. Dosyalarına dokunmaz, internete bağlanmaz.') }), el('button', { className: 'solid', textContent: lost ? t('Klasörleri göster') : t('Klasör seç'), on: { click: () => lost ? roots() : api.pick() } })); wake(); return; }
  opened(st); if (S.serie.id !== old && playerOpen()) return;
  if (first || S.serie.id !== old) {
    first = false; const L0 = eps(); let i = -1, at = 0; L0.forEach((e, k) => { if (e.progress && (e.progress.at || 1) > at) { at = e.progress.at || 1; i = k; } });
    if (i >= 0 && seen(L0[i]) && L0[i + 1]) i++; S.focus = S.pos = Math.max(0, i); rest();
  } else if (keep) { const i = eps().findIndex(e => e.id === keep); S.focus = i >= 0 ? i : clamp(S.focus, 0, eps().length - 1); }
  for (const e of near()) load(e);
  info(); labels(); wake(); if (!moved) rest(); api.focus(S.serie.id, cur().id);
  if (document.body.classList.contains('sade')) plain();
}
// sade görünüm: sahne yerine düz bölüm listesi
function plain() { over.removeAttribute('aria-hidden'); over.replaceChildren(el('div', { className: 'duz' }, ...eps().map((e, i) => el('button', { className: i === S.focus ? 'simdi' : '', 'aria-pressed': i === S.focus, on: { click: () => { focusEp(i); plain(); }, dblclick: () => start() } }, el('b', { textContent: numOf(e) }), el('span', { textContent: e.name }), el('small', { textContent: seen(e) ? t('izledin') : e.meta ? clock(e.meta.duration) : '' }))))); }
const near = () => eps().slice(Math.max(0, S.focus - 4), S.focus + 10);
function info() {
  const ep = cur(); if (!ep) return; const st = S.state;
  $('#title').textContent = S.serie.title; $('#title').classList.toggle('tek', st.series.length < 2);
  const n = numOf(ep); $('#num').textContent = n || S.serie.title; $('#num').classList.toggle('uzun', !n);
  const p = ep.progress, go = $('#go'), work = S.data.get(ep.id);
  go.disabled = false; go.textContent = p && seen(ep) ? t('Yeniden izle') : p && p.t > 20 ? t('Devam et') : t('İzle'); $('#seen').textContent = seen(ep) ? t('İzlemedim yap') : t('İzledim yap');
  $('#line').textContent = ep.status === 'error' ? t('Bu dosya okunamadı') : !ep.meta ? (ep.status === 'work' ? t('Kartlar diziliyor') + (work && work.pct ? ', ' + pct(work.pct) : '') : !st.settings.analyze ? t('Çözümleme duraklatıldı, yine de izleyebilirsin') : t('Sırada, yine de izleyebilirsin')) : p && seen(ep) ? t('İzledin, {0}', span(kept(ep))) : p && p.t > 20 ? t('Kaldığın yer {0}, {1} var', clock(p.t), span(kept(ep, p.t))) : span(kept(ep));
  $('#retry').hidden = ep.status !== 'error';
  const sk = $('#skip'), save = skipped(ep); sk.hidden = !save; sk.setAttribute('aria-checked', !!st.settings.skip); sk.querySelector('span').textContent = t('Tekrarları atla, {0} kazan', exact(save));
  const R = eps().filter(e => e.meta), T = R.reduce((a, e) => a + e.meta.duration, 0), C = R.reduce((a, e) => a + skipped(e), 0), bad = eps().filter(e => e.status === 'error').length, left = eps().length - R.length - bad;
  $('#sum').textContent = S.serie.type === 'movie' && !R.length ? '' : left && S.serie.type !== 'movie' ? t('{0} bölümün {1} tanesi dizildi', eps().length, R.length) : S.serie.type === 'movie' ? span(T) : t('{0} bölüm', eps().length) + ', ' + span(T) + (C ? '. ' + t('{0} kadarı tekrar.', span(C)) : '') + (bad ? (C ? ' ' : '. ') + t('{0} dosya okunamadı.', bad) : '');
  const q = st.queue, qp = $('#qp'); qp.hidden = !q.left; $('#qs').textContent = !q.left ? '' : !st.settings.analyze ? t('{0} bölüm bekliyor', q.left) : q.saver ? t('Pildesin, {0} bölüm fişe takınca çözümlenecek', q.left) : q.eta > 50 ? t('{0} bölüm sırada, yaklaşık {1}', q.left, span(q.eta)) : t('{0} bölüm sırada', q.left); qp.textContent = st.settings.analyze ? t('Duraklat') : t('Sürdür');
}

/* ---------- sahne ---------- */
let sc; try { if (window.api.test && sessionStorage.sade) throw new Error('deneme'); sc = new Scene($('#cv')); } catch (e) { console.warn('sade görünüm', e.message); document.body.classList.add('sade'); sc = { slots: new Set(), pan: 0, open: null, setCols() {}, draw() {}, project: () => [0, 0], worldX: () => 0 }; } // ekran kartı yetmezse
export const scene = sc;
const lens = { c: 0, tc: 0, s: 0, ts: 1 }; let moved = false, raf = 0, hoverK = 0;
scene.onDirty = () => wake();
export function wake() { if (!raf && !(playerOpen())) raf = requestAnimationFrame(frame); }
function rest() { const ep = cur(), d = ep && S.data.get(ep.id); if (d) { lens.tc = clamp(Math.floor(resume(ep) / d.step), 0, d.cards - 1); lens.ts = ep.meta ? 1 : 0; } wake(); }
function targets(ep, d, c) {
  let g = d.has[c] ? 0 : 1, h = d.loud ? d.loud[c] : .05; const t = (c + .5) * d.step;
  if (S.state.settings.skip) for (const s of ep.segs) if (t >= s.start && t < s.end) { g = 1; h = .1; }
  if (S.filter) { if (d.hit && d.hit[c]) { g = 0; h = Math.max(h, .6); } else { g = 1; h = Math.min(h, .16); } }
  return [g, h];
}
let lastT = 0;
function frame(now) {
  raf = 0; const dt = Math.min(50, now - lastT || 16); lastT = now; let busy = false; const e = calm.matches ? 1 : 1 - Math.exp(-dt / 85), slow = calm.matches ? 1 : 1 - Math.exp(-dt / 150);
  const go = (o, k, t, r) => { const x = t - o[k]; if (Math.abs(x) > .0015) { o[k] += x * r; busy = true; } else o[k] = t; };
  go(S, 'pos', S.focus, slow); go(lens, 'c', lens.tc, e); go(lens, 's', lens.ts, slow);
  const strips = [];
  eps().forEach((ep, i) => {
    const k = i - S.pos; if (k < -2.7 || k > 9.2) return; let d = S.data.get(ep.id); if (!d) { load(ep); d = S.data.get(ep.id); if (!d) return; }
    if (d.up) { scene.setCols(ep.id, d.cards, d.rgba); d.up = false; } else if (!scene.slots.has(ep.id)) scene.setCols(ep.id, d.cards, d.rgba);
    for (let c = 0; c < d.cards; c++) { const [g, h] = targets(ep, d, c), dg = g - d.g[c], dh = h - d.h[c]; if (Math.abs(dg) > .004 || Math.abs(dh) > .004) { d.g[c] += dg * slow; d.h[c] += dh * slow; busy = true; } else { d.g[c] = g; d.h[c] = h; } }
    strips.push({ id: ep.id, k, cards: d.cards, step: d.step, height: d.h, ghost: d.g, meta: { thumbEvery: 2, sheets: ep.meta ? ep.meta.sheets : 0, ready: !!ep.meta }, lens: i === S.focus ? { c: clamp(lens.c, 0, d.cards - 1), s: lens.s * clamp(1 - Math.abs(k) * 1.6, 0, 1) } : null });
  });
  // arkada bölüm azsa kamera öne kayar, izlediklerin görünür
  const behind = clamp((eps().length - 1 - S.pos) / 3, 0, 1), front = clamp(S.pos / 2, 0, 1); go(scene, 'pan', 2.7 * (1 - behind) * front + (S.filter ? .3 : 0), slow);
  scene.draw(strips); place(); if (busy) wake();
}
/* yazılar: kamera yana dönmediği için şeridin önü ekranda düz bir çizgidir */
const over = $('#over'); let nodes = [];
function labels() {
  if (document.body.classList.contains('sade')) { nodes = []; return S.serie && plain(); } over.replaceChildren(); nodes = []; if (!S.serie) return;
  eps().forEach((ep, i) => {
    if (i < S.focus - 4 || i > S.focus + 9) return;
    const d = S.data.get(ep.id), dur = ep.meta ? ep.meta.duration : 1420, add = (n, f) => { over.append(n); nodes.push([n, i, f]); }, X = t => -L / 2 + L * clamp(t / dur, 0, 1);
    const wait = ep.status === 'work' ? (d && d.pct ? pct(d.pct) : t('okunuyor')) : ep.status === 'error' ? t('okunamadı') : seen(ep) ? t('izledin') : '';
    if (numOf(ep)) { const n = el('div', { className: 'ep' }, numOf(ep)); if (wait) n.append(el('small', { textContent: wait })); add(n, k => { const p = scene.project(-L / 2 - .22, 0, zOf(k)); return [p[0], p[1] + 6]; }); }
    if (i === S.focus && ep.meta) {
      const y = k => scene.project(0, 0, .16 + zOf(k))[1], x = (t, k) => scene.project(X(t), 0, .16 + zOf(k))[0];
      for (const s of ep.segs) add(el('div', { className: 'seg', textContent: t(SEG[s.kind]) }), k => [x((s.start + s.end) / 2, k), y(k)]);
      const p = ep.progress; if (p && p.t > 5) { const n = el('div', { className: 'trk' }); add(n, k => { n.style.width = x(seen(ep) ? dur : p.t, k) - x(0, k) + 'px'; return [x(0, k), y(k) + 3]; }); }
      for (const m of ep.marks) add(el('div', { className: 'pin' }), k => [x(m, k), y(k)]);
    }
  });
  const tm = el('div', { className: 'tm' }); over.append(tm); nodes.push([tm, -1]);
}
function place() {
  for (const [n, i, f] of nodes) {
    if (i < 0) { const o = scene.open, d = cur() && S.data.get(cur().id); if (o && d && lens.s > .5) { const p = scene.project(o.x, 0, o.z); n.style.left = p[0] + 'px'; n.style.top = p[1] + 'px'; const s = clock(Math.round(clamp(lens.c, 0, d.cards - 1)) * d.step); if (n.textContent !== s) n.textContent = s; n.style.opacity = 1; } else n.style.opacity = 0; continue; }
    const k = i - S.pos, [x, y] = f(k); n.style.left = x + 'px'; n.style.top = y + 'px';
    let o = clamp((k + scene.pan / 1.25 + .5) / .5, 0, 1) * clamp(1.25 - Math.max(0, k) * .11, 0, 1);
    if (n.className !== 'trk' && n.className !== 'pin' && scene.open) { const r = cardRect(), px = r.x + r.w / 2; if (y > r.y - 10 && y < r.y + r.h + 30) o *= clamp((Math.abs(px - x + (n.className === 'ep' ? 20 : 0)) - r.w * .95) / 50, 0, 1); }
    if (n.className === 'trk') { const r = scene.open && cardRect(); n.style.background = r ? `linear-gradient(90deg,var(--deniz) ${r.x - r.w * .42 - x}px,transparent 0 ${r.x + r.w * 1.42 - x}px,var(--deniz) 0)` : ''; }
    n.style.opacity = o;
  }
}
export function cardRect() { // açık kartın ekrandaki yeri
  const o = scene.open; if (!o) return null; const a = scene.project(o.x - o.w / 2, o.h, o.z), b = scene.project(o.x + o.w / 2, 0, o.z); return { x: a[0], y: a[1], w: b[0] - a[0], h: b[1] - a[1] };
}
export function focusTime(t) { const d = S.data.get(cur().id); if (d) { moved = true; lens.tc = lens.c = clamp(t / d.step, 0, d.cards - 1); lens.ts = lens.s = 1; } wake(); }

/* ---------- etkileşim ---------- */
const cv = $('#cv');
function pick(x, y) { // imlecin üstündeki şerit
  const r = cardRect(); if (r && x > r.x - 20 && x < r.x + r.w + 20 && y > r.y && y < r.y + r.h) return 0;
  for (let k = 0; k < Math.min(9, eps().length - S.focus); k++) { const b = scene.project(0, 0, zOf(k))[1], t = scene.project(0, 1.05, zOf(k))[1]; if (y < b + 26 && y > t) return k; }
  for (let k = 1; k <= Math.min(Math.round(scene.pan / 1.25), S.focus); k++) { const b = scene.project(0, 0, zOf(-k))[1], t = scene.project(0, .6, zOf(-k))[1]; if (y < b + 8 && y > t) return -k; } return -99;
}
let downX = 0;
cv.addEventListener('pointermove', e => {
  const k = pick(e.clientX, e.clientY); hoverK = k; const d = cur() && S.data.get(cur().id); if (!d) return;
  if (k === 0 && cur().meta) { const r = cardRect(); if (moved && r && e.clientY < scene.project(0, .9, 0)[1] && Math.abs(e.movementX) < 2) return; moved = true; lens.tc = clamp((scene.worldX(e.clientX, 0) + L / 2) / L * d.cards - .5, 0, d.cards - 1); lens.ts = 1; wake(); }
});
cv.addEventListener('pointerleave', () => { moved = false; rest(); });
cv.addEventListener('click', e => { const k = pick(e.clientX, e.clientY); if (k > 0) { focusEp(S.focus + k); } else if (k < 0 && k > -9) focusEp(S.focus + k); else if (k === 0) { if (!cur().meta) return start(); const d = S.data.get(cur().id); start(Math.round(lens.tc) * d.step, true); } });
let acc = 0, wheelT = 0;
addEventListener('wheel', e => { if (playerOpen() || $('#dlg').open) return; const n = performance.now(); if (n - wheelT > 260) acc = 0; wheelT = n; acc += e.deltaY; if (Math.abs(acc) >= 80) { focusEp(S.focus + Math.sign(acc)); acc = 0; } }, { passive: true });
export function focusEp(i) { i = clamp(i, 0, eps().length - 1); if (i === S.focus) return; S.focus = i; moved = false; for (const e of near()) load(e); info(); labels(); rest(); api.focus(S.serie.id, cur().id); }
export function start(t, exactT) { const ep = cur(); if (!ep) return; if (t == null) { t = resume(ep); const d = S.data.get(ep.id); if (d) lens.tc = lens.c = clamp(t / d.step, 0, d.cards - 1); } openPlayer(ep, t, exactT, cardRect()); }
$('#go').onclick = () => start(); $('#retry').onclick = () => cur() && api.retry(cur().id);
$('#seen').onclick = () => cur() && api.watched([cur().key], !seen(cur())); $('#qp').onclick = () => api.set('analyze', !S.state.settings.analyze);
$('#skip').onclick = () => api.set('skip', !S.state.settings.skip);
addEventListener('keydown', e => {
  if (playerOpen() || $('#dlg').open || e.target.matches('button,input,select') && (e.key === 'Enter' || e.key === ' ')) return;
  const d = cur() && S.data.get(cur().id); if (!d) return; const by = e.shiftKey ? 15 : 1;
  if (e.key === 'ArrowDown') focusEp(S.focus - 1); else if (e.key === 'ArrowUp') focusEp(S.focus + 1);
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { moved = true; lens.ts = 1; lens.tc = clamp(Math.round(lens.tc) + (e.key === 'ArrowLeft' ? -by : by), 0, d.cards - 1); wake(); }
  else if (e.key === 'Enter') moved ? start(Math.round(lens.tc) * d.step, true) : start(); else if (e.key === 'Escape' && S.filter) color(null); else return; e.preventDefault();
});
addEventListener('resize', wake);

/* ---------- renkle arama ---------- */
const lab = (r, g, b) => { const f = x => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }; r = f(r); g = f(g); b = f(b); const l = Math.cbrt(.4122 * r + .5363 * g + .0515 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .63 * b); return [.2105 * l + .7936 * m - .0041 * s, 1.978 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s]; };
function labs(d) { if (d.lab) return d.lab; const a = d.lab = new Float32Array(d.cards * ROWS * 3); for (let i = 0; i < d.cards * ROWS; i++) a.set(lab(d.rgba[i * 4], d.rgba[i * 4 + 1], d.rgba[i * 4 + 2]), i * 3); return a; }
function match(d) {
  if (!d.full) return; const a = labs(d), [L0, A, B] = S.filter.lab; d.hit = new Uint8Array(d.cards);
  for (let c = 0; c < d.cards; c++) { let k = 0; for (let r = 0; r < ROWS; r++) { const o = (r * d.cards + c) * 3; if (Math.hypot((a[o] - L0) * .55, a[o + 1] - A, a[o + 2] - B) < .052) k++; } d.hit[c] = k >= 7 ? 1 : 0; }
}
function swatches() { // paleti kütüphanenin kendi renklerinden çıkar
  const bins = new Map(); for (const ep of eps()) { const d = S.data.get(ep.id); if (!d || !d.full) continue; const a = labs(d); for (let i = 0; i < d.cards * ROWS; i += 2) { const l = a[i * 3], x = a[i * 3 + 1], y = a[i * 3 + 2], c = Math.hypot(x, y); if (c < .055 || l < .2) continue; const h = Math.floor((Math.atan2(y, x) + Math.PI) / (2 * Math.PI) * 14) % 14, k = h * 2 + (l > .58 ? 1 : 0), b = bins.get(k) || [0, 0, 0, 0, 0, 0, 0, k]; const w = c; b[0] += l * w; b[1] += x * w; b[2] += y * w; b[3] += w; b[4] += d.rgba[i * 4] * w; b[5] += d.rgba[i * 4 + 1] * w; b[6] += d.rgba[i * 4 + 2] * w; bins.set(k, b); } }
  return [...bins.values()].sort((a, b) => b[3] - a[3]).slice(0, 14).sort((a, b) => a[7] - b[7]).map(b => ({ lab: [b[0] / b[3], b[1] / b[3], b[2] / b[3]], css: `rgb(${b.slice(4, 7).map(x => Math.round(x / b[3])).join()})` }));
}
const runs = () => { const out = []; eps().forEach((ep, i) => { const d = S.data.get(ep.id); if (d && d.hit) for (let c = 0; c < d.cards; c++) if (d.hit[c] && !d.hit[c - 1]) { let e = c; while (d.hit[e + 1]) e++; out.push({ i, c: (c + e) >> 1 }); } }); return out; };
let at = -1;
export function color(f) {
  S.filter = f; at = -1; for (const ep of eps()) { const d = S.data.get(ep.id); if (d) f ? match(d) : d.hit = null; }
  const box = $('#palette'); if (!box.firstChild) return wake(); box.querySelectorAll('.sw').forEach(b => b.setAttribute('aria-pressed', b.sw === f));
  box.querySelector('p').textContent = f ? t('{0} sahnede bu renk baskın', runs().length) : t('Aradığın sahne ne renkti?'); box.querySelector('.nxt').hidden = !f; wake();
}
export async function palette(open = $('#palette').hidden) {
  const box = $('#palette'); $('#bColor').setAttribute('aria-pressed', open); if (!open) { color(null); box.hidden = true; return; }
  await Promise.all(eps().filter(e => e.meta).map(load));
  box.replaceChildren(el('p'), ...swatches().map((s, i) => { const b = el('button', { className: 'sw', style: 'background:' + s.css, 'aria-label': t('Renk {0}', i + 1), on: { click: () => color(S.filter === s ? null : s) } }); b.sw = s; return b; }), el('button', { className: 'nxt solid', textContent: t('Sıradaki sahne'), on: { click: () => { const r = runs(); if (!r.length) return; at = (at + 1) % r.length; const x = r[at]; if (x.i !== S.focus) focusEp(x.i); moved = true; lens.tc = x.c; lens.ts = 1; wake(); } } }));
  box.hidden = false; color(null);
}
$('#bColor').onclick = () => palette();

/* ---------- pencereler ---------- */
export function pickSerie(s) { palette(false); S.serie = s; first = true; S.data.clear(); moved = false; apply(S.state); }
$('#title').onclick = () => { if (S.state.series.length > 1) titles(); };
$('#bRoots').onclick = roots; $('#bList').onclick = list; $('#bSet').onclick = settings;
let lastOpen = 0;
function opened(st) { // "Birlikte aç" ile gelen video
  if (!st.open || st.open.n === lastOpen) return; const s = st.series.find(x => x.id === st.open.s), i = s ? s.eps.findIndex(e => e.id === st.open.e) : -1; if (i < 0) return; lastOpen = st.open.n; api.opened(lastOpen);
  if ($('#dlg').open) $('#dlg').close(); const go = async () => { if (playerOpen()) await closePlayer(); if (S.serie !== s) pickSerie(s); const k = eps().findIndex(e => e.id === st.open.e); focusEp(k); start(); }; go();
}
window.api.onState(apply); if (window.api.test) window.__s = { S, lens, scene, focusEp, start, color, palette, focusTime, swatches, runs, pick: pickSerie, titles, list, roots, settings, missing };
const st0 = await window.api.state(); useLang(st0.settings.lang, st0.sys); apply(st0); cv.focus({ preventScroll: true });

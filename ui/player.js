import { resume, S, el, clock, SEG, eps, numOf, load, cardRect, focusTime, focusEp } from './app.js';
const $ = s => document.querySelector(s), box = $('#player'), v = $('#v'), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
let ep = null, open = false, d = null, allow = new Set(), cues = [], subId = null, subList = [], idleT = 0, saved = 0, au = null, noteT = 0, chain = false;
export const playerOpen = () => open;
const ICON = { play: '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>', pause: '<svg viewBox="0 0 24 24"><path d="M7 5h3v14H7zM14 5h3v14h-3z"/></svg>' };
const live = () => eps().find(e => e.id === (ep && ep.id)) || ep;

/* gerçek kareden küçük resim */
export function still(e, t, w) {
  const m = e.meta, n = el('div', { className: 'fr' }), h = w * 9 / 16; n.style.width = w + 'px'; n.style.height = h + 'px'; paint(n, e, t, w); return n;
}
function paint(n, e, t, w) { const m = e.meta; if (!m) return; const i = clamp(Math.round(t / m.thumbEvery), 0, Math.ceil(m.duration / m.thumbEvery) - 1), sh = Math.floor(i / 100), c = i % 100, h = w * 9 / 16; n.style.backgroundImage = `url(serit://app/data/${e.id}_${String(sh + 1).padStart(3, '0')}.jpg)`; n.style.backgroundSize = `${w * 10}px ${h * 10}px`; n.style.backgroundPosition = `${-(c % 10) * w}px ${-Math.floor(c / 10) * h}px`; }

/* ışıklar: açık kart büyüyüp ekranı kaplar, çevre kararır */
const calm = matchMedia('(prefers-reduced-motion: reduce)');
async function fly(e, t, r, out) {
  if (!r || !e.meta || calm.matches) return; const f = $('#fly'), W = innerWidth, H = innerHeight, w = Math.min(W, H * 16 / 9), h = w * 9 / 16, card = still(e, t, w);
  Object.assign(card.style, { position: 'absolute', left: (W - w) / 2 + 'px', top: (H - h) / 2 + 'px', transformOrigin: '0 0' }); const dark = el('div'); Object.assign(dark.style, { position: 'absolute', inset: 0, background: '#000' });
  f.replaceChildren(dark, card); f.hidden = false; const k = r.w / w, from = { transform: `translate(${r.x - (W - w) / 2}px,${r.y - (H - h) / 2}px) scale(${k},${r.h / h})` }, to = { transform: 'none' }, o = { duration: 560, easing: 'cubic-bezier(.6,0,.15,1)', fill: 'both' };
  dark.animate(out ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }], o); await card.animate(out ? [to, from] : [from, to], o).finished;
}

export async function openPlayer(e, t, exact, rect) {
  if (open) return; if (!e) return; open = true; chain = false; api.lights(false); api.playing(true); fly(e, t, rect).then(() => { if (open) { box.hidden = false; drawTl(); box.focus(); setTimeout(() => { $('#fly').hidden = true; }, 60); poke(); } });
  await play(e, t, exact);
}
async function play(e, t, exact) {
  ep = e; allow = new Set(); cues = []; subId = null; subList = []; note(null); $('#cue').textContent = $('#cueTop').textContent = '';
  if (exact) for (const s of e.segs) if (t >= s.start && t < s.end) allow.add(s.start);
  $('#pName').textContent = S.serie.title + (numOf(e) ? ' ' + numOf(e) : ''); $('#cNext').hidden = !eps()[eps().indexOf(live()) + 1];
  d = null; load(e).then(x => { if (ep === e) { d = x; drawTl(); } });
  v.src = 'serit://app/media/' + e.id; v.volume = S.state.settings.volume; $('#cVol').value = v.volume; v.currentTime = t; night(S.state.settings.night); scenesStrip();
  v.play().catch(() => {});
  const l = await api.subs(e.id); if (ep !== e) return; subList = l; $('#cSub').hidden = !l.length; if (l.length && S.state.settings.subs) setSub(l[0].id);
}
export async function closePlayer() {
  if (!open) return; keep(true); const t = v.currentTime, e = live(); v.pause(); $('#menu').hidden = true; if (document.fullscreenElement || full) api.full(false);
  open = false; api.lights(true); api.playing(false); const i = eps().findIndex(x => x.id === e.id); if (i >= 0 && i !== S.focus) { focusEp(i); S.pos = i; }
  focusTime(t); await new Promise(r => setTimeout(r, 90)); const p = fly(e, t, cardRect(), true); box.hidden = true; v.removeAttribute('src'); v.load(); await p; $('#fly').hidden = true; $('#cv').focus({ preventScroll: true });
}
const D = () => v.duration || (ep.meta ? ep.meta.duration : 1);
function keep(now) { if (!ep || !v.duration || v.currentTime < 2) return; if (!now && Math.abs(v.currentTime - saved) < 5) return; saved = v.currentTime; const end = ep.segs.find(s => s.kind === 'ending'); api.progress(ep.key, { t: saved, d: v.duration, w: saved > v.duration * .93 || !!(end && saved >= end.start) }); }

/* tekrarları atlama */
function guard() {
  if (v.seeking || v.paused) return; const t = v.currentTime, L = live().segs, s = L.find(x => t >= x.start - .15 && t < x.end - 1.5 && !allow.has(x.start)); if (!s) { if (!S.state.settings.skip && $('#note').dataset.k === 'ask') note(null); return; }
  if (!S.state.settings.skip) { if ($('#note').dataset.s !== String(s.start)) { note(SEG[s.kind], 'Atla', () => { v.currentTime = s.end; note(null); }, 'ask'); $('#note').dataset.s = s.start; } return; }
  const names = [s.kind], first = s; let to = s.end; for (const n of L) if (n.start > s.start && n.start < to + 12 && !allow.has(n.start)) { to = Math.max(to, n.end); names.push(n.kind); }
  v.currentTime = Math.min(to, D() - .3); const w = names.map(k => SEG[k]).join(' ve '); note(w + ' atlandı', 'Geri al', () => { L.forEach(n => { if (n.start >= first.start && n.start < to) allow.add(n.start); }); v.currentTime = first.start; note(null); });
}
function note(text, act, fn, kind) { const n = $('#note'); clearTimeout(noteT); n.dataset.s = ''; n.dataset.k = kind || ''; if (!text) { n.hidden = true; return; } n.replaceChildren(el('span', { textContent: text }), ...(act ? [el('button', { textContent: act, on: { click: ev => { ev.stopPropagation(); fn(); } } })] : [])); n.hidden = false; if (kind !== 'ask') noteT = setTimeout(() => { n.hidden = true; }, 7000); }

/* zaman çizgisi: masadaki şeridin aynısı */
function drawTl() {
  const c = $('#tlc'), r = Math.min(2, devicePixelRatio), W = c.width = Math.round(c.clientWidth * r), H = c.height = Math.round(c.clientHeight * r), g = c.getContext('2d'); if (!W) return; g.clearRect(0, 0, W, H); if (!ep) return;
  const L = live().segs, dur = D(), inSeg = t => S.state.settings.skip && L.some(s => t >= s.start && t < s.end);
  if (!d || !d.full) { g.fillStyle = '#5b6670'; g.fillRect(0, H - 6 * r, W, 6 * r); return; }
  const im = new ImageData(d.cards, 18); im.data.set(d.rgba); for (let i = 0; i < im.data.length; i += 4) for (let k = 0; k < 3; k++) im.data[i + k] = Math.min(255, 26 + im.data[i + k] * 1.06);
  const o = document.createElement('canvas'); o.width = d.cards; o.height = 18; o.getContext('2d').putImageData(im, 0, 0); g.imageSmoothingEnabled = true;
  const cw = W / d.cards; for (let i = 0; i < d.cards; i++) { const t = (i + .5) * d.step, s = inSeg(t), h = s ? H * .1 : Math.max(.12, d.loud[i] / 1.14) * H; if (s) { g.fillStyle = '#c9d0d4'; g.fillRect(i * cw, H - h, cw * .8, h); } else g.drawImage(o, i, 0, 1, 18, i * cw, H - h, Math.max(1, cw * .8), h); }
  for (const m of live().marks) { g.fillStyle = '#8fa8ff'; g.fillRect(m / dur * W - r, 0, 2 * r, H); g.beginPath(); g.arc(m / dur * W, 5 * r, 5 * r, 0, 7); g.fill(); }
}
function tick() { if (!open || !ep) return; $('#tlHead').style.left = v.currentTime / D() * 100 + '%'; const s = clock(v.currentTime) + ' / ' + clock(D()); if ($('#cTime').textContent !== s) $('#cTime').textContent = s; const at = v.currentTime, on = cues.filter(c => at >= c.s && at < c.e), txt = l => l.map(c => c.t).join('\n'), a = txt(on.filter(c => !c.top)), b = txt(on.filter(c => c.top)); if ($('#cue').textContent !== a) $('#cue').textContent = a; if ($('#cueTop').textContent !== b) $('#cueTop').textContent = b; }
(function loop() { requestAnimationFrame(loop); if (open && !box.hidden) tick(); })();
const tl = $('#tl'), tAt = e => { const r = tl.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * D(); }; let drag = false;
const seek = t => { t = clamp(t, 0, D() - .2); for (const s of live().segs) if (t >= s.start && t < s.end) allow.add(s.start); v.currentTime = t; };
tl.onpointerdown = e => { drag = true; tl.setPointerCapture(e.pointerId); seek(tAt(e)); }; tl.onpointerup = () => { drag = false; };
tl.onpointermove = e => { const t = tAt(e), tip = $('#tlTip'), w = 260; tip.hidden = false; const f = tip.querySelector('.fr'); f.style.width = w + 'px'; f.style.height = w * 9 / 16 + 'px'; paint(f, ep, t, w); const s = live().segs.find(x => t >= x.start && t < x.end); tip.querySelector('b').textContent = clock(t) + (s ? ', ' + SEG[s.kind].toLocaleLowerCase('tr') : ''); tip.style.left = clamp(e.clientX - tl.getBoundingClientRect().left, w / 2, tl.clientWidth - w / 2) + 'px'; if (drag) seek(t); };
tl.onpointerleave = () => { $('#tlTip').hidden = true; };

/* durunca: çevredeki sahneler */
function scenesStrip() {
  const n = $('#scenes'); n.replaceChildren(); if (!ep || !ep.meta || !v.paused) return; const t = v.currentTime, w = 184, all = [0]; for (const s of ep.meta.scenes) if (s - all[all.length - 1] >= 5) all.push(s);
  let c = 0; while (c + 1 < all.length && all[c + 1] <= t) c++; const half = Math.min(4, Math.floor((innerWidth - 80) / (w + 8) / 2 - .5)); let a = clamp(c - half, 0, Math.max(0, all.length - 2 * half - 1));
  for (let i = a; i < Math.min(all.length, a + 2 * half + 1); i++) { const b = el('button', { className: i === c ? 'simdi' : '', 'aria-label': clock(all[i]) + ' sahnesi', title: clock(all[i]), on: { click: () => { seek(all[i] + .3); v.play(); } } }); b.append(still(ep, all[i] + 1.6, w)); n.append(b); }
}
/* gece sesi: patlamaları kısar, fısıltıları yükseltir */
function night(on) {
  $('#cNight').setAttribute('aria-pressed', !!on); if (!on && !au) return;
  if (!au) { const c = new AudioContext(), src = c.createMediaElementSource(v), cp = c.createDynamicsCompressor(), g = c.createGain(); cp.threshold.value = -38; cp.knee.value = 18; cp.ratio.value = 7; cp.attack.value = .004; cp.release.value = .28; au = { c, src, cp, g }; cp.connect(g); g.connect(c.destination); }
  au.c.resume(); au.src.disconnect(); if (on) { au.g.gain.value = 1.7; au.src.connect(au.cp); } else au.src.connect(au.c.destination);
}
async function setSub(id) { subId = id; cues = []; if (id) { const e = ep, c = await api.sub(e.id, id); if (ep === e && subId === id) cues = c; } }
function menu(items, x) { const m = $('#menu'); if (!m.hidden) { m.hidden = true; return; } m.replaceChildren(...items); m.hidden = false; }
$('#cSub').onclick = () => menu([[null, 'Kapalı'], ...subList.map(s => [s.id, s.label])].map(([id, l]) => el('button', { textContent: l, 'aria-checked': subId === id, on: { click: () => { setSub(id); api.set('subs', !!id); $('#menu').hidden = true; } } })));
const RATES = [1, 1.25, 1.5, 1.75, 2, .75], rate = () => { v.playbackRate = RATES[(RATES.indexOf(v.playbackRate) + 1) % RATES.length]; $('#cRate').textContent = String(v.playbackRate).replace('.', ',') + 'x'; };
async function mark() { const L = live(), t = Math.round(v.currentTime * 10) / 10, near = L.marks.find(m => Math.abs(m - t) < 2), l = near != null ? L.marks.filter(m => m !== near) : [...L.marks, t]; L.marks = l; await api.marks(L.key, l); drawTl(); note(near != null ? 'İşaret kaldırıldı' : clock(t) + ' işaretlendi'); }
async function shot() { const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); const b = await new Promise(r => c.toBlob(r, 'image/png')); if (!b) return; const f = await api.shot(`${S.serie.title} ${numOf(ep)} ${clock(v.currentTime)}`, await b.arrayBuffer()); note('Kare Resimler klasörüne kaydedildi', 'Göster', () => api.reveal(f)); }
function next(auto) { const L = eps(), i = L.findIndex(e => e.id === ep.id), n = L[i + 1]; if (!n) { if (auto) closePlayer(); return; } keep(true); play(n, resume(n)); note('Şimdi ' + (numOf(n) ? numOf(n) + '. bölüm' : n.name)); }
let full = false; api.onFull(x => { full = x; setTimeout(drawTl, 200); });
const toggle = () => v.paused ? v.play() : v.pause();
$('#cPlay').onclick = toggle; $('#cNext').onclick = () => next(); $('#cMark').onclick = mark; $('#cShot').onclick = shot; $('#cRate').onclick = rate; $('#cFull').onclick = () => api.full(!full); $('#pBack').onclick = closePlayer;
$('#cNight').onclick = () => { const on = !S.state.settings.night; S.state.settings.night = on; api.set('night', on); night(on); }; $('#cVol').oninput = e => { v.volume = +e.target.value; }; $('#cVol').onchange = () => api.set('volume', v.volume);
v.onplay = () => { $('#cPlay').innerHTML = ICON.pause; box.classList.remove('dur'); poke(); }; v.onpause = () => { $('#cPlay').innerHTML = ICON.play; if (!open || v.ended) return; scenesStrip(); box.classList.add('dur'); poke(); keep(true); };
v.onseeked = () => { if (v.paused) scenesStrip(); }; v.ontimeupdate = () => { guard(); keep(); }; v.onended = () => next(true); v.onloadedmetadata = drawTl;
v.onerror = () => { if (!open || !v.getAttribute('src')) return; note('Bu dosyanın biçimi burada oynatılamıyor', 'Varsayılan oynatıcıda aç', () => { api.external(ep.id); closePlayer(); }); };
v.onclick = toggle; v.ondblclick = () => api.full(!full); addEventListener('resize', () => { if (open) drawTl(); });
function poke() { box.classList.remove('bos'); clearTimeout(idleT); idleT = setTimeout(() => { if (!v.paused && $('#menu').hidden && !drag) box.classList.add('bos'); }, 2600); }
box.tabIndex = -1; box.onpointermove = poke; api.onState(() => { if (open) setTimeout(drawTl, 0); });
addEventListener('keydown', e => {
  if (!open) return; const k = e.key.toLowerCase(); if ((k === ' ' || k === 'enter') && e.target.matches('button')) return; if (e.target === $('#cVol') && k.startsWith('arrow')) return;
  const map = { ' ': toggle, k: toggle, arrowleft: () => seek(v.currentTime - (e.shiftKey ? 30 : 5)), arrowright: () => seek(v.currentTime + (e.shiftKey ? 30 : 5)), arrowup: () => { v.volume = clamp(v.volume + .05, 0, 1); $('#cVol').value = v.volume; }, arrowdown: () => { v.volume = clamp(v.volume - .05, 0, 1); $('#cVol').value = v.volume; }, f: () => api.full(!full), n: () => next(), m: mark, s: shot, g: () => $('#cNight').click(), ',': () => { v.pause(); v.currentTime -= 1 / 24; }, '.': () => { v.pause(); v.currentTime += 1 / 24; }, escape: () => !$('#menu').hidden ? $('#menu').hidden = true : full ? api.full(false) : closePlayer() };
  if (map[k]) { e.preventDefault(); map[k](); poke(); }
});

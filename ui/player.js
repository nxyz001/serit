import { resume, S, clock, SEG, eps, numOf, load, cardRect, focusTime, focusEp } from './app.js';
import { el, t, pct, lower, langName, lang } from './dil.js';
import { Akis } from './akis.js';
import { Altyazi } from './altyazi.js';
const $ = s => document.querySelector(s), box = $('#player'), v = $('#v'), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
let ep = null, open = false, d = null, allow = new Set(), subId = null, subList = [], tr = null, aud = 0, lvl = 0, feed = null, vdur = 0, delay = 0, idleT = 0, saved = 0, au = null, noteT = 0, chain = false;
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

export async function openPlayer(e, at, exact, rect) {
  if (open) return; if (!e) return; open = true; chain = false; api.lights(false); api.playing(true); box.style.setProperty('--alt', S.state.settings.subSize); fly(e, at, rect).then(() => { if (open) { box.hidden = false; drawTl(); box.focus(); setTimeout(() => { $('#fly').hidden = true; }, 60); poke(); } });
  await play(e, at, exact);
}
const sub = new Altyazi($('#cue'), v);
async function play(e, at, exact) {
  ep = e; allow = new Set(); subId = null; subList = []; tr = null; note(null); sub.clear(); cut(); v.removeAttribute('src'); v.load();
  if (exact) for (const s of e.segs) if (at >= s.start && at < s.end) allow.add(s.start);
  $('#pName').textContent = S.serie.title + (numOf(e) ? ' ' + numOf(e) : ''); $('#cNext').hidden = !eps()[eps().indexOf(live()) + 1];
  d = null; load(e).then(x => { if (ep === e) { d = x; drawTl(); } });
  v.volume = S.state.settings.volume; $('#cVol').value = v.volume; night(S.state.settings.night); scenesStrip(); wantAt = at;
  const x = await api.tracks(e.id).catch(() => null); if (ep !== e || !open) return; tr = x || { audio: [], levels: [0], video: null, duration: 0, subs: [] };
  const p = S.serie.pref || {}; subList = tr.subs; delay = p.delay || 0; sub.size = S.state.settings.subSize; $('#cSub').hidden = false; $('#cAud').hidden = tr.audio.length < 2;
  aud = pickAudio(p.a); const s = pickSub(p.s); subId = s && s.image ? s.id : null; lvl = subId ? 2 : tr.levels[aud] || 0; source(at); v.play().catch(() => {}); if (s && !s.image) setSub(s.id);
}
let wantAt = 0;
/* kaynak: 0 dosyanın kendisi, 1 sesi çevrilmiş, 2 görüntüsü de çevrilmiş akış */
function cut() { if (feed) { feed.close(); feed = null; } vdur = 0; }
function source(at) {
  cut(); wantAt = at; const e = ep; if (!lvl) { v.src = 'serit://app/media/' + e.id; v.currentTime = at; return; }
  vdur = tr.duration || (e.meta ? e.meta.duration : 0); const L = lvl, a = aud, b = L === 2 && subId && subId[0] === 'i' ? subId.slice(2) : -1;
  if (!vdur) return broken(); feed = new Akis(v, s => `serit://app/akis/${e.id}?t=${s.toFixed(3)}&a=${a}&s=${b}&l=${L}`, vdur, clamp(at, 0, vdur - .5), () => harder());
}
function harder() { // oynatılamadıysa bir üst çeviriye geç
  if (!open || !ep) return; const at = v.currentTime || wantAt; if (!tr || !tr.video || lvl >= 2) return broken(); lvl = lvl === 0 && tr.copy ? 1 : 2; const go = !v.paused || v.error; source(at); if (go) v.play().catch(() => {});
  if (lvl === 2) note(t('Bu video çevrilerek oynatılıyor'));
}
const broken = () => note(t('Bu dosya burada oynatılamıyor'), t('Varsayılan oynatıcıda aç'), () => { api.external(ep.id); closePlayer(); });
/* seçimler dizi boyunca hatırlanır */
function pickAudio(p) { const A = tr.audio, f = p && (A.find(a => a.lang === p.lang && a.title === p.title) || A.find(a => p.lang && a.lang === p.lang)); if (f) return f.i; const d = A.find(a => a.def); return d ? d.i : 0; }
const subKey = s => s.file ? { file: true, tr: s.tr } : { lang: s.lang, title: s.title, image: s.image };
function pickSub(p) {
  if (!S.state.settings.subs || p && p.off) return null; const L = subList, full = L.filter(s => !s.forced), my = s => lang() === 'tr' ? s.tr : /^eng?$/.test(s.lang || '');
  if (p) { const f = L.find(s => p.file ? s.file && s.tr === p.tr : !s.file && s.lang === p.lang && s.title === p.title && s.image === !!p.image); if (f) return f; }
  return full.find(s => my(s) && !s.image) || full.find(my) || full.find(s => s.file) || full.find(s => !s.image) || null;
}
const subName = s => s.file ? (s.tr ? langName('tr') : s.name) : [s.lang ? langName(s.lang) : t('Dil {0}', s.n), s.title, s.image && t('resim')].filter(Boolean).join(', ');
const audName = a => [a.lang ? langName(a.lang) : t('Ses {0}', a.i + 1), a.title].filter(Boolean).join(', ');
const pref = o => { S.serie.pref = { ...S.serie.pref, ...o }; api.pref(S.serie.id, S.serie.pref); };
function setAudio(i) { if (i === aud) return; const at = v.currentTime, go = !v.paused; aud = i; pref({ a: { lang: tr.audio[i].lang, title: tr.audio[i].title } }); lvl = Math.max(subId && subId[0] === 'i' ? 2 : 0, tr.levels[i]); source(at); if (go) v.play().catch(() => {}); }
export async function closePlayer() {
  if (!open) return; keep(true); const at = v.currentTime || wantAt, e = live(); v.pause(); $('#menu').hidden = true; if (document.fullscreenElement || full) api.full(false);
  open = false; if (feed) feed.close(); api.lights(true); api.playing(false); const i = eps().findIndex(x => x.id === e.id); if (i >= 0 && i !== S.focus) { focusEp(i); S.pos = i; }
  focusTime(at); await new Promise(r => setTimeout(r, 90)); const p = fly(e, at, cardRect(), true); box.hidden = true; cut(); sub.clear(); v.removeAttribute('src'); v.load(); await p; $('#fly').hidden = true; $('#cv').focus({ preventScroll: true });
}
const D = () => vdur || (Number.isFinite(v.duration) && v.duration) || (ep.meta ? ep.meta.duration : 1);
function keep(now) { if (!ep || !v.duration || v.readyState < 1 || v.currentTime < 2) return; const dur = D(); if (!now && Math.abs(v.currentTime - saved) < 5) return; saved = v.currentTime; const end = ep.segs.find(s => s.kind === 'ending'); api.progress(ep.key, { t: saved, d: dur, w: saved > dur * .93 || !!(end && saved >= end.start) }); }

/* tekrarları atlama */
function guard() {
  if (v.seeking || v.paused) return; const now = v.currentTime, L = live().segs, s = L.find(x => now >= x.start - .15 && now < x.end - 1.5 && !allow.has(x.start)); if (!s) { if (!S.state.settings.skip && $('#note').dataset.k === 'ask') note(null); return; }
  if (!S.state.settings.skip) { if ($('#note').dataset.s !== String(s.start)) { note(t(SEG[s.kind]), t('Atla'), () => { v.currentTime = s.end; note(null); }, 'ask'); $('#note').dataset.s = s.start; } return; }
  const names = [s.kind], first = s; let to = s.end; for (const n of L) if (n.start > s.start && n.start < to + 12 && !allow.has(n.start)) { to = Math.max(to, n.end); names.push(n.kind); }
  v.currentTime = Math.min(to, D() - .3); const w = names.map(k => t(SEG[k])).join(t(' ve ')); note(t('{0} atlandı', w), t('Geri al'), () => { L.forEach(n => { if (n.start >= first.start && n.start < to) allow.add(n.start); }); v.currentTime = first.start; note(null); });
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
function tick() { if (!open || !ep) return; $('#tlHead').style.left = v.currentTime / D() * 100 + '%'; const s = clock(v.currentTime) + ' / ' + clock(D()); if ($('#cTime').textContent !== s) $('#cTime').textContent = s; sub.draw(v.currentTime - delay); }
(function loop() { requestAnimationFrame(loop); if (open && !box.hidden) tick(); })();
const tl = $('#tl'), tAt = e => { const r = tl.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * D(); }; let drag = false;
const seek = t => { t = clamp(t, 0, D() - .2); for (const s of live().segs) if (t >= s.start && t < s.end) allow.add(s.start); v.currentTime = t; };
tl.onpointerdown = e => { drag = true; tl.setPointerCapture(e.pointerId); seek(tAt(e)); }; tl.onpointerup = () => { drag = false; };
tl.onpointermove = e => { const at = tAt(e), tip = $('#tlTip'), w = 260; tip.hidden = false; const f = tip.querySelector('.fr'); f.style.width = w + 'px'; f.style.height = w * 9 / 16 + 'px'; paint(f, ep, at, w); const s = live().segs.find(x => at >= x.start && at < x.end); tip.querySelector('b').textContent = clock(at) + (s ? ', ' + lower(t(SEG[s.kind])) : ''); tip.style.left = clamp(e.clientX - tl.getBoundingClientRect().left, w / 2, tl.clientWidth - w / 2) + 'px'; if (drag) seek(at); };
tl.onpointerleave = () => { $('#tlTip').hidden = true; };

/* durunca: çevredeki sahneler */
function scenesStrip() {
  const n = $('#scenes'); n.replaceChildren(); if (!ep || !ep.meta || !v.paused) return; const at = v.currentTime || wantAt, w = 184, all = [0]; for (const s of ep.meta.scenes) if (s - all[all.length - 1] >= 5) all.push(s);
  let c = 0; while (c + 1 < all.length && all[c + 1] <= at) c++; const half = Math.min(4, Math.floor((innerWidth - 80) / (w + 8) / 2 - .5)); let a = clamp(c - half, 0, Math.max(0, all.length - 2 * half - 1));
  for (let i = a; i < Math.min(all.length, a + 2 * half + 1); i++) { const b = el('button', { className: i === c ? 'simdi' : '', 'aria-label': t('{0} sahnesi', clock(all[i])), title: clock(all[i]), on: { click: () => { seek(all[i] + .3); v.play(); } } }); b.append(still(ep, all[i] + 1.6, w)); n.append(b); }
}
/* gece sesi: patlamaları kısar, fısıltıları yükseltir */
function night(on) {
  $('#cNight').setAttribute('aria-pressed', !!on); if (!on && !au) return;
  if (!au) { const c = new AudioContext(), src = c.createMediaElementSource(v), cp = c.createDynamicsCompressor(), g = c.createGain(); cp.threshold.value = -38; cp.knee.value = 18; cp.ratio.value = 7; cp.attack.value = .004; cp.release.value = .28; au = { c, src, cp, g }; cp.connect(g); g.connect(c.destination); }
  au.c.resume(); au.src.disconnect(); if (on) { au.g.gain.value = 1.7; au.src.connect(au.cp); } else au.src.connect(au.c.destination);
}
async function setSub(id) {
  const was = subId, img = x => !!x && x[0] === 'i'; subId = id; sub.clear(); if (img(id) || img(was)) { const at = v.currentTime, go = !v.paused; lvl = img(id) ? 2 : tr.levels[aud]; source(at); if (go) v.play().catch(() => {}); }
  if (id && !img(id)) { const e = ep, c = await api.sub(e.id, id); if (ep === e && subId === id) sub.set(c); }
}
function menu(items, x) { const m = $('#menu'); if (!m.hidden) { m.hidden = true; return; } m.replaceChildren(...items); m.hidden = false; }
const item = (label, on, act) => el('button', { textContent: label, role: 'menuitemradio', 'aria-checked': !!on, on: { click: () => { act(); $('#menu').hidden = true; } } });
const step = (label, val, dn, up) => { const b = el('b', { textContent: val() }), f = g => () => { g(); b.textContent = val(); }; return el('div', { className: 'adim' }, el('span', { textContent: label }), el('button', { textContent: '−', 'aria-label': t('{0}, azalt', label), on: { click: f(dn) } }), b, el('button', { textContent: '+', 'aria-label': t('{0}, artır', label), on: { click: f(up) } })); };
const SIZES = [.75, 1, 1.25, 1.5, 1.8], size = n => { const i = clamp(SIZES.indexOf(sub.size) + n, 0, SIZES.length - 1); sub.size = SIZES[i]; S.state.settings.subSize = sub.size; box.style.setProperty('--alt', sub.size); api.set('subSize', sub.size); };
const late = n => { delay = clamp(Math.round((delay + n) * 10) / 10, -60, 60); pref({ delay }); }, dec = n => String(n).replace('.', lang() === 'tr' ? ',' : '.');
$('#cSub').onclick = () => menu([item(t('Kapalı'), !subId, () => { setSub(null); pref({ s: { off: true } }); }), ...subList.map(s => item(subName(s), subId === s.id, () => { setSub(s.id); pref({ s: subKey(s) }); if (!S.state.settings.subs) api.set('subs', true); })), ...(subList.length ? [step(t('Boyut'), () => pct(sub.size), () => size(-1), () => size(1)), step(t('Gecikme'), () => t('{0} sn', dec(delay)), () => late(-.1), () => late(.1))] : [el('p', { textContent: t('Bu bölümde altyazı bulunamadı.') })])]);
$('#cAud').onclick = () => menu(tr.audio.map(a => item(audName(a), a.i === aud, () => setAudio(a.i))));
/* tekrar sınırlarını elle düzeltme */
function fixSeg(kind, side) {
  const L = live().segs.map(s => ({ ...s })), now = Math.round(v.currentTime * 10) / 10, far = x => x.start <= now && now <= x.end ? 0 : Math.min(Math.abs(x.start - now), Math.abs(x.end - now)), s = L.filter(x => x.kind === kind).sort((a, b) => far(a) - far(b))[0]; let n;
  if (s) { s[side] = now; if (s.end - s.start < 5) { if (side === 'start') s.end = Math.min(D(), now + 90); else s.start = Math.max(0, now - 90); } n = L; } else n = [...L, side === 'start' ? { kind, start: now, end: Math.min(D(), now + 90) } : { kind, start: Math.max(0, now - 90), end: now }];
  allow.add(now); for (const x of n) allow.add(x.start); saveSegs(n); const x = s || n.at(-1); note(t('{0}: {1} ile {2} arası', t(SEG[kind]), clock(x.start), clock(x.end)));
}
function saveSegs(l) { const L = live(); L.segs = l || []; api.segs(L.key, l); drawTl(); }
$('#cSeg').onclick = () => { const now = v.currentTime, here = live().segs.find(s => now >= s.start - .5 && now <= s.end + .5); menu([el('p', { textContent: t('Şu an: {0}', clock(now)) }), ...['opening', 'ending'].flatMap(k => [item(t('{0} burada başlıyor', t(SEG[k])), false, () => fixSeg(k, 'start')), item(t('{0} burada bitiyor', t(SEG[k])), false, () => fixSeg(k, 'end'))]), ...(here ? [item(t('Bu bir tekrar değil'), false, () => { saveSegs(live().segs.filter(s => s !== here)); note(t('Artık atlanmayacak')); })] : []), ...(live().fixed ? [item(t('Otomatik bulunana dön'), false, () => { saveSegs(null); })] : [])]); };
const RATES = [1, 1.25, 1.5, 1.75, 2, .75], speed = () => { v.playbackRate = v.defaultPlaybackRate = RATES[(RATES.indexOf(v.playbackRate) + 1) % RATES.length]; $('#cRate').textContent = dec(v.playbackRate) + 'x'; };
async function mark() { const L = live(), at = Math.round(v.currentTime * 10) / 10, near = L.marks.find(m => Math.abs(m - at) < 2), l = near != null ? L.marks.filter(m => m !== near) : [...L.marks, at]; L.marks = l; await api.marks(L.key, l); drawTl(); note(near != null ? t('İşaret kaldırıldı') : t('{0} işaretlendi', clock(at))); }
async function shot() { if (!v.videoWidth) return; const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); const b = await new Promise(r => c.toBlob(r, 'image/png')); if (!b) return; const f = await api.shot(`${S.serie.title} ${numOf(ep)} ${clock(v.currentTime)}`, await b.arrayBuffer()); note(t('Kare Resimler klasörüne kaydedildi'), t('Göster'), () => api.reveal(f)); }
function next(auto) { const L = eps(), i = L.findIndex(e => e.id === ep.id), n = L[i + 1]; if (!n) { if (auto) closePlayer(); return; } keep(true); play(n, resume(n)); note(numOf(n) ? t('Şimdi {0}. bölüm', numOf(n)) : t('Şimdi {0}', n.name)); }
let full = false; api.onFull(x => { full = x; setTimeout(drawTl, 200); });
const toggle = () => v.paused ? v.play() : v.pause();
$('#cPlay').onclick = toggle; $('#cNext').onclick = () => next(); $('#cMark').onclick = mark; $('#cShot').onclick = shot; $('#cRate').onclick = speed; $('#cFull').onclick = () => api.full(!full); $('#pBack').onclick = closePlayer;
$('#cNight').onclick = () => { const on = !S.state.settings.night; S.state.settings.night = on; api.set('night', on); night(on); }; $('#cVol').oninput = e => { v.volume = +e.target.value; }; $('#cVol').onchange = () => api.set('volume', v.volume);
v.onplay = () => { $('#cPlay').innerHTML = ICON.pause; box.classList.remove('dur'); poke(); }; v.onpause = () => { $('#cPlay').innerHTML = ICON.play; if (!open || v.ended) return; scenesStrip(); box.classList.add('dur'); poke(); keep(true); };
v.onseeked = () => { if (v.paused) scenesStrip(); }; v.ontimeupdate = () => { guard(); keep(); }; v.onended = () => { if (vdur && v.currentTime < vdur - 5) return; next(true); }; v.onloadedmetadata = () => { drawTl(); if (!v.videoWidth && tr && tr.video) harder(); }; // görüntü çözülemiyorsa çevir
v.onerror = () => { if (open && v.getAttribute('src')) harder(); };
v.onclick = toggle; v.ondblclick = () => api.full(!full); addEventListener('resize', () => { if (open) drawTl(); });
function poke() { box.classList.remove('bos'); clearTimeout(idleT); idleT = setTimeout(() => { if (!v.paused && $('#menu').hidden && !drag) box.classList.add('bos'); }, 2600); }
box.tabIndex = -1; box.onpointermove = poke; api.onState(() => { if (open) setTimeout(drawTl, 0); });
addEventListener('keydown', e => {
  if (!open) return; const k = e.key.toLowerCase(); if ((k === ' ' || k === 'enter') && e.target.matches('button')) return; if (e.target === $('#cVol') && k.startsWith('arrow')) return;
  const map = { ' ': toggle, k: toggle, arrowleft: () => seek(v.currentTime - (e.shiftKey ? 30 : 5)), arrowright: () => seek(v.currentTime + (e.shiftKey ? 30 : 5)), arrowup: () => { v.volume = clamp(v.volume + .05, 0, 1); $('#cVol').value = v.volume; }, arrowdown: () => { v.volume = clamp(v.volume - .05, 0, 1); $('#cVol').value = v.volume; }, f: () => api.full(!full), n: () => next(), m: mark, s: shot, g: () => $('#cNight').click(), a: () => { if (tr && tr.audio.length > 1) { const i = (aud + 1) % tr.audio.length; setAudio(i); note(audName(tr.audio[i])); } }, c: () => { const L = [null, ...subList], s = L[(L.findIndex(x => (x && x.id) === (subId || null)) + 1 || 1) % L.length] || null; setSub(s && s.id); pref({ s: s ? subKey(s) : { off: true } }); note(s ? subName(s) : t('Altyazı kapalı')); }, ',': () => { v.pause(); v.currentTime -= 1 / 24; }, '.': () => { v.pause(); v.currentTime += 1 / 24; }, escape: () => !$('#menu').hidden ? $('#menu').hidden = true : full ? api.full(false) : closePlayer() };
  if (map[k]) { e.preventDefault(); map[k](); poke(); }
});

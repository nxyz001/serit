// Pencereler: başlıklar, bölümler, klasörler, ayarlar, hakkında
import { S, clock, span, eps, numOf, seen, focusEp, start, pickSerie, wake, load, SEG } from './app.js';
import { el, t, pct, lower, lang } from './dil.js';
const $ = s => document.querySelector(s), dlg = $('#dlg'); dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); dlg.addEventListener('close', () => { $('#cv').focus({ preventScroll: true }); redraw = null; });
let redraw = null; export const refresh = () => { if (dlg.open && redraw) redraw(); };
const btn = (cls, text, f, o = {}) => el('button', { className: cls, textContent: text, ...o, on: { click: f } }), close = () => btn('txt', t('Kapat'), () => dlg.close());
const show = (label, ...n) => { dlg.setAttribute('aria-label', label); dlg.classList.remove('genis'); dlg.replaceChildren(...n); if (!dlg.open) dlg.showModal(); };
const TYPE = { anime: 'Anime', series: 'Dizi', movie: 'Film' };
const select = (label, val, opts, f) => { const s = el('select', { 'aria-label': label, on: { change: () => f(s.value) } }, ...opts.map(([v, x]) => el('option', { value: v, textContent: x, selected: v === val }))); return s; };
const toggle = (label, note, val, f) => { const b = el('button', { className: 'switch sira', role: 'switch', 'aria-checked': !!val, on: { click: () => { const n = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', n); f(n); } } }, el('i'), el('span', {}, label, note ? el('small', { textContent: note }) : '')); return b; };

/* başlık seçme */
export function titles() {
  const list = el('div'), q = el('input', { type: 'search', placeholder: t('Ara'), 'aria-label': t('Başlık ara') }), last = s => s.eps.reduce((a, e) => Math.max(a, e.progress ? e.progress.at || 0 : 0), 0);
  const order = { new: (a, b) => b.added - a.added, name: (a, b) => a.title.localeCompare(b.title, lang(), { numeric: true }), seen: (a, b) => last(b) - last(a) || b.added - a.added };
  const draw = () => { const L = S.state.series.filter(s => lower(s.title).includes(lower(q.value))).sort(order[S.state.settings.sort]); list.replaceChildren(...L.map(s => { const left = s.eps.filter(e => !seen(e)).length; return el('button', { className: 'row', on: { click: () => { dlg.close(); pickSerie(s); } } }, el('span', { textContent: s.title }), el('small', { textContent: s.type === 'movie' ? t('film') : left ? t('{0} bölüm, {1} izlenmedi', s.eps.length, left) : t('{0} bölüm, hepsi izlendi', s.eps.length) })); }), ...(L.length ? [] : [el('p', { textContent: t('Bu adla bir şey yok.') })])); };
  const sort = select(t('Sıralama'), S.state.settings.sort, [['new', t('Son eklenen önce')], ['seen', t('Son izlenen önce')], ['name', t('Ada göre')]], v => { S.state.settings.sort = v; api.set('sort', v); draw(); });
  q.oninput = draw; draw(); show(t('Başlıklar'), el('div', { className: 'ara' }, q, sort), list); q.focus();
}

/* bölüm listesi: izledim işareti ve yanlışı düzeltme. Üç boyutlu sahne olmadan da kullanılabilir. */
export function list() {
  if (!S.serie) return; const id = S.serie.id;
  const draw = () => {
    const s = S.state.series.find(x => x.id === id); if (!s) return dlg.close(); const keepY = dlg.scrollTop, act = document.activeElement && document.activeElement.dataset.k;
    const name = el('input', { type: 'text', value: s.title, 'aria-label': t('Başlık'), maxLength: 200, on: { change: () => api.fixSeries(id, { title: name.value }) } }); name.dataset.k = 'ad';
    const rows = s.eps.map((e, i) => {
      const n = el('input', { type: 'number', min: 0, step: 'any', value: e.n ?? '', 'aria-label': t('Bölüm numarası'), on: { change: () => n.value !== '' && api.fixEp(e.key, { n: +n.value }) } }), w = seen(e); n.dataset.k = 'n' + i;
      const c = btn('txt', w ? t('İzlemedim yap') : t('İzledim yap'), () => api.watched([e.key], !w), { 'aria-pressed': w }); c.dataset.k = 'w' + i;
      const p = btn('ad', e.name, () => { dlg.close(); focusEp(i); start(); }, { title: t('İzle') }); p.dataset.k = 'p' + i;
      return el('div', { className: 'row bolum' }, s.type === 'movie' ? '' : n, p, el('small', { textContent: e.status === 'error' ? t('okunamadı') : e.meta ? clock(e.meta.duration) : t('sırada') }), c);
    });
    const cur = S.focus, all = s.eps.every(seen);
    show(t('Bölümler'), el('div', { className: 'baslik' }, name, select(t('Tür'), s.type, Object.entries(TYPE).map(([k, v]) => [k, t(v)]), v => api.fixSeries(id, { type: v }))),
      el('p', { textContent: t('Adı, türü ya da bölüm numarası yanlışsa buradan düzelt. Dosyaların adı değişmez.') }), ...rows,
      el('div', { className: 'foot' }, btn('solid', all ? t('Hepsini izlemedim yap') : t('Hepsini izledim yap'), () => api.watched(s.eps.map(e => e.key), !all)), cur > 0 ? btn('txt', t('Seçili bölümden öncekileri izledim yap'), () => api.watched(s.eps.slice(0, cur).map(e => e.key), true)) : '', btn('txt', t('Poster kaydet'), () => poster(s)), s.renamed ? btn('txt', t('Özgün ada dön'), () => api.fixSeries(id, { title: '' })) : '', close()));
    dlg.classList.add('genis'); dlg.scrollTop = keepY; if (act) dlg.querySelector(`[data-k="${act}"]`)?.focus({ preventScroll: true });
  };
  draw(); redraw = draw; dlg.querySelector(`[data-k="p${S.focus}"]`)?.focus();
}

/* sezonun renk şeridini resim olarak kaydet */
export async function poster(s) {
  const L = s.eps.filter(e => e.meta); if (!L.length) return; const W = 2400, M = 120, row = Math.max(26, Math.min(150, Math.floor(2600 / L.length))), gap = Math.round(row * .22), top = 330, H = top + L.length * (row + gap) + 130, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#d3dadd'; g.fillRect(0, 0, W, H); g.fillStyle = '#16202b'; g.textBaseline = 'alphabetic'; g.font = '700 118px Bahnschrift,"Segoe UI",sans-serif'; g.fillText(s.title, M, 205, W - 2 * M);
  g.font = '400 34px Bahnschrift,"Segoe UI",sans-serif'; g.fillStyle = '#4d5b67'; g.fillText((s.type === 'movie' ? '' : t('{0} bölüm', L.length) + ', ') + span(L.reduce((a, e) => a + e.meta.duration, 0)), M, 268);
  const max = Math.max(...L.map(e => e.meta.duration)), num = s.type !== 'movie', x0 = num ? M + 110 : M;
  for (let i = 0; i < L.length; i++) {
    const e = L[i], d = await load(e), y = top + i * (row + gap), w = (W - M - x0) * e.meta.duration / max; if (!d.full) continue;
    const im = new ImageData(d.cards, 18); im.data.set(d.rgba); const o = new OffscreenCanvas(d.cards, 18); o.getContext('2d').putImageData(im, 0, 0); const cw = w / d.cards;
    for (let k = 0; k < d.cards; k++) { const h = Math.max(.14, Math.min(1, d.loud[k] / 1.14)) * row; g.drawImage(o, k, 0, 1, 18, x0 + k * cw, y + row - h, Math.max(1, cw * .82), h); }
    if (num) { g.fillStyle = '#16202b'; g.font = `600 ${Math.min(44, row * .6)}px Bahnschrift,"Segoe UI",sans-serif`; g.textAlign = 'right'; g.fillText(numOf(e), x0 - 24, y + row - 2); g.textAlign = 'left'; }
  }
  const b = await new Promise(r => c.toBlob(r, 'image/png')), f = await api.shot(s.title + ' poster', await b.arrayBuffer()); api.reveal(f);
}

/* klasörler */
export function roots() {
  const draw = () => show(t('Klasörler'), el('h2', { textContent: t('Klasörler') }), el('p', { textContent: t('Buradaki videolar okunur, hiçbiri değiştirilmez ya da taşınmaz. Listeden çıkardığın klasörün küçük resimleri silinir, kaldığın yerler durur.') }),
    ...S.state.roots.map(r => el('div', { className: 'row klasor' }, el('span', {}, r.path, r.ok ? '' : el('small', { className: 'yok', textContent: t('Şu an bulunamıyor. Diski tak ya da yeni yerini göster.') })), select(t('Tür'), r.type, Object.entries(TYPE).map(([k, v]) => [k, t(v)]), v => api.rootType(r.path, v)), r.ok ? '' : btn('txt', t('Yeni yerini göster'), () => api.rootMove(r.path)), btn('txt', t('Listeden çıkar'), () => api.dropRoot(r.path)))),
    el('div', { className: 'foot' }, btn('solid', t('Klasör ekle'), () => api.pick()), close()));
  draw(); redraw = draw; dlg.classList.add('genis');
}

/* ayarlar */
export function settings() {
  const s = S.state.settings, set = k => v => { s[k] = v; api.set(k, v); }, msg = el('p', { role: 'status', className: 'durum' }), row = (label, ...c) => el('div', { className: 'row' }, el('span', { textContent: label }), ...c); redraw = null;
  const box = el('div', { className: 'onay' }), ask = (...n) => { box.replaceChildren(...n); box.scrollIntoView({ block: 'nearest' }); box.querySelector('input,button')?.focus(); }, pass = label => el('input', { type: 'password', 'aria-label': label, placeholder: label, autocomplete: 'off' });
  const sure = (text, label, f) => ask(el('p', { textContent: text }), el('div', { className: 'foot' }, btn('solid', label, async () => { box.replaceChildren(); await f(); }), btn('txt', t('Vazgeç'), () => box.replaceChildren())));
  const save = () => { const p = pass(t('Parola (istersen)')); ask(el('p', { textContent: t('Yedekte klasör adların ve izleme geçmişin bulunur. Parola koyarsan dosyayı ele geçiren okuyamaz. Parolayı unutursan yedek açılamaz.') }), p, el('div', { className: 'foot' }, btn('solid', t('Yedeği kaydet'), async () => { const f = await api.export(p.value).catch(() => false); box.replaceChildren(); msg.textContent = f ? t('{0} kaydedildi.', f) : f === false ? t('Yedek kaydedilemedi.') : ''; }), btn('txt', t('Vazgeç'), () => box.replaceChildren()))); };
  const read = async pw => { const r = await api.import(pw).catch(() => ({ error: 'bad' })); if (r.cancel) return; if (r.ok != null) { box.replaceChildren(); msg.textContent = t('Yedek geri yüklendi.'); return; } if (r.error === 'bad') { box.replaceChildren(); msg.textContent = t('Bu dosya bir Şerit yedeği değil ya da bozuk.'); return; } const p = pass(t('Yedeğin parolası')); ask(el('p', { textContent: r.error ? t('Parola yanlış. Yeniden dene.') : t('Bu yedek parolalı.') }), p, el('div', { className: 'foot' }, btn('solid', t('Aç'), () => read(p.value)), btn('txt', t('Vazgeç'), () => box.replaceChildren()))); };
  show(t('Ayarlar'), el('h2', { textContent: t('Ayarlar') }),
    row(t('Dil'), select(t('Dil'), s.lang, [['auto', t('Windows ile aynı')], ['tr', 'Türkçe'], ['en', 'English']], async v => { await api.set('lang', v); location.reload(); })),
    row(t('Altyazı boyutu'), select(t('Altyazı boyutu'), String(s.subSize), [.75, 1, 1.25, 1.5, 1.8].map(x => [String(x), pct(x)]), v => set('subSize')(+v))),
    toggle(t('Tekrarları atla'), t('Opening, ending ve önceki bölümün özeti'), s.skip, set('skip')),
    toggle(t('Yeni bölümleri arka planda çözümle'), t('Kapalıyken renk şeridi ve atlama yeni bölümlerde çalışmaz'), s.analyze, set('analyze')),
    toggle(t('Pildeyken yalnızca baktığım bölümü çözümle'), '', s.battery, set('battery')),
    toggle(t('Gizli izleme'), t('Şerit kapanana kadar kaldığın yer kaydedilmez'), S.state.secret, v => { S.state.secret = v; api.secret(v); }),
    el('div', { className: 'foot' }, btn('txt', t('Kayıtları yedekle'), save), btn('txt', t('Yedekten geri yükle'), () => read(null))),
    el('div', { className: 'foot' }, btn('txt', t('İzleme geçmişini sil'), () => sure(t('Bütün başlıklardaki kaldığın yer ve izledim işaretleri silinecek. Bu geri alınamaz.'), t('Geçmişi sil'), async () => { await api.forget(); msg.textContent = t('Geçmiş silindi.'); })), btn('txt', t('Her şeyi sil'), () => sure(t('Klasör listesi, geçmiş, işaretler, düzeltmeler ve küçük resimler silinecek; Şerit sıfırdan açılacak. Videolarına dokunulmaz. Bu geri alınamaz.'), t('Her şeyi sil ve yeniden aç'), () => api.wipe()))),
    msg, box, el('div', { className: 'foot' }, btn('solid', t('Kapat'), () => dlg.close()), btn('txt', t('Hakkında ve gizlilik'), about)));
}

/* hakkında */
export async function about() {
  redraw = null; const a = await api.about(), g = a.gpu || {}, info = [`Şerit ${a.version}`, `Electron ${a.electron}, Chromium ${a.chrome}`, a.os, `RAM ${a.ram} GB`, `WebGL2 ${g.webgl2 || g.webgl}, video ${g.video_decode}`, t('{0} başlık, {1} bölüm', a.series, a.eps), ...a.errors].join('\n'), msg = el('p', { role: 'status', className: 'durum' }), area = el('textarea', { readOnly: true, value: info, rows: 7, 'aria-label': t('Sorun bildirirken eklenecek bilgi') });
  show(t('Hakkında'), el('h2', { textContent: 'Şerit ' + a.version }),
    el('h3', { textContent: t('Gizlilik') }), el('p', { textContent: t('Şerit internete bağlanmaz. Hesap, reklam ve izleme yoktur. Videoların ve geçmişin bilgisayarından çıkmaz. Kayıtlar ve küçük resimler Windows hesabına bağlı bir anahtarla şifrelenir. Bu bilgisayarda senin hesabınla çalışan kötü bir program yine de okuyabilir.') }),
    el('h3', { textContent: t('Lisanslar') }), el('p', { textContent: t('Video okuma ve çevirme için FFmpeg kullanılır (LGPL 3.0). Pencere altyapısı Electron ve Chromium’dur.') }), el('div', { className: 'foot dar' }, btn('txt', t('FFmpeg bilgisi'), () => api.license('ffmpeg')), btn('txt', 'LGPL 3.0', () => api.license('lgpl')), btn('txt', t('Chromium lisansları'), () => api.license('chromium'))),
    el('h3', { textContent: t('Sorun bildirme') }), el('p', { textContent: t('Bir sorunu anlatırken aşağıdaki bilgiyi ekleyebilirsin. İçinde dosya adı ya da klasör yolu yoktur; kendiliğinden hiçbir yere gönderilmez.') }), area,
    el('div', { className: 'foot' }, btn('solid', t('Bilgiyi kopyala'), () => { area.select(); document.execCommand('copy'); msg.textContent = t('Kopyalandı.'); }), btn('txt', t('Geri'), settings), close()), msg);
}

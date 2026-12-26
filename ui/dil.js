// Metinler Türkçe yazılır; İngilizce karşılıkları burada. {0}, {1}: araya giren değerler.
import EN from './en.js';
export const el = (t, o = {}, ...c) => { const e = document.createElement(t); for (const [k, v] of Object.entries(o)) k === 'on' ? Object.entries(v).forEach(([n, f]) => e.addEventListener(n, f)) : k in e && k !== 'style' ? e[k] = v : e.setAttribute(k, v); e.append(...c); return e; };
let en = false; export const lang = () => en ? 'en' : 'tr';
export const missing = new Set();
export function t(s, ...a) { let r = s; if (en) { r = EN[s]; if (r == null) { missing.add(s); r = s; } } return a.length ? r.replace(/\{(\d)\}/g, (_, i) => a[i]) : r; }
export const pct = x => en ? Math.round(x * 100) + '%' : '%' + Math.round(x * 100);
export const lower = s => s.toLocaleLowerCase(lang());
export function useLang(set, system) { // sayfadaki sabit metinleri de çevirir
  en = (set === 'tr' || set === 'en' ? set : /^tr/i.test(system) ? 'tr' : 'en') === 'en'; document.documentElement.lang = lang(); if (!en) return;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode, s = n.data.trim(); if (s && !/^[\d.x]+$/.test(s) && n.parentElement.tagName !== 'SCRIPT') n.data = t(s); }
  for (const n of document.querySelectorAll('[aria-label]')) n.setAttribute('aria-label', t(n.getAttribute('aria-label')));
}
const L3 = { tur: 'tr', eng: 'en', jpn: 'ja', ger: 'de', deu: 'de', fre: 'fr', fra: 'fr', spa: 'es', ita: 'it', rus: 'ru', ara: 'ar', por: 'pt', kor: 'ko', chi: 'zh', zho: 'zh', pol: 'pl', dut: 'nl', nld: 'nl', hin: 'hi', swe: 'sv', ukr: 'uk', ind: 'id', vie: 'vi', tha: 'th' };
export function langName(c) { try { const n = new Intl.DisplayNames([lang()], { type: 'language' }).of(L3[c] || c); return n[0].toLocaleUpperCase(lang()) + n.slice(1); } catch { return c; } }

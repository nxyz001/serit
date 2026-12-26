'use strict';
// Altyazıları (dosya ya da video içi) tek biçime çevirir: { w, h, cues: [{ s, e, t, top, ... }] }
const fsp = require('fs/promises');
const { input, run } = require('./ff');

function decode(b) {
  if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/^\uFEFF/, ''); } catch { return new TextDecoder('windows-1254').decode(b); }
}
const time = s => { const p = s.trim().replace(',', '.').split(':').map(Number); return p.reduce((a, b) => a * 60 + b, 0); };
const num = (x, a, b, d = 0) => { x = parseFloat(x); return Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : d; };

/* ---- ASS ---- */
const colour = s => { const h = /([0-9a-f]{1,8})/i.exec(String(s).replace(/&H/i, '')); if (!h) return null; const n = parseInt(h[1], 16); return [n & 255, n >> 8 & 255, n >> 16 & 255].join(); };
const SSA_AN = { 1: 1, 2: 2, 3: 3, 5: 7, 6: 8, 7: 9, 9: 4, 10: 5, 11: 6 };
const table = (text, sec, key) => { // [Bölüm] içindeki "Format:" ve satırlar
  const m = new RegExp('^\\[' + sec + '\\][^\\n]*\\n([\\s\\S]*?)(?=^\\[|(?![\\s\\S]))', 'mi').exec(text); if (!m) return { f: null, rows: [] };
  const f = /^Format:(.*)$/mi.exec(m[1]); return { f: f && f[1].split(',').map(x => x.trim().toLowerCase()), rows: m[1].split('\n').filter(l => l.startsWith(key)).map(l => l.slice(key.length)) };
};
function styles(text) {
  const map = new Map();
  for (const [sec, old] of [['V4\\+ Styles', false], ['V4 Styles', true]]) {
    const { f, rows } = table(text, sec, 'Style:'); if (!f) continue;
    for (const r of rows) {
      const p = r.split(','), g = k => (p[f.indexOf(k)] || '').trim(), a = num(g('alignment'), 1, 11, 2);
      map.set(g('name').replace(/^\*/, ''), { fn: g('fontname').replace(/^@/, '').slice(0, 60), fs: num(g('fontsize'), 1, 1000, 40), c: colour(g('primarycolour')) || '255,255,255', oc: colour(g('outlinecolour')) || '0,0,0', bo: num(g('outline'), 0, 40, 2), b: g('bold') === '-1' || g('bold') === '1', i: g('italic') === '-1' || g('italic') === '1', an: old ? SSA_AN[a] || 2 : a, ml: num(g('marginl'), 0, 5000), mr: num(g('marginr'), 0, 5000), mv: num(g('marginv'), 0, 5000) });
    }
  }
  return map;
}
function assCue(body, st) {
  const base = { ...st }, o = { an: st.an }, runs = []; let cur = { ...base }, plain = '', draw = false;
  for (const part of body.split(/(\{[^}]*\})/)) {
    if (!part) continue;
    if (part[0] === '{' && part.endsWith('}')) {
      const tags = part.replace(/\\t\((?:[^()]|\([^()]*\))*\)/g, ''); // hareketli geçişler: ilk hâli göster
      for (const m of tags.matchAll(/\\(pos|move|org|fade?|clip|iclip)\(([^)]*)\)|\\(alpha|1a|2a|3a|4a|1c|2c|3c|4c|an|fscx|fscy|fsp|frx|fry|frz|fr|fs|fn|fax|fay|blur|be|bord|xbord|ybord|shad|xshad|yshad|pbo|kf|ko|k|K|a|b|c|i|p|q|r|s|u)([^\\}]*)/g)) {
        const k = m[1] || m[3], v = (m[2] ?? m[4]).trim();
        if (k === 'pos') { const p = v.split(',').map(Number); if (p.length >= 2 && p.every(Number.isFinite)) o.pos = p.slice(0, 2); }
        else if (k === 'move') { const p = v.split(',').map(Number); if (p.length >= 4 && p.every(Number.isFinite)) { o.pos = p.slice(0, 2); o.move = p.slice(0, 6); } }
        else if (k === 'fad') { const p = v.split(',').map(Number); if (p.length === 2 && p.every(x => x >= 0)) o.fad = p; }
        else if (k === 'an') o.an = num(v, 1, 9, st.an); else if (k === 'a') o.an = SSA_AN[+v] || o.an;
        else if (k === 'frz' || k === 'fr') o.rot = num(v, -3600, 3600);
        else if (k === 'fs') { const n = parseFloat(v); if (/^[+-]/.test(v)) cur.fs = num(cur.fs * (1 + n / 10), 1, 1000, base.fs); else cur.fs = n > 0 ? num(n, 1, 1000) : base.fs; }
        else if (k === 'fscx' && !runs.length) o.sx = num(v, 1, 1000, 100) / 100; else if (k === 'fscy' && !runs.length) o.sy = num(v, 1, 1000, 100) / 100;
        else if (k === 'fn') cur.fn = v.replace(/^@/, '').slice(0, 60) || base.fn;
        else if (k === 'c' || k === '1c') cur.c = colour(v) || base.c; else if (k === '3c') cur.oc = colour(v) || base.oc;
        else if (k === 'alpha' || k === '1a') { const h = /([0-9a-f]{1,2})/i.exec(v.replace(/&H/i, '')); cur.al = h ? 1 - parseInt(h[1], 16) / 255 : 1; }
        else if (k === 'bord') cur.bo = num(v, 0, 40, base.bo); else if (k === 'blur' || k === 'be') cur.bl = num(v, 0, 30);
        else if (k === 'b') cur.b = v === '1' || +v >= 600; else if (k === 'i') cur.i = v === '1';
        else if (k === 'r') cur = { ...base }; else if (k === 'p') draw = +v > 0;
      }
      continue;
    }
    if (draw) continue; const t = part.replace(/\\N|\\n/g, '\n').replace(/\\h/g, '\u00a0'); plain += t; runs.push({ t, fn: cur.fn, fs: cur.fs, c: cur.c, oc: cur.oc, bo: cur.bo, b: cur.b, i: cur.i, al: cur.al, bl: cur.bl });
  }
  if (!plain.trim()) return null;
  return { t: plain.trim(), top: o.an >= 7, ...o, runs };
}
function parseAss(text) {
  const st = styles(text), def = st.get('Default') || { fn: '', fs: 40, c: '255,255,255', oc: '0,0,0', bo: 2, b: false, i: false, an: 2, ml: 0, mr: 0, mv: 0 }, cues = [];
  const { f, rows } = table(text, 'Events', 'Dialogue:'), fmt = f || 'layer,start,end,style,name,marginl,marginr,marginv,effect,text'.split(','), n = fmt.length, ix = k => fmt.indexOf(k);
  const lines = rows.length ? rows : text.split('\n').filter(l => l.startsWith('Dialogue:')).map(l => l.slice(9));
  for (const l of lines) {
    const p = l.split(','), s = st.get((p[ix('style')] || '').trim().replace(/^\*/, '')) || def, c = assCue(p.slice(n - 1).join(','), s); if (!c) continue;
    const mg = (k, d) => num(p[ix(k)], 0, 5000) || d;
    cues.push({ s: time(p[ix('start')]), e: time(p[ix('end')]), la: num(p[ix('layer')], -1e4, 1e4), ml: mg('marginl', s.ml), mr: mg('marginr', s.mr), mv: mg('marginv', s.mv), ...c });
  }
  const g = k => num((new RegExp('^' + k + ':\\s*(\\d+)', 'mi').exec(text) || [])[1], 1, 20000); let w = g('PlayResX'), h = g('PlayResY');
  if (!h) h = w ? Math.round(w * 3 / 4) : 288; if (!w) w = Math.round(h * 4 / 3); return { w, h, cues };
}

function parse(text) {
  text = text.replace(/\r/g, ''); let r = { w: 0, h: 0, cues: [] };
  if (/^\s*\[script info\]/i.test(text) || /^Dialogue:/m.test(text)) r = parseAss(text);
  else for (const b of text.split(/\n[ \t]*\n/)) {
    const ls = b.split('\n'), i = ls.findIndex(x => x.includes('-->')); if (i < 0) continue;
    const [a, z] = ls[i].split('-->'), raw = ls.slice(i + 1).join('\n');
    const t = raw.replace(/<[^>]+>|\{\\[^}]*\}/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
    if (t) r.cues.push({ s: time(a), e: time(z.trim().split(/\s/)[0]), t, top: /\{\\an[789]\}/.test(raw), i: /^<i>[\s\S]*<\/i>$/.test(raw.trim()) });
  }
  r.cues = r.cues.filter(c => c.e > c.s).sort((a, b) => a.s - b.s).slice(0, 60000); return r;
}

// info: lib/stream.js bilgisi
function list(ep, info) {
  const res = (ep.subs || []).map(s => ({ id: 'f:' + s.path, name: s.name, tr: s.lang === 'TR', file: true }));
  for (const s of info.subs) if (s.kind) res.push({ id: (s.kind === 'image' ? 'i:' : 'e:') + s.i, lang: s.lang, title: s.title, n: s.i + 1, image: s.kind === 'image', forced: s.forced, tr: /^tur?$/.test(s.lang || '') });
  return res;
}
async function load(bin, ep, id) {
  const none = { w: 0, h: 0, cues: [] };
  if (id.startsWith('f:')) { const p = id.slice(2); if (!(ep.subs || []).some(s => s.path === p)) return none; if ((await fsp.stat(p)).size > 30e6) return none; return parse(decode(await fsp.readFile(p))); }
  if (!/^e:\d+$/.test(id)) return none;
  const { out } = await run(bin, ['-v', 'error', '-nostdin', ...input(ep.path), '-map', '0:s:' + (parseInt(id.slice(2), 10) | 0), '-f', 'ass', 'pipe:1'], { timeout: 600000 });
  return parse(out.toString('utf8'));
}
module.exports = { list, load, parse };

'use strict';
// Altyazıları (dosya ya da video içi) tek biçime çevirir: [{ s, e, t, top }]
const { spawn } = require('child_process');
const fsp = require('fs/promises');
const path = require('path');
const TEXT = /^(ass|ssa|subrip|srt|webvtt|mov_text|text)$/;
const LANG = { tur: 'Türkçe', tr: 'Türkçe', eng: 'İngilizce', en: 'İngilizce', jpn: 'Japonca', ja: 'Japonca', ger: 'Almanca', deu: 'Almanca', fre: 'Fransızca', fra: 'Fransızca', spa: 'İspanyolca', ita: 'İtalyanca', rus: 'Rusça', ara: 'Arapça', por: 'Portekizce' };

function decode(b) {
  if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/^\uFEFF/, ''); } catch { return new TextDecoder('windows-1254').decode(b); }
}
const time = s => { const p = s.trim().replace(',', '.').split(':').map(Number); return p.reduce((a, b) => a * 60 + b, 0); };
function parse(text) {
  const cues = [];
  text = text.replace(/\r/g, '');
  if (/^\s*\[script info\]/i.test(text) || /^Dialogue:/m.test(text)) {
    const fmt = (/\[Events\][\s\S]*?^Format:(.*)$/mi.exec(text) || [, 'Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text'])[1].split(',').map(x => x.trim().toLowerCase());
    const si = fmt.indexOf('start'), ei = fmt.indexOf('end'), n = fmt.length;
    for (const l of text.split('\n')) {
      if (!l.startsWith('Dialogue:')) continue;
      const p = l.slice(9).split(','), body = p.slice(n - 1).join(',');
      if (/\\p[1-9]/.test(body)) continue;
      const t = body.replace(/\{[^}]*\}/g, '').replace(/\\N|\\n/g, '\n').replace(/\\h/g, ' ').trim();
      if (t) cues.push({ s: time(p[si]), e: time(p[ei]), t, top: /\\an[789]/.test(body) });
    }
  } else {
    for (const b of text.split(/\n[ \t]*\n/)) {
      const ls = b.split('\n'), i = ls.findIndex(x => x.includes('-->')); if (i < 0) continue;
      const [a, z] = ls[i].split('-->'), raw = ls.slice(i + 1).join('\n');
      const t = raw.replace(/<[^>]+>|\{\\[^}]*\}/g, '').replace(/&nbsp;/g, ' ').trim();
      if (t) cues.push({ s: time(a), e: time(z.trim().split(/\s/)[0]), t, top: /\{\\an[789]\}/.test(raw) });
    }
  }
  return cues.filter(c => c.e > c.s).sort((a, b) => a.s - b.s);
}
const run = (bin, args) => new Promise(r => { const c = spawn(bin, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); const out = []; let err = ''; c.stdout.on('data', d => out.push(d)); c.stderr.on('data', d => { err += d; }); c.on('error', () => r({ out: Buffer.alloc(0), err: '' })); c.on('close', () => r({ out: Buffer.concat(out), err })); });

async function list(bin, ep) {
  const res = (ep.subs || []).map(s => ({ id: 'f:' + s.path, label: s.lang === 'TR' ? 'Türkçe' : s.name, tr: s.lang === 'TR' }));
  const { err } = await run(bin, ['-hide_banner', '-i', ep.path]);
  let n = 0;
  for (const m of err.matchAll(/Stream #0:\d+(?:\[[^\]]*\])?(?:\((\w+)\))?.*?: Subtitle: (\w+)/g)) {
    const i = n++; if (!TEXT.test(m[2])) continue;
    const tr = /^tur?$/.test(m[1] || ''); res.push({ id: 'e:' + i, label: (LANG[m[1]] || 'Dil ' + (i + 1)) + ', videonun içinde', tr });
  }
  return res.sort((a, b) => b.tr - a.tr);
}
async function load(bin, ep, id) {
  if (id.startsWith('f:')) { const p = id.slice(2); if (!(ep.subs || []).some(s => s.path === p)) return []; return parse(decode(await fsp.readFile(p))); }
  const { out } = await run(bin, ['-v', 'error', '-i', ep.path, '-map', '0:s:' + (parseInt(id.slice(2), 10) | 0), '-f', 'ass', 'pipe:1']);
  return parse(out.toString('utf8'));
}
module.exports = { list, load, parse };

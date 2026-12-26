'use strict';
const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const P = require('../lib/parse'), S = require('../lib/subs'), { scanAll } = require('../lib/library');
test('bölüm adları', () => {
  for (const [ad, sezon, bolum, kind] of [['[Grup] Ornek Dizi - 07 [1080p].mkv', null, 7, 'anime'], ['Ornek.Dizi.S02E11.1080p.WEB-DL.x264.mkv', 2, 11, 'series'], ['Ornek Dizi 1. Sezon 5. Bölüm.mp4', 1, 5, 'series'], ['Ornek 12v2.mkv', null, 12, 'anime'], ['Ornek - 1152.mkv', null, 1152, 'anime'], ['1x03 Ornek.avi', 1, 3, 'series']]) { const r = P.parseName(ad, { kind }); A.equal(r.season, sezon, ad); A.equal(r.episode, bolum, ad); }
});
test('altyazı: srt, vtt, ass ve bozuk girdiler', () => {
  A.deepEqual(S.parse('1\r\n00:00:01,500 --> 00:00:03,000\r\n<i>Merhaba</i>\r\n\r\n').cues, [{ s: 1.5, e: 3, t: 'Merhaba', top: false, i: true }]);
  A.equal(S.parse('WEBVTT\n\n00:01.000 --> 00:02.000 align:start\n<img src=x onerror=alert(1)>Selam').cues[0].t, 'Selam');
  A.equal(S.parse('[Script Info]\n[Events]\nFormat: Layer, Start, End, Style, Text\nDialogue: 0,0:00:01.00,0:00:02.00,D,{\\an8}Bir, iki\\Nüç').cues[0].t, 'Bir, iki\nüç');
  for (const x of ['', '-->', '1\n--> \nx', 'Dialogue:', 'Dialogue: 0,a,b', '\0'.repeat(500), '1\n00:00:05,0 --> 00:00:01,0\nters']) A.deepEqual(S.parse(x).cues, []);
});
test('rastgele altyazı metni çökertmez', () => { for (let i = 0; i < 400; i++) S.parse(Array.from({ length: 200 }, () => '-->:,\n{}\\N0123<>Dialogue [Events]'[Math.random() * 32 | 0]).join('')); });
test('olmayan ve okunamayan klasör "eksiksiz" sayılmaz', async t => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'serit-t-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); fs.writeFileSync(path.join(d, 'Ornek - 01.mkv'), '');
  const r = await scanAll([{ path: d, type: 'anime' }, { path: d + '-yok', type: 'anime' }]); A.equal(r.items.length, 1); A.equal(r.status[d], true); A.equal(r.status[d + '-yok'], false);
});

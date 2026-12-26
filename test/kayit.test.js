'use strict';
const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const V = require('../lib/vault'), KEY = require('../lib/key'), { Store, clean, carry } = require('../lib/store');
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'serit-t-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const K = crypto.randomBytes(32), sample = { roots: [{ path: 'D:\\Anime', type: 'anime' }], progress: { 'a|1.mkv': { t: 100, d: 1400, w: false, at: 5 } }, marks: { 'a|1.mkv': [9, 3] } };
const legacy = d => fs.writeFileSync(path.join(d, 'serit.json'), JSON.stringify(sample));
const started = d => { legacy(d); const s = new Store(d, K); s.load(); A.ok(s.flush()); A.ok(s.dropLegacy()); return s; };
const ls = d => fs.readdirSync(d);

test('şifreleme: gidiş dönüş, değişen bayt, yanlış ad, yanlış anahtar', () => {
  const b = V.seal(K, 'x', Buffer.from('gizli yol')); A.ok(!b.includes('gizli')); A.equal(V.open(K, 'x', b).toString(), 'gizli yol');
  for (let i = 4; i < b.length; i++) { const c = Buffer.from(b); c[i] ^= 1; A.throws(() => V.open(K, 'x', c)); }
  A.throws(() => V.open(K, 'y', b)); A.throws(() => V.open(K, 'x', Buffer.from('cop'), true)); A.equal(V.open(K, 'x', Buffer.from('eski')).toString(), 'eski'); A.throws(() => V.open(crypto.randomBytes(32), 'x', b)); A.throws(() => V.open(K, 'x', b.subarray(0, b.length - 1)));
});
test('eski şifresiz kayıt taşınır, yenisi doğrulanınca silinir', t => {
  const d = tmp(t); started(d); A.ok(!ls(d).includes('serit.json')); for (const f of ls(d)) A.ok(!fs.readFileSync(path.join(d, f)).includes('Anime'), f);
  const s = new Store(d, K); s.load(); A.equal(s.data.progress['a|1.mkv'].t, 100); A.deepEqual(s.data.marks['a|1.mkv'], [3, 9]); A.equal(s.notice, null);
});
test('ana kayıt bozulunca yedekten açılır, bozuk dosya saklanır', t => {
  const d = tmp(t), s0 = started(d); s0.flush(); const m = path.join(d, 'kayit.bin');
  for (const bozuk of [Buffer.alloc(0), Buffer.from('{"roots":['), fs.readFileSync(m).subarray(0, 60), crypto.randomBytes(500)]) {
    fs.writeFileSync(m, bozuk); const s = new Store(d, K); s.load(); A.equal(s.data.progress['a|1.mkv'].t, 100); A.match(s.notice, /yedekten/); A.ok(s.flush());
  }
  A.equal(ls(d).filter(f => f.startsWith('bozuk-')).length, 4);
});
test('hepsi bozuksa hiçbir şey silinmez ve kullanıcıya söylenir', t => {
  const d = tmp(t), s0 = started(d); s0.flush(); for (const f of ls(d)) fs.writeFileSync(path.join(d, f), 'cop');
  const n = ls(d).length, s = new Store(d, K); s.load(); A.deepEqual(s.data.roots, []); A.match(s.notice, /okunamadı/); s.flush(); A.equal(ls(d).filter(f => f.startsWith('bozuk-')).length, n);
});
test('sağlam olmayan ana dosya yedeğin üstüne geçmez', t => {
  const d = tmp(t), s = started(d); s.flush(); const y = path.join(d, 'kayit.yedek.bin'); fs.utimesSync(y, 1, 1); const once = fs.readFileSync(y); fs.writeFileSync(path.join(d, 'kayit.bin'), 'cop'); s.flush(); A.ok(once.equals(fs.readFileSync(y)));
});
test('yazılamayan disk: hata yutulmaz, veri bellekte kalır, sonra yazılır', t => {
  const d = tmp(t), s = started(d), m = path.join(d, 'kayit.bin'); fs.rmSync(m); fs.mkdirSync(m); fs.writeFileSync(path.join(m, 'x'), '');
  A.equal(s.flush(), false); A.ok(s.failed); A.equal(s.data.progress['a|1.mkv'].t, 100); fs.rmSync(m, { recursive: true }); A.ok(s.flush());
});
test('zararlı kayıt içeriği ayıklanır', () => {
  const c = clean(JSON.parse('{"roots":[{"path":5},null,{"path":"D:/a","type":"x"}],"settings":{"volume":99,"skip":"evet"},"progress":{"__proto__":{"t":1},"k":{"t":"12","d":null},"z":7},"marks":{"k":[1,"a",null,-4]},"segs":{"i":[{"start":5,"end":1,"kind":"opening"},{"start":1,"end":5,"kind":"<img>"}]}}'));
  A.deepEqual(c.roots, [{ path: 'D:/a', type: 'anime' }]); A.equal(c.settings.volume, 1); A.equal(c.settings.skip, true); A.deepEqual(Object.keys(c.progress), ['k']); A.equal({}.t, undefined); A.deepEqual(c.segs.i, []);
  for (const x of [null, [], 'a', 5]) A.deepEqual(clean(x).roots, []);
});
// Windows'un yerine geçen sahte kilit: Local State içindeki ara anahtarla çalışır, dosya yoksa yenisini üretir
function fakeSafe(d) {
  const f = path.join(d, 'Local State'); let s = {}; try { s = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
  if (!s.os_crypt) { s.os_crypt = { encrypted_key: crypto.randomBytes(32).toString('base64') }; fs.writeFileSync(f, JSON.stringify(s)); }
  const k = Buffer.from(s.os_crypt.encrypted_key, 'base64'); return { isEncryptionAvailable: () => true, encryptString: x => V.seal(k, 'os', Buffer.from(x)), decryptString: b => { if (!V.isSealed(b)) throw 0; return V.open(k, 'os', b).toString(); } };
}
test('anahtar: Local State silinse de bozulsa da kayıt açılır', t => {
  const d = tmp(t), a = KEY.loadKey(d, fakeSafe(d)); A.ok(a.fresh); A.ok(!ls(d).includes('anahtar.json')); A.ok(KEY.rememberOs(d, a.rec));
  for (const boz of [() => fs.rmSync(path.join(d, 'Local State')), () => fs.writeFileSync(path.join(d, 'Local State'), '{"os_cr'), () => fs.writeFileSync(path.join(d, 'anahtar.json'), ''), () => fs.rmSync(path.join(d, 'anahtar.yedek.json'))]) {
    boz(); KEY.repairOs(d); const b = KEY.loadKey(d, fakeSafe(d)); A.ok(!b.fresh); A.ok(b.key.equals(a.key));
  }
});
test('anahtar gerçekten kaybolursa eski dosyalar saklanır', t => {
  const d = tmp(t), a = KEY.loadKey(d, fakeSafe(d)); KEY.rememberOs(d, a.rec); fs.writeFileSync(path.join(d, 'anahtar.json'), JSON.stringify({ k: a.rec.k })); fs.copyFileSync(path.join(d, 'anahtar.json'), path.join(d, 'anahtar.yedek.json')); fs.rmSync(path.join(d, 'Local State')); const b = KEY.loadKey(d, fakeSafe(d)); A.ok(b.lost && b.fresh); A.equal(ls(d).filter(f => f.startsWith('acilamayan-')).length, 2);
});
test('ilk açılış: anahtar diske inene kadar kayıt bekler, sonra yazılır', t => {
  const d = tmp(t), s = new Store(d, K); s.load(); s.hold = true; s.data.roots.push({ path: 'D:/a', type: 'anime' }); A.ok(s.flush()); A.deepEqual(ls(d), []);
  s.hold = false; A.ok(s.flush()); const b = new Store(d, K); b.load(); A.equal(b.data.roots.length, 1);
});
test('klasör taşınınca kaldığın yer gelir, belirsiz adlar eşleşmez', () => {
  const d = clean({ progress: { 'a|Dizi 1.mkv': { t: 9 }, 'a|01.mkv': { t: 5 }, 'a|Bölüm 2.mkv': { t: 5 }, 'a|Ortak.mkv': { t: 1 }, 'b|Ortak.mkv': { t: 2 }, 'a|Var 1.mkv': { t: 7 }, 'y|Var 1.mkv': { t: 3 } }, marks: { 'a|Dizi 1.mkv': [4] } });
  A.equal(carry(d, ['y|Dizi 1.mkv', 'y|01.mkv', 'y|Bölüm 2.mkv', 'y|Ortak.mkv', 'y|Var 1.mkv']), 2);
  A.equal(d.progress['y|Dizi 1.mkv'].t, 9); A.deepEqual(d.marks['y|Dizi 1.mkv'], [4]); A.equal(d.progress['y|Var 1.mkv'].t, 3); for (const k of ['y|01.mkv', 'y|Bölüm 2.mkv', 'y|Ortak.mkv']) A.equal(d.progress[k], undefined); A.ok(d.progress['a|Dizi 1.mkv']);
});

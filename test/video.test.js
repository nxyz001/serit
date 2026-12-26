'use strict';
const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), crypto = require('crypto'), { execFileSync } = require('child_process'), { Worker } = require('worker_threads');
const { analyze, readPrint } = require('../lib/analyze'), V = require('../lib/vault'), FF = require('../lib/ff'), SUBS = require('../lib/subs');
const BIN = path.join(__dirname, '..', 'bin', 'ffmpeg.exe'), K = crypto.randomBytes(32), d = fs.mkdtempSync(path.join(os.tmpdir(), 'serit-v-')), out = path.join(d, 'a'), good = path.join(d, 'iyi.mkv');
execFileSync(BIN, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=24:d=230', '-f', 'lavfi', '-i', 'sine=d=230', '-c:v', 'mjpeg', '-q:v', '20', '-c:a', 'aac', good]);
test.after(() => fs.rmSync(d, { recursive: true, force: true }));
const id = n => String(n).padStart(16, '0'), bytes = fs.readFileSync(good), file = (n, b) => { const f = path.join(d, n); fs.writeFileSync(f, b); return f; };

test('çözümleme: diske inen her şey şifreli, içerik doğru', async () => {
  const m = await analyze(BIN, good, out, id(1), { key: K }); A.ok(Math.abs(m.duration - 230) < 1); A.equal(m.sheets, 2); A.ok(m.n >= 455);
  const L = fs.readdirSync(out); A.deepEqual(L.sort(), [id(1) + '.bin', id(1) + '.fp', id(1) + '.json', id(1) + '_001.jpg', id(1) + '_002.jpg'].sort());
  for (const f of L) A.ok(V.isSealed(fs.readFileSync(path.join(out, f))), f);
  const j = V.get(K, out, id(1) + '_001.jpg'); A.equal(j.readUInt16BE(0), 0xffd8); A.equal(V.get(K, out, id(1) + '.bin').length, m.n * 55); A.equal(readPrint(out, id(1), K).n, m.n);
});
test('bozuk dosyalar: hata verir ya da okur, takılmaz', async () => {
  const boz = Buffer.from(bytes); for (let i = 5000; i < boz.length; i += 997) boz[i] ^= 0xff;
  const cases = { bos: Buffer.alloc(0), rastgele: crypto.randomBytes(200000), yarim: bytes.subarray(0, bytes.length >> 1), baslik: bytes.subarray(0, 300), delik: boz, metin: Buffer.from('bu bir video değil') };
  await Promise.all(Object.entries(cases).map(async ([k, b], i) => { let r; try { r = await analyze(BIN, file(k + '.mkv', b), out, id(10 + i), { key: K }); } catch (e) { r = e; } A.ok(r instanceof Error || r.n > 0, k); if (['bos', 'rastgele', 'metin'].includes(k)) A.ok(r instanceof Error, k); }));
});
test('ses dosyası video sanılmaz', async () => { const f = path.join(d, 'ses.mkv'); execFileSync(BIN, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=d=2', f]); await A.rejects(analyze(BIN, f, out, id(30), { key: K })); });
test('yazılamayan yer: iş hata ile biter, beklemede kalmaz', async () => { const dir = path.join(d, 'kilit'); fs.mkdirSync(path.join(dir, id(40) + '.bin', 'x'), { recursive: true }); await A.rejects(analyze(BIN, good, dir, id(40), { key: K })); });
test('iptal edilince durur', async () => { const c = new AbortController(); setTimeout(() => c.abort(), 250); await A.rejects(analyze(BIN, good, out, id(41), { key: K, signal: c.signal })); });
test('video kılığındaki listeler ağa ya da başka dosyaya ulaşamaz', async t => {
  let hits = 0; const s = http.createServer((q, r) => { hits++; r.end(bytes); }); await new Promise(r => s.listen(0, '127.0.0.1', r)); t.after(() => s.close()); const u = 'http://127.0.0.1:' + s.address().port, loc = good.replace(/\\/g, '/');
  const L = { 'hls.mkv': `#EXTM3U\n#EXT-X-TARGETDURATION:5\n#EXTINF:5,\n${u}/a.ts\n#EXT-X-ENDLIST\n`, 'hls2.ts': `#EXTM3U\n#EXT-X-TARGETDURATION:5\n#EXTINF:5,\n${loc}\n#EXT-X-ENDLIST\n`, 'concat.mkv': `ffconcat version 1.0\nfile '${loc}'\n`, 'dash.mp4': `<?xml version="1.0"?><MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="PT5S"><Period><AdaptationSet mimeType="video/mp4"><Representation id="1" bandwidth="1"><BaseURL>${u}/b.mp4</BaseURL></Representation></AdaptationSet></Period></MPD>`, 'sdp.avi': 'v=0\no=- 0 0 IN IP4 127.0.0.1\ns=x\nc=IN IP4 127.0.0.1\nt=0 0\nm=video 5004 RTP/AVP 96\na=rtpmap:96 H264/90000\n' };
  let i = 50; for (const [n, x] of Object.entries(L)) await A.rejects(analyze(BIN, file(n, x), out, id(i++), { key: K }), undefined, n);
  const r = await FF.run(BIN, ['-v', 'error', ...FF.input(u + '/v.mkv'), '-f', 'null', '-']); A.notEqual(r.code, 0); A.equal(hits, 0);
});
test('altyazı yalnızca bilinen dosyadan okunur', async () => { const g = file('gizli.srt', '1\n00:00:01,0 --> 00:00:02,0\ngizli'); A.deepEqual(await SUBS.load(BIN, { path: good, subs: [] }, 'f:' + g).then(r => r.cues), []); A.equal((await SUBS.load(BIN, { path: good, subs: [{ path: g }] }, 'f:' + g)).cues.length, 1); });
test('eski şifresiz çözümlemeler şifrelenir', async t => {
  const dir = path.join(d, 'eski'); fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, id(1) + '.json'), '{"v":4}'); fs.writeFileSync(path.join(dir, id(1) + '_001.jpg'), 'resim'); fs.writeFileSync(path.join(dir, id(1) + '.bin.yeni'), 'yarim');
  const w = new Worker(path.join(__dirname, '..', 'lib', 'worker.js'), { workerData: { ffmpeg: BIN, dir, key: K } }); t.after(() => w.terminate());
  const m = await new Promise(r => { w.on('message', r); w.postMessage({ type: 'seal', job: 1 }); }); A.equal(m.left, 0); A.equal(fs.readdirSync(dir).length, 2); for (const f of fs.readdirSync(dir)) A.ok(V.isSealed(fs.readFileSync(path.join(dir, f)))); A.equal(V.get(K, dir, id(1) + '_001.jpg').toString(), 'resim');
});

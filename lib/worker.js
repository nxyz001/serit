'use strict';
// Ağır işler ana süreci bekletmesin diye ayrı iş parçacığında döner.
const { parentPort, workerData } = require('worker_threads');
const fs = require('fs');
const path = require('path');
const { analyze, readPrint, HOPS, FPS } = require('./analyze');
const { findRepeats } = require('./repeats');
const V = require('./vault');
const { key, dir } = workerData, K = key ? Buffer.from(key) : null;
let ctl = null;
parentPort.on('message', async m => {
  try {
    if (m.type === 'stop') { if (ctl) ctl.abort(); return; }
    if (m.type === 'analyze') {
      ctl = new AbortController();
      const meta = await analyze(workerData.ffmpeg, m.file, dir, m.id, { key: K, signal: ctl.signal, onChunk: c => parentPort.postMessage({ type: 'chunk', id: m.id, ...c }) });
      parentPort.postMessage({ type: 'done', job: m.job, meta });
    } else if (m.type === 'repeats') {
      let cache = {}; try { cache = JSON.parse(V.get(K, dir, 'eslesme.json')); } catch {}
      const eps = [], bad = [];
      for (const e of m.eps) try { eps.push({ ...e, print: readPrint(dir, e.id, K, m.strict) }); } catch { bad.push(e.id); }
      if (bad.length) return parentPort.postMessage({ type: 'done', job: m.job, bad });
      const segs = findRepeats(eps, { hops: HOPS, fps: FPS, cache });
      const live = new Set(m.live); for (const k of Object.keys(cache)) if (!k.replace(/^r/, '').split('~').every(x => live.has(x) || eps.some(e => e.id === x))) delete cache[k];
      V.put(K, dir, 'eslesme.json', Buffer.from(JSON.stringify(cache)));
      parentPort.postMessage({ type: 'done', job: m.job, segs });
    }
    else if (m.type === 'seal') { // 1.0 sürümünden kalan şifresiz analiz dosyaları
      let left = 0;
      for (const f of fs.readdirSync(dir)) {
        if (f.endsWith('.yeni')) { try { fs.unlinkSync(path.join(dir, f)); } catch {} continue; }
        try { const b = fs.readFileSync(path.join(dir, f)); if (!V.isSealed(b)) V.put(K, dir, f, b); } catch { left++; }
      }
      parentPort.postMessage({ type: 'done', job: m.job, left });
    }
  } catch (e) { parentPort.postMessage({ type: 'fail', job: m.job, error: String(e && e.message || e) }); }
});

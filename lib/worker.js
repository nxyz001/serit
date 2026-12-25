'use strict';
// Ağır işler ana süreci bekletmesin diye ayrı iş parçacığında döner.
const { parentPort, workerData } = require('worker_threads');
const fs = require('fs');
const path = require('path');
const { analyze, readPrint, HOPS, FPS } = require('./analyze');
const { findRepeats } = require('./repeats');
let ctl = null;
parentPort.on('message', async m => {
  try {
    if (m.type === 'stop') { if (ctl) ctl.abort(); return; }
    if (m.type === 'analyze') {
      ctl = new AbortController();
      const meta = await analyze(workerData.ffmpeg, m.file, workerData.dir, m.id, { signal: ctl.signal, onChunk: c => parentPort.postMessage({ type: 'chunk', id: m.id, ...c }) });
      parentPort.postMessage({ type: 'done', job: m.job, meta });
    } else if (m.type === 'repeats') {
      const cf = path.join(workerData.dir, 'eslesme.json');
      let cache = {}; try { cache = JSON.parse(fs.readFileSync(cf, 'utf8')); } catch {}
      const eps = m.eps.map(e => ({ ...e, print: readPrint(path.join(workerData.dir, e.id + '.fp')) }));
      const segs = findRepeats(eps, { hops: HOPS, fps: FPS, cache });
      fs.writeFileSync(cf, JSON.stringify(cache));
      parentPort.postMessage({ type: 'done', job: m.job, segs });
    }
  } catch (e) { parentPort.postMessage({ type: 'fail', job: m.job, error: String(e && e.message || e) }); }
});

'use strict';
// ffmpeg'i çağıran tek yer. Yalnızca yerel dosya, yalnızca bildiğimiz video kapları.
const { spawn } = require('child_process');
const FORMATS = 'matroska,webm,mov,mp4,avi,ogg,mpegts,mpeg,asf,flv';
const input = file => ['-protocol_whitelist', 'file', '-format_whitelist', FORMATS, '-max_pixels', '140000000', '-i', file];
// quiet: bu kadar süre hiç çıktı gelmezse süreç takılmış sayılır
function run(bin, args, { timeout = 60000, maxOut = 64e6 } = {}) {
  return new Promise(done => {
    let ch; try { ch = spawn(bin, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); } catch { return done({ out: Buffer.alloc(0), err: '', code: -1 }); }
    const out = []; let size = 0, err = '', why = null; const kill = w => { why = w; ch.kill(); }, t = setTimeout(() => kill('süre'), timeout);
    ch.stdout.on('data', d => { size += d.length; if (size > maxOut) return kill('boyut'); out.push(d); });
    ch.stderr.on('data', d => { if (err.length < 200000) err += d; else err = err.slice(0, 100000) + (err.slice(100000) + d).slice(-100000); });
    const end = code => { clearTimeout(t); done({ out: Buffer.concat(out), err, code, why }); };
    ch.on('error', () => end(-1)); ch.on('close', end);
  });
}
module.exports = { input, run, FORMATS };

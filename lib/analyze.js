'use strict';
// Bir videoyu tek geçişte okur; renk, ses, sahne ve parmak izi verisini çıkarır.
const { spawn } = require('child_process');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');

const FPS = 2;             // saniyede örnek
const W = 96, H = 54;      // örnek kare boyutu
const ROWS = 18;           // sütun başına dikey renk sayısı
const THUMB_EVERY = 2;     // küçük kare aralığı (sn)
const TILE = 10;           // 10x10 karelik sayfalar
const SR = 11025, WIN = 4096, HOPS = 8; // ses: saniyede 8 parmak izi
const VERSION = 4;

function probe(bin, file) {
  return new Promise(resolve => {
    const ch = spawn(bin, ['-hide_banner', '-i', file], { windowsHide: true });
    let err = '';
    ch.stderr.on('data', d => { err += d; });
    ch.on('error', () => resolve(null));
    ch.on('close', () => {
      const m = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(err);
      const v = /Stream #\S+.*?Video: (\w+).*?(\d{2,5})x(\d{2,5})/.exec(err);
      resolve(m ? { duration: +m[1] * 3600 + +m[2] * 60 + +m[3], audio: /Stream #\S+.*?Audio:/.test(err), codec: v && v[1], width: v ? +v[2] : 0, height: v ? +v[3] : 0 } : null);
    });
  });
}

// süresi başlığına yazılmamış dosyalar: akışı çözmeden sonuna kadar okuyup ölç
function measure(bin, file) {
  return new Promise(resolve => {
    const ch = spawn(bin, ['-hide_banner', '-nostdin', '-i', file, '-map', '0:v:0', '-c', 'copy', '-f', 'null', '-'], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = ''; ch.stderr.on('data', d => { err = err.slice(-60000) + d; });
    ch.on('error', () => resolve(null));
    ch.on('close', () => {
      const t = [...err.matchAll(/time=(\d+):(\d+):([\d.]+)/g)].pop(), v = /Stream #\S+.*?Video: (\w+).*?(\d{2,5})x(\d{2,5})/.exec(err);
      const duration = t ? +t[1] * 3600 + +t[2] * 60 + +t[3] : 0;
      resolve(duration > 0 ? { duration, audio: /Stream #\S+.*?Audio:/.test(err), codec: v && v[1], width: v ? +v[2] : 0, height: v ? +v[3] : 0 } : null);
    });
  });
}

/* ---- FFT ---- */
const REV = new Uint16Array(WIN), COS = new Float32Array(WIN / 2), SIN = new Float32Array(WIN / 2), HANN = new Float32Array(WIN);
{
  const bits = Math.log2(WIN);
  for (let i = 0; i < WIN; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); REV[i] = r; HANN[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / WIN); }
  for (let i = 0; i < WIN / 2; i++) { COS[i] = Math.cos(2 * Math.PI * i / WIN); SIN[i] = -Math.sin(2 * Math.PI * i / WIN); }
}
const re = new Float32Array(WIN), im = new Float32Array(WIN);
function fft() {
  for (let size = 2; size <= WIN; size <<= 1) {
    const half = size >> 1, step = WIN / size;
    for (let i = 0; i < WIN; i += size) for (let j = 0, k = 0; j < half; j++, k += step) {
      const a = i + j, b = a + half, tr = re[b] * COS[k] - im[b] * SIN[k], ti = re[b] * SIN[k] + im[b] * COS[k];
      re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
    }
  }
}
// 300–2800 Hz arası 33 logaritmik bant
const EDGES = Array.from({ length: 34 }, (_, i) => Math.round(300 * Math.pow(2800 / 300, i / 33) * WIN / SR));

class AudioReader {
  constructor(n) {
    this.fp = new Uint32Array(n * HOPS); this.loud = new Float32Array(n * FPS);
    this.buf = new Float32Array(WIN); this.fill = 0; this.total = 0; this.next = 0; this.prev = new Float32Array(33); this.count = 0; this.acc = 0; this.accN = 0; this.li = 0; this.rem = null;
    this.ring = new Float32Array(WIN); this.pos = 0;
  }
  push(chunk) {
    if (this.rem) { chunk = Buffer.concat([this.rem, chunk]); this.rem = null; }
    if (chunk.length & 1) { this.rem = chunk.subarray(chunk.length - 1); chunk = chunk.subarray(0, chunk.length - 1); }
    for (let o = 0; o < chunk.length; o += 2) {
      const v = chunk.readInt16LE(o) / 32768;
      this.ring[this.pos] = v; this.pos = (this.pos + 1) & (WIN - 1); this.total++;
      this.acc += v * v; this.accN++;
      if (this.total >= Math.round((this.li + 1) * SR / FPS)) { if (this.li < this.loud.length) this.loud[this.li] = Math.sqrt(this.acc / this.accN); this.li++; this.acc = this.accN = 0; }
      if (this.total >= Math.round(this.count * SR / HOPS) + WIN) this.frame();
    }
  }
  frame() {
    for (let i = 0; i < WIN; i++) { re[REV[i]] = this.ring[(this.pos + i) & (WIN - 1)] * HANN[i]; im[i] = 0; }
    fft();
    const e = new Float32Array(33);
    for (let b = 0; b < 33; b++) { let s = 1e-9; for (let k = EDGES[b]; k < Math.max(EDGES[b] + 1, EDGES[b + 1]); k++) s += re[k] * re[k] + im[k] * im[k]; e[b] = Math.log(s); }
    let h = 0, sum = 0;
    for (let b = 0; b < 32; b++) { if ((e[b] - e[b + 1]) - (this.prev[b] - this.prev[b + 1]) > 0) h |= 1 << b; sum += e[b]; }
    if (this.count < this.fp.length) this.fp[this.count] = sum / 32 < -4 ? 0 : h >>> 0; // sessizlik eşleşmesin
    this.prev = e; this.count++;
  }
}

const loudBytes = (l, n) => Uint8Array.from(l.subarray(0, n), v => Math.min(255, Math.sqrt(v) * 330));

function analyze(bin, file, outDir, id, { onChunk, signal } = {}) {
  return new Promise(async (resolve, reject) => {
    const info = await probe(bin, file) || await measure(bin, file);
    if (!info || !info.duration) return reject(new Error('Video okunamadı'));
    const N = Math.max(1, Math.ceil(info.duration * FPS));
    const cols = new Uint8Array(N * ROWS * 3), hash = new Uint32Array(N * 2), cut = new Uint8Array(N);
    const audio = new AudioReader(Math.ceil(info.duration) + 2);
    await fsp.mkdir(outDir, { recursive: true });
    for (const f of await fsp.readdir(outDir)) if (f.startsWith(id + '_')) await fsp.unlink(path.join(outDir, f)).catch(() => {});

    const args = ['-v', 'error', '-nostdin', '-threads', '6', '-skip_loop_filter', 'all', '-i', file,
      '-filter_complex', `[0:v:0]fps=${FPS},split[a][b];[a]scale=${W}:${H}:flags=area[raw];[b]fps=1/${THUMB_EVERY},scale=320:180:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=area,pad=320:180:(ow-iw)/2:(oh-ih)/2,tile=${TILE}x${TILE}[t]`,
      '-map', '[raw]', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1',
      '-map', '[t]', '-q:v', '4', path.join(outDir, id + '_%03d.jpg')];
    const low = c => { try { require('os').setPriority(c.pid, 10); } catch {} };
    const ch = spawn(bin, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); low(ch);
    // ses ayrı süreçte: birkaç saniyede biter, siluet renklerden önce belirir
    let au = null, audioDone = Promise.resolve();
    if (info.audio) {
      au = spawn(bin, ['-v', 'error', '-nostdin', '-i', file, '-map', '0:a:0', '-vn', '-ac', '1', '-ar', String(SR), '-f', 's16le', 'pipe:1'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); low(au);
      au.stdout.on('data', d => audio.push(d));
      audioDone = new Promise(r => { au.on('close', r); au.on('error', r); }).then(() => { if (onChunk && !dead) onChunk({ total: N, sound: loudBytes(audio.loud, N) }); });
    }
    let err = '', dead = false;
    const stop = () => { dead = true; ch.kill(); if (au) au.kill(); };
    if (signal) signal.addEventListener('abort', stop, { once: true });
    ch.stderr.on('data', d => { err = (err + d).slice(-4000); });

    const FS = W * H * 3, frame = Buffer.alloc(FS); let fill = 0, n = 0, sent = 0;
    const g = new Float32Array(72), prev = new Float32Array(72);
    const onFrame = () => {
      if (n >= N) return;
      // sütun: her satır bandının, doygun piksellere ağırlık veren ortalaması
      for (let r = 0; r < ROWS; r++) {
        let R = 0, G = 0, B = 0, S = 0;
        for (let y = r * 3; y < r * 3 + 3; y++) for (let x = 0; x < W; x++) {
          const o = (y * W + x) * 3, a = frame[o], b = frame[o + 1], c = frame[o + 2];
          const w = 24 + Math.max(a, b, c) - Math.min(a, b, c);
          R += a * w; G += b * w; B += c * w; S += w;
        }
        const o = (n * ROWS + r) * 3; cols[o] = R / S; cols[o + 1] = G / S; cols[o + 2] = B / S;
      }
      // 9x8 gri ızgara → 64 bit görüntü izi
      for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) {
        let s = 0, c = 0; const y0 = (y * H / 8) | 0, y1 = ((y + 1) * H / 8) | 0, x0 = (x * W / 9) | 0, x1 = ((x + 1) * W / 9) | 0;
        for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const o = (yy * W + xx) * 3; s += frame[o] * 3 + frame[o + 1] * 6 + frame[o + 2]; c++; }
        g[y * 9 + x] = s / c / 10;
      }
      let h0 = 0, h1 = 0, diff = 0, mn = 255, mx = 0;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const bit = g[y * 9 + x] > g[y * 9 + x + 1] ? 1 : 0, i = y * 8 + x; if (i < 32) h0 |= bit << i; else h1 |= bit << (i - 32); }
      for (let i = 0; i < 72; i++) { diff += Math.abs(g[i] - prev[i]); prev[i] = g[i]; if (g[i] < mn) mn = g[i]; if (g[i] > mx) mx = g[i]; }
      if (mx - mn > 18) { hash[n * 2] = h0; hash[n * 2 + 1] = h1; } // düz (siyah/beyaz) kareler eşleşmesin
      cut[n] = Math.min(255, diff / 72 * 4);
      n++;
      if (n - sent >= 40) { flush(); }
    };
    const flush = () => {
      if (onChunk && n > sent) onChunk({ from: sent, to: n, total: N, cols: cols.slice(sent * ROWS * 3, n * ROWS * 3) });
      sent = n;
    };
    ch.stdout.on('data', d => {
      let o = 0;
      while (o < d.length) { const k = Math.min(FS - fill, d.length - o); d.copy(frame, fill, o, o + k); fill += k; o += k; if (fill === FS) { fill = 0; onFrame(); } }
    });
    ch.on('error', reject);
    ch.on('close', async code => {
      await audioDone;
      if (signal) signal.removeEventListener('abort', stop);
      if (dead) return reject(new Error('iptal'));
      if (!n) return reject(new Error(err.trim().split("\n")[0] || 'Video çözülemedi (' + code + ')'));
      flush();
      const sheets = (await fsp.readdir(outDir)).filter(f => f.startsWith(id + '_')).length;
      const scenes = []; let last = -9;
      for (let i = 1; i < n; i++) if (cut[i] > 70 && cut[i] >= cut[i - 1] && i - last >= 4) { scenes.push(i / FPS); last = i; }
      const meta = { v: VERSION, duration: info.duration, codec: info.codec, width: info.width, height: info.height, n, fps: FPS, rows: ROWS, thumbEvery: THUMB_EVERY, tile: TILE, sheets, scenes };
      const data = Buffer.concat([Buffer.from(cols.buffer, 0, n * ROWS * 3), Buffer.from(loudBytes(audio.loud, n).buffer)]);
      await fsp.writeFile(path.join(outDir, id + '.bin'), data);
      const fpn = Math.min(audio.count, audio.fp.length);
      await fsp.writeFile(path.join(outDir, id + '.fp'), Buffer.concat([Buffer.from(new Uint32Array([n, fpn]).buffer), Buffer.from(hash.buffer, 0, n * 8), Buffer.from(audio.fp.buffer, 0, fpn * 4)]));
      await fsp.writeFile(path.join(outDir, id + '.json'), JSON.stringify(meta));
      resolve(meta);
    });
  });
}

function readPrint(file) {
  const b = fs.readFileSync(file), a = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  const [n, m] = new Uint32Array(a, 0, 2);
  return { n, m, hash: new Uint32Array(a, 8, n * 2), fp: new Uint32Array(a, 8 + n * 8, m) };
}

module.exports = { analyze, probe, readPrint, VERSION, FPS, ROWS, HOPS };

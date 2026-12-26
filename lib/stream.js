'use strict';
// Tarayıcı motorunun oynatamadığı sesi ya da görüntüyü izlerken çevirir. Dosyaya dokunulmaz, diske bir şey yazılmaz.
// Çıktı parçalı MP4: zamanlar videonun gerçek zamanıdır (+OFFSET, eksi değer oluşmasın diye).
const { spawn } = require('child_process'), path = require('path');
const { input, run } = require('./ff');
const OFFSET = 10;
const V_OK = new Set(['h264', 'hevc', 'av1', 'vp8', 'vp9']), V_COPY = new Set(['h264', 'hevc', 'av1', 'vp9']);
const A_OK = new Set(['aac', 'mp3', 'opus', 'vorbis', 'flac']);
const BOX = new Set(['.mp4', '.m4v', '.mkv', '.webm', '.mov']);
const TEXT = /^(ass|ssa|subrip|srt|webvtt|mov_text|text)$/, IMAGE = /^(hdmv_pgs_subtitle|dvd_subtitle|dvb_subtitle|xsub)$/;

function parseInfo(err) {
  const r = { duration: 0, video: null, audio: [], subs: [] }; let last = null, nv = 0;
  const D = /^  Duration:\s*(\d+):(\d+):([\d.]+)/m.exec(err); if (D) r.duration = +D[1] * 3600 + +D[2] * 60 + +D[3];
  for (const l of err.split(/\r?\n/)) {
    const m = /^  Stream #0:\d+(?:\[[^\]]*\])?(?:\((\w+)\))?: (Video|Audio|Subtitle|\w+): (\w+)(.*)$/.exec(l);
    if (m) {
      last = null; const lang = m[1] && m[1] !== 'und' ? m[1] : null, def = /\(default\)/.test(m[4]);
      if (m[2] === 'Video') { const i = nv++; if (!r.video && !/attached pic/.test(m[4])) { const z = /(\d{2,5})x(\d{2,5})/.exec(m[4]); r.video = { i, codec: m[3], w: z ? +z[1] : 0, h: z ? +z[2] : 0 }; } }
      else if (m[2] === 'Audio') r.audio.push(last = { i: r.audio.length, codec: m[3], lang, def, title: null });
      else if (m[2] === 'Subtitle') r.subs.push(last = { i: r.subs.length, codec: m[3], lang, def, forced: /\(forced\)/.test(m[4]), title: null, kind: TEXT.test(m[3]) ? 'text' : IMAGE.test(m[3]) ? 'image' : null });
      continue;
    }
    const t = last && !last.title && /^    +title\s*: (.*)$/.exec(l); if (t) last.title = t[1].trim().slice(0, 80);
  }
  return r;
}
async function info(bin, file) { const { err } = await run(bin, ['-hide_banner', ...input(file)], { timeout: 45000 }); return { ...parseInfo(err), box: BOX.has(path.extname(file).toLowerCase()), avi: /\.avi$/i.test(file) }; }

// 0: olduğu gibi, 1: görüntü aynen, ses çevrilir, 2: ikisi de çevrilir
function level(f, a, burn) {
  if (!f.video) return 0; if (burn || !V_OK.has(f.video.codec)) return 2;
  const s = f.audio[a]; if (f.box && (!s || a === 0 && A_OK.has(s.codec))) return 0;
  return V_COPY.has(f.video.codec) && !f.avi ? 1 : 2; // AVI kare zamanı taşımaz, aynen kopyalanamaz
}
function args(file, f, { t = 0, a = 0, sub = -1, lv = 1 }) {
  const ss = t < 3 ? 0 : t - .15, vi = f.video ? f.video.i : 0, o = ['-hide_banner', '-v', 'error', '-nostdin'];
  if (/\.(avi|wmv|flv)$/i.test(file)) o.push('-fflags', '+genpts');
  if (ss) o.push('-ss', ss.toFixed(3)); // AVI'de başa yakın atlama ilk saniyeleri yutuyor
  o.push('-copyts', '-start_at_zero', ...input(file));
  if (lv === 2 && sub >= 0) o.push('-ss', Math.max(0, ss - 15).toFixed(3), ...input(file)); // o an ekranda duran resim altyazı daha önce başlamış olabilir
  if (lv === 2) {
    const big = f.video.w > 1920, w = big ? 1920 : f.video.w, sc = big ? 'scale=1920:-2,' : '';
    if (sub >= 0) o.push('-filter_complex', `[0:v:${vi}]${sc}format=yuv420p[b];[1:s:${sub}]scale=${w}:-2[y];[b][y]overlay=(W-w)/2:H-h:eof_action=pass,format=yuv420p[v]`, '-map', '[v]');
    else o.push('-map', `0:v:${vi}`, '-vf', sc + 'format=yuv420p');
    const px = w * (f.video.h || 480) * w / (f.video.w || w), rate = Math.round(Math.min(12000, Math.max(1500, px / 190)));
    o.push('-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '7', '-row-mt', '1', '-tile-columns', '2', '-threads', '8', '-g', '96', '-b:v', rate + 'k', '-maxrate', rate * 2 + 'k', '-bufsize', rate * 3 + 'k');
  } else o.push('-map', `0:v:${vi}`, '-c:v', 'copy');
  if (f.audio[a]) o.push('-map', `0:a:${a}`, '-c:a', 'libopus', '-ac', '2', '-ar', '48000', '-b:a', '192k', '-af', 'aresample=async=1');
  o.push('-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1', '-output_ts_offset', String(OFFSET), '-max_muxing_queue_size', '8192', '-use_editlist', '0', '-frag_duration', '1000000', '-movflags', '+frag_keyframe+empty_moov+default_base_moof+delay_moov+frag_discont+negative_cts_offsets', '-f', 'mp4', 'pipe:1');
  return o;
}
// Aynı anda tek akış: yenisi başlayınca eskisi durur.
let cur = null;
function stop() { if (cur) { const c = cur; cur = null; c.kill(); } }
function open(bin, file, f, o) {
  stop(); const ch = cur = spawn(bin, args(file, f, o), { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); let err = '';
  ch.stderr.on('data', d => { if (err.length < 4000) err += d; }); ch.on('error', () => ch.stdout.destroy()); ch.stdout.on('error', () => {});
  ch.stdout.on('close', () => { ch.kill(); if (cur === ch) cur = null; }); ch.on('close', c => { if (c && err) console.error('akış', c, err.slice(0, 300)); });
  return ch;
}
module.exports = { info, parseInfo, level, args, open, stop, OFFSET };

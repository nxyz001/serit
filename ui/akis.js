// Çevrilen videoyu MediaSource ile <video> öğesine akıtır; currentTime ve duration dosyanın gerçek zamanıdır.
const OFFSET = 10, AHEAD = 40, BEHIND = 40, hex = (n, k = 2) => n.toString(16).padStart(k, '0');
// Açılış parçasındaki kutulardan codec adını çıkarır
export function codecs(b) {
  const out = [], dv = new DataView(b.buffer, b.byteOffset, b.byteLength), name = o => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  const walk = (o, end) => {
    while (o + 8 <= end) {
      const n = dv.getUint32(o), t = name(o + 4); if (n < 8 || o + n > end) return; const s = o + 8;
      if (['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(t)) walk(s, o + n);
      else if (t === 'stsd') walk(s + 8, o + n);
      else if (['avc1', 'avc3', 'hvc1', 'hev1', 'av01', 'vp09'].includes(t)) { codecs.t = t; walk(s + 78, o + n); }
      else if (t === 'Opus') out.push('opus');
      else if (t === 'avcC') out.push('avc1.' + hex(b[s + 1]) + hex(b[s + 2]) + hex(b[s + 3]));
      else if (t === 'hvcC') { const p = b[s + 1], sp = ['', 'A', 'B', 'C'][p >> 6]; let c = dv.getUint32(s + 2), r = 0; for (let i = 0; i < 32; i++) { r = (r << 1 | c & 1) >>> 0; c >>>= 1; } out.push(`${codecs.t}.${sp}${p & 31}.${r.toString(16)}.${p & 32 ? 'H' : 'L'}${b[s + 12]}.${hex(b[s + 6])}`); }
      else if (t === 'av1C') { const p = b[s + 1] >> 5, l = b[s + 1] & 31, q = b[s + 2]; out.push(`av01.${p}.${String(l).padStart(2, '0')}${q & 128 ? 'H' : 'M'}.${q & 64 ? q & 32 ? 12 : 10 : '08'}`); }
      else if (t === 'vpcC') out.push(`vp09.${String(b[s + 4]).padStart(2, '0')}.${b[s + 5] || 41}.${String(b[s + 6] >> 4).padStart(2, '0')}`);
      o += n;
    }
  };
  walk(0, b.length); return out;
}
const headEnd = b => { let o = 0; const dv = new DataView(b.buffer, b.byteOffset, b.byteLength); while (o + 8 <= b.length) { const n = dv.getUint32(o), moov = b[o + 4] === 109 && b[o + 5] === 111 && b[o + 6] === 111 && b[o + 7] === 118; if (n < 8 || o + n > b.length) return 0; o += n; if (moov) return o; } return 0; };

export class Akis {
  constructor(v, url, dur, t, fail) {
    this.v = v; this.url = url; this.dur = dur; this.fail = fail; this.gen = 0; this.sb = null; this.dead = false; this.at = t; this.ms = new MediaSource(); this.src = URL.createObjectURL(this.ms);
    this.onseek = () => { clearTimeout(this.st); this.st = setTimeout(() => this.need(v.currentTime), 90); };
    this.ms.addEventListener('sourceopen', () => { URL.revokeObjectURL(this.src); if (this.dead) return; if (!this.sb) { this.ms.duration = dur; v.addEventListener('seeking', this.onseek); this.start(t); } }, { once: true });
    v.src = this.src; v.currentTime = t;
  }
  has(t) { const b = this.v.buffered; for (let i = 0; i < b.length; i++) if (t >= b.start(i) - .05 && t < b.end(i) - .05) return b.end(i); return 0; }
  // İlk kare biraz geç başlıyorsa (TS, bozuk zamanlar) o boşlukta takılıp kalma
  hop() { const v = this.v, t = v.currentTime, b = v.buffered; if (this.has(t)) return; for (let i = 0; i < b.length; i++) if (b.start(i) > t && b.start(i) < t + 3) { v.currentTime = b.start(i) + .01; return; } }
  need(t) { if (this.dead) return; const end = this.has(t); if (end) { if (this.busy && t >= this.from && t <= this.to + 1) return; if (end < this.dur - 1) this.start(end, true); return; } if (this.busy && Math.abs(t - this.from) < .3) return; this.start(t); }
  idle() { return this.sb && this.sb.updating ? new Promise(r => this.sb.addEventListener('updateend', r, { once: true })) : null; }
  async start(t) {
    const g = ++this.gen, me = () => g === this.gen && !this.dead; if (this.ctl) this.ctl.abort(); const ctl = this.ctl = new AbortController(); this.busy = true; this.from = this.to = t;
    try {
      const r = await fetch(this.url(t), { signal: ctl.signal }); if (!r.ok) throw new Error('akış ' + r.status); const rd = r.body.getReader(); let head = new Uint8Array(0), any = false;
      while (me()) {
        const { value, done } = await rd.read(); if (!me()) return; if (done) break; let chunk = value;
        if (head) { const n = new Uint8Array(head.length + value.length); n.set(head); n.set(value, head.length); head = n; const h = headEnd(n); if (!h) { if (n.length > 64e6) throw new Error('başlık yok'); continue; }
          if (!this.sb) { const c = codecs(n.subarray(0, h)), type = `video/mp4; codecs="${c.join(',')}"`; if (!c.length || !MediaSource.isTypeSupported(type)) throw new Error('desteklenmiyor ' + type); this.sb = this.ms.addSourceBuffer(type); this.sb.timestampOffset = -OFFSET; }
          await this.idle(); if (!me()) return; if (this.ms.readyState === 'open') this.sb.abort(); this.sb.timestampOffset = -OFFSET; chunk = n; head = null; } // bitmiş akışta offset ataması kaynağı yeniden açar
        await this.put(chunk, me); any = true; if (!me()) return; this.hop(); this.to = Math.max(this.to, this.has(Math.max(this.v.currentTime, this.from)) || 0);
        while (me() && this.to > this.v.currentTime + AHEAD) await new Promise(r => setTimeout(r, 300)); // yeterince önden gittik, bekle
      }
      if (!me()) return; if (!any) { if (t < this.dur - 3) throw new Error('boş akış'); }
      await this.idle(); if (me() && this.ms.readyState === 'open' && this.sb) { this.busy = false; const e = this.has(this.v.currentTime); if (!e || e > this.v.currentTime) this.ms.endOfStream(); }
    } catch (e) { if (me() && e.name !== 'AbortError') { console.warn(e.message); this.close(); this.fail(e); } }
  }
  async put(b, me) {
    for (let k = 0; k < 40 && me(); k++) {
      await this.idle(); if (!me()) return; const c = this.v.currentTime, bf = this.v.buffered;
      if (bf.length && bf.start(0) < c - BEHIND - 20) { this.sb.remove(0, c - BEHIND); await this.idle(); if (!me()) return; }
      try { this.sb.appendBuffer(b); await this.idle(); return; } catch (e) { if (e.name !== 'QuotaExceededError') throw e; if (c > 12) { this.sb.remove(0, c - 10); await this.idle(); } await new Promise(r => setTimeout(r, 500)); }
    }
  }
  close() { this.dead = true; this.gen++; clearTimeout(this.st); this.v.removeEventListener('seeking', this.onseek); if (this.ctl) this.ctl.abort(); }
}

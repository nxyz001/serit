// Altyazı çizimi: konuşmalar okunaklı ortak biçimde altta, tabela ve konumlu yazılar dosyadaki yerinde.
import { el } from './dil.js';
const FONT = '"Segoe UI Variable Display","Segoe UI",sans-serif', px = n => n.toFixed(2) + 'px';
function outline(w, c, blur = 0) { if (!(w > 0)) return blur ? `0 0 ${px(blur)} rgb(${c})` : 'none'; const o = []; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; o.push(`${px(Math.cos(a) * w)} ${px(Math.sin(a) * w)} ${px(blur)} rgb(${c})`); } return o.join(); }
export class Altyazi {
  constructor(box, v) { this.box = box; this.v = v; this.size = 1; this.clear(); }
  clear() { this.data = null; this.key = null; this.box.replaceChildren(); this.anim = []; }
  set(d) { this.clear(); this.data = d && d.cues.length ? d : null; }
  rect() { const W = this.box.clientWidth, H = this.box.clientHeight, a = (this.v.videoWidth / this.v.videoHeight) || 16 / 9, w = Math.min(W, H * a), h = w / a; return { x: (W - w) / 2, y: (H - h) / 2, w, h }; }
  draw(at) {
    const d = this.data; if (!d) return; const on = []; for (let i = 0; i < d.cues.length && d.cues[i].s <= at; i++) if (at < d.cues[i].e) on.push(i);
    const r = this.rect(), key = on.join() + '|' + Math.round(r.w) + '|' + Math.round(r.y) + '|' + this.size;
    if (key !== this.key) { this.key = key; this.build(on.map(i => d.cues[i]), r); }
    for (const f of this.anim) f(at);
  }
  build(list, r) {
    const d = this.data, k = d.h ? r.h / d.h : 1, kx = d.w ? r.w / d.w : 1, box = this.box; box.replaceChildren(); this.anim = [];
    const alt = el('div', { className: 'alt' }), ust = el('div', { className: 'ust' }), said = new Set(); box.append(ust, alt); alt.style.bottom = ust.style.top = px(r.y + r.h * .045);
    for (const c of list.slice(0, 120)) {
      const sign = c.runs && (c.pos || c.rot || c.an >= 4 && c.an <= 6);
      if (!sign) { // konuşma
        if (said.has(c.t)) continue; said.add(c.t); const p = el('p'); if (c.runs) for (const q of c.runs) { const s = el('span', { textContent: q.t }); if (q.i) s.style.fontStyle = 'italic'; if (q.c !== '255,255,255' && q.c !== '0,0,0') s.style.color = `rgb(${q.c})`; p.append(s); } else { p.textContent = c.t; if (c.i) p.style.fontStyle = 'italic'; }
        (c.top ? ust : alt).append(p); this.fade(p, c); continue;
      }
      const col = (c.an - 1) % 3, row = Math.floor((c.an - 1) / 3), n = el('div', { className: 'tabela' }), pos = c.pos || [col === 0 ? c.ml : col === 1 ? d.w / 2 : d.w - c.mr, row === 0 ? d.h - c.mv : row === 1 ? d.h / 2 : c.mv];
      n.style.textAlign = ['left', 'center', 'right'][col]; n.style.zIndex = Math.max(0, Math.min(999, Math.round(c.la) + 1)); n.style.transformOrigin = '0 0';
      for (const q of c.runs) { const s = el('span', { textContent: q.t }), f = q.fs * k * .82; Object.assign(s.style, { fontFamily: (q.fn ? JSON.stringify(q.fn) + ',' : '') + FONT, fontSize: px(f), fontWeight: q.b ? 700 : 400, fontStyle: q.i ? 'italic' : 'normal', color: `rgb(${q.c})`, opacity: q.al ?? 1, textShadow: outline(q.bo * k, q.oc, (q.bl || 0) * k) }); n.append(s); }
      const put = (x, y) => { n.style.transform = `translate(${px(r.x + x * kx)},${px(r.y + y * k)})${c.rot ? ` rotate(${-c.rot}deg)` : ''}${c.sx || c.sy ? ` scale(${c.sx || 1},${c.sy || 1})` : ''} translate(${-col * 50}%,${row === 0 ? -100 : row === 1 ? -50 : 0}%)`; };
      put(pos[0], pos[1]); if (c.move) { const [x1, y1, x2, y2, a = 0, b = 0] = c.move, t0 = c.s + a / 1000, t1 = b ? c.s + b / 1000 : c.e; this.anim.push(at => { const q = Math.min(1, Math.max(0, (at - t0) / Math.max(.001, t1 - t0))); put(x1 + (x2 - x1) * q, y1 + (y2 - y1) * q); }); }
      box.append(n); this.fade(n, c);
    }
  }
  fade(n, c) { if (c.fad) this.anim.push(at => { n.style.opacity = Math.max(0, Math.min(1, c.fad[0] ? (at - c.s) * 1000 / c.fad[0] : 1, c.fad[1] ? (c.e - at) * 1000 / c.fad[1] : 1)); }); }
}

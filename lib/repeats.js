'use strict';
// İki bölümün parmak izlerini kaydırarak karşılaştırır; ortak parçaları (opening, özet, ending) bulur.
function pop(x) { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); x = (x + (x >>> 4)) & 0x0f0f0f0f; return Math.imul(x, 0x01010101) >>> 24; }

// a, b: örnek dizileri; dist(i,j) 0..1 (1 = alakasız). Köşegenlerde uzun benzerlik şeritlerini arar.
function diagonals(n, m, dist, { win, max, minLen }) {
  const found = [];
  const ring = new Float32Array(win);
  for (let off = -(n - win); off <= m - win; off++) { // j = i + off
    const i0 = Math.max(0, -off), i1 = Math.min(n, m - off);
    if (i1 - i0 < win) continue;
    let sum = 0, start = -1, tot = 0;
    for (let i = i0, k = 0; i < i1; i++, k++) {
      const d = dist(i, i + off), r = k % win;
      if (k >= win) sum -= ring[r];
      ring[r] = d; sum += d;
      const ok = k >= win - 1 && sum / win < max;
      if (ok) { if (start < 0) { start = i - win + 1; tot = 0; } tot += sum / win; }
      if ((!ok || i === i1 - 1) && start >= 0) { const end = ok ? i + 1 : i; if (end - start >= minLen) found.push({ a: start, b: start + off, len: end - start, score: tot / Math.max(1, end - start - win + 1) }); start = -1; }
    }
  }
  // aynı bölgeyi gören komşu köşegenlerden en iyisini tut
  found.sort((x, y) => (y.len * (1 - y.score)) - (x.len * (1 - x.score)));
  const keep = [];
  for (const f of found) if (!keep.some(k => Math.min(k.a + k.len, f.a + f.len) - Math.max(k.a, f.a) > f.len * 0.4)) keep.push(f);
  return keep;
}

function compare(A, B, hops, fps) {
  const out = [];
  const x = A.fp, y = B.fp;
  for (const s of diagonals(A.m, B.m, (i, j) => (x[i] && y[j]) ? pop(x[i] ^ y[j]) / 32 : 0.5, { win: hops * 6, max: 0.34, minLen: hops * 8 }))
    out.push({ a: s.a / hops, b: s.b / hops, len: s.len / hops, score: s.score, kind: 'ses' });
  const h = A.hash, g = B.hash;
  for (const s of diagonals(A.n, B.n, (i, j) => { const p = h[i * 2], q = h[i * 2 + 1], r = g[j * 2], t = g[j * 2 + 1]; return (p | q) && (r | t) ? (pop(p ^ r) + pop(q ^ t)) / 64 : 0.4; }, { win: fps * 6, max: 0.2, minLen: fps * 8 }))
    out.push({ a: s.a / fps, b: s.b / fps, len: s.len / fps, score: s.score, kind: 'goruntu' });
  return out;
}
module.exports = { compare };

// B'nin başındaki "önceki bölümde" özeti: karelerin A'da (opening/ending dışında) birebir bulunması
function recapMask(A, B, fps, skipA, skipB, limit) {
  const h = A.hash, g = B.hash, m = Math.min(B.n, Math.round(limit * fps)), mask = new Uint8Array(m);
  const inside = (list, t) => list.some(s => t >= s.start - 1 && t < s.end + 1);
  const js = []; for (let j = 0; j < A.n - 1; j++) if (!inside(skipA, j / fps) && (h[j * 2] | h[j * 2 + 1])) js.push(j);
  for (let i = 0; i < m; i++) {
    if (inside(skipB, i / fps) || !(g[i * 2] | g[i * 2 + 1])) continue;
    let best = 64;
    for (const j of js) { const d = pop(g[i * 2] ^ h[j * 2]) + pop(g[i * 2 + 1] ^ h[j * 2 + 1]); if (d < best) best = d; }
    mask[i] = best <= 5 ? 1 : 0;
  }
  return mask;
}
module.exports.recapMask = recapMask;

// Bir serinin bütün bölümleri için atlanabilir parçaları çıkarır.
// eps: [{ id, print, duration, season }] sıralı. cache: çift sonuçları.
function findRepeats(eps, { hops, fps, cache = {}, reach = 2, onStep } = {}) {
  const cand = new Map(eps.map(e => [e.id, []]));
  for (let i = 0; i < eps.length; i++) for (let j = i + 1; j <= Math.min(eps.length - 1, i + reach); j++) {
    const A = eps[i], B = eps[j], key = A.id + '~' + B.id;
    if (!cache[key]) cache[key] = compare(A.print, B.print, hops, fps).filter(s => s.len >= 35).map(s => ({ a: s.a, b: s.b, len: s.len }));
    if (onStep) onStep();
    // aynı kaymaya sahip ses ve görüntü bulgularını birleştir
    const segs = [];
    for (const s of [...cache[key]].sort((x, y) => y.len - x.len)) {
      const hit = segs.find(g => Math.abs((g.b - g.a) - (s.b - s.a)) < 2.5 && s.a < g.a + g.len + 3 && g.a < s.a + s.len + 3);
      if (hit) { const a = Math.min(hit.a, s.a), end = Math.max(hit.a + hit.len, s.a + s.len), off = hit.b - hit.a; hit.a = a; hit.b = a + off; hit.len = end - a; } else segs.push({ ...s });
    }
    for (const s of segs) {
      if (s.len > 0.5 * Math.min(A.duration, B.duration)) continue; // aynı dosyanın kopyası
      cand.get(A.id).push([s.a, s.a + s.len]); cand.get(B.id).push([s.b, s.b + s.len]);
    }
  }
  const med = l => { const s = [...l].sort((x, y) => x - y); return s[(s.length - 1) >> 1]; };
  const out = {};
  for (const e of eps) {
    const groups = [];
    for (const c of cand.get(e.id)) {
      const g = groups.find(q => Math.min(q.e, c[1]) - Math.max(q.s, c[0]) > 0.5 * Math.min(q.e - q.s, c[1] - c[0]));
      if (g) { g.l.push(c); g.s = med(g.l.map(x => x[0])); g.e = med(g.l.map(x => x[1])); } else groups.push({ s: c[0], e: c[1], l: [c] });
    }
    out[e.id] = groups.filter(g => g.e - g.s >= 35).map(g => ({ start: Math.max(0, g.s), end: Math.min(e.duration, g.e), kind: (g.s + g.e) / 2 < e.duration / 2 ? 'opening' : 'ending' })).sort((a, b) => a.start - b.start);
  }
  for (let i = 1; i < eps.length; i++) {
    const A = eps[i - 1], B = eps[i], key = 'r' + A.id + '~' + B.id, limit = Math.min(480, B.duration * 0.35);
    if (!cache[key]) {
      const m = recapMask(A.print, B.print, fps, out[A.id], out[B.id], limit);
      let best = null, s = -1, last = -1, hits = 0;
      const close = () => { if (s >= 0) { const len = last - s + 1; if (len / fps >= 25 && hits / len > 0.6 && (!best || len > best[1] - best[0])) best = [s, last + 1]; } };
      for (let k = 0; k < m.length; k++) if (m[k]) { if (s < 0 || k - last > fps * 6) { close(); s = k; hits = 0; } hits++; last = k; }
      close();
      cache[key] = best ? [best[0] / fps, best[1] / fps] : [];
    }
    const r = cache[key];
    if (r.length) { out[B.id].push({ start: r[0], end: r[1], kind: 'recap' }); out[B.id].sort((a, b) => a.start - b.start); }
  }
  return out;
}
module.exports.findRepeats = findRepeats;

'use strict';
// Medya klasörlerini tarar ve dosyaları seri / film kayıtlarına gruplar.
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const P = require('./parse');

const hash = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 14);
const collator = new Intl.Collator('tr', { numeric: true, sensitivity: 'base' });

const idOf = (kind, root, key) => hash(kind + '|' + root.toLowerCase() + '|' + key);

async function walk(dir, depth, out, bad = []) {
  if (depth > 7) return out;
  let ents;
  try { ents = await fsp.readdir(dir, { withFileTypes: true }); } catch { bad.push(dir); return out; }
  for (const e of ents) {
    if (e.name.startsWith('.') || e.name.startsWith('$') || e.name === 'System Volume Information') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await walk(p, depth + 1, out, bad);
    else if (e.isFile()) {
      const x = path.extname(e.name).toLowerCase();
      if (P.VIDEO_EXT.has(x) || P.SUB_EXT.has(x)) out.push(p);
    }
  }
  return out;
}

function subsFor(videoPath, ep, subsByDir, videosInDir) {
  const dir = path.dirname(videoPath);
  const pool = [...(subsByDir.get(dir) || [])];
  for (const [sd, list] of subsByDir) {
    if (sd !== dir && path.dirname(sd) === dir && P.SUBDIR_RE.test(path.basename(sd))) pool.push(...list);
  }
  const vb = path.basename(videoPath, path.extname(videoPath)).toLowerCase();
  let m = pool.filter(s => {
    const sb = path.basename(s, path.extname(s)).toLowerCase();
    if (!sb.startsWith(vb)) return false;
    const r = sb.slice(vb.length);
    return r === '' || /^[^0-9a-z]/i.test(r);
  });
  if (!m.length && ep != null) m = pool.filter(s => P.parseName(path.basename(s), { kind: 'anime' }).episode === ep);
  if (!m.length && videosInDir === 1) m = pool;
  return m
    .map(s => ({ path: s, name: path.basename(s), lang: P.isTr(path.basename(s)) ? 'TR' : path.extname(s).slice(1).toUpperCase() }))
    .sort((a, b) => (b.lang === 'TR') - (a.lang === 'TR') || collator.compare(a.name, b.name));
}

async function scanRoot(root, bad = []) {
  const kind = root.type; // anime | series | movie
  const files = await walk(root.path, 0, [], bad);
  const videos = [], subsByDir = new Map(), vidsPerDir = new Map();
  for (const f of files) {
    const x = path.extname(f).toLowerCase();
    if (P.SUB_EXT.has(x)) {
      const d = path.dirname(f);
      if (!subsByDir.has(d)) subsByDir.set(d, []);
      subsByDir.get(d).push(f);
    } else videos.push(f);
  }
  // istatistik + örnek (sample) dosyaları ayıkla
  const vids = [];
  for (const v of videos) {
    let st;
    try { st = await fsp.stat(v); } catch { bad.push(v); continue; }
    if (/(^|[^a-z])sample([^a-z]|$)/i.test(path.basename(v)) && st.size < 80e6) continue;
    vids.push({ path: v, size: st.size, mtime: st.mtimeMs });
    const d = path.dirname(v);
    vidsPerDir.set(d, (vidsPerDir.get(d) || 0) + 1);
  }

  // movie kökünde bir klasördeki video sayısı (ekstralar hariç)
  const mainPerTop = new Map();
  for (const v of vids) {
    const parts = path.relative(root.path, v.path).split(path.sep);
    if (parts.length > 1 && !parts.slice(1, -1).some(p => P.EXTRA_DIR_RE.test(p))) {
      mainPerTop.set(parts[0], (mainPerTop.get(parts[0]) || 0) + 1);
    }
  }

  const groups = new Map();
  for (const v of vids) {
    const rel = path.relative(root.path, v.path);
    const parts = rel.split(path.sep);
    const fileName = parts[parts.length - 1];
    const top = parts.length > 1 ? parts[0] : null;
    const midDirs = parts.slice(1, -1);
    const extra = midDirs.some(p => P.EXTRA_DIR_RE.test(p));
    let key, titleSrc, info;

    if (kind === 'movie') {
      if (top && mainPerTop.get(top) === 1) { key = 'd:' + top.toLowerCase(); titleSrc = P.parseName(top, { kind, isFolder: true }); }
      else { titleSrc = P.parseName(fileName, { kind }); key = 'f:' + P.normKey(titleSrc.title) + (titleSrc.year || ''); }
      info = { season: extra ? 0 : 1, episode: null };
    } else {
      const fp = P.parseName(fileName, { kind });
      if (top) { key = 'd:' + top.toLowerCase(); titleSrc = P.parseName(top, { kind, isFolder: true }); }
      else {
        // klasörsüz dosyalar: dosya adındaki başlığa göre grupla
        const t = kind === 'anime' ? fp.title : (fp.baseTitle || fp.title);
        key = 't:' + P.normKey(t || fileName);
        titleSrc = { ...fp, title: t || path.basename(fileName, path.extname(fileName)) };
      }
      let season = null;
      for (const d of midDirs) { const m = d.match(P.SEASON_DIR_RE); if (m) season = +(m[1] || m[2]); }
      if (season == null) season = fp.season;
      if (season == null && kind === 'series') season = fp.titleSeason;
      if (extra) season = 0;
      info = { season: season == null ? 1 : season, episode: fp.episode };
    }

    if (!groups.has(key)) {
      const display = kind === 'series' ? (titleSrc.baseTitle || titleSrc.title) : titleSrc.title;
      groups.set(key, {
        id: idOf(kind, root.path, key), gk: key, kind,
        type: kind,
        root: root.path,
        folder: top ? path.join(root.path, top) : null,
        title: display || 'Adsız',
        year: titleSrc.year || null,
        episodes: [],
        addedAt: 0,
      });
    }
    const g = groups.get(key);
    g.addedAt = Math.max(g.addedAt, v.mtime);
    g.episodes.push({
      path: v.path, name: fileName, size: v.size, mtime: v.mtime,
      season: info.season, episode: info.episode,
      subs: subsFor(v.path, info.episode, subsByDir, vidsPerDir.get(path.dirname(v.path))),
    });
  }

  const items = [];
  for (const g of groups.values()) {
    g.episodes.sort((a, b) => (a.season === 0) - (b.season === 0) || a.season - b.season
      || (a.episode ?? 1e9) - (b.episode ?? 1e9) || collator.compare(a.name, b.name));
    // bölüm numarası olmayanlara sıra numarası ver (dizi/anime)
    if (g.type !== 'movie') {
      const used = new Set(g.episodes.filter(e => e.episode != null).map(e => e.season + ':' + e.episode));
      const counter = {};
      for (const e of g.episodes) {
        if (e.episode == null) {
          let n = counter[e.season] || 1;
          while (used.has(e.season + ':' + n)) n++;
          e.episode = n; used.add(e.season + ':' + n); counter[e.season] = n + 1;
        }
      }
    }
    for (const e of g.episodes) e.key = g.id + '|' + e.name;
    items.push(g);
  }
  return items;
}

async function exists(p) { try { return (await fsp.stat(p)).isDirectory(); } catch { return false; } }

async function scanAll(roots) {
  const items = [], status = {};
  for (const r of roots) {
    const ok = await exists(r.path);
    const bad = []; if (ok) items.push(...await scanRoot(r, bad));
    status[r.path] = ok && !bad.length; // yalnızca eksiksiz okunan klasör için true
  }
  return { items, status };
}

module.exports = { scanAll, scanRoot, idOf, exists };

'use strict';
// Dosya / klasör adlarından başlık, yıl, sezon ve bölüm bilgisini çıkarır.

const VIDEO_EXT = new Set(['.mp4', '.mkv', '.webm', '.m4v', '.mov', '.avi', '.ogv', '.ts', '.m2ts', '.wmv', '.flv']);
const SUB_EXT = new Set(['.srt', '.vtt', '.ass', '.ssa']);
const TR_RE = /(^|[._\s\-\[(])(tr|tur|turkish|türkçe|turkce)([._\s\-\])]|$)/i;
const SEASON_DIR_RE = /^(?:season|sezon|seri|s)\s*0*(\d{1,2})$|^0*(\d{1,2})\s*\.?\s*sezon$/i;
const EXTRA_DIR_RE = /^(?:extras?|featurettes?|specials?|ovas?|ncop|nced|ekstra(?:lar)?|samples?|bonus|trailers?)$/i;
const SUBDIR_RE = /^(?:subs?|subtitles?|altyaz[ıi](?:lar)?|tr|turkish|türkçe)$/i;
const YEAR = '(?:19[3-9]\\d|20[0-4]\\d)';

const JUNK_RE = new RegExp('(?<![a-z0-9])(?:' + [
  '\\d{3,4}p', '4k', 'uhd', '[xh][ .]?26[45]', 'hevc', 'avc', '10[ -]?bit', '8[ -]?bit', 'hi10p?',
  'aac(?:[ .]?[257]\\.[01])?', 'flac', 'opus', 'dts(?:-hd)?(?:[ .]?ma)?', 'ddp?(?:[ .]?[257]\\.[01])?', 'e?ac3', 'atmos', 'truehd',
  'web(?:[ -]?dl|rip)?', 'bd(?:rip)?', 'brrip', 'blu[ -]?ray', 'hdtv', 'dvd(?:rip)?', 'hdr(?:10)?', 'remux',
  'proper', 'repack', 'multi', 'dual[ -]?audio', 'tr[ -]?dublaj', 'dublaj', 'altyaz[ıi]l[ıi]', 'türkçe', 'turkce',
  'nf', 'amzn', 'dsnp', 'hmax', 'uncensored', 'batch', 'complete', 'extended', 'unrated', 'directors cut'
].join('|') + ')(?![a-z0-9])', 'gi');

function stripName(name, isFolder) {
  let s = isFolder ? name : name.replace(/\.[^.]{1,5}$/, '');
  let year = null;
  const py = s.match(new RegExp('[\\[(](' + YEAR + ')[\\])]'));
  if (py) year = +py[1];
  s = s.replace(/\[[^\]]*\]|\{[^}]*\}|\([^)]*\)/g, ' ');
  // "Breaking.Bad.S01E01" gibi noktalı adlar
  if (/[._]/.test(s) && (s.match(/ /g) || []).length < 2) s = s.replace(/[._]+/g, ' ');
  else s = s.replace(/_+/g, ' ');
  s = s.replace(JUNK_RE, ' ').replace(/\s+/g, ' ').trim();
  return { s, year };
}

function tidy(t) {
  return t.replace(/[\s\-–—:,.~|]+$/g, '').replace(/^[\s\-–—:,.~|]+/g, '').replace(/\s+/g, ' ').trim();
}

// Başlığın sonundaki sezon ifadesini ayırır: "Show S2", "Show Season 2", "Show 2nd Season", "Show 2. Sezon"
function splitSeason(title) {
  const m = title.match(/\s(?:S(\d{1,2})|Season\s*(\d{1,2})|(\d{1,2})(?:st|nd|rd|th)\s+Season|(\d{1,2})\s*\.\s*Sezon|Sezon\s*(\d{1,2}))$/i);
  if (!m) return { base: title, season: null };
  return { base: tidy(title.slice(0, m.index)), season: +(m[1] || m[2] || m[3] || m[4] || m[5]) };
}

// kind: 'anime' | 'series' | 'movie'
function parseName(name, { kind = 'series', isFolder = false } = {}) {
  const { s, year: parenYear } = stripName(name, isFolder);
  let year = parenYear, season = null, episode = null, title = s;

  if (kind === 'movie') {
    const re = new RegExp('(?<![0-9])(' + YEAR + ')(?![0-9])', 'g');
    let m, last = null;
    while ((m = re.exec(s))) if (m.index > 0) last = m;
    if (last && !parenYear) { year = year || +last[1]; title = s.slice(0, last.index); }
    return { title: tidy(title) || tidy(s), year, season: null, episode: null };
  }

  const tries = [
    [/(?<![a-z0-9])S(\d{1,2})\s*E(\d{1,4})(?![0-9])/i, m => [+m[1], +m[2]]],
    [/(?<![a-z0-9])(\d{1,2})x(\d{2,3})(?![0-9])/i, m => [+m[1], +m[2]]],
    [/(\d{1,2})\s*\.?\s*sezon\s*(\d{1,4})\s*\.?\s*b[öo]l[üu]m/i, m => [+m[1], +m[2]]],
    [/(?:season|sezon)\s*(\d{1,2})\s*(?:episode|ep|b[öo]l[üu]m)\s*(\d{1,4})/i, m => [+m[1], +m[2]]],
    [/(?<![a-z0-9])(?:ep?|episode|b[öo]l[üu]m)\s*\.?\s*(\d{1,4})(?:v\d)?(?![0-9])/i, m => [null, +m[1]]],
    [/(?<![0-9])(\d{1,4})\s*\.\s*b[öo]l[üu]m/i, m => [null, +m[1]]],
    [/\s[-–]\s*(\d{1,4})(?:v\d)?(?=\s|$)/, m => [null, +m[1]]],
    [/(?:^|\s)(\d{1,4})(?:v\d)?$/, m => [null, +m[1]]],
  ];
  for (const [re, fn] of tries) {
    const m = s.match(re);
    if (m) {
      const n = fn(m);
      if (n[1] != null && n[1] >= 1900 && n[1] <= 2100 && !m[0].match(/[ex]/i)) continue; // yıl, bölüm değil
      [season, episode] = n;
      title = s.slice(0, m.index);
      break;
    }
  }
  title = tidy(title);
  // başlığın sonundaki yıl: "Doctor Who 2005"
  const ym = title.match(new RegExp('\\s(' + YEAR + ')$'));
  if (ym) { year = year || +ym[1]; title = tidy(title.slice(0, ym.index)); }
  const sp = splitSeason(title);
  return { title, baseTitle: sp.base, titleSeason: sp.season, year, season, episode };
}

function normKey(s) {
  return (s || '').toLocaleLowerCase('tr').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, ' ').trim();
}

const isTr = name => TR_RE.test(name.replace(/\.[^.]+$/, ''));

module.exports = { VIDEO_EXT, SUB_EXT, SEASON_DIR_RE, EXTRA_DIR_RE, SUBDIR_RE, parseName, splitSeason, normKey, isTr };

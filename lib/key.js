'use strict';
// Kayıt anahtarı. Anahtarın kendisi Windows hesabına bağlı şifrelemeyle (Electron safeStorage) saklanır.
// Electron'un o iş için kullandığı ara anahtar "Local State" dosyasında durur ve o dosya bozulabilir;
// bu yüzden ara anahtarın (yine Windows hesabına kilitli) kopyası da yanımızda tutulur.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { writeAtomic } = require('./vault');
const FILES = ['anahtar.json', 'anahtar.yedek.json'];
const read = f => { try { const o = JSON.parse(fs.readFileSync(f, 'utf8')); return o && typeof o === 'object' ? o : null; } catch { return null; } };
const osKey = dir => { const s = read(path.join(dir, 'Local State')); return s && s.os_crypt && typeof s.os_crypt.encrypted_key === 'string' ? s.os_crypt.encrypted_key : null; };

// Uygulama hazır olmadan önce çağrılır.
function repairOs(dir) {
  const rec = FILES.map(f => read(path.join(dir, f))).find(r => r && r.os); if (!rec || osKey(dir) === rec.os) return false;
  const f = path.join(dir, 'Local State'), s = read(f) || {}; s.os_crypt = { ...s.os_crypt, encrypted_key: rec.os };
  try { writeAtomic(f, JSON.stringify(s)); return true; } catch { return false; }
}
// { key, fresh, lost }  lost: eski anahtar vardı ama açılamadı
function loadKey(dir, safe) {
  if (!safe.isEncryptionAvailable()) return { key: null, fresh: false, lost: false, off: true };
  const recs = FILES.map(f => [f, read(path.join(dir, f))]); let had = FILES.some(f => fs.existsSync(path.join(dir, f)));
  for (const [f, r] of recs) try {
    const key = Buffer.from(safe.decryptString(Buffer.from(r.k, 'base64')), 'base64'); if (key.length !== 32) continue;
    for (const [g, q] of recs) if (g !== f && (!q || q.k !== r.k)) writeAtomic(path.join(dir, g), JSON.stringify(r));
    return { key, fresh: false, lost: false };
  } catch {}
  if (had) { const t = Date.now(); for (const f of FILES) try { fs.renameSync(path.join(dir, f), path.join(dir, `acilamayan-${t}-${f}`)); } catch {} }
  // yeni anahtar hemen yazılmaz: ara anahtar diske inmeden yazılırsa ani kapanmada açılamaz (rememberOs yazar)
  const key = crypto.randomBytes(32); return { key, fresh: true, lost: had, rec: { k: safe.encryptString(key.toString('base64')).toString('base64') } };
}
// Ara anahtar diske inince kopyasını al. true: anahtar zinciri artık tam.
// force: uygulama düzgün kapanıyor, ara anahtar birazdan kendiliğinden yazılacak.
function rememberOs(dir, rec, force) {
  const os = osKey(dir), r = rec || read(path.join(dir, FILES[0])); if (!r) return false;
  if (!os) { if (force && rec) for (const f of FILES) writeAtomic(path.join(dir, f), JSON.stringify(rec)); return false; }
  if (rec || r.os !== os) for (const f of FILES) writeAtomic(path.join(dir, f), JSON.stringify({ ...r, os }));
  return true;
}
module.exports = { repairOs, loadKey, rememberOs };

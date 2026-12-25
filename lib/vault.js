'use strict';
// Diskteki her dosya AES-256-GCM ile şifrelenir. Dosyanın adı da imzaya girer: dosyalar birbirinin yerine konamaz.
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const MAGIC = Buffer.from('SRT1');

function seal(key, name, buf) {
  if (!key) return Buffer.from(buf);
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv); c.setAAD(Buffer.from(name));
  const body = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), body]);
}
const isSealed = b => b.length >= 32 && b.subarray(0, 4).equals(MAGIC);
// Şifresiz (1.0 sürümünden kalma) dosyayı olduğu gibi döndürür; bozuk ya da başka anahtarla yazılmışsa hata verir.
// strict: eski dosyalar taşındıktan sonra şifresiz dosya kabul edilmez.
function open(key, name, b, strict) {
  if (!isSealed(b)) { if (strict && key) throw new Error('şifresiz dosya'); return b; }
  if (!key) throw new Error('anahtar yok');
  const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(4, 16), { authTagLength: 16 }); d.setAAD(Buffer.from(name)); d.setAuthTag(b.subarray(16, 32));
  return Buffer.concat([d.update(b.subarray(32)), d.final()]);
}
// Yarım yazılmış dosya kalmasın: önce yanına yaz, diske indir, sonra yerine koy.
function writeAtomic(file, buf) {
  const t = file + '.yeni', fd = fs.openSync(t, 'w');
  try { fs.writeFileSync(fd, buf); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  for (let i = 0; ; i++) try { fs.renameSync(t, file); return; } catch (e) {
    if (i >= 5) { try { fs.unlinkSync(t); } catch {} throw e; }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 40); // virüs tarayıcısı dosyayı kısa süre tutabilir
  }
}
const put = (key, dir, name, buf) => writeAtomic(path.join(dir, name), seal(key, name, buf));
const get = (key, dir, name, strict) => open(key, name, fs.readFileSync(path.join(dir, name)), strict);
module.exports = { seal, open, isSealed, writeAtomic, put, get };

'use strict';
// Kayıtları tek dosyaya aktarır. Parola verilirse içerik şifrelenir; dosya başka bilgisayarda da açılır.
const c = require('crypto');
const KEEP = ['roots', 'settings', 'progress', 'marks', 'titles', 'last', 'prefs', 'fix'];
const derive = (pw, salt) => new Promise((ok, no) => c.scrypt(String(pw).normalize('NFKC'), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 1e8 }, (e, k) => e ? no(e) : ok(k)));
async function pack(data, pw) {
  const body = Object.fromEntries(KEEP.filter(k => data[k] !== undefined).map(k => [k, data[k]])), head = { serit: 1, date: new Date().toISOString() };
  if (!pw) return Buffer.from(JSON.stringify({ ...head, data: body }));
  const salt = c.randomBytes(16), iv = c.randomBytes(12), x = c.createCipheriv('aes-256-gcm', await derive(pw, salt), iv), enc = Buffer.concat([x.update(JSON.stringify(body), 'utf8'), x.final()]);
  return Buffer.from(JSON.stringify({ ...head, salt: salt.toString('base64'), iv: iv.toString('base64'), tag: x.getAuthTag().toString('base64'), enc: enc.toString('base64') }));
}
// { data } | { need: true } parola gerekli | { error }
async function unpack(buf, pw) {
  let o; try { o = JSON.parse(buf.toString('utf8')); } catch { return { error: 'bad' }; }
  if (!o || o.serit !== 1) return { error: 'bad' }; if (o.data && typeof o.data === 'object') return { data: o.data };
  if (typeof o.enc !== 'string') return { error: 'bad' }; if (!pw) return { need: true };
  try { const tag = Buffer.from(o.tag, 'base64'); if (tag.length !== 16) return { error: 'bad' }; const x = c.createDecipheriv('aes-256-gcm', await derive(pw, Buffer.from(o.salt, 'base64')), Buffer.from(o.iv, 'base64')); x.setAuthTag(tag); return { data: JSON.parse(Buffer.concat([x.update(Buffer.from(o.enc, 'base64')), x.final()]).toString('utf8')) }; } catch { return { error: 'password' }; }
}
module.exports = { pack, unpack };

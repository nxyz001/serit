'use strict';
const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const B = path.join(__dirname, '..', 'bin');
test('ffmpeg: dosyalar kayıtlı sağlama değeriyle aynı', () => { for (const l of fs.readFileSync(path.join(B, 'SHA256.txt'), 'utf8').trim().split('\n')) { const [h, f] = l.split(/\s+\*?/); A.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(B, f))).digest('hex'), h, f); } });
test('ffmpeg: GPL ya da dağıtılamaz parça içermez', () => { const v = execFileSync(path.join(B, 'ffmpeg.exe'), ['-version']).toString(); A.doesNotMatch(v, /--enable-(gpl|nonfree)/); A.match(v, /version n9\./); });

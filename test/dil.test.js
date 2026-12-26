'use strict';
const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(R, f), 'utf8');
test('her Türkçe metnin İngilizcesi var, araya giren değerler aynı', async () => {
  const EN = (await import('data:text/javascript,' + encodeURIComponent(read('ui/en.js')))).default, use = new Set();
  for (const f of ['app', 'player', 'pencere', 'altyazi']) for (const m of read('ui/' + f + '.js').matchAll(/\bt\('((?:\\'|[^'])*)'/g)) use.add(m[1].replace(/\\'/g, "'"));
  const html = read('ui/index.html').replace(/[\s\S]*<body>/, ''); for (const m of html.matchAll(/>([^<>]+)</g)) if (m[1].trim() && !/^[\d.x\s]+$/.test(m[1])) use.add(m[1].trim()); for (const m of html.matchAll(/aria-label="([^"]+)"/g)) use.add(m[1]);
  for (const f of ['main.js', 'lib/store.js']) for (const m of read(f).matchAll(/notice = '((?:\\'|[^'])*)'/g)) use.add(m[1].replace(/\\'/g, "'"));
  A.ok(use.size > 150); A.deepEqual([...use].filter(s => EN[s] == null), []);
  for (const [k, v] of Object.entries(EN)) A.deepEqual([...k.matchAll(/\{\d\}/g)].map(String).sort(), [...v.matchAll(/\{\d\}/g)].map(String).sort(), k);
});

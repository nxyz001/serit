'use strict';
const { contextBridge, ipcRenderer: i } = require('electron');
const api = {};
for (const n of ['state', 'pick', 'drop-root', 'set', 'focus', 'progress', 'marks', 'tracks', 'sub', 'root-move', 'root-type', 'pref', 'segs', 'fix-series', 'fix-ep', 'watched', 'secret', 'opened', 'export', 'import', 'forget', 'wipe', 'about', 'license', 'external', 'retry', 'playing', 'full', 'lights', 'shot', 'reveal', 'notice-ok'])
  api[n.replace(/-(\w)/g, (_, c) => c.toUpperCase())] = (...a) => i.invoke(n, ...a);
for (const n of ['state', 'chunk', 'full']) api['on' + n[0].toUpperCase() + n.slice(1)] = f => i.on(n, (e, p) => f(p));
api.test = process.argv.includes('--serit-deneme');
contextBridge.exposeInMainWorld('api', api);

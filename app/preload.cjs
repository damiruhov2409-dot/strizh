// The only door from the page to the program: a few words about what the player is doing.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('strizhApp', { playing: o => ipcRenderer.send('playing', o ? { a: String(o.a || ''), b: String(o.b || ''), n: o.n | 0 } : null) });

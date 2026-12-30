// The only bridge between the pages and the computer. The pages never choose a path to write to.
const { contextBridge, ipcRenderer: r, webUtils } = require('electron');
contextBridge.exposeInMainWorld('EagleShell', {
  ready: () => r.invoke('ready'), menu: groups => r.send('menu', groups), state: s => r.send('state', s),
  ask: name => r.invoke('ask', name), open: () => r.invoke('open'), recent: i => r.invoke('recent', i), dropped: f => r.invoke('dropped', webUtils.getPathForFile(f)),
  launch: p => r.invoke('launch', p), adopt: () => r.invoke('adopt'),
  save: o => r.invoke('save', o), fresh: () => r.invoke('fresh'), exportText: (name, text) => r.invoke('export', name, text), report: name => r.invoke('report', name),
  print: () => r.invoke('print'), say: (msg, detail) => r.invoke('say', msg, detail), close: () => r.send('close-now'),
  onCommand: fn => r.on('cmd', (_, name, arg) => fn(name, arg)),
});

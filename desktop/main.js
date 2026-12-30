// The EagleTap desktop program: window, menus, project files, printing.
const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, net, shell, nativeTheme, session } = require('electron');
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const ROOT = path.join(__dirname, '..'), HOME = 'https://github.com/RukasuRi-96/EagleTap', EXT = /\.(eagletap|json)$/i;
const FILTERS = [{ name: 'EagleTap project', extensions: ['eagletap'] }, { name: 'Older EagleTap file', extensions: ['json'] }];
if (app.commandLine.hasSwitch('user-data-dir')) app.setPath('userData', app.commandLine.getSwitchValue('user-data-dir'));
app.commandLine.appendSwitch('disable-component-update'); app.commandLine.appendSwitch('disable-background-networking'); // stay offline
app.setAppUserModelId('com.eagletap.app');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

let win, closing = false, groups = [], launchFile = null;
let doc = { path: null, mtime: 0 };
let prefs = { recent: [], path: null, theme: 'system', bounds: null, max: false };
const prefsFile = () => path.join(app.getPath('userData'), 'settings.json');
const loadPrefs = () => { try { const o = JSON.parse(fs.readFileSync(prefsFile(), 'utf8')); if (o && Array.isArray(o.recent)) prefs = { ...prefs, ...o, recent: o.recent.filter(p => typeof p === 'string') }; } catch { /* first run */ } };
const savePrefs = () => { try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(prefsFile(), JSON.stringify(prefs)); } catch { /* settings are not worth stopping for */ } };
const fileArg = (argv, cwd) => { const a = argv.slice(1).find(x => !x.startsWith('-') && EXT.test(x)); return a ? path.resolve(cwd || process.cwd(), a) : null; };
const send = (name, arg) => win && win.webContents.send('cmd', name, arg);

// ---------- Project files ----------
const setDoc = p => { doc = { path: p, mtime: p ? fs.statSync(p).mtimeMs : 0 }; prefs.path = p; if (p) { prefs.recent = [p, ...prefs.recent.filter(q => q !== p)].slice(0, 10); app.addRecentDocument(p); } savePrefs(); buildMenu(); };
const readDoc = p => { try { if (!EXT.test(p)) throw Error('It is not an EagleTap project file.'); return { path: p, name: path.basename(p), text: fs.readFileSync(p, 'utf8') }; } catch (e) { return { error: e.code === 'ENOENT' ? 'The file is no longer there.' : e.message, name: path.basename(p), path: p }; } };
// Write beside the old file, then swap, so a failed save never damages the earlier version.
const writeFile = (p, text) => { const t = p + '.saving'; try { fs.writeFileSync(t, text); fs.renameSync(t, p); } catch (e) { try { fs.unlinkSync(t); } catch { /* never made */ } throw e; } };
const clean = s => String(s || '').replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 100) || 'Untitled network';
const recents = () => prefs.recent.map(p => ({ name: path.basename(p), path: p }));

const on = (ch, fn) => ipcMain.handle(ch, (e, ...a) => { if (e.sender !== win.webContents) throw Error('Unknown sender'); return fn(...a); });
on('ready', () => {
  let last = null; if (prefs.path) { last = readDoc(prefs.path); if (last.error) { doc = { path: null, mtime: 0 }; } else setDoc(prefs.path); }
  const f = launchFile; launchFile = null; return { last, launch: f, recent: recents() };
});
on('ask', async name => ['save', 'discard', 'cancel'][(await dialog.showMessageBox(win, { type: 'warning', title: 'EagleTap', message: `Save the changes to “${name}”?`, detail: 'If you don’t save, the changes since your last save are lost.', buttons: ['Save', 'Don’t save', 'Cancel'], defaultId: 0, cancelId: 2, noLink: true })).response]);
on('say', (message, detail) => dialog.showMessageBox(win, { type: 'info', title: 'EagleTap', message: String(message), detail: String(detail || ''), buttons: ['OK'] }).then(() => null));
const offer = d => { offered = d && !d.error ? d.path : null; return d; };
let offered = null; // the file last read for the pages; it becomes the current project once they accept it
on('open', async () => { const r = await dialog.showOpenDialog(win, { title: 'Open project', defaultPath: doc.path ? path.dirname(doc.path) : app.getPath('documents'), filters: [{ name: 'EagleTap projects', extensions: ['eagletap', 'json'] }], properties: ['openFile'] }); return r.canceled ? null : offer(readDoc(r.filePaths[0])); });
on('recent', p => { if (!prefs.recent.includes(p)) return null; const d = readDoc(p); if (d.error) { prefs.recent = prefs.recent.filter(q => q !== p); savePrefs(); buildMenu(); } return offer(d); });
on('dropped', p => offer(readDoc(String(p))));
on('adopt', () => { if (offered) setDoc(offered); offered = null; return recents(); });
on('fresh', () => { setDoc(null); return recents(); });
on('save', async ({ text, name, as }) => {
  let p = doc.path;
  if (p && !as) { let m = 0; try { m = fs.statSync(p).mtimeMs; } catch { /* deleted: save writes it again */ } if (m && m !== doc.mtime && (await dialog.showMessageBox(win, { type: 'warning', title: 'EagleTap', message: `“${path.basename(p)}” was changed by another program.`, detail: 'Saving now replaces that version with yours.', buttons: ['Replace it', 'Cancel'], defaultId: 1, cancelId: 1, noLink: true })).response) return null; }
  if (!p || as) { const r = await dialog.showSaveDialog(win, { title: 'Save project', defaultPath: p || path.join(app.getPath('documents'), clean(name) + '.eagletap'), filters: FILTERS }); if (r.canceled || !r.filePath) return null; p = EXT.test(r.filePath) ? r.filePath : r.filePath + '.eagletap'; }
  try { writeFile(p, text); setDoc(p); return { name: path.basename(p), recent: recents() }; } catch (e) { return { error: e.message }; }
});
on('export', async (name, text) => {
  const ext = path.extname(name).slice(1) || 'txt', r = await dialog.showSaveDialog(win, { title: 'Export', defaultPath: path.join(doc.path ? path.dirname(doc.path) : app.getPath('documents'), clean(name)), filters: [{ name: ext === 'csv' ? 'Spreadsheet (CSV)' : ext.toUpperCase() + ' file', extensions: [ext] }] });
  if (r.canceled || !r.filePath) return null;
  // Excel needs the byte-order mark to show units such as Ω and °C.
  try { writeFile(r.filePath, ext === 'csv' && !text.startsWith('\ufeff') ? '\ufeff' + text : text); return { name: path.basename(r.filePath) }; } catch (e) { return { error: e.message }; }
});

// ---------- Printing ----------
const inLight = async fn => { nativeTheme.themeSource = 'light'; await new Promise(r => setTimeout(r, 300)); try { return await fn(); } finally { nativeTheme.themeSource = prefs.theme; } };
on('report', async name => {
  const r = await dialog.showSaveDialog(win, { title: 'Save this page as PDF', defaultPath: path.join(doc.path ? path.dirname(doc.path) : app.getPath('documents'), clean(name) + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] }); if (r.canceled || !r.filePath) return null;
  try { fs.writeFileSync(r.filePath, await inLight(() => win.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { top: .5, bottom: .6, left: .5, right: .5 }, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="font-size:8px;width:100%;padding:0 .5in;display:flex;justify-content:space-between"><span>EagleTap. For learning only, not for real designs.</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>' }))); shell.openPath(r.filePath); return { name: path.basename(r.filePath) }; } catch (e) { return { error: e.message }; }
});
on('print', () => inLight(() => new Promise(r => win.webContents.print({ printBackground: true }, () => r(null)))));

// ---------- Window and menus ----------
ipcMain.on('state', (e, s) => { if (!win) return; win.setTitle(`${s.dirty ? '• ' : ''}${doc.path ? path.basename(doc.path) : s.name || 'Untitled network'} - EagleTap`); win.setDocumentEdited(!!s.dirty); });
ipcMain.on('menu', (e, g) => { groups = Array.isArray(g) ? g : []; buildMenu(); });
ipcMain.on('close-now', () => { closing = true; win.close(); });
const theme = (t, label) => ({ label, type: 'radio', checked: prefs.theme === t, click: () => { prefs.theme = nativeTheme.themeSource = t; savePrefs(); } });
// Keys marked shown are handled by the pages, so the menu lists them without taking them over.
const shown = { registerAccelerator: false };
function buildMenu() {
  const c = (label, name, accelerator, x) => ({ label, accelerator, click: () => send(name), ...x }), sep = { type: 'separator' };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: '&File', submenu: [c('&New project', 'new', 'CmdOrCtrl+N'), c('New from &example…', 'examples'), c('&Open…', 'open', 'CmdOrCtrl+O'),
      { label: 'Open &recent', enabled: prefs.recent.length > 0, submenu: [...prefs.recent.map(p => ({ label: p.replace(/&/g, '&&'), click: () => send('recent', p) })), sep, { label: 'Clear this list', click: () => { prefs.recent = []; savePrefs(); buildMenu(); } }] }, sep,
      c('&Save', 'save', 'CmdOrCtrl+S'), c('Save &as…', 'saveas', 'CmdOrCtrl+Shift+S'), sep, c('Save page as P&DF…', 'pdf'), c('&Print…', 'print', 'CmdOrCtrl+P'), sep, { label: 'E&xit', accelerator: 'Alt+F4', ...shown, click: () => win.close() }] },
    { label: '&Edit', submenu: [c('&Undo', 'undo', 'CmdOrCtrl+Z', shown), c('&Redo', 'redo', 'CmdOrCtrl+Y', shown), sep, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    ...(groups.length ? [{ label: '&Tools', submenu: groups.map(g => ({ label: String(g.name).replace(/&/g, '&&'), submenu: g.items.map(i => ({ label: String(i.name).replace(/&/g, '&&'), click: () => send('go', i.href) })) })) }] : []),
    { label: '&View', submenu: [{ role: 'zoomIn', accelerator: 'CmdOrCtrl+=' }, { role: 'zoomOut' }, { role: 'resetZoom' }, sep, { label: 'Colours', submenu: [theme('system', 'Same as Windows'), theme('light', 'Light'), theme('dark', 'Dark')] }, { role: 'togglefullscreen' }] },
    { label: '&Help', submenu: [{ label: 'Lessons and exercises', accelerator: 'F1', click: () => send('go', '#learn') }, { label: 'Accuracy and limits', click: () => send('go', '#accuracy') }, sep, { label: 'Look for a newer version', click: () => shell.openExternal(HOME + '/releases') }, { label: 'About EagleTap', click: () => dialog.showMessageBox(win, { type: 'info', title: 'About EagleTap', message: `EagleTap ${app.getVersion()}`, detail: 'An electrical design workbench for learning.\nDo not use it for real designs.', buttons: ['OK'] }) }] },
  ]));
}
function createWindow() {
  win = new BrowserWindow({ width: 1360, height: 860, ...(prefs.bounds || {}), minWidth: 900, minHeight: 600, show: false, title: 'EagleTap', icon: path.join(__dirname, 'icon.png'), backgroundColor: nativeTheme.shouldUseDarkColors ? '#171513' : '#e7e4df', webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
  if (prefs.max) win.maximize();
  win.once('ready-to-show', () => win.show()); win.on('page-title-updated', e => e.preventDefault());
  win.on('close', e => { if (closing) return; e.preventDefault(); if (win.webContents.isCrashed()) { closing = true; win.close(); } else send('close'); });
  win.on('closed', () => { win = null; });
  for (const ev of ['resize', 'move']) win.on(ev, () => { prefs.max = win.isMaximized(); if (!prefs.max && !win.isMinimized() && !win.isFullScreen()) prefs.bounds = win.getNormalBounds(); });
  win.on('unresponsive', async () => { const r = await dialog.showMessageBox(win, { type: 'warning', title: 'EagleTap', message: 'EagleTap is taking a long time.', detail: 'A large study can take a while. Your work up to the last change is kept.', buttons: ['Wait', 'Close EagleTap'], defaultId: 0, cancelId: 0, noLink: true }); if (r.response) { savePrefs(); app.exit(0); } });
  win.webContents.on('render-process-gone', (e, d) => { if (d.reason !== 'clean-exit' && !closing) win.reload(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://eagletap/')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  win.loadURL('app://eagletap/index.html');
}

if (!app.requestSingleInstanceLock()) app.quit(); else {
  launchFile = fileArg(process.argv);
  app.on('second-instance', (e, argv, cwd) => { if (!win || closing) { const f = fileArg(argv, cwd); app.relaunch({ args: [...(app.isPackaged ? [] : [ROOT]), ...(f ? [f] : [])] }); return; } if (win.isMinimized()) win.restore(); win.focus(); const f = fileArg(argv, cwd); if (f) send('launch', f); });
  on('launch', p => offer(readDoc(String(p))));
  app.on('before-quit', savePrefs); app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    loadPrefs(); nativeTheme.themeSource = prefs.theme;
    protocol.handle('app', async q => {
      const rel = decodeURIComponent(new URL(q.url).pathname).slice(1) || 'index.html', f = path.join(ROOT, rel);
      if (!/^(index\.html$|engine\/|ui\/)/.test(rel) || !f.startsWith(ROOT + path.sep)) return new Response('Not found', { status: 404 });
      try { const r = await net.fetch(pathToFileURL(f).toString()), h = new Headers(r.headers); h.set('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'"); return new Response(r.body, { status: r.status, headers: h }); } catch { return new Response('Not found', { status: 404 }); }
    });
    session.defaultSession.setSpellCheckerEnabled(false); // it would download dictionaries
    session.defaultSession.setPermissionRequestHandler((wc, p, cb) => cb(p === 'clipboard-sanitized-write'));
    buildMenu(); createWindow();
  });
}

// The installed program: starting, saving, opening, recovery, closing, exports and PDF.
// Runs the source by default; set EAGLETAP_EXE to test a packaged or installed copy.
const { _electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eagletap-')), data = path.join(tmp, 'data'), exe = process.env.EAGLETAP_EXE;
const file = path.join(tmp, 'First.eagletap'), second = path.join(tmp, 'Second Ω.eagletap');
let app, p, errs = [];
const start = async (...args) => {
  app = await _electron.launch({ ...(exe ? { executablePath: exe } : {}), args: [...(exe ? [] : [root]), ...(process.platform === 'linux' ? ['--no-sandbox'] : []), '--user-data-dir=' + data, ...args] });
  p = await app.firstWindow(); p.setDefaultTimeout(10000); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  // Stand-ins for the Windows dialogs: each test says what the person picks.
  await app.evaluate(({ dialog, shell }) => { const g = globalThis.pick = { save: null, open: null, box: 0, asked: [] }; dialog.showSaveDialog = async (w, o) => { g.asked.push(o.defaultPath); return { canceled: !g.save, filePath: g.save }; }; dialog.showOpenDialog = async () => ({ canceled: !g.open, filePaths: [g.open] }); dialog.showMessageBox = async (w, o) => { g.asked.push(o.message); return { response: g.box }; }; shell.openPath = async () => ''; });
  await p.waitForFunction(() => document.documentElement.dataset.ready);
};
const pick = o => app.evaluate((_, o) => { Object.assign(globalThis.pick, o, { asked: [] }); }, o), asked = () => app.evaluate(() => globalThis.pick.asked);
const menu = async (...names) => { await app.evaluate(({ Menu }, names) => { let m = Menu.getApplicationMenu(), it; for (const n of names) { it = m.items.find(i => i.label.replace(/&/g, '') === n); if (!it) throw Error('No menu item ' + n); m = it.submenu; } it.click(); }, names); };
const title = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle());
const until = async (f, want, what) => { for (let i = 0; i < 100; i++) { const v = await f().catch(() => null); if (want instanceof RegExp ? want.test(v) : v === want) return; await new Promise(r => setTimeout(r, 100)); } assert.fail(`${what}: wanted ${want}, got ${await f().catch(e => e.message)}`); };
const name = () => p.evaluate(() => M.S.net.name), rename = n => p.evaluate(n => { M.S.net.name = n; M.commit(); }, n);
const quit = async box => { if (box !== undefined) await pick({ box }); const pid = await app.evaluate(() => process.pid), done = app.waitForEvent('close'); await menu('File', 'Exit'); await done; await until(async () => alive(pid), false, 'program stops'); };
// Stops the program itself: on Windows, app.process() can be the shell that started it.
const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
const crash = async () => { const pid = await app.evaluate(() => process.pid); process.kill(pid, 'SIGKILL'); await until(async () => alive(pid), false, 'crashed program stops'); };
(async () => {
  await start(); assert.equal(await p.evaluate(() => location.origin), 'app://eagletap'); await until(title, 'Factory supply - EagleTap', 'first start');
  assert.equal(await p.evaluate(() => typeof require + typeof process), 'undefinedundefined');
  await p.evaluate(() => document.fonts.ready); assert(await p.evaluate(() => [...document.fonts].some(f => f.status === 'loaded')), 'bundled font');

  // Looking at every page is not a change.
  for (const h of await p.$$eval('#nav a', l => l.map(a => a.getAttribute('href')))) { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(60); }
  await p.waitForTimeout(500); assert.equal(await title(), 'Factory supply - EagleTap', 'viewing pages must not mark the project as changed');

  // Save as, change, save, undo.
  await pick({ save: file }); await menu('File', 'Save as…'); await until(title, 'First.eagletap - EagleTap', 'save as'); assert.match((await asked())[0], /Factory supply\.eagletap$/);
  await rename('Changed'); await until(title, '• First.eagletap - EagleTap', 'marks a change');
  await menu('File', 'Save'); await until(title, 'First.eagletap - EagleTap', 'save'); assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).net.name, 'Changed'); assert(!fs.existsSync(file + '.saving'));
  // A value still being typed is saved too.
  await p.evaluate(() => { location.hash = 'tool-lvsize'; }); await p.fill('#t-Iload', '123'); await menu('File', 'Save'); await p.waitForTimeout(500);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).tools.lvsize.Iload, 123); assert.equal(await title(), 'First.eagletap - EagleTap');

  // Cancel keeps the project; "don't save" leaves the file alone; undo cannot bring the old network into the new project.
  await rename('Unsaved'); await pick({ box: 2 }); await menu('File', 'New project'); await until(async () => (await asked()).length, 1, 'asks before New'); await p.waitForTimeout(200); assert.equal(await name(), 'Unsaved');
  await pick({ box: 1 }); await menu('File', 'New project'); await until(name, 'Untitled network', 'new project'); await until(title, 'Untitled network - EagleTap', 'new title'); assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).net.name, 'Changed');
  await menu('Edit', 'Undo'); await p.waitForTimeout(100); assert.equal(await name(), 'Untitled network');
  await pick({ open: file }); await menu('File', 'Open…'); await until(name, 'Changed', 'open'); await until(title, 'First.eagletap - EagleTap', 'open title');

  // A bad file is refused and the project stays.
  const bad = path.join(tmp, 'bad.eagletap'); fs.writeFileSync(bad, 'nope'); await pick({ open: bad }); await menu('File', 'Open…'); await until(async () => /could not be opened/.test((await asked())[0]), true, 'bad file'); assert.equal(await name(), 'Changed'); assert.equal(await title(), 'First.eagletap - EagleTap');

  // Another program changed the file: Cancel keeps that version.
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('"Changed"', '"Elsewhere"')); fs.utimesSync(file, new Date(), new Date(Date.now() + 5000)); await rename('Mine'); await pick({ box: 1 }); await menu('File', 'Save'); await until(async () => /changed by another program/.test((await asked())[0]), true, 'outside change'); assert.match(fs.readFileSync(file, 'utf8'), /Elsewhere/);
  await pick({ box: 0 }); await menu('File', 'Save'); await until(title, 'First.eagletap - EagleTap', 'replace'); assert.match(fs.readFileSync(file, 'utf8'), /"Mine"/);

  // Examples and exercises start a separate project, never overwrite the open file.
  await p.click('#projects'); await p.click('[data-x=solar]'); await until(title, 'Solar building - EagleTap', 'example'); await pick({ save: second }); await menu('File', 'Save'); await until(title, 'Second Ω.eagletap - EagleTap', 'second file');
  await p.evaluate(() => { location.hash = 'learn'; }); await p.locator('[data-start]').first().click(); await until(async () => !/Second/.test(await title()), true, 'exercise is a separate project');
  await p.click('#projects'); assert.equal(await p.locator('[data-r]').count(), 2); await p.locator('[data-r]').first().click(); await until(title, 'Second Ω.eagletap - EagleTap', 'recent');

  // Exports and PDF.
  const csv = path.join(tmp, 'out.csv'), pdf = path.join(tmp, 'out.pdf'); await pick({ save: csv }); await p.evaluate(() => K.save('out.csv', 'Ω,1')); assert.equal(fs.readFileSync(csv, 'utf8'), '\ufeffΩ,1');
  await p.evaluate(() => { location.hash = 'net-lf'; }); await pick({ save: pdf }); await menu('File', 'Save page as PDF…'); await until(async () => fs.existsSync(pdf) && fs.readFileSync(pdf).length > 5000 && fs.readFileSync(pdf).subarray(0, 4).toString(), '%PDF', 'pdf'); if (process.env.KEEP) fs.copyFileSync(pdf, process.env.KEEP);

  // Cancel stops closing. "Don't save" closes, and the next start shows the file as last saved.
  await p.waitForTimeout(500); await rename('Thrown away'); await pick({ box: 2 }); await menu('File', 'Exit'); await until(async () => (await asked()).length, 1, 'asks before closing'); assert.equal(await name(), 'Thrown away');
  await quit(1); await start(); assert.equal(await name(), 'Solar building'); await until(title, 'Second Ω.eagletap - EagleTap', 'reopens last file');

  // After a crash, unsaved work is still there.
  await rename('Survives'); await p.waitForTimeout(1500); await p.evaluate(() => M.flush()); await p.waitForTimeout(6000); await crash();
  await start(); await until(name, 'Survives', 'recovery'); await until(title, '• Second Ω.eagletap - EagleTap', 'recovered work is marked unsaved'); await quit(0); assert.match(fs.readFileSync(second, 'utf8'), /"Survives"/);

  // Double-clicking a project file.
  await start(file); await until(name, 'Mine', 'open from Explorer'); await until(title, 'First.eagletap - EagleTap', 'title from Explorer');
  // Deleted behind our back.
  await quit(); fs.unlinkSync(file); await start(); await until(name, 'Mine', 'deleted file stays open'); await until(title, '• Mine - EagleTap', 'deleted file is unsaved'); await quit(1);
  assert.deepEqual(errs, []); console.log('desktop program: all pass'); fs.rmSync(tmp, { recursive: true, force: true });
})().catch(async e => { console.error(e, errs); try { app.process().kill('SIGKILL'); } catch { /* already gone */ } process.exit(1); });

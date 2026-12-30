// The installed program: project files, menus and closing. Does nothing in an ordinary browser.
(function (G) {
  const X = G.EagleShell; if (!X) return;
  const { K, M, D, W } = G, { esc, $, $$ } = K, S = M.S, Main = G.Main, BASE = 'eagletap-saved', plain = o => o && typeof o === 'object' && !Array.isArray(o);
  let file = null, recent = [], base = null, busy = false;

  // ---------- What has changed since the last save ----------
  // Lesson progress belongs to the person, not the project, so it does not count as a change.
  const now = () => { const o = JSON.parse(Main.pack()); delete o.done; delete o.quiz; return o; };
  const keep = () => { try { localStorage.setItem(BASE, JSON.stringify(base)); } catch { /* only costs recovery after a crash */ } };
  const mark = () => { base = now(); keep(); tell(); };
  const same = (a, b) => { if (a === b) return true; if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false; const k = Object.keys(a), l = Object.keys(b); return k.length === l.length && k.every(x => same(a[x], b[x])); };
  const dirty = () => !base || !same(now(), base);
  // Opening a page fills in that page's starting values. Take those into the saved picture, so that looking is not a change.
  const absorb = () => { if (!base) return; const o = now(); let hit = false; for (const k in o) { if (k === 'net') continue; if (base[k] == null && o[k] != null) { base[k] = o[k]; hit = true; } else if (plain(o[k]) && plain(base[k])) for (const j in o[k]) if (!(j in base[k])) { base[k][j] = o[k][j]; hit = true; } } if (hit) keep(); };
  const tell = () => { absorb(); const d = dirty(); $('#saved').textContent = d ? 'Unsaved changes' : file ? 'Saved' : ''; X.state({ dirty: d, name: S.net.name }); };
  const touch = M.touch; M.touch = () => { absorb(); touch(); }; M.onsave = tell;
  // A value still being typed only counts once its field loses focus.
  const settle = () => { const a = document.activeElement; if (a && a.matches('input,select,textarea')) { a.blur(); a.focus?.(); } M.flush(); };

  // ---------- Commands ----------
  const adoptText = async d => {
    if (!d) return false; if (d.error) { await X.say(`“${d.name}” could not be opened.`, d.error); return false; }
    if (!Main.load(d.text)) { await X.say(`“${d.name}” could not be opened.`, 'It is not an EagleTap project, or it is damaged.'); return false; }
    recent = await X.adopt(); file = d.name; settled(); return true;
  };
  const settled = () => { M.hist = []; M.fut = []; $('#dlg').close(); Main.show(); M.flush(); mark(); };
  const save = async as => { settle(); const text = Main.pack(), pic = now(), r = await X.save({ text, name: S.net.name, as }); if (!r) return false; if (r.error) { await X.say('The project was not saved.', r.error); return false; } file = r.name; recent = r.recent; base = pic; keep(); tell(); return true; };
  // True when it is fine to leave the current project.
  const leave = async () => { settle(); if (!dirty()) return true; const a = await X.ask(file || S.net.name); return a === 'discard' || (a === 'save' && save()); };
  const example = async k => { if (!await leave()) return; recent = await X.fresh(); file = null; S.opts = {}; M.setNet(M.load(k)); settled(); };
  const swap = async get => { if (await leave()) await adoptText(await get()); };
  const edit = (name, mine) => { const a = document.activeElement; if (a && a.matches('input,textarea')) document.execCommand(name); else if ($('#ws') && !$('#dlg').open) { mine(); W.refresh(); } };
  const page = () => S.net.name + ' - ' + ($('#nav a[aria-current]')?.textContent || 'EagleTap');
  const report = async r => { if (r && r.error) await X.say('The file was not saved.', r.error); };
  const cmds = {
    new: () => example('blank'), examples: () => projects(), open: () => swap(X.open), recent: p => swap(() => X.recent(p)), launch: p => swap(() => X.launch(p)), save: () => save(), saveas: () => save(true),
    pdf: async () => report(await X.report(page())), print: () => X.print(), undo: () => edit('undo', M.undo), redo: () => edit('redo', M.redo), go: h => { $('#dlg').close(); location.hash = h; },
    close: async () => { settle(); const had = dirty(); if (!await leave()) return; if (had && dirty() && base) { S.opts = {}; Main.load(JSON.stringify({ v: 1, ...base })); M.flush(); } X.close(); },
  };
  const run = async (name, arg) => { if (busy) return; busy = true; try { await cmds[name](arg); } catch (e) { await X.say('That did not work.', e.message); } finally { busy = false; } };
  X.onCommand(run);

  // ---------- Pages ----------
  const projects = () => {
    const d = $('#dlg'); if (d.open) d.close();
    d.innerHTML = `<div class="row" style="justify-content:space-between"><h2 style="margin:0">Projects</h2><button id="dx">Close</button></div><div class="row" style="margin:12px 0"><button class="main" data-c="save">Save</button><button data-c="saveas">Save as…</button><button data-c="open">Open…</button><button data-c="new">New project</button></div><h3 style="margin-top:18px">Recent</h3><ul class="list">${recent.map((q, i) => `<li><div><b>${esc(q.name)}</b><br><span class="small mute">${esc(q.path)}</span></div><button data-r="${i}">Open</button></li>`).join('') || '<li class="small mute">Projects you save or open are listed here.</li>'}</ul><h3 style="margin-top:18px">Start from an example</h3><ul class="list">${Object.entries(M.examples).filter(([k]) => k !== 'blank').map(([k, e]) => `<li><div><b>${e[0]}</b><br><span class="small mute">${e[1]}</span></div><button data-x="${k}">Open</button></li>`).join('')}</ul>`;
    d.showModal(); $('#dx').onclick = () => d.close(); cmds.example = example;
    $$('[data-c]', d).forEach(b => b.onclick = () => { d.close(); run(b.dataset.c); }); $$('[data-r]', d).forEach(b => b.onclick = () => run('recent', recent[+b.dataset.r].path)); $$('[data-x]', d).forEach(b => b.onclick = () => run('example', b.dataset.x));
  };
  $('#projects').onclick = projects;
  // Starting an exercise brings in its own network, so offer to save the current project first.
  let pass = false;
  addEventListener('click', e => {
    const b = e.target.closest?.('[data-start]'); if (!b || pass) return; e.preventDefault(); e.stopImmediatePropagation();
    cmds.exercise = async () => { if (!await leave()) return; recent = await X.fresh(); file = null; pass = true; try { b.click(); } finally { pass = false; } M.hist = []; M.fut = []; M.flush(); mark(); }; run('exercise');
  }, true);
  const saveAs = K.save; K.save = (name, data, ...a) => typeof data === 'string' ? X.exportText(name, data).then(report) : saveAs(name, data, ...a);
  addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  addEventListener('drop', e => { const f = e.dataTransfer?.files[0]; if (!f) return; e.preventDefault(); cmds.drop = () => swap(() => X.dropped(f)); run('drop'); });
  const nav = []; for (const n of $('#nav').children) if (n.matches('h3')) nav.push({ name: n.textContent, items: [] }); else if (n.matches('a')) nav.at(-1)?.items.push({ name: n.textContent, href: n.getAttribute('href') });
  X.menu(nav.filter(g => g.items.length));

  // ---------- Starting up ----------
  busy = true;
  X.ready().then(async ({ last, launch, recent: r }) => {
    recent = r; try { base = JSON.parse(localStorage.getItem(BASE)); } catch { base = null; }
    if (last && last.error) { base = null; await X.say(`“${last.name}” was moved or deleted.`, 'Your last copy of it is still open here. Save it to keep it.'); } else if (last) file = last.name;
    else if (!base) base = now(); // first run: the example on screen counts as saved
    absorb();
    // Nothing unsaved: read the file again in case it changed on disk. Otherwise the unsaved work from last time stays on screen.
    if (last && !last.error && !dirty() && Main.load(last.text)) settled(); else tell();
    busy = false; if (launch) await run('launch', launch);
  }).catch(e => X.say('EagleTap did not start properly.', e.message)).finally(() => { busy = false; document.documentElement.dataset.ready = '1'; });
})(globalThis);

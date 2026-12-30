// Navigation, projects and saving.
(function (G) {
  const { E, K, M, W, U, T, N, D } = G, { esc, $, $$ } = K, S = M.S, Main = G.Main = {};
  const groups = [['Network', W.tabs.map(([k, n]) => ['net-' + k, k === 'edit' ? 'One-line diagram' : n])], ['Cables', [['cable', 'Cable rating studio'], ...T.list.filter(t => t.group === 'Cables').map(t => ['tool-' + t.id, t.name])]], ...[...new Set(T.list.map(t => t.group))].filter(g => g !== 'Cables').map(g => [g, T.list.filter(t => t.group === g).map(t => ['tool-' + t.id, t.name])]), ['Results', [['report', 'Study report']]], ['Learn', [['learn', 'Lessons and exercises'], ['glossary', 'Glossary'], ['accuracy', 'Accuracy and limits']]]];
  $('#nav').innerHTML = groups.map(([g, l]) => `<h3>${g}</h3>${l.map(([h, n]) => `<a href="#${h}">${n}</a>`).join('')}`).join('');
  const names = Object.fromEntries(groups.flatMap(g => g[1]));
  Main.title = () => { $('#pname').textContent = S.net.name; };
  const route = () => {
    const h = location.hash.slice(1) || 'net-edit', base = h.startsWith('learn-') ? 'learn' : h; $$('#nav a').forEach(a => a.getAttribute('href') === '#' + base ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); $('#nav').classList.remove('open'); $('#menu').setAttribute('aria-expanded', 'false'); D.setPlace(null);
    const m = $('#main'); if (!h.startsWith('net-')) m.scrollTop = 0;
    if (h.startsWith('net-')) W.open(h.slice(4)); else if (h === 'cable') U.open(); else if (h.startsWith('tool-') && T.open(h.slice(5))) { /* opened */ } else if (h.startsWith('learn-')) N.lesson(h.slice(6)); else if (h === 'report') G.Rep.open(); else if (h === 'learn') N.open(); else if (h === 'glossary') N.glossary(); else if (h === 'accuracy') N.accuracy(); else W.open('edit');
    $('#nav a[aria-current]')?.scrollIntoView({ block: 'nearest' });
  };
  $('#menu').onclick = () => { const o = $('#nav').classList.toggle('open'); $('#menu').setAttribute('aria-expanded', o); };
  M.onsave = ok => { $('#saved').textContent = ok ? 'Kept in this browser' : 'Not saved: this browser blocks storage'; };
  addEventListener('hashchange', route); addEventListener('pagehide', M.flush);
  addEventListener('keydown', e => {
    if (e.target.closest('input,select,textarea,dialog') || !$('#ws')) return; const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (c && k === 'z') { e.preventDefault(); e.shiftKey ? M.redo() : M.undo(); W.refresh(); } else if (c && k === 'y') { e.preventDefault(); M.redo(); W.refresh(); } else if (c && k === 'd' && D.sel) { e.preventDefault(); D.duplicate(D.sel); } else if ((k === 'delete' || k === 'backspace') && D.sel) { e.preventDefault(); D.remove(D.sel); } else if (k === 'escape') { D.setPlace(null); D.sel = null; W.refresh(); }
    else if (k.startsWith('arrow') && D.sel) { const o = M.el(S.net, D.sel); e.preventDefault(); o.x += k === 'arrowleft' ? -10 : k === 'arrowright' ? 10 : 0; o.y += k === 'arrowup' ? -10 : k === 'arrowdown' ? 10 : 0; M.commit(); D.render(); }
  });

  // ---------- Projects ----------
  // Named projects live in this browser's storage, as { id: { name, ts, json } }.
  const PKEY = 'eagletap-projects', readAll = () => { const o = JSON.parse(localStorage.getItem(PKEY) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }, writeAll = o => localStorage.setItem(PKEY, JSON.stringify(o));
  const show = () => { S.net.name = S.net.name || 'Untitled network'; D.sel = null; D.view = null; Main.title(); $('#main').innerHTML = ''; if (!location.hash.startsWith('#net-')) location.hash = 'net-edit'; else route(); };
  const pack = () => JSON.stringify({ v: 1, net: S.net, tools: S.tools, studio: S.studio, opts: S.opts, sched: S.sched, done: S.done, quiz: S.quiz });
  const load = j => { let o; try { o = JSON.parse(j); } catch { return false; } const keep = { done: { ...S.done }, quiz: { ...S.quiz } }; if (!M.adopt(o)) return false; Object.assign(S.done, keep.done); Object.assign(S.quiz, keep.quiz); M.touch(); return true; };
  $('#projects').onclick = () => {
    const d = $('#dlg'); d.innerHTML = `<div class="row" style="justify-content:space-between"><h2 style="margin:0">Projects</h2><button id="dx">Close</button></div><p id="dm" role="status" class="small mute" style="margin:8px 0"></p><section id="kept"></section><h3 style="margin-top:18px">Examples</h3><ul class="list">${Object.entries(M.examples).map(([k, e]) => `<li><div><b>${e[0]}</b><br><span class="small mute">${e[1]}</span></div><button data-exm="${k}">Open</button></li>`).join('')}</ul><h3 style="margin-top:18px">Project file</h3><div class="row"><button id="exp">Save as a file</button><label class="btn">Open a file<input type="file" id="imp" accept=".json,application/json" style="position:absolute;opacity:0;width:1px;height:1px;min-height:0;padding:0"></label></div>`;
    d.showModal(); const msg = t => { const m = $('#dm', d); if (m) m.textContent = t; }; $('#dx').onclick = () => d.close(); $$('[data-exm]', d).forEach(b => b.onclick = () => { S.opts = {}; M.setNet(M.load(b.dataset.exm)); d.close(); show(); });
    msg('Opening a project replaces the network on screen. Undo brings it back.'); $('#exp').onclick = e => K.save(S.net.name.replace(/[^\w-]+/g, '-') + '.eagletap.json', pack(), e.target); $('#imp').onchange = async e => { const x = e.target.files[0]; if (!x) return; if (load(await x.text())) { d.close(); show(); } else msg('That file is not an EagleTap project.'); };
    const box = $('#kept', d), draw = () => {
      let l; try { l = Object.entries(readAll()).map(([id, q]) => ({ id, ...q })).sort((a, b) => (b.ts || 0) - (a.ts || 0)); } catch { box.innerHTML = '<h3>Saved in this browser</h3><p class="err small">Saved projects could not be read. Save a file instead.</p>'; return; }
      box.innerHTML = `<h3>Saved in this browser</h3><p class="small mute">Clearing this site's data removes these. Save a file to keep a copy or move to another computer.</p><div class="row" style="margin-bottom:6px"><button class="main" id="sv">Save “${esc(S.net.name)}”</button></div><ul class="list">${l.map((q, i) => `<li><div><b>${esc(q.name)}</b><br><span class="small mute">${new Date(+q.ts || 0).toLocaleString()}</span></div><button data-o="${i}">Open</button><button data-d="${i}">Delete</button></li>`).join('') || '<li class="small mute">Nothing saved yet.</li>'}</ul>`;
      $('#sv').onclick = () => { const old = l.find(q => q.name === S.net.name), id = old ? old.id : 'p' + Date.now().toString(36); try { writeAll({ ...readAll(), [id]: { name: S.net.name, ts: Date.now(), json: pack() } }); msg(old ? 'Saved over the earlier version.' : 'Saved.'); } catch { msg('It could not be saved. Save a file instead.'); } draw(); };
      $$('[data-o]', box).forEach(b => b.onclick = () => { if (load(l[+b.dataset.o].json)) { d.close(); show(); } else msg('That project is damaged and was not opened.'); });
      $$('[data-d]', box).forEach(b => b.onclick = () => { if (b.dataset.sure) { const id = l[+b.dataset.d].id; try { writeAll(Object.fromEntries(Object.entries(readAll()).filter(([k]) => k !== id))); } catch { msg('It could not be deleted.'); } draw(); } else { b.dataset.sure = 1; b.textContent = 'Delete for good?'; } });
    }; draw();
  };
  M.boot(); Main.title(); route();
})(globalThis);

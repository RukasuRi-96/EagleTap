const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { const p = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' }[path.extname(p)] || 'text/plain' }); r.end(d); }); }).listen(8099);
(async () => {
  const b = await chromium.launch(); const errs = [], shots = process.argv.slice(2);
  for (const [w, h] of [[1360, 860], [390, 800]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route('**fonts.g**', r => r.abort()); p.on('pageerror', e => errs.push(w + ' ' + p.url() + ' ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|404/.test(m.text())) errs.push(w + ' ' + p.url() + ' ' + m.text()); });
    await p.goto('http://localhost:8099/'); await p.waitForSelector('#nav a', { state: 'attached' }); const links = await p.$$eval('#nav a', a => a.map(x => x.getAttribute('href')));
    for (const l of [...links, '#learn-fault']) { const t = Date.now(); await p.evaluate(h => { location.hash = h; }, l); await p.waitForTimeout(90); const r = await p.evaluate(() => { const m = document.querySelector('#main'), t = m.innerText; return { over: document.documentElement.scrollWidth - innerWidth, mo: m.scrollWidth - m.clientWidth, err: [...m.querySelectorAll('.err')].filter(e => /could not run|Error|undefined/.test(e.innerText)).map(e => e.innerText), nan: (t.match(/[^\n]*(NaN|undefined|\[object)[^\n]*/g) || []).slice(0, 3), len: t.length }; }); if (r.over > 0 || r.mo > 1 || r.err.length || r.nan.length || r.len < 80) errs.push(`${w} ${l} ${JSON.stringify(r)}`); const ms = Date.now() - t; if (ms > 900) errs.push(`${w} ${l} slow ${ms}`); if (shots.includes(l.slice(1)) || shots.includes('all')) await p.screenshot({ path: `/tmp/s_${w}_${l.slice(1)}.png` }); }
    await p.close();
  }
  console.log(errs.length ? errs.join('\n') : 'no problems'); await b.close(); srv.close(); if (errs.length) process.exitCode = 1;
})();

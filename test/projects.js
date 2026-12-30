// Saving, reopening and deleting named projects, file save and open, and the copy button.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert'), root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
const srv = http.createServer((q, r) => {
  const f = q.url === '/' ? 'index.html' : q.url;
  fs.readFile(path.join(root, f), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(d); });
}).listen(8098);
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage(), errs = [];
  p.setDefaultTimeout(5000); await p.route('**fonts.g**', r => r.abort()); p.on('pageerror', e => errs.push(e.message));
  const name = () => p.evaluate(() => M.S.net.name), open = () => p.click('#projects');
  await p.goto('http://localhost:8098/'); const first = await name();

  // Save in the browser, then reopen after a reload.
  await open(); await p.click('#sv'); assert.match(await p.innerText('#dm'), /^Saved/);
  await p.click('[data-exm=solar]'); assert.notEqual(await name(), first);
  await p.waitForTimeout(400); await p.reload(); await open(); await p.click('[data-o="0"]'); assert.equal(await name(), first);

  // Save as a file, then open it again.
  await open(); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#exp')]), file = await dl.path();
  assert.match(dl.suggestedFilename(), /\.eagletap\.json$/); assert.equal(JSON.parse(fs.readFileSync(file)).net.name, first);
  const pick = buffer => p.setInputFiles('#imp', { name: 'x.json', mimeType: 'application/json', buffer });
  await p.click('[data-exm=solar]'); await open(); await pick(fs.readFileSync(file)); await p.waitForFunction(n => M.S.net.name === n, first);
  await open(); await pick(Buffer.from('nope')); await p.waitForFunction(() => /not an EagleTap/.test(document.querySelector('#dm').textContent));

  // Delete needs a second click.
  await p.click('[data-d="0"]'); assert.equal(await p.locator('[data-d]').count(), 1);
  await p.click('[data-d="0"]'); assert.equal(await p.locator('[data-d]').count(), 0); await p.click('#dx');

  await p.evaluate(() => { location.hash = 'net-lf'; }); await p.click('.ask summary'); await p.click('.ask button'); await p.waitForTimeout(100);
  assert.match((await p.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n'), /CONTEXT\nStudy: [\s\S]*QUESTION\nExplain/);
  assert.deepEqual(errs, []); console.log('projects, files and copy all pass'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });

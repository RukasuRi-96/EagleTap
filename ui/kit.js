// UI kit: escaping, form fields, result blocks and an SVG chart with a readout.
(function (G) {
  const K = G.K = {}, E = G.E;
  K.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const esc = K.esc, f = K.f = E.fmt;
  K.$ = (s, r = document) => r.querySelector(s); K.$$ = (s, r = document) => [...r.querySelectorAll(s)];
  K.fx = (x, d = 2) => x === null || x === undefined || Number.isNaN(x) ? 'n/a' : Number.isFinite(x) ? x.toFixed(d).replace('-', '−') : '∞';

  // Field spec: [key, label, unit, default, options?, showIf?]. unit 'sel' select, 'chk' checkbox, 'txt' text, 'h' heading.
  K.fields = (spec, v, pre) => spec.filter(s => !s[5] || s[5](v)).map(s => {
    const [k, lab, u, , o] = s, id = `${pre}-${k}`, val = v[k];
    if (u === 'h') return `<h3>${esc(lab)}</h3>`;
    if (u === 'chk') return `<label class="f ck"><input type="checkbox" id="${id}" data-k="${k}" ${val ? 'checked' : ''}><span>${esc(lab)}</span></label>`;
    if (u === 'sel') return `<label class="f"><span>${esc(lab)}</span><select id="${id}" data-k="${k}">${(typeof o === 'function' ? o(v) : o).map(q => { const [a, b] = Array.isArray(q) ? q : [q, q]; return `<option value="${esc(a)}" ${String(a) === String(val) ? 'selected' : ''}>${esc(b)}</option>`; }).join('')}</select></label>`;
    if (u === 'txt') return `<label class="f"><span>${esc(lab)}</span><input id="${id}" data-k="${k}" value="${esc(val)}" maxlength="60"></label>`;
    return `<label class="f"><span>${esc(lab)}</span><span class="u"><input type="number" step="any" inputmode="decimal" id="${id}" data-k="${k}" value="${esc(val)}">${u ? `<i>${esc(u)}</i>` : ''}</span></label>`;
  }).join('');
  // Read one changed control into v. Returns the key, or null when the entry is not usable yet.
  K.read = (el, spec, v) => {
    const k = el.dataset.k, s = spec.find(x => x[0] === k); if (!s) return null;
    if (s[2] === 'chk') v[k] = el.checked; else if (s[2] === 'txt') v[k] = el.value;
    else if (s[2] === 'sel') { const l = (typeof s[4] === 'function' ? s[4](v) : s[4]).map(q => Array.isArray(q) ? q[0] : q).find(q => String(q) === el.value); v[k] = l; }
    else { const n = parseFloat(el.value); const bad = !Number.isFinite(n); el.closest('.f')?.classList.toggle('bad', bad); if (bad) return null; v[k] = n; }
    return k;
  };
  K.defaults = spec => Object.fromEntries(spec.filter(s => s[2] !== 'h').map(s => [s[0], s[3]]));
  K.cards = l => `<div class="cards">${l.filter(Boolean).map(([k, v, u, s]) => `<div class="card ${s === true ? 'good' : s === false ? 'bad' : ''}"><b>${typeof v === 'number' ? f(v) : esc(v)}${u ? ` <small>${esc(u)}</small>` : ''}</b><span>${esc(k)}</span></div>`).join('')}</div>`;
  K.steps = l => `<details class="panel work" open><summary>How this was worked out</summary><ol>${l.filter(Boolean).map(([t, eq, sb]) => `<li><strong>${t}</strong><div class="eq">${eq}</div>${sb ? `<div class="sb">${sb}</div>` : ''}</li>`).join('')}</ol></details>`;
  K.table = (head, rows, o = {}) => `<div class="scroll"><table><thead><tr>${head.map(h => `<th class="${h[0] === '#' ? 'n' : ''}">${h.replace(/^#/, '')}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr ${o.go ? `data-go="${esc(o.go[i])}"` : ''} class="${o.sel === i ? 'sel' : ''}">${r.map((c, j) => `<td class="${head[j][0] === '#' ? 'n' : ''}">${typeof c === 'number' ? f(c) : c ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  K.mark = (ok, a = 'Pass', b = 'Fail') => ok ? `<span class="good">${a}</span>` : `<span class="err">${b}</span>`;

  // ---------- Chart ----------
  // o: {x:{label,log,min,max,unit}, y:{...}, series:[{name,pts:[[x,y]],c,dash,w,area,step}], vlines:[{x,name}], hlines:[{y,name}], h, bars}
  const nice = (a, b, n) => { if (!(b > a)) b = a + 1; const r = (b - a) / n, p = 10 ** Math.floor(Math.log10(r)), m = r / p, s = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p, out = []; for (let v = Math.ceil(a / s - 1e-9) * s; v <= b + s * 1e-6; v += s) out.push(Math.abs(v) < s * 1e-9 ? 0 : v); return out; };
  const short = v => { const a = Math.abs(v); return a >= 1e6 ? +(v / 1e6).toPrecision(3) + 'M' : a >= 1e4 ? +(v / 1e3).toPrecision(3) + 'k' : String(+v.toPrecision(3)); };
  const col = c => typeof c === 'number' ? `var(--c${(c - 1) % 6 + 1})` : c;
  K.chart = (host, o) => {
    host.classList.add('chart'); host.innerHTML = `${o.series.filter(s => s.name).length > 1 || o.key ? `<div class="key">${o.series.filter(s => s.name).map(s => `<span><i style="border-color:${col(s.c)};${s.dash ? 'border-top-style:dashed' : ''}"></i>${esc(s.name)}</span>`).join('')}</div>` : ''}<svg role="img" aria-label="${esc(o.title || `${o.y.label} against ${o.x.label}`)}"></svg><div class="tip"></div>`;
    const svg = host.querySelector('svg'), tip = host.querySelector('.tip'); let map = null;
    const draw = () => {
      const W = svg.clientWidth || 600, H = o.h || Math.max(240, Math.min(340, W * .5)); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.style.height = H + 'px';
      const all = o.series.flatMap(s => s.pts).filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1])), ext = (i, a) => { let lo = a.min ?? Math.min(...all.map(p => p[i])), hi = a.max ?? Math.max(...all.map(p => p[i])); if (!Number.isFinite(lo)) lo = 0; if (!Number.isFinite(hi)) hi = 1; if (hi <= lo) hi = lo + (Math.abs(lo) || 1); return [lo, hi]; };
      const [x0, x1] = ext(0, o.x), ye = ext(1, o.y); let [y0, y1] = ye; if (!o.y.log) { const pad = (y1 - y0) * .06; if (o.y.max === undefined) y1 += pad; if (o.y.min === undefined && y0 !== 0) y0 -= pad; }
      const L = 56, R = 14, T = 12, B = 42, lg = Math.log10, X = v => L + (W - L - R) * (o.x.log ? (lg(v) - lg(x0)) / (lg(x1) - lg(x0)) : (v - x0) / (x1 - x0)), Y = v => H - B - (H - T - B) * (o.y.log ? (lg(v) - lg(y0)) / (lg(y1) - lg(y0)) : (v - y0) / (y1 - y0));
      const tk = (a, lo, hi, n) => { if (!a.log) return nice(lo, hi, n).map(v => [v, 1]); const out = []; for (let d = Math.floor(lg(lo)); d <= Math.ceil(lg(hi)); d++) for (let k = 1; k < 10; k++) { const v = k * 10 ** d; if (v >= lo * .999 && v <= hi * 1.001) out.push([v, k === 1]); } return out; };
      let s = ''; tk(o.x, x0, x1, Math.max(3, W / 90)).forEach(([v, m]) => { s += `<line class="grid" x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${H - B}" opacity="${m ? 1 : .4}"/>`; if (m) s += `<text x="${X(v)}" y="${H - B + 16}" text-anchor="middle">${short(v)}</text>`; });
      tk(o.y, y0, y1, H / 50).forEach(([v, m]) => { s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" opacity="${m ? 1 : .4}"/>`; if (m) s += `<text x="${L - 7}" y="${Y(v) + 4}" text-anchor="end">${short(v)}</text>`; });
      s += `<clipPath id="cp${K.uid = (K.uid || 0) + 1}"><rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}"/></clipPath><g clip-path="url(#cp${K.uid})">`;
      for (const q of o.series) {
        const P = q.pts.filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1]) && (!o.y.log || p[1] > 0) && (!o.x.log || p[0] > 0)); if (!P.length) continue;
        if (q.bar) { const bw = Math.max(3, Math.min(26, (W - L - R) / (x1 - x0) * .6 * (q.bw || 1))); s += P.map(p => `<rect x="${X(p[0]) - bw / 2 + (q.off || 0) * bw}" width="${bw}" y="${Math.min(Y(p[1]), Y(0))}" height="${Math.abs(Y(p[1]) - Y(0))}" fill="${col(q.c)}"/>`).join(''); continue; }
        if (q.dot) { s += P.map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="4.5" fill="${col(q.c)}"/>`).join(''); continue; }
        let d = ''; P.forEach((p, i) => { d += i ? (q.step ? `H${X(p[0]).toFixed(1)}V${Y(p[1]).toFixed(1)}` : `L${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`) : `M${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`; });
        if (q.area) s += `<path d="${d}Z" fill="${col(q.c)}" opacity=".28" stroke="${col(q.c)}"/>`; else s += `<path d="${d}" fill="none" stroke="${col(q.c)}" stroke-width="${q.w || 2.2}" ${q.dash ? 'stroke-dasharray="6 4"' : ''} stroke-linejoin="round"/>`;
      }
      s += '</g>';
      (o.vlines || []).forEach((v, i) => { if (v.x < x0 || v.x > x1) return; const r = X(v.x) > W - 130; s += `<line x1="${X(v.x)}" x2="${X(v.x)}" y1="${T}" y2="${H - B}" stroke="${v.c ? col(v.c) : 'var(--ink)'}" stroke-dasharray="3 3"/><text x="${X(v.x) + (r ? -5 : 5)}" text-anchor="${r ? 'end' : 'start'}" y="${T + 12 + 14 * (i % 5)}" style="fill:var(--ink)">${esc(v.name)}</text>`; });
      (o.hlines || []).forEach(v => { if (v.y < y0 || v.y > y1) return; s += `<line x1="${L}" x2="${W - R}" y1="${Y(v.y)}" y2="${Y(v.y)}" stroke="var(--red)" stroke-dasharray="5 4"/><text x="${W - R - 4}" y="${Y(v.y) - 5}" text-anchor="end" style="fill:var(--red)">${esc(v.name)}</text>`; });
      s += `<line class="ax" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/><text x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">${esc(o.x.label)}${o.x.unit ? ` (${esc(o.x.unit)})` : ''}</text><text transform="translate(13 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle">${esc(o.y.label)}${o.y.unit ? ` (${esc(o.y.unit)})` : ''}</text><line class="cr" y1="${T}" y2="${H - B}" stroke="var(--ink)" opacity="0"/>`;
      svg.innerHTML = s; map = { X, L, R, W, x0, x1, inv: px => { const t = (px - L) / (W - L - R); return o.x.log ? 10 ** (lg(x0) + t * (lg(x1) - lg(x0))) : x0 + t * (x1 - x0); } };
    };
    svg.addEventListener('pointermove', e => {
      if (!map) return; const px = (e.clientX - svg.getBoundingClientRect().left), x = map.inv(px), cr = svg.querySelector('.cr'); if (x < map.x0 || x > map.x1) return leave();
      const rows = o.series.filter(s => s.name && !s.area).map(s => { let y = null, xx = x; const P = s.pts; if (s.bar || s.dot) { const b = P.reduce((m, p) => Math.abs(p[0] - x) < Math.abs(m[0] - x) ? p : m, P[0] || [0, 0]); y = b[1]; xx = b[0]; } else for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]]; if ((a[0] <= x && b[0] >= x) || (a[0] >= x && b[0] <= x)) { y = s.step ? a[1] : a[1] + (b[1] - a[1]) * ((x - a[0]) / ((b[0] - a[0]) || 1)); break; } } return y === null || !Number.isFinite(y) ? '' : `<br>${esc(s.name)}: ${f(y, 3)}`; }).join('');
      tip.innerHTML = `${esc(o.x.label)} ${f(x, 3)}${rows}`; tip.style.display = 'block'; const w = tip.offsetWidth; tip.style.left = Math.min(map.W - w - 4, Math.max(0, px + 12)) + 'px'; tip.style.top = (svg.offsetTop + 16) + 'px'; cr.setAttribute('x1', px); cr.setAttribute('x2', px); cr.setAttribute('opacity', .4);
    });
    const leave = () => { tip.style.display = 'none'; svg.querySelector('.cr')?.setAttribute('opacity', 0); }; svg.addEventListener('pointerleave', leave);
    draw(); const ro = new ResizeObserver(() => { if (!host.isConnected) return ro.disconnect(); if (Math.abs((svg.clientWidth || 0) - (map ? map.W : 0)) > 2) draw(); }); ro.observe(host);
  };
  // Place charts described as data into the empty boxes made by K.box().
  let pend = []; K.box = o => { pend.push(o); return `<div class="panel"><h3>${esc(o.head || '')}</h3><div data-ch="${pend.length - 1}"></div>${o.foot ? `<p class="small mute" style="margin:8px 0 0">${o.foot}</p>` : ''}</div>`; };
  K.mount = root => { K.$$('[data-ch]', root).forEach(e => { const o = pend[+e.dataset.ch]; e.removeAttribute('data-ch'); K.chart(e, o); }); pend = []; };
  K.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  K.copy = async (t, b) => { const o = b.textContent; try { await navigator.clipboard.writeText(t); b.textContent = 'Copied'; } catch { b.textContent = 'Copy was blocked'; } setTimeout(() => b.textContent = o, 1500); };
  K.save = (filename, data) => { const a = document.createElement('a'), url = URL.createObjectURL(new Blob([data], { type: filename.endsWith('.csv') ? 'text/csv;charset=utf-8' : 'application/json' })); a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000); };

  // Copies a question with this page's inputs and results, to paste into an AI assistant.
  K.ask = (host, ctx) => {
    host.innerHTML = `<details class="panel ask"><summary>Ask an AI assistant about this result</summary><label class="f"><span>Your question</span><textarea id="ask-q">Explain what these results mean and what I should change first.</textarea></label><div class="row" style="margin-top:8px"><button class="main">Copy question and results</button><span class="small mute">Paste it into Claude or another assistant. Nothing is sent from this page.</span></div></details>`;
    const b = host.querySelector('button');
    b.onclick = () => K.copy(`You are tutoring someone who is learning electrical design. Answer plainly in under 220 words. Use only the numbers given, point to the physical reason, and say when a real design would need the published standard or a qualified engineer.\n\nCONTEXT\n${ctx().slice(0, 9000)}\n\nQUESTION\n${host.querySelector('textarea').value.slice(0, 1000)}`, b);
  };
})(globalThis);

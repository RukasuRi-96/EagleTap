// One-line diagram editor.
(function (G) {
  const { E, K, M } = G, S = M.S, D = G.D = { sel: null, place: null, view: null }, esc = K.esc, snap = v => Math.round(v / 10) * 10;
  const icon = { // drawn in a 40 × 40 box centred on 0,0
    grid: '<path class="sym" d="M-14-14h28v28h-28zM-14 0L0-14M-14 14L14-14M0 14L14 0"/>',
    gen: '<circle class="sym" r="15"/><path class="sym" style="fill:none" d="M-8 0q4-9 8 0t8 0"/>', motor: '<circle class="sym" r="15"/><text y="5" text-anchor="middle" style="font-weight:700;font-size:15px">M</text>',
    tx: '<circle class="sym" cy="-8" r="12"/><circle class="sym" style="fill:none" cy="8" r="12"/>', cable: '<rect class="sym" x="-6" y="-18" width="12" height="36" rx="5"/>', tie: '<path class="sym" style="fill:none" d="M0-14v28"/>',
    load: '<path class="sym" d="M-10-8h20L0 14z"/>', drive: '<path class="sym" d="M-14-14h28v28h-28zM-14 14L14-14"/><text x="-9" y="-2" style="font-size:12px">~</text><text x="2" y="11" style="font-size:12px">=</text>',
    cap: '<path class="sym" style="fill:none" d="M-13-4h26M-13 4h26M0 4v12M-8 16h16M-4 20h8"/>', filter: '<path class="sym" style="fill:none" d="M-11-10h22M-11-4h22M0-4v4a4 4 0 010 7a4 4 0 010 7v4M-7 18h14"/>', pv: '<path class="sym" d="M-15-12h30v24h-30zM-5-12v24M5-12v24M-15 0h30"/>',
  };
  const small = { bus: '<path d="M2 12h20" stroke-width="3"/>', grid: '<path d="M4 4h16v16H4zM4 12l8-8M4 20L20 4M12 20l8-8"/>', gen: '<circle cx="12" cy="12" r="8"/><path d="M7 12q2.5-6 5 0t5 0"/>', tx: '<circle cx="12" cy="8.5" r="5.5"/><circle cx="12" cy="15.5" r="5.5"/>', cable: '<path d="M12 1v5m0 12v5M9 6h6v12H9z"/>', tie: '<path d="M1 12h6m10 0h6M7 12l9-6"/>', load: '<path d="M12 2v6M6 8h12l-6 12z"/>', motor: '<circle cx="12" cy="12" r="8"/><path d="M8.5 16V8.5l3.5 4 3.5-4V16"/>', drive: '<path d="M4 4h16v16H4zM4 20L20 4"/>', cap: '<path d="M12 2v8M5 10h14M5 14h14M12 14v8"/>', filter: '<path d="M12 1v5M6 6h12M6 10h12M12 10v3q5 2 0 4q5 2 0 5"/>', pv: '<path d="M3 5h18v14H3zM9 5v14M15 5v14M3 12h18"/>' };
  D.palette = ['bus', 'grid', 'gen', 'tx', 'cable', 'tie', 'load', 'motor', 'drive', 'cap', 'filter', 'pv'];
  D.icon = t => `<svg viewBox="0 0 24 24" aria-hidden="true">${small[t]}</svg>`;
  const clampX = (b, x) => Math.max(b.x - b.w / 2 + 8, Math.min(b.x + b.w / 2 - 8, x));
  const half = { tx: 20, cable: 18, grid: 14, gen: 15, motor: 15, load: 8, drive: 14, cap: 4, filter: 10, pv: 12, tie: 14 };
  const wire = (b, x, y, h) => { // from a bus to a symbol terminal, always leaving at right angles
    const bx = clampX(b, x), dn = y > b.y, ty = dn ? y - h : y + h, d = dn ? 1 : -1; if (Math.abs(bx - x) < 1) return { d: `M${x} ${b.y}V${ty}`, bx: x, by: b.y + (dn ? 16 : -32) };
    const my = b.y + d * Math.max(dn ? 24 : 44, Math.abs(ty - b.y) / 2); return { d: `M${bx} ${b.y}V${my}H${x}V${ty}`, bx, by: b.y + (dn ? 14 : -32) };
  };
  const brk = (id, x, y) => `<rect class="brk" data-b="${id}" x="${x - 5}" y="${y - 5}" width="10" height="10"/><rect data-b="${id}" class="grab" x="${x - 12}" y="${y - 12}" width="24" height="24"/>`; // a small square with a larger area to press
  D.render = R => { // R: {bus:{id:[lines]}, el:{id:[lines]}} with lines [text, class]
    R = R || D.res || {}; D.res = R; const n = S.net, sv = K.$('#dia'); if (!sv) return; const out = [], lab = (l, x, y, a = 'start') => (l || []).map(([t, c], i) => `<text class="res ${c || ''}" x="${x}" y="${y + i * 14}" text-anchor="${a}">${esc(t)}</text>`).join('');
    const dead = new Set(); { const is = E.islands(n); n.buses.forEach((b, i) => { if (!is.list[is.isl[i]].slack) dead.add(b.id); }); }
    const cls = (e, d) => `el ${e.on === false ? 'off' : ''} ${D.sel === e.id ? 'sel' : ''} ${d ? 'dead' : ''}`;
    for (const e of n.elems) {
      const nm = `<text class="t2" x="${e.x + 22}" y="${e.y + 4}">${esc(e.name)}</text>`; let w = '', br = '';
      if (E.isBranch(e.type)) {
        const a = M.bus(n, e.from), b = M.bus(n, e.to), d = dead.has(e.from) || dead.has(e.to);
        if (Math.abs(a.y - b.y) < 40) { // side by side
          const [l, r] = a.x < b.x ? [a, b] : [b, a], x1 = l.x + l.w / 2, x2 = r.x - r.w / 2, cy = e.y, p = `M${x1} ${l.y}h8V${cy}H${e.x - (half[e.type])}M${e.x + half[e.type]} ${cy}H${x2 - 8}V${r.y}h8`, tie = e.type === 'tie';
          w = tie ? `<path class="wire" d="M${x1} ${l.y}h8V${cy}H${e.x - 8}M${e.x + 8} ${cy}H${x2 - 8}V${r.y}h8"/>` : `<path class="wire" d="${p}"/>`; br = tie ? '' : `<rect class="brk" data-b="${e.id}" x="${(a === l ? x1 + 12 : x2 - 22)}" y="${cy - 5}" width="10" height="10"/>`;
          out.push(`<g class="${cls(e, d)}" data-id="${e.id}"><path class="hit" d="${p}"/>${w}<g transform="translate(${e.x} ${cy}) rotate(90)">${tie ? `<rect class="brk" data-b="${e.id}" x="-8" y="-8" width="16" height="16"/>` : icon[e.type]}</g>${br}<text class="t2" x="${e.x}" y="${cy - 16}" text-anchor="middle">${esc(e.name)}</text>${lab(R.el && R.el[e.id], e.x, cy + 28, 'middle')}</g>`); continue;
        }
        const h = half[e.type], wa = wire(a, e.x, e.y, h), wb = wire(b, e.x, e.y, h); w = `<path class="hit" d="${wa.d}${wb.d}"/><path class="wire" d="${wa.d}${wb.d}"/>`; br = brk(e.id, wa.bx, wa.by);
        out.push(`<g class="${cls(e, d)}" data-id="${e.id}">${w}<g transform="translate(${e.x} ${e.y})">${e.type === 'tie' ? icon.tie : icon[e.type]}</g>${br}${nm}${lab(R.el && R.el[e.id], e.x + 22, e.y + 18)}</g>`);
      } else {
        const b = M.bus(n, e.bus), wa = wire(b, e.x, e.y, half[e.type]), dn = e.y > b.y; w = `<path class="hit" d="${wa.d}"/><path class="wire" d="${wa.d}"/>`; br = brk(e.id, wa.bx, wa.by);
        const lx = dn ? e.x : e.x + 22, ly = dn ? e.y + 34 : e.y + 4, an = dn ? 'middle' : 'start';
        out.push(`<g class="${cls(e, dead.has(e.bus))}" data-id="${e.id}">${w}<rect class="hit" x="${e.x - 18}" y="${e.y - 18}" width="36" height="36" style="stroke:none"/><g transform="translate(${e.x} ${e.y})${!dn && e.type !== 'motor' ? '' : ''}">${icon[e.type]}</g>${br}<text class="t2" x="${lx}" y="${ly}" text-anchor="${an}">${esc(e.name)}</text>${lab(R.el && R.el[e.id], lx, ly + 14, an)}</g>`);
      }
    }
    for (const b of n.buses) { const x1 = b.x - b.w / 2, x2 = b.x + b.w / 2; out.push(`<g class="${cls(b, dead.has(b.id))} ${R.viol && R.viol.has(b.id) ? 'viol' : ''}" data-id="${b.id}"><path class="hit" d="M${x1} ${b.y}H${x2}"/><path class="bus" d="M${x1} ${b.y}H${x2}"/><text x="${x1}" y="${b.y - 9}"><tspan style="font-weight:700">${esc(b.name)}</tspan><tspan class="t2" dx="6">${b.kv} kV${dead.has(b.id) ? ', no supply' : ''}</tspan>${((R.bus && R.bus[b.id]) || []).map(([t, c]) => `<tspan class="res ${c || ''}" dx="7">${esc(t)}</tspan>`).join('')}</text></g>`); }
    sv.innerHTML = out.join(''); D.applyView();
  };
  D.applyView = () => { const s = K.$('#cv>svg'); if (!s) return; const v = D.view || D.fit(); s.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`); };
  D.fit = () => { const s = K.$('#cv>svg'), n = S.net, r = s ? s.clientWidth / Math.max(1, s.clientHeight) : 1.6, P = [...n.buses.flatMap(b => [[b.x - b.w / 2, b.y], [Math.max(b.x + b.w / 2, b.x - b.w / 2 + 230), b.y]]), ...n.elems.map(e => [e.x + (E.isBranch(e.type) ? 90 : 30), e.y])]; if (!P.length) return D.view = { x: 0, y: 0, w: 900 * Math.max(1, r / 1.6), h: 900 * Math.max(1, r / 1.6) / r }; const x0 = Math.min(...P.map(p => p[0])) - 30, x1 = Math.max(...P.map(p => p[0])) + 20, y0 = Math.min(...P.map(p => p[1])) - 24, y1 = Math.max(...P.map(p => p[1])) + 70; let w = Math.max(x1 - x0, s ? s.clientWidth / 1.5 : 0), h = y1 - y0; if (w / h > r) h = w / r; else w = h * r; return D.view = { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h }; };
  D.zoom = (k, px, py) => { const v = D.view, cx = px ?? v.x + v.w / 2, cy = py ?? v.y + v.h / 2; const w = Math.max(200, Math.min(6000, v.w * k)), q = w / v.w; D.view = { x: cx - (cx - v.x) * q, y: cy - (cy - v.y) * q, w, h: v.h * q }; D.applyView(); };
  const pt = e => { const s = K.$('#cv>svg'), r = s.getBoundingClientRect(), v = D.view; return [v.x + (e.clientX - r.left) / r.width * v.w, v.y + (e.clientY - r.top) / r.height * v.h]; };
  const busAt = (x, y) => S.net.buses.map(b => ({ b, d: Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w / 2), y - b.y) })).sort((p, q) => p.d - q.d).find(p => p.d < 45)?.b;
  const nextName = t => { const s = M.def[t].short || 'Bus'; let k = 1; while (S.net.elems.concat(S.net.buses).some(e => e.name === `${s} ${k}`)) k++; return `${s} ${k}`; };
  D.setPlace = t => { D.place = t ? { t, a: null } : null; D.hint(); K.$$('#bar [data-add]').forEach(b => b.setAttribute('aria-pressed', !!t && b.dataset.add === t)); };
  D.hint = m => { const h = K.$('#hint'); if (!h) return; const p = D.place, t = m || (!p ? '' : p.t === 'bus' ? 'Click where the bus should go' : E.isBranch(p.t) ? (p.a ? 'Now click the bus it feeds' : 'Click the bus that feeds it') : 'Click the bus to connect it to'); h.textContent = t; h.hidden = !t; };
  const putAt = (x, y) => {
    const p = D.place, n = S.net, id = M.uid(), t = p.t;
    if (t === 'bus') { n.buses.push({ id, name: nextName('bus'), kv: n.buses.length ? n.buses[n.buses.length - 1].kv : 11, x: snap(x), y: snap(y), w: 200 }); }
    else {
      const b = busAt(x, y); if (!b) return D.hint(n.buses.length ? 'That was not on a bus. Click one of the thick bars' : 'Add a bus first');
      if (E.isBranch(t)) {
        if (!p.a) { p.a = b.id; return D.hint(); } if (p.a === b.id) return D.hint('Pick a different bus for the other end');
        let a = M.bus(n, p.a), c = b; if (t === 'tx' && a.kv < c.kv) [a, c] = [c, a]; if (t !== 'tx' && a.kv !== c.kv) { D.setPlace(null); return D.hint(`${a.name} and ${c.name} have different voltages. Use a transformer`); }
        const e = { id, type: t, on: true, ...M.defaults(t), name: nextName(t), from: a.id, to: c.id, x: snap(Math.abs(a.y - c.y) < 40 ? (a.x + c.x) / 2 : clampX(c, x)), y: snap((a.y + c.y) / 2) };
        while (n.elems.some(o => Math.abs(o.x - e.x) < 70 && Math.abs(o.y - e.y) < 40)) e.x += 80;
        if (t === 'tx') { e.kv1 = a.kv; e.kv2 = c.kv; e.mva = c.kv > 1 ? 10 : 1; e.vk = c.kv > 1 ? 8 : 6; e.xr = c.kv > 1 ? 15 : 6; } if (t === 'cable') M.fillCable(e, a.kv, 'cu150'); n.elems.push(e);
      } else {
        const up = ['grid', 'gen'].includes(t), e = { id, type: t, on: true, ...M.defaults(t), name: nextName(t), bus: b.id, x: snap(clampX(b, x)), y: snap(b.y + (up ? -90 : 90)) }; while (n.elems.some(o => Math.abs(o.x - e.x) < 60 && Math.abs(o.y - e.y) < 40)) e.x += 70;
        if (t === 'gen' && b.kv <= 1) e.earthed = true; n.elems.push(e);
      }
    }
    D.setPlace(null); D.sel = id; M.commit(); D.changed();
  };
  D.remove = id => { const n = S.net; if (M.bus(n, id)) { n.buses = n.buses.filter(b => b.id !== id); n.elems = n.elems.filter(e => e.bus !== id && e.from !== id && e.to !== id); } else n.elems = n.elems.filter(e => e.id !== id); D.sel = null; M.commit(); D.changed(); };
  D.duplicate = id => { const o = M.el(S.net, id); if (!o) return; const c = { ...JSON.parse(JSON.stringify(o)), id: M.uid(), x: o.x + 70 }; if (M.bus(S.net, id)) { c.name = nextName('bus'); c.x = o.x; c.y = o.y + 60; S.net.buses.push(c); } else { c.name = nextName(o.type); S.net.elems.push(c); } D.sel = c.id; M.commit(); D.changed(); };
  D.toggle = id => { const e = S.net.elems.find(e => e.id === id); if (e) { e.on = e.on === false; M.commit(); D.changed(); } };
  D.bind = cv => {
    const s = K.$('svg', cv); let drag = null; const ptr = new Map(); let pinch = null;
    s.addEventListener('pointerdown', ev => {
      ptr.set(ev.pointerId, ev); s.setPointerCapture(ev.pointerId); if (ptr.size === 2) { drag = null; const [a, b] = [...ptr.values()]; pinch = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); return; }
      const [x, y] = pt(ev), b = ev.target.closest('[data-b]'), g = ev.target.closest('[data-id]'); if (D.place) { drag = { tap: 1, x0: ev.clientX, y0: ev.clientY, x, y }; return; }
      drag = g ? { id: g.dataset.id, x, y, o: M.el(S.net, g.dataset.id), brk: b && b.dataset.b } : { pan: 1, cx: ev.clientX, cy: ev.clientY, v: { ...D.view } }; if (g && drag.o) { drag.ox = drag.o.x; drag.oy = drag.o.y; drag.kids = M.bus(S.net, drag.id) ? S.net.elems.filter(e => e.bus === drag.id).map(e => [e, e.x, e.y]) : []; }
    });
    s.addEventListener('pointermove', ev => {
      if (ptr.has(ev.pointerId)) ptr.set(ev.pointerId, ev);
      if (ptr.size === 2 && pinch) { const [a, b] = [...ptr.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), [mx, my] = pt({ clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }); D.zoom(pinch / d, mx, my); pinch = d; return; }
      if (!drag || drag.tap) return; if (drag.pan) { const r = s.getBoundingClientRect(), dx = ev.clientX - drag.cx, dy = ev.clientY - drag.cy; if (Math.hypot(dx, dy) > 3) drag.moved = 1; D.view = { ...drag.v, x: drag.v.x - dx / r.width * drag.v.w, y: drag.v.y - dy / r.height * drag.v.h }; D.applyView(); return; }
      const [x, y] = pt(ev), nx = snap(drag.ox + x - drag.x), ny = snap(drag.oy + y - drag.y); if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) < 6) return; if (nx !== drag.o.x || ny !== drag.o.y || drag.moved) { drag.moved = 1; drag.kids.forEach(([e, a, b]) => { e.x = a + nx - drag.ox; e.y = b + ny - drag.oy; }); drag.o.x = nx; drag.o.y = ny; D.render(); }
    });
    const up = ev => { ptr.delete(ev.pointerId); if (ptr.size < 2) pinch = null; const d = drag; drag = null; if (!d) return; if (d.tap) return putAt(d.x, d.y); if (d.pan) { if (!d.moved) { D.sel = null; D.render(); D.onselect(); } return; } if (d.moved) { D.sel = d.id; M.commit(); D.render(); D.onselect(); } else if (d.brk) D.toggle(d.brk); else { D.sel = d.id; D.render(); D.onselect(); } };
    s.addEventListener('pointerup', up); s.addEventListener('pointercancel', e => { ptr.delete(e.pointerId); drag = null; });
    s.addEventListener('wheel', ev => { ev.preventDefault(); const [x, y] = pt(ev); D.zoom(Math.exp(ev.deltaY * .0012), x, y); }, { passive: false });
    new ResizeObserver(() => { if (s.isConnected) { D.fit(); D.applyView(); } }).observe(cv);
  };
})(globalThis);

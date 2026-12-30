// Time-domain stability of the whole network, 24-hour operation, and a search for better settings.
(function (G) {
  const E = G.E, C = E.C, { SB, index, live, seriesZ, ratio, lineB, zxr } = E._net, Z0 = C.of(0);
  const stamp = (Y, i, y) => { Y[i][i] = C.add(Y[i][i], y); };
  const network = (net, taps, extra) => { // branch admittances only, plus shunts given as [bus index, admittance]
    const { ix, bk } = index(net), n = net.buses.length, Y = E.zeros(n); for (let i = 0; i < n; i++) Y[i][i] = C.of(1e-7);
    for (const e of net.elems) if (live(e) && E.isBranch(e.type) && e.from in ix && e.to in ix) { const i = ix[e.from], j = ix[e.to], y = C.inv(seriesZ(net, e, bk, { mode: 'lf' })), t = ratio({ ...e, tap: taps[e.id] ?? e.tap }, bk), sh = C.of(0, lineB(net, e, bk) / 2); stamp(Y, i, C.scale(C.add(y, sh), 1 / (t * t))); stamp(Y, j, C.add(y, sh)); Y[i][j] = C.sub(Y[i][j], C.scale(y, 1 / t)); Y[j][i] = C.sub(Y[j][i], C.scale(y, 1 / t)); }
    extra.forEach(([i, y]) => stamp(Y, i, y)); return Y;
  };
  const csolve = (A, b) => { // small complex system
    const n = b.length; A = A.map(r => r.slice()); b = b.slice();
    for (let k = 0; k < n; k++) { let p = k; for (let i = k + 1; i < n; i++) if (C.abs(A[i][k]) > C.abs(A[p][k])) p = i; [A[k], A[p]] = [A[p], A[k]]; [b[k], b[p]] = [b[p], b[k]]; for (let i = k + 1; i < n; i++) { const f = C.div(A[i][k], A[k][k]); if (!f.re && !f.im) continue; for (let j = k; j < n; j++) A[i][j] = C.sub(A[i][j], C.mul(f, A[k][j])); b[i] = C.sub(b[i], C.mul(f, b[k])); } }
    for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < n; j++) s = C.sub(s, C.mul(A[i][j], b[j])); b[i] = C.div(s, A[i][i]); } return b;
  };

  /* o = { T, dt, events: [{ t, kind: 'fault' | 'clear' | 'off' | 'on' | 'scale', bus | id, k }], ufls: [{ f, d, pct }], classic, D }
     Generators: transient EMF behind X'd, with a field circuit, voltage regulator and droop governor unless classic.
     Induction motors follow their speed-torque curve. Other loads are constant impedance. The grid is an infinite source behind its fault level. */
  E.swing = (net, o = {}) => {
    const lf = E.loadFlow(net); if (!lf.ok) return { ok: false, msg: 'The load flow does not solve, so there is no starting point.' };
    const { ix, bk } = index(net), n = net.buses.length, w0 = 2 * Math.PI * net.freq, on = {}, scale = {}; net.elems.forEach(e => { on[e.id] = live(e); scale[e.id] = 1; });
    const at = net.elems.filter(e => !E.isBranch(e.type) && e.bus in ix && live(e) && !lf.dead[ix[e.bus]]), M = [], Mo = [], pv = [], loads = [];
    for (const e of at) {
      const i = ix[e.bus], V = lf.V[i], v2 = C.abs(V) ** 2;
      if (e.type === 'grid' || e.type === 'gen') {
        const s = lf.src[e.id] || { p: e.pmw || 0, q: 0 }, I = C.conj(C.div(C.of(s.p / SB, s.q / SB), V)), inf = e.type === 'grid', z = inf ? zxr(SB / e.sk, e.xr) : C.of(0, (e.xd1 ?? 25) / 100 * SB / e.mva), F = C.add(V, C.mul(z, I)), m = { e, i, inf, z, y: C.inv(z), E: C.abs(F), d: C.arg(F), w: 0, P0: s.p / SB, Pm: s.p / SB };
        if (!inf) { m.H = (e.H ?? 2) * e.mva / SB; m.x1 = z.im; m.xd = Math.max(m.x1, (e.xd ?? 180) / 100 * SB / e.mva); const Id = C.abs(I) * Math.sin(m.d - C.arg(I)); m.Ef0 = m.Ef = m.E + (m.xd - m.x1) * Id; m.vr = C.abs(V); m.lim = e.mva / SB; m.avr = !o.classic && (e.ka ?? 50) > 0; m.gov = !o.classic && (e.droop ?? 4) > 0; }
        M.push(m);
      } else if (e.type === 'motor') {
        const sr = (e.slip || 1.5) / 100, c = E.motorCurve(e), sM = E.motorMVA(e) / SB, p = (e.qty || 1) * e.kw / 1000 / ((e.eff || 95) / 100) * (e.lf ?? 1) / SB, q = p * Math.tan(Math.acos(e.pf)), tl = e.lf ?? 1, s0 = E.bisect(s => c(s).t * v2 - tl, 1e-5, sr * 2.2, 50);
        const m = { e, i, c, sM, tl, s: s0, s0, H: e.mH ?? .8, y: null }; m.adm = s => { const k = c(s); return C.polar(k.i * sM, -k.phi); }; m.fix = C.sub(C.of(p / v2, -q / v2), m.adm(s0)); Mo.push(m);
      } else if (e.type === 'pv') { const p = e.kw / 1000 / SB, q = p * Math.tan(Math.acos(Math.abs(e.pf ?? 1))) * Math.sign(e.pf ?? 1); pv.push({ e, i, S: C.of(p, q), max: (e.ksc || 1.2) * p }); }
      else if (e.type === 'cap' || e.type === 'filter') loads.push({ e, i, y: C.of(0, e.kvar / 1000 / SB) });
      else { const p = e.kw / 1000 * (e.df ?? 1) / SB; loads.push({ e, i, y: C.of(p / v2, -p * Math.tan(Math.acos(e.pf)) / v2), shed: true }); }
    }
    let faults = {}, Z, cur, isl, groups; const dt0 = o.dt || .005, T = o.T || 5, D = o.D ?? 1, ev = (o.events || []).map(x => ({ ...x })).sort((a, b) => a.t - b.t), stages = (o.ufls || []).map(s => ({ ...s, t: {}, done: {} })), notes = [];
    const build = () => {
      cur = { ...net, elems: net.elems.map(e => on[e.id] === live(e) ? e : { ...e, on: on[e.id] }) }; const x = [];
      for (const m of M) if (on[m.e.id]) x.push([m.i, m.y]); for (const m of Mo) if (on[m.e.id]) x.push([m.i, m.fix]); for (const l of loads) if (on[l.e.id]) x.push([l.i, C.scale(l.y, scale[l.e.id])]); for (const b in faults) x.push([ix[b], C.of(1e6)]);
      Z = E.cinv(network(cur, lf.taps, x)); isl = E.islands(cur).isl; groups = {}; M.forEach(m => { if (on[m.e.id]) (groups[isl[m.i]] = groups[isl[m.i]] || []).push(m); });
    };
    let Vp = lf.V.slice();
    const solve = st => { // st: machine and motor states; returns bus voltages
      let V = Vp; const act = Mo.map((m, k) => ({ m, k })).filter(x => on[x.m.e.id]), src = M.map((m, k) => on[m.e.id] ? C.mul(m.y, C.polar(st.E[k], st.d[k])) : null), pvs = pv.filter(p => on[p.e.id]);
      for (let r = 0; r < (pvs.length ? 4 : 1); r++) {
        const I = Array.from({ length: n }, () => Z0); M.forEach((m, k) => { if (src[k]) I[m.i] = C.add(I[m.i], src[k]); }); pvs.forEach(p => { const v = V[p.i], a = C.abs(v); if (a < .02) return; let i = C.conj(C.div(p.S, v)); const k = C.abs(i); if (k > p.max) i = C.scale(i, p.max / k); I[p.i] = C.add(I[p.i], i); });
        const V0 = Z.map(row => { let re = 0, im = 0; for (let k = 0; k < n; k++) { const x = row[k], y = I[k]; re += x.re * y.re - x.im * y.im; im += x.re * y.im + x.im * y.re; } return C.of(re, im); });
        if (act.length) { const y = act.map(x => x.m.adm(st.s[x.k])), A = act.map((p, a) => act.map((q, b) => C.add(C.of(a === b ? 1 : 0), C.mul(Z[p.m.i][q.m.i], y[b])))), vm = csolve(A, act.map(p => V0[p.m.i])); V = V0.map((v, i) => act.reduce((s, q, b) => C.sub(s, C.mul(Z[i][q.m.i], C.mul(y[b], vm[b]))), v)); } else V = V0;
      } return V;
    };
    const deriv = (st, V) => {
      const r = { E: [], d: [], w: [], Pm: [], Ef: [], s: [], P: [] };
      M.forEach((m, k) => { if (!on[m.e.id]) { ['E', 'd', 'w', 'Pm', 'Ef', 'P'].forEach(x => r[x][k] = 0); return; } const F = C.polar(st.E[k], st.d[k]), I = C.mul(C.sub(F, V[m.i]), m.y), P = C.mul(V[m.i], C.conj(I)).re + C.abs(I) ** 2 * m.z.re; r.P[k] = P; if (m.inf) { r.E[k] = r.d[k] = r.w[k] = r.Pm[k] = r.Ef[k] = 0; return; }
        const Id = C.abs(I) * Math.sin(st.d[k] - C.arg(I)); r.d[k] = w0 * st.w[k]; r.w[k] = (st.Pm[k] - P - D * m.e.mva / SB * st.w[k]) / (2 * m.H); r.E[k] = m.avr ? (st.Ef[k] - st.E[k] - (m.xd - m.x1) * Id) / (m.e.td0 ?? 4) : 0;
        let ef = m.avr ? (m.Ef0 + (m.e.ka ?? 50) * (m.vr - C.abs(V[m.i])) - st.Ef[k]) / .1 : 0; if ((st.Ef[k] >= Math.max(5, m.Ef0) && ef > 0) || (st.Ef[k] <= 0 && ef < 0)) ef = 0; r.Ef[k] = ef;
        let pm = m.gov ? (m.P0 - st.w[k] / ((m.e.droop ?? 4) / 100) * m.lim - st.Pm[k]) / (m.e.tg ?? .5) : 0; if ((st.Pm[k] >= m.lim && pm > 0) || (st.Pm[k] <= 0 && pm < 0)) pm = 0; r.Pm[k] = pm; });
      Mo.forEach((m, k) => { if (!on[m.e.id]) { r.s[k] = 0; return; } const v = C.abs(V[m.i]), w = 1 - st.s[k], te = m.c(st.s[k]).t * v * v, tl = m.tl * (.1 + .9 * w * w) / (.1 + .9 * (1 - m.s0) ** 2); r.s[k] = (tl - te) / (2 * m.H); });
      return r;
    };
    let st = { E: M.map(m => m.E), d: M.map(m => m.d), w: M.map(m => m.w), Pm: M.map(m => m.Pm), Ef: M.map(m => m.Ef || 0), s: Mo.map(m => m.s) }, t = 0, out = [], lost = null, k = 0, nextOut = 0; build(); let V = solve(st);
    const freq = g => { const f = groups[g]; if (!f) return null; if (f.some(m => m.inf)) return 0; let a = 0, h = 0; f.forEach(m => { const q = M.indexOf(m); a += st.w[q] * m.H; h += m.H; }); return a / h; };
    const step = (s, r, h) => ({ E: s.E.map((x, i) => x + h * r.E[i]), d: s.d.map((x, i) => x + h * r.d[i]), w: s.w.map((x, i) => x + h * r.w[i]), Pm: s.Pm.map((x, i) => x + h * r.Pm[i]), Ef: s.Ef.map((x, i) => x + h * r.Ef[i]), s: s.s.map((x, i) => Math.max(1e-5, Math.min(1, x + h * r.s[i]))) });
    const save = () => { const r = deriv(st, V), ref = {}; for (const g in groups) { const f = groups[g], inf = f.find(m => m.inf); if (inf) ref[g] = st.d[M.indexOf(inf)]; else { let a = 0, h = 0; f.forEach(m => { a += st.d[M.indexOf(m)] * m.H; h += m.H; }); ref[g] = a / h; } } out.push({ t, v: V.map(C.abs), d: M.map((m, q) => on[m.e.id] ? (st.d[q] - ref[isl[m.i]]) * 180 / Math.PI : null), f: M.map((m, q) => on[m.e.id] ? net.freq * (1 + st.w[q]) : null), P: r.P.map((p, q) => on[M[q].e.id] ? p * SB : null), Pm: st.Pm.map(p => p * SB), Ef: st.Ef.slice(), sp: Mo.map((m, q) => on[m.e.id] ? (1 - st.s[q]) * 100 : null) }); };
    save(); nextOut = .02;
    while (t < T - 1e-9) {
      let h = Math.min(dt0, T - t); while (k < ev.length && ev[k].t <= t + 1e-9) { const x = ev[k++]; if (x.kind === 'fault') faults[x.bus] = 1; if (x.kind === 'clear') faults = {}; if (x.kind === 'off') on[x.id] = false; if (x.kind === 'on') on[x.id] = true; if (x.kind === 'scale') (x.id ? loads.filter(l => l.e.id === x.id) : loads.filter(l => l.shed)).forEach(l => scale[l.e.id] *= x.k); build(); V = solve(st); save(); }
      if (k < ev.length) h = Math.min(h, Math.max(1e-6, ev[k].t - t));
      const r1 = deriv(st, V), s1 = step(st, r1, h), v1 = solve(s1), r2 = deriv(s1, v1), av = {}; for (const q in r1) if (q !== 'P') av[q] = r1[q].map((x, i) => (x + r2[q][i]) / 2); st = step(st, av, h); t += h; V = solve(st); Vp = V;
      // Under-frequency load shedding, stage by stage in each island.
      for (const g in groups) { const w = freq(+g), f = net.freq * (1 + (w || 0)); stages.forEach((s, q) => { if (s.done[g]) return; if (f < s.f) { s.t[g] = (s.t[g] || 0) + h; if (s.t[g] >= s.d) { s.done[g] = 1; const L = loads.filter(l => l.shed && isl[l.i] === +g && on[l.e.id]); L.forEach(l => { scale[l.e.id] *= 1 - s.pct / 100; }); notes.push({ t, msg: `Stage ${q + 1} sheds ${s.pct}% of the load at ${f.toFixed(2)} Hz` }); build(); V = solve(st); } } else s.t[g] = 0; }); }
      if (!lost) for (const g in groups) { const d = groups[g].map(m => st.d[M.indexOf(m)]); if (Math.max(...d) - Math.min(...d) > Math.PI * 1.02) { lost = t; notes.push({ t, msg: 'A generator loses step with the rest of the network' }); } }
      if (t >= nextOut - 1e-9) { save(); nextOut += o.every || .02; } if (o.stop && lost) break; if (lost && t > lost + .5) break;
    }
    const end = out[out.length - 1], stall = Mo.filter((m, q) => on[m.e.id] && st.s[q] > .2).map(m => m.e.name); return { ok: true, out, M: M.map(m => ({ id: m.e.id, name: m.e.name, inf: m.inf })), Mo: Mo.map(m => ({ id: m.e.id, name: m.e.name })), lost, stable: !lost, stall, notes, end, lf };
  };
  // Longest three-phase fault that every machine survives, by repeated simulation. off: element opened to clear it.
  E.criticalTime = (net, bus, off, o = {}) => {
    const good = tc => { const r = E.swing(net, { ...o, T: tc + 3, stop: true, events: [{ t: 0, kind: 'fault', bus }, { t: tc, kind: 'clear' }, ...(off ? [{ t: tc, kind: 'off', id: off }] : [])] }); return r.ok && !r.lost; };
    if (!good(.005)) return 0; if (good(2)) return Infinity; let a = .005, b = 2; for (let i = 0; i < 11; i++) { const m = (a + b) / 2; if (good(m)) a = m; else b = m; } return a;
  };

  // ---------- A day of operation ----------
  E.profiles = { // hourly values as a share of peak
    'Constant': Array(24).fill(1), 'Office': [.25, .25, .25, .25, .25, .3, .45, .7, .92, 1, 1, .98, .92, .97, 1, .98, .9, .7, .5, .4, .35, .3, .28, .25], 'Homes': [.45, .38, .34, .32, .32, .36, .5, .62, .55, .48, .46, .48, .52, .5, .48, .5, .6, .78, .95, 1, .98, .9, .75, .58], 'Factory, two shifts': [.3, .3, .3, .3, .35, .6, .95, 1, 1, 1, .98, .9, .95, 1, 1, .98, .95, .95, .92, .9, .85, .6, .35, .3], 'Shops': [.2, .2, .2, .2, .2, .22, .3, .45, .65, .85, .95, 1, 1, .98, .96, .95, .96, 1, 1, .95, .8, .5, .3, .22], 'Night charging': [1, 1, .95, .85, .7, .5, .25, .1, .1, .1, .1, .1, .1, .1, .1, .1, .15, .25, .35, .45, .6, .8, .95, 1],
  };
  E.sun = (h, cloud = 0) => { const x = Math.sin((h - 6.5) / 12 * Math.PI); return h > 6.5 && h < 18.5 ? Math.max(0, x) ** 1.15 * (1 - cloud * .75) : 0; };
  // o: { cloud, prof: default profile, bat: { bus, kw, kwh, eff } | null, price, peak, from, to }
  E.dayRun = (net, o) => {
    const steps = 48, rows = [], bat = o.bat, at = (p, h) => { const L = E.profiles[p] || E.profiles.Constant, a = Math.floor(h) % 24; return L[a] + (L[(a + 1) % 24] - L[a]) * (h - Math.floor(h)); };
    const shape = h => ({ ...net, elems: net.elems.map(e => e.type === 'load' || e.type === 'drive' ? { ...e, df: (e.df ?? 1) * at(e.prof && e.prof !== 'Default' ? e.prof : o.prof, h) } : e.type === 'motor' ? { ...e, lf: Math.max(.05, (e.lf ?? 1) * at(o.prof, h)) } : e.type === 'pv' ? { ...e, kw: e.kw * E.sun(h, o.cloud) } : e) });
    const imp = r => Object.entries(r.src).reduce((s, [id, x]) => s + (net.elems.find(e => e.id === id).type === 'grid' ? x.p : 0), 0) * 1000, one = (h, kw) => { const n = shape(h); if (bat && Math.abs(kw) > 1e-6) n.elems.push({ id: '_bat', type: 'pv', name: 'Battery', on: true, bus: bat.bus, kw, pf: 1 }); return E.loadFlow(n); };
    const free = []; for (let i = 0; i < steps; i++) { const r = one(i / 2, 0); if (!r.ok) return { ok: false, h: i / 2 }; free.push(imp(r)); }
    // Peak shaving: find the lowest import level the battery can hold, given its power, energy and the chance to recharge.
    let plan = Array(steps).fill(0), soc = Array(steps + 1).fill(0), target = null;
    if (bat && bat.kwh > 0 && bat.kw > 0) {
      const eff = Math.sqrt((bat.eff || 90) / 100), run = lim => { let e = bat.kwh, p = [], s = [e], ok = true; for (let day = 0; day < 2; day++) { p = []; s = [e]; for (let i = 0; i < steps; i++) { const x = free[i] - lim; let kw = x > 0 ? Math.min(x, bat.kw) : -Math.min(-x, bat.kw, (bat.kwh - e) / .5 / eff); if (x > bat.kw + 1e-6) ok = false; if (kw > 0 && kw * .5 / eff > e + 1e-9) { kw = e * eff / .5; ok = false; } e -= kw > 0 ? kw * .5 / eff : kw * .5 * eff; p.push(kw); s.push(e); } } return { ok, p, s }; };
      const hi = Math.max(...free), lo = free.reduce((a, b) => a + b, 0) / steps; let a = Math.min(lo, hi - bat.kw), b = hi; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (run(m).ok) b = m; else a = m; } const r = run(b); target = b; plan = r.p; soc = r.s;
    }
    const peakH = h => h >= o.from && h < o.to; let kwh = 0, cost = 0, exp = 0, loss = 0, cost0 = 0, pvk = 0;
    for (let i = 0; i < steps; i++) { const h = i / 2, r = one(h, plan[i]); if (!r.ok) return { ok: false, h }; const g = imp(r), pr = peakH(h) ? o.peak : o.price, lv = r.vm.filter((_, k) => !r.dead[k]); kwh += Math.max(0, g) * .5; exp += Math.max(0, -g) * .5; cost += Math.max(0, g) * .5 * pr; cost0 += Math.max(0, free[i]) * .5 * pr; loss += r.loss * 500; const s = net.elems.filter(e => e.type === 'pv' && e.on !== false).reduce((a, e) => a + e.kw, 0) * E.sun(h, o.cloud); pvk += s * .5; rows.push({ h, g, g0: free[i], pv: s, bat: plan[i], soc: soc[i], v: r.vm, dead: r.dead, vmin: Math.min(...lv), vmax: Math.max(...lv), flows: Object.fromEntries(Object.entries(r.flows).map(([id, f]) => [id, f.load])), loss: r.loss * 1000 }); }
    const pk = Math.max(...rows.map(r => r.g)), pk0 = Math.max(...free); return { ok: true, rows, kwh, exp, cost, cost0, loss, pv: pvk, peak: pk, peak0: pk0, lf: kwh / 24 / pk, target };
  };

  // ---------- Better settings ----------
  // Coordinate search over transformer taps, generator voltages and switched capacitors.
  E.optimise = (net, o) => {
    const score = n => { const r = E.loadFlow(n); if (!r.ok) return { f: 1e9, r }; let pen = 0; r.vm.forEach((v, i) => { if (!r.dead[i]) pen += Math.max(0, o.vmin / 100 - v, v - o.vmax / 100) ** 2 * 4e4; }); for (const q of Object.values(r.flows)) if (q.load > 100) pen += (q.load / 100 - 1) ** 2 * 50; const dev = r.vm.reduce((s, v, i) => s + (r.dead[i] ? 0 : (v - 1) ** 2), 0); return { f: pen + (o.goal === 'volt' ? dev * 1000 + r.loss : r.loss * 10 + dev * .01), r }; };
    let cur = { ...net, elems: net.elems.map(e => ({ ...e })) }, best = score(cur); const first = best.r; if (!first.ok) return null; const moves = [];
    for (const e of cur.elems) if (live(e)) { if (e.type === 'tx' && !e.ltc && o.taps) moves.push([e, 'tap', [-5, -2.5, 0, 2.5, 5]]); if (e.type === 'tx' && e.ltc && o.taps) moves.push([e, 'vset', [.97, .98, .99, 1, 1.01, 1.02, 1.03, 1.04, 1.05]]); if (e.type === 'gen' && e.mode !== 'PQ' && o.gens) moves.push([e, 'vpu', Array.from({ length: 11 }, (_, i) => +(.95 + i * .01).toFixed(2))]); if (e.type === 'cap' && o.caps) moves.push([e, 'on', [true, false]]); }
    for (let round = 0; round < 6; round++) { let ch = false; for (const [e, k, vals] of moves) { const old = e[k]; let bv = old; for (const v of vals) { if (v === old) continue; e[k] = v; const s = score(cur); if (s.f < best.f - 1e-7) { best = s; bv = v; ch = true; } } e[k] = bv; } if (!ch) break; }
    const changes = []; cur.elems.forEach((e, i) => { const b = net.elems[i]; for (const k of ['tap', 'vset', 'vpu', 'on']) if (e[k] !== b[k] && !(k === 'on' && (b[k] !== false) === e[k])) changes.push({ id: e.id, name: e.name, k, from: b[k], to: e[k] }); }); const end = E.loadFlow(cur); return { net: cur, changes, first, end, tried: moves.length };
  };
})(globalThis);

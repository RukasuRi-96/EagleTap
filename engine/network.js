// Power network studies: load flow, IEC 60909 faults, motor starting, harmonics, contingency, P-V curve, capacitors, reliability.
// A network is { name, freq, lvTol, buses:[{id,name,kv}], elems:[{id,type,name,on,bus | from,to, ...ratings}] }.
(function (G) {
  const E = G.E, C = E.C, SB = 100; // MVA base
  const BRANCH = { tx: 1, cable: 1, tie: 1 };
  E.isBranch = t => !!BRANCH[t];
  const rad = Math.PI / 180;

  // Pu impedance from a magnitude and an X/R ratio.
  const zxr = (z, xr) => { const r = z / Math.hypot(1, xr); return C.of(r, r * xr); };
  const live = e => e.on !== false;
  const shiftOf = v => ({ Dyn11: 30, Dyn1: -30, YNd1: -30, YNd11: 30 }[v] || 0);
  E.motorMVA = m => (m.qty || 1) * m.kw / 1000 / ((m.eff || 95) / 100 * m.pf);

  const seriesZ = (net, e, bk, o) => { // positive-sequence series impedance in pu; o = {h, mode:'lf'|'max'|'min'}
    const h = o.h || 1, kvF = bk[e.from];
    if (e.type === 'tie') return C.of(0, 1e-5);
    if (e.type === 'tx') {
      const zt = zxr(e.vk / 100, e.xr); let k = 1;
      if (o.mode === 'max') { const c = E.cFactor(bk[e.to], true, net); k = 0.95 * c / (1 + 0.6 * zt.im); }
      const s = SB / e.mva * (e.kv2 / bk[e.to]) ** 2; // referred to the "to" side, the ratio sits on the "from" side
      return C.of(zt.re * k * s, zt.im * k * s * h);
    }
    const a20 = 0.00393, T = o.mode === 'max' ? 20 : o.mode === 'min' ? (e.tEnd || 160) : (e.tOp || 20);
    const n = e.par || 1, zb = kvF ** 2 / SB;
    return C.of(e.r * (1 + a20 * (T - 20)) * e.km / n / zb, e.xl * h * e.km / n / zb);
  };
  // Off-nominal ratio of a transformer, from side : to side.
  const ratio = (e, bk) => e.type === 'tx' ? (1 + (e.tap || 0) / 100) * (e.kv1 / bk[e.from]) / (e.kv2 / bk[e.to]) : 1;

  const stampBranch = (Y, i, j, z, t, b = 0) => {
    const y = C.inv(z), sh = C.of(0, b / 2);
    Y[i][i] = C.add(Y[i][i], C.scale(C.add(y, sh), 1 / (t * t)));
    Y[j][j] = C.add(Y[j][j], C.add(y, sh));
    Y[i][j] = C.sub(Y[i][j], C.scale(y, 1 / t)); Y[j][i] = C.sub(Y[j][i], C.scale(y, 1 / t));
  };
  const lineB = (net, e, bk, h = 1) => e.type === 'cable' ? 2 * Math.PI * net.freq * h * (e.c || 0) * 1e-9 * e.km * (e.par || 1) * bk[e.from] ** 2 / SB : 0;

  const index = net => { const ix = {}, bk = {}; net.buses.forEach((b, i) => { ix[b.id] = i; bk[b.id] = b.kv; }); return { ix, bk }; };

  // Which buses are reached from a source, and which source holds the angle in each island.
  E.islands = net => {
    const { ix } = index(net), n = net.buses.length, isl = new Array(n).fill(-1), out = [];
    const br = net.elems.filter(e => E.isBranch(e.type) && live(e) && e.from in ix && e.to in ix);
    for (let s = 0; s < n; s++) if (isl[s] < 0) {
      const q = [s], k = out.length; isl[s] = k; const mem = [];
      while (q.length) { const a = q.pop(); mem.push(a); for (const e of br) { const f = ix[e.from], t = ix[e.to]; const o = f === a ? t : t === a ? f : -1; if (o >= 0 && isl[o] < 0) { isl[o] = k; q.push(o); } } }
      const at = t => net.elems.filter(e => e.type === t && live(e) && isl[ix[e.bus]] === k && e.bus in ix);
      const g = at('grid'), m = at('gen').sort((a, b) => b.mva - a.mva);
      out.push({ mem, slack: g[0] || m[0] || null });
    }
    return { isl, list: out };
  };

  // ---------- Load flow (Newton-Raphson, polar form) ----------
  // o.scale multiplies loads; o.shunt = {busIndex: admittance pu} adds e.g. a starting motor; o.skip = element ids left out.
  E.loadFlow = (net, o = {}) => {
    const { ix, bk } = index(net), n = net.buses.length, isl = E.islands(net), skip = o.skip || {};
    const el = net.elems.filter(e => live(e) && !skip[e.id] && (E.isBranch(e.type) ? e.from in ix && e.to in ix : e.bus in ix));
    const taps = {}; el.forEach(e => { if (e.type === 'tx') taps[e.id] = e.tap || 0; });
    const vm0 = new Array(n).fill(1), va0 = new Array(n).fill(0); let sol, ltcRound = 0;
    const tr = e => ratio({ ...e, tap: taps[e.id] ?? e.tap }, bk);
    for (;; ltcRound++) {
      sol = solveOnce(); if (!sol.ok || ltcRound > 25) break;
      let moved = false;
      for (const e of el) if (e.type === 'tx' && e.ltc) {
        const err = sol.vm[ix[e.to]] - (e.vset || 1), st = 1.25;
        if (Math.abs(err) > 0.0075) { const nt = Math.max(-10, Math.min(10, taps[e.id] + Math.sign(err) * st)); if (nt !== taps[e.id]) { taps[e.id] = nt; moved = true; } }
      }
      if (!moved) break;
    }
    return finish(sol);

    function solveOnce() {
      const Y = E.zeros(n);
      for (const e of el) if (E.isBranch(e.type)) stampBranch(Y, ix[e.from], ix[e.to], seriesZ(net, e, bk, { mode: 'lf' }), tr(e), lineB(net, e, bk));
      const P = new Array(n).fill(0), Q = new Array(n).fill(0), Pz = new Array(n).fill(0), Qz = new Array(n).fill(0);
      const type = new Array(n).fill('pq'), vm = vm0.slice(), va = va0.slice(), lam = o.scale ?? 1;
      const dead = isl.isl.map(k => !isl.list[k].slack || skip[isl.list[k].slack.id]);
      const pvGen = {};
      for (const e of el) {
        const i = ix[e.bus]; if (E.isBranch(e.type) || dead[i]) continue;
        if (e.type === 'load' || e.type === 'drive') { const p = e.kw / 1000 * (e.df ?? 1) * lam, q = p * Math.tan(Math.acos(e.pf)), z = (e.zpct || 0) / 100; P[i] -= p * (1 - z); Q[i] -= q * (1 - z); Pz[i] += p * z; Qz[i] += q * z; }
        if (e.type === 'motor') { const p = (e.qty || 1) * e.kw / 1000 / ((e.eff || 95) / 100) * (e.lf ?? 1) * lam; P[i] -= p; Q[i] -= p * Math.tan(Math.acos(e.pf)); }
        if (e.type === 'cap' || e.type === 'filter') Qz[i] -= e.kvar / 1000;
        if (e.type === 'pv') { P[i] += e.kw / 1000; Q[i] += e.kw / 1000 * Math.tan(Math.acos(Math.abs(e.pf ?? 1))) * Math.sign(e.pf ?? 1); }
        if (e.type === 'gen') { P[i] += e.pmw; if (e.mode === 'PQ') Q[i] += e.pmw * Math.tan(Math.acos(e.pf || 0.85)); else { type[i] = 'pv'; vm[i] = e.vpu; (pvGen[i] = pvGen[i] || []).push(e); } }
      }
      for (let i = 0; i < n; i++) { Y[i][i] = C.add(Y[i][i], C.of(Pz[i] / SB, -Qz[i] / SB)); if (o.shunt && o.shunt[i]) Y[i][i] = C.add(Y[i][i], o.shunt[i]); }
      for (const l of isl.list) if (l.slack && !dead[l.mem[0]]) { const i = ix[l.slack.bus]; type[i] = 'sl'; vm[i] = l.slack.vpu || 1; va[i] = 0; }
      const Qload = Q.slice(); let iter = 0, ok = false, mis = 0, trace = [];
      const calc = i => { let p = 0, q = 0; for (let k = 0; k < n; k++) { const y = Y[i][k]; if (!y.re && !y.im) continue; const d = va[i] - va[k], c = Math.cos(d), s = Math.sin(d); p += vm[k] * (y.re * c + y.im * s); q += vm[k] * (y.re * s - y.im * c); } return [p * vm[i], q * vm[i]]; };
      for (let round = 0; round < 6; round++) {
        ok = false;
        const A = [], M = []; for (let i = 0; i < n; i++) if (!dead[i]) { if (type[i] !== 'sl') A.push(i); if (type[i] === 'pq') M.push(i); }
        for (let it = 0; it < 40; it++) {
          const S = vm.map((_, i) => dead[i] ? [0, 0] : calc(i));
          const F = [...A.map(i => P[i] / SB - S[i][0]), ...M.map(i => Q[i] / SB - S[i][1])];
          mis = F.reduce((a, b) => Math.max(a, Math.abs(b)), 0); trace.push(mis * SB);
          if (mis < 1e-9) { ok = true; break; }
          if (!(mis < 1e6)) break;
          const na = A.length, N = F.length, J = Array.from({ length: N }, () => new Float64Array(N));
          const fill = (r, i, wantQ) => {
            const col = (c, k, dV) => {
              const y = Y[i][k], d = va[i] - va[k], g = y.re, b = y.im, cs = Math.cos(d), sn = Math.sin(d); let v;
              if (i !== k) { if (!g && !b) return; v = !wantQ ? (dV ? vm[i] * (g * cs + b * sn) : vm[i] * vm[k] * (g * sn - b * cs)) : (dV ? vm[i] * (g * sn - b * cs) : -vm[i] * vm[k] * (g * cs + b * sn)); }
              else { const [p, q] = S[i]; v = !wantQ ? (dV ? p / vm[i] + g * vm[i] : -q - b * vm[i] ** 2) : (dV ? q / vm[i] - b * vm[i] : p - g * vm[i] ** 2); }
              J[r][c] = v;
            };
            A.forEach((k, c) => col(c, k, false)); M.forEach((k, c) => col(na + c, k, true));
          };
          A.forEach((i, r) => fill(r, i, false)); M.forEach((i, r) => fill(na + r, i, true));
          const dx = E.solve(J, F); if (!dx) break; iter++;
          const big = Math.max(...dx.map(Math.abs)), damp = big > 0.6 ? 0.6 / big : 1;
          A.forEach((i, r) => va[i] += dx[r] * damp); M.forEach((i, r) => vm[i] = Math.max(0.05, vm[i] + dx[na + r] * damp));
        }
        if (!ok) break;
        // Generator reactive limits: switch a violating PV bus to PQ and solve again.
        let changed = false;
        for (const i in pvGen) if (type[i] === 'pv') {
          const q = calc(+i)[1] * SB - Qload[i], hi = pvGen[i].reduce((s, g) => s + (g.qmax ?? g.mva * 0.6), 0), lo = pvGen[i].reduce((s, g) => s + (g.qmin ?? -g.mva * 0.3), 0);
          if (q > hi + 1e-6 || q < lo - 1e-6) { type[i] = 'pq'; Q[i] = Qload[i] + (q > hi ? hi : lo); changed = true; pvGen[i].limited = true; }
        }
        if (!changed) break;
      }
      const inj = vm.map((_, i) => dead[i] ? [0, 0] : calc(i));
      return { ok, iter, mis: mis * SB, trace, vm, va, dead, inj, P, Q, Qload, type, pvGen };
    }

    function finish(s) {
      const V = s.vm.map((m, i) => s.dead[i] ? C.of(0, 0) : C.polar(m, s.va[i])), flows = {}; let loss = 0, lossQ = 0;
      for (const e of el) if (E.isBranch(e.type)) {
        const i = ix[e.from], j = ix[e.to], y = C.inv(seriesZ(net, e, bk, { mode: 'lf' })), t = tr(e), b = C.of(0, lineB(net, e, bk) / 2), vi = C.scale(V[i], 1 / t);
        const d = C.mul(C.sub(vi, V[j]), y), If = C.scale(C.add(d, C.mul(vi, b)), 1 / t), It = C.sub(C.mul(V[j], b), d);
        const Sf = C.scale(C.mul(V[i], C.conj(If)), SB), St = C.scale(C.mul(V[j], C.conj(It)), SB);
        const ib = k => SB / (Math.sqrt(3) * bk[k]) * 1000, iF = C.abs(If) * ib(e.from), iT = C.abs(It) * ib(e.to);
        const load = e.type === 'tx' ? Math.max(C.abs(Sf), C.abs(St)) / e.mva * 100 : e.type === 'cable' && e.amp ? Math.max(iF, iT) / (e.amp * (e.par || 1)) * 100 : e.type === 'tie' && e.amp ? iF / e.amp * 100 : null;
        const dl = s.dead[i] || s.dead[j];
        flows[e.id] = { p: Sf.re, q: Sf.im, pt: St.re, qt: St.im, iF, iT, load: dl ? null : load, loss: e.type === 'tie' ? 0 : (Sf.re + St.re), lossQ: Sf.im + St.im, tap: taps[e.id], dead: dl };
        if (e.type !== 'tie') { loss += Sf.re + St.re; lossQ += Sf.im + St.im; }
      }
      const src = {};
      isl.list.forEach(l => { if (!l.slack || skip[l.slack.id]) return; const i = ix[l.slack.bus]; src[l.slack.id] = { p: s.inj[i][0] * SB - s.P[i] + (l.slack.type === 'gen' ? l.slack.pmw : 0), q: s.inj[i][1] * SB - s.Qload[i] }; });
      for (const i in s.pvGen) { const g = s.pvGen[i], tot = g.reduce((a, b) => a + b.mva, 0), q = s.inj[i][1] * SB - s.Qload[i]; g.forEach(x => { if (!src[x.id]) src[x.id] = { p: x.pmw, q: q * x.mva / tot, limited: g.limited }; }); }
      const vio = [];
      net.buses.forEach((b, i) => { if (s.dead[i]) vio.push({ id: b.id, lvl: 'bad', msg: `${b.name} has no supply` }); else { const v = s.vm[i] * 100; if (v < 95 || v > 105) vio.push({ id: b.id, lvl: v < 90 || v > 110 ? 'bad' : 'warn', msg: `${b.name} voltage is ${v.toFixed(1)}%` }); } });
      for (const e of el) { const f = flows[e.id]; if (f && f.load > 95) vio.push({ id: e.id, lvl: f.load > 100 ? 'bad' : 'warn', msg: `${e.name} is loaded to ${f.load.toFixed(0)}%` }); }
      return { ok: s.ok, iter: s.iter, mis: s.mis, trace: s.trace, vm: s.vm, va: s.va.map(a => a / rad), dead: s.dead, V, flows, src, loss, lossQ, vio, taps, ltcRound };
    }
  };

  // ---------- IEC 60909 short circuit ----------
  E.cFactor = (kv, max, net) => kv <= 1 ? (max ? (net && net.lvTol === 10 ? 1.1 : 1.05) : (net && net.lvTol === 10 ? 0.9 : 0.95)) : (max ? 1.1 : 1.0);
  const sourceZ = (net, e, bk, o) => { // pu impedance of a rotating or grid source, or null
    const kv = bk[e.bus], zb = kv ** 2 / SB, max = o.mode !== 'min', h = o.h || 1;
    let z = null;
    if (e.type === 'grid') { const s = max ? e.sk : (e.skmin || e.sk); z = zxr(E.cFactor(kv, max, net) * SB / s, e.xr); }
    if (e.type === 'gen') {
      const x = e.xd2 / 100, rf = e.mva >= 100 && kv > 1 ? 0.05 : kv > 1 ? 0.07 : 0.15, sin = Math.sin(Math.acos(e.pf || 0.85));
      const k = E.cFactor(kv, true, net) / (1 + x * sin), r = o.trueR ? x / (e.xrg || 30) : x * rf; z = C.scale(C.of(r, x), k * SB / e.mva);
    }
    if (e.type === 'motor' && max && !o.noMotors) {
      const s = E.motorMVA(e), zm = SB / (e.lrc * s), pp = e.kw / 1000 / ((e.poles || 4) / 2), xz = kv <= 1 ? 0.922 : pp >= 1 ? 0.995 : 0.989, rx = kv <= 1 ? 0.42 : pp >= 1 ? 0.1 : 0.15;
      z = C.of(zm * xz * rx, zm * xz);
    }
    return z && C.of(z.re, z.im * h);
  };
  const buildSeq = (net, o) => { // Y1 (or Y0) matrix with sources as shunts
    const { ix, bk } = index(net), n = net.buses.length, Y = E.zeros(n), h = o.h || 1;
    for (let i = 0; i < n; i++) Y[i][i] = C.of(1e-9, 0);
    const sh = (i, z) => { Y[i][i] = C.add(Y[i][i], C.inv(z)); };
    for (const e of net.elems) {
      if (!live(e)) continue;
      if (E.isBranch(e.type)) {
        if (!(e.from in ix && e.to in ix)) continue;
        const i = ix[e.from], j = ix[e.to]; let z = seriesZ(net, e, bk, o);
        const t = o.trueTap ? ratio(e, bk) : e.type === 'tx' ? ratio({ ...e, tap: 0 }, bk) : 1;
        if (!o.zero) { stampBranch(Y, i, j, z, t); continue; }
        if (e.type === 'tie') stampBranch(Y, i, j, z, 1);
        if (e.type === 'cable') stampBranch(Y, i, j, C.of(z.re * (e.r0r1 || 4), z.im * (e.x0x1 || 3.5)), 1);
        if (e.type === 'tx') {
          z = C.scale(z, e.z0z1 || 0.95); const vg = e.vg || 'Dyn11';
          if (/^D.*yn/.test(vg)) sh(j, C.scale(z, 1 / (t * t)));
          else if (/^YNd/.test(vg)) sh(i, z);
          else if (vg === 'YNyn0') stampBranch(Y, i, j, z, t);
        }
      } else if (e.bus in ix) {
        const i = ix[e.bus], z = sourceZ(net, e, bk, o); if (!z) continue;
        if (!o.zero) sh(i, z);
        else if (e.type === 'grid' && (e.z0z1 ?? 1) > 0) sh(i, C.scale(z, e.z0z1 ?? 1));
        else if (e.type === 'gen' && e.earthed) sh(i, C.scale(z, (e.x0 || e.xd2 / 2) / e.xd2));
      }
    }
    return { Y, ix, bk };
  };
  E.shortCircuit = (net, max = true) => {
    const mode = max ? 'max' : 'min', a = buildSeq(net, { mode }), Z1 = E.cinv(a.Y), Z0 = E.cinv(buildSeq(net, { mode, zero: true }).Y);
    const Zc = E.cinv(buildSeq(net, { mode, h: 0.4 }).Y), Zs = E.cinv(buildSeq(net, { mode, noMotors: true }).Y); // 20 Hz equivalent for the peak factor; no motors for steady state
    const isl = E.islands(net), src = net.elems.filter(e => live(e) && ['grid', 'gen', 'motor'].includes(e.type) && e.bus in a.ix);
    const pvs = max ? net.elems.filter(e => live(e) && e.type === 'pv' && e.bus in a.ix) : [];
    const out = net.buses.map((b, k) => {
      const kv = b.kv, c = E.cFactor(kv, max, net), Ib = SB / (Math.sqrt(3) * kv), z1 = Z1[k][k], z0 = Z0[k][k];
      const hasSource = src.some(e => isl.isl[a.ix[e.bus]] === isl.isl[k] && (e.type !== 'motor' || max));
      if (!hasSource) return { id: b.id, dead: true };
      const m1 = C.abs(z1); let ik3 = c * Ib / m1;
      const pv = pvs.filter(e => isl.isl[a.ix[e.bus]] === isl.isl[k]).reduce((s, e) => s + C.abs(Z1[k][a.ix[e.bus]]) / m1 * (e.ksc || 1.2) * e.kw / 1000 / (Math.sqrt(3) * b.kv) , 0);
      const ik2 = c * Ib * Math.sqrt(3) / (2 * m1), zg = C.add(C.scale(z1, 2), z0), ik1 = c * Ib * 3 / C.abs(zg);
      // Double line to ground: phase current and the current into earth.
      const den = C.add(z1, C.scale(z0, 2)), ie = 3 * c * Ib / C.abs(den);
      const a1 = C.div(C.of(c * Ib), C.add(z1, C.div(C.mul(z1, z0), C.add(z1, z0)))), i2 = C.scale(C.mul(a1, C.div(z0, C.add(z1, z0))), -1), i0 = C.scale(C.mul(a1, C.div(z1, C.add(z1, z0))), -1);
      const al = C.polar(1, 120 * rad), al2 = C.polar(1, -120 * rad), pb = C.abs(C.add(C.add(C.mul(al2, a1), C.mul(al, i2)), i0)), pcc = C.abs(C.add(C.add(C.mul(al, a1), C.mul(al2, i2)), i0));
      const zc = Zc[k][k], rx = zc.re / zc.im * 0.4, kap = Math.min(1.02 + 0.98 * Math.exp(-3 * rx), 2);
      // Share of each source and its decay to the breaking time of 0.1 s.
      let ib = ik3; const contrib = [];
      for (const e of src) {
        const z = sourceZ(net, e, a.bk, { mode }); if (!z || isl.isl[a.ix[e.bus]] !== isl.isl[k]) continue;
        const i = a.ix[e.bus], dv = C.div(Z1[i][k], z1), isPu = C.mul(dv, C.inv(z)), iPu = C.abs(isPu), part = iPu * c * Ib; // referred to the faulted bus
        const itf = C.scale(dv, 1 / C.abs(z)); let drop = 0;
        if (e.type === 'gen') { const r = C.abs(itf) * c * SB / e.mva, mu = r < 2 ? 1 : Math.min(1, 0.71 + 0.51 * Math.exp(-0.30 * r)); drop = (1 - mu) * part; }
        if (e.type === 'motor') { const s = E.motorMVA(e), r = C.abs(itf) * c * SB / s, mu = r < 2 ? 1 : Math.min(1, 0.71 + 0.51 * Math.exp(-0.30 * r)), q = Math.min(1, Math.max(0, 0.57 + 0.12 * Math.log(e.kw / 1000 / ((e.poles || 4) / 2)))); drop = (1 - mu * q) * part; }
        ib -= drop; contrib.push({ id: e.id, name: e.name, ka: part });
      }
      ik3 += pv; ib += pv; if (pv > 0) contrib.push({ id: 'pv', name: 'Inverters', ka: pv });
      return { id: b.id, c, ik3, ip: kap * Math.SQRT2 * (ik3 - pv) + Math.SQRT2 * pv, kap, ib, ik: c * Ib / C.abs(Zs[k][k]), ik2, ik1, ik2e: Math.max(pb, pcc), ie, sk: Math.sqrt(3) * kv * ik3, z1: C.scale(z1, kv * kv / SB), z0: C.scale(z0, kv * kv / SB), rx: z1.re / z1.im, contrib: contrib.sort((x, y) => y.ka - x.ka) };
    });
    return { buses: out, Z1, ix: a.ix };
  };

  // ---------- Motor starting in the time domain ----------
  // Speed-dependent admittance from a constant-reactance rotor circuit that meets rated and locked-rotor current.
  E.motorCurve = m => {
    const sr = (m.slip || 1.5) / 100, L = m.lrc, r2 = (L * L - 1) / Math.max(1e-6, 1 / (sr * sr) - L * L), f0 = Math.acos(m.pfst || 0.25), f1 = Math.acos(m.pf);
    const tb = m.tbd || 2.2, tl = m.tlr || 1.2, sk = sr * (tb + Math.sqrt(tb * tb - 1)), kl = s => 2 * tb / (s / sk + sk / s);
    return s => { s = Math.max(s, 1e-4); const i = L * Math.sqrt((r2 + 1) / (r2 / (s * s) + 1)), w = Math.max(0, Math.min(1, (s - sr) / (1 - sr))); return { i, phi: f1 + (f0 - f1) * Math.pow(w, 0.6), t: kl(s) + (tl - kl(1)) * Math.pow(s, 1.5) }; };
  };
  E.loadTorque = (kind, w) => kind === 'fan' ? 0.1 + 0.9 * w * w : kind === 'constant' ? 1 : w;
  E.motorStart = (net, id, o) => {
    const m = net.elems.find(e => e.id === id), { ix } = index(net), k = ix[m.bus], curve = E.motorCurve(m), sM = m.kw / 1000 / ((m.eff || 95) / 100 * m.pf);
    const base = E.loadFlow(net, { skip: { [id]: 1 } }), T = [], H = o.H || 0.8, sr = (m.slip || 1.5) / 100;
    if (!base.ok || base.dead[k]) return { ok: false, msg: 'The network does not solve before the motor starts.' };
    let w = 0, t = 0, v = base.vm[k], done = false, stalled = false, collapse = false; const dt = 0.02 * Math.max(0.5, H);
    const apply = (w, v) => { // current multiplier and torque multiplier of the starter
      const s = 1 - w, c = curve(s); let ki = 1, kt = 1, vfd = false;
      if (o.method === 'star' && w < 0.9) { ki = 1 / 3; kt = 1 / 3; }
      if (o.method === 'auto' && w < 0.9) { ki = (o.tap / 100) ** 2; kt = ki; }
      if (o.method === 'soft') { const lim = o.limit || 3, i = c.i * v; if (i > lim) { ki = lim / i; kt = ki * ki; } }
      if (o.method === 'vfd') vfd = true;
      return { c, ki, kt, vfd };
    };
    for (let step = 0; step < 1500; step++) {
      let a = apply(w, v), ln; const lf = () => {
        let y; if (a.vfd) { const p = Math.max(0.05, w) * 1.1 * sM * m.pf, q = p * 0.33; y = C.of(p / SB / (v * v), -q / SB / (v * v)); }
        else { const mag = a.c.i * a.ki * sM / SB; y = C.of(mag * Math.cos(a.c.phi), -mag * Math.sin(a.c.phi)); }
        return E.loadFlow(net, { skip: { [id]: 1 }, shunt: { [k]: y } });
      };
      for (let q = 0; q < 3; q++) { ln = lf(); if (!ln.ok) break; const nv = ln.vm[k]; if (Math.abs(nv - v) < 1e-4) { v = nv; break; } v = nv; a = apply(w, v); }
      if (!ln.ok) { collapse = true; break; }
      const im = a.vfd ? 1.1 * Math.max(0.05, w) : a.c.i * a.ki * v, te = a.vfd ? 1.1 : a.c.t * a.kt * v * v, tl = E.loadTorque(o.load, w) * (o.lf ?? 1);
      T.push({ t, w, v, i: im, te, tl, vb: ln.vm.slice() });
      if (done && t > done + 0.4) break;
      const acc = (te - tl) / (2 * H);
      if (!done && (w >= 1 - sr * 1.3 || (w > 0.95 && Math.abs(acc) < 0.01))) done = t;
      if (!done && acc < 0.002 && t > 0.1) { stalled = true; break; }
      const h = Math.min(dt, 0.02 / Math.max(0.02, Math.abs(acc))); w = Math.min(1 - 1e-3, w + acc * h); t += h; if (t > 120) { stalled = true; break; }
    }
    return { ok: true, T, time: done || null, stalled, collapse, base, vmin: T.length ? Math.min(...T.map(p => p.v)) : 0, dips: net.buses.map((b, i) => ({ id: b.id, pre: base.vm[i], min: Math.min(...T.map(p => p.vb[i])) })), flc: sM / (Math.sqrt(3) * net.buses[k].kv) * 1000 };
  };

  // ---------- Harmonics ----------
  E.spectra = {
    '6-pulse drive': { 5: 20, 7: 14.3, 11: 9.1, 13: 7.7, 17: 5.9, 19: 5.3, 23: 4.3, 25: 4 },
    '6-pulse drive with choke': { 5: 32, 7: 9, 11: 7, 13: 4, 17: 3.5, 19: 2.5, 23: 2, 25: 1.5 },
    '12-pulse drive': { 5: 2, 7: 1.4, 11: 9.1, 13: 7.7, 17: 0.6, 19: 0.5, 23: 4.3, 25: 4 },
    'Active front end': { 5: 2.5, 7: 2, 11: 1.2, 13: 1, 17: 0.6, 19: 0.5 },
    'Electronic single-phase loads': { 3: 65, 5: 40, 7: 20, 9: 10, 11: 6, 13: 5, 15: 4 },
    'LED lighting': { 3: 20, 5: 12, 7: 8, 9: 6, 11: 4, 13: 3 },
  };
  const busShift = net => { // transformer phase shift of each bus, in degrees
    const { ix } = index(net), s = new Array(net.buses.length).fill(null), br = net.elems.filter(e => E.isBranch(e.type) && live(e) && e.from in ix && e.to in ix);
    for (const l of E.islands(net).list) { const r = l.slack ? ix[l.slack.bus] : l.mem[0]; s[r] = 0; const q = [r]; while (q.length) { const a = q.shift(); for (const e of br) { const f = ix[e.from], t = ix[e.to], d = e.type === 'tx' ? shiftOf(e.vg) : 0; if (f === a && s[t] === null) { s[t] = s[a] + d; q.push(t); } else if (t === a && s[f] === null) { s[f] = s[a] - d; q.push(f); } } } }
    return s;
  };
  const harmY = (net, h) => {
    const zero = Math.abs(h % 3) < 1e-9, { Y, ix, bk } = buildSeq(net, { mode: 'lf', h, zero, trueR: true });
    const add = (i, y) => { Y[i][i] = C.add(Y[i][i], y); };
    for (const e of net.elems) {
      if (!live(e)) continue;
      if (e.type === 'cable' && e.from in ix && e.to in ix) { const b = C.of(0, lineB(net, e, bk, h) / 2); add(ix[e.from], b); add(ix[e.to], b); }
      if (!(e.bus in ix)) continue; const i = ix[e.bus];
      if (e.type === 'load') { const p = e.kw / 1000 * (e.df ?? 1) / SB, q = p * Math.tan(Math.acos(e.pf)); add(i, C.of(p, -q / h)); }
      if (e.type === 'cap' && !zero) add(i, C.of(0, h * e.kvar / 1000 / SB));
      if (e.type === 'filter' && !zero) { const n = e.tune || 4.7, xc = SB / (e.kvar / 1000) * n * n / (n * n - 1), xl = xc / (n * n), r = n * xl / (e.qf || 40); add(i, C.inv(C.of(r, h * xl - xc / h))); }
    }
    return { Y, ix, bk };
  };
  E.harmonics = net => {
    const lf = E.loadFlow(net); if (!lf.ok) return { ok: false, msg: 'The load flow at mains frequency does not solve.' };
    const { ix, bk } = index(net), n = net.buses.length, drives = net.elems.filter(e => e.type === 'drive' && live(e) && e.bus in ix && !lf.dead[ix[e.bus]]);
    const orders = [...new Set(drives.flatMap(d => Object.keys(E.spectra[d.spec] || {}).map(Number)))].sort((a, b) => a - b), sh = busShift(net), Vh = net.buses.map(() => ({})), Ih = {};
    const br = net.elems.filter(e => E.isBranch(e.type) && live(e) && e.from in ix && e.to in ix && !lf.flows[e.id].dead), grid = net.elems.filter(e => e.type === 'grid' && live(e) && e.bus in ix);
    for (const h of orders) {
      const { Y } = harmY(net, h), Z = E.cinv(Y), inj = net.buses.map(() => C.of(0)), seq = h % 3 === 1 ? 1 : h % 3 === 2 ? -1 : 0;
      for (const d of drives) { const i = ix[d.bus], mva = d.kw / 1000 * (d.df ?? 1) / d.pf, mag = (E.spectra[d.spec][h] || 0) / 100 * mva / SB / lf.vm[i], th = h * (lf.va[i] + sh[i]) - seq * sh[i] - h * Math.acos(d.pf) / rad; inj[i] = C.add(inj[i], C.polar(mag, th * rad)); }
      const V = net.buses.map((_, i) => inj.reduce((s, I, j) => C.add(s, C.mul(Z[i][j], I)), C.of(0)));
      V.forEach((v, i) => Vh[i][h] = v);
      const zero = h % 3 === 0;
      for (const e of br) {
        if (zero && e.type === 'tx' && e.vg !== 'YNyn0') { (Ih[e.id] = Ih[e.id] || {})[h] = 0; continue; }
        let z = seriesZ(net, e, bk, { mode: 'lf', h }); if (zero && e.type === 'cable') z = C.of(z.re * (e.r0r1 || 4), z.im * (e.x0x1 || 3.5)); if (zero && e.type === 'tx') z = C.scale(z, e.z0z1 || 0.95);
        const t = e.type === 'tx' ? ratio({ ...e, tap: 0 }, bk) : 1, I = C.abs(C.div(C.sub(C.scale(V[ix[e.from]], 1 / t), V[ix[e.to]]), z)) / t;
        (Ih[e.id] = Ih[e.id] || {})[h] = I * SB / (Math.sqrt(3) * bk[e.from]) * 1000;
      }
      for (const g of grid) (Ih[g.id] = Ih[g.id] || {})[h] = C.abs(V[ix[g.bus]]) / C.abs(sourceZ(net, g, bk, { mode: 'lf', h })) * SB / (Math.sqrt(3) * bk[g.bus]) * 1000;
    }
    const rss = o => Math.sqrt(Object.values(o).reduce((s, v) => s + v * v, 0));
    const buses = net.buses.map((b, i) => {
      const m = Object.fromEntries(orders.map(h => [h, C.abs(Vh[i][h]) / (lf.vm[i] || 1) * 100])), lim = b.kv <= 1 ? [5, 8] : b.kv <= 69 ? [3, 5] : b.kv <= 161 ? [1.5, 2.5] : [1, 1.5], thd = rss(m);
      return { id: b.id, dead: lf.dead[i], v: m, thd, lim, worst: Math.max(0, ...Object.values(m)), ok: thd <= lim[1] && Object.values(m).every(x => x <= lim[0]), phasors: Vh[i] };
    });
    const branches = Object.fromEntries(br.map(e => { const i1 = lf.flows[e.id].iF, o = Ih[e.id] || {}; return [e.id, { i1, ih: o, thd: i1 > 1e-6 ? rss(o) / i1 * 100 : 0 }]; }));
    const pcc = grid.filter(g => lf.src[g.id]).map(g => { const s = lf.src[g.id], i1 = Math.hypot(s.p, s.q) / (Math.sqrt(3) * bk[g.bus]) * 1000, isc = g.sk / (Math.sqrt(3) * bk[g.bus]) * 1000, r = isc / i1, lim = r < 20 ? 5 : r < 50 ? 8 : r < 100 ? 12 : r < 1000 ? 15 : 20, tdd = rss(Ih[g.id] || {}) / i1 * 100; return { id: g.id, name: g.name, i1, ratio: r, lim, tdd, ih: Ih[g.id] || {} }; });
    return { ok: true, orders, buses, branches, pcc, lf };
  };
  E.freqScan = (net, busId, hmax = 30) => { const { ix, bk } = index(net), k = ix[busId], zb = bk[busId] ** 2 / SB, pts = []; for (let h = 1; h <= hmax + 1e-9; h += 0.1) { const hh = Math.abs(h % 3) < 1e-6 ? h + 1e-4 : h, z = E.cinv(harmY(net, hh).Y)[k][k]; pts.push({ h, z: C.abs(z) * zb, a: C.arg(z) / rad }); } return pts; };

  // ---------- What-if studies ----------
  E.contingency = net => {
    const base = E.loadFlow(net), list = net.elems.filter(e => live(e) && ['tx', 'cable', 'grid', 'gen', 'tie'].includes(e.type));
    const demand = e => (e.qty || 1) * e.kw / 1000 / (e.type === 'motor' ? (e.eff || 95) / 100 / (e.lf ?? 1) : 1 / (e.df ?? 1));
    return { base, rows: list.map(e => {
      const n2 = { ...net, elems: net.elems.map(x => x === e ? { ...x, on: false } : x) }, r = E.loadFlow(n2), ix = index(net).ix;
      const lost = net.elems.filter(x => ['load', 'motor', 'drive'].includes(x.type) && live(x) && r.dead[ix[x.bus]]).reduce((s, x) => s + demand(x), 0);
      const over = Object.entries(r.flows).filter(([, f]) => f.load > 100).map(([id, f]) => ({ id, load: f.load })), vs = r.vm.filter((v, i) => !r.dead[i]);
      const lowV = r.vm.filter((v, i) => !r.dead[i] && (v < 0.95 || v > 1.05)).length, piP = Object.values(r.flows).reduce((s, f) => s + (f.load ? (f.load / 100) ** 4 : 0), 0), piV = vs.reduce((s, v) => s + ((v - 1) / 0.05) ** 2, 0) / Math.max(1, vs.length);
      return { id: e.id, name: e.name, ok: r.ok, lost, over, maxLoad: Math.max(0, ...Object.values(r.flows).map(f => f.load || 0)), minV: vs.length ? Math.min(...vs) : 0, lowV, pi: (r.ok ? 0 : 100) + piP + piV + lost * 5 };
    }).sort((a, b) => b.pi - a.pi) };
  };
  E.pvCurve = net => { // raise every load together until the load flow no longer solves
    const pts = []; let lam = 0, st = 0.25, last = null;
    while (st > 0.002 && lam < 60) { const r = E.loadFlow({ ...net, elems: net.elems.map(e => e.ltc ? { ...e, ltc: false } : e) }, { scale: lam }); const okv = r.ok && r.vm.every((v, i) => r.dead[i] || v > 0.3); if (okv) { pts.push({ lam, vm: r.vm, dead: r.dead }); last = lam; } else { st /= 2; if (last === null) break; } lam = (last ?? 0) + st; }
    if (!pts.length) return null;
    const end = pts[pts.length - 1]; let weak = 0, d = -1; end.vm.forEach((v, i) => { const x = pts[0].vm[i] - v; if (!end.dead[i] && x > d) { d = x; weak = i; } });
    return { pts, max: last, weak };
  };
  E.capPlacement = (net, o) => { // greedy search: add the bank that saves the most each year until none pays back
    let cur = { ...net, elems: [...net.elems] }; const base = E.loadFlow(cur), picks = [], energy = o.hours * o.price * 1000, ann = o.capCost * (o.rate / 100 + 1 / o.years);
    let r = base; if (!r.ok) return null;
    for (let k = 0; k < o.max; k++) {
      let best = null;
      net.buses.forEach((b, i) => { if (r.dead[i] || b.kv > o.maxKv) return; const t = { ...cur, elems: [...cur.elems, { id: 'c' + k + b.id, type: 'cap', name: 'New bank', bus: b.id, kvar: o.step, on: true }] }, q = E.loadFlow(t); if (!q.ok || q.vm.some(v => v > 1.05 && v > base.vm.reduce((a, c) => Math.max(a, c), 0) + 1e-6)) return; const save = (r.loss - q.loss) * energy - o.step * ann; if (save > 0 && (!best || save > best.save)) best = { save, t, q, b }; });
      if (!best) break; cur = best.t; picks.push({ bus: best.b.name, busId: best.b.id, kvar: o.step, save: best.save, loss: best.q.loss }); r = best.q;
    }
    return { base, end: r, picks, net: cur, saving: (base.loss - r.loss) * energy, cost: picks.length * o.step * o.capCost };
  };
  E.relData = { tx: [0.015, 200], cable: [0.03, 24], tie: [0.003, 12], grid: [0.5, 1.5], bus: [0.002, 24] }; // failures a year (cable per km) and hours to repair
  E.reliability = (net, data = E.relData) => {
    const { ix } = index(net), loads = net.elems.filter(e => live(e) && ['load', 'motor', 'drive'].includes(e.type) && e.bus in ix), lp = loads.map(e => ({ id: e.id, name: e.name, cust: e.cust || 1, kw: (e.qty || 1) * e.kw * (e.df ?? e.lf ?? 1), lam: 0, u: 0, by: [] }));
    const hit = (n2, name, l, r) => { const is = E.islands(n2), i2 = index(n2).ix; lp.forEach((p, k) => { const b = i2[loads[k].bus], dead = b === undefined || !is.list[is.isl[b]].slack; if (dead) { p.lam += l; p.u += l * r; p.by.push({ name, u: l * r }); } }); };
    for (const e of net.elems) if (live(e) && data[e.type]) hit({ ...net, elems: net.elems.filter(x => x !== e) }, e.name, data[e.type][0] * (e.type === 'cable' ? e.km : 1), data[e.type][1]);
    for (const b of net.buses) hit({ ...net, buses: net.buses.filter(x => x !== b) }, b.name, ...data.bus);
    const N = lp.reduce((s, p) => s + p.cust, 0) || 1, saifi = lp.reduce((s, p) => s + p.lam * p.cust, 0) / N, saidi = lp.reduce((s, p) => s + p.u * p.cust, 0) / N;
    return { lp, saifi, saidi, caidi: saifi ? saidi / saifi : 0, asai: 1 - saidi / 8760, ens: lp.reduce((s, p) => s + p.u * p.kw, 0) };
  };
  E._net = { SB, BRANCH, index, live, seriesZ, sourceZ, ratio, lineB, buildSeq, busShift, shiftOf, zxr }; // shared with the other network engines
})(globalThis);

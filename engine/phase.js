// Phase-by-phase load flow, fault currents in every branch, and the order in which protection operates.
(function (G) {
  const E = G.E, C = E.C, { SB, index, live, seriesZ, sourceZ, ratio, lineB, buildSeq, busShift, shiftOf } = E._net, rad = Math.PI / 180;
  const a = C.polar(1, 120 * rad), a2 = C.polar(1, -120 * rad), one = C.of(1), J = C.of(0, 1), Z0 = C.of(0);
  const T = [[one, one, one], [one, a2, a], [one, a, a2]], Ti = T.map(r => r.map(x => C.scale(C.conj(x), 1 / 3))); // phase = T × (zero, positive, negative)
  const mv = (M, v) => M.map(r => r.reduce((s, x, j) => C.add(s, C.mul(x, v[j])), Z0));
  E.toPhase = s => mv(T, s); E.toSeq = p => mv(Ti, p);
  const seq2ph = y => [0, 1, 2].map(i => [0, 1, 2].map(j => [0, 1, 2].reduce((s, k) => C.add(s, C.mul(C.mul(T[i][k], y[k]), Ti[k][j])), Z0))); // 3 × 3 phase admittance from three sequence values
  E.loadPhases = [['3', 'Three phases, balanced'], ['A', 'Phase A'], ['B', 'Phase B'], ['C', 'Phase C'], ['AB', 'Between A and B'], ['BC', 'Between B and C'], ['CA', 'Between C and A'], ['U', 'Three phases, split by share']];

  // Two-port sequence admittances of a branch: [ff, ft, tf, tt] for zero, positive and negative sequence.
  const ports = (net, e, bk, tap) => {
    const z = seriesZ(net, e, bk, { mode: 'lf' }), t = ratio({ ...e, tap }, bk), out = [];
    const pi = (y, t, sh, ph) => { const r = C.polar(t, -ph * rad); return [C.scale(C.add(y, sh), 1 / (t * t)), C.scale(C.div(y, C.conj(r)), -1), C.scale(C.div(y, r), -1), C.add(y, sh)]; };
    if (e.type === 'tx') {
      const s = shiftOf(e.vg), y = C.inv(z), y0 = C.inv(C.scale(z, e.z0z1 || .95)), vg = e.vg || 'Dyn11';
      out.push(/^D.*yn/.test(vg) ? [Z0, Z0, Z0, y0] : /^YNd/.test(vg) ? [C.scale(y0, 1 / (t * t)), Z0, Z0, Z0] : vg === 'YNyn0' ? pi(y0, t, Z0, 0) : [Z0, Z0, Z0, Z0], pi(y, t, Z0, s), pi(y, t, Z0, -s)); return out;
    }
    const sh = C.of(0, lineB(net, e, bk) / 2), z0 = e.type === 'cable' ? C.of(z.re * (e.r0r1 || 4), z.im * (e.x0x1 || 3.5)) : z; return [pi(C.inv(z0), 1, C.scale(sh, .6), 0), pi(C.inv(z), 1, sh, 0), pi(C.inv(z), 1, sh, 0)];
  };
  // Six by six admittance of a branch, with chosen conductors open at the sending end.
  const prim = (net, e, bk, tap, open) => {
    const p = ports(net, e, bk, tap), Y = E.zeros(6); [[0, 0, 0], [0, 3, 1], [3, 0, 2], [3, 3, 3]].forEach(([r, c, k]) => { const m = seq2ph(p.map(q => q[k])); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) Y[r + i][c + j] = m[i][j]; });
    for (const x of open || []) { const d = Y[x][x], R = Y[x].slice(), K = Y.map(r => r[x]); if (C.abs(d) < 1e-12) continue; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) Y[i][j] = i === x || j === x ? Z0 : C.sub(Y[i][j], C.div(C.mul(K[i], R[j]), d)); }
    return Y;
  };
  /* Phase-by-phase load flow by current injection. o.open = { elementId: [0, 1 or 2] } opens conductors at the sending end.
     Sources hold their positive-sequence voltage and present their real impedance to the other two sequences. */
  E.load3 = (net, o = {}) => {
    const base = E.loadFlow(net); if (!base.ok) return { ok: false, msg: 'The balanced load flow does not solve, so the unbalanced one was not tried.' };
    const { ix, bk } = index(net), n = net.buses.length, N = 3 * n, Y = E.zeros(N), I0 = Array.from({ length: N }, () => Z0), dead = base.dead, isl = E.islands(net), slack = new Set(isl.list.map(l => l.slack && l.slack.id));
    const el = net.elems.filter(e => live(e) && (E.isBranch(e.type) ? e.from in ix && e.to in ix : e.bus in ix)), prims = {}, S = [], pv = [];
    const addS = (i, m) => { for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) Y[3 * i + p][3 * i + q] = C.add(Y[3 * i + p][3 * i + q], m[p][q]); };
    for (let i = 0; i < N; i++) Y[i][i] = C.of(1e-7, 0);
    for (const e of el) {
      if (E.isBranch(e.type)) { const Yp = prims[e.id] = prim(net, e, bk, base.taps[e.id] ?? e.tap, (o.open || {})[e.id]), g = [0, 1, 2].map(p => 3 * ix[e.from] + p).concat([0, 1, 2].map(p => 3 * ix[e.to] + p)); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) Y[g[i]][g[j]] = C.add(Y[g[i]][g[j]], Yp[i][j]); continue; }
      const i = ix[e.bus]; if (dead[i]) continue;
      if (e.type === 'grid' || e.type === 'gen') {
        const z = sourceZ(net, e, bk, { mode: 'max' }), k0 = e.type === 'grid' ? (e.z0z1 ?? 1) : e.earthed ? (e.x0 || e.xd2 / 2) / e.xd2 : 0, y0 = k0 > 0 ? C.inv(C.scale(z, k0)) : Z0;
        if (slack.has(e.id)) { const y1 = C.of(0, -1e5); addS(i, seq2ph([y0, y1, C.inv(z)])); const J1 = C.scale(y1, e.vpu || 1), p = E.toPhase([Z0, J1, Z0]); for (let q = 0; q < 3; q++) I0[3 * i + q] = C.add(I0[3 * i + q], p[q]); }
        else if (e.type === 'gen') { addS(i, seq2ph([y0, Z0, C.inv(z)])); const s = base.src[e.id]; S.push({ i, e, pos: C.of(-e.pmw / SB, -s.q / SB) }); if (e.mode !== 'PQ' && !s.limited) pv.push(S[S.length - 1]); }
        continue;
      }
      const w = { i, e }, share = (P, Q) => { const L = e.lph || '3', s = C.of(P / SB, Q / SB); if (L === '3') w.y = [s, s, s].map(x => C.scale(x, 1 / 3)); else if (L === 'U') { const f = [e.sa ?? 33.3, e.sb ?? 33.3], q = [f[0], f[1], 100 - f[0] - f[1]]; w.y = q.map(x => C.scale(s, x / 100)); } else if (L.length === 1) w.y = ['A', 'B', 'C'].map(p => p === L ? s : Z0); else w.d = { k: { AB: [0, 1], BC: [1, 2], CA: [2, 0] }[L], s }; };
      if (e.type === 'load') { const p = e.kw / 1000 * (e.df ?? 1); share(p, p * Math.tan(Math.acos(e.pf))); w.z = (e.zpct || 0) / 100; S.push(w); }
      if (e.type === 'pv') { const p = e.kw / 1000; share(-p, -p * Math.tan(Math.acos(Math.abs(e.pf ?? 1))) * Math.sign(e.pf ?? 1)); w.z = 0; S.push(w); }
      if (e.type === 'drive') { const p = e.kw / 1000 * (e.df ?? 1) / SB; w.pos = C.of(p, p * Math.tan(Math.acos(e.pf))); S.push(w); }
      if (e.type === 'motor') { const p = (e.qty || 1) * e.kw / 1000 / ((e.eff || 95) / 100) * (e.lf ?? 1) / SB; w.pos = C.of(p, p * Math.tan(Math.acos(e.pf))); w.y2 = C.inv(C.polar(SB / (e.lrc * E.motorMVA(e)), Math.acos(e.pfst || .25))); addS(i, seq2ph([Z0, Z0, w.y2])); S.push(w); }
      if (e.type === 'cap' || e.type === 'filter') { const y = C.of(0, e.kvar / 1000 / SB); w.y1 = y; addS(i, seq2ph([Z0, y, y])); S.push(w); }
    }
    const Z = E.cinv(Y); let V = Array.from({ length: N }, (_, k) => C.mul(base.V[(k / 3) | 0], [one, a2, a][k % 3])), it = 0, err = 1;
    // Start with the phase shift of each transformer already in place, so that delta and star sides line up.
    const sh = busShift(net); V = V.map((v, k) => C.mul(v, C.polar(1, (sh[(k / 3) | 0] || 0) * rad)));
    const inj = (s, v) => { // phase currents drawn at voltage v
      const i = [Z0, Z0, Z0], cur = (S, u) => { const m = C.abs(u), k = (1 - (s.z || 0)) * (m < .6 ? (m / .6) ** 2 : 1) + (s.z || 0) * m * m; return m < 1e-6 ? Z0 : C.conj(C.div(C.scale(S, k), u)); };
      if (s.y) for (let p = 0; p < 3; p++) i[p] = cur(s.y[p], v[p]); // per-phase power on a per-phase base is three times larger in pu of the three-phase base
      if (s.d) { const [p, q] = s.d.k, u = C.sub(v[p], v[q]), I = cur(s.d.s, C.scale(u, 1 / Math.sqrt(3))); i[p] = C.scale(I, 1 / Math.sqrt(3)); i[q] = C.scale(I, -1 / Math.sqrt(3)); }
      if (s.pos) { const v1 = E.toSeq(v)[1], I = cur(s.pos, v1); return E.toPhase([Z0, C.scale(I, 1 / 3), Z0]); }
      return i;
    };
    let qstep = pv.map(() => .5);
    for (; it < 400; it++) {
      const I = I0.slice(); for (const s of S) { if (s.y1) continue; const c = inj(s, V.slice(3 * s.i, 3 * s.i + 3)); for (let p = 0; p < 3; p++) I[3 * s.i + p] = C.sub(I[3 * s.i + p], C.scale(c[p], 3)); }
      const W = Z.map(r => { let re = 0, im = 0; for (let k = 0; k < N; k++) { const x = r[k], y = I[k]; re += x.re * y.re - x.im * y.im; im += x.re * y.im + x.im * y.re; } return C.of(re, im); });
      err = W.reduce((m, w, k) => Math.max(m, C.abs(C.sub(w, V[k]))), 0); V = it > 60 ? W.map((w, k) => C.scale(C.add(w, V[k]), .5)) : W;
      let dv = 0; pv.forEach(s => { const v1 = C.abs(E.toSeq(V.slice(3 * s.i, 3 * s.i + 3))[1]), d = (s.e.vpu || 1) - v1; dv = Math.max(dv, Math.abs(d)); const x = Z[3 * s.i][3 * s.i].im || .01; const q = s.pos.im - .5 * d / Math.max(x, .001) , hi = (s.e.qmax ?? s.e.mva * .6) / SB, lo = (s.e.qmin ?? -s.e.mva * .3) / SB; s.pos = C.of(s.pos.re, -Math.max(lo, Math.min(hi, -q))); if (-q > hi || -q < lo) dv = 0; });
      if (!(err < 1e6)) break; if (err < 1e-9 && dv < 1e-6) break;
    }
    const ok = err < 1e-6, ib = k => SB / (Math.sqrt(3) * bk[k]) * 1000;
    const buses = net.buses.map((b, i) => { const v = V.slice(3 * i, 3 * i + 3), s = E.toSeq(v), m1 = C.abs(s[1]); return { id: b.id, dead: dead[i], v, mag: v.map(C.abs), ang: v.map(x => C.arg(x) / rad), ll: [0, 1, 2].map(k => C.abs(C.sub(v[k], v[(k + 1) % 3])) / Math.sqrt(3)), vuf: m1 > .01 ? C.abs(s[2]) / m1 * 100 : 0, v0: m1 > .01 ? C.abs(s[0]) / m1 * 100 : 0, seq: s }; });
    const flows = {}; let loss = 0;
    for (const e of el) if (prims[e.id]) {
      const v = V.slice(3 * ix[e.from], 3 * ix[e.from] + 3).concat(V.slice(3 * ix[e.to], 3 * ix[e.to] + 3)), i = mv(prims[e.id], v), P = k => [0, 1, 2].map(p => C.scale(C.mul(v[k + p], C.conj(i[k + p])), SB / 3)), Sf = P(0), St = P(3), sum = l => l.reduce((s, x) => C.add(s, x), Z0), If = i.slice(0, 3).map(x => C.abs(x) * ib(e.from)), It = i.slice(3).map(x => C.abs(x) * ib(e.to)), rate = e.type === 'tx' ? e.mva * 1000 / (Math.sqrt(3) * bk[e.from]) : e.amp ? e.amp * (e.par || 1) : null;
      const L = e.type === 'tie' ? 0 : sum(Sf).re + sum(St).re; loss += L; const worst = e.type === 'tx' ? Math.max(...If, ...It.map(x => x * bk[e.to] / bk[e.from])) : Math.max(...If, ...It);
      flows[e.id] = { Sf, St, If, It, in: C.abs(sum(i.slice(0, 3))) * ib(e.from), inT: C.abs(sum(i.slice(3))) * ib(e.to), load: rate ? worst / rate * 100 : null, loss: L, dead: dead[ix[e.from]] || dead[ix[e.to]] };
    }
    const motors = el.filter(e => e.type === 'motor' && !dead[ix[e.bus]]).map(e => { const b = buses[ix[e.bus]], s = E.toSeq(b.v), i2 = C.abs(s[2]) * e.lrc, i1 = 1 / Math.max(.1, C.abs(s[1])) * (e.lf ?? 1); return { id: e.id, name: e.name, vuf: b.vuf, i2: i2 * 100, i1: i1 * 100, heat: (i1 * i1 + 3 * i2 * i2) * 100, k: 1 / Math.sqrt(1 + 3 * i2 * i2) }; });
    return { ok, iter: it, err, buses, flows, loss, base, motors };
  };

  /* Fault currents at every element, IEC 60909 voltage source at the fault. type: 'ik3' | 'ik2' | 'ik1'. Returns phase currents in amps at each element's own side. */
  E.faultFlow = (net, busId, type = 'ik3', max = true) => {
    const mode = max ? 'max' : 'min', A = buildSeq(net, { mode }), B = buildSeq(net, { mode, zero: true }), { ix, bk } = A, k = ix[busId], n = net.buses.length, sh = busShift(net), col = Y => { const Z = E.cinv(Y); return Z.map(r => r[k]); };
    const z1 = col(A.Y), z0 = col(B.Y), c = E.cFactor(bk[busId], max, net); if (C.abs(z1[k]) > 1e5) return { dead: true, el: {}, ka: 0 };
    let i1, i2 = Z0, i0 = Z0; if (type === 'ik3') i1 = C.div(C.of(c), z1[k]); else if (type === 'ik2') { i1 = C.div(C.of(c), C.scale(z1[k], 2)); i2 = C.scale(i1, -1); } else { i1 = C.div(C.of(c), C.add(C.scale(z1[k], 2), z0[k])); i2 = i1; i0 = i1; }
    const v1 = z1.map(z => C.scale(C.mul(z, i1), -1)), v2 = z1.map(z => C.scale(C.mul(z, i2), -1)), v0 = z0.map(z => C.scale(C.mul(z, i0), -1)), turn = (i, s) => C.polar(1, s * ((sh[i] ?? 0) - (sh[k] ?? 0)) * rad), out = {};
    const amps = (s0, s1, s2, i) => { const p = E.toPhase([s0, C.mul(s1, turn(i, 1)), C.mul(s2, turn(i, -1))]).map(x => C.abs(x) * SB / (Math.sqrt(3) * net.buses[i].kv) * 1000); return { ph: p, max: Math.max(...p), i0: C.abs(s0) * 3 * SB / (Math.sqrt(3) * net.buses[i].kv) * 1000 }; };
    for (const e of net.elems) {
      if (!live(e)) continue;
      if (E.isBranch(e.type)) {
        const i = ix[e.from], j = ix[e.to]; if (i === undefined || j === undefined) continue; const z = seriesZ(net, e, bk, { mode }), t = e.type === 'tx' ? ratio({ ...e, tap: 0 }, bk) : 1, fl = v => C.scale(C.div(C.sub(C.scale(v[i], 1 / t), v[j]), z), 1 / t); let f0 = Z0, t0 = Z0;
        if (e.type === 'tx') { const zt = C.scale(z, e.z0z1 || .95), vg = e.vg || 'Dyn11'; if (vg === 'YNyn0') { f0 = C.scale(C.div(C.sub(C.scale(v0[i], 1 / t), v0[j]), zt), 1 / t); t0 = C.scale(f0, -t); } else if (/^YNd/.test(vg)) f0 = C.div(v0[i], C.scale(zt, t * t)); else if (/^D.*yn/.test(vg)) t0 = C.div(v0[j], zt); }
        else { f0 = C.div(C.sub(v0[i], v0[j]), e.type === 'cable' ? C.of(z.re * (e.r0r1 || 4), z.im * (e.x0x1 || 3.5)) : z); t0 = C.scale(f0, -1); }
        const a1 = fl(v1), a2_ = fl(v2); out[e.id] = { ...amps(f0, a1, a2_, i), to: amps(t0, C.scale(a1, -t), C.scale(a2_, -t), j) };
      } else {
        const i = ix[e.bus], z = i === undefined ? null : sourceZ(net, e, bk, { mode }); if (!z) continue; const k0 = e.type === 'grid' ? (e.z0z1 ?? 1) : e.type === 'gen' && e.earthed ? (e.x0 || e.xd2 / 2) / e.xd2 : 0;
        out[e.id] = amps(k0 > 0 ? C.div(C.scale(v0[i], -1), C.scale(z, k0)) : Z0, C.div(C.scale(v1[i], -1), z), C.div(C.scale(v2[i], -1), z), i);
      }
    }
    const tot = amps(i0, i1, i2, k); return { el: out, ka: tot.max / 1000, ie: tot.i0 / 1000, tot, volts: net.buses.map((b, i) => E.toPhase([v0[i], C.mul(C.add(C.of(c), v1[i]), turn(i, 1)), C.mul(v2[i], turn(i, -1))]).map(C.abs)) };
  };

  /* Sequence of operation. where = { bus } or { load } for a fault just beyond that load's own device. dev(e) gives device settings.
     fail lists ids whose breaker does not open. Time already spent counts towards the trip when the current changes. */
  E.operate = (net, where, type, dev, fail = []) => {
    const src = net.elems.find(e => e.id === where.load), busId = where.load ? src.bus : where.bus, open = new Set(), log = [], prog = {}, decay = .1; let t = 0, steps = []; // motors feed a fault for a few cycles only: dropped after 0.1 s
    for (let k = 0; k < 16; k++) {
      const cur = { ...net, elems: net.elems.map(e => open.has(e.id) || (t >= decay && e.type === 'motor') ? { ...e, on: false } : e) }; if (where.load && open.has(where.load)) { log.push({ t, done: true, msg: 'The faulted circuit is disconnected' }); break; }
      const f = E.faultFlow(cur, busId, type); steps.push({ t, ka: f.ka }); if (f.dead || f.ka < 1e-3) { log.push({ t, done: true, msg: 'No current reaches the fault' }); break; }
      const cand = [];
      for (const e of net.elems) { if (open.has(e.id) || !live(e) || fail.includes(e.id)) continue; const d = dev(e); if (!d) continue; const I = e.id === where.load ? f.tot.max : f.el[e.id] ? f.el[e.id].max : 0; if (!I || (e.type === 'motor' && e.id !== where.load)) continue; const [lo, hi] = E.devTime(d, I), m = lo === Infinity && hi === Infinity ? Infinity : hi === Infinity ? lo * 2 : (lo + hi) / 2; if (m === Infinity) continue; cand.push({ e, d, I, m, left: Math.max(0, 1 - (prog[e.id] || 0)) * m }); }
      cand.sort((x, y) => x.left - y.left); if (t < decay && (!cand.length || t + cand[0].left > decay)) { cand.forEach(c => { prog[c.e.id] = (prog[c.e.id] || 0) + (decay - t) / c.m; }); t = decay; continue; }
      if (!cand.length) { log.push({ t, stuck: true, msg: 'No remaining device sees enough current to trip' }); break; }
      const w = cand[0], dt = w.left; if (t + dt > 3600) { log.push({ t, stuck: true, msg: 'The remaining devices would take more than an hour' }); break; }
      cand.forEach(c => { prog[c.e.id] = (prog[c.e.id] || 0) + dt / c.m; }); t += dt; open.add(w.e.id); log.push({ t, id: w.e.id, name: w.e.name, I: w.I, kind: w.d.kind, near: cand.slice(1, 4).filter(c => c.left < dt + .3).map(c => c.e.name) });
    }
    steps.push({ t, ka: 0 }); const last = { ...net, elems: net.elems.map(e => open.has(e.id) ? { ...e, on: false } : e) }, is = E.islands(last), { ix } = index(last), lost = net.elems.filter(e => ['load', 'motor', 'drive'].includes(e.type) && live(e) && (open.has(e.id) || !is.list[is.isl[ix[e.bus]]].slack));
    return { log, open: [...open], steps, lost, cleared: log.some(l => l.done), time: t };
  };

  // Rule-based review of every protective device. margin in seconds between devices in series.
  E.reviewProtection = (net, dev, o = {}) => {
    const mar = o.margin ?? .2, tst = o.tst ?? 5, { bk } = index(net), hi = E.shortCircuit(net, true).buses, lo = E.shortCircuit(net, false).buses, lf = E.loadFlow(net), by = Object.fromEntries(hi.map((b, i) => [b.id, { hi: b, lo: lo[i] }])), out = [], put = (e, rule, ok, detail, fix) => out.push({ id: e.id, name: e.name, rule, ok, detail, fix }), n1 = (x, d = 0) => x === Infinity ? 'never' : x.toFixed(d);
    for (const e of net.elems) {
      if (!live(e) || e.type === 'tie') continue; const b = E.isBranch(e.type) ? e.from : e.bus, q = by[b]; if (!q || q.hi.dead) continue; const d = dev(e), kv = bk[b];
      if (!d) { put(e, 'Has a protective device', false, 'Nothing clears a fault in this part except the device upstream.', 'Choose a relay, fuse or breaker under Protection.'); continue; }
      const pu = E.devPickup(d), kA = q.hi.ik3; put(e, 'Breaking capacity', kA <= d.icu, `${n1(kA, 1)} kA fault, device rated ${d.icu} kA.`, 'Use a device with a higher breaking capacity.');
      const fl = lf.ok ? E.isBranch(e.type) ? lf.flows[e.id]?.iF : e.type === 'motor' ? E.motorMVA({ ...e, qty: 1 }) * 1000 / (Math.sqrt(3) * kv) * (e.lf ?? 1) : ['load', 'drive'].includes(e.type) ? e.kw * (e.df ?? 1) / e.pf / (Math.sqrt(3) * kv) : null : null; if (fl) put(e, 'Carries normal load', pu >= fl, `Load ${n1(fl)} A, device starts to operate at ${n1(pu)} A.`, 'Raise the pickup or rating.');
      if (e.type === 'cable') {
        const cap = (e.amp || Infinity) * (e.par || 1), k = e.mat === 'al' ? 94 : 143, S = (e.S || 150) * (e.par || 1), t = E.devTime(d, kA * 1000)[1], heat = kA * 1000 * Math.sqrt(Math.min(t, 1e4)); if (Number.isFinite(cap)) put(e, 'Overload', pu <= 1.45 * cap, `Pickup ${n1(pu)} A, cable carries ${n1(cap)} A. The limit is 1.45 times.`, 'Lower the pickup or use a larger cable.');
        put(e, 'Short-circuit heating', heat <= k * S, `Clears ${n1(kA, 1)} kA in ${n1(t, 2)} s. The cable stands ${n1(k * S / Math.sqrt(Math.min(t, 1e4)) / 1000, 1)} kA for that time.`, 'Trip faster or use a larger cable.');
      }
      if (e.type === 'tx') {
        const fla = e.mva * 1000 / (Math.sqrt(3) * e.kv1), thru = Math.min(fla * 100 / e.vk, 25 * fla), t = E.devTime(d, thru * .95)[1]; put(e, 'Rides through inrush', E.devTime(d, 10 * fla)[0] > .1, `Inrush of about ${n1(10 * fla)} A for 0.1 s; the device would take ${n1(E.devTime(d, 10 * fla)[0], 2)} s.`, 'Raise the instantaneous setting above 10 to 12 times full load.');
        put(e, 'Overload', pu <= 2.5 * fla, `Pickup is ${n1(pu / fla, 2)} times full load.`, 'Bring the pickup below 2.5 times full load, and use a secondary device for closer cover.'); put(e, 'Clears a secondary fault in 2 s', t <= 2, `A fault on the secondary draws ${n1(thru)} A and clears in ${n1(t, 2)} s.`, 'Lower the time setting or pickup.');
      }
      if (e.type === 'motor') { const flc = E.motorMVA({ ...e, qty: 1 }) * 1000 / (Math.sqrt(3) * kv), t = E.devTime(d, e.lrc * flc)[0]; put(e, `Allows a ${tst} s start`, t > tst, `Starting current ${n1(e.lrc * flc)} A would trip it in ${n1(t, 1)} s.`, 'Use a motor-rated fuse, a steeper curve or a separate overload relay.'); }
      if (E.isBranch(e.type)) { const far = by[e.to].lo; if (!far.dead) { const m = far.ik2 * 1000 * bk[e.to] / kv, t = E.devTime(d, m)[1]; put(e, 'Sees the smallest fault at its far end', m >= 1.3 * pu, `Smallest line fault is ${n1(m)} A at the device, pickup is ${n1(pu)} A, clears in ${n1(t, 2)} s.`, 'Lower the pickup, or add a device nearer the far end.'); } }
      // Device next upstream in series. The path is followed from the bus where this device sits.
      const up = (o.pathUp(net, b) || []).map(p => ({ e: p.e, d: dev(p.e), kv: bk[p.up] })).find(p => p.d && p.e.id !== e.id); if (up) { const at = Math.min(kA * 1000, 1e6), r = E.coordinate({ ...d, kv, refKv: kv }, { ...up.d, kv: up.kv, refKv: kv }, at, mar); if (r.worst) put(e, `Selective with ${up.e.name}`, r.ok, r.ok ? `Smallest gap ${n1(r.worst.gap, 2)} s.` : `Overlaps from ${n1(r.limit / 1000, 2)} kA; the fault level is ${n1(kA, 1)} kA.`, `Delay ${up.e.name}, or lower the settings here.`); }
    }
    return out;
  };
})(globalThis);

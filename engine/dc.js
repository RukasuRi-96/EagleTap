// Direct-current networks, distance protection, and motor models from nameplate data.
(function (G) {
  const E = G.E, C = E.C, PI = Math.PI;
  const rho = { cu: .01724, al: .02826 }; // ohm mm2 / m at 20 °C
  E.dcR = (b, T = 20) => 2 * b.L * rho[b.mat || 'cu'] / b.S * (1 + .00393 * (T - 20)); // go and return
  // Open-circuit volts and resistance of a battery at a state of charge q (0 to 1).
  E.battery = (b, q) => { const li = b.chem === 'li', c = b.cells, x = Math.max(0, Math.min(1, q)); return { E: c * (li ? 3.2 + .12 * (x - .5) + (x < .1 ? -3.5 * (.1 - x) : 0) + (x > .95 ? 1.5 * (x - .95) : 0) : 1.95 + .17 * x), R: c * b.rc / 1000 * (li ? 1 : 1 + .6 * (1 - x) ** 2) }; };
  /* Steady solution. nodes: [{ name, Vn }]; src: [{ n, E, R, diode, Imax }]; loads: [{ n, P | I | R }]; br: [{ a, b, R }]. */
  E.dcFlow = (nodes, src, loads, br) => {
    /* Each source is in one state: holding its EMF, blocked by its diode, or at its current limit. Try the combinations until one agrees with itself. */
    const n = nodes.length, amps = (s, v, w) => w === 1 ? [(s.E - v) / s.R, 1 / s.R] : w === 2 ? [s.Imax, 0] : [0, 0], states = src.map(s => [1, ...(s.diode ? [0] : []), ...(s.Imax ? [2] : [])]);
    const draw = (l, v) => { const vn = nodes[l.n].Vn, lo = .4 * vn; return l.R ? [v / l.R, 1 / l.R] : l.P ? v > lo ? [l.P / v, -l.P / v ** 2] : [l.P * v / lo ** 2, l.P / lo ** 2] : v > .05 * vn ? [l.I, 0] : [l.I * v / (.05 * vn), l.I / (.05 * vn)]; };
    const attempt = w => {
      const mis = V => { const F = new Array(n).fill(0); src.forEach((s, k) => { F[s.n] += amps(s, V[s.n], w[k])[0]; }); loads.forEach(l => { F[l.n] -= draw(l, V[l.n])[0]; }); br.forEach(q => { const i = (V[q.a] - V[q.b]) / Math.max(1e-6, q.R); F[q.a] -= i; F[q.b] += i; }); return F.map((f, i) => f - 1e-9 * V[i]); }, size = F => F.reduce((m, f) => Math.max(m, Math.abs(f)), 0);
      let V = nodes.map(() => Math.max(...src.map(s => s.E))), F = mis(V), it = 0, ok = false;
      for (; it < 80; it++) {
        if (size(F) < 1e-7) { ok = true; break; } const J = nodes.map(() => new Array(n).fill(0)); for (let i = 0; i < n; i++) J[i][i] = 1e-9; src.forEach((s, k) => { J[s.n][s.n] += amps(s, V[s.n], w[k])[1]; }); loads.forEach(l => { J[l.n][l.n] += draw(l, V[l.n])[1]; }); br.forEach(q => { const g = 1 / Math.max(1e-6, q.R); J[q.a][q.a] += g; J[q.b][q.b] += g; J[q.a][q.b] -= g; J[q.b][q.a] -= g; });
        const d = E.solve(J, F); if (!d) break; let k = 1, W, f; for (let h = 0; h < 25; h++) { W = V.map((v, i) => v + k * d[i]); f = mis(W); if (size(f) < size(F) * (1 - .1 * k)) break; k /= 2; } V = W; F = f;
      }
      const Is = src.map((s, k) => amps(s, V[s.n], w[k])[0]), fits = src.every((s, k) => w[k] === 1 ? !(s.diode && Is[k] < -1e-6) && !(s.Imax && Is[k] > s.Imax + 1e-6) : w[k] === 0 ? V[s.n] >= s.E - 1e-6 : V[s.n] <= s.E + 1e-6); return { ok: ok && fits, V, Is, it };
    };
    let combos = [[]]; states.forEach(l => { combos = combos.flatMap(c => l.map(x => [...c, x])); }); let r = { ok: false }; for (const w of combos) { if (!w.includes(1)) continue; const q = attempt(w); if (q.ok) { r = q; break; } } if (!r.ok) return { ok: false };
    const Ib = br.map(q => (r.V[q.a] - r.V[q.b]) / Math.max(1e-6, q.R)); return { ...r, Ib, loss: br.reduce((s, q, k) => s + Ib[k] ** 2 * q.R, 0) };
  };
  // Loads switch on and off by the minute while the battery runs down. d: { nodes, bat, chg, loads: [{n, kind, x, t0, t1}], br, T, chgOff }
  E.dcDuty = d => {
    const out = [], dt = d.T <= 120 ? 1 : d.T / 240, I10 = d.bat ? d.bat.ah / 10 : 1; let q = d.bat ? (d.bat.soc ?? 100) / 100 : 0, fail = null;
    for (let t = 0; t <= d.T + 1e-9; t += dt) {
      const L = d.loads.filter(l => t >= l.t0 && t < l.t1).map(l => l.kind === 'P' ? { n: l.n, P: l.x * 1000 } : l.kind === 'I' ? { n: l.n, I: l.x } : { n: l.n, R: d.nodes[l.n].Vn ** 2 / Math.max(1e-6, l.x * 1000) }), src = [];
      if (d.bat && q > 0) { const b = E.battery(d.bat, q); src.push({ n: d.bat.n, E: b.E, R: b.R, diode: true }); } if (d.chg && t < d.chgOff) src.push({ n: d.chg.n, E: d.chg.V, R: d.chg.V / d.chg.I * .005, Imax: d.chg.I }); if (!src.length) { fail = fail ?? t; break; }
      const r = E.dcFlow(d.nodes, src, L, d.br); if (!r.ok) { fail = fail ?? t; break; } const ib = d.bat && q > 0 ? r.Is[0] : 0; out.push({ t, V: r.V, q, ib, ic: d.chg && t < d.chgOff ? r.Is[r.Is.length - 1] : 0 });
      if (d.bat && ib > 0) q -= ib * (d.bat.chem === 'li' ? 1 : Math.max(1, (ib / I10) ** ((d.bat.pk || 1.15) - 1))) * dt / 60 / d.bat.ah; if (q <= 0 && fail === null && d.bat) fail = t;
    }
    return { out, fail, dt };
  };
  // Fault to the other pole at each node. The battery gives its EMF over its resistance at first, less once it is sustained; the charger is held by its control.
  E.dcFault = d => d.nodes.map((nd, k) => {
    const n = d.nodes.length, solve = (Eb, Rb) => { const A = d.nodes.map(() => Array(n).fill(0)), b = Array(n).fill(0); for (let i = 0; i < n; i++) A[i][i] = 1e-9; d.br.forEach(q => { const g = 1 / Math.max(1e-6, q.R); A[q.a][q.a] += g; A[q.b][q.b] += g; A[q.a][q.b] -= g; A[q.b][q.a] -= g; }); if (d.bat) { A[d.bat.n][d.bat.n] += 1 / Rb; b[d.bat.n] += Eb / Rb; } if (d.chg) b[d.chg.n] += d.chg.I * 1.5; A[k][k] += 1e6; const V = E.solve(A, b); return V ? V[k] * 1e6 / 1000 : 0; }; // kA
    const b = d.bat ? E.battery(d.bat, 1) : { E: 0, R: 1 }, ip = solve(b.E, b.R), ik = solve(.95 * b.E, 1.1 * b.R); return { name: nd.name, ip, ik };
  });

  // ---------- Distance protection ----------
  /* o: { Z1, ang, k0, L, m, Rf, fault, S1, S2, load, pf, kv, flow, z1, z2, z3, t2, t3, shape, rr }. Impedances in primary ohms.
     Remote infeed makes fault resistance look larger: Z = m Z_L + R_f (I_total / I_relay). */
  E.distance = o => {
    const ZL = C.polar(o.Z1 * o.L, o.ang * PI / 180), z = k => C.of(0, o.kv ** 2 / k), Za = z(o.S1), Zb = z(o.S2), m = o.m / 100, d0 = o.flow * PI / 180, Ea = C.polar(1, d0), Eb = C.of(1);
    const seen = (m, Rf) => { const Za1 = C.add(Za, C.scale(ZL, m)), Zb1 = C.add(Zb, C.scale(ZL, 1 - m)), Yt = C.add(C.inv(Za1), C.inv(Zb1)), J = C.add(C.div(Ea, Za1), C.div(Eb, Zb1)), Vf = C.div(J, C.add(Yt, C.of(1 / Math.max(1e-6, Rf)))), Ia = C.div(C.sub(Ea, Vf), Za1), Va = C.sub(Ea, C.mul(Ia, Za)); return { Z: C.div(Va, Ia), I: C.scale(Ia, o.kv / Math.sqrt(3)), Vf }; };
    const inZone = (Z, reach) => { const R = C.polar(reach * C.abs(ZL), o.ang * PI / 180); if (o.shape === 'mho') return C.abs(C.sub(Z, C.scale(R, .5))) <= C.abs(R) / 2; const x = Z.im, line = Z.re - x / Math.tan(o.ang * PI / 180); return x <= R.im && x >= -Math.abs(Z.re) * Math.tan(15 * PI / 180) && line <= o.rr && Z.re >= -Math.max(0, x) * Math.tan(15 * PI / 180); };
    const zone = Z => inZone(Z, o.z1 / 100) ? 1 : inZone(Z, o.z2 / 100) ? 2 : inZone(Z, o.z3 / 100) ? 3 : 0, S = Math.max(1e-6, o.load) / o.pf, Zload = C.polar(o.kv ** 2 / S, Math.acos(o.pf)), f = seen(m, o.Rf), T = [Infinity, .03, o.t2, o.t3];
    const outline = reach => { const R = C.polar(reach * C.abs(ZL), o.ang * PI / 180); if (o.shape === 'mho') return Array.from({ length: 73 }, (_, i) => { const p = C.add(C.scale(R, .5), C.polar(C.abs(R) / 2, i * 5 * PI / 180)); return [p.re, p.im]; }); const t = Math.tan(15 * PI / 180), c = 1 / Math.tan(o.ang * PI / 180), xr = -o.rr * t / (1 + c * t); return [[0, 0], [-R.im * t, R.im], [R.im * c + o.rr, R.im], [o.rr + xr * c, xr], [0, 0]]; };
    const zl = zone(f.Z), rl = zone(Zload), far = (() => { let best = 0; for (let r = 0; r <= 200; r += .5) if (zone(seen(m, r).Z) === 1) best = r; else if (r > 0) break; return best; })(); return { ZL, seen: f.Z, I: C.abs(f.I) , zone: zl, time: T[zl], Zload, loadZone: rl, rmax: far, outline, locus: r => Array.from({ length: 21 }, (_, i) => { const q = seen(i / 20, r).Z; return [q.re, q.im]; }), zone_: zone, sweep: (r) => Array.from({ length: 121 }, (_, i) => [i, T[zone(seen(Math.min(1, i / 100), r).Z)]]) };
  };

  // ---------- Induction motor equivalent circuit ----------
  // Per phase, per unit on input kVA at full load: R1, X1, Xm, core loss, and a rotor whose resistance and reactance shift with slip (deep bars).
  E.imAt = (p, s) => { s = Math.max(1e-5, s); const k = Math.sqrt(s), R2 = p.r2 + (p.r2s - p.r2) * k, X2 = p.x2 + (p.x2s - p.x2) * k, Zr = C.of(R2 / s, X2), Ym = C.of(1 / p.rc, -1 / p.xm), Zp = C.inv(C.add(Ym, C.inv(Zr))), Z = C.add(C.of(p.r1, p.x1), Zp), I = C.inv(Z), Vg = C.mul(I, Zp), I2 = C.div(Vg, Zr), Pg = C.abs(I2) ** 2 * R2 / s; return { I: C.abs(I), pf: I.re / C.abs(I), Pin: I.re, T: Pg, Pout: Pg * (1 - s) }; };
  E.imFit = o => {
    const s = o.slip / 100, eff = o.eff / 100, Pout = o.pf * eff, Tn = Pout / (1 - s), un = x => ({ r1: Math.exp(x[0]), x1: Math.exp(x[1]), xm: Math.exp(x[2]), r2: Math.exp(x[3]), r2s: Math.exp(x[4]), x2: Math.exp(x[5]), x2s: Math.exp(x[6]), rc: Math.exp(x[7]) }), peak = p => { let b = 0; for (let i = 1; i <= 60; i++) b = Math.max(b, E.imAt(p, (i / 60) ** 2).T); return b; };
    const err = x => { const p = un(x), a = E.imAt(p, s), b = E.imAt(p, 1), e = [(a.I - 1) * 4, (a.pf - o.pf) * 6, (a.Pout - Pout) * 6, (a.Pout / a.Pin - eff) * 8, b.I / o.lrc - 1, b.T / Tn / o.tlr - 1, peak(p) / Tn / o.tbd - 1, (b.pf / o.pfst - 1) * .3, Math.max(0, p.x2s / p.x2 - 1) * 3, Math.max(0, p.r2 / p.r2s - 1) * 3, Math.max(0, .3 - p.x2s / p.x2), Math.max(0, .3 - p.x1 / p.x2)]; return e.reduce((t, v) => t + v * v, 0); };
    let best = null; for (const xl of [.06, .1, .14]) { let x = [.02, xl, 3, s, s * 2.5, xl * 1.2, xl * .7, 40].map(Math.log); for (let r = 0; r < 4; r++) { const q = E.minimise(err, x, Array(8).fill(r % 2 ? -.15 : .25), 900); x = q.x; if (!best || q.f < best.f) best = q; } }
    const p = un(best.x), a = E.imAt(p, s), b = E.imAt(p, 1); return { p, Tn, fit: { I: a.I, pf: a.pf, eff: a.Pout / a.Pin, lrc: b.I, tlr: b.T / Tn, tbd: peak(p) / Tn, pfst: b.pf, out: a.Pout / Pout }, zb: o.V ** 2 / (o.kw * 1000 / (o.pf * eff)), err: Math.sqrt(best.f) };
  };
  // Rapid voltage change allowed against how often it repeats, after the medium-voltage planning values of IEC 61000-3-7. n per hour.
  E.flickerLimit = n => n <= 4 / 24 ? 5 : n <= 2 ? 4 : n <= 10 ? 3 : 2;
})(globalThis);

// Cables in troughs and tunnels, crossings, magnetic and electric fields, and screen voltages.
(function (G) {
  const E = G.E, C = E.C, PI = Math.PI, SIG = 5.67e-8;
  const heat = (c, g, I, f, s, bond, form, Tc, Ts) => { const r = E.rac(c, g, Tc, f, s), L = E.lossFactors(c, g, r.R, Ts, f, s, bond, form), Wc = I * I * r.R, l1 = L.l1c + L.l1e, Wd = f ? g.Wd : 0; return { Wc, l1, l2: L.l2, Wd, W: c.cores * (Wc * (1 + l1 + L.l2) + Wd), R: r.R }; };
  const inside = (c, g, h) => { const a = h.Wc + .5 * h.Wd, T1 = a * g.T1; return { T1, all: T1 + (h.Wc * (1 + h.l1) + h.Wd) * c.cores * g.T2 + h.W * g.T3 }; };
  // Free-air surface coefficient, IEC 60287-2-1 constants for cables clear of a wall.
  const airH = (c, form, De) => { const [Z, e, q] = c.cores === 3 ? [.21, 3.94, .6] : form === 'trefoil' ? [.96, 1.25, .2] : [.62, 1.95, .25]; return Z / De ** q + e; };

  // Covered trough: the air in it warms by W / 3p, where p is the part of the perimeter that sheds heat (IEC 60287-2-1).
  E.trough = o => {
    const c = o.cable, g = E.cableBuild(c, o.f || 50), De = g.De / 1000, h = airH(c, o.form, De), n = c.cores === 3 ? 1 : 3, N = n * o.nc, s = o.form === 'flat' ? Math.max(g.De, o.s) : g.De;
    const run = I => { let Tc = 60, Ts = 50, Te = 40, Tair = o.Ta, H; for (let i = 0; i < 200; i++) { H = heat(c, g, I, o.f, s, o.bond, o.form, Math.min(400, Tc), Math.min(400, Ts)); const Wt = H.W * N; Tair = o.Ta + Wt / (3 * o.p); let d = 20; for (let k = 0; k < 40; k++) d = .5 * d + .5 * H.W / (PI * De * h * Math.max(.01, d) ** .25); Te = Tair + d; const x = inside(c, g, H); const nt = Te + x.all; Ts = nt - x.T1; if (Math.abs(nt - Tc) < 1e-4) break; Tc = .5 * Tc + .5 * Math.min(900, nt); } return { Tc, Te, Tair, H, Wt: H.W * N }; };
    const lim = g.tmax, I = E.bisect(x => run(x).Tc - lim, 0, 6000, 40), q = { ...o, p: 1e9 }; return { I, ...run(I), g, open: o.p > 1e8 ? null : E.trough(q).I };
  };
  /* Ventilated tunnel. Heat leaves each cable by convection to the air and radiation to the wall; the wall trades heat with the air and the ground.
     The air is followed from inlet to outlet, so the outlet end governs. */
  E.tunnel = o => {
    const c = o.cable, g = E.cableBuild(c, o.f || 50), De = g.De / 1000, n = c.cores === 3 ? 1 : 3, N = n * o.nc, s = o.form === 'flat' ? Math.max(g.De, o.s) : g.De, D = o.D, A = PI * D * D / 4 - N * PI * De * De / 4, per = PI * D + N * PI * De, Dh = 4 * A / per, u = 2 * (o.depth) / D, T4 = o.rho / (2 * PI) * Math.log(u + Math.sqrt(Math.max(0, u * u - 1)));
    const air = T => { const k = .0242 + 7.2e-5 * T, nu = 1.32e-5 + 9.5e-8 * T, rc = 1.2 * 293 / (273 + T) * 1005; return { k, nu, rc }; }, forced = (T, L) => { const a = air(T), Re = o.v * Dh / a.nu; return Re < 2300 ? 4 * a.k / Dh : .023 * Re ** .8 * .71 ** .4 * a.k / Dh * (1 + (Dh / Math.max(L, Dh)) ** .7); }, still = (dT, L, T) => { const a = air(T), Ra = 9.81 / (273 + T) * Math.max(.05, dT) * L ** 3 / a.nu ** 2 * .71; return (.6 + .387 * Ra ** (1 / 6) / (1 + (.559 / .71) ** (9 / 16)) ** (8 / 27)) ** 2 * a.k / L; };
    const slice = (I, Ta, L) => { // cable, wall and heat balance where the air is at Ta
      let Tc = 70, Ts = 60, Te = 50, Tw = Ta, H, qa = 0; const shield = o.form === 'trefoil' && n === 3 ? .67 : .9, hf = forced(Ta, L);
      for (let i = 0; i < 300; i++) { H = heat(c, g, I, o.f, s, o.bond, o.form, Math.min(400, Tc), Math.min(400, Ts)); const hc = Math.cbrt(hf ** 3 + still(Te - Ta, De, Ta) ** 3), hr = shield * o.eps * SIG * ((Te + 273) ** 2 + (Tw + 273) ** 2) * (Te + Tw + 546), gc = PI * De * hc * (n === 3 && o.form === 'trefoil' ? .8 : 1), gr = PI * De * hr, hw = Math.cbrt(hf ** 3 + (1.3 * Math.max(.01, Math.abs(Tw - Ta)) ** .33) ** 3), gw = PI * D * hw, gg = 1 / T4;
        const nTe = (H.W + gc * Ta + gr * Tw) / (gc + gr); Te = .5 * Te + .5 * Math.min(500, nTe); const nTw = (N * gr * Te + gw * Ta + gg * o.Tg) / (N * gr + gw + gg); Tw = .5 * Tw + .5 * nTw; qa = N * gc * (Te - Ta) + gw * (Tw - Ta); const x = inside(c, g, H), nt = Te + x.all; Ts = Math.min(900, nt) - x.T1; if (Math.abs(nt - Tc) < 1e-4 && Math.abs(nTe - Te) < 1e-4) break; Tc = .5 * Tc + .5 * Math.min(900, nt); }
      return { Tc, Te, Tw, W: H.W * N, qa, qg: (Tw - o.Tg) / T4 };
    };
    const still2 = I => { const f = T => slice(I, T, 1e4).qa; const T = f(o.Tin) <= 0 ? o.Tin : E.bisect(f, o.Tin - 60, 300, 40); return T; }; // no through-flow: air settles where it passes on all it receives
    const run = I => { const out = [], m = 40, dz = o.L / m; if (!(o.v > 0)) { const T = still2(I), r = slice(I, T, 1e4); return [0, o.L].map(z => ({ z, Ta: T, ...r })); } let T = o.Tin; for (let i = 0; i <= m; i++) { const r = slice(I, T, Math.max(1, i * dz)); out.push({ z: i * dz, Ta: T, ...r }); const cap = air(T).rc * o.v * A, r2 = slice(I, T + r.qa * dz / cap / 2, Math.max(1, (i + .5) * dz)); T += r2.qa * dz / cap; if (T > 400) break; } return out; };
    const top = I => Math.max(...run(I).map(r => r.Tc)), I = E.bisect(x => top(x) - g.tmax, 0, 6000, 26), pts = run(I), last = pts[pts.length - 1]; return { I, pts, last, g, T4, flow: o.v * A, Re: o.v * Dh / air(o.Tin).nu, heat: pts.reduce((s, p, i) => i ? s + (p.W + pts[i - 1].W) / 2 * (p.z - pts[i - 1].z) : 0, 0), run };
  };
  /* A cable crossed by other heat sources. Each source is a line at depth y (m), crossing at angle b, giving W per metre.
     The rise along the rated cable falls away from the crossing, and its conductor carries heat sideways. */
  E.crossing = o => {
    const P = E.layout(o.inst), base = E.ampacity(o.inst), p = P[0], S = base.S[0], g = p.g, c = p.c, L = p.y / 1000, rise = z => o.src.reduce((s, q) => { const a = Math.sin(q.b * PI / 180) ** 2 * z * z; return s + o.inst.rho * q.W / (4 * PI) * Math.log(((L + q.y) ** 2 + a) / (Math.max(q.d / 2 + g.De / 2000, Math.abs(L - q.y)) ** 2 + a)); }, 0);
    const kc = c.mat === 'cu' ? 384.6 : 204, TL = 1 / (kc * c.S * 1e-6), m = c.cores, Tt = (S.Tc - o.inst.Ta) / Math.max(1e-6, S.Wc * m), al = E.metal[c.mat].a / (1 + E.metal[c.mat].a * (S.Tc - 20));
    // Conductor temperature change along the cable solves T'' = T_L/T_th (T - rise) on a line, at a current scaled by k.
    const zs = 401, H = 20, dz = H / (zs - 1), solve = k => { const f0 = (S.Tc - o.inst.Ta), Rt = TL / m / Tt, eff = 1 - k * k * al * f0 / 1, a = new Float64Array(zs), b = new Float64Array(zs); const q = Math.max(.05, eff) * Rt * dz * dz; for (let i = 0; i < zs; i++) { const src = Rt * dz * dz * (rise(i * dz) - (1 - k * k) * f0); if (i === 0) { const d = 2 + q; a[0] = 2 / d; b[0] = src / d; } else { const d = 2 + q - a[i - 1]; a[i] = 1 / d; b[i] = (src + b[i - 1]) / d; } } const T = new Float64Array(zs); T[zs - 1] = b[zs - 1] / (1 - a[zs - 1]); for (let i = zs - 2; i >= 0; i--) T[i] = a[i] * T[i + 1] + b[i]; return T; };
    const local = Math.sqrt(Math.max(0, 1 - rise(0) / (S.Tc - o.inst.Ta))), k = solve(0)[0] >= 0 ? 0 : E.bisect(x => solve(x)[0], 0, 1, 40), T1 = solve(1), T2 = solve(k), z = i => i * dz; return { I0: base.I[0], k, I: k * base.I[0], local, rise0: rise(0), Tc: S.Tc, base, pts: Array.from(T1, (t, i) => [z(i), S.Tc + t]), after: Array.from(T2, (t, i) => [z(i), S.Tc + t]), rise: Array.from(T1, (_, i) => [z(i), rise(z(i))]) };
  };

  // Conductors of one circuit about its centre: spacing s in metres.
  E.phasePos = (form, s) => form === 'trefoil' ? [[0, s / Math.sqrt(3)], [-s / 2, -s / (2 * Math.sqrt(3))], [s / 2, -s / (2 * Math.sqrt(3))]] : form === 'vertical' ? [[0, s], [0, 0], [0, -s]] : form === 'split' ? [[0, 0], [s, 0]] : [[-s, 0], [0, 0], [s, 0]];
  // Circuits: { x, y (height above ground, negative when buried), s, form, I, seq: 'ABC', deg }. Returns wires with complex current.
  E.wires = L => L.flatMap((q, k) => E.phasePos(q.form, q.s).map((p, i) => ({ k, x: q.x + p[0], y: q.y + p[1], I: C.polar(q.I, ((q.form === 'split' ? [0, 180][i] : -120 * 'ABC'.indexOf((q.seq || 'ABC')[i])) + (q.deg || 0)) * PI / 180), kv: q.kv || 0, r: (q.r || 15) / 1000 })));
  // RMS magnetic flux density in microtesla. The ground does not affect it.
  E.bField = (W, x, y) => { let X = C.of(0), Y = C.of(0); for (const w of W) { const dx = x - w.x, dy = y - w.y, r2 = Math.max(1e-6, dx * dx + dy * dy); X = C.add(X, C.scale(w.I, -.2 * dy / r2)); Y = C.add(Y, C.scale(w.I, .2 * dx / r2)); } return Math.hypot(C.abs(X), C.abs(Y)); };
  // RMS electric field in kV/m near overhead conductors, by charges and their images in the ground.
  E.eField = W => { const w = W.filter(q => q.y > 0 && q.kv > 0); if (!w.length) return () => 0; const P = w.map((a, i) => w.map((b, j) => i === j ? Math.log(2 * a.y / a.r) : Math.log(Math.hypot(a.x - b.x, a.y + b.y) / Math.hypot(a.x - b.x, a.y - b.y)))), V = w.map(a => C.polar(a.kv / Math.sqrt(3), C.arg(a.I))), Qr = E.solve(P, V.map(v => v.re)), Qi = E.solve(P, V.map(v => v.im)); return (x, y) => { let a = [0, 0, 0, 0]; w.forEach((q, i) => { const dx = x - q.x, r1 = dx * dx + (y - q.y) ** 2, r2 = dx * dx + (y + q.y) ** 2, ex = dx / r1 - dx / r2, ey = (y - q.y) / r1 - (y + q.y) / r2; a[0] += Qr[i] * ex; a[1] += Qi[i] * ex; a[2] += Qr[i] * ey; a[3] += Qi[i] * ey; }); return Math.hypot(...a); }; };

  // Voltage induced along each screen, V per metre, for phase currents Ia, Ib, Ic. d is the mean screen diameter; lengths in mm.
  E.screenEmf = (form, s, d, I, f) => { const p = E.phasePos(form, s), w = 2 * PI * f, cur = [0, -120, 120].map(a => C.polar(I, a * PI / 180)); return p.map((a, i) => { let L = C.of(0); p.forEach((b, j) => { L = C.add(L, C.scale(cur[j], -Math.log(i === j ? d / 2 : Math.hypot(a[0] - b[0], a[1] - b[1])))); }); return C.mul(C.of(0, w * 2e-7), L); }); };
  // Standing voltage and residual current for a bonding scheme. minor: three section lengths in metres.
  E.bonding = o => {
    const g = E.cableBuild(o.cable, o.f), d = g.ds || g.dis, s = o.form === 'trefoil' ? g.De : Math.max(g.De, o.s), e = E.screenEmf(o.form, s, d, o.I, o.f), eF = E.screenEmf(o.form, s, d, o.Isc * 1000, o.f), pk = Math.max(...e.map(C.abs)), pkF = Math.max(...eF.map(C.abs)), Lm = o.scheme === 'cross' ? o.minor : [o.L], one = Math.max(...Lm);
    let Ires = 0; const Rs = g.Rs20 * (1 + E.metal[o.cable.scrMat].a * (o.Ts - 20));
    if (o.scheme === 'cross') { const tot = Lm.reduce((a, b) => a + b, 0), x1 = 2 * PI * o.f * 2e-7 * Math.log((o.form === 'trefoil' ? s : s * 2 ** (1 / 3)) / (d / 2)); Ires = Math.max(...[0, 1, 2].map(k => { const v = Lm.reduce((a, L, m) => C.add(a, C.scale(e[(k + m) % 3], L)), C.of(0)); return C.abs(v) / (Math.hypot(Rs, x1) * tot); })); }
    if (o.scheme === 'both') { const x = 2 * PI * o.f * 2e-7 * Math.log((o.form === 'trefoil' ? s : s * 2 ** (1 / 3)) / (d / 2)); Ires = pk / Math.hypot(Rs, x); }
    const div = o.scheme === 'mid' ? 2 : 1; return { e: e.map(C.abs), pk, V: o.scheme === 'both' ? 0 : pk * one / div, VF: o.scheme === 'both' ? 0 : pkF * one / div, Lmax: o.Vlim / pk * div, Ires, Rs, g, s, loss: 3 * Ires * Ires * Rs };
  };
})(globalThis);

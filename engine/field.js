// Earthing grids, soil, overhead lines, machine stability, storage and generation dispatch.
(function (G) {
  const E = G.E, PI = Math.PI;
  // ---------- IEEE 80 ----------
  E.grid80 = o => {
    const A = o.Lx * o.Ly, nx = o.nx, ny = o.ny, Lc = nx * o.Ly + ny * o.Lx, Lp = 2 * (o.Lx + o.Ly), D = (o.Lx / (nx - 1) + o.Ly / (ny - 1)) / 2, LR = o.nr * o.Lr, LT = Lc + LR, h = o.h, d = o.d / 1000, r = o.rho;
    const Cs = o.hs > 0 ? 1 - .09 * (1 - r / o.rhos) / (2 * o.hs + .09) : 1, rs = o.hs > 0 ? o.rhos : r, kb = o.kg === 50 ? .116 : .157, Et = (1000 + 1.5 * Cs * rs) * kb / Math.sqrt(o.ts), Es = (1000 + 6 * Cs * rs) * kb / Math.sqrt(o.ts);
    const Rg = r * (1 / LT + 1 / Math.sqrt(20 * A) * (1 + 1 / (1 + h * Math.sqrt(20 / A)))), IG = o.If * 1000 * o.Sf * o.Df, GPR = IG * Rg;
    const na = 2 * Lc / Lp, nb = Math.sqrt(Lp / (4 * Math.sqrt(A))), n = na * nb, Kii = o.nr > 0 && o.perim ? 1 : 1 / Math.pow(2 * n, 2 / n), Kh = Math.sqrt(1 + h), Ki = .644 + .148 * n;
    const Km = 1 / (2 * PI) * (Math.log(D * D / (16 * h * d) + (D + 2 * h) ** 2 / (8 * D * d) - h / (4 * d)) + Kii / Kh * Math.log(8 / (PI * (2 * n - 1))));
    const LM = o.nr > 0 && o.perim ? Lc + (1.55 + 1.22 * o.Lr / Math.hypot(o.Lx, o.Ly)) * LR : Lc + LR, Em = r * Km * Ki * IG / LM, Ks = 1 / PI * (1 / (2 * h) + 1 / (D + h) + 1 / D * (1 - Math.pow(.5, n - 2))), LS = .75 * Lc + .85 * LR, Esg = r * Ks * Ki * IG / LS;
    const kf = { 'Annealed copper': 7, 'Hard-drawn copper': 7.06, 'Copper-clad steel 40%': 10.45, 'Galvanised steel': 28.96 }[o.mat] || 7.06, area = o.If * o.Df * kf * Math.sqrt(o.tc) * .5067;
    return { A, Lc, Lp, D, LR, LT, Cs, Et, Es, Rg, IG, GPR, n, Kii, Kh, Ki, Km, LM, Em, Ks, LS, Esg, kf, area, ok: GPR < Et || (Em < Et && Esg < Es) };
  };
  // Surface potential from a boundary-element model in uniform soil: every segment leaks the current that makes the grid equipotential.
  E.gridBEM = o => {
    const seg = [], r = o.d / 2000, step = Math.max(o.Lx, o.Ly) / (Math.max(o.nx, o.ny) - 1), k = Math.max(1, Math.round(220 / (2 * o.nx * o.ny)));
    const add = (x1, y1, z1, x2, y2, z2, m, rad) => { for (let i = 0; i < m; i++) { const f = i / m, g = (i + 1) / m; seg.push({ a: [x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, z1 + (z2 - z1) * f], b: [x1 + (x2 - x1) * g, y1 + (y2 - y1) * g, z1 + (z2 - z1) * g], r: rad }); } };
    for (let i = 0; i < o.nx; i++) { const x = o.Lx * i / (o.nx - 1); for (let j = 0; j < o.ny - 1; j++) add(x, o.Ly * j / (o.ny - 1), o.h, x, o.Ly * (j + 1) / (o.ny - 1), o.h, k, r); }
    for (let j = 0; j < o.ny; j++) { const y = o.Ly * j / (o.ny - 1); for (let i = 0; i < o.nx - 1; i++) add(o.Lx * i / (o.nx - 1), y, o.h, o.Lx * (i + 1) / (o.nx - 1), y, o.h, k, r); }
    const rods = []; if (o.nr) { const per = []; for (let i = 0; i < o.nx; i++) per.push([o.Lx * i / (o.nx - 1), 0]); for (let j = 1; j < o.ny; j++) per.push([o.Lx, o.Ly * j / (o.ny - 1)]); for (let i = o.nx - 2; i >= 0; i--) per.push([o.Lx * i / (o.nx - 1), o.Ly]); for (let j = o.ny - 2; j > 0; j--) per.push([0, o.Ly * j / (o.ny - 1)]); for (let q = 0; q < o.nr; q++) rods.push(o.perim ? per[Math.round(q * per.length / o.nr) % per.length] : [o.Lx * ((q * .618) % 1), o.Ly * ((q + .5) / o.nr)]); rods.forEach(p => add(p[0], p[1], o.h, p[0], p[1], o.h + o.Lr, 2, .008)); }
    const line = (p, s, z) => { const A = [s.a[0], s.a[1], z * s.a[2]], B = [s.b[0], s.b[1], z * s.b[2]], L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), ra = Math.max(s.r, Math.hypot(p[0] - A[0], p[1] - A[1], p[2] - A[2])), rb = Math.max(s.r, Math.hypot(p[0] - B[0], p[1] - B[1], p[2] - B[2])), q = Math.max(1e-9, ra + rb - L); return Math.log((ra + rb + L) / q) / L; };
    const mid = s => [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2, (s.a[2] + s.b[2]) / 2], N = seg.length, K = o.rho / (4 * PI), Mx = seg.map((s, i) => { const p = mid(s); return seg.map((q, j) => { const pp = i === j ? [p[0] + (s.a[2] !== s.b[2] ? s.r : 0), p[1], p[2] + (s.a[2] === s.b[2] ? s.r : 0)] : p; return K * (line(pp, q, 1) + line(pp, q, -1)); }); });
    const I = E.solve(Mx, new Array(N).fill(1)), tot = I.reduce((a, b) => a + b, 0), Rg = 1 / tot;
    return { Rg, rods, N, v: (x, y) => { let s = 0; for (let j = 0; j < N; j++) s += I[j] * 2 * line([x, y, 0], seg[j], 1); return K * s; } }; // per unit of GPR
  };
  E.wenner = (r1, r2, h, a) => { const k = (r2 - r1) / (r2 + r1); let s = 0; for (let n = 1; n < 400; n++) { const t = k ** n * (1 / Math.sqrt(1 + (2 * n * h / a) ** 2) - 1 / Math.sqrt(4 + (2 * n * h / a) ** 2)); s += t; if (Math.abs(t) < 1e-7) break; } return r1 * (1 + 4 * s); };
  E.soilFit = pts => { const f = x => pts.reduce((s, p) => s + (Math.log(E.wenner(Math.exp(x[0]), Math.exp(x[1]), Math.exp(x[2]), p[0]) / p[1])) ** 2, 0); let b = null; const a = pts[0][1], z = pts[pts.length - 1][1]; for (const h of [.7, 2, 5]) { const r = E.minimise(f, [Math.log(a), Math.log(z), Math.log(h)], [.3, .3, .4], 220); if (!b || r.f < b.f) b = r; } return { r1: Math.exp(b.x[0]), r2: Math.exp(b.x[1]), h: Math.exp(b.x[2]), rms: Math.sqrt(b.f / pts.length) * 100, uni: pts.reduce((s, p) => s + p[1], 0) / pts.length }; };

  // ---------- Overhead lines ----------
  E.conductors = { // diameter mm, GMR mm, R25 and R75 ohm/km, breaking load kN, mass kg/m, area mm2, modulus GPa, expansion 1e-6
    'Drake 795 ACSR': [28.14, 11.37, .07284, .08689, 140, 1.628, 468.6, 80, 19.3], 'Hawk 477 ACSR': [21.8, 8.8, .1219, .1457, 86.7, .976, 281, 80, 19.3], 'Linnet 336 ACSR': [18.3, 7.44, .1728, .2065, 62.7, .689, 198, 80, 19.3], 'Cardinal 954 ACSR': [30.4, 12.3, .0612, .0732, 150, 1.829, 546, 70, 19.4], 'Bluejay 1113 ACSR': [31.98, 12.7, .0525, .0628, 132, 1.868, 603, 64, 20.7],
  };
  E.line = o => {
    const c = E.conductors[o.cond], f = o.f, w = 2 * PI * f, P = [[o.xa, o.ya], [o.xb, o.yb], [o.xc, o.yc]], d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), GMD = Math.cbrt(d(P[0], P[1]) * d(P[1], P[2]) * d(P[0], P[2])), n = o.nb, s = o.sb, bun = r => n === 1 ? r : n === 2 ? Math.sqrt(r * s) : n === 3 ? Math.cbrt(r * s * s) : 1.0905 * Math.pow(r * s ** 3, .25), rl = bun(c[1] / 1000), rc = bun(c[0] / 2000);
    const R = c[3] / n, X = w * 2e-7 * Math.log(GMD / rl) * 1000, B = w * 2 * PI * 8.854e-12 / Math.log(GMD / rc) * 1000, De = 658.9 * Math.sqrt(o.rho / f), Re = 9.869e-7 * f * 1000, GMR3 = Math.cbrt(rl * GMD * GMD), R0 = R + 3 * Re, X0 = 3 * w * 2e-7 * Math.log(De / GMR3) * 1000;
    const C = E.C, z = C.of(R, X), y = C.of(0, B), sq = a => { const m = Math.sqrt(C.abs(a)), t = C.arg(a) / 2; return C.polar(m, t); }, g = sq(C.mul(z, y)), Zc = sq(C.div(z, y)), gl = C.scale(g, o.L), ch = C.of(Math.cosh(gl.re) * Math.cos(gl.im), Math.sinh(gl.re) * Math.sin(gl.im)), shh = C.of(Math.sinh(gl.re) * Math.cos(gl.im), Math.cosh(gl.re) * Math.sin(gl.im)), A = ch, Bb = C.mul(Zc, shh), Cc = C.div(shh, Zc);
    const Vr = C.of(o.kv * 1000 / Math.sqrt(3)), S = o.P * 1e6 / 3, Ir = C.polar(S / o.pf / Vr.re, -Math.acos(o.pf)), Vs = C.add(C.mul(A, Vr), C.mul(Bb, Ir)), Is = C.add(C.mul(Cc, Vr), C.mul(A, Ir)), Ps = 3 * C.mul(Vs, C.conj(Is)).re / 1e6, reg = (C.abs(Vs) / C.abs(A) - Vr.re) / Vr.re * 100;
    return { GMD, rl, rc, R, X, B, R0, X0, De, Zc: C.abs(Zc), SIL: o.kv ** 2 / C.abs(Zc), Vs: C.abs(Vs) * Math.sqrt(3) / 1000, Is: C.abs(Is), Ps, eff: o.P / Ps * 100, reg, delta: C.arg(Vs) * 180 / PI, A, Bb, chg: B * o.L * Vr.re, Ir: C.abs(Ir) };
  };
  // IEEE 738 steady state heat balance.
  E.ieee738 = o => {
    const D = o.D / 1000, Ts = o.Tc, Ta = o.Ta, Tf = (Ts + Ta) / 2, mu = 1.458e-6 * (Tf + 273) ** 1.5 / (Tf + 383.4), rho = (1.293 - 1.525e-4 * o.H + 6.379e-9 * o.H ** 2) / (1 + .00367 * Tf), kf = .02424 + 7.477e-5 * Tf - 4.407e-9 * Tf * Tf, Re = D * rho * o.V / mu, ph = o.ang * PI / 180, Ka = 1.194 - Math.cos(ph) + .194 * Math.cos(2 * ph) + .368 * Math.sin(2 * ph);
    const q1 = Ka * (1.01 + 1.35 * Re ** .52) * kf * (Ts - Ta), q2 = Ka * .754 * Re ** .6 * kf * (Ts - Ta), qn = 3.645 * Math.sqrt(rho) * D ** .75 * Math.max(0, Ts - Ta) ** 1.25, qc = Math.max(q1, q2, qn), qr = 17.8 * D * o.eps * (((Ts + 273) / 100) ** 4 - ((Ta + 273) / 100) ** 4);
    const w = (o.hour - 12) * 15 * PI / 180, L = o.lat * PI / 180, dl = 23.46 * Math.sin((284 + o.day) / 365 * 2 * PI) * PI / 180, Hc = Math.asin(Math.max(-1, Math.min(1, Math.cos(L) * Math.cos(dl) * Math.cos(w) + Math.sin(L) * Math.sin(dl)))) * 180 / PI, h = Math.max(0, Hc);
    const Q = h > 0 ? -42.2391 + 63.8044 * h - 1.922 * h ** 2 + 3.46921e-2 * h ** 3 - 3.61118e-4 * h ** 4 + 1.94318e-6 * h ** 5 - 4.07608e-9 * h ** 6 : 0, Kal = 1 + 1.148e-4 * o.H - 1.108e-8 * o.H ** 2, chi = Math.sin(w) / (Math.sin(L) * Math.cos(w) - Math.cos(L) * Math.tan(dl)), C = (w < 0 ? (chi >= 0 ? 0 : 180) : (chi >= 0 ? 180 : 360)), Zc = C + Math.atan(chi) * 180 / PI, th = Math.acos(Math.max(-1, Math.min(1, Math.cos(h * PI / 180) * Math.cos((Zc - o.az) * PI / 180)))), qs = o.sun ? o.alpha * Math.max(0, Q) * Kal * Math.sin(th) * D : 0;
    const R = (o.R25 + (o.R75 - o.R25) * (Ts - 25) / 50) / 1000, net = qc + qr - qs; return { qc, qr, qs, R, I: net > 0 ? Math.sqrt(net / R) : 0, Re, Hc, Q: Q * Kal, th: th * 180 / PI, natural: qc === qn };
  };
  // Sag and tension by the parabolic change-of-state equation.
  E.sag = o => {
    const g = 9.81, w0 = o.m * g, S = o.S, AE = o.A * o.Em * 1e3, wi = PI * 912 * g * o.ice * (o.ice + o.D) * 1e-6, ww = o.wind * (o.D + 2 * o.ice) * 1e-3, w1 = Math.hypot(w0 + wi, ww), T0 = o.T0 * 1000;
    const solve = (T, w) => { const k = AE * (w0 * S / T0) ** 2 / 24 - T0 + AE * o.al * 1e-6 * (T - o.t0), c = AE * (w * S) ** 2 / 24; return E.bisect(H => H * H * (H + k) - c, 1, 1e6, 80); };
    const at = (T, w) => { const H = solve(T, w); return { H, sag: w * S * S / (8 * H), L: S * (1 + (w * S / H) ** 2 / 24) }; }; return { w0, wi, ww, w1, at, base: at(o.t0, w0) };
  };

  // ---------- Single machine to an infinite bus ----------
  E.smib = o => {
    const f = o.f, M = o.H / (PI * f), X1 = o.Xd + o.Xt + o.Xl / 2, X3 = o.Xd + o.Xt + o.Xl, a = o.Xd + o.Xt, b = o.Xl, rf = o.Zf; const Pm = o.P, V = o.V, Q = 0;
    const th = Math.asin(Math.min(1, Pm * (o.Xt + o.Xl / 2) / (o.Vt * V))), Ire = (o.Vt * Math.cos(th) - V), Iim = o.Vt * Math.sin(th), X = o.Xt + o.Xl / 2, I = { re: Iim / X, im: -Ire / X }, Er = o.Vt * Math.cos(th) - o.Xd * I.im, Ei = o.Vt * Math.sin(th) + o.Xd * I.re, Em = Math.hypot(Er, Ei), d0 = Math.atan2(Ei, Er);
    // Fault at the sending end (k = 0) or part way along one of two parallel circuits.
    const k = Math.max(1e-6, o.where), Xa = k * b, Xb = (1 - k) * b, sum = b + Xa + Xb, x1 = b * Xa / sum, x2 = b * Xb / sum, x3 = Xa * Xb / sum + rf, X2 = a + x1 + x2 + (a + x1) * x2 / x3, P1 = Em * V / X1, P2 = Em * V / X2, P3 = Em * V / X3, dm = Pm < P3 ? PI - Math.asin(Pm / P3) : null;
    const sim = (tc, T = 3) => { let d = d0, w = 0, t = 0; const out = [], dt = .002, D = o.D || 0; let st = true; while (t < T) { out.push([t, d * 180 / PI]); const ac = (d, w, t) => (Pm - (t < tc ? P2 : P3) * Math.sin(d) - D * w / (2 * PI * f)) / M, k1 = ac(d, w, t), k2 = ac(d + w * dt / 2, w + k1 * dt / 2, t), k3 = ac(d + w * dt / 2, w + k2 * dt / 2, t), k4 = ac(d + w * dt, w + k3 * dt, t + dt); d += w * dt + (k1 + k2 + k3) * dt * dt / 6; w += (k1 + 2 * k2 + 2 * k3 + k4) * dt / 6; t += dt; if (d > 3.8) { st = false; out.push([t, d * 180 / PI]); break; } } return { out, st }; };
    let dcr = null, tcr = null; if (dm) { const c = (Pm * (dm - d0) + P3 * Math.cos(dm) - P2 * Math.cos(d0)) / (P3 - P2); if (c >= -1 && c <= 1) { dcr = Math.acos(c); tcr = E.bisect(t => { const r = simT(t); return r - dcr; }, 0, 5, 40); } else if (c < -1) tcr = Infinity; }
    function simT(T) { let d = d0, w = 0; const n = 400, dt = T / n; for (let i = 0; i < n; i++) { const g = x => (Pm - P2 * Math.sin(x)) / M, k1 = g(d), k2 = g(d + w * dt / 2), k3 = g(d + w * dt / 2 + k1 * dt * dt / 4), k4 = g(d + w * dt + k2 * dt * dt / 2); d += w * dt + (k1 + k2 + k3) * dt * dt / 6; w += (k1 + 2 * k2 + 2 * k3 + k4) * dt / 6; } return d; }
    return { Em, d0, P1, P2, P3, X1, X2, X3, dm, dcr, tcr, sim };
  };
  // Lambda dispatch for quadratic cost units [a,b,c,min,max].
  E.dispatch = (U, D) => { const p = l => U.map(u => Math.min(u[4], Math.max(u[3], (l - u[1]) / (2 * u[2])))), lo = U.reduce((s, u) => s + u[3], 0), hi = U.reduce((s, u) => s + u[4], 0); if (D < lo || D > hi) return null; const l = E.bisect(l => p(l).reduce((a, b) => a + b, 0) - D, -1000, 10000, 80), P = p(l); return { l, P, cost: P.reduce((s, x, i) => s + U[i][0] + U[i][1] * x + U[i][2] * x * x, 0) }; };
  // Transformer inrush: single-phase saturating core, trapezoidal in flux.
  E.inrush = o => { const w = 2 * PI * o.f, out = []; let phi = o.res; const dt = 1 / (o.f * 400), Lair = o.xair, a0 = o.ang * PI / 180, r = o.r; let i = 0, pk = 0; for (let t = 0; t < o.cyc / o.f; t += dt) { const v = Math.sin(w * t + a0) - r * i; phi += w * v * dt; i = Math.abs(phi) <= o.sat ? phi * .002 : Math.sign(phi) * ((Math.abs(phi) - o.sat) / Lair + .002 * o.sat); out.push([t, i, phi]); pk = Math.max(pk, Math.abs(i)); } return { out, pk }; };
})(globalThis);

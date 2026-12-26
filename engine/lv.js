// Low-voltage circuit design: current rating, voltage drop, fault loop, withstand, demand, conduit, pulling, power factor.
(function (G) {
  const E = G.E;
  /* Current ratings are smooth curves, ln I = a + b ln S + c (ln S)^2, fitted for copper to typical values for each IEC 60364-5-52
     reference method at 30 °C air or 20 °C ground (2.5 K.m/W). They are for learning: a real design reads the standard's own table. */
  const FIT = {}; E.lvFit = FIT;
  const pts = { // anchor sizes 1.5, 6, 25, 95, 300 mm² -> amps
    'PVC2': { A1: [14.5, 34, 80, 182, 367], A2: [14, 32, 75, 167, 334], B1: [17.5, 41, 101, 232, 458], B2: [16.5, 38, 90, 201, 394], C: [19.5, 46, 112, 258, 530], D: [22, 47, 104, 216, 401], E: [22, 51, 119, 282, 593], F: [null, null, 131, 314, 679] },
    'PVC3': { A1: [13.5, 31, 73, 164, 328], A2: [13, 29, 68, 150, 298], B1: [15.5, 36, 89, 207, 394], B2: [15, 34, 80, 179, 339], C: [17.5, 41, 96, 223, 464], D: [18, 39, 86, 179, 332], E: [18.5, 43, 101, 238, 497], F: [null, null, 110, 264, 561] },
    'XLPE2': { A1: [19, 45, 106, 241, 486], A2: [18.5, 42, 99, 220, 442], B1: [23, 54, 133, 306, 603], B2: [22, 51, 119, 265, 532], C: [24, 58, 138, 328, 693], D: [26, 55, 122, 252, 468], E: [26, 63, 149, 352, 741], F: [null, null, 161, 389, 833] },
    'XLPE3': { A1: [17, 40, 95, 216, 435], A2: [16.5, 38, 89, 197, 396], B1: [20, 48, 117, 269, 514], B2: [19.5, 44, 105, 233, 455], C: [22, 52, 119, 278, 576], D: [22, 46, 101, 210, 390], E: [23, 54, 127, 298, 621], F: [null, null, 135, 328, 703] },
  }, AS = [1.5, 6, 25, 95, 300];
  for (const k in pts) { FIT[k] = {}; for (const m in pts[k]) { const X = [], Y = []; pts[k][m].forEach((v, i) => { if (v) { const l = Math.log(AS[i]); X.push([1, l, l * l]); Y.push(Math.log(v)); } }); const A = [0, 1, 2].map(i => [0, 1, 2].map(j => X.reduce((s, r) => s + r[i] * r[j], 0))), b = [0, 1, 2].map(i => X.reduce((s, r, q) => s + r[i] * Y[q], 0)); FIT[k][m] = E.solve(A, b); } }
  E.lvMethods = { A1: 'A1: conduit in an insulated wall, single cores', A2: 'A2: conduit in an insulated wall, multicore', B1: 'B1: conduit on a wall, single cores', B2: 'B2: conduit on a wall, multicore', C: 'C: clipped to a wall', D: 'D: buried in the ground', E: 'E: multicore on perforated tray or in free air', F: 'F: single cores touching on tray (25 mm² and up)' };
  E.lvBase = (S, mat, ins, ph3, m) => { if (m === 'F' && S < 25) return 0; if (mat === 'al' && S < 16) return 0; const [a, b, c] = FIT[(ins === 'PVC' ? 'PVC' : 'XLPE') + (ph3 ? 3 : 2)][m], l = Math.log(S); return Math.exp(a + b * l + c * l * l) * (mat === 'al' ? .775 : 1); };
  E.group = (n, m) => { const b = [1, .8, .7, .65, .6, .57, .54, .52, .5], c = [1, .85, .79, .75, .73, .72, .72, .71, .7], e = [1, .88, .82, .77, .75, .73, .73, .72, .72], d = [1, .75, .65, .6, .55, .5, .48, .46, .44], T = m === 'C' ? c : m === 'E' || m === 'F' ? e : m === 'D' ? d : b; return n <= 9 ? T[n - 1] : Math.max(.38, T[8] * Math.sqrt(9 / n)); };
  E.lvStd = {
    'IEC 60364': { Ta: 30, Tg: 20, rs: 2.5, vd: 5, V: 400, t: .4, note: 'Drop limit 3% for lighting and 5% for other uses (informative).' },
    'BS 7671': { Ta: 30, Tg: 20, rs: 2.5, vd: 5, V: 400, t: .4, note: 'Drop limit 3% for lighting and 5% for other uses from a public supply.' },
    'AS/NZS 3000 and 3008': { Ta: 40, Tg: 25, rs: 1.2, vd: 5, V: 400, t: .4, note: 'Reference 40 °C air and 25 °C ground. Drop limit 5% from the point of supply.' },
  };
  E.kSC = (mat, ins) => ins === 'PVC' ? (mat === 'cu' ? 115 : 76) : (mat === 'cu' ? 143 : 94);
  E.lvX = S => S <= 4 ? .1 : S <= 16 ? .09 : S <= 50 ? .083 : .08;
  E.breakers = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600];
  E.peSize = S => S <= 16 ? S : S <= 35 ? 16 : E.sizes.find(x => x >= S / 2);
  // Check one size (n in parallel). o: see the LV sizing tool.
  E.lvCheck = (o, S, n) => {
    const ph3 = o.ph === 3, tm = o.ins === 'PVC' ? 70 : 90, buried = o.method === 'D', Tref = buried ? 20 : 30, kT = Math.sqrt(Math.max(0, tm - o.Ta) / (tm - Tref)), kG = E.group(o.group * n, o.method), kS = buried ? Math.pow(2.5 / o.rs, .32) : 1;
    let kH = 1, Ib = o.Ib, In = o.In, Id = In; if (ph3 && o.h3 > 15) { if (o.h3 <= 33) kH = .86; else { kH = .86; Id = Math.max(In, 3 * o.h3 / 100 * Ib); } if (o.h3 > 45) kH = 1; }
    const I0 = E.lvBase(S, o.mat, o.ins, ph3, o.method), Iz = I0 * kT * kG * kS * kH * n, i2 = o.dev === 'gG fuse' ? 1.6 : 1.45;
    const T = Math.min(tm, o.Ta + (Ib / Math.max(1, Iz)) ** 2 * (tm - o.Ta)), R20 = (E.R20[o.mat][S] || 99), al = E.metal[o.mat].a, R = R20 * (1 + al * (T - 20)), X = E.lvX(S), sin = Math.sqrt(1 - o.pf * o.pf), L = o.L / 1000, b = o.ph === 3 ? 1 : 2, Uref = ph3 ? o.V / Math.sqrt(3) : o.V;
    const dv = b * Ib * (R * o.pf + (o.rise ? -1 : 1) * X * sin) * L / n, vd = dv / Uref * 100;
    const Spe = o.Spe || E.peSize(S), Rf = 1 + al * ((tm + 20) / 2 + 20 - 20), R1 = R20 * L / n * Rf, R2 = (E.R20[o.mat][Spe] || R20) * L / n * Rf, U0 = ph3 ? o.V / Math.sqrt(3) : o.V, Xl = 2 * X * L / n, Ze = o.Ze, Zs = Math.hypot(R1 + R2 + Ze * .8, Xl + Ze * .6), If = .95 * U0 / Zs;
    const mult = { 'MCB type B': 5, 'MCB type C': 10, 'MCB type D': 20 }[o.dev]; const Ia = mult ? mult * In : fuseI(In, o.tdis), Zmax = .95 * U0 / Ia, ok4 = o.rcd ? Zs <= 50 / (o.idn / 1000) : Zs <= Zmax;
    const k = E.kSC(o.mat, o.ins), Icw = k * S * n / Math.sqrt(o.tsc) / 1000, Smin = o.Ik * 1000 * Math.sqrt(o.tsc) / k, tpe = E.devTime(devOf(o), If)[1], IpeOk = k * Spe * n / Math.sqrt(Math.max(.01, Math.min(5, tpe))) >= If;
    const Lmax = o.vd / Math.max(1e-9, vd) * o.L;
    return { S, n, I0, kT, kG, kS, kH, Iz, Id, i2ok: i2 * In <= 1.45 * Iz + 1e-9, okI: Iz >= Id && 1.45 * Iz + 1e-9 >= i2 * In, T, R, X, dv, vd, okV: vd <= o.vd, Spe, R1, R2, Zs, If, Ia, Zmax, okZ: ok4, k, Icw, Smin, okS: Icw >= o.Ik, tpe, IpeOk, Lmax, tm, U0 };
  };
  const devOf = o => o.dev === 'gG fuse' ? { kind: 'fuse', in: o.In } : { kind: 'mcb', type: o.dev.slice(-1), in: o.In };
  const fuseI = (In, t) => E.bisect(I => t - E.devTime({ kind: 'fuse', in: In }, I)[1], In * 1.7, In * 30);
  E.lvSize = o => {
    const all = E.sizes.filter(s => s <= 630 && E.R20[o.mat][s]), pass = c => c.okI && c.okV && c.okZ && c.okS && c.IpeOk;
    if (o.S) { const c = E.lvCheck(o, o.S, o.n || 1); return { best: c, rows: [c], ok: pass(c), why: null }; }
    const max = o.In > 250 ? 6 : 1;
    for (let n = 1; n <= max; n++) { const rows = all.filter(s => n === 1 || s >= 50).map(s => E.lvCheck(o, s, n)), first = f => { const r = rows.find(f); return r ? r.S : null; }, best = rows.find(pass); if (best || n === max) return { best: best || rows[rows.length - 1], ok: !!best, rows, why: { 'Current rating': first(r => r.okI), 'Voltage drop': first(r => r.okV), 'Fault loop': first(r => r.okZ), 'Short circuit': first(r => r.okS), 'Earth conductor': first(r => r.IpeOk) } }; }
  };
  E.demand = rows => { const ph = [0, 0, 0]; let P = 0, Q = 0, con = 0; rows.forEach(r => { const p = r.qty * r.kw * r.div / 100, q = p * Math.tan(Math.acos(Math.min(1, r.pf))); con += r.qty * r.kw; P += p; Q += q; const s = p / r.pf; if (r.ph === '3') ph.forEach((_, i) => ph[i] += s / 3); else if (r.ph === 'auto') ph[ph.indexOf(Math.min(...ph))] += s; else ph['ABC'.indexOf(r.ph)] += s; }); return { P, Q, S: Math.hypot(P, Q), con, ph }; };
  E.conduits = { 16: 13, 20: 16.9, 25: 21.4, 32: 27.8, 40: 35.4, 50: 44.3, 63: 56.5, 80: 72, 100: 91, 125: 115, 150: 140 };
  // Pulling tension along a route of straight and bend sections. w kg/m, mu friction, wc weight correction.
  E.pull = (segs, w, mu, wc, T0, D, n) => { let T = T0, out = [], swp = 0; const g = 9.81; for (const s of segs) { let sw = 0; if (s.kind === 'bend') { const a = s.a * Math.PI / 180; T = T * Math.exp(wc * mu * a); sw = (n === 3 ? wc / 2 : 1) * T / s.R; } else { const th = Math.asin(Math.max(-1, Math.min(1, (s.slope || 0) / 100))); T = Math.max(0, T + w * g * s.L * (wc * mu * Math.cos(th) + Math.sin(th))); } swp = Math.max(swp, sw); out.push({ T, sw }); } return { out, T, swp }; };
})(globalThis);

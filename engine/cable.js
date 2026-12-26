// Cable thermal rating after IEC 60287 (steady state), IEC 60853 (transient, cyclic) and IEC 60949 (short circuit).
(function (G) {
  const E = G.E, PI = Math.PI;
  // IEC 60228 class 2 maximum DC resistance at 20 °C in ohm/km, and typical compacted conductor diameters in mm.
  E.R20 = {
    cu: { 1.5: 12.1, 2.5: 7.41, 4: 4.61, 6: 3.08, 10: 1.83, 16: 1.15, 25: .727, 35: .524, 50: .387, 70: .268, 95: .193, 120: .153, 150: .124, 185: .0991, 240: .0754, 300: .0601, 400: .047, 500: .0366, 630: .0283, 800: .0221, 1000: .0176, 1200: .0151, 1400: .0129, 1600: .0113, 2000: .009 },
    al: { 16: 1.91, 25: 1.2, 35: .868, 50: .641, 70: .443, 95: .32, 120: .253, 150: .206, 185: .164, 240: .125, 300: .1, 400: .0778, 500: .0605, 630: .0469, 800: .0367, 1000: .0291, 1200: .0247, 1400: .0212, 1600: .0186, 2000: .0149 },
  };
  E.dcTyp = { 1.5: 1.6, 2.5: 2, 4: 2.6, 6: 3.1, 10: 4.1, 16: 4.8, 25: 6, 35: 7, 50: 8.2, 70: 9.9, 95: 11.6, 120: 13.1, 150: 14.4, 185: 16.2, 240: 18.6, 300: 20.8, 400: 23.6, 500: 26.6, 630: 30.3, 800: 34.7, 1000: 38.2, 1200: 43, 1400: 46, 1600: 49, 2000: 55 };
  E.sizes = Object.keys(E.dcTyp).map(Number).sort((a, b) => a - b);
  E.metal = { // resistivity at 20 °C (ohm m), temperature coefficient, IEC 60949 K and beta, volumetric heat (J/m3 K)
    cu: { rho: 1.7241e-8, a: 3.93e-3, K: 226, b: 234.5, c: 3.45e6, name: 'Copper' }, al: { rho: 2.8264e-8, a: 4.03e-3, K: 148, b: 228, c: 2.5e6, name: 'Aluminium' },
    lead: { rho: 21.4e-8, a: 4.0e-3, K: 41, b: 230, c: 1.45e6, name: 'Lead alloy' }, steel: { rho: 13.8e-8, a: 4.5e-3, K: 78, b: 202, c: 3.8e6, name: 'Steel' },
  };
  E.insul = { // max temperature, short-circuit temperature, thermal resistivity, permittivity, tan delta, heat capacity
    XLPE: { t: 90, tsc: 250, rho: 3.5, e: 2.5, tan: .004, c: 2.4e6, X: { cu: .41, al: .57 }, Y: { cu: .12, al: .16 } },
    'XLPE (HV, unfilled)': { t: 90, tsc: 250, rho: 3.5, e: 2.5, tan: .001, c: 2.4e6, X: { cu: .41, al: .57 }, Y: { cu: .12, al: .16 } },
    EPR: { t: 90, tsc: 250, rho: 3.5, e: 3, tan: .02, c: 2e6, X: { cu: .38, al: .52 }, Y: { cu: .1, al: .14 } },
    PVC: { t: 70, tsc: 160, rho: 5, e: 8, tan: .1, c: 1.7e6, X: { cu: .29, al: .4 }, Y: { cu: .06, al: .08 } },
    'Oil-paper': { t: 85, tsc: 250, rho: 5, e: 3.6, tan: .0035, c: 2e6, X: { cu: .45, al: .62 }, Y: { cu: .14, al: .2 } },
  };
  E.jacket = { PE: { rho: 3.5, c: 2.4e6 }, PVC: { rho: 5, c: 1.7e6 }, LSZH: { rho: 5, c: 1.8e6 } };
  E.ductTypes = { 'Plastic duct': [1.87, .312, .0037, 6], 'Fibre duct in concrete': [5.2, .91, .01, 4.8], 'Fibre-cement duct in concrete': [5.2, 1.1, .011, 2], 'Steel conduit': [5.2, 1.4, .011, 0] };

  E.cableDefaults = { name: '19/33 kV 1 × 400 Cu XLPE', cores: 1, S: 400, mat: 'cu', ks: 1, kp: 1, dc: 23.6, kvLL: 33, ins: 'XLPE', tcs: .8, ti: 8, tis: .8, scr: 'wires', scrMat: 'cu', scrA: 35, tsh: 2, arm: 'none', nArm: 50, dArm: 2.5, tbed: 1.5, tj: 2.5, jac: 'PE' };
  E.cableLibrary = [
    E.cableDefaults,
    { ...E.cableDefaults, name: '6/10 kV 1 × 240 Cu XLPE', S: 240, dc: 18.6, kvLL: 10, ti: 3.4, tcs: .6, tis: .6, scrA: 25, tj: 2 },
    { ...E.cableDefaults, name: '12/20 kV 1 × 300 Al XLPE', S: 300, mat: 'al', dc: 20.8, kvLL: 20, ti: 5.5, tcs: .7, tis: .7, scrA: 25, tj: 2.2 },
    { ...E.cableDefaults, name: '76/132 kV 1 × 1000 Cu XLPE, aluminium sheath', S: 1000, dc: 38.2, kvLL: 132, ins: 'XLPE (HV, unfilled)', ti: 16, tcs: 1.5, tis: 1.3, scr: 'sheath', scrMat: 'al', tsh: 2, tj: 4, ks: .8, kp: .8 },
    { ...E.cableDefaults, name: '6/10 kV 3 × 185 Cu XLPE, steel wire armour', cores: 3, S: 185, dc: 16.2, kvLL: 10, ti: 3.4, tcs: .6, tis: .6, scrA: 16, arm: 'steel', nArm: 60, dArm: 2.5, tbed: 1.6, tj: 3, jac: 'PVC' },
    { ...E.cableDefaults, name: '0.6/1 kV 3 × 95 Cu XLPE, unscreened', cores: 3, S: 95, dc: 11.6, kvLL: .4, ti: 1.1, tcs: 0, tis: 0, scr: 'none', arm: 'none', tbed: 1.2, tj: 2.1, jac: 'PVC' },
  ];

  // Geometry, resistances, thermal resistances T1 to T3 and dielectric loss.
  E.cableBuild = (c, f = 50) => {
    const M = E.metal[c.mat], I = E.insul[c.ins], J = E.jacket[c.jac], g = {}, U0 = c.kvLL * 1e3 / Math.sqrt(3), w = 2 * PI * f;
    g.dc = c.dc; g.dcs = c.dc + 2 * c.tcs; g.di = g.dcs + 2 * c.ti; g.dis = g.di + 2 * c.tis; // conductor, conductor screen, insulation, insulation screen
    g.t1 = (g.dis - g.dc) / 2;
    if (c.scr === 'wires') { const n = Math.max(1, Math.round(PI * (g.dis + 1) / 4)), dw = Math.sqrt(4 * c.scrA / (n * PI)); g.As = c.scrA; g.ds = g.dis + dw; g.dso = g.dis + 2 * dw; g.nw = n; g.dw = dw; }
    else if (c.scr === 'sheath') { g.ds = g.dis + c.tsh; g.dso = g.dis + 2 * c.tsh; g.As = PI * g.ds * c.tsh; }
    else { g.As = 0; g.ds = g.dso = g.dis; }
    g.Rs20 = g.As ? E.metal[c.scrMat].rho / (g.As * 1e-6) : Infinity;
    g.dcore = g.dso;
    g.laid = c.cores === 3 ? 2.155 * g.dcore : g.dcore; // three cores laid up
    g.c = c.cores === 3 ? g.dcore / Math.sqrt(3) : 0;
    const armoured = c.arm !== 'none', bedded = armoured || c.cores === 3;
    g.dbed = g.laid + (bedded ? 2 * c.tbed : 0);
    g.da = armoured ? g.dbed + c.dArm : g.dbed; g.dao = armoured ? g.dbed + 2 * c.dArm : g.dbed;
    g.Aa = armoured ? c.nArm * PI * c.dArm ** 2 / 4 : 0; g.Ra20 = g.Aa ? E.metal[c.arm === 'steel' ? 'steel' : 'al'].rho / (g.Aa * 1e-6) : Infinity;
    g.De = g.dao + 2 * c.tj;
    g.R20 = (E.R20[c.mat][c.S] || M.rho * 1.02 / (c.S * 1e-6) * 1e3) / 1e3;
    // Thermal resistances per metre.
    const rT = I.rho;
    if (c.cores === 1) { g.T1 = rT / (2 * PI) * Math.log(g.dis / g.dc); g.T2 = armoured ? J.rho / (2 * PI) * Math.log(g.dbed / g.laid) : 0; }
    else if (c.scr !== 'none') { // individually screened cores: T1 per core, T2 through filler and bedding
      g.T1 = rT / (2 * PI) * Math.log(g.dis / g.dc); const X = Math.max(.0005, c.tbed / g.dcore);
      const Gb = X <= .03 ? 2 * PI * (.00020238 + 2.03214 * X - 21.6667 * X * X) : 2 * PI * (.0126529 + 1.101 * X - 4.56104 * X * X + 11.5093 * X ** 3); g.T2 = 6 / (6 * PI) * Gb;
    } else { // belted: three equal heat sources inside one isothermal circle (method of images)
      const R = g.dbed / 2, r = g.dc / 2, k = g.c; g.T1 = rT / (2 * PI) * (Math.log((R * R - k * k) / (R * r)) + 2 * Math.log(Math.sqrt(R ** 4 + k ** 4 + R * R * k * k) / (R * Math.sqrt(3) * k))); g.T2 = 0;
    }
    g.T3 = J.rho / (2 * PI) * Math.log(g.De / g.dao);
    // Electrical.
    g.C = I.e / (18 * Math.log(g.di / g.dcs)) * 1e-9; g.U0 = U0; g.Wd = w * g.C * U0 * U0 * I.tan; g.Ic = w * g.C * U0 * 1e3;
    g.Emax = U0 / 1e3 / (g.dcs / 2 * Math.log(g.di / g.dcs)); g.Emin = U0 / 1e3 / (g.di / 2 * Math.log(g.di / g.dcs));
    g.layers = [['Conductor', g.dc, c.mat], ['Conductor screen', g.dcs, 'semi'], ['Insulation', g.di, 'ins'], ['Insulation screen', g.dis, 'semi'], [c.scr === 'sheath' ? 'Metal sheath' : 'Wire screen', g.dso, c.scr === 'none' ? null : c.scrMat]];
    g.tmax = I.t;
    return g;
  };
  // AC resistance with skin and proximity effect.
  E.rac = (c, g, T, f, s) => {
    const R = g.R20 * (1 + E.metal[c.mat].a * (T - 20)); if (!f) return { R, Rdc: R, ys: 0, yp: 0 };
    const fn = (x2) => { const x = Math.sqrt(x2); return x <= 2.8 ? x ** 4 / (192 + .8 * x ** 4) : x <= 3.8 ? -.136 - .0177 * x + .0563 * x * x : .354 * x - .733; };
    const xs2 = 8 * PI * f / R * 1e-7 * c.ks, xp2 = 8 * PI * f / R * 1e-7 * c.kp, ys = fn(xs2), a = fn(xp2), q = (g.dc / s) ** 2, yp = a * q * (.312 * q + 1.18 / (a + .27));
    return { R: R * (1 + ys + yp), Rdc: R, ys, yp };
  };
  // Sheath and armour loss factors. bond: 'single' or 'both'; form: 'trefoil' or 'flat'; s axial spacing mm.
  E.lossFactors = (c, g, R, Ts, f, s, bond, form) => {
    const w = 2 * PI * f, out = { l1c: 0, l1e: 0, l2: 0, Rs: null, X: 0 };
    if (!f || (!g.As && !g.Aa)) return out;
    let Rs = g.As ? g.Rs20 * (1 + E.metal[c.scrMat].a * (Ts - 20)) : Infinity; out.Rs = Rs;
    const Ra = g.Aa ? 1.1 * g.Ra20 * (1 + .0045 * (Ts - 25)) : Infinity;
    if (c.cores === 3) {
      if (g.As) { const S = g.dcore, X = 2 * w * 1e-7 * Math.log(2 * S / g.ds); out.X = X; out.l1c = Rs / R * (g.Aa ? 1.5 : 1) / (1 + (Rs / X) ** 2); }
      if (g.Aa && c.arm === 'steel') out.l2 = 1.23 * Ra / R * (2 * g.c / g.da) ** 2 / ((2.77 * Ra * 1e6 / w) ** 2 + 1);
      return out;
    }
    const dm = g.As ? g.ds : g.da, geo = form === 'flat' ? 2 * s * 2 ** (1 / 3) : 2 * s, X = 2 * w * 1e-7 * Math.log(geo / dm); out.X = X;
    const Rp = 1 / ((g.As ? 1 / Rs : 0) + (g.Aa ? 1 / Ra : 0)); // screen and armour in parallel when both are bonded
    if (bond === 'both') { const tot = Rp / R / (1 + (Rp / X) ** 2); const shA = g.Aa ? Rp / Ra : 0; out.l1c = tot * (1 - shA); out.l2 = tot * shA; return out; }
    if (c.scr === 'sheath') { // eddy currents in a continuous sheath bonded at one point
      const m = w / Rs * 1e-7, q = g.ds / (2 * s), k = m * m / (1 + m * m); let l0, d1;
      if (form === 'flat') { l0 = 6 * k * q * q; d1 = .86 * m ** 3.08 * q ** (1.4 * m + .7); } else { l0 = 3 * k * q * q; d1 = (1.14 * m ** 2.45 + .33) * q ** (.92 * m + 1.66); }
      const rs = E.metal[c.scrMat].rho, b1 = Math.sqrt(4 * PI * w / (1e7 * rs)), Ds = g.dso, gs = 1 + (c.tsh / Ds) ** 1.74 * Math.max(0, b1 * Ds * 1e-3 - 1.6);
      out.l1e = Rs / R * (gs * l0 * (1 + d1) + (b1 * c.tsh * 1e-3) ** 4 / 12);
    }
    return out;
  };

  /* An installation: { f, bond, rho, Ta, dry:{on,rho,tcrit}, kind:'buried'|'duct'|'air', form, s, depth(mm to axis of centre), duct:{type,di,do}, bank:{on,w,h,rho,depth}, airForm, solar,
     circuits:[{cable, x (mm), y (mm depth offset), ratio, form}] } . Returns every cable axis in the ground. */
  E.layout = inst => {
    const P = [];
    inst.circuits.forEach((q, k) => {
      const g = E.cableBuild(q.cable, inst.f), one = q.cable.cores === 3, D = inst.kind === 'duct' ? inst.duct.do : g.De, x0 = q.x, d0 = inst.depth + (q.y || 0), tre = inst.form === 'trefoil', s = one ? 0 : tre ? (inst.kind === 'duct' ? D * 1.02 : g.De) : Math.max(D, inst.s);
      const pts = one || (inst.kind === 'duct' && inst.duct.all3) ? [[0, 0]] : tre ? [[0, -s / Math.sqrt(3)], [-s / 2, s / (2 * Math.sqrt(3))], [s / 2, s / (2 * Math.sqrt(3))]] : [[-s, 0], [0, 0], [s, 0]];
      const all3 = !one && inst.kind === 'duct' && inst.duct.all3;
      pts.forEach((p, i) => P.push({ k, i, x: x0 + p[0], y: d0 + p[1], D, g, c: q.cable, s: all3 ? g.De : one ? g.dcore : s, n: one ? 3 : 1, m: all3 ? 3 : 1, De: g.De, form: all3 ? 'trefoil' : inst.form }));
    });
    return P;
  };
  // Conductor temperatures for given currents I[k] (A per circuit).
  E.temps = (inst, I, P = E.layout(inst)) => {
    const rho = inst.rho, S = P.map(() => ({ Tc: 60, Ts: 50, W: 0 })), v = inst.dry && inst.dry.on ? inst.dry.rho / rho : 1, dx = inst.dry && inst.dry.on ? inst.dry.tcrit - inst.Ta : 0, bank = inst.kind === 'duct' && inst.bank && inst.bank.on ? inst.bank : null;
    let Gb = 0; if (bank) { const x = Math.min(bank.w, bank.h), y = Math.max(bank.w, bank.h), rb = Math.exp(.5 * x / y * (4 / PI - x / y) * Math.log(1 + y * y / (x * x)) + Math.log(x / 2)), u = Math.max(1.0001, bank.depth / rb); Gb = Math.log(u + Math.sqrt(u * u - 1)); }
    for (let it = 0; it < 80; it++) {
      let err = 0;
      S.forEach((s, j) => {
        const p = P[j], cur = I[p.k], f = inst.f, r = E.rac(p.c, p.g, Math.min(s.Tc, 400), f, p.s), L = E.lossFactors(p.c, p.g, r.R, Math.min(s.Ts, 400), f, p.s, inst.bond, p.form);
        s.r = r; s.L = L; s.Wc = cur * cur * r.R; s.l1 = L.l1c + L.l1e; s.l2 = L.l2; s.W = p.n * (s.Wc * (1 + s.l1 + s.l2) + p.g.Wd); s.Wt = s.W * p.m;
      });
      const Wall = S.reduce((a, s) => a + s.Wt, 0);
      S.forEach((s, j) => {
        const p = P[j], g = p.g; let rise = 0, T3 = g.T3; s.T4a = s.T4b = 0;
        if (inst.kind === 'air') {
          const sh = p.n === 3 || inst.airForm === 'single' ? [.21, 3.94, .6] : inst.form === 'trefoil' ? [.96, 1.25, .2] : [.62, 1.95, .25], De = g.De / 1000, h = sh[0] / De ** sh[2] + sh[1], sun = inst.solar ? .4 * De * inst.solar : 0;
          let d = 30; for (let q = 0; q < 60; q++) d = Math.max(.01, .5 * d + .5 * (s.W + sun) / (PI * De * h * Math.pow(d, .25))); rise = d; s.T4 = d / Math.max(1e-9, s.W);
        } else {
          const rs = bank ? bank.rho : rho, tref = inst.kind === 'buried' && inst.form === 'trefoil' && p.n === 1; let self, u = 2 * p.y / p.D;
          if (tref) { u = 2 * (inst.depth + (inst.circuits[p.k].y || 0)) / p.De; self = 1.5 / PI * rs * (Math.log(2 * u) - .63); if (p.c.scr !== 'none') T3 *= 1.6; else self = rs / (2 * PI) * (Math.log(2 * u) + 2 * Math.log(u)); }
          else self = rs / (2 * PI) * Math.log(u + Math.sqrt(u * u - 1));
          s.T4self = self; rise = s.Wt * self; s.mut = 0;
          P.forEach((q, m) => { if (m === j || (tref && q.k === p.k)) return; const d = Math.hypot(q.x - p.x, q.y - p.y), d2 = Math.hypot(q.x - p.x, q.y + p.y), r = rs / (2 * PI) * S[m].Wt * Math.log(d2 / Math.max(d, 1)); s.mut += r; });
          rise += s.mut; if (bank) { s.corr = Wall * (rho - bank.rho) / (2 * PI) * Gb; rise += s.corr; }
          if (v > 1 && rise > dx) rise = v * rise - (v - 1) * dx;
          s.T4 = rise / Math.max(1e-9, s.Wt);
          if (inst.kind === 'duct') {
            const [U, V, Y, rd] = E.ductTypes[inst.duct.type], Deq = p.m === 3 ? 2.15 * g.De : g.De; s.T4b = rd / (2 * PI) * Math.log(inst.duct.do / inst.duct.di);
            const Tm = inst.Ta + rise + s.Wt * s.T4b + 8; s.T4a = U / (1 + .1 * (V + Y * Math.min(Tm, 200)) * Deq); s.Tduct = inst.Ta + rise; rise += s.Wt * (s.T4a + s.T4b);
          }
        }
        s.Te = inst.Ta + rise; s.T3 = T3;
        const n = p.n, a = s.Wc + .5 * g.Wd, inner = a * g.T1 + (s.Wc * (1 + s.l1) + g.Wd) * n * g.T2 + s.W * T3, Tc = s.Te + inner, Ts = Tc - a * g.T1, nt = s.Tc + .6 * (Math.min(Tc, 900) - s.Tc);
        err = Math.max(err, Math.abs(nt - s.Tc)); s.Tc = nt; s.Ts = Ts;
      });
      if (err < 1e-4) break;
    }
    return S;
  };
  // Largest common scale on the circuit currents that keeps every conductor at or below its limit.
  E.ampacity = (inst, mode = 'ratio') => {
    const P = E.layout(inst), n = inst.circuits.length, lim = p => inst.tmax || p.g.tmax, hot = I => { const S = E.temps(inst, I, P); return { S, m: Math.max(...S.map((s, j) => s.Tc - lim(P[j]))) }; };
    const ratio = inst.circuits.map(q => q.ratio ?? 1);
    if (hot(ratio.map(() => 0)).m >= 0) return { I: ratio.map(() => 0), P, S: E.temps(inst, ratio.map(() => 0), P), limited: true };
    const k = E.bisect(k => hot(ratio.map(r => r * k)).m, 0, 6000, 28); let I = ratio.map(r => r * k);
    if (mode === 'each' && n > 1) for (let it = 0; it < 60; it++) { const S = E.temps(inst, I, P); let e = 0; I = I.map((c, q) => { const h = Math.max(...S.map((s, j) => P[j].k === q ? (s.Tc - inst.Ta) / (lim(P[j]) - inst.Ta) : 0)); e = Math.max(e, Math.abs(h - 1)); return Math.max(1, c * Math.pow(1 / Math.max(.05, h), .35)); }); if (e < 2e-4) break; }
    return { I, P, S: E.temps(inst, I, P) };
  };
  // Temperature rise at any point in the ground from the solved losses.
  E.field = (inst, P, S, x, y) => { const rs = inst.kind === 'duct' && inst.bank && inst.bank.on ? inst.bank.rho : inst.rho; let t = inst.Ta; for (let j = 0; j < P.length; j++) { const p = P[j], r = p.D / 2, d = Math.max(r, Math.hypot(x - p.x, y - p.y)), d2 = Math.hypot(x - p.x, y + p.y); t += rs / (2 * PI) * S[j].Wt * Math.log(d2 / d); } return t; };

  // Exponential integral E1(x).
  E.E1 = x => { if (x > 40) return 0; if (x <= 1) { let s = -.5772156649 - Math.log(x), t = 1; for (let k = 1; k < 40; k++) { t *= -x / k; s -= t / k; } return s; } let b = x + 1, c = 1e300, d = 1 / b, h = d; for (let i = 1; i < 200; i++) { const a = -i * i; b += 2; d = 1 / (a * d + b); c = b + a / c; const q = c * d; h *= q; if (Math.abs(q - 1) < 1e-12) break; } return h * Math.exp(-x); };
  // Step response of the hottest conductor, K of rise over ambient per unit of its final Joule rise. Returns {rise(t)} in kelvin for current I.
  E.transient = (inst, I, hint) => {
    const P = E.layout(inst), S = E.temps(inst, I, P), j = hint ?? S.reduce((b, s, i) => s.Tc > S[b].Tc ? i : b, 0), p = P[j], s = S[j], c = p.c, g = p.g, n = p.n, M = E.metal, Ins = E.insul[c.ins], J = E.jacket[c.jac], A = (a, b) => PI / 4 * (a * a - b * b) * 1e-6;
    const Qc = n * c.S * 1e-6 * M[c.mat].c, Qi = n * A(g.dis, g.dc) * Ins.c, Qs = n * g.As * 1e-6 * M[c.scrMat].c + g.Aa * 1e-6 * M.steel.c + (n === 3 ? Math.max(0, A(g.dbed, 0) - 3 * A(g.dcore, 0)) * J.c : 0), Qj = A(g.De, g.dao) * J.c;
    const vw = (o, i) => { const r = o / i; return 1 / (2 * Math.log(r)) - 1 / (r * r - 1); }, pi = vw(g.dis, g.dc), pj = g.De > g.dao ? vw(g.De, g.dao) : .5, qs = 1 + s.l1 + s.l2;
    const TA = g.T1 / n, TB = (1 + s.l1) * g.T2 + qs * (s.T3 + (s.T4a + s.T4b) * p.m), QA = Qc + pi * Qi, QB = (1 - pi) * Qi + (Qs + pj * Qj) / qs;
    const M0 = .5 * (QA * (TA + TB) + QB * TB), N0 = QA * TA * QB * TB, rt = Math.sqrt(Math.max(0, M0 * M0 - N0)), a = (M0 + rt) / N0, b = (M0 - rt) / N0, Ta = 1 / (a - b) * (1 / QA - b * (TA + TB)), Tb = TA + TB - Ta, Wc = s.Wc * n;
    const dl = inst.diff || 5e-7, rho = inst.kind === 'duct' && inst.bank && inst.bank.on ? inst.bank.rho : inst.rho, scale = (s.Te - inst.Ta - (inst.kind === 'duct' ? s.Wt * (s.T4a + s.T4b) : 0));
    const tcAir = inst.kind === 'air' ? (Qc + Qi + Qs + Qj) * scale / Math.max(1e-9, s.W) : 0;
    const envRaw = t => { const f = d => E.E1(d * d * 1e-6 / (4 * t * dl)); let r = 0; P.forEach((q, m) => { const d = m === j ? p.D / 2 : Math.hypot(q.x - p.x, q.y - p.y), d2 = m === j ? 2 * p.y : Math.hypot(q.x - p.x, q.y + p.y); r += rho / (4 * PI) * S[m].Wt * (f(d) - f(d2)); }); return r; };
    const inf = inst.kind === 'air' ? 1 : envRaw(1e12);
    const rise = t => { if (t <= 0) return 0; const th = Wc * (Ta * (1 - Math.exp(-a * t)) + Tb * (1 - Math.exp(-b * t))), al = th / Math.max(1e-12, Wc * (TA + TB)), env = inst.kind === 'air' ? scale * (1 - Math.exp(-t / tcAir)) : scale * envRaw(t) / inf; return th + al * env; };
    return { j, rise, final: Wc * (TA + TB) + scale, Wd: s.Tc - inst.Ta - (Wc * (TA + TB) + scale), S, P, tau: [1 / a, 1 / b] };
  };
  // Cyclic rating: load profile of 24 hourly per-unit currents. The factor M multiplies the steady rating.
  E.cyclic = (inst, prof) => {
    const amp = E.ampacity(inst), tr = E.transient(inst, amp.I), pk = Math.max(...prof), y = prof.map(v => (v / pk) ** 2), R = h => tr.rise(h * 3600) / tr.final, mean = y.reduce((a, b) => a + b, 0) / 24;
    // Last 24 h are resolved hour by hour on top of the daily mean, which has been running for ever.
    const at = hr => { let s = mean * (1 - R(24)); for (let k = 0; k < 24; k++) s += y[((hr - k) % 24 + 24) % 24] * (R(k + 1) - R(k)); return s; };
    const resp = prof.map((_, h) => at(h)), top = Math.max(...resp), M = 1 / Math.sqrt(top); const dT = tr.final;
    return { M, amp, resp: resp.map(r => inst.Ta + tr.Wd + dT * r * M * M), lf: prof.reduce((a, b) => a + b, 0) / 24 / pk, llf: mean, tr, respBase: resp };
  };
  // Emergency current for a time after a steady preload.
  E.emergency = (inst, preload, hours, Tmax) => {
    const amp = E.ampacity(inst), tr = E.transient(inst, amp.I), T0 = inst.Ta + tr.Wd + tr.final * preload ** 2, Rm = 1 + 0, r = tr.rise(hours * 3600) / tr.final, a = E.metal[tr.P[tr.j].c.mat].a, tn = amp.S[tr.j].Tc, corr = (1 + a * (tn - 20)) / (1 + a * (Tmax - 20));
    const x2 = preload ** 2 + ((Tmax - inst.Ta - tr.Wd) - tr.final * preload ** 2) / (tr.final * r) * corr; return { I: Math.sqrt(Math.max(0, x2)) * amp.I[tr.P[tr.j].k], T0, k: Math.sqrt(Math.max(0, x2)), amp, tr, Rm };
  };
  // IEC 60949 short-circuit current for t seconds. Returns adiabatic and non-adiabatic values in kA.
  E.scRating = (mat, S, t, T1, T2, ins) => { const m = E.metal[mat], ad = m.K * S * Math.sqrt(Math.log((T2 + m.b) / (T1 + m.b)) / t), I = E.insul[ins], X = I && I.X[mat] || 0, Y = I && I.Y[mat] || 0, e = Math.sqrt(1 + X * Math.sqrt(t / S) + Y * t / S); return { ad: ad / 1000, eps: e, na: ad * e / 1000 }; };
  // Series impedance and reactance of the installed cable, ohm/km.
  E.cableZ = (c, g, f, s, form) => { const gmd = c.cores === 3 ? g.dcore : form === 'flat' ? s * 2 ** (1 / 3) : s, L = .2 * Math.log(gmd / (.3894 * g.dc)); return { L, X: 2 * PI * f * L * 1e-3, C: g.C * 1e9, Ic: g.Ic }; };
})(globalThis);

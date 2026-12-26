// Protective device curves, coordination checks and arc flash.
(function (G) {
  const E = G.E;
  E.relayCurves = {
    'IEC standard inverse': (m, t) => .14 / (m ** .02 - 1) * t, 'IEC very inverse': (m, t) => 13.5 / (m - 1) * t, 'IEC extremely inverse': (m, t) => 80 / (m * m - 1) * t, 'IEC long-time inverse': (m, t) => 120 / (m - 1) * t,
    'IEEE moderately inverse': (m, t) => (.0515 / (m ** .02 - 1) + .114) * t, 'IEEE very inverse': (m, t) => (19.61 / (m * m - 1) + .491) * t, 'IEEE extremely inverse': (m, t) => (28.2 / (m * m - 1) + .1217) * t, 'Definite time': (m, t) => t,
  };
  const FUSE = [[1.6, 3600], [1.9, 600], [2.5, 100], [3.2, 22], [4.2, 6], [5.5, 1.6], [7.5, .35], [10, .1], [14, .03], [20, .01], [28, .004]];
  const loglog = (T, m) => { if (m < T[0][0]) return Infinity; for (let i = 1; i < T.length; i++) if (m <= T[i][0]) { const [a, b] = T[i - 1], [c, d] = T[i], k = Math.log(m / a) / Math.log(c / a); return Math.exp(Math.log(b) + k * Math.log(d / b)); } const l = T[T.length - 1]; return l[1] * (l[0] / m) ** 2; };
  E.MCB = { B: [3, 5], C: [5, 10], D: [10, 20] };
  // Minimum and maximum operating time of a device at current I (amps at the device's own voltage).
  E.devTime = (d, I) => {
    if (d.kind === 'relay') {
      let t = Infinity; const m = I / d.is, br = d.cb ?? .06; if (m > 1.0001) t = E.relayCurves[d.curve](m, d.tms); if (d.ih && I >= d.ih) t = Math.min(t, d.th || .04);
      return t === Infinity ? [t, t] : [Math.max(.02, t * .95), Math.max(.02, t * 1.05) + br];
    }
    if (d.kind === 'fuse') { const m = I / d.in; return [loglog(FUSE, m * 1.07), loglog(FUSE, m / 1.07) * 1.1 + (m > 12 ? .003 : 0)]; }
    if (d.kind === 'mcb') { const [lo, hi] = E.MCB[d.type || 'C'], m = I / d.in; const a = m <= 1.13 ? Infinity : 8 / ((m / 1.13) ** 2 - 1), b = m <= 1.45 ? Infinity : 125 / ((m / 1.45) ** 2 - 1); return [m >= lo ? .003 : a, m >= hi ? .015 : b]; }
    if (d.kind === 'lvcb') { // long, short and instantaneous electronic trip
      const ir = d.ir * d.in, isd = d.isd * ir, ii = d.ii * d.in; let a = Infinity, b = Infinity;
      if (I > 1.05 * ir) { const t = d.tr * 36 * ir * ir / (I * I); a = t * .8; } if (I > 1.2 * ir) b = d.tr * 36 * ir * ir / (I * I);
      if (d.isd && I >= .9 * isd) a = Math.min(a, Math.max(.02, d.tsd - .02)); if (d.isd && I >= 1.1 * isd) b = Math.min(b, d.tsd + .06);
      if (d.ii && I >= .85 * ii) a = Math.min(a, .01); if (d.ii && I >= 1.15 * ii) b = Math.min(b, .04);
      return [a, b];
    }
    return [Infinity, Infinity];
  };
  E.devPickup = d => d.kind === 'relay' ? d.is : d.kind === 'fuse' ? 1.6 * d.in : d.kind === 'mcb' ? 1.13 * d.in : 1.05 * d.ir * d.in;
  // Damage and inrush curves: returns [I,t] pairs.
  E.damage = d => {
    if (d.kind === 'cable') { const k = d.k || 143, out = []; for (let t = .01; t <= 5.01; t *= 1.3) out.push([k * d.S * (d.par || 1) / Math.sqrt(t), t]); return out; }
    if (d.kind === 'tx') { const out = [], f = d.fla, m = 100 / d.vk; for (let i = 2; i <= m; i *= 1.08) { out.push([i * f, Math.min(1000, 1250 / (i * i))]); } if (out.length) out.push([m * f, Math.min(1250 / (m * m), 2)]); return out; }
    if (d.kind === 'motor') { const s = d.tst || 6; return [[d.fla, 1000], [d.fla, s * 1.15], [d.lrc * d.fla * .95, s], [d.lrc * d.fla, s * .9], [d.lrc * d.fla, .1], [d.lrc * d.fla * 1.6, .08], [d.lrc * d.fla * 1.6, .01]]; }
    return [];
  };
  // Walk the fault range and find where two devices in series fail to discriminate. Currents are given at refKv.
  E.coordinate = (down, up, If, margin) => {
    const at = (d, I) => E.devTime(d, I * (d.refKv || 1) / (d.kv || 1)); let worst = null, limit = null; const lo = E.devPickup(down) * (down.kv || 1) / (down.refKv || 1);
    for (let i = 0; i <= 160; i++) { const I = lo * 1.3 * Math.pow(Math.max(1.01, If / (lo * 1.3)), i / 160), a = at(down, I)[1], b = at(up, I)[0]; if (a === Infinity || b === Infinity) continue; const gap = b - a; if (!worst || gap < worst.gap) worst = { gap, I, a, b }; if (gap < margin && !limit) limit = I; }
    return { worst, limit, ok: !limit };
  };

  // ---------- Arc flash: IEEE 1584-2002 empirical model, Ralph Lee above its range ----------
  E.arcGear = { 'LV switchgear': { G: 32, x: 1.473, box: 1, D: 610 }, 'LV panel or MCC': { G: 25, x: 1.641, box: 1, D: 455 }, 'LV open air': { G: 32, x: 2, box: 0, D: 455 }, 'MV switchgear': { G: 153, x: .973, box: 1, D: 910 }, 'MV open air': { G: 153, x: 2, box: 0, D: 910 }, 'Cable': { G: 13, x: 2, box: 1, D: 455 } };
  E.arcFlash = o => { // V in volts, Ibf in kA, t in s (or tcc(I_kA) -> s), D and G in mm
    const V = o.V, Ibf = o.Ibf, lg = Math.log10, kV = V / 1000, inR = V >= 208 && V <= 15000 && Ibf >= .7 && Ibf <= 106 && o.G >= 13 && o.G <= 153, out = { inRange: inR };
    const ia = V < 1000 ? 10 ** ((o.box ? -.097 : -.153) + .662 * lg(Ibf) + .0966 * kV + .000526 * o.G + .5588 * kV * lg(Ibf) - .00304 * o.G * lg(Ibf)) : 10 ** (.00402 + .983 * lg(Ibf));
    const Ia = inR ? Math.min(ia, Ibf) : Ibf, one = (Ia, t) => {
      if (!inR) return { Ia, t, E: 2.142e6 * kV * Ibf * t / o.D ** 2 / 4.184, D: d => Math.sqrt(2.142e6 * kV * Ibf * t / d), lee: true };
      const En = 10 ** ((o.box ? -.555 : -.792) + (o.grounded ? -.113 : 0) + 1.081 * lg(Ia) + .0011 * o.G), Cf = V <= 1000 ? 1.5 : 1, J = 4.184 * Cf * En * (t / .2) * (610 ** o.x / o.D ** o.x);
      return { Ia, t, En, Cf, E: J / 4.184, D: d => Math.pow(4.184 * Cf * En * (t / .2) * 610 ** o.x / d, 1 / o.x) };
    };
    const tm = I => Math.min(o.tcc ? o.tcc(I) : o.t, o.tmax || 2), a = one(Ia, tm(Ia)), b = V < 1000 && inR ? one(.85 * Ia, tm(.85 * Ia)) : null, w = b && b.E > a.E ? b : a;
    return { ...out, a, b, worst: w, Ei: w.E, afb: w.D(5.0208), Ia: w.Ia, t: w.t };
  };
  E.ppe = c => c <= 1.2 ? ['Below 1.2 cal/cm²', 'No arc-rated clothing needed for the arc hazard', 0] : c <= 4 ? ['Category 1', 'Arc-rated clothing of at least 4 cal/cm²', 1] : c <= 8 ? ['Category 2', 'Arc-rated clothing of at least 8 cal/cm²', 2] : c <= 25 ? ['Category 3', 'Arc-rated suit of at least 25 cal/cm²', 3] : c <= 40 ? ['Category 4', 'Arc-rated suit of at least 40 cal/cm²', 4] : ['Above 40 cal/cm²', 'Do not work live. De-energise first', 5];
  E.shock = V => V < 50 ? ['n/a', 'n/a'] : V <= 150 ? ['1.0 m', 'Avoid contact'] : V <= 750 ? ['1.0 m', '0.3 m'] : V <= 15000 ? ['1.5 m', '0.7 m'] : V <= 36000 ? ['1.8 m', '0.8 m'] : ['2.5 m', '0.8 m or more'];
  E.dcArc = o => { // V, Ibf kA, G mm, D mm, t s
    const I = Ib => Ib * 1000, mp = .01 * o.V * .5 * I(o.Ibf) * o.t / (o.D / 10) ** 2, R = o.V / I(o.Ibf); let ia = .5 * I(o.Ibf), ok = true;
    for (let i = 0; i < 200; i++) { const ra = (20 + .534 * o.G) / Math.pow(ia, .88), n = o.V / (R + ra); if (n < 1) { ok = false; break; } ia = .5 * ia + .5 * n; }
    const ra = (20 + .534 * o.G) / Math.pow(ia, .88), J = ia * ia * ra * o.t, e = J / (4 * Math.PI * (o.D / 10) ** 2) / 4.184; const kb = o.box ? 3 : 1; return { mp: mp * kb, ia: ia / 1000, so: e * kb, ra, ok };
  };
})(globalThis);

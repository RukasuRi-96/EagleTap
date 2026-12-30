// Arc flash after IEEE 1584-2018: 208 V to 15 kV, three-phase, five electrode arrangements.
// Coefficients follow the tables in Li-aung Yip's arcflash library (MIT licence, see THIRD-PARTY.md), whose tests repeat the standard's Annex D examples.
(function (G) {
  const E = G.E, lg = Math.log10;
  E.electrodes = { VCB: 'Vertical bars in a box', VCBB: 'Vertical bars in a box, ending at a barrier', HCB: 'Horizontal bars in a box', VOA: 'Vertical bars in open air', HOA: 'Horizontal bars in open air' };
  const P600 = { // polynomial in bolted current shared by the current and energy equations
    VCB: [0, 0, -4.783e-9, 1.962e-6, -.000229, .003141, 1.092], VCBB: [0, 0, -5.767e-9, 2.524e-6, -.00034, .01187, 1.013], HCB: [0, 0, -5.382e-9, 2.316e-6, -.000302, .0091, .9725], VOA: [0, 0, -4.783e-9, 1.962e-6, -.000229, .003141, 1.092], HOA: [0, 0, -3.895e-9, 1.641e-6, -.000197, .002615, 1.1],
  }, P2700 = {
    VCB: [-1.557e-12, 4.556e-10, -4.186e-8, 8.346e-7, 5.482e-5, -.003191, .9729], VCBB: [0, -9.204e-11, 2.901e-8, -3.262e-6, .0001569, -.004003, .9825], HCB: [0, 0, 4.859e-10, -1.814e-7, -9.128e-6, -.0007, .9881], VOA: [-1.557e-12, 4.556e-10, -4.186e-8, 8.346e-7, 5.482e-5, -.003191, .9729], HOA: [0, 0, 7.859e-10, -1.914e-7, -9.128e-6, -.0007, .9981],
  }, P14300 = { ...P2700, HCB: [0, -5.043e-11, 2.233e-8, -3.046e-6, .000116, -.001145, .9839] };
  const LV = { // per voltage: [current k1 k2 k3], [energy k1 k2 k3 k11 k12 k13]
    600: { p: P600, i: { VCB: [-.04287, 1.035, -.083], VCBB: [-.017432, .98, -.05], HCB: [.054922, .988, -.11], VOA: [.043785, 1.04, -.18], HOA: [.111147, 1.008, -.24] }, e: { VCB: [.753364, .566, 1.752636, 0, -1.598, .957], VCBB: [3.068459, .26, -.098107, -.06, -1.809, 1.19], HCB: [4.073745, .344, -.370259, 0, -2.03, 1.036], VOA: [.679294, .746, 1.222636, 0, -1.598, .997], HOA: [3.470417, .465, -.261863, 0, -1.99, 1.04] } },
    2700: { p: P2700, i: { VCB: [.0065, 1.001, -.024], VCBB: [.002823, .995, -.0125], HCB: [.001011, 1.003, -.0249], VOA: [-.02395, 1.006, -.0188], HOA: [.000435, 1.006, -.038] }, e: { VCB: [2.40021, .165, .354202, 0, -1.569, .9778], VCBB: [3.870592, .185, -.736618, 0, -1.742, 1.09], HCB: [3.486391, .177, -.193101, .027, -1.723, 1.055], VOA: [3.880724, .105, -1.906033, 0, -1.515, 1.115], HOA: [3.616266, .149, -.761561, 0, -1.639, 1.078] } },
    14300: { p: P14300, i: { VCB: [.005795, 1.015, -.011], VCBB: [.014827, 1.01, -.01], HCB: [.008693, .999, -.02], VOA: [.005371, 1.0102, -.029], HOA: [.000904, .999, -.02] }, e: { VCB: [3.825917, .11, -.999749, 0, -1.568, .99], VCBB: [3.644309, .215, -.585522, 0, -1.677, 1.06], HCB: [3.044516, .125, .245106, 0, -1.655, 1.084], VOA: [3.405454, .12, -.93245, 0, -1.534, .979], HOA: [2.04049, .177, 1.005092, -.05, -1.633, 1.151] } },
  };
  const VAR = { VCB: [0, -1.4269e-6, 8.3137e-5, -.0019382, .022366, -.12645, .30226], VCBB: [1.138e-6, -6.0287e-5, .0012758, -.013778, .080217, -.24066, .33524], HCB: [0, -3.097e-6, .00016405, -.0033609, .033308, -.16182, .34627], VOA: [9.5606e-7, -5.1543e-5, .0011161, -.01242, .075125, -.23584, .33696], HOA: [0, -3.1555e-6, .0001682, -.0034607, .034124, -.1599, .34629] };
  const BOX = { typical: { VCB: [-.000302, .03441, .4325], VCBB: [-.0002976, .032, .479], HCB: [-.0001923, .01935, .6899] }, shallow: { VCB: [.002222, -.02556, .6222], VCBB: [-.002778, .1194, -.2778], HCB: [-.0005556, .03722, .4778] } };
  // Typical equipment: gap, box height, width and depth, working distance, all in mm.
  E.arcGear18 = { 'LV switchgear': [32, 508, 508, 508, 610], 'LV panel or MCC, deep': [25, 356, 305, 250, 455], 'LV panel or MCC, shallow': [25, 356, 305, 200, 455], '5 kV switchgear': [104, 914, 914, 914, 910], '15 kV switchgear': [152, 1143, 762, 762, 910], '5 kV MCC': [104, 660, 660, 660, 910], '15 kV MCC': [152, 914, 914, 914, 910], 'Cable junction box': [13, 356, 305, 250, 455] };
  const poly = (c, x) => c.reduce((s, k) => s * x + k, 0);
  E.boxFactor = o => {
    const ec = o.ec, kV = o.V / 1000; if (ec === 'VOA' || ec === 'HOA') return { CF: 1, ees: null, kind: 'open air' };
    const kind = kV < .6 && o.h < 508 && o.w < 508 && o.d <= 203.2 ? 'shallow' : 'typical', [A, B] = { VCB: [4, 20], VCBB: [10, 24], HCB: [10, 22] }[ec];
    const grow = m => (660.4 + (Math.min(m, 1244.6) - 660.4) * (kV + A) / B) / 25.4, side = (m, isH) => m < 508 ? (kind === 'typical' ? 20 : .03937 * m) : m <= 660.4 ? .03937 * m : isH && ec === 'VCB' ? Math.min(49, .03937 * m) : grow(m);
    const h1 = side(o.h, true), w1 = side(o.w, false), ees = (h1 + w1) / 2, x = poly(BOX[kind][ec], ees); return { CF: kind === 'typical' ? x : 1 / x, ees, h1, w1, kind };
  };
  // o: V volts, Ibf kA, G and D mm, ec, h w d mm, and t in s or tcc(I kA) -> s, capped at tmax.
  E.arc18 = o => {
    const kV = o.V / 1000, lv = kV <= .6, I = o.Ibf, inRange = kV >= .208 && kV <= 15 && I >= (lv ? .5 : .2) && I <= (lv ? 106 : 65) && o.G >= (lv ? 6.35 : 19.05) && o.G <= (lv ? 76.2 : 254) && o.D >= 305;
    const time = i => Math.min(o.tcc ? o.tcc(i) : o.t, o.tmax || 2);
    if (!inRange) { const t = time(I), c = 2.142e6 * kV * I * t, w = { Ia: I, t, E: c / o.D ** 2 / 4.184, D: d => Math.sqrt(c / d), lee: true }; return { inRange, a: w, b: null, worst: w, Ei: w.E, afb: w.D(5.0208), Ia: I, t }; }
    const bx = E.boxFactor(o), vc = poly(VAR[o.ec], kV), ref = [600, 2700, 14300];
    const ia = v => { const k = LV[v].i[o.ec]; return 10 ** (k[0] + k[1] * lg(I) + k[2] * lg(o.G)) * poly(LV[v].p[o.ec], I); };
    const mix = x => { const x1 = (x[1] - x[0]) / 2.1 * (kV - 2.7) + x[1], x2 = (x[2] - x[1]) / 11.6 * (kV - 14.3) + x[2]; return kV > 2.7 ? x2 : x1 * (2.7 - kV) / 2.1 + x2 * (kV - .6) / 2.1; };
    const en = (v, Ia, I600, t) => { const k = LV[v].e[o.ec]; return 12.552 / 50 * t * 1000 * 10 ** (k[0] + k[1] * lg(o.G) + k[2] * I600 / (I * poly(LV[v].p[o.ec], I)) + k[3] * lg(I) + k[5] * lg(Ia) + lg(1 / bx.CF) + k[4] * lg(o.D)); };
    const full = ref.map(ia), run = red => { // red: the reduced arcing current case
      const f = red ? 1 - .5 * vc : 1;
      if (lv) { const Ia = f / Math.sqrt((.6 / kV) ** 2 * (1 / full[0] ** 2 - (.36 - kV * kV) / (.36 * I * I))), t = time(Ia), J = en(600, Ia, full[0], t), k = LV[600].e[o.ec][4]; return { Ia, t, E: J / 4.184, D: d => o.D * (d / J) ** (1 / k) }; }
      const Is = full.map(i => i * f), Ia = mix(Is), t = time(Ia), J = ref.map((v, n) => en(v, Is[n], Is[n], t)); return { Ia, t, E: mix(J) / 4.184, D: d => mix(ref.map((v, n) => o.D * (d / J[n]) ** (1 / LV[v].e[o.ec][4]))) };
    }, a = run(false), b = run(true), w = b.E > a.E ? b : a;
    return { inRange, a, b, worst: w, Ei: w.E, afb: w.D(5.0208), Ia: w.Ia, t: w.t, box: bx, vary: vc };
  };
})(globalThis);

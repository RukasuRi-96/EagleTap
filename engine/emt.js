// Electromagnetic transients: trapezoidal companion models, travelling-wave lines, switches that open at current zero, and surge arresters.
(function (G) {
  const E = G.E, PI = Math.PI;
  /* Elements, nodes numbered from 1 with 0 as earth:
     { k:'R', a, b, r } { k:'L', a, b, l } { k:'C', a, b, c, v0 } { k:'V', a, b, r, v: t => volts } source behind r
     { k:'S', a, b, on: s, off: s, zero: true|false } switch { k:'T', a, b, z, tau, R } line, both ends to earth { k:'A', a, b, vr, al } arrester, 1 kA at vr */
  E.emt = (n, els, T, dt, o = {}) => {
    const G0 = () => Array.from({ length: n }, () => new Float64Array(n)), st = els.map(e => ({ i: 0, v: e.k === 'C' ? e.v0 || 0 : 0, h: 0, on: false, buf: null })), steps = Math.round(T / dt), V = new Float64Array(n + 1), every = o.every || 1, out = [], IS = []; let inv = null, key = '', be = 0;
    const at = q => q ? V[q] : 0, u = e => at(e.a) - at(e.b);
    els.forEach((e, k) => { if (e.k === 'T') { const m = Math.max(2, Math.ceil(e.tau / dt) + 2); st[k].buf = { m, a: new Float64Array(m), b: new Float64Array(m), p: 0 }; } });
    const g = (e, s) => e.k === 'R' ? 1 / e.r : e.k === 'L' ? dt / (2 * e.l) : e.k === 'C' ? 2 * e.c / dt : e.k === 'V' ? 1 / e.r : e.k === 'S' ? (s.on ? 1e4 : 1e-9) : e.k === 'T' ? 1 / (e.z + (e.R || 0) / 4) : 0;
    const factor = () => { const A = G0(), add = (a, b, y) => { if (a) A[a - 1][a - 1] += y; if (b) A[b - 1][b - 1] += y; if (a && b) { A[a - 1][b - 1] -= y; A[b - 1][a - 1] -= y; } }; els.forEach((e, k) => { if (e.k === 'T') { add(e.a, 0, g(e)); add(e.b, 0, g(e)); } else if (e.k !== 'A') add(e.a, e.b, g(e, st[k])); }); for (let i = 0; i < n; i++) A[i][i] += 1e-12; // invert once per switch pattern
      const M = A.map((r, i) => { const x = new Float64Array(2 * n); x.set(r); x[n + i] = 1; return x; }); for (let k = 0; k < n; k++) { let p = k; for (let i = k; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i; [M[k], M[p]] = [M[p], M[k]]; const d = M[k][k]; for (let j = 0; j < 2 * n; j++) M[k][j] /= d; for (let i = 0; i < n; i++) if (i !== k) { const f = M[i][k]; if (f) for (let j = 0; j < 2 * n; j++) M[i][j] -= f * M[k][j]; } } inv = M.map(r => r.slice(n)); };
    const arr = els.map((e, k) => e.k === 'A' ? k : -1).filter(k => k >= 0), wait = els.map(() => false);
    for (let s = 0; s <= steps; s++) {
      const t = s * dt; let changed = false;
      els.forEach((e, k) => { if (e.k !== 'S') return; const q = st[k]; if (!q.on && t >= e.on - 1e-12 && !(t >= e.off)) { q.on = true; changed = true; } if (q.on && t >= e.off - 1e-12) { if (e.zero === false || q.i * wait[k] < 0 || (wait[k] === false && Math.abs(q.i) < 1e-9)) { q.on = false; q.i = 0; changed = true; } else wait[k] = Math.sign(q.i); } });
      if (changed || !inv) { factor(); if (changed && s) be = 2; }
      const I = new Float64Array(n), put = (a, b, j) => { if (a) I[a - 1] += j; if (b) I[b - 1] -= j; }; // j: current injected into node a
      els.forEach((e, k) => {
        const q = st[k], y = g(e, q); if (e.k === 'L') { q.h = be ? q.i : q.i + y * q.v; put(e.a, e.b, -q.h); } else if (e.k === 'C') { q.h = be ? y * q.v : y * q.v + q.i; put(e.a, e.b, q.h); } else if (e.k === 'V') put(e.a, e.b, y * e.v(t));
        else if (e.k === 'T') { const B = q.buf, d = e.tau / dt, w = d - Math.floor(d), f = (x, j) => x[((B.p - j) % B.m + B.m) % B.m], j0 = Math.floor(d); q.ha = s > d ? f(B.b, j0) * (1 - w) + f(B.b, j0 + 1) * w : 0; q.hb = s > d ? f(B.a, j0) * (1 - w) + f(B.a, j0 + 1) * w : 0; put(e.a, 0, q.ha); put(e.b, 0, q.hb); }
      });
      const x = new Float64Array(n); for (let i = 0; i < n; i++) { let v = 0; for (let j = 0; j < n; j++) v += inv[i][j] * I[j]; x[i] = v; }
      if (arr.length) { // one arrester at a time by compensation, swept until they agree
        const ia = arr.map(k => st[k].i), z = arr.map(k => { const e = els[k], c = new Float64Array(n); for (let i = 0; i < n; i++) c[i] = (e.a ? inv[i][e.a - 1] : 0) - (e.b ? inv[i][e.b - 1] : 0); return c; }), dv = (e, v) => (e.a ? v[e.a - 1] : 0) - (e.b ? v[e.b - 1] : 0);
        for (let r = 0; r < (arr.length > 1 ? 30 : 1); r++) arr.forEach((k, m) => { const e = els[k], v = x.slice(); arr.forEach((_, j) => { if (j !== m) for (let i = 0; i < n; i++) v[i] -= z[j][i] * ia[j]; }); const v0 = dv(e, v), zt = dv(e, z[m]), sg = Math.sign(v0) || 1, a = Math.abs(v0); ia[m] = sg * E.bisect(j => a - zt * j - e.vr * (Math.max(0, j) / 1000) ** (1 / e.al), 0, a / Math.max(1e-9, zt), 60); });
        arr.forEach((k, m) => { st[k].i = ia[m]; for (let i = 0; i < n; i++) x[i] -= z[m][i] * ia[m]; });
      }
      for (let i = 0; i < n; i++) V[i + 1] = x[i];
      els.forEach((e, k) => { const q = st[k], y = g(e, q), v = u(e); if (e.k === 'L') q.i = y * v + q.h; else if (e.k === 'C') q.i = y * v - q.h; else if (e.k === 'R') q.i = y * v; else if (e.k === 'S') q.i = q.on ? y * v : 0; else if (e.k === 'V') q.i = y * (e.v(t) - v); else if (e.k === 'T') { const B = q.buf, Rq = (e.R || 0) / 4, Zt = e.z + Rq, ia = at(e.a) / Zt - q.ha, ib = at(e.b) / Zt - q.hb, h = (e.z - Rq) / Zt; B.p = (B.p + 1) % B.m; const A = (at(e.a) + (e.z - Rq) * ia) / Zt, D = (at(e.b) + (e.z - Rq) * ib) / Zt; B.a[B.p] = (1 + h) / 2 * A + (1 - h) / 2 * D; B.b[B.p] = (1 + h) / 2 * D + (1 - h) / 2 * A; q.i = ia; q.i2 = ib; } q.v = v; });
      if (be) be--; if (s % every === 0) { out.push([t, ...V.slice(1)]); IS.push(st.map(q => q.i)); }
    }
    return { out, I: IS };
  };
  E.impulse = (Ip, tf = 1.2e-6, tt = 50e-6) => { const a = Math.log(2) / (tt - tf * .3) , f = t => t <= 0 ? 0 : t < tf ? t / tf : Math.exp(-a * (t - tf)); return t => Ip * f(t); };
  /* Ready-made studies. Each returns { series: [{ name, unit, pts }], peak values }. */
  E.emtCases = {
    cap: o => { // energise a bank, optionally beside one already in service
      const w = 2 * PI * o.f, Vm = o.kv * 1e3 * Math.SQRT2 / Math.sqrt(3), Xs = o.kv ** 2 / o.ssc, Ls = Xs / w, Rs = Xs / 15, c = q => q * 1e3 / (w * (o.kv * 1e3) ** 2), C1 = c(o.q), C2 = c(Math.max(1, o.q0)), ts = (o.ang / 360) / o.f + 1 / o.f, Lr = Math.max(1e-7, o.lr * 1e-6), pre = o.q0 > 0, wv = t => Vm * Math.sin(w * t), dt = pre ? Math.min(2e-6, 2 * PI * Math.sqrt(2 * Lr * C1 * C2 / (C1 + C2)) / 40) : 1e-5;
      const els = [{ k: 'V', a: 1, b: 0, r: .001 * Xs, v: wv }, { k: 'R', a: 1, b: 2, r: Rs }, { k: 'L', a: 2, b: 3, l: Ls }, { k: 'R', a: 2, b: 3, r: 60 * Xs }, { k: 'S', a: 3, b: 4, on: ts, off: 1e9 }, { k: 'R', a: 4, b: 5, r: Math.max(1e-3, o.rp || 0) + Xs * .002 }, { k: 'L', a: 5, b: 6, l: Lr }, { k: 'C', a: 6, b: 0, c: C1 }, ...(pre ? [{ k: 'L', a: 3, b: 7, l: Lr }, { k: 'C', a: 7, b: 0, c: C2 }, { k: 'R', a: 3, b: 7, r: 50 * Math.sqrt(Lr / C2) }] : [])], T = ts + 2.5 / o.f, r = E.emt(pre ? 7 : 6, els, T, dt, { every: Math.max(1, Math.round(T / dt / 4000)) });
      const v = r.out.map(p => [p[0] * 1e3, p[3] / 1e3]), i = r.out.map((p, k) => [p[0] * 1e3, r.I[k][4]]), fr = pre ? 1 / (2 * PI * Math.sqrt(2 * Lr * C1 * C2 / (C1 + C2))) : 1 / (2 * PI * Math.sqrt((Ls + Lr) * C1)); let ip = 0; const raw = r.I.map(x => Math.abs(x[4])); ip = Math.max(...raw); return { v, i, vpk: Math.max(...v.map(p => Math.abs(p[1]))) / (Vm / 1e3), ip, fr, In: o.q / (Math.sqrt(3) * o.kv), Vm: Vm / 1e3 };
    },
    trv: o => { // breaker clears a fault on its own terminals
      const w = 2 * PI * o.f, Vm = o.kv * 1e3 * Math.SQRT2 / Math.sqrt(3) * o.kpp, X = o.kv * 1e3 / Math.sqrt(3) / (o.ik * 1e3), L = X / w, C0 = o.c * 1e-9, Rd = o.r > 0 ? o.r : 1e7, dt = Math.min(1e-6, 2 * PI * Math.sqrt(L * C0) / 80), T = .5 / o.f + Math.min(.004, 14 * 2 * PI * Math.sqrt(L * C0)) + .5 / o.f, r = E.emt(2, [{ k: 'V', a: 1, b: 0, r: 1e-4, v: t => Vm * Math.cos(w * t) }, { k: 'L', a: 1, b: 2, l: L }, { k: 'C', a: 2, b: 0, c: C0 }, { k: 'R', a: 2, b: 0, r: Rd }, { k: 'S', a: 2, b: 0, on: 0, off: .2 / o.f }], T, dt, { every: 1 });
      let k = r.I.findIndex((x, j) => j > 5 && r.out[j][0] > .2 / o.f && x[4] === 0); if (k < 0) k = r.out.length - 1; const t0 = r.out[k][0], v = r.out.slice(k).map(p => [(p[0] - t0) * 1e6, p[2] / 1e3]).filter(p => p[0] < Math.min(3000, 14 * 2 * PI * Math.sqrt(L * C0) * 1e6)), pk = v.reduce((a, p) => Math.abs(p[1]) > Math.abs(a[1]) ? p : a, [0, 0]); return { v: v.map(p => [p[0], p[1] * Math.sign(pk[1] || 1)]), uc: Math.abs(pk[1]), t: pk[0], rrrv: Math.abs(pk[1]) / Math.max(1e-6, pk[0]), fr: 1 / (2 * PI * Math.sqrt(L * C0)), Vm: Vm / 1e3 };
    },
    surge: o => { // lightning current on an overhead line, travelling to a transformer with an arrester some way in front
      const c = 3e8, z = o.z, tL = o.dist / c, tA = Math.max(1, o.sep) / c, dt = Math.min(2e-8, tA / 4), J = E.impulse(o.ip * 1e3 / 2, o.tf * 1e-6, o.tt * 1e-6), els = [{ k: 'V', a: 1, b: 0, r: z, v: t => 2 * z * J(t) }, { k: 'T', a: 1, b: 2, z, tau: tL }, { k: 'T', a: 2, b: 3, z, tau: tA }, { k: 'C', a: 3, b: 0, c: Math.max(.05, o.ct) * 1e-9 }, ...(o.arr ? [{ k: 'A', a: 2, b: 0, vr: o.vres * 1e3, al: 25 }] : [])], T = Math.min(6e-5, tL + 2.5e-5), r = E.emt(3, els, T, dt, { every: Math.max(1, Math.round(T / dt / 3000)) }); // the struck point sees both directions of line, hence half the current each way
      const f = q => r.out.map(p => [p[0] * 1e6, p[q] / 1e3]), top = q => Math.max(...r.out.map(p => Math.abs(p[q]))) / 1e3, ia = o.arr ? r.I.map((x, k) => [r.out[k][0] * 1e6, x[4] / 1e3]) : []; let en = 0; if (o.arr) for (let k = 1; k < r.out.length; k++) en += Math.abs(r.out[k][2] * r.I[k][4]) * (r.out[k][0] - r.out[k - 1][0]); return { v1: f(2), v2: f(3), i: ia, ipk: ia.length ? Math.max(...ia.map(p => Math.abs(p[1]))) : 0, a: top(2), tx: top(3), in: o.ip / 2 * z, en: en / 1e3 };
    },
    line: o => { // close a breaker onto an open line, one phase, positive-sequence wave
      const w = 2 * PI * o.f, Vm = o.kv * 1e3 * Math.SQRT2 / Math.sqrt(3), Ls = o.kv ** 2 / o.ssc / w, v = 2.94e8, tau = o.L * 1e3 / v, ts = (o.ang / 360) / o.f + 1e-4, dt = Math.min(1e-5, tau / 12), T = ts + 2.2 / o.f, pir = o.rp > 0, Cl = tau / o.z / 2;
      const els = [{ k: 'V', a: 1, b: 0, r: .01, v: t => Vm * Math.sin(w * t) }, { k: 'L', a: 1, b: 2, l: Ls }, { k: 'R', a: 1, b: 2, r: 40 * w * Ls }, { k: 'S', a: 2, b: 3, on: ts + (pir ? .008 : 0), off: 1e9 }, { k: 'T', a: 3, b: 4, z: o.z, tau, R: .03 * o.L }, { k: 'C', a: 4, b: 0, c: 1e-9 }, ...(pir ? [{ k: 'S', a: 2, b: 5, on: ts, off: 1e9 }, { k: 'R', a: 5, b: 3, r: o.rp }] : []), ...(o.arr ? [{ k: 'A', a: 4, b: 0, vr: o.vres * 1e3, al: 25 }] : [])], r = E.emt(pir ? 5 : 4, els, T, dt, { every: Math.max(1, Math.round(T / dt / 4000)) }); void Cl;
      const pts = q => r.out.map(p => [p[0] * 1e3, p[q] / Vm]); return { v1: pts(3), v2: pts(4), pk1: Math.max(...pts(3).map(p => Math.abs(p[1]))), pk: Math.max(...pts(4).map(p => Math.abs(p[1]))), tau: tau * 1e3, Vm: Vm / 1e3 };
    },
    vfd: o => { // pulse edge from a drive reaching a motor along a cable
      const v = 1.6e8, tau = Math.max(.5, o.L) / v, Vd = o.V * Math.SQRT2 * .95, tr = o.tr * 1e-6, dt = Math.min(tau / 10, tr / 10, 5e-8), T = Math.max(12 * tau, 6 * tr), r = E.emt(2, [{ k: 'V', a: 1, b: 0, r: 1, v: t => Vd * Math.min(1, t / tr) }, { k: 'T', a: 1, b: 2, z: o.z, tau, R: o.z * .08 }, { k: 'R', a: 2, b: 0, r: o.zm }, ...(o.filt ? [{ k: 'R', a: 2, b: 0, r: o.z }] : [])], T, dt, { every: Math.max(1, Math.round(T / dt / 3000)) }), p = q => r.out.map(x => [x[0] * 1e6, x[q]]); return { v1: p(1), v2: p(2), Vd, pk: Math.max(...p(2).map(x => x[1])), tau: tau * 1e6, lc: v * tr / 2, g: (o.zm - o.z) / (o.zm + o.z) };
    },
  };
})(globalThis);

// Complex numbers, linear algebra and shared helpers. Every engine file hangs its functions on globalThis.E.
(function (G) {
  const E = G.E = G.E || {};
  const cx = (re, im = 0) => ({ re, im });
  const C = E.C = {
    of: cx,
    add: (a, b) => cx(a.re + b.re, a.im + b.im),
    sub: (a, b) => cx(a.re - b.re, a.im - b.im),
    mul: (a, b) => cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re),
    div: (a, b) => { const d = b.re * b.re + b.im * b.im; return cx((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); },
    inv: a => { const d = a.re * a.re + a.im * a.im; return cx(a.re / d, -a.im / d); },
    conj: a => cx(a.re, -a.im),
    scale: (a, k) => cx(a.re * k, a.im * k),
    abs: a => Math.hypot(a.re, a.im),
    arg: a => Math.atan2(a.im, a.re),
    polar: (m, th) => cx(m * Math.cos(th), m * Math.sin(th)),
  };
  E.zeros = n => Array.from({ length: n }, () => Array.from({ length: n }, () => cx(0, 0)));

  // Inverse of a complex matrix (Gauss-Jordan with partial pivoting).
  E.cinv = A => {
    const n = A.length, re = [], im = [];
    for (let i = 0; i < n; i++) {
      re.push(new Float64Array(2 * n)); im.push(new Float64Array(2 * n));
      for (let j = 0; j < n; j++) { re[i][j] = A[i][j].re; im[i][j] = A[i][j].im; }
      re[i][n + i] = 1;
    }
    for (let k = 0; k < n; k++) {
      let p = k, best = 0;
      for (let i = k; i < n; i++) { const m = Math.hypot(re[i][k], im[i][k]); if (m > best) { best = m; p = i; } }
      if (best < 1e-300) throw new Error('The network matrix is singular');
      [re[k], re[p]] = [re[p], re[k]]; [im[k], im[p]] = [im[p], im[k]];
      const d = re[k][k] ** 2 + im[k][k] ** 2, ir = re[k][k] / d, ii = -im[k][k] / d;
      for (let j = k; j < 2 * n; j++) { const a = re[k][j], b = im[k][j]; re[k][j] = a * ir - b * ii; im[k][j] = a * ii + b * ir; }
      for (let i = 0; i < n; i++) if (i !== k) {
        const fr = re[i][k], fi = im[i][k]; if (!fr && !fi) continue;
        for (let j = k; j < 2 * n; j++) { re[i][j] -= fr * re[k][j] - fi * im[k][j]; im[i][j] -= fr * im[k][j] + fi * re[k][j]; }
      }
    }
    return A.map((_, i) => A.map((_, j) => cx(re[i][n + j], im[i][n + j])));
  };

  // Real linear solve, A x = b.
  E.solve = (A, b) => {
    const n = b.length, M = A.map((r, i) => { const x = new Float64Array(n + 1); for (let j = 0; j < n; j++) x[j] = r[j]; x[n] = b[i]; return x; });
    for (let k = 0; k < n; k++) {
      let p = k; for (let i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i;
      if (Math.abs(M[p][k]) < 1e-14) return null;
      [M[k], M[p]] = [M[p], M[k]];
      for (let i = k + 1; i < n; i++) { const f = M[i][k] / M[k][k]; if (f) for (let j = k; j <= n; j++) M[i][j] -= f * M[k][j]; }
    }
    const x = new Array(n);
    for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
    return x;
  };

  // Nelder-Mead minimiser, used for curve fits.
  E.minimise = (f, x0, step, iters = 400) => {
    const n = x0.length; let S = [x0, ...x0.map((_, i) => x0.map((v, j) => v + (i === j ? step[j] : 0)))].map(x => ({ x, f: f(x) }));
    for (let k = 0; k < iters; k++) {
      S.sort((a, b) => a.f - b.f);
      const c = x0.map((_, j) => S.slice(0, n).reduce((s, p) => s + p.x[j], 0) / n), w = S[n];
      const at = t => { const x = c.map((v, j) => v + t * (w.x[j] - v)); return { x, f: f(x) }; };
      const r = at(-1);
      if (r.f < S[0].f) { const e = at(-2); S[n] = e.f < r.f ? e : r; }
      else if (r.f < S[n - 1].f) S[n] = r;
      else { const q = at(0.5); if (q.f < w.f) S[n] = q; else S = S.map((p, i) => { if (!i) return p; const x = p.x.map((v, j) => S[0].x[j] + 0.5 * (v - S[0].x[j])); return { x, f: f(x) }; }); }
    }
    S.sort((a, b) => a.f - b.f); return S[0];
  };

  E.bisect = (f, lo, hi, n = 60) => { const s = Math.sign(f(lo)); for (let i = 0; i < n; i++) { const m = (lo + hi) / 2; if (Math.sign(f(m)) === s) lo = m; else hi = m; } return (lo + hi) / 2; };

  // Number to a readable string with about `d` significant digits.
  E.fmt = (x, d = 4) => {
    if (x === null || x === undefined || Number.isNaN(x)) return 'n/a';
    if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
    if (x === 0) return '0';
    const a = Math.abs(x);
    if (a < 1e-3 || a >= 1e7) { const [m, e] = x.toExponential(Math.max(0, d - 1)).split('e'); return (m + ' × 10^' + (+e)).replace('-', '−').replace('^-', '^−'); }
    const dec = Math.max(0, Math.min(8, d - 1 - Math.floor(Math.log10(a))));
    return x.toLocaleString('en-US', { maximumFractionDigits: dec }).replace('-', '−');
  };
})(globalThis);

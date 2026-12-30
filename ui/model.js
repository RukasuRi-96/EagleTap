// Element definitions, example networks, saved state and undo history.
(function (G) {
  const E = G.E, M = G.M = {};
  const yes = null;
  const prot = [ // protective device settings shared by every element
    ['p_kind', 'Protective device', 'sel', 'none', [['none', 'None'], ['relay', 'Relay and breaker'], ['fuse', 'Fuse (gG)'], ['mcb', 'Miniature breaker'], ['lvcb', 'LV breaker, electronic trip']]],
    ['p_curve', 'Curve', 'sel', 'IEC standard inverse', () => Object.keys(E.relayCurves), v => v.p_kind === 'relay'],
    ['p_is', 'Pickup', 'A', 200, yes, v => v.p_kind === 'relay'], ['p_tms', 'Time multiplier', '', .2, yes, v => v.p_kind === 'relay'], ['p_ih', 'Instantaneous (0 = off)', 'A', 0, yes, v => v.p_kind === 'relay'], ['p_cb', 'Breaker opening time', 's', .06, yes, v => v.p_kind === 'relay'],
    ['p_in', 'Rated current', 'A', 100, yes, v => ['fuse', 'mcb', 'lvcb'].includes(v.p_kind)], ['p_type', 'Type', 'sel', 'C', ['B', 'C', 'D'], v => v.p_kind === 'mcb'],
    ['p_ir', 'Long-time pickup', '× In', 1, yes, v => v.p_kind === 'lvcb'], ['p_tr', 'Long-time delay at 6 × Ir', 's', 8, yes, v => v.p_kind === 'lvcb'], ['p_isd', 'Short-time pickup', '× Ir', 6, yes, v => v.p_kind === 'lvcb'], ['p_tsd', 'Short-time delay', 's', .2, yes, v => v.p_kind === 'lvcb'], ['p_ii', 'Instantaneous (0 = off)', '× In', 0, yes, v => v.p_kind === 'lvcb'],
    ['p_icu', 'Breaking capacity', 'kA', 25, yes, v => v.p_kind !== 'none'],
  ];
  const VG = ['Dyn11', 'Dyn1', 'YNd11', 'YNd1', 'YNyn0', 'Dd0', 'Yy0'];
  M.def = {
    bus: { name: 'Bus', f: [['kv', 'Nominal voltage', 'kV', 11], ['w', 'Drawn length', '', 200]] },
    grid: { name: 'Grid supply', short: 'Grid', f: [['sk', 'Fault level, maximum', 'MVA', 500], ['skmin', 'Fault level, minimum', 'MVA', 350], ['xr', 'X/R ratio', '', 10], ['vpu', 'Voltage', 'pu', 1], ['z0z1', 'Z0/Z1 (0 = unearthed)', '', 1]] },
    gen: { name: 'Generator', short: 'Gen', bar: 'Generator', f: [['mva', 'Rating', 'MVA', 2], ['pmw', 'Output', 'MW', 1], ['mode', 'Control', 'sel', 'PV', [['PV', 'Holds voltage'], ['PQ', 'Holds power factor']]], ['vpu', 'Voltage set point', 'pu', 1, , v => v.mode === 'PV'], ['pf', 'Rated power factor', '', .8], ['qmax', 'Reactive limit, upper', 'Mvar', 1.2], ['qmin', 'Reactive limit, lower', 'Mvar', -.6], ['xd2', "Subtransient reactance X''d", '%', 16], ['x0', 'Zero-sequence X0', '%', 8], ['earthed', 'Star point earthed', 'chk', false], ['dy', 'For stability studies', 'h'], ['H', 'Inertia constant H', 's', 2], ['xd1', "Transient reactance X'd", '%', 25], ['xd', 'Synchronous reactance Xd', '%', 180], ['td0', "Field time constant T'd0", 's', 4], ['ka', 'Voltage regulator gain (0 = none)', '', 50], ['droop', 'Governor droop (0 = none)', '%', 4], ['tg', 'Governor time constant', 's', .5]] },
    tx: { name: 'Transformer', short: 'T', bar: 'Transformer', f: [['mva', 'Rating', 'MVA', 1], ['kv1', 'Primary voltage', 'kV', 11], ['kv2', 'Secondary voltage', 'kV', .4], ['vk', 'Impedance', '%', 6], ['xr', 'X/R ratio', '', 6], ['vg', 'Vector group', 'sel', 'Dyn11', VG], ['tap', 'Primary tap', '%', 0], ['ltc', 'Automatic tap changer', 'chk', false], ['vset', 'Target voltage', 'pu', 1, , v => v.ltc], ['z0z1', 'Z0/Z1', '', .95]] },
    cable: { name: 'Cable or line', short: 'C', bar: 'Cable', f: [['pick', 'Fill in from size', 'sel', '', [['', 'Keep my values'], ...[16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300, 400, 500, 630].flatMap(s => [['cu' + s, s + ' mm² copper'], ['al' + s, s + ' mm² aluminium']])]], ['km', 'Length', 'km', .5], ['par', 'Cables in parallel', '', 1], ['r', 'Resistance at 20 °C', 'Ω/km', .124], ['xl', 'Reactance', 'Ω/km', .1], ['c', 'Capacitance', 'nF/km', 300], ['amp', 'Rating of each', 'A', 360], ['tOp', 'Working temperature', '°C', 70], ['r0r1', 'R0/R1', '', 4], ['x0x1', 'X0/X1', '', 3.5], ['S', 'Conductor size', 'mm²', 150]] },
    tie: { name: 'Bus tie', short: 'Tie', f: [['amp', 'Rating', 'A', 1250]] },
    load: { name: 'Load', short: 'Load', f: [['kw', 'Active power', 'kW', 300], ['pf', 'Power factor', '', .9], ['df', 'Demand factor', '', 1], ['zpct', 'Constant-impedance share', '%', 0], ['cust', 'Customers', '', 1], ['prof', 'Daily profile', 'sel', 'Default', () => ['Default', ...Object.keys(E.profiles)]], ['lph', 'Connected to', 'sel', '3', () => E.loadPhases], ['sa', 'Share on phase A', '%', 40, , v => v.lph === 'U'], ['sb', 'Share on phase B', '%', 35, , v => v.lph === 'U']] },
    motor: { name: 'Induction motor', short: 'M', bar: 'Motor', f: [['kw', 'Shaft rating', 'kW', 200], ['qty', 'How many', '', 1], ['lf', 'Loading', 'pu', .85], ['pf', 'Power factor', '', .86], ['eff', 'Efficiency', '%', 95], ['poles', 'Poles', 'sel', 4, [2, 4, 6, 8]], ['lrc', 'Locked-rotor current', '× FLC', 6.5], ['pfst', 'Power factor at start', '', .25], ['tlr', 'Locked-rotor torque', '× rated', 1.6], ['tbd', 'Breakdown torque', '× rated', 2.5], ['slip', 'Rated slip', '%', 1.5], ['mH', 'Inertia constant H with load', 's', .8]] },
    drive: { name: 'Drive or rectifier', short: 'VSD', bar: 'Drive', f: [['kw', 'Active power', 'kW', 200], ['pf', 'Fundamental power factor', '', .95], ['df', 'Demand factor', '', 1], ['spec', 'Harmonic spectrum', 'sel', '6-pulse drive with choke', () => Object.keys(E.spectra)]] },
    cap: { name: 'Capacitor bank', short: 'Cap', bar: 'Capacitor', f: [['kvar', 'Rating', 'kvar', 200]] },
    filter: { name: 'Harmonic filter', short: 'Filter', f: [['kvar', 'Reactive output', 'kvar', 200], ['tune', 'Tuned to order', '', 4.7], ['qf', 'Quality factor', '', 40]] },
    pv: { name: 'Solar or battery inverter', short: 'PV', bar: 'Inverter', f: [['kw', 'Output', 'kW', 250], ['pf', 'Power factor (negative absorbs)', '', 1], ['ksc', 'Fault contribution', '× rated', 1.2], ['lph', 'Connected to', 'sel', '3', () => E.loadPhases.slice(0, 4)]] },
  };
  for (const k in M.def) if (k !== 'bus') M.def[k].f = [...M.def[k].f, ['ph', 'Protection', 'h'], ...prot];
  M.spec = t => [['name', 'Name', 'txt', ''], ...M.def[t].f];
  M.defaults = t => Object.fromEntries(M.def[t].f.filter(s => s[2] !== 'h' && s[0] !== 'pick').map(s => [s[0], s[3]]));
  // Device settings of an element in the form the protection engine reads, or null.
  M.dev = e => { if (!e || !e.p_kind || e.p_kind === 'none') return null; const d = { kind: e.p_kind, name: e.name, id: e.id, icu: e.p_icu }; for (const k in e) if (k.startsWith('p_') && !['p_kind', 'p_icu'].includes(k)) d[k.slice(2)] = e[k]; if (d.ih === 0) d.ih = null; return d; };
  M.bus = (n, id) => n.buses.find(b => b.id === id); M.el = (n, id) => n.elems.find(e => e.id === id) || M.bus(n, id);
  M.fillCable = (e, kv, code) => {
    const mat = code.slice(0, 2), S = +code.slice(2), dc = E.dcTyp[S]; e.S = S; e.r = E.R20[mat][S]; e.mat = mat;
    if (kv <= 1) { e.xl = .08; e.c = 0; e.amp = Math.round(E.lvBase(S, mat, 'XLPE', true, 'E')); return; }
    const ti = kv <= 7.2 ? 2.5 : kv <= 12 ? 3.4 : kv <= 17.5 ? 4.5 : kv <= 24 ? 5.5 : kv <= 36 ? 8 : 16, c = { ...E.cableDefaults, S, mat, dc, kvLL: kv, ti, tj: 2.2 }, g = E.cableBuild(c, 50), z = E.cableZ(c, g, 50, g.De, 'trefoil');
    e.xl = +z.X.toFixed(3); e.c = Math.round(z.C * 1000); e.amp = Math.round(E.ampacity({ f: 50, bond: 'both', rho: 1.2, Ta: 20, kind: 'buried', form: 'trefoil', depth: 800, circuits: [{ cable: c, x: 0 }] }).I[0]);
  };
  // Path of branches from a bus back to the source that feeds it.
  M.pathUp = (n, busId) => {
    const is = E.islands(n), k = n.buses.findIndex(b => b.id === busId), sl = k >= 0 && is.list[is.isl[k]].slack; if (!sl) return null;
    const br = n.elems.filter(e => E.isBranch(e.type) && e.on !== false), prev = { [sl.bus]: null }, q = [sl.bus]; while (q.length) { const a = q.shift(); for (const e of br) { const o = e.from === a ? e.to : e.to === a ? e.from : null; if (o && !(o in prev)) { prev[o] = { e, up: a }; q.push(o); } } }
    const out = []; let b = busId; while (prev[b]) { out.push({ e: prev[b].e, down: b, up: prev[b].up }); b = prev[b].up; } out.push({ e: sl, down: sl.bus, up: sl.bus }); return out;
  };

  // ---------- Examples ----------
  const yy = y => Math.round(y * .074) * 10, mk = (name, freq, buses, elems) => { const n = { name, freq, lvTol: 6, buses: buses.map(([id, nm, kv, x, y, w]) => ({ id, name: nm, kv, x, y: yy(y), w: w || 200 })), elems: elems.map(([id, type, nm, a, x, y, p]) => ({ id, type, on: true, ...M.defaults(type), name: nm, x, y: yy(y), ...(Array.isArray(a) ? { from: a[0], to: a[1] } : { bus: a }), ...p })) }; return n; };
  const R = (is, tms, curve, ih, icu) => ({ p_kind: 'relay', p_is: is, p_tms: tms, p_curve: curve || 'IEC standard inverse', p_ih: ih || 0, p_icu: icu || 25 });
  const L = (In, isd, tsd, ii, icu, ir) => ({ p_kind: 'lvcb', p_in: In, p_ir: ir || 1, p_tr: 8, p_isd: isd, p_tsd: tsd, p_ii: ii, p_icu: icu || 50 });
  M.examples = {
    factory: ['Factory supply, 33/11/0.4 kV', 'Two transformers, a large pump motor, drives and a capacitor bank. Good for every study.', () => mk('Factory supply', 50, [['b1', 'Intake', 33, 420, 120, 300], ['b2', 'Main', 11, 420, 320, 660], ['b3', 'Works LV', .4, 220, 620, 380], ['b4', 'Process LV', .4, 690, 620, 380], ['b5', 'Pump house', 11, 980, 480, 180]], [
      ['g', 'grid', 'Utility', 'b1', 420, 40, { sk: 750, skmin: 500, xr: 12, vpu: 1.01, ...R(300, .32, null, 0, 25) }],
      ['t1', 'tx', 'T1', ['b1', 'b2'], 420, 220, { mva: 10, kv1: 33, kv2: 11, vk: 8.5, xr: 16, vg: 'YNd11', ltc: true, vset: 1.01, ...R(220, .22, null, 3000) }],
      ['t2', 'tx', 'T2', ['b2', 'b3'], 270, 480, { mva: 1.6, vk: 6, xr: 7, ...R(130, .15, 'IEC very inverse', 1900) }],
      ['t3', 'tx', 'T3', ['b2', 'b4'], 690, 480, { mva: 1.6, vk: 6, xr: 7, ...R(130, .15, 'IEC very inverse', 1900) }],
      ['c2', 'cable', 'Pump feeder', ['b2', 'b5'], 980, 400, { km: 1.2, r: .268, xl: .11, c: 300, amp: 250, S: 70, ...R(140, .15, 'IEC very inverse', 1500) }],
      ['m1', 'motor', 'Pump', 'b5', 980, 570, { kw: 900, pf: .87, eff: 96, lrc: 5.5, tlr: .9, tbd: 2.3, slip: 1.1, ...R(65, .1, 'IEC extremely inverse', 550) }],
      ['l1', 'load', 'Workshops', 'b3', 100, 710, { kw: 520, pf: .86, ...L(1000, 6, .1, 8, 50, .9) }], ['m2', 'motor', 'Compressors', 'b3', 200, 710, { kw: 110, qty: 3, pf: .86, ...L(630, 9, .1, 12) }], ['l2', 'load', 'Offices', 'b3', 300, 710, { kw: 140, pf: .95, cust: 4, p_kind: 'fuse', p_in: 250, p_icu: 80 }],
      ['v1', 'drive', 'Drives', 'b4', 590, 710, { kw: 480, ...L(1000, 5, .1, 8, 50, .9) }], ['l3', 'load', 'Process heat', 'b4', 690, 710, { kw: 420, pf: .98, ...L(800, 5, .1, 8, 50) }], ['k1', 'cap', 'PFC bank', 'b4', 790, 710, { kvar: 200, p_kind: 'fuse', p_in: 400, p_icu: 80 }],
      ['s1', 'tie', 'LV tie', ['b3', 'b4'], 455, 620, { on: false, amp: 2500 }]])],
    radial: ['Simple radial feeder', 'One transformer, one cable, one board. The easiest place to begin.', () => mk('Simple radial', 50, [['b1', 'Supply', 11, 400, 140], ['b2', 'Main board', .4, 400, 340, 280], ['b3', 'Far board', .4, 400, 540, 240]], [
      ['g', 'grid', 'Utility', 'b1', 400, 50, { sk: 250, skmin: 150, ...R(100, .3) }], ['t1', 'tx', 'T1', ['b1', 'b2'], 400, 240, { mva: .5, vk: 4.5, xr: 4, p_kind: 'fuse', p_in: 50, p_icu: 31.5 }],
      ['l1', 'load', 'Board loads', 'b2', 540, 420, { kw: 120, pf: .9, p_kind: 'fuse', p_in: 250, p_icu: 80 }], ['c1', 'cable', 'Submain', ['b2', 'b3'], 400, 440, { km: .15, r: .193, xl: .08, c: 0, amp: 298, S: 95, ...L(250, 6, .1, 10, 36) }],
      ['l2', 'load', 'Far loads', 'b3', 340, 640, { kw: 100, pf: .88, p_kind: 'mcb', p_in: 63, p_type: 'C', p_icu: 10 }], ['m1', 'motor', 'Fan', 'b3', 460, 640, { kw: 37, pf: .86, eff: 93, lrc: 7, p_kind: 'fuse', p_in: 125, p_icu: 80 }]])],
    ring: ['Ring with embedded generator', 'A 20 kV ring, a generator that holds voltage, and an outage list worth studying.', () => mk('Distribution ring', 50, [['b1', 'Grid', 110, 420, 120], ['b2', 'Station', 20, 420, 310, 420], ['b3', 'North', 20, 180, 520, 260], ['b5', 'South', 20, 680, 520, 260], ['b4', 'Village LV', .4, 100, 740, 200]], [
      ['g', 'grid', 'Transmission', 'b1', 420, 40, { sk: 3000, skmin: 2000, vpu: 1.02, ...R(300, .3) }], ['t1', 'tx', 'T1', ['b1', 'b2'], 420, 215, { mva: 25, kv1: 110, kv2: 21, vk: 12, xr: 24, vg: 'YNd11', tap: 2.5, ...R(170, .25) }],
      ['c1', 'cable', 'North line', ['b2', 'b3'], 250, 415, { km: 5, r: .161, xl: .117, c: 273, amp: 362, S: 185, ...R(400, .15) }], ['c3', 'cable', 'South line', ['b2', 'b5'], 600, 415, { km: 4, r: .161, xl: .117, c: 273, amp: 362, S: 185, ...R(400, .15) }], ['c2', 'cable', 'Ring link', ['b3', 'b5'], 430, 520, { km: 3, r: .161, xl: .117, c: 273, amp: 362, S: 185, ...R(400, .1) }],
      ['t2', 'tx', 'T2', ['b3', 'b4'], 100, 630, { mva: .63, kv1: 20, vk: 6, xr: 4, p_kind: 'fuse', p_in: 40, p_icu: 31.5 }], ['gg', 'gen', 'Biogas plant', 'b3', 270, 620, { mva: 8, pmw: 5, vpu: 1.01, qmax: 4.8, qmin: -3, ...R(280, .1) }],
      ['l1', 'load', 'Village', 'b4', 100, 830, { kw: 400, cust: 180, ...L(800, 5, .1, 0, 36) }], ['l2', 'load', 'Industrial estate', 'b5', 620, 620, { kw: 6000, pf: .95, cust: 12, ...R(260, .05) }], ['m1', 'motor', 'Mill', 'b5', 760, 620, { kw: 2000, pf: .88, eff: 96, lrc: 5, tlr: .9, tbd: 2.2, slip: 1, ...R(90, .1, 'IEC very inverse', 600) }]])],
    solar: ['Building with solar and standby set', 'Reverse power, voltage rise and electronic loads on a 415 V board.', () => mk('Solar building', 50, [['b1', 'Supply', 11, 420, 140], ['b2', 'Main switchboard', .415, 420, 340, 460], ['b3', 'Roof solar board', .415, 720, 540, 220], ['b4', 'Server room', .415, 180, 540, 220]], [
      ['g', 'grid', 'Utility', 'b1', 420, 50, { sk: 200, skmin: 120, ...R(100, .3) }], ['t1', 'tx', 'T1', ['b1', 'b2'], 420, 240, { mva: .75, kv2: .415, vk: 5, xr: 5, p_kind: 'fuse', p_in: 80, p_icu: 31.5 }],
      ['gg', 'gen', 'Standby set', 'b2', 620, 270, { on: false, mva: .5, pmw: .2, qmax: .3, qmin: -.1, earthed: true, ...L(800, 3, .1, 0, 36) }], ['l1', 'load', 'Cooling', 'b2', 420, 430, { kw: 180, pf: .85, ...L(400, 6, .1, 10, 36) }],
      ['c1', 'cable', 'Solar cable', ['b2', 'b3'], 600, 440, { km: .18, r: .0991, xl: .08, c: 0, amp: 456, S: 185, ...L(500, 5, .1, 8, 36) }], ['pv', 'pv', 'Roof solar', 'b3', 720, 640, { kw: 280, p_kind: 'fuse', p_in: 500, p_icu: 80 }],
      ['c2', 'cable', 'Server feeder', ['b2', 'b4'], 240, 440, { km: .06, r: .193, xl: .08, c: 0, amp: 298, S: 95, ...L(250, 6, .1, 10, 36) }], ['v1', 'drive', 'Servers', 'b4', 120, 640, { kw: 90, spec: 'Electronic single-phase loads', p_kind: 'fuse', p_in: 160, p_icu: 80 }], ['l2', 'drive', 'LED lighting', 'b4', 240, 640, { kw: 25, spec: 'LED lighting', p_kind: 'mcb', p_in: 50, p_type: 'C', p_icu: 10 }]])],
    blank: ['Blank sheet', 'Start from nothing and draw your own.', () => mk('Untitled network', 50, [], [])],
  };
  M.load = k => M.examples[k][2]();

  // ---------- State ----------
  const KEY = 'eagletap.v1'; const S = M.S = { v: 1, net: null, tools: {}, studio: null, opts: {}, done: {}, quiz: {}, sched: [] };
  M.hist = []; M.fut = []; let last = null;
  M.commit = () => { const j = JSON.stringify(S.net); if (last && last !== j) { M.hist.push(last); if (M.hist.length > 80) M.hist.shift(); M.fut = []; } last = j; M.touch(); };
  M.undo = () => { if (M.hist.length) { M.fut.push(last); last = M.hist.pop(); S.net = JSON.parse(last); M.touch(); return true; } };
  M.redo = () => { if (M.fut.length) { M.hist.push(last); last = M.fut.pop(); S.net = JSON.parse(last); M.touch(); return true; } };
  M.setNet = n => { S.net = n; M.commit(); };
  let tm; M.onsave = () => {}; M.touch = () => { clearTimeout(tm); tm = setTimeout(M.flush, 300); };
  M.flush = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); M.onsave(true); } catch { M.onsave(false); } };
  // Accept a saved project only when its shape is right.
  M.valid = n => n && Array.isArray(n.buses) && Array.isArray(n.elems) && n.buses.every(b => typeof b.id === 'string' && b.kv > 0 && Number.isFinite(b.x) && Number.isFinite(b.y)) && n.elems.every(e => typeof e.id === 'string' && M.def[e.type] && (E.isBranch(e.type) ? M.bus(n, e.from) && M.bus(n, e.to) : M.bus(n, e.bus)));
  M.adopt = o => { if (!o || !M.valid(o.net)) return false; o.net.elems = o.net.elems.map(e => ({ ...M.defaults(e.type), ...e })); o.net.freq = +o.net.freq || 50; Object.assign(S, { tools: {}, opts: {}, done: {}, quiz: {}, sched: [], studio: null }, o); if (last) M.commit(); else last = JSON.stringify(S.net); return true; };
  M.boot = () => { try { if (M.adopt(JSON.parse(localStorage.getItem(KEY)))) return; } catch { /* nothing saved */ } S.net = M.load('factory'); last = JSON.stringify(S.net); };
  M.uid = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
})(globalThis);

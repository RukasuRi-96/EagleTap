// Reference network used on the accuracy page. The same data was solved in pandapower.
globalThis.REFNET={name:'t',freq:50,lvTol:10,buses:[{id:'b1',name:'HV',kv:110},{id:'b2',name:'MV',kv:20},{id:'b3',name:'MV2',kv:20},{id:'b4',name:'LV',kv:0.4},{id:'b5',name:'M',kv:20}],
elems:[{id:'g',type:'grid',name:'G',bus:'b1',sk:3000,skmin:2000,xr:10,vpu:1.02,z0z1:1},
{id:'t1',type:'tx',name:'T1',from:'b1',to:'b2',mva:25,kv1:110,kv2:21,vk:12,xr:24,tap:2.5,vg:'YNd11'},
{id:'c1',type:'cable',name:'C1',from:'b2',to:'b3',km:5,r:.161,xl:.117,c:273,amp:362},
{id:'c2',type:'cable',name:'C2',from:'b3',to:'b5',km:3,r:.161,xl:.117,c:273,amp:362},
{id:'c3',type:'cable',name:'C3',from:'b2',to:'b5',km:4,r:.161,xl:.117,c:273,amp:362},
{id:'t2',type:'tx',name:'T2',from:'b3',to:'b4',mva:.63,kv1:20,kv2:.4,vk:6,xr:4.05,tap:0,vg:'Dyn11',z0z1:1},
{id:'l1',type:'load',name:'L1',bus:'b4',kw:400,pf:.9},{id:'l2',type:'load',name:'L2',bus:'b5',kw:6000,pf:.95},
{id:'m',type:'motor',name:'M',bus:'b5',kw:2000,pf:.88,eff:96,lrc:5,poles:4,qty:1},
{id:'gg',type:'gen',name:'GG',bus:'b3',mva:8,pmw:5,vpu:1.01,mode:'PV',xd2:16,pf:.8,qmax:99,qmin:-99}]};

// Two more reference networks for the accuracy page: an unbalanced LV feeder, and the WSCC nine-bus stability system.
(function (G) {
  const ld = (id, bus, kw, pf, x = {}) => ({ id, type: 'load', name: id, bus, kw, pf, df: 1, ...x });
  G.REF3 = { freq: 50, lvTol: 6, buses: [['a', 20], ['b', .4], ['c', .4]].map(([id, kv]) => ({ id, name: id, kv })), elems: [{ id: 'g', type: 'grid', name: 'g', bus: 'a', sk: 1e6, skmin: 1e6, xr: 10, vpu: 1, z0z1: 1 }, { id: 't', type: 'tx', name: 't', from: 'a', to: 'b', mva: .63, kv1: 20, kv2: .4, vk: 6, xr: 4, vg: 'Dyn11', tap: 0, z0z1: 1 }, { id: 'l', type: 'cable', name: 'l', from: 'b', to: 'c', km: .2, par: 1, r: .161, xl: .08, c: 0, amp: 400, tOp: 20, r0r1: 4, x0x1: 3.5 }, ld('1', 'c', 100, .9, { lph: 'U', sa: 60, sb: 30 }), ld('2', 'b', 40, .95, { lph: 'B' }), ld('3', 'c', 20, 1, { lph: 'AB' })] };
  const line = (id, from, to, r, x, b) => ({ id, type: 'cable', name: id, from, to, km: 1, par: 1, r: r * 529, xl: x * 529, c: b / 529 / (120 * Math.PI) * 1e9, amp: 1e4, tOp: 20 }), tx = (id, from, to, x, kv1) => ({ id, type: 'tx', name: id, from, to, mva: 100, kv1, kv2: 230, vk: x * 100, xr: 1e6, vg: 'YNyn0', tap: 0 }), gen = (id, bus, mva, pmw, vpu, x, H) => ({ id, type: 'gen', name: id, bus, mva, pmw, mode: 'PV', vpu, qmax: 900, qmin: -900, xd1: x * mva, H: H * 100 / mva, xd2: 10, pf: .85 }), pq = (id, bus, p, q) => ld(id, bus, p * 1000, p / Math.hypot(p, q));
  G.WSCC9 = { freq: 60, lvTol: 6, buses: [16.5, 18, 13.8, 230, 230, 230, 230, 230, 230].map((kv, i) => ({ id: String(i + 1), name: String(i + 1), kv })), elems: [gen('g1', '1', 1000, 71.6, 1.04, .0608, 23.64), gen('g2', '2', 192, 163, 1.025, .1198, 6.4), gen('g3', '3', 128, 85, 1.025, .1813, 3.01), tx('t1', '1', '4', .0576, 16.5), tx('t2', '2', '7', .0625, 18), tx('t3', '3', '9', .0586, 13.8), line('45', '4', '5', .01, .085, .176), line('46', '4', '6', .017, .092, .158), line('57', '7', '5', .032, .161, .306), line('69', '9', '6', .039, .17, .358), line('78', '7', '8', .0085, .072, .149), line('89', '9', '8', .0119, .1008, .209), pq('l5', '5', 125, 50), pq('l6', '6', 90, 30), pq('l8', '8', 100, 35)] };
})(globalThis);

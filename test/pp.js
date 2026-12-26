require('../engine/core.js');require('../engine/network.js');const n=require('./net1.js');
const r=E.loadFlow(n);console.log('LF',r.ok,r.iter,r.vm.map(x=>x.toFixed(5)),r.va.map(x=>x.toFixed(4)),'loss',r.loss.toFixed(5),r.src.g);
for(const m of[true,false]){const s=E.shortCircuit(n,m);for(const b of s.buses)console.log(m?'max':'min',b.id,'ik3',b.ik3.toFixed(4),'ip',b.ip.toFixed(4),'ik2',b.ik2.toFixed(4),'ik1',b.ik1.toFixed(4),'ib',b.ib.toFixed(4),'ik',b.ik.toFixed(3))}

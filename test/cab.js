require('../engine/core.js');require('../engine/cable.js');
// IEC 60502-2 style 6/10 kV single-core XLPE, screened (PVC/PE), 20 °C ground, 1.5 K.m/W, 0.8 m
const mk=(S,mat)=>({...E.cableDefaults,S,mat,dc:E.dcTyp[S],kvLL:10,ti:3.4,tcs:.6,tis:.6,scrA:S<=120?16:S<=240?25:35,tj:1.8+S/400,jac:'PE'});
const ref={50:196,95:285,150:361,240:469,400:590};
for(const S in ref){const i={f:50,bond:'both',rho:1.5,Ta:20,kind:'buried',form:'trefoil',depth:800,circuits:[{cable:mk(+S,'cu'),x:0}]};const a=E.ampacity(i);console.log(S,a.I[0].toFixed(0),'ref',ref[S],'T',a.S.map(s=>s.Tc.toFixed(1)),'l1',a.S[0].l1.toFixed(3))}
const base={f:50,bond:'single',rho:1,Ta:20,kind:'buried',form:'flat',s:300,depth:1000,circuits:[{cable:E.cableLibrary[3],x:0}]};
let a=E.ampacity(base);console.log('132kV',a.I[0],a.S.map(s=>[s.Tc.toFixed(1),s.L.l1e.toFixed(3),s.r.ys.toFixed(3)]));
const d={...base,kind:'duct',form:'trefoil',duct:{type:'Plastic duct',di:180,do:200},bank:{on:true,w:900,h:700,rho:1,depth:1200}};console.log('duct',E.ampacity(d).I);
console.log('air',E.ampacity({...base,kind:'air',Ta:30,solar:0,form:'trefoil'}).I, 'solar',E.ampacity({...base,kind:'air',Ta:30,solar:1000,form:'trefoil'}).I);
for(const c of [4,5])console.log(E.cableLibrary[c].name,E.ampacity({...base,rho:1.5,depth:800,circuits:[{cable:E.cableLibrary[c],x:0}]}).I);
const two={...base,circuits:[{cable:E.cableLibrary[0],x:0},{cable:E.cableLibrary[1],x:900}]};console.log(E.ampacity(two).I,E.ampacity(two,'each').I);
console.log('dry',E.ampacity({...base,dry:{on:true,rho:2.5,tcrit:50}}).I);
const pr=[.4,.35,.3,.3,.35,.4,.5,.7,.85,.9,.95,1,.95,.9,.9,.85,.9,1,1,.95,.8,.7,.6,.5];const c=E.cyclic(base,pr);console.log('M',c.M,c.lf,Math.max(...c.resp),c.tr.final,c.tr.rise(3e9));
console.log('emerg',E.emergency(base,.7,3,105).I,E.scRating('cu',240,1,90,250,'XLPE'));

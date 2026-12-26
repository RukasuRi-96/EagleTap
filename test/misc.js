for(const f of['core','cable','protect','lv','field'])require('../engine/'+f+'.js');
const b={Lx:70,Ly:70,nx:11,ny:11,h:.5,d:10,rho:400,rhos:2500,hs:.102,ts:.5,tc:.5,kg:70,If:3.18,Sf:.6,Df:1,nr:0,Lr:7.5,perim:true,mat:'Hard-drawn copper'};
let r=E.grid80(b);console.log('IEEE80 B1: Etouch838 Estep2686 Rg2.78 GPR5304 Em1002',r.Et,r.Es,r.Rg,r.GPR,r.Em,r.Km,r.Ki);
r=E.grid80({...b,nr:20});console.log('B2: Rg2.75 GPR5247 Em747 Es549',r.Rg,r.GPR,r.Em,r.Esg);
console.time('bem');const g=E.gridBEM(b);console.timeEnd('bem');console.log('BEM Rg',g.Rg,'mesh corner',(1-g.v(3.5,3.5))*5304, 'over cond',g.v(35,35),'far',g.v(1000,35)*g.Rg,400/(2*Math.PI*965)/g.Rg*g.Rg);
const p=[1,2,3,5,7,10,15,20].map(a=>[a,E.wenner(100,400,3,a)]);console.log(E.soilFit(p));
console.log('738 Drake 2012: qc 81.9 qr 39.1 qs 22.4 I 1025',E.ieee738({D:28.14,Tc:100,Ta:40,V:.61,ang:90,H:0,eps:.8,alpha:.8,lat:30,day:161,hour:11,az:90,sun:true,R25:.07283,R75:.08688}));
const L=E.line({cond:'Drake 795 ACSR',f:60,xa:0,ya:15,xb:6,yb:15,xc:12,yc:15,nb:1,sb:.4,rho:100,L:100,kv:138,P:80,pf:.95});console.log(L.R,L.X,L.B,L.R0,L.X0,L.Zc,L.SIL,L.Vs,L.reg,L.eff);
console.log(E.sag({m:1.628,S:300,A:468.6,Em:80,ice:0,D:28.14,wind:0,T0:28,al:19.3,t0:15}).at(75,1.628*9.81));
const s=E.smib({f:60,H:5,Xd:.3,Xt:.2,Xl:.6,P:.8,V:1,Vt:1.05,where:0,Zf:0});console.log(s.Em,s.d0*57.3,s.dcr*57.3,s.tcr,s.sim(s.tcr-.004).st,s.sim(s.tcr+.004).st,s.P1,s.P2,s.P3);
console.log(E.dispatch([[500,5.3,.004,200,450],[400,5.5,.006,150,350],[200,5.8,.009,100,225]],975));
console.log('AF',(a=>[a.Ia,a.Ei,a.afb])(E.arcFlash({V:480,Ibf:30,G:32,x:1.473,D:610,box:1,grounded:true,t:.2})),(a=>[a.Ia,a.Ei,a.afb])(E.arcFlash({V:13800,Ibf:20,G:153,x:.973,D:910,box:1,grounded:true,t:.2})),E.dcArc({V:250,Ibf:20,G:25,D:455,t:.3,box:0}));
const o={ph:3,V:400,Ib:90,pf:.9,In:100,dev:'MCB type C',mat:'cu',ins:'XLPE',method:'E',Ta:30,rs:2.5,group:1,L:60,vd:3,Ze:.05,Ik:10,tsc:.1,tdis:5,h3:0};
const z=E.lvSize(o);console.log(z.ok,z.best,z.why);
// fit error vs typical full columns
const S=[1.5,2.5,4,6,10,16,25,35,50,70,95,120,150,185,240,300],T={'XLPE3':{C:[22,30,40,52,71,96,119,147,179,229,278,322,371,424,500,576],B1:[20,28,37,48,66,88,117,144,175,222,269,312,342,384,450,514],E:[23,32,42,54,75,100,127,158,192,246,298,346,399,456,538,621]},'PVC2':{C:[19.5,27,36,46,63,85,112,138,168,213,258,299,344,392,461,530],B2:[16.5,23,30,38,52,69,90,111,133,168,201,232,258,294,344,394]}};
for(const k in T)for(const m in T[k]){const e=S.map((s,i)=>E.lvBase(s,'cu',k.slice(0,-1),k.endsWith('3'),m)/T[k][m][i]-1);console.log(k,m,(Math.min(...e)*100).toFixed(1),(Math.max(...e)*100).toFixed(1))}
console.log(E.coordinate({kind:'fuse',in:63},{kind:'relay',curve:'IEC very inverse',is:200,tms:.3},4000,.3),E.inrush({f:50,res:.6,ang:0,sat:1.2,xair:.25,r:.01,cyc:8}).pk);
console.log(E.pull([{kind:'s',L:50},{kind:'bend',a:90,R:1.5},{kind:'s',L:50}],5,.35,1.2,500,50,3));

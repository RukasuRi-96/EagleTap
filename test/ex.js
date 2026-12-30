for(const f of['core','network','cable','protect','lv','field','arc18','phase','dynamic','ground','cable2','dc','emt'])require('../engine/'+f+'.js');require('../ui/kit.js');require('../ui/model.js');require('../ui/refnet.js');require('../ui/learn.js');
const X=Object.fromEntries(N.ex.map(x=>[x[0],x]));const r=N.refs();console.log('refs',r.filter(x=>x.ok).length,r.length,r.filter(x=>!x.ok).map(x=>x.n+x.v));
const t=(id,...muts)=>{const n=M.load(X[id][2]);if(X[id][7])X[id][7](n);M.S.net=n;M.S.opts={};console.log(id,'start',X[id][6](n));for(const m of muts){m(n,i=>n.elems.find(e=>e.id===i));console.log('   ->',X[id][6](n));}};
t('volt',(n,e)=>{M.fillCable(e('c1'),.4,'cu185')},(n,e)=>{e('t1').tap=-2.5});
t('n1',(n,e)=>{e('s1').on=true},(n,e)=>{e('t2').mva=e('t3').mva=2.5});
t('harm',(n,e)=>{e('k1').on=false},(n,e)=>{n.elems.push({...M.defaults('filter'),id:'f',type:'filter',bus:'b4',on:true,kvar:200})},(n,e)=>{e('v1').spec='Active front end'});
t('start',()=>{M.S.opts.ms={method:'soft'}},()=>{M.S.opts.ms={method:'star'}},()=>{M.S.opts.ms={method:'auto',tap:65}},()=>{M.S.opts.ms={method:'auto',tap:80}},()=>{M.S.opts.ms={method:'soft',limit:4.5}},()=>{M.S.opts.ms={method:'vfd'}});
t('grade',(n,e)=>{Object.assign(e('c1'),{p_ii:0})});
t('arc',(n,e)=>{Object.assign(e('t1'),{p_kind:'relay',p_curve:'IEC extremely inverse',p_is:45,p_tms:.05,p_ih:0})},(n,e)=>{Object.assign(e('t1'),{p_ih:300})});

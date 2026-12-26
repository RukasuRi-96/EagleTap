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

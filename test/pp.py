import pandapower as pp, pandapower.shortcircuit as sc, math, warnings; warnings.filterwarnings('ignore')
def build(gen=True):
    n=pp.create_empty_network(sn_mva=100); b=[pp.create_bus(n,v) for v in (110,20,20,.4,20)]
    pp.create_ext_grid(n,b[0],vm_pu=1.02,s_sc_max_mva=3000,s_sc_min_mva=2000,rx_max=.1,rx_min=.1,x0x_max=1,r0x0_max=.1,x0x_min=1,r0x0_min=.1)
    def tx(h,l,s,v1,v2,vk,xr,tap,vg):
        pp.create_transformer_from_parameters(n,h,l,sn_mva=s,vn_hv_kv=v1,vn_lv_kv=v2,vk_percent=vk,vkr_percent=vk/math.hypot(1,xr),pfe_kw=0,i0_percent=0,shift_degree=0,tap_side='hv',tap_neutral=0,tap_pos=1 if tap else 0,tap_step_percent=tap or 1,tap_min=-1,tap_max=1,tap_changer_type='Ratio',vector_group=vg,vk0_percent=vk,vkr0_percent=vk/math.hypot(1,xr),mag0_percent=100,mag0_rx=0,si0_hv_partial=.9)
    tx(b[0],b[1],25,110,21,12,24,2.5,'YNd'); tx(b[2],b[3],.63,20,.4,6,4.05,0,'Dyn')
    for i,j,l in((1,2,5),(2,4,3),(1,4,4)): pp.create_line_from_parameters(n,b[i],b[j],l,.161,.117,273,.362,r0_ohm_per_km=.644,x0_ohm_per_km=.4095,c0_nf_per_km=0,endtemp_degree=160)
    pp.create_load(n,b[3],.4,.4*math.tan(math.acos(.9))); pp.create_load(n,b[4],6,6*math.tan(math.acos(.95)))
    pp.create_motor(n,b[4],pn_mech_mw=2,cos_phi=.88,efficiency_n_percent=96,efficiency_percent=96,lrc_pu=5,rx=.15,vn_kv=20,cos_phi_n=.88)
    if gen: pp.create_gen(n,b[2],5,vm_pu=1.01,sn_mva=8,vn_kv=20,xdss_pu=.16,rdss_ohm=.07*.16*400/8,cos_phi=.8,power_station_trafo=float('nan'))
    return n
n=build(); pp.runpp(n,tolerance_mva=1e-9); print(n.res_bus.vm_pu.round(5).tolist(),n.res_bus.va_degree.round(4).tolist(),'loss',(n.res_line.pl_mw.sum()+n.res_trafo.pl_mw.sum()).round(5),n.res_ext_grid.values)
for case in('max','min'):
  for f in('3ph','2ph','1ph'):
    n=build(f!='1ph')
    try:
      sc.calc_sc(n,fault=f,case=case,ip=f=='3ph',ith=False,lv_tol_percent=10); print(case,f,n.res_bus_sc.iloc[:,:2].round(4).values.tolist())
    except Exception as e: print(case,f,repr(e)[:200])

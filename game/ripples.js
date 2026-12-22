export const variants={
compactRippleGW:{tiers:[1,2],shader:`
var<storage,read> capillary:array<vec2u>;
fn byteFlowGW(v:vec2f)->u32{return pack4x8snorm(vec4f(v/8.,0.,0.))&65535u;}
fn flowByteGW(c:u32)->vec2f{return unpack4x8snorm(c).xy*8.;}
fn keptFlowGW(v:vec2f)->vec2f{return flowByteGW(byteFlowGW(v));}
fn openCapGW(c:vec2u)->vec4f{return vec4f(bitcast<f32>(c.x),unpack2x16float(c.y).x,flowByteGW(c.y>>16u));}
fn capGW(i:u32)->vec4f{return openCapGW(capillary[i]);}
fn capStepGW(old:vec2u,i:u32,dt:f32)->vec2u{let v=wavelet(openCapGW(old),i,dt);return vec2u(bitcast<u32>(v.x),(pack2x16float(vec2f(v.y,0.))&65535u)|(byteFlowGW(v.zw)<<16u));}
`},
compactOpticsGW:{tiers:[1,2],shader:`
var<storage,read_write> optics:array<vec2u>;
fn opGetGW(i:u32)->vec4f{let a=optics[i];let z=bitcast<f32>(a.y);return vec4f(unpack2x16float(a.x),abs(z),select(0.,1.,z>0.));}
fn opPutGW(i:u32,v:vec4f){optics[i]=vec2u(pack2x16float(v.xy),bitcast<u32>(select(-v.z,v.z,v.w>.5)));}
`}}
export const shader=`
fn wrapRippleB(j:vec2i)->vec2i{
 let a=j%768;return select(a,a+768,a<vec2i(0));}
fn rippleSlotB(j:vec2i)->u32{
 let a=wrapRippleB(j+vec2i(round(gridB()*24.)));return u32(a.x+768*a.y);}
fn localRippleB(i:u32)->vec2i{
 return wrapRippleB(vec2i(i32(i%768u),i32(i/768u))-vec2i(round(gridB()*24.)));}

fn priorRippleGW(j:vec2i,k:i32,shift:vec2i)->vec4f{
 let prior=j+shift;
 if any(prior<vec2i(0))||any(prior>=vec2i(768)){return vec4f(0.);}
 return capGW(u32(k));}
var<storage,read> capillary:array<vec4f>;
fn capGW(i:u32)->vec4f{return capillary[i];}
fn capStepGW(old:vec4f,i:u32,dt:f32)->vec4f{return wavelet(old,i,dt);}
fn keptFlowGW(v:vec2f)->vec2f{return v;}
var<storage,read_write> optics:array<array<f32,3>>;
fn opGetGW(i:u32)->vec4f{let a=optics[i];return vec4f(a[0],a[1],abs(a[2]),select(0.,1.,a[2]>0.));}
fn opPutGW(i:u32,v:vec4f){optics[i]=array<f32,3>(v.x,v.y,select(-v.z,v.z,v.w>.5));}
fn ixR(j:vec2i)->u32{let c=vec2u(clamp(j,vec2i(0),vec2i(767)));return c.x+c.y*768u;}

fn rippleBatchGW(i:u32){if i<147456u{if tierGW()!=1u||!restTickGW(){rippleInputsGW(i);}}else{columnSumGW(i-147456u);}}
fn rippleInputsGW(i:u32){let cell=shore[i];let h=cell.y;
 if h<.002{alignedfizz[294912u+i]=vec4f(0.);return;}
 let j=vec2i(i32(i%384u),i32(i/384u));let dx=vec2i(1,0);
 let flags=vec4<bool>(shore[idx(j-dx)].y>.002,shore[idx(j+dx)].y>.002,shore[idx(j-dx.yx)].y>.002,shore[idx(j+dx.yx)].y>.002);
 let code=dot(select(vec4u(0u),vec4u(1u,2u,4u,8u),flags),vec4u(1u));

 let ahead=shore[idx(j+vec2i(0,2))];let behind=shore[idx(j-vec2i(0,2))];
 let drop=behind.x+behind.y-ahead.x-ahead.y;
 let exposed=drop>.012&&h>.18&&controls[7].w>=1000.;
 alignedfizz[294912u+i]=vec4f(h,length(curGW(i).xy),openSeaB(cell.x),f32(code+select(0u,16u,exposed)));}
fn wetRippleGW(i:u32){let base=vec2i(i32(i%48u),i32(i/48u))*8;var wet=0u;

 for(var y=-1;y<=8;y++){for(var x=-1;x<=8;x++){if shore[idx(base+vec2i(x,y))].y>=.002{wet=1u;break;}}if wet!=0u{break;}}
 dryBlocksGW[2304u+i]=wet;}

fn noRipplesGW(j:vec2i)->bool{let tile=vec2u(j)/16u;return dryBlocksGW[2304u+tile.y*48u+tile.x]==0u;}
fn wavelet(unused:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);let j=localRippleB(i);if noRipplesGW(j){return vec4f(0.);}
 let site=u32(j.x/2+384*(j.y/2));let patchInfo=alignedfizz[294912u+site];let h=patchInfo.x;
 if h<.002||controls[3].w>0.{return vec4f(0.);}
 let tick=min(.0372,dt);let flow=curGW(site);let speed=patchInfo.y;
 let vel=flow.xy/(1.+speed*1.32);

 let shift=vec2i(round((gridB()-alignedshore[select(147457u,147458u,tierGW()==1u)].xy)*24.));
 let k=i32(i);let col=i%768u;
 let dx=vec2i(select(-1,767,col==0u),select(1,-767,col==767u));
 let dy=vec2i(select(-768,589056,i<768u),select(768,-589056,i>=589056u));
 let left=i32(j.x>0);let right=i32(j.x<767);let down=i32(j.y>0);let up=i32(j.y<767);
 let ox=dx*vec2i(left,right);let oy=dy*vec2i(down,up);
 let back=vel<vec2f(0.);let f=abs(vel)*(24.*tick);
 let diagonal=k+select(ox.x,ox.y,back.x)+select(oy.x,oy.y,back.y);
 var old=unused;var l=capGW(u32(k+ox.x));var r=capGW(u32(k+ox.y));
 var b=capGW(u32(k+oy.x));var u=capGW(u32(k+oy.y));var diag=capGW(u32(diagonal));
 if any(shift!=vec2i(0)){
  let prior=j+shift;
  if any(prior<vec2i(1))||any(prior>vec2i(766)){
   old=priorRippleGW(j,k,shift);
   l=priorRippleGW(j-vec2i(left,0),k+ox.x,shift);r=priorRippleGW(j+vec2i(right,0),k+ox.y,shift);
   b=priorRippleGW(j-vec2i(0,down),k+oy.x,shift);u=priorRippleGW(j+vec2i(0,up),k+oy.y,shift);
   diag=priorRippleGW(j+select(vec2i(-left,-down),vec2i(right,up),back),diagonal,shift);}}
 let prev=mix(mix(old,select(l,r,back.x),f.x),mix(select(b,u,back.y),diag,f.x),f.y);

 let parity=(j%2)==vec2i(1);let d=select(vec2i(-1),vec2i(1),parity);
 let wetX=(u32(patchInfo.w)&select(1u,2u,parity.x))!=0u;
 let wetY=(u32(patchInfo.w)&select(4u,8u,parity.y))!=0u;
 let inner=select(vec2f(r.x,u.x),vec2f(l.x,b.x),parity);
 let outer=select(vec2f(l.x,b.x),vec2f(r.x,u.x),parity);
 let sameCell=select(vec2f(0.),inner-old.x,h>.002);
 let lap=dot(vec2f(1.),sameCell+select(vec2f(0.),outer-old.x,vec2<bool>(wetX,wetY)));
 let p=(vec2f(j)+.5)/24.-16.+gridB();let t=controls[1].x;

 let seaWeight=patchInfo.z;
 let wind=vec2f(.11,.31)*smoothstep(.45,.9,h)*seaWeight;
 let airFlow=vel+wind;let strength=length(airFlow);let dir=airFlow/(.12+strength);
 var drive=0.;let deepChop=smoothstep(.22,.94,h);
 if h>.22{
 let breeze=seaWeight*smoothstep(.44,.94,h)*(1.-smoothstep(.32,1.35,speed));
 let gustA=sin(dot(p,vec2f(5.8,8.1))-9.9*t+1.5*foamNoise(p*.9));
 let gustB=sin(dot(p,vec2f(-8.4,4.2))-9.55*t+2.*foamNoise(p*1.3));
 drive=breeze*(.085*gustA+.064*gustB)+deepChop*(.12*gustA+.094*gustB);}
 if strength>.025{
 let grains=vec2f(foamNoise(p*6.),foamNoise(p.yx*5.1+12.))-.5;
 drive+=mix(.24,1.,smoothstep(.12,.65,h))*(1.-.88*deepChop)*smoothstep(.025,.23,strength)*dot(dir,grains)*(1.08+2.78*min(1.,speed)+1.04*flow.z)*sin(t*16.+foamNoise(p*2.)*6.);}
 let shear=dot(keptFlowGW(flow.xy)-prev.zw,dir);
 let rate=(prev.y+tick*(lap*194.-prev.x*22.+drive+.24*clamp(shear,-1.,1.)))*exp(-tick*(2.3+.75*speed+5.*(1.-smoothstep(.03,.28,speed))*(1.-smoothstep(.18,.62,h))));
 let height=.012*tanh((prev.x+tick*rate)/.012)*smoothstep(.002,.023,h);
 return vec4f(height,clamp(rate,-.19,.19),flow.xy);}

var<workgroup> rippleHeightsGW:array<f32,324>;

var<storage,read_write> opticsArgsGW:array<atomic<u32>>;
var<storage,read_write> opticsListGW:array<u32>;
var<storage,read> opticsSeenGW:array<u32>;
fn resetOpticsGW(i:u32){atomicStore(&opticsArgsGW[0],0u);atomicStore(&opticsArgsGW[1],1u);atomicStore(&opticsArgsGW[2],1u);}
fn listOpticsGW(tile:u32){
 let cell=vec2i(i32(tile%48u),i32(tile/48u));
 let wet=dryBlocksGW[2304u+tile]!=0u;
 let prior=vec2i(bitcast<i32>(opticsSeenGW[2304]),bitcast<i32>(opticsSeenGW[2305]));
 let moved=abs(vec2i(round(gridB()*24.))-prior);
 var due=wet||any(moved>=vec2i(16));
 if !due{
  if all(moved==vec2i(0)){due=opticsSeenGW[tile]!=0u;}
  else{for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
   let q=(cell+vec2i(x,y)+48)%48;due=due||opticsSeenGW[q.x+48*q.y]!=0u;}}}}
 if due{let slot=atomicAdd(&opticsArgsGW[0],1u);opticsListGW[slot]=tile|select(4096u,0u,wet);}}
fn markOpticsGW(old:u32,i:u32,dt:f32)->u32{
 if i<2304u{return u32(dryBlocksGW[2304u+i]!=0u);}
 return bitcast<u32>(vec2i(round(gridB()*24.))[i-2304u]);}
fn capIndexGW(p:vec2i)->u32{
 let w=select(p,p-768,p>=vec2i(768));return u32(w.x+768*w.y);}
@compute @workgroup_size(256) fn wetOpticsGW(@builtin(global_invocation_id) gid:vec3u){
 let id=gid.x;let lane=id%256u;let task=opticsListGW[id/256u];let tile=task&4095u;let base=vec2i(i32(tile%48u),i32(tile/48u))*16;let local=vec2i(i32(lane%16u),i32(lane/16u));let j=base+local;
 let origin=wrapRippleB(base+vec2i(round(gridB()*24.))-1);let i=capIndexGW(origin+local+1);
 let live=task<4096u;

 let strideLightGW=.52*controls[0].w;
 let centreGW=(vec2f(base)+8.)/24.-16.+gridB()-controls[2].xy;
 let dirGW=vec2f(controls[9].x,-controls[9].y);
 let depthMaxGW=dot(centreGW,dirGW)*controls[9].w+8.*abs(controls[9].z)+.48;
 let shadowGW=depthMaxGW< -9.||abs(dot(centreGW,vec2f(-dirGW.y,dirGW.x)))>strideLightGW*depthMaxGW+9.*sqrt(1.+strideLightGW*strideLightGW)+.48;
 if live{for(var n=lane;n<324u;n+=256u){rippleHeightsGW[n]=capGW(capIndexGW(origin+vec2i(i32(n%18u),i32(n/18u)))).x;}}
 workgroupBarrier();if !live{opPutGW(i,vec4f(0.));return;}
 let centreIxGW=local.x+18*local.y+19;
 let k=centreIxGW;let slope=12.*vec2f(rippleHeightsGW[k+1]-rippleHeightsGW[k-1],rippleHeightsGW[k+18]-rippleHeightsGW[k-18]);
 if shadowGW{opPutGW(i,select(vec4f(0.),vec4f(slope,1.,0.),alignedfizz[294912u+u32(j.x/2+384*(j.y/2))].x>=.002));return;}
 opPutGW(i,focusB(opGetGW(i),i,controls[7].z,j,centreIxGW,slope));}
fn focusB(old:vec4f,i:u32,dt:f32,j:vec2i,k:i32,slope:vec2f)->vec4f{
 let infoGW=alignedfizz[294912u+u32(j.x/2+384*(j.y/2))];let h=infoGW.x;if h<.002{return vec4f(0.);}
 let c=rippleHeightsGW[k];let l=rippleHeightsGW[k-1];let r=rippleHeightsGW[k+1];let b=rippleHeightsGW[k-18];let u=rippleHeightsGW[k+18];

 let toLight=(vec2f(j)+.5)/24.-16.+gridB()-controls[2].xy;
 let forwardLight=vec2f(controls[9].x,-controls[9].y);
 let depthLight=dot(toLight,forwardLight)*controls[9].w+8.*abs(controls[9].z);
 let sideLight=abs(dot(toLight,vec2f(-forwardLight.y,forwardLight.x)));let spanLight=.52*controls[0].w;

 if depthLight< -9.||sideLight>spanLight*depthLight+9.*sqrt(1.+spanLight*spanLight){return vec4f(slope,1.,0.);}
 let crossD=.25*(rippleHeightsGW[k+19]+rippleHeightsGW[k-19]-rippleHeightsGW[k+17]-rippleHeightsGW[k-17]);
 let scale=1411.2*min(.62,h);
 let area=(1.+scale*(l+r-2.*c))*(1.+scale*(u+b-2.*c))-scale*scale*crossD*crossD;

 let irradiance=.36+.69*inverseSqrt(.16+area*area);
 let pace=select(1.,2.,tierGW()>0u);
 let prior=j+vec2i(round((gridB()-alignedshore[select(147457u,147458u,tierGW()>0u)].xy)*24.));
 let past=select(old,vec4f(0.),controls[3].w>0.||any(prior<vec2i(0))||any(prior>=vec2i(768)));let hold=exp(-min(.05,dt)*16.*pace)*past.w;

 let currentLight=mix(irradiance,past.z,hold);
 if h<=.18{return vec4f(slope,currentLight,1.);}
 if infoGW.w<16.{return vec4f(slope,currentLight,1.);}
 let speedLens=(controls[7].w%1000.)*.01;
 let retention=exp(-min(.08,dt)*5.2*pace*speedLens/max(.001,1.-speedLens));
 let lastLens=coastView[765354u+i];
 let validLens=past.w>0. && abs(lastLens.w-controls[1].x)<.06*pace&&lastLens.w>0.;
 let instantLens=vec3f(slope,currentLight);
 coastView[765354u+i]=vec4f(mix(instantLens,select(instantLens,lastLens.xyz,validLens),retention),controls[1].x);
 return vec4f(slope,currentLight,1.);}

`

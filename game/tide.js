import './swash.js'
import './ripples.js'
export const variants={
shareLiveGW:{needs:'subgroups',shader:'fn shareLiveGW(bit:u32){let merged=subgroupOr(bit);if subgroupElect()&&merged!=0u{atomicOr(&carryLiveGW,merged);}}'},
shareChangeGW:{needs:'subgroups',shader:'fn shareChangeGW(slot:u32,bit:u32){let merged=subgroupOr(vec2u(select(0u,bit,slot==0u),select(0u,bit,slot==1u)));if subgroupElect(){if merged.x!=0u{atomicOr(&firstChangeGW[0],merged.x);}if merged.y!=0u{atomicOr(&firstChangeGW[1],merged.y);}}}'}}
export const shader=`
var<storage,read> controls:array<vec4f>;
var<storage,read> handLiveGW:array<vec4f>;
fn matchClockGW(old:vec4f,i:u32,dt:f32)->vec4f{
 if i>=11u{return handLiveGW[i];}
 let run=handLiveGW[10].x;let bank=handLiveGW[11].z;
 if i==10u&&run<=0.{return vec4f(0.,0.,handLiveGW[10].z,bank);}if run<=0.{return handLiveGW[i];}
 let past=controls_previous[10];let k=select(0.,past.y+1.,past.x==run);
 if i==10u{return vec4f(run,k,handLiveGW[10].z,bank);}
 let s=k/30.;let reset=s<.2;let headway=clamp((s-1.)*3.,0.,5.4)+clamp((s-8.)*3.,0.,8.);
 var turn=select(-.17,-1.3,s>=5.&&s<7.);var pitch=select(.33,.15,s>=7.);

 if run==3.{turn=-1.3;pitch=.19;}
 if run==4.{pitch=1.32;}
 if run==5.{pitch=-.24;}
 if run==6.{pitch=-.03;turn=.19;}

 if run==2.{turn=select(-.17,3.03,s>2.);pitch=select(-.68,.64,s>2.);
 if i==0u{return vec4f(.5,.6,select(0.,-1.,s>=7.&&s<9.),handLiveGW[0].w);}
 if i==1u{return vec4f(4.+s,-1.,handLiveGW[1].zw);}
 if i==2u{return vec4f(0.,6.+clamp(2.*(s-2.),0.,12.),turn,pitch);}
 if i==3u{return vec4f(0.,0.,0.,f32(reset||(s>=10.&&s<10.2)));}}
 if i==0u{return vec4f(.5,.5,0.,handLiveGW[0].w);}
 if i==1u{return vec4f(4.+s,0.,handLiveGW[1].zw);}
 if i==2u{return vec4f(-.17*headway,6.-headway,turn,pitch);}
 if i==3u{return vec4f(0.,0.,0.,f32(reset));}
 if i==7u{return vec4f(handLiveGW[7].xy,1./30.,handLiveGW[7].w);}
 if i==9u{return vec4f(sin(turn),cos(turn),sin(pitch),cos(pitch));}
 return handLiveGW[i];}
var<storage,read> shore:array<vec4f>;

fn tierGW()->u32{return u32(controls[11].x);}
fn restTickGW()->bool{return tierGW()>0u&&controls[10].w==0.;}
fn crestFloorGW()->f32{return array<f32,3>(.0001,.045,.11)[min(tierGW(),2u)];}
fn sprayFloorGW()->f32{return array<f32,3>(.000018,.00006,.00016)[min(tierGW(),2u)];}
var<storage,read_write> keepGW:array<f32>;
fn gridB()->vec2f{let eye=controls[2].xy;let y=eye.y-clamp(eye.y+1.5,0.,8.);
 return round(vec2f(eye.x,y)*6.)/6.;}

var<storage,read> alignedshore:array<vec4f>;

var<storage,read_write> alignedfizz:array<vec4f>;

fn scrollshore(old:vec4f,i:u32,dt:f32)->vec4f{
 if i>=147456u{return shore[i];}
 let shift=vec2i(round((gridB()-shore[147457u].xy)*12.));if all(shift==vec2i(0)){return shore[i];}
 let j=vec2i(i32(i%384u),i32(i/384u));let a=j+shift;
 if all(a>=vec2i(0))&&all(a<vec2i(384)){return shore[idx(a)];}
 let p=(vec2f(j)+.5)/12.-16.+gridB();let b=bed(p);let v=shore[idx(a)];
 return vec4f(b,shelfB(p,b).x,mix(1.-smoothstep(.22,.41,b),v.z,.85),0.);}
fn priorBedGW(i:u32)->vec4f{return alignedshore[i];}
fn lastIndexGW(i:u32,shift:vec2i)->u32{
 let xy=vec2i(i32(i%384u),i32(i/384u))+shift;
 if any(xy<vec2i(0))||any(xy>=vec2i(384)){return 147456u;}
 return u32(xy.x+384*xy.y);}
fn currentTrailGW(j:vec2i,shift:vec2i)->f32{let k=lastIndexGW(idx(j),shift);if k>=147456u{return 0.;}return curGW(k).z;}
var<storage,read> filmPush:array<vec4f>;
fn fpGW(i:u32)->vec4f{return filmPush[i];}
fn fpStepGW(old:vec4f,i:u32,dt:f32)->vec4f{return stepPush(vec4f(0.),i,dt);}
var<workgroup> carryPatchGW:array<vec4f,100>;
var<workgroup> carryLiveGW:atomic<u32>;
fn shareLiveGW(bit:u32){if bit!=0u{atomicOr(&carryLiveGW,bit);}}
@compute @workgroup_size(64) fn scrollfizz(@builtin(global_invocation_id) gid:vec3u){
 let tile=gid.x/64u;let lane=gid.x%64u;let origin=vec2i(i32(tile%48u),i32(tile/48u))*8;
 let local=vec2i(i32(lane%8u),i32(lane/8u));let i=idx(origin+local);
 let shift=vec2i(round((gridB()-shore[147457u].xy)*12.));let j=vec2i(i32(i%N),i32(i/N));let oldSite=j+shift;
 let present=all(oldSite>=vec2i(0))&&all(oldSite<vec2i(384));let source=select(idx(oldSite),i,all(shift==vec2i(0)));
 var f=vec4f(0.);if present{f=readAirGW(i);}

 let rested=restTickGW();
 shareLiveGW(select(0u,1u<<(lane>>1u),f.y>.00005&&!rested));
 workgroupBarrier();
 let sparseGW=countOneBits(atomicLoad(&carryLiveGW))<6u;
 if controls[10].x!=0.&&lane==0u{let pairs=atomicLoad(&carryLiveGW);dryBlocksGW[6912u+tile]=select(2u,select(1u,0u,pairs==0u),sparseGW);}
 if !sparseGW&&!rested{for(var n=lane;n<100u;n+=64u){let c=origin+vec2i(i32(n%10u),i32(n/10u))-1;carryPatchGW[n]=oldPatchGW(idx(c),shift);}}
 workgroupBarrier();
 var keepB=1.;var held=-1.;if f.y>.00005{if rested{held=keepGW[sandSlotGW(i)];}if held<0.{held=sampleKeepGW(i,local.x+local.y*10+11,shift,sparseGW);}keepB=held;}
 if !rested&&tierGW()>0u{keepGW[sandSlotGW(i)]=held;}
 alignedfizz[294912u+i]=vec4f(keepB,0.,0.,shore[source].y);}
fn breakerOldGW(i:u32)->f32{let k=lastIndexGW(i,vec2i(round((gridB()-shore[147458u].xy)*12.)));if k>=147456u{return 0.;}return bmGW(k).x;}
fn breakerTapGW(j:vec2i,delta:vec2i)->f32{let k=lastIndexGW(idx(j),delta);if k>=147456u{return 0.;}return bmGW(k).x;}

fn previousLiquidGW(j:vec3i,shift:vec2i)->vec4f{
 let xy=j.xy+shift;
 if any(xy<vec2i(0))||any(xy>=vec2i(192,108)){return vec4f(0.);}
 return jwGetGW(jetCell(vec3i(xy,j.z)));}
fn jetShiftGW()->vec2i{return vec2i(round((gridB()-alignedshore[147457u].xy)*6.));}
fn priorJetGW(i:u32,shift:vec2i)->vec4f{
if all(shift==vec2i(0)){return jetReturn[i];}
 let j=vec2i(i32(i%192u),i32(i32((i/192u)%108u)));let a=j+shift;
 if all(a>=vec2i(0))&&all(a<vec2i(192,108)){return jetReturn[u32(i32(i)+shift.x+192*shift.y)];}
return vec4f(0.);}

const N=384u;
fn idx(p:vec2i)->u32{let a=vec2u(clamp(p,vec2i(0),vec2i(383)));return a.x+a.y*N;}
fn coast3(p:vec2f)->f32{return p.y+.98*sin(.55*p.x)+1.1*sin(.23*p.x+1.);}

fn barAxisB(x:f32)->f32{return -9.55+1.68*sin(.146*x-.44)+.46*sin(.31*x+.81);}
fn barBedB(p:vec2f)->f32{
 let z=p.y-barAxisB(p.x);
 return .205*smoothstep(-2.65,.16,z)*(1.-smoothstep(.16,3.45,z))-.12*smoothstep(-5.,-3.7,z)*(1.-smoothstep(-3.7,-1.,z));}

fn duneLineB(x:f32)->f32{return 23.3+2.42*sin(.182*x+.73)+1.46*sin(.43*x-.3);}
fn bed(p:vec2f)->f32{
 let d=coast3(p);
 let beach=barBedB(p)+.093*clamp(d,-22.,24.)+.21*smoothstep(1.,6.,d)*sin(.95*p.x+.3*p.y)*sin(p.y*.99)+.052*sin(p.x*1.7+p.y)*cos(.93*p.y);
 if p.y<6.5{return beach;}
 let z=p.y-duneLineB(p.x);let ridge=smoothstep(-5.8,1.8,z)*(1.-smoothstep(1.8,7.4,z));
 let basin=.09*sin(.49*p.x+.47*p.y)+.058*sin(.77*p.y-.79*p.x)+.026*sin(p.x*1.41+.96*p.y);
 let sand=.8+.031*clamp(p.y-8.,0.,23.)+basin+.085*cos(1.33*p.y+.97*sin(.54*p.x));
 let bank=ridge*(.92+.48*sin(.31*p.x+.4)+.21*cos(.79*p.x+.55*p.y));
 let jungle=smoothstep(1.,16.,z)*(1.7+.41*sin(.27*p.x+.23*p.y)+.33*cos(.53*p.y));
 return mix(beach,sand+bank+jungle,smoothstep(6.5,11.8,p.y))+reliefGW(p);}

fn spectrumB(p:vec2f,t:f32)->vec3f{

 let deepRun=max(0.,-p.y-12.);let ramp=min(1.,deepRun/16.);
 let lagGW=.25*(16.*ramp*ramp*ramp*(1.-.5*ramp)+max(0.,deepRun-16.));
 let offshore=smoothstep(12.,26.,-p.y);
 var shiftWaveGW=0.;if offshore>0.{shiftWaveGW=offshore*(1.3*sin(.114*p.x+.05*p.y)+.72*sin(.19*p.x-.087*p.y));}let phaseB=(3.68*t-(p.y+14.)-.37*p.x-.72*sin(.19*p.x)-4.-lagGW+shiftWaveGW)/34.;
 let waveNo=floor(phaseB);let setNo=floor(waveNo/4.);
 let big=waveNo-4.*setNo==1.+floor(diceLL(vec2f(setNo,64.))*2.);

 let seed=6.2831853*diceLL(vec2f(waveNo,31.));
 let seed2=6.2831853*diceLL(vec2f(waveNo,57.));
 let x=p.x+.14*(p.y+24.);let span=controls[7].y;let split=floor(span/256.)*.01*(1.-.82*smoothstep(14.,36.,-p.y));
 let a=.394*x+seed;let b=.684*x+seed2;let c=.219*x+seed2-seed;
 let packetB=.5+.5*sin(1.18*(.62*cos(a)+.38*cos(b)+.27*sin(c)));
 let envelope=mix(.98,.56+.67*packetB,split);
 let heightB=select(.92+.53*diceLL(vec2f(waveNo,17.)),2.18,big)*envelope;
 let raw=fract(phaseB)*34.;
 let window=smoothstep(0.,6.,raw)*(1.-smoothstep(20.,32.,raw));
 let delay=split*(2.14*sin(.276*x+seed)+.86*sin(.478*x+seed2));
 let behind=raw-window*delay;

 let front=smoothstep(.42,4.67,behind);
 let body=mix(front*(1.-smoothstep(10.3,18.2,behind)),smoothstep(.05,7.3,behind)*(1.-smoothstep(15.3,24.2,behind)),offshore);
 let shoulder=body*smoothstep(2.5,5.9,behind);

 let phaseT=t*(6.2831853/96.);
 let tideHeight=.25*cos(phaseT)-.055;

 let sizeB=clamp(controls[6].w,1.,2.2);
 let elevation=tideHeight+sizeB*(1.-.575*offshore)*(heightB*(.66*body+.077*shoulder)+.165*shoulder-.398);
 let discharge=-.075*sin(phaseT)+sqrt(sizeB)*(1.-.22*offshore)*(sqrt(heightB)*(1.59*body+.115*shoulder)+.10*shoulder-.97);

 let lull=(1.-.77*body)*(1.-.48*offshore);
 let left=.045*sin(dot(p,vec2f(.69,.98))-3.39*t+.63*sin(.27*p.x-.47*t));
 let right=.032*sin(dot(p,vec2f(-1.12,.87))-3.72*t+.49*sin(.36*p.y+.39*t));
 let cross=.019*sin(dot(p,vec2f(1.64,1.23))-4.48*t+.67*sin(.48*p.x-.52*t));
 let heave=lull*(left+right+cross);
 return vec3f(elevation+heave,discharge*(.37+.137*cos(.19*p.x)+split*body*(.27*cos(.276*x+seed)+.17*cos(.478*x+seed2)))+lull*(1.49*left-2.08*right+1.86*cross),discharge+lull*(2.1*left+1.62*right+1.38*cross));}
fn sea(p:vec2f,t:f32)->f32{return spectrumB(p,t).x;}

fn initialSeaGW(p:vec2f,t:f32)->vec3f{
 let src=spectrumB(p,t);let tide=.25*cos(t*(6.2831853/96.))-.055;
 return mix(vec3f(tide-.398*clamp(controls[6].w,1.,2.2),0.,0.),src,smoothstep(6.,16.,-p.y));}
fn viewRay(u:vec2f)->vec3f{let m=controls[0];let axes=controls[9];let xy=(u-.5)*vec2f(m.w,-1.)*1.04;let f=vec3f(axes.x,0.,-axes.y);let r=vec3f(axes.y,0.,axes.x);return normalize(r*xy.x+f*(axes.w+xy.y*axes.z)+vec3f(0,xy.y*axes.w-axes.z,0));}

fn eyeB()->vec3f{return coastView[1205434u].xyz;}
fn prepareViewGW(i:u32){if i==0u{var eye=computeEyeGW();if controls[10].x==5.{eye.y=-1.8;}coastView[1205434u]=vec4f(eye,waterGapB(eye));}}
fn computeEyeGW()->vec3f{let a=controls[2];let uv=(a.xy-gridB()+16.)*12.-.5;let j=vec2i(floor(uv));let f=fract(uv);let x=vec2i(1,0);
 let ground=mix(mix(coastView[idx(j)].x,coastView[idx(j+x)].x,f.x),mix(coastView[idx(j+x.yx)].x,coastView[idx(j+1)].x,f.x),f.y);
 return vec3f(a.x,1.55+max(.55*smoothstep(4.,14.,-a.y),mix(bed(a.xy),ground,.9)),a.y);}
fn netIdleGW()->bool{return true;}
fn netSandGW(p:vec2f,sand:f32)->f32{return sand;}
fn tideStep(unused:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);if i==147458u{return alignedshore[147457u];}if i==147457u{return vec4f(gridB(),2.,0.);}let old=priorBedGW(min(i,147455u));
let t=controls[1].x;let m=controls[0];let e=vec3f(controls[2].x,1.55+max(0.,priorBedGW(idx(vec2i((controls[2].xy-gridB()+16.)*12.))).x),controls[2].y);let ray=viewRay(m.xy);let tool=alignedshore[147456u];
if i==147456u{var l=clamp(e.y/max(.06,-ray.y),0.,21.);for(var k=0;k<5;k++){let p=e.xz+ray.xz*l;let b=priorBedGW(idx(vec2i((p-gridB()+16.)*12.)));l=clamp((e.y-max(b.x,b.x+b.y))/max(.06,-ray.y),0.,21.);}return vec4f(e.xz+ray.xz*l,select(m.z,0.,softHeldGW()),t);}
let j=vec2i(i32(i%N),i32(i/N));let p=(vec2f(j)+.5)/12.-16.+gridB();
if tool.w==0.||controls[3].w>0.||alignedshore[147457u].z!=2.{let b=bed(p);let ocean=initialSeaGW(p,t).x;return vec4f(b,max(0.,ocean-b),1.-smoothstep(.22,.41,b),0.);}

let depthW=swell7[i].x;
if !(abs(old.x)<32. && depthW>=0. && depthW<32. && abs(old.z)<=1.01){let b=bed(p);return vec4f(b,max(0.,initialSeaGW(p,t).x-b),1.-smoothstep(.22,.41,b),0.);}
var slide=0.;

 if depthW==0.&&old.y==0.&&old.z==0.&&old.w==0.&&tool.z==0.&&controls[3].x==0.&&netIdleGW(){
 let idOld=lastIndexGW(i,vec2i(round((gridB()-alignedshore[147457u].xy)*12.)));
 let fOldGW=readAirGW(i);if idOld<147456u&&sediment[sandSlotGW(i)].y==0.&&fOldGW.y+fOldGW.z==0.{
 let east=vec2i(1,0);let ids=vec4u(idx(j+east),idx(j-east),idx(j+east.yx),idx(j-east.yx));
 let nearby=vec4f(alignedshore[ids.x].x,alignedshore[ids.y].x,alignedshore[ids.z].x,alignedshore[ids.w].x);
 if all(abs(nearby-old.x)<=vec4f(.044))&&swell7[ids.x].x+swell7[ids.y].x+swell7[ids.z].x+swell7[ids.w].x==0.{return old;}}}

let waveA=smoothstep(.002,.046,depthW)*smoothstep(.09,.92,length(swell7[i].yz)/max(.006,depthW));
for(var k=0;k<4;k++){
 let off=array<vec2i,4>(vec2i(1,0),vec2i(0,1),vec2i(-1,0),vec2i(0,-1))[k];
 let ni=idx(j+off);let a=priorBedGW(ni);let dh=a.x-old.x;if abs(dh)<=.008{continue;}
 let under=bed(p+vec2f(off)/12.);let cut=min(bed(p)-old.x,under-a.x);let odd=dh-(under-bed(p));let packed=.03*smoothstep(.3,.45,cut);
 if min(depthW,swell7[ni].x)>.004{slide+=sign(odd)*max(0.,abs(odd)-.004-packed*.3)*.004;}
 let waveB=smoothstep(.002,.046,swell7[ni].x)*smoothstep(.09,.92,length(swell7[ni].yz)/max(.006,swell7[ni].x));
 let attack=max(waveA,waveB);let soaked=min(a.z,old.z);
 let repose=mix(.044,.025,soaked);
 let excess=max(0.,abs(dh)-packed-mix(repose,.016,attack));
 slide+=sign(dh)*excess*(.125+.025*attack);}
let bedKey=lastIndexGW(i,vec2i(round((gridB()-alignedshore[147457u].xy)*12.)));var changeBed=0.;if bedKey<147456u{changeBed=sediment[sandSlotGW(i)].y;}
var sand=old.x+clamp(dt*38.,0.,1.)*slide+changeBed;let wet=max(old.z-dt*(.047+.19*smoothstep(.74,1.,old.z)),smoothstep(.0,.008,depthW));
if !(abs(changeBed)<.5 && abs(sand-old.x)<2.){sand=old.x;}
let stepB=controls[3].x;if stepB!=0.&&depthW<.045{
let dir=vec2f(controls[9].x,-controls[9].y);let side=vec2f(-dir.y,dir.x);let v=p-controls[2].xy-side*stepB*.127;let dFoot=length(vec2f(dot(side,v)*1.83,dot(dir,v)));
sand-=.034*(1.-smoothstep(.055,.19,dFoot))-.006*exp(-380.*(dFoot-.21)*(dFoot-.21));}

if tool.z!=0.&&dot(p-tool.xy,p-tool.xy)<1.{let rad=length(p-tool.xy);let b=bed(p);let brush=1.-smoothstep(.08,.63,rad);sand=clamp(sand+tool.z*brush*dt*2.6,b-1.3,b+1.45);}
sand=netSandGW(p,sand);
let airIdGW=lastIndexGW(i,vec2i(round((gridB()-alignedshore[147457u].xy)*12.)));let air=select(vec4f(0.),readAirGW(i),airIdGW<147456u);let bubbles=air.y+air.z;var seen=depthW;if seen>0.{seen+=obstacleGW(p);}return vec4f(sand,seen,wet,bubbles);}

fn foamNowGW(i:u32)->vec4f{return alignedfizz[u32(controls[10].w)+sandSlotGW(i)];}
fn readAirGW(i:u32)->vec4f{return alignedfizz[147456u-u32(controls[10].w)+sandSlotGW(i)];}
fn earlierGW(i:u32)->vec4f{let delta=vec2i(round((gridB()-shore[147458u].xy)*12.));if all(delta==vec2i(0)){return readAirGW(i);}let k=lastIndexGW(i,delta);if k>=147456u{return vec4f(0.);}return readAirGW(i);}
fn newAirGW(i:u32){let v=aerate(vec4f(0.),i,controls[7].z);alignedfizz[u32(controls[10].w)+sandSlotGW(i)]=v;}

var<storage,read_write> jetWater:array<vec4f>;
fn jwGetGW(i:u32)->vec4f{return jetWater[i];}
fn jwPutGW(i:u32,v:vec4f){jetWater[i]=v;}

var<storage,read> jetReturn:array<vec4f>;
fn jetColumn(j:vec2i)->i32{return (j.y/2-18)*192+j.x/2;}
fn jetBase(i:u32)->vec2i{return vec2i(i32(i%192u),i32(i/192u+18u))*2;}
fn sumTopGW(i:u32){let j=jetBase(i);let top=.25*(waterCell(j)+waterCell(j+1)+waterCell(j+vec2i(1,0))+waterCell(j+vec2i(0,1)));dryBlocksGW[9216u+i]=bitcast<u32>(top);}
fn jetTop(i:u32)->f32{return bitcast<f32>(dryBlocksGW[9216u+i]);}
fn jetCell(c:vec3i)->u32{return u32(c.x+192*c.y+20736*c.z);}
fn jetLevel(k:i32)->f32{return -.48+.16*f32(k);}

fn openSeaB(bottom:f32)->f32{
 let still=.25*cos(6.2831853*controls[1].x/96.)-.055;
 return smoothstep(.42,.87,still-bottom);
}

var<storage,read> skinFlowGW:array<vec4f>;
fn alignSkinGW(old:vec4f,i:u32,dt:f32)->vec4f{
 let u=vec2i(i32(i%192u),i32(i/192u))+vec2i(round((gridB()-shore[147458u].xy)*6.));
 if controls[3].w>0.||any(u<vec2i(0))||any(u>=vec2i(192,108)){return vec4f(0.);}
 return skinFlowGW[headIdB(u)];}
fn evolveSkinGW(old:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 let c=vec2i(i32(i%192u),i32(i/192u));let j=jetBase(i);let tick=min(.0372,dt);
 let depth=shore[idx(j)].y;let v=curGW(idx(j)).xy;
 if depth<.09||controls[3].w>0.{return vec4f(v,0.,depth);}
 let x=vec2i(1,0);let y=x.yx;
 let prior=alignSkinGW(old,i,dt);
 let from_=vec2f(c)-tick*6.*mix(v,prior.xy,smoothstep(.08,.26,prior.w));
 let a=vec2i(floor(from_));let f=fract(from_);
 let lag=mix(mix(alignSkinGW(old,headIdB(a),dt),alignSkinGW(old,headIdB(a+x),dt),f.x),mix(alignSkinGW(old,headIdB(a+y),dt),alignSkinGW(old,headIdB(a+1),dt),f.x),f.y);
 let left=jetTop(headIdB(c-2*x));let right=jetTop(headIdB(c+2*x));
 let up=jetTop(headIdB(c-2*y));let down=jetTop(headIdB(c+2*y));
 let grad=1.5*vec2f(left-right,up-down);
 let dx=curGW(idx(j-4*x)).x-curGW(idx(j+4*x)).x;
 let dz=curGW(idx(j-4*y)).y-curGW(idx(j+4*y)).y;
 let converge=1.5*(dx+dz);let head=headWet[i];
 let energy=19.62*max(.0,head.z);
 let available=sqrt(energy);let kinematic=clamp(depth*converge,-available,available);

 let front=head.xy;let dxB=vec2i(round(front*8.));
 let upstream=idx(j-dxB);let downstream=idx(j+dxB);
 let upstreamV=curGW(upstream).xy;let downstreamV=curGW(downstream).xy;
 let jump=max(.0,dot(upstreamV-downstreamV,front));
 let upstreamDepth=shore[upstream].y;
 let change=max(0.,waterCell(j-dxB)-waterCell(j+dxB));
 let loading=smoothstep(.06,.41,head.w)*smoothstep(.04,.34,change);
 let compressHead=jump*jump+9.81*change;
 let acceleration=compressHead/max(.32,depth*.48);

 let slopeLong=vec2f(jetTop(headIdB(c-4*x))-jetTop(headIdB(c+4*x)),jetTop(headIdB(c-4*y))-jetTop(headIdB(c+4*y)))*.75;
 let projection=max(0.,dot(slopeLong,front));

 let gradient=9.81*mix(grad,slopeLong,loading*.64);
 let incident=mix(v,lag.xy,smoothstep(.09,.25,lag.w));

 let liftRate=upstreamDepth*jump/1.3333;

 let stagnation=loading*sqrt(max(0.,2.*jump*liftRate));
 let demand=max(kinematic,min(available,max(liftRate*loading,stagnation)));
 let response=select(sqrt(9.81/max(.09,depth)),18.,demand>=lag.z);
 let rise=mix(lag.z,demand,1.-exp(-tick*response));
 let drag=mix(6.,1.2,smoothstep(.04,.45,head.w));
 let pressureBase=mix(v,upstreamV,loading);
 let excess=(incident+tick*gradient-pressureBase)*exp(-tick*drag);
 let shear=excess*min(1.,sqrt(max(0.,energy+loading*jump*jump-.32*rise*rise))/max(.001,length(excess)));
 return vec4f(pressureBase+shear,rise,depth);}
fn coupleSkinGW(old:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 let c=vec2i(i32(i%192u),i32(i/192u));let center=swell7[0u+i];
 let head=headWet[i];let along=vec2f(head.y,-head.x);
 var sum=vec3f(0.);var count=0.;
 for(var k=-4;k<=4;k++){
  let q=swell7[0u+headIdB(c+vec2i(round(along*f32(k))))];
  let w=(5.-abs(f32(k)))*(1.-smoothstep(.14,.7,abs(q.w-center.w)));
  sum+=w*q.xyz;count+=w;}
 return vec4f(mix(center.xyz,sum/max(1.,count),1.-exp(-min(dt,.0372)*22.*controls[6].y)),center.w);}

fn spillGW(i:u32,tick:f32)->vec4f{
 let j=jetBase(i);if min(min(j.x,383-j.x),min(j.y-36,251-j.y))<4||controls[3].w>0.{return vec4f(0.);}
 let depth=min(min(shore[idx(j)].y,shore[idx(j+1)].y),min(shore[idx(j+vec2i(1,0))].y,shore[idx(j+vec2i(0,1))].y));
 if depth<.02{return vec4f(0.);}
 let v=curGW(idx(j)).xy;if dot(v,v)<.01{return vec4f(0.);}
 let ahead=select(vec2i(0,i32(sign(v.y))),vec2i(i32(sign(v.x)),0),abs(v.x)>abs(v.y));
 let far=j+3*ahead;let hereLift=obstacleGW((vec2f(j)+.5)/12.-16.+gridB());let farLift=obstacleGW((vec2f(far)+.5)/12.-16.+gridB());
 let lip=shore[idx(j)].x+hereLift-shore[idx(far)].x-farLift;let drop=waterCell(j)+hereLift-waterCell(far)-farLift;
 let edge=smoothstep(.1,.2,lip)*smoothstep(.08,.2,drop);if edge<=0.{return vec4f(0.);}
 let speed=abs(dot(v,vec2f(ahead)));
 let leap=v+vec2f(ahead)*max(0.,.7*sqrt(9.81*depth)-speed);
 return edge*min(.25*depth,tick*6.*speed*depth)*vec4f(1.,leap,0.);}
fn feedB(old:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 if controls[3].w>0.{return vec4f(0.);}
 let j=jetBase(i);let h=jetTop(i);let p=headWet[i];
 let tick=min(.0372,dt);let margin=min(min(j.x,383-j.x),min(j.y-36,251-j.y));
 let wet=shore[idx(j)].y;
 let spill=spillGW(i,tick);
 if wet<.12||p.w<crestFloorGW()||margin<1{return spill;}
 let dx=vec2i(4,0);let dz=dx.yx;
 let acrossL=curGW(idx(j-dx)).xy;let acrossR=curGW(idx(j+dx)).xy;
 let up=curGW(idx(j-dz)).xy;let down=curGW(idx(j+dz)).xy;
 let upstream=waterCell(j-dz);let downstream=waterCell(j+dz);
 let v=.5*curGW(idx(j)).xy+.125*(acrossL+acrossR+up+down);
 let divergence=1.5*(acrossR.x-acrossL.x+down.y-up.y);
 let w=max(0.,-wet*divergence);
 let skin=skinFlowGW[i];
 let compression=clamp(max(.58*w+.42*skin.z,skin.z),0.,sqrt(max(.0,19.62*p.z)));
 let high=smoothstep(-.025,.055,h+h-upstream-downstream)*(1.-smoothstep(.022,.14,upstream-h));
 let source=high*smoothstep(.0,.2,h-downstream+.095*compression)*smoothstep(.12,.53,wet);
 let area=smoothstep(0.,9.,f32(margin))*smoothstep(.0,.46,v.y)*controls[5].w;
 let discharge=min(.074*wet,tick*source*area*compression*smoothstep(.01,.51,p.w));

 let surfaceFlow=skin.xy;
 if spill.x>discharge{return spill;}
 return discharge*vec4f(1.,surfaceFlow,compression);}

fn shareHeadB(old:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 let a=swell7[0u+i];if a.x<.00001{return a;}
 let v=a.yzw/a.x;
 var give=vec3f(0.);var exchange=vec4f(0.);
 let col=i32(i%192u);
 let height=jetTop(i);
 for(var q=-8;q<=8;q++){
 if q==0||col+q<0||col+q>=192{continue;}
 let k=u32(i32(i)+q);let b=swell7[0u+k];if b.x<.00001{continue;}
 let w=(1.-abs(f32(q))/9.)*mix(.106,.124,controls[6].y);
 let heightDiffGW=abs(height-jetTop(k));let contact=1.-smoothstep(.15,.67,heightDiffGW);
 let paired=min(a.x,b.x);

 let mixB=.68*controls[6].y*(1.-smoothstep(.04,.22,heightDiffGW));
 exchange+=w*mixB*(b-a);
 give+=w*(1.-mixB)*contact*paired*(b.yzw/b.x-v);}
 return vec4f(a.x,a.yzw+give)+exchange;}

var<storage,read_write> flux3B:array<vec4f>;
fn fxGetGW(i:u32)->vec4f{return flux3B[i];}
fn fxPutGW(i:u32,v:vec4f){flux3B[i]=v;}
fn squeeze3B(x:f32)->f32{
 let fill=clamp(x/.16,0.,1.5);
 return 9.81*.16*fill*fill+.95*max(0.,fill-1.);}

fn skinExchangeGW(a:vec4f,col:u32,k:i32,dt:f32)->vec2f{
 let level=jetTop(col);let dh=jetLevel(k)-level;
 let blend=(1.-smoothstep(.06,.41,dh))*smoothstep(-.16,-.045,dh);
 let j=jetBase(col);let ex=vec2i(3,0);let ez=ex.yx;
 if blend<=0.{return vec2f(0.);}
 let v=curGW(idx(j)).xy;let u=a.yz/max(.000001,a.x);
 let slope=2.*vec2f(waterCell(j-ex)-waterCell(j+ex),waterCell(j-ez)-waterCell(j+ez));
 let tick=min(.0372,dt);
 let compression=max(0.,curGW(idx(j-ez)).y-curGW(idx(j+ez)).y);
 let dynamic=shore[idx(j)].y*compression*2.;
 let pressure=9.81*clamp(slope,vec2f(-1.8),vec2f(1.8));
 let headImpulse=pressure*tick*(1.+min(1.25,dynamic*dynamic/max(.34,9.81*shore[idx(j)].y)));
 let drag=(u-v)*(1.-exp(-tick*vec2f(7.,.86)));
 return a.x*blend*(drag-headImpulse);}

fn pressureColumnsGW(col:u32){let xy=vec2i(i32(col%192u),i32(col/192u))+jetShiftGW();
 var mask=0u;if all(xy>=vec2i(0))&&all(xy<vec2i(192,108)){mask=liveColsGW[u32(xy.x+192*xy.y)*2u];}
 var live=mask&268435455u;

 let oldBitsGW=liveColsGW[124416u+col];var idle=select(268435455u,oldBitsGW,(oldBitsGW&268435456u)!=0u)&(~live)&268435455u;
 liveColsGW[124416u+col]=live|268435456u;
 if (idle|live)==0u{return;}
 let first=firstTrailingBit(live);let end=32u-countLeadingZeros(live);
 if end>=first+4u&&end-first==countOneBits(live){for(var z=first;z<end;z++){let i=col+20736u*z;fxPutGW(i,liquidPressureB(vec4f(0.),i,controls[7].z));}}else{ while live!=0u{let i=col+20736u*firstTrailingBit(live);live&=live-1u;fxPutGW(i,liquidPressureB(vec4f(0.),i,controls[7].z));}}
 while idle!=0u{let i=col+20736u*firstTrailingBit(idle);idle&=idle-1u;fxPutGW(i,vec4f(0.));}}
fn flowColumnsGW(col:u32){let xy=vec2i(i32(col%192u),i32(col/192u))+jetShiftGW();
 var mask=0u;if xy.y>=0&&xy.y<108{mask=liveColsGW[(41472u+u32(clamp(xy.x,0,191)+192*xy.y))*2u];}
 var live=mask&268435455u;

 var occupied=0u;
 let first=firstTrailingBit(live);let end=32u-countLeadingZeros(live);
 if end>=first+4u&&end-first==countOneBits(live){for(var z=first;z<end;z++){let i=col+20736u*z;let result=shareLayerGW(vec4f(0.),i,controls[7].z);shPutGW(i,result);if result.x>0.{occupied|=1u<<(i/20736u);}}}else{ while live!=0u{let i=col+20736u*firstTrailingBit(live);live&=live-1u;let result=shareLayerGW(vec4f(0.),i,controls[7].z);shPutGW(i,result);if result.x>0.{occupied|=1u<<(i/20736u);}}}
 liveColsGW[(20736u+col)*2u+1u]=occupied;}
fn liquidPressureB(old:vec4f,i:u32,dt:f32)->vec4f{
 let c=vec3i(i32(i%192u),i32(i%20736u/192u),i32(i/20736u));let shift=jetShiftGW();
 let lastCell=c.xy+shift;
 if any(lastCell<vec2i(0))||any(lastCell>=vec2i(192,108)){return vec4f(0.);}

 let a=previousLiquidGW(c,shift);if a.x<=0.||controls[3].w>0.{return vec4f(0.);}
 let v=a.yzw/a.x;let p=squeeze3B(a.x);
 let tick=min(dt,.0372);var push=vec3f(0.);
 for(var k=0;k<6;k++){
  let axis=array<vec3i,6>(vec3i(-1,0,0),vec3i(1,0,0),vec3i(0,-1,0),vec3i(0,1,0),vec3i(0,0,-1),vec3i(0,0,1))[k];
  let nb=c+axis;if any(nb<vec3i(0))||any(nb>=vec3i(192,108,28)){continue;}
  let b=previousLiquidGW(nb,shift);if b.x<=.0{continue;}
  let shared_=min(a.x,b.x);let n=vec3f(axis);
  let pressure=.5*(p+squeeze3B(b.x));let dv=b.yzw/b.x-v;
  let invSpacing=select(6.,6.25,k>=4);
  let flux=pressure+min(1.6,.41*max(0.,-dot(dv,n)));
  push+=shared_*tick*invSpacing*(.14*dv-n*flux);}
 let contact=skinExchangeGW(a,i%20736u,c.z,dt);
 return vec4f(a.x,a.yzw+push-vec3f(contact,0.));}

var<storage,read_write> sheetFluxGW:array<vec4f>;
fn shGetGW(i:u32)->vec4f{return sheetFluxGW[i];}
fn shPutGW(i:u32,v:vec4f){sheetFluxGW[i]=v;}
fn shareLayerGW(old:vec4f,i:u32,dt:f32)->vec4f{
 let oldCol=vec2i(i32(i%192u),i32(i%20736u/192u))+jetShiftGW();
 if oldCol.y<0||oldCol.y>=108{return vec4f(0.);}
 let a=fxGetGW(i);let x=i%192u;var total=a;
 if a.x==0.&&controls[6].y==0.{return a;}
 let rate=controls[6].y*(1.-exp(-min(.0372,dt)*15.));
 for(var d=-3;d<=3;d++){
  if d==0||i32(x)+d<0||i32(x)+d>=192{continue;}
  let b=fxGetGW(u32(i32(i)+d));
  let kernel=(4.-abs(f32(d)))/16.;
  total+=rate*kernel*(b-a);}
 if total.x>0.{
 let xy=oldCol;var center=vec3f(0.);
 if all(xy>=vec2i(0))&&all(xy<vec2i(192,108))&&controls[3].w<=0.{center=cnGetGW(jetCell(vec3i(xy,i32(i32(i/20736u)))));}
 offPutGW(i,center);}
 return total;}
var<storage,read_write> centroidPastB:array<vec4f>;
var<storage,read_write> centroidNowB:array<array<f32,3>>;
fn cnGetGW(i:u32)->vec3f{let a=centroidNowB[i];return vec3f(a[0],a[1],a[2]);}
fn cnPutGW(i:u32,v:vec3f){centroidNowB[i]=array<f32,3>(v.x,v.y,v.z);}
fn offGetGW(i:u32)->vec3f{let w=3u*i;return vec3f(centroidPastB[w/4u][w%4u],centroidPastB[(w+1u)/4u][(w+1u)%4u],centroidPastB[(w+2u)/4u][(w+2u)%4u]);}
fn offPutGW(i:u32,v:vec3f){let w=3u*i;centroidPastB[w/4u][w%4u]=v.x;centroidPastB[(w+1u)/4u][(w+1u)%4u]=v.y;centroidPastB[(w+2u)/4u][(w+2u)%4u]=v.z;}
fn ptGetGW(i:u32)->vec4f{return centroidPastB[i];}
fn ptPutGW(i:u32,v:vec4f){centroidPastB[i]=v;}

fn wetIndexGW(old:vec4f,col:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);

 let mask=liveColsGW[(20736u+col)*2u+1u];
 let level=jetTop(col);
 let jet=swell7[20736u+col];let rise=max(0.,jet.w/max(.000001,jet.x));
 let launch=clamp((level+.48)/.16+.5+.5*min(dt,.0372)*rise/.16,0.,27.);
 return vec4f(f32(mask&16383u),f32(mask>>14u),level,launch);}
fn layerBitsGW(v:vec4f)->u32{return u32(v.x)|(u32(v.y)<<14u);}

fn reachIndexGWValue(old:vec4f,col:u32,dt:f32)->vec4f{
 let j=vec2i(i32(col%192u),i32(col/192u));var mask=0u;
 for(var z=-2;z<=1;z++){for(var x=-1;x<=1;x++){
  mask|=layerBitsGW(swell7[41472u+headIdB(j+vec2i(x,z))]);}}
 let expand=mask|(mask>>1u)|(mask<<1u)|(mask>>2u)|(mask<<2u);
 let h=swell7[41472u+col];
 return vec4f(f32(expand&16383u),f32(expand>>14u),h.zw);}

var<workgroup> flightQueueGW:array<vec4u,64>;
var<workgroup> flightCountGW:atomic<u32>;
@compute @workgroup_size(64) fn flightsGW(@builtin(global_invocation_id) gid:vec3u){let col=gid.x;let lane=col%64u;
let scan=reachIndexGWValue(vec4f(0.),col,0.);var bits=layerBitsGW(scan);
 if swell7[20736u+col].x>0.{bits|=3u<<u32(scan.w);}
 bits&=268435455u;

 let oldBitsGW=liveColsGW[(41472u+col)*2u+1u];var idle=select(268435455u,oldBitsGW,(oldBitsGW&268435456u)!=0u)&(~bits)&268435455u;
 liveColsGW[(41472u+col)*2u+1u]=bits|268435456u;
 if (idle|bits)!=0u{let ticket=atomicAdd(&flightCountGW,1u);flightQueueGW[ticket]=vec4u(col,bits,idle,layerBitsGW(scan));}
 workgroupBarrier();if lane>=atomicLoad(&flightCountGW){return;}
 flyQueuedGW(flightQueueGW[lane]);}
fn flyQueuedGW(job:vec4u){let col=job.x;var bits=job.y;var idle=job.z;
 if (idle|bits)==0u{return;}
 let first=firstTrailingBit(bits);let end=32u-countLeadingZeros(bits);
 if end>=first+4u&&end-first==countOneBits(bits){for(var z=first;z<end;z++){let i=col+20736u*z;jwPutGW(i,flyB(job.w,i,controls[7].z));}}else{ while bits!=0u{let i=col+20736u*firstTrailingBit(bits);bits&=bits-1u;jwPutGW(i,flyB(job.w,i,controls[7].z));}}
 while idle!=0u{let i=col+20736u*firstTrailingBit(idle);idle&=idle-1u;cnPutGW(i,vec3f(0.));jwPutGW(i,vec4f(0.));}}
fn flyB(reachMask:u32,i:u32,dt:f32)->vec4f{
 let col=i%20736u;let dst=vec3i(i32(col%192u),i32(col/192u),i32(i/20736u));let tick=min(.0372,dt);
 let scan=swell7[41472u+col];let level=scan.z;let launch=scan.w;
 let injection=swell7[20736u+col];let inc=max(0.,1.-abs(f32(dst.z)-launch));
 let sending=(reachMask&(1u<<u32(dst.z)))!=0u;
 if controls[3].w>0.||(!sending&&(inc<=0.||injection.x<=0.)){
 cnPutGW(i,vec3f(0.));return vec4f(0.);}
 var moment=vec3f(0.);
 var q=vec4f(0.);
 if sending{
 for(var dz=-2;dz<=1;dz++){for(var du=-1;du<=1;du++){
 let xy=dst.xy+vec2i(du,dz);if any(xy<vec2i(0))||xy.x>=192||xy.y>=108{continue;}
 let src=u32(xy.x+192*xy.y);
 let rangeGW=(31u<<u32(dst.z))>>2u;
 var sourceGW=rangeGW&layerBitsGW(swell7[41472u+src]);
 while sourceGW!=0u{let k=i32(firstTrailingBit(sourceGW));sourceGW&=sourceGW-1u;
 let a=shGetGW(src+20736u*u32(k));
 var vel=a.yzw/a.x;
 vel.z-=9.81*tick;

 let offset=offGetGW(src+20736u*u32(k))*vec3f(.045,.55,.63);
 let start=vec3f(f32(xy.x),f32(xy.y),f32(k));
 let to=clamp(start+clamp(offset+vel*tick*vec3f(6.,6.,6.25),vec3f(-1.,-1.,-2.),vec3f(1.,2.,2.)),vec3f(0.),vec3f(191.,107.,27.));

 let w=max(vec3f(0.),1.-abs(to-vec3f(dst)));

 if any(w<=vec3f(0.)){continue;}let occupied=smoothstep(.002,.091,a.x);

 let edge=vec3f(.018,.083,.145)*(1.-occupied)*saturate(controls[5].w);
 let band=clamp((w-edge)/(1.-2.*edge),vec3f(0.),vec3f(1.));
 let weight=a.x*band.x*band.y*band.z;
 q+=weight*vec4f(1.,vel);
 moment+=weight*(to-vec3f(dst));
 }}}
 }
 q+=injection*inc;
 moment.z+=(launch-f32(dst.z))*injection.x*inc;
 if jetLevel(dst.z)+.08<=level||q.x<sprayFloorGW(){q.x=-q.x;cnPutGW(i,vec3f(0.));}
 else{cnPutGW(i,clamp(moment/q.x,vec3f(-.46),vec3f(.46)));}
 return q;}

var<storage,read_write> liveColsGW:array<u32>;
fn indexLiquidGW(col:u32){var mask=0u;var landing=0u;

 var visitGW=liveColsGW[(41472u+col)*2u+1u]&268435455u;
 while visitGW!=0u{let k=firstTrailingBit(visitGW);visitGW&=visitGW-1u;let m=jwGetGW(col+k*20736u).x;if m>0.{mask|=1u<<k;}else if m<0.{landing|=1u<<k;}}
 liveColsGW[col*2u]=mask;liveColsGW[col*2u+1u]=landing;}
fn smoothJetB(col:u32){let bits=liveColsGW[(col)*2u];var lateral=bits;
 for(var d=1u;d<=3u;d++){lateral|=liveColsGW[(min(20735u,col+d))*2u]|liveColsGW[(max(d,col)-d)*2u];}
 liveColsGW[(col+41472u)*2u]=lateral;
 var mask=bits|(bits<<1u)|(bits>>1u)|liveColsGW[(min(20735u,col+1u))*2u]|liveColsGW[(max(1u,col)-1u)*2u]|liveColsGW[(min(20735u,col+192u))*2u]|liveColsGW[(max(192u,col)-192u)*2u];
 mask&=268435455u;liveColsGW[(col+20736u)*2u]=mask;liveColsGW[(col+20736u)*2u+1u]=0u;
 var live=mask;while live!=0u{let k=firstTrailingBit(live);live&=live-1u;let i=col+k*20736u;fxPutGW(i,smoothJetBValue(vec4f(0.),i,0.));}var empty=liveColsGW[124416u+col]&(~mask)&268435455u;liveColsGW[124416u+col]=mask|268435456u;while empty!=0u{let k=firstTrailingBit(empty);empty&=empty-1u;fxPutGW(col+k*20736u,vec4f(0.));}}
fn smoothJetBValue(unused:vec4f,i:u32,dt:f32)->vec4f{
 let j=vec3i(i32(i%192u),i32(i%20736u/192u),i32(i/20736u));
 if j.x<1||j.y<1||j.z<1||j.x>190||j.y>106||j.z>26{return vec4f(0.);}
 let a=jwGetGW(i);var q=select(vec4f(0.),a,a.x>0.)*.52;
 for(var k=0;k<6;k++){
 let n=i32(i)+array<i32,6>(1,-1,192,-192,20736,-20736)[k];
 let p=jwGetGW(u32(n));
 q+=select(vec4f(0.),p,p.x>0.)*select(.043,.154,k<2);}
 return q;}

const pathOtherGW=145152u;

fn stemB(col:u32){
 let top=jetTop(col);var path=1.;let activeMask=liveColsGW[(col+20736u)*2u];
 for(var g=0u;g<7u;g++){
  var layers=vec4f(0.);
  if (activeMask>>(4u*g))==0u{ptPutGW(col+20736u*g,layers);continue;}
  for(var n=0u;n<4u;n++){
   let k=g*4u+n;let cell=fxGetGW(col+k*20736u);
   let wet=smoothstep(.00042,.0072,cell.x);
   path=min(path,max(wet,1.-smoothstep(.025,.19,jetLevel(i32(k))-top)));
   layers[n]=round(wet*1023.)*1024.+round(min(path,wet)*1023.);}
  ptPutGW(col+20736u*g,layers);}}
fn joinPathsB(a:vec4f,b:vec4f,c:vec4f,d:vec4f,e:vec4f,below:vec4f,above:vec4f)->vec4f{
 let high=floor(a/1024.)*1024.;let strength=high/1024.;
 let sides=max(max(b%1024.,c%1024.),max(d%1024.,e%1024.));
 let root=a-high;
 let z1=vec4f(below.w%1024.,root.xyz);let z2=vec4f(root.yzw,above.x%1024.);
 var q=min(strength,max(max(root,sides),max(z1,z2)));
 for(var j=0;j<3;j++){q=min(strength,max(q,max(q.xxyz,q.yzww)));}
 return high+q;}

var<storage,read_write> pathChangeGW:array<u32>;
var<workgroup> firstChangeGW:array<atomic<u32>,2>;
fn shareChangeGW(slot:u32,bit:u32){if bit!=0u{atomicOr(&firstChangeGW[slot],bit);}}
@compute @workgroup_size(64) fn linkAGW(@builtin(global_invocation_id) gid:vec3u){
 let i=gid.x;let slot=(i>>5u)&1u;
 let old=ptGetGW(i);var next=vec4f(0.);
 if (liveColsGW[(20736u+i%20736u)*2u]&(15u<<(4u*(i/20736u))))!=0u{next=linkFromFGW(i,old);}
 ptPutGW(pathOtherGW+i,next);
 shareChangeGW(slot,select(0u,1u<<(i&31u),any(old!=next)));
 workgroupBarrier();
 if (i&63u)<2u{let j=i&1u;pathChangeGW[(i>>5u)+j]=atomicLoad(&firstChangeGW[j]);}}

fn linkBorderGW(w:u32,off:u32,self_:u32)->u32{
 let i=off+w;let x=w%6u;let z=(w/6u)%108u;
 var bits=self_|(self_<<1u)|(self_>>1u);
 if x!=0u{bits|=pathChangeGW[i-1u]>>31u;}
 if x!=5u{bits|=pathChangeGW[i+1u]<<31u;}
 if z!=0u{bits|=pathChangeGW[i-6u];}
 if z!=107u{bits|=pathChangeGW[i+6u];}
 if w>=648u{bits|=pathChangeGW[i-648u];}else{bits|=0u-(pathChangeGW[off]&1u);}
 if w<3888u{bits|=pathChangeGW[i+648u];}else{bits|=0u-(pathChangeGW[off+4535u]>>31u);}
 return bits;}

fn linkFromFGW(i:u32,q:vec4f)->vec4f{
 let code=vec4u(q);if all((code>>vec4u(10u))==(code&vec4u(1023u))){return q;}
 let x=i%192u;let z=(i/192u)%108u;
 return joinPathsB(q,ptGetGW(i-min(1u,x)),ptGetGW(i+min(1u,191u-x)),ptGetGW(i-min(1u,z)*192u),ptGetGW(i+min(1u,107u-z)*192u),select(0.*q,ptGetGW(max(i,20736u)-20736u),i>=20736u),select(0.*q,ptGetGW(min(i+20736u,145151u)),i<124416u));}
fn linkWordFGW(w:u32)->u32{
 let prev=pathChangeGW[w+4536u];var visit=linkBorderGW(w,4536u,prev);var changed=0u;
 while visit!=0u{
  let lane=firstTrailingBit(visit);let bit=1u<<lane;visit&=visit-1u;
  let i=32u*w+lane;let old=ptGetGW(i);let next=linkFromFGW(i,old);
  if any(old!=next){changed|=bit;}
  if ((prev|changed)&bit)!=0u{ptPutGW(pathOtherGW+i,next);}}
 return changed;}
fn linkFromGGW(i:u32,q:vec4f)->vec4f{
 let code=vec4u(q);if all((code>>vec4u(10u))==(code&vec4u(1023u))){return q;}
 let x=i%192u;let z=(i/192u)%108u;
 return joinPathsB(q,ptGetGW(pathOtherGW+i-min(1u,x)),ptGetGW(pathOtherGW+i+min(1u,191u-x)),ptGetGW(pathOtherGW+i-min(1u,z)*192u),ptGetGW(pathOtherGW+i+min(1u,107u-z)*192u),select(0.*q,ptGetGW(pathOtherGW+max(i,20736u)-20736u),i>=20736u),select(0.*q,ptGetGW(pathOtherGW+min(i+20736u,145151u)),i<124416u));}
fn linkWordGGW(w:u32)->u32{
 let prev=pathChangeGW[w+0u];var visit=linkBorderGW(w,0u,prev);var changed=0u;
 while visit!=0u{
  let lane=firstTrailingBit(visit);let bit=1u<<lane;visit&=visit-1u;
  let i=32u*w+lane;let old=ptGetGW(pathOtherGW+i);let next=linkFromGGW(i,old);
  if any(old!=next){changed|=bit;}
  if ((prev|changed)&bit)!=0u{ptPutGW(i,next);}}
 return changed;}
fn linkBGW(w:u32){pathChangeGW[4536u+w]=linkWordGGW(w);}
fn linkCGW(w:u32){pathChangeGW[w]=linkWordFGW(w);}
fn linkDGW(w:u32){pathChangeGW[4536u+w]=linkWordGGW(w);}
fn linkEGW(w:u32){pathChangeGW[w]=linkWordFGW(w);}
fn linkFGW(w:u32){pathChangeGW[4536u+w]=linkWordGGW(w);}
fn linkGGW(w:u32){_ = linkWordFGW(w);}
fn oceanFieldBValue(old:vec4f,i:u32,dt:f32)->vec4f{
 let parcel=fxGetGW(i);if parcel.x<=0.{return vec4f(0.);}
 let k=i/20736u;let col=i%20736u;
 let reach=(ptGetGW(pathOtherGW+col+20736u*(k/4u))[k%4u]%1024.)/1023.;
 return parcel*smoothstep(.06,.76,reach);}

fn joinB(i:u32){if i<20736u{shPutGW(i,joinBValue(vec4f(0.),i,0.));}}
fn joinBValue(old:vec4f,i:u32,dt:f32)->vec4f{

 if (liveColsGW[(i+20736u)*2u]|liveColsGW[(i)*2u+1u])==0u{swell7[41472u+i]=vec4f(0.);return vec4f(0.,-2.,0.,0.);}
 let level=jetTop(i);var topMass=0.;var second=0.;var sumY=0.;var fall=0.;
 var connected=0.;var landed=vec4f(0.);
 var visit=liveColsGW[(i+20736u)*2u]|liveColsGW[(i)*2u+1u];
 while visit!=0u{let k=i32(firstTrailingBit(visit));visit&=visit-1u;
  let drop=jwGetGW(i+20736u*u32(k));if drop.x<0.{landed+=vec4f(-drop.x,drop.yzw);}

  if (liveColsGW[(i+20736u)*2u]&(1u<<u32(k)))==0u{continue;}
  let parcel=oceanFieldBValue(vec4f(0.),i+20736u*u32(k),0.);let m=parcel.x;if m<=.0002{continue;}
  let y=jetLevel(k);sumY+=m*y;second+=m*y*y;topMass+=m;fall+=parcel.w;
  let weight=smoothstep(.00048,.0034,m)*smoothstep(-.15,.05,y-level);
  connected+=m*weight;}
 swell7[41472u+i]=landed;let mean=sumY/max(.0001,topMass);
 let roof=mean+sqrt(max(0.,second/max(.0001,topMass)-mean*mean))*1.73;
 return vec4f(connected,select(-2.,roof,topMass>.0001),topMass,fall/max(.0001,topMass));}

fn skinReactionGW(old:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 let level=jetTop(i);let xy=vec2i(i32(i%192u),i32(i/192u));let shift=jetShiftGW();var impulse=vec2f(0.);
 let first=max(0,i32(floor((level+.48)*6.25)));
 for(var k=first;k<=min(first+3,27);k++){
  let q=previousLiquidGW(vec3i(xy,k),shift);if q.x<=0.{continue;}
  impulse+=skinExchangeGW(q,i,k,dt);}
 return vec4f(impulse,0.,0.);}
fn landB(unused:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 let c=vec2i(i32(i%192u),i32(i/192u));let a=swell7[41472u+i];var landed=a;
 let level=jetTop(i);let smoothB=controls[6].y;
 for(var t=-5;t<=5;t++){
  if t==0||c.x+t<0||c.x+t>=192{continue;}
  let k=u32(i32(i)+t);
  let share=.0295*(6.-abs(f32(t)))*(1.-smoothstep(.19,.73,abs(level-jetTop(k))));
  landed+=smoothB*share*(swell7[41472u+k]-a);}

 let lift=swell7[20736u+i];let contact=swell7[0u+i].xy;
 return vec4f(landed.x-lift.x,landed.yz-lift.yz+contact,landed.w);}

var<storage,read> breakerMix:array<vec4f>;
fn bmGW(i:u32)->vec4f{return breakerMix[i];}
fn bmStepGW(old:vec4f,i:u32,dt:f32)->vec4f{return crashB(vec4f(0.),i,dt);}
fn crashB(unused:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 let depthC=shore[i].y;
 if controls[3].w>0.||depthC<.002{return vec4f(0.);}
 let j=vec2i(i32(i%N),i32(i/N));let p=(vec2f(j)+.5)/12.-16.+gridB();let v=curGW(i).xy;
 let tick=min(dt,.0372);let u=vec2f(j)-v*tick*12.;let c=vec2i(floor(u));let f=fract(u);
 let delta=vec2i(round((gridB()-shore[147458u].xy)*12.));
 let drift=mix(mix(breakerTapGW(c,delta),breakerTapGW(c+vec2i(1,0),delta),f.x),mix(breakerTapGW(c+vec2i(0,1),delta),breakerTapGW(c+1,delta),f.x),f.y);
 var slam=0.;if j.y>=36&&j.y<252{let deposit=jetReturn[jetColumn(j)];slam=saturate(max(0.,-deposit.w)*8.);}
 let air=vec4f(saturate(shore[i].w*14.));
 let loss=slam+.12*air.w;
 let bore=saturate(drift*exp(-tick*3.8)+tick*10.*loss);
 let returning=smoothstep(.08,.68,-v.y)*smoothstep(-1.1,-.2,shore[i].x);
 let drag=min(.32,tick*(bore*1.1+1.55*loss+.31*air.w+returning*min(3.,air.w*2.2+bore*2.)));
 let axis=normalize(vec2f(v.x,max(.4,v.y)));
 let kick=axis*tick*slam*1.3*openSeaB(shore[i].x)*smoothstep(.13,.51,depthC)-v*drag;

 let impactC=slam*smoothstep(.05,.34,depthC);
 let flowC=tick*axis*1.4*impactC;
 return vec4f(saturate(bore+tick*6.*impactC),kick+flowC,loss+impactC);}

var<storage,read> current:array<vec4f>;
fn curGW(i:u32)->vec4f{return current[i];}
fn curStepGW(old:vec4f,i:u32,dt:f32)->vec4f{return transport(vec4f(0.),i,dt);}
fn waterCell(i:vec2i)->f32{let v=shore[idx(i)];return v.x+v.y;}
fn transport(unused:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
let j=vec2i(i32(i%N),i32(i/N));let b=shore[i];if b.y<.001||controls[3].w>0.{return vec4f(0.);}
let x=vec2i(1,0);let slope=6.*vec2f(waterCell(j+x)-waterCell(j-x),waterCell(j+x.yx)-waterCell(j-x.yx));
let h=b.x+b.y;let leftQ=swell7[idx(j-x)];let rightQ=swell7[idx(j+x)];let nearQ=swell7[idx(j+x.yx)];let farQ=swell7[idx(j-x.yx)];
let compression=6.*((leftQ.y/max(.035,leftQ.x)-rightQ.y/max(.035,rightQ.x))+(farQ.z/max(.035,farQ.x)-nearQ.z/max(.035,nearQ.x)));
let breaker=smoothstep(.045,.24,length(slope))*smoothstep(.35,2.6,compression)*(1.-smoothstep(.62,1.6,b.y));
let v=swell7[i].yz/max(.001,b.y);
let push=smoothstep(.75,1.75,length(v)/sqrt(9.81*max(.035,b.y)))*smoothstep(.002,.04,b.y);
let from_=vec2f(j)-v*min(.0372,dt)*12.;let a=vec2i(floor(from_));let f=fract(from_);
let shiftTrail=vec2i(round((gridB()-shore[147458u].xy)*12.));
let trail=mix(mix(currentTrailGW(a,shiftTrail),currentTrailGW(a+x,shiftTrail),f.x),mix(currentTrailGW(a+x.yx,shiftTrail),currentTrailGW(a+1,shiftTrail),f.x),f.y);
let rel=(vec2f(j)+.5)/12.-16.+gridB()-controls[2].xy;
let footV=vec2f(cos(controls[2].z),sin(controls[2].z))*sign(controls[3].y)*.127;
let wake=exp(-42.*dot(rel-footV,rel-footV))*smoothstep(.0,.08,abs(controls[3].y))*smoothstep(.008,.1,b.y);
return vec4f(v,max(wake,max(trail*exp(-dt*1.37),max(breaker,.31*push))),h);}

var<storage,read_write> sediment:array<vec4f>;
fn sandSlotGW(i:u32)->u32{return ringSlotGW(i,gridB());}
fn ringSlotGW(i:u32,origin:vec2f)->u32{let j=vec2i(i32(i%384u),i32(i/384u))+vec2i(round(origin*12.));if all(j>=vec2i(0))&&all(j<vec2i(384)){return u32(j.x+384*j.y);}let m=j%384;let s=select(m,m+384,m<vec2i(0));return u32(s.x+s.y*384);}
fn settleGW(i:u32){let slot=sandSlotGW(i);let prior=sediment[slot];let result=settle(prior,i,controls[7].z);if any(result!=prior){sediment[slot]=result;}}

var<storage,read_write> strandSmooth:array<vec4f>;

fn settle(unused:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
if controls[3].w>0.{return vec4f(0.);}
let j=vec2i(i32(i%N),i32(i/N));let b=shore[i];let tick=min(.0372,dt);let loadB=swell7[i].w;
if !(loadB>=0. && loadB<.5){return vec4f(0.);}
if b.y<.002{return vec4f(0.,loadB,0.,0.);}
if b.y>=.92&&loadB==0.{return vec4f(0.);}
let bedKey=lastIndexGW(i,vec2i(round((gridB()-shore[147458u].xy)*12.)));var cached=vec4f(0.);if bedKey<147456u{cached=unused;}var base=cached.z;

let v=curGW(i);let speed=length(v.xy);let surge=v.z+.86*breakerOldGW(i);
if loadB==0.&&speed+.48*surge<=.36{return vec4f(0.,0.,base,cached.w);}
if cached.w==0.{base=bed((vec2f(j)+.5)/12.-16.+gridB());}
let loose=smoothstep(.008,.14,b.x-base);

let exposed=smoothstep(-.065,.006,b.x-base);
let mobility=smoothstep(.36,1.45,speed+.48*surge);
let edgeB=1.-smoothstep(.31,.92,b.y);
let capacity=(.026*exposed+.097*loose)*min(.22,b.y)*mobility*edgeB;
let pickup=min(max(0.,b.x-base+.065),max(0.,capacity-loadB)*tick*(.89+3.55*loose+.68*min(1.,surge)));
let drop=select(max(0.,loadB-capacity)*tick*mix(5.6,2.35,mobility),loadB,b.y<.002);
return vec4f(max(0.,loadB+pickup-drop),drop-pickup,base,1.);}

fn faceSW(a:vec4f,b:vec4f,z:f32,w:f32,n:vec2f,va:vec2f)->vec4f{
 if a.x==0.&&b.x==0.{return vec4f(0.);}
 let dz=w-z;var da=a.x-max(0.,dz);var db=b.x-max(0.,-dz);if min(da,db)<=0.{da=max(0.,da);db=max(0.,db);}
 if da==0.&&db==0.{return vec4f(0.);}
 return fluxWetGW(a,b,da,db,n,va);}
fn fluxWetGW(a:vec4f,b:vec4f,da:f32,db:f32,n:vec2f,va:vec2f)->vec4f{
 let vb=b.yz/max(.0001,b.x);
 let u=dot(va,n);let v=dot(vb,n);

 let ca=sqrt(9.81*da);let cb=sqrt(9.81*db);
 let lo=min(0.,min(u-ca,v-cb));let hi=max(0.,max(u+ca,v+cb));
 let inv=1./max(.000001,hi-lo);

 let surgeMix=mix(1.18,.29,smoothstep(.16,.6,min(da,db)))*smoothstep(.018,.14,min(da,db))*smoothstep(.009,.082,abs(da-db))*smoothstep(.015,.27,u-v);

 let lateralB=abs(n.x)*smoothstep(.04,.29,min(da,db))*(1.-smoothstep(.82+controls[6].y,1.55+controls[6].y,max(da,db)))*smoothstep(.08,.62,max(va.y,vb.y));

 let compressionGW=smoothstep(.11,1.06,u-v)*smoothstep(.11,.43,min(da,db));
 let reliefGW=abs(da-db)/max(.05,da+db);
 let steepGW=smoothstep(.009,.082,reliefGW)*compressionGW;
 let mixingGW=surgeMix*(1.-.74*saturate(controls[5].w)*steepGW);
 let eddyB=mixingGW+(.82+.53*controls[6].y-.45*mixingGW)*lateralB;
 let mass=(hi*da*u-lo*db*v+hi*lo*(db-da))*inv+eddyB*(da-db);
 let normalFlux=(hi*da*u*u-lo*(db*v*v+4.905*(db*db-da*da))+lo*hi*(db*v-da*u))*inv+eddyB*(da*u-db*v);
 let mom=n*normalFlux+mass*select(vb-v*n,va-u*n,mass>=0.)+.88*lateralB*min(da,db)*vec2f(0.,va.y-vb.y);
 let dye=select(b.w/max(.0001,b.x),a.w/max(.0001,a.x),mass>0.);
 return vec4f(mass,mom,mass*dye);
}
fn evolveSW(a:vec4f,net:vec4f,z:f32,p:vec2f,dt:f32,timeB:f32)->vec4f{
 var q=a-net*(12.*dt);

 if p.y< -22.5{
 let weight=1.-exp(-dt*13.*smoothstep(22.5,28.6,-p.y));
 let spectrum=spectrumB(p,timeB);let dep=max(0.,spectrum.x-z);
 q=mix(q,vec4f(dep,dep*spectrum.yz,0.),weight);}
 if q.x<=.00035{return vec4f(max(0.,q.x),0.,0.,max(0.,q.w));}
 q.w=max(0.,q.w);
 let speed=length(q.yz)/q.x;
 let broken=(1.-smoothstep(.045,.38,q.x))*smoothstep(.22,.97,speed);

 let uphill=smoothstep(.0,.32,q.z/max(.001,q.x));
 let beachDrag=uphill*smoothstep(-.07,.46,z)*(1.-.73*smoothstep(.08,.58,q.x));

 let shallowB=1.-smoothstep(.12,.93,q.x);
 let edgeB=smoothstep(-1.08,.05,z);
 let boreLoss=mix(edgeB,shallowB,.52)*smoothstep(.32,1.65,speed)*uphill;
 let reboundB=edgeB*smoothstep(.32,1.18,-q.z/max(.001,q.x));
 let friction=1.+dt*(.032+1.36*boreLoss+2.7*reboundB+4.6*controls[5].x*beachDrag+.57*broken+.012*speed/pow(max(.012,q.x),1.3333));
 let limit=max(.22,mix(6.25,8.48,saturate(controls[6].w-1.))-sqrt(9.81*q.x));
 let momentum=q.yz*min(1./friction,limit/max(.001,speed));
 return vec4f(q.x,momentum,q.w);}
fn jettisonB(i:u32)->bool{return i/N>=36u&&i/N<252u;}
fn initialSW(i:u32,dt:f32)->vec4f{let v=priorBedGW(i);let oldId=lastIndexGW(i,vec2i(round((gridB()-alignedshore[147457u].xy)*12.)));var a=vec4f(v.y,0.,0.,0.);if oldId<147456u{a=vec4f(v.y,(curGW(oldId).xy+bmGW(oldId).yz)*v.y,sediment[sandSlotGW(i)].x);}let p=(vec2f(f32(i%N),f32(i/N))+.5)/12.-16.+gridB();
 if a.x>0.{let lift=obstacleGW(p);if lift>0.{let under=max(0.,a.x-lift);a=vec4f(under,a.yz*(under/a.x),a.w);}}
 if jettisonB(i){let col=jetColumn(vec2i(i32(i%N),i32(i/N)));let deltaCenterGW=priorJetGW(u32(col),jetShiftGW());var delta=deltaCenterGW;

 if delta.x>0.{for(var n=0;n<4;n++){
 let stepJ=array<i32,4>(1,-1,192,-192)[n];let targetJ=col+stepJ;
 if targetJ<0||targetJ>=20736||abs(targetJ%192-col%192)>1{continue;}
 let neighborJ=priorJetGW(u32(targetJ),jetShiftGW());if neighborJ.x>0.{delta+=.19*(neighborJ-deltaCenterGW);}}}
 a=vec4f(max(0.,a.x+delta.x),a.yz+delta.yz,a.w);}

 if (controls[3].z>0.||abs(controls[3].y)>.0)&&a.x>.003{
 let dir=vec2f(controls[9].x,-controls[9].y);
 let off=p-controls[2].xy-vec2f(-dir.y,dir.x)*sign(controls[3].y)*.127;
 let kick=off*(21.*controls[3].z+950.*abs(controls[3].y))*exp(-dot(off,off)*18.)*min(.32,a.x)*min(dt,.037);
 a+=vec4f(0.,kick,0.);}return a;}

var<storage,read_write> swell7:array<vec4f>;

fn slotprepareShelf(i:u32){if i<24577u{swell7[0u+i]=prepareShelf(vec4f(0.),i,controls[7].z);}}
fn slothalfShelfB(i:u32){if i<24577u{swell7[24577u+i]=halfShelfB(vec4f(0.),i,controls[7].z);}}
fn slotliftHeadB(i:u32){if i<20736u{swell7[0u+i]=liftHeadB(vec4f(0.),i,controls[7].z);}}
fn slotevolveSkinGW(i:u32){if i<20736u{swell7[0u+i]=evolveSkinGW(vec4f(0.),i,controls[7].z);}}
fn slotfeedB(i:u32){if i<20736u{swell7[0u+i]=feedB(vec4f(0.),i,controls[7].z);}}
fn slotskinReactionGW(i:u32){if i<20736u{swell7[0u+i]=skinReactionGW(vec4f(0.),i,controls[7].z);}}
fn slotshareHeadB(i:u32){if i<20736u{swell7[20736u+i]=shareHeadB(vec4f(0.),i,controls[7].z);}}
fn slotwetIndexGW(i:u32){if i<20736u{swell7[41472u+i]=wetIndexGW(vec4f(0.),i,controls[7].z);}}
fn primeWaveGW(old:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 let a=initialSW(i,dt);
 if all(abs(a)<vec4f(32.,250.,250.,.5)) && a.x>=0.{return a;}
 return vec4f(clamp(priorBedGW(i).y,0.,16.),0.,0.,0.);}
var<storage,read_write> dryBlocksGW:array<u32>;
fn indexShoreGW(i:u32){foamTilesGW(i);wetRippleGW(i);}
fn foamTilesGW(i:u32){let base=vec2i(i32(i%48u),i32(i/48u))*8;var live=0u;
 for(var z=0;z<8;z++){for(var x=0;x<8;x++){let a=drawnSeaGW[idx(base+vec2i(x,z))];if a.x>= -.5&&a.y>= -.5{live=1u;break;}}if live!=0u{break;}}
 dryBlocksGW[4608u+i]=live;}
fn dryIndexGW(i:u32){let j=vec2i(i32(i%48u),i32(i/48u));let base=j*8;var dry=1u;
 for(var z=0;z<8;z++){for(var x=0;x<8;x++){
 let a=swell7[idx(base+vec2i(x,z))];if any(a!=vec4f(0.)){dry=0u;break;}}if dry==0u{break;}}
 dryBlocksGW[i]=dry;}
fn expandDryGW(i:u32){let c=vec2i(i32(i%48u),i32(i/48u));var dry=dryBlocksGW[i];
 if dry!=0u{for(var z=-1;z<=1;z++){let row=48*clamp(c.y+z,0,47);for(var x=-1;x<=1;x++){dry&=dryBlocksGW[row+clamp(c.x+x,0,47)];}}}

 var edges=0u;if dry==0u&&dryBlocksGW[i]!=0u{edges=16u;for(var dz=-1;dz<=1;dz++){for(var dx=-1;dx<=1;dx++){
 let n=clamp(c+vec2i(dx,dz),vec2i(0),vec2i(47));if dryBlocksGW[n.x+48*n.y]==0u{edges|=1u<<u32((dz+1)*3+dx+1);}}}}
 dryBlocksGW[6912u+i]=dry+(edges<<1u);}
fn safeDryGW(j:vec2i,p:vec2f)->bool{if p.y< -10.75{return false;}let code=dryBlocksGW[6912+j.x/8+48*(j.y/8)];if code<2u{return code==1u;}
 let mask=code>>1u;if (mask&170u)!=0u{return false;}let d=j%8;
 return ((mask&1u)==0u||d.x+d.y>6)&&((mask&4u)==0u||7-d.x+d.y>6)&&((mask&64u)==0u||d.x+7-d.y>6)&&((mask&256u)==0u||14-d.x-d.y>6);}
var<workgroup> waveBlockGW:array<vec4f,180>;
var<workgroup> bedBlockGW:array<f32,180>;
var<workgroup> waveEdgeGW:array<vec4f,256>;
fn windowedGW()->bool{return controls[11].w>0.;}
fn parkedGW(j:vec2i)->bool{return windowedGW()&&(any(j<vec2i(64))||any(j>=vec2i(320)));}
fn parkWaveGW(i:u32,p:vec2f,stage:u32){
 if stage==0u{alignedfizz[294912u+i]=vec4f(shelfB(p,priorBedGW(i).x).xyz,0.);}
 else if (stage&1u)==0u{alignedfizz[294912u+i]=swell7[i];}
 else if stage==1u{swell7[i]=drawnSeaGW[i];}
 else{swell7[i]=alignedfizz[294912u+i];}}
fn tileWaveGW(id:u32,stage:u32){let tile=id/128u;let thread=id%128u;let origin=vec2i(i32(i32(2u*(tile%24u))),i32(tile/24u))*8;
 let even=(stage&1u)==0u;

 let y0=(f32(origin.y)+.5)/12.-16.+gridB().y;
 let idle=dryBlocksGW[6912u+tile*2u]==1u&&dryBlocksGW[6913u+tile*2u]==1u&&y0>=select(-10.75,12.,stage==7u);
 let parked=parkedGW(origin);
 if !idle&&!parked{for(var n=thread;n<180u;n+=128u){let cell=origin+vec2i(i32(n%18u),i32(n/18u))-1;let i=idx(cell);if even{waveBlockGW[n]=swell7[i];}else if stage==1u{waveBlockGW[n]=drawnSeaGW[i];}else{waveBlockGW[n]=alignedfizz[294912u+i];}bedBlockGW[n]=priorBedGW(i).x+obstacleGW((vec2f(cell)+.5)/12.-16.+gridB());}}
 workgroupBarrier();let local=vec2i(i32(thread%16u),i32(thread/16u));let j=origin+local;let i=idx(j);let p=(vec2f(j)+.5)/12.-16.+gridB();let ix=local.x+18*local.y+19;
 let dx=vec2i(1,0);let dz=vec2i(0,1);
 var speed=vec2f(0.);
 if !idle&&!parked{let centre=waveBlockGW[ix];let level=bedBlockGW[ix];speed=centre.yz/max(.0001,centre.x);for(var k=0u;k<2u;k++){
 let dir=select(dx,dz,k==1u);
 let adjacent=ix+dir.x+18*dir.y;
 let other=waveBlockGW[adjacent];let delta=bedBlockGW[adjacent]-level;
 var edge=vec4f(0.);
 if centre.x==0.&&other.x==0.{}else if min(centre.x,other.x)>abs(delta){edge=fluxWetGW(centre,other,centre.x-max(0.,delta),other.x-max(0.,-delta),vec2f(dir),speed);}
 else{edge=faceSW(centre,other,level,bedBlockGW[adjacent],vec2f(dir),speed);}
 if j.y!=0&&j[k]==383{edge=faceSW(centre,vec4f(centre.x,reflect(centre.yz,vec2f(dir)),centre.w),level,level,vec2f(dir),speed);}
 if j[k]==383{edge.w=0.;}waveEdgeGW[thread*2u+k]=edge;}}
 workgroupBarrier();
 if parked{parkWaveGW(i,p,stage);return;}
 if idle||((stage!=7u||p.y>=12.)&&safeDryGW(j,p)){if even{alignedfizz[294912u+i]=vec4f(0.);}else{swell7[i]=vec4f(0.);}return;}
 let a=waveBlockGW[ix];let z=bedBlockGW[ix];var balance=waveEdgeGW[thread*2u]+waveEdgeGW[thread*2u+1u];
 for(var k=0u;k<2u;k++){let dir=select(dx,dz,k==1u);let n=ix-dir.x-18*dir.y;let b=waveBlockGW[n];let w=bedBlockGW[n];
 if (local[k]&7)==0&&j[k]>0&&min(a.x,b.x)>abs(z-w){balance+=fluxWetGW(a,b,a.x-max(0.,w-z),b.x-max(0.,z-w),-vec2f(dir),speed);}
 else if (local[k]&7)==0||min(a.x,b.x)<=abs(z-w){var src=b;if j.y!=0&&j[k]==0{src=vec4f(b.x,reflect(b.yz,vec2f(dir)),b.w);}var face=faceSW(a,src,z,w,-vec2f(dir),speed);if j[k]==0{face.w=0.;}balance+=face;}
 else{let edge=waveEdgeGW[(thread-select(1u,16u,k==1u))*2u+k];let da=a.x-max(0.,w-z);let db=b.x-max(0.,z-w);
 balance+=-edge+vec4f(0.,vec2f(dir)*4.905*(da*da-db*db),0.);}}
 let low=tierGW()==2u;let dt=controls[7].z;let tick=select(min(.00465,dt/8.),min(.00562,dt/6.),low);
 var behind=7u-stage;if low&&stage<4u{behind-=2u;}
 var next=evolveSW(a,balance,z,p,tick,controls[1].x-f32(behind)*tick);
 if stage==7u&&p.y<12.{let edge=abs(p-gridB());var rim=smoothstep(11.8,15.8,max(edge.x,edge.y));if windowedGW(){rim=smoothstep(7.6,10.6,max(edge.x,edge.y));}if rim>0.{let far=shelfB(p,z);let w=1.-exp(-min(dt,.0372)*rim*10.);next=vec4f(mix(next.xyz,far.xyz,w),next.w);}}
 if even{alignedfizz[294912u+i]=next;}else{swell7[i]=next;}}
@compute @workgroup_size(128) fn waveTile0(@builtin(global_invocation_id) gid:vec3u){tileWaveGW(gid.x,0u);}
@compute @workgroup_size(128) fn waveTile1(@builtin(global_invocation_id) gid:vec3u){tileWaveGW(gid.x,1u);}
@compute @workgroup_size(128) fn waveTile2(@builtin(global_invocation_id) gid:vec3u){tileWaveGW(gid.x,2u);}
@compute @workgroup_size(128) fn waveTile3(@builtin(global_invocation_id) gid:vec3u){tileWaveGW(gid.x,3u);}
@compute @workgroup_size(128) fn waveTile4(@builtin(global_invocation_id) gid:vec3u){tileWaveGW(gid.x,4u);}
@compute @workgroup_size(128) fn waveTile5(@builtin(global_invocation_id) gid:vec3u){tileWaveGW(gid.x,5u);}
@compute @workgroup_size(128) fn waveTile6(@builtin(global_invocation_id) gid:vec3u){tileWaveGW(gid.x,6u);}
@compute @workgroup_size(128) fn waveTile7(@builtin(global_invocation_id) gid:vec3u){tileWaveGW(gid.x,7u);}

var<storage,read_write> drawnSeaGW:array<vec4f>;
fn drawPairGW(j:vec2i,span:i32,tick:f32)->vec4f{
 if j.y<40||j.y>=248{return vec4f(0.);}
 let c=vec2i(j.x/2,j.y/2-18);let side=vec2i(j.x%2*2-1,j.y%2*2-1);
 let head=mix(mix(headTapGW(headIdB(c),jetShiftGW()),headTapGW(headIdB(c+vec2i(side.x,0)),jetShiftGW()),.25),mix(headTapGW(headIdB(c+vec2i(0,side.y)),jetShiftGW()),headTapGW(headIdB(c+side),jetShiftGW()),.25),.25);
 if head.w<.015||head.z<.058{return vec4f(0.);}
 let r=idx(j);let d=idx(j+vec2i(0,span));let top=alignedfizz[294912u+r];let pool=alignedfizz[294912u+d];
 if top.x<.25||pool.x<.095{return vec4f(0.);}
 let drop=top.x+priorBedGW(r).x-pool.x-priorBedGW(d).x;
 let run=top.z/top.x;let closing=run-pool.z/pool.x;
 let active_=smoothstep(.04,.42,drop)*smoothstep(.08,.84,run)*smoothstep(.03,.79,closing);
 let intake=smoothstep(.095,.46,pool.x)*smoothstep(.25,.65,top.x)*smoothstep(.25,.92,head.y);
 let rate=1.48*sqrt(9.81*min(1.45,min(head.z,max(0.,drop))))*head.w*active_*intake;
 let share=min(.125,tick*rate*clamp(controls[5].w,0.,1.6)*.5);
 return pool*(share*min(1.,.86/pool.x));}
fn drawFaceGW(old:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 let j=vec2i(i32(i%N),i32(i/N));let state=alignedfizz[294912u+i];
 if j.y<40||j.y>262||state.x<.095||controls[3].w>0.{return state;}
 let t=min(.0372,dt);
 let feed=drawPairGW(j,8,t)+drawPairGW(j,15,t);
 let loss=drawPairGW(j-vec2i(0,8),8,t)+drawPairGW(j-vec2i(0,15),15,t);
 return state+feed-loss;}

var<storage,read> outerSurf:array<vec4f>;

fn shelfOrigin()->f32{return round(controls[2].x*2.)*.5;}
fn shelfIndex(j:vec2i)->u32{let k=clamp(j,vec2i(0),vec2i(255,95));return u32(k.x+256*k.y);}
fn shelfPos(j:vec2i)->vec2f{return vec2f(j)*.5+vec2f(shelfOrigin()-63.75,-29.75);}

fn prepareShelf(old:vec4f,i:u32,dt:f32)->vec4f{
 if i==24576u{return vec4f(shelfOrigin(),3.,0.,0.);}
 let j=vec2i(i32(i%256u),i32(i/256u));let pos=shelfPos(j);
 let k=j.x+i32(round(2.*(shelfOrigin()-outerSurf[24576u].x)));
 if k<0||k>=256||outerSurf[24576u].y!=3.||controls[3].w>0.{
 let base=bed(pos);let src=initialSeaGW(pos,controls[1].x);let h=max(0.,src.x-base);return vec4f(h,h*src.yz,base);}
 return outerSurf[u32(k)+256u*(i/256u)];}

fn halfShelfB(old:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 if i==24576u{return swell7[0u+i];}
 let j=vec2i(i32(i%256u),i32(i/256u));let p=shelfPos(j);let a=swell7[0u+i];var net=vec4f(0.);
 for(var k=0;k<4;k++){let dir=array<vec2i,4>(vec2i(1,0),vec2i(-1,0),vec2i(0,1),vec2i(0,-1))[k];let b=swell7[0u+shelfIndex(j+dir)];
 net+=faceSW(vec4f(a.xyz,0.),vec4f(b.xyz,0.),a.w,b.w,vec2f(dir),a.yz/max(.0001,a.x));}
 let next=evolveSW(vec4f(a.xyz,0.),net/6.,a.w,p,min(dt,.0372)*.5,controls[1].x-min(dt,.0372)*.5);
 return vec4f(next.xyz,a.w);}
fn advanceShelf(old:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 if i==24576u{return swell7[24577u+i];}
 let j=vec2i(i32(i%256u),i32(i/256u));let p=shelfPos(j);let a=swell7[24577u+i];var net=vec4f(0.);
 for(var k=0;k<4;k++){let dir=array<vec2i,4>(vec2i(1,0),vec2i(-1,0),vec2i(0,1),vec2i(0,-1))[k];let b=swell7[24577u+shelfIndex(j+dir)];
 net+=faceSW(vec4f(a.xyz,0.),vec4f(b.xyz,0.),a.w,b.w,vec2f(dir),a.yz/max(.0001,a.x));}
 let next=evolveSW(vec4f(a.xyz,0.),net/6.,a.w,p,min(dt,.0372)*.5,controls[1].x);
 let result=vec4f(next.xyz,a.w);coastView[i+147456u]=result;return result;}
fn shelfB(p:vec2f,base:f32)->vec4f{
 let reachB=max(smoothstep(23.1,29.65,-p.y),smoothstep(57.,63.5,abs(p.x-shelfOrigin())));
 var oceanB=vec4f(0.);
 if reachB>0.{let srcB=spectrumB(p,controls[1].x);let dB=max(0.,srcB.x-base);oceanB=vec4f(dB,dB*srcB.yz,0.);if reachB>=1.{return oceanB;}}
 if p.y>17.{return vec4f(0.);}
 let uv=(p-vec2f(shelfOrigin()-63.75,-29.75))*2.;let j=vec2i(floor(uv));let f=fract(uv);let x=vec2i(1,0);
 let a=mix(outerSurf[shelfIndex(j)],outerSurf[shelfIndex(j+x)],f.x);
 let b=mix(outerSurf[shelfIndex(j+x.yx)],outerSurf[shelfIndex(j+1)],f.x);
 let q=mix(a,b,f.y);let depth=max(0.,q.w+q.x-base)*smoothstep(.0,.033,q.x);
 return mix(vec4f(depth,q.yz*min(1.2,depth/max(.002,q.x)),0.),oceanB,reachB);}

var<storage,read> headWet:array<vec4f>;
fn headIdB(v:vec2i)->u32{let j=clamp(v,vec2i(0),vec2i(191,107));return u32(j.x+192*j.y);}
fn headTapGW(i:u32,shift:vec2i)->vec4f{
 let u=vec2i(i32(i%192u),i32(i/192u))+shift;
 if controls[3].w>0.||any(u<vec2i(0))||any(u>=vec2i(192,108)){return vec4f(0.);}
 return headWet[headIdB(u)];}
fn liftHeadB(old:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 let c=vec2i(i32(i%192u),i32(i/192u));let j=jetBase(i);let v=curGW(idx(j)).xy;
 let ex=vec2i(1,0);let ez=ex.yx;let tick=min(.0372,dt);
 let depth=shore[idx(j)].y;let surface=jetTop(i);
 let dx=jetTop(headIdB(c-2*ex))-jetTop(headIdB(c+2*ex));
 let dz=jetTop(headIdB(c-2*ez))-jetTop(headIdB(c+2*ez));

 var grad=vec2f(dx,dz)*3.;
 for(var m=-3;m<=3;m++){
  if m==0{continue;}
  let loc=c+ex*m;let w=1.-.2*abs(f32(m));
  grad+=w*vec2f(jetTop(headIdB(loc-2*ex))-jetTop(headIdB(loc+2*ex)),jetTop(headIdB(loc-2*ez))-jetTop(headIdB(loc+2*ez)));}
 grad/=6.6;
 let damping=controls[6].y;
 let filtered=mix(vec2f(dx,dz),grad,damping);
 let normal=normalize(vec2f(clamp(filtered.x,-.55,.55),.08+.036*damping+max(0.,filtered.y)));
 let ahead=vec2i(round(6.*normal));
 let trough=jetTop(headIdB(c+ahead));let upstream=jetTop(headIdB(c-ahead));
 let fall=max(0.,max(surface,upstream)-trough);
 let crest=dot(curGW(idx(j-ahead)).xy,normal);
 let squeeze=crest-dot(curGW(idx(j+ahead)).xy,normal);
 let run=max(0.,dot(v,normal));
 let rise=max(.0,filtered.y+.19*max(0.,squeeze));
 let depthGate=smoothstep(.18,.68,depth)*(1.-smoothstep(2.2,3.2,depth));
 let steepGate=smoothstep(.025,.32,rise)*smoothstep(.08,.64,run+.38*max(.0,crest));
 let wetGate=smoothstep(.07,.38,depth+trough-surface);

 let relativeHead=fall/max(.26,depth-.56*fall);
 let severity=smoothstep(.21,1.04,relativeHead);
 let stress=steepGate*depthGate*wetGate*smoothstep(.065,.42,fall)*(.51+.49*severity);

 let speed=clamp(.77*sqrt(9.81*depth)+.49*run,.0,5.64);
 let src=vec2f(c)-tick*6.*(speed*normal+.43*(v-dot(v,normal)*normal));
 let a=vec2i(floor(src));let f=fract(src);
 let history=mix(mix(headTapGW(headIdB(a),vec2i(round((gridB()-shore[147458u].xy)*6.))),headTapGW(headIdB(a+ex),vec2i(round((gridB()-shore[147458u].xy)*6.))),f.x),mix(headTapGW(headIdB(a+ez),vec2i(round((gridB()-shore[147458u].xy)*6.))),headTapGW(headIdB(a+1),vec2i(round((gridB()-shore[147458u].xy)*6.))),f.x),f.y);
 let response=clamp(.46*sqrt(fall/9.81),.085,.19);
 let strength=mix(history.w,stress,1.-exp(-tick/select(.188,response,stress>history.w)));
 let height=mix(history.z,fall,1.-exp(-tick*12.));
 let memory=smoothstep(.23,.92,length(history.xy))*damping*exp(-tick*8.);
 return vec4f(normalize(mix(normal,history.xy,memory)),height,strength);}
fn spreadHeadB(old:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 let c=vec2i(i32(i%192u),i32(i/192u));let center=swell7[0u+i];var total=vec4f(0.);var weight=0.;
 let level=jetTop(i);let across=vec2f(center.y,-center.x);
 for(var k=-5;k<=5;k++){
 let other=headIdB(c+vec2i(round(across*f32(k))));
 let w=(1.-abs(f32(k))/6.)*(1.-smoothstep(.12,.59,abs(jetTop(other)-level)));
 total+=swell7[0u+other]*w;weight+=w;}
 let q=mix(center,total/max(.01,weight),1.-exp(-min(.0372,dt)*(24.+41.*controls[6].y)));
 return vec4f(normalize(q.xy),q.zw);}

var<storage,read> boilNow:array<vec4f>;

fn gatherBoilGW(i:u32){swell7[i]=carryBoilB(vec4f(0.),i,controls[7].z);}
fn carryBoilB(old:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 let j=vec2f(f32(i%N),f32(i/N));let tick=min(.0372,dt);
 let gas=foamNowGW(i);if controls[3].w>0.||(shore[i].y<=.065&&gas.y+gas.z<.00005){return vec4f(0.);}
 let v=mix(fdGW(i).xy,fdGW(i).zw,gas.z/max(.00001,gas.y+gas.z));
 let p=j+round((gridB()-shore[147458u].xy)*12.)-tick*12.*v;
 if controls[3].w>0.||any(p<vec2f(0.))||any(p>vec2f(383.)){return vec4f(0.);}
 let c=vec2i(floor(p));let a=fract(p);let e=vec2i(1,0);
 let prior=mix(mix(boilNow[idx(c)],boilNow[idx(c+e)],a.x),mix(boilNow[idx(c+e.yx)],boilNow[idx(c+1)],a.x),a.y);
 let pace=clamp(length(v)/1.4,0.,1.)*mix(floor((controls[7].y%256.)*.5)*.01,1.,smoothstep(.10,1.15,length(curGW(i).xy)))*(controls[7].y%2.)*.2;
 let densityPaceGW=mix(controls[8].y,1.,smoothstep(.012,.023,gas.y+gas.z));
 let motionGateGW=smoothstep(.005,.045,length(curGW(i).xy));
 let phase=prior.w+tick*controls[8].z*motionGateGW*densityPaceGW*.03125*1.8*3.*pace*(1.+prior.y*max(0.,controls[6].x-1.));
 let packed=pack2x16float(vec2f(prior.z,fdGW(i).y));
 return vec4f(prior.xy,bitcast<f32>(packed),phase);}
fn firstBoilB(old:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 let tick=min(.0372,dt);let j=vec2i(i32(i%N),i32(i/N));let dz=vec2i(0,6);
 let gas=foamNowGW(i);let past=swell7[i];let inputs=unpack2x16float(bitcast<u32>(past.z));let wet=smoothstep(.065,.32,shore[i].y);
 if controls[3].w>0.|| (wet==0.&&gas.y+gas.z<.00005){return vec4f(0.);}
 let drop=waterCell(j)-waterCell(j+dz);let high=waterCell(j-dz)-waterCell(j);
 let rising=smoothstep(.012,.087,drop)*smoothstep(.007,.063,drop-high)*smoothstep(.028,.26,inputs.y);
 var lift=0.;var slam=0.;
 if j.y>=36 && j.y<252{
  let col=jetColumn(j);let flux=jetReturn[col];
  lift=max(smoothstep(.027,.37,headWet[col].w),smoothstep(.0004,.018,-flux.x));
  slam=smoothstep(.001,.047,-flux.w);}

 let birth=smoothstep(.3,3.2,gas.w)*smoothstep(.0004,.007,gas.y);
 let source=wet*max(max(rising,lift),birth*smoothstep(.008,.068,drop));
 let fatigue=mix(inputs.x,source,1.-exp(-tick*select(2.8,4.9,source>inputs.x)));
 let push=max(source*(1.-.79*inputs.x),.62*wet*slam);
 let heat=max(push,past.y*exp(-tick*5.4));
 let support=max(max(source,heat),smoothstep(.00003,.0009,gas.y+gas.z));
 let extra=past.x*exp(-tick*(1.-support)*1.2)+tick*heat*max(0.,controls[6].x-1.)*1.8*controls[5].y;
 return vec4f(extra,heat,fatigue,past.w);}

fn floodedGW(j:vec2i,p:vec2f,floorY:f32)->f32{
 let lift=obstacleGW(p);if lift<=0.{return shore[idx(j)].y;}
 var sum=0.;var count=0.;
 for(var k=0;k<16;k++){
  let ring=(2+4*(k/8));let dir=array<vec2i,8>(vec2i(1,0),vec2i(-1,0),vec2i(0,1),vec2i(0,-1),vec2i(1,1),vec2i(-1,1),vec2i(1,-1),vec2i(-1,-1))[k%8];
  let v=shore[idx(j+dir*ring)];if v.y>.004{sum+=v.x+v.y;count+=1.;}}
 if count==0.{return shore[idx(j)].y;}
 return max(0.,min(sum/count,floorY+lift)-floorY);}
fn columnSumGW(i:u32){
 let j=vec2i(i32(i%384u),i32(i/384u));var s=shore[i];
 let point=(vec2f(j)+.5)/12.-16.+gridB();
 if s.y<.002{s.y=floodedGW(j,point,s.x);}coastView[i]=s;
 let thickness=joinedB(point);
 drawnSeaGW[i]=vec4f(s.x+s.y+thickness,curGW(i).y,s.y,0.);}
fn boundSeaGW(i:u32){if controls[10].z>.5{return;}
 let j=vec2i(i32(i%32u),i32(i/32u));let origin=j*12;
 var top=-100.;var low=100.;
 for(var z=-1;z<=12;z++){
  let start=172032u+idx(origin+vec2i(0,z));
  for(var x=-1;x<=12;x++){
   let h=coastView[start+u32(clamp(origin.x+x,0,383))-u32(origin.x)].x;
   top=max(h,top);low=min(low,h);}}
 let base=j*6-vec2i(0,18);var plume=0.;var roof=-2.;
 if base.y>= -6&&base.y<=108{
  for(var z=-1;z<=6;z++){for(var x=-1;x<=6;x++){
    let index=headIdB(base+vec2i(x,z));let sample=shGetGW(index);
    plume=max(plume,sample.z);roof=max(roof,sample.y);}}}

 coastView[614506u+i]=vec4f(top+.003,low-.003,plume,roof);}
fn bayBoundsGW(i:u32){if controls[10].z>.5{return;}let base=615530u+2u*(i%4u)+16u*(i/4u);var h=coastView[base];for(var k=1u;k<4u;k++){let v=coastView[base+k%2u+8u*(k/2u)];let low=min(h.y,v.y);h=max(h,v);h.y=low;}coastView[1205418u+i]=h;}
fn wideBoundsGW(i:u32){if controls[10].z>.5{return;}var h=vec4f(-100.,100.,0.,-100.);let base=614506u+4u*(i%8u)+128u*(i/8u);
 for(var k=0u;k<16u;k++){let v=coastView[base+k%4u+32u*(k/4u)];let low=min(h.y,v.y);h=max(h,v);h.y=low;}coastView[615530u+i]=h;}
var<storage,read_write> coastView:array<vec4f>;

fn lowerLevelGW(i:u32)->f32{return drawnSeaGW[i].x;}

fn classifyWashGW(i:u32){let base=vec2i(i32(i%48u),i32(i/48u))*8;var occupied=false;var wet=false;var activeFlow=false;var mixed=false;var present=false;
 let first=coastView[172032u+idx(base)];let ref_=first.yz;
 for(var z=-1;z<=8;z++){for(var x=-1;x<=8;x++){
 let j=idx(base+vec2i(x,z));let gas=foamNowGW(j);let a=coastView[172032u+j];wet=wet||shore[j].y>.002;
 occupied=occupied||any(gas!=vec4f(0.));activeFlow=activeFlow||gas.y>.00005;
 if a.w>.5{present=true;mixed=mixed||first.w<=.5||any(a.yz!=ref_);}
 }}
 let kind=select(select(0.,1.,wet),select(2.,3.,activeFlow),occupied);
 coastView[1549500u+i]=vec4f(ref_,select(0.,select(1.,2.,mixed),present),kind);}
fn anchorGW(id:u32)->vec3f{
 let f=f32(id);let group=floor(f/4.);let member=f%4.;
 let mid=group*5.7-32.;let tile=round((controls[2].x-mid)/68.4);
 let seed=vec2f(group,tile)+.57;let pick=diceLL(seed*3.4);
 let x=mid+tile*68.4+2.8*(pick-.5)+1.05*(member-1.5);
 let line=duneLineB(x);
 var z=line-5.2+5.5*diceLL(seed-1.7)+1.54*sin(f*33.4+tile);
 let far=min(1.,abs(tile));let roam=vec2f(diceLL(vec2f(f,tile*7.3))-.5,diceLL(vec2f(tile*3.1,f+9.))-.5)*far;
 var size=(.68+.65*diceLL(seed+7.))*(.72+.44*cos(f*3.+pick));
 if id>=48u&&id<54u{z=line-4.+4.*pick;size=1.6+2.4*diceLL(seed+member);}
 z+=roam.y*5.;size*=1.+.7*roam.x*roam.y*4.;
 if id>=54u{
  let driftX=array<f32,6>(-9.6,15.,-24.,8.7,-13.1,22.)[id-54u];
  let lap=round((controls[2].x-driftX)/54.);let stray=(diceLL(vec2f(f,lap*5.7))-.5)*min(1.,abs(lap));
  let dx=driftX+54.*lap+22.*stray;
  return vec3f(dx,10.8+2.7*sin(f*6.85+dx*.19)+2.*stray,select(.73,1.97,id==54u||id==55u));}
 return vec3f(x+14.*roam.x,z,size);}

fn obstacleGW(p:vec2f)->f32{
 if p.y<5.8{return 0.;}
 var top=0.;
 for(var id=select(54u,48u,p.y>11.);id<select(60u,54u,p.y>17.);id++){
  let a=anchorGW(id);let d=p-a.xy;if dot(d,d)>.45*a.z*a.z{continue;}
  let turn=6.28*diceLL(a.xy+17.);let axis=vec2f(cos(turn),sin(turn));
  let local=vec2f(dot(d,axis),dot(d,vec2f(-axis.y,axis.x)))/a.z;
  if id>=54u{let r=length(vec2f(max(abs(local.x)-.34,0.),local.y-.02))/.19;top=max(top,.2*a.z*sqrt(max(0.,1.-r*r)));}
  else{let r=length(local/vec2f(.46,.5));top=max(top,.36*a.z*sqrt(max(0.,1.-r*r)));}}
 return top;}

fn packCoast(n:u32){let i=n+172032u;if i<467050u{coastView[i]=packCoastValue(vec4f(0.),i,0.);}}
fn packCoastValue(old:vec4f,i:u32,dt:f32)->vec4f{if i<147456u{return shore[i];}if i<172032u{return outerSurf[i-147456u];}

 if i>=466990u{let a=anchorGW(i-466990u);return vec4f(a.xy,a.z,bed(a.xy));}
 if i>=319534u{

 let k=i-319534u;let j=vec2i(i32(k%384u),i32(k/384u));let h=shore[k].y;
 if h<.002||h>2.5{return vec4f(1.);}

 let view=controls[2];let f=vec2f(controls[9].x,-controls[9].y);let to=gridB()-16.+(vec2f(j)+.5)/12.-view.xy;
 let across=abs(dot(to,vec2f(-f.y,f.x)));let forward=dot(to,f);
 let halfWidth=.52*controls[0].w;let edge=sqrt(1.+halfWidth*halfWidth);
 let viewReach=forward*controls[9].w+abs(controls[9].z)*8.;
 if viewReach< -6.||across>halfWidth*viewReach+6.*edge{return vec4f(1.);}
 if dot(to,to)>14.14*14.14{return vec4f(1.);}
 let eastLight=vec2i(1,0);
 let nearX=vec2f(shore[idx(j-eastLight)].y,shore[idx(j+eastLight)].y);let nearZ=vec2f(shore[idx(j-eastLight.yx)].y,shore[idx(j+eastLight.yx)].y);
 var lights=vec4f(1.);
 for(var a=0u;a<4u;a++){
 let sub=vec2i(i32(a%2u),i32(a/2u));let d=sub*2-1;
 let depthL=.5625*h+.1875*(nearX[sub.x]+nearZ[sub.y])+.0625*shore[idx(j+d)].y;
 if depthL>=2.5||depthL<=.002{continue;}let s=vec2f(2*j+sub)+vec2f(.21,-1.09)*24.*depthL;
 let o=vec2i(floor(s));let f=fract(s);let dx=vec2i(1,0);
 let i0=rippleSlotB(o);let rx=select(1,-767,i0%768u==767u);let ry=select(768,-589056,i0>=589056u);let base=i32(i0);
 let value=mix(mix(opGetGW(i0).zw,opGetGW(u32(base+rx)).zw,f.x),mix(opGetGW(u32(base+ry)).zw,opGetGW(u32(base+ry+rx)).zw,f.x),f.y);
 lights[a]=mix(1.,value.x,value.y*smoothstep(.002,.04,depthL)*(1.-smoothstep(1.3,2.5,depthL)));}
 return lights;}
 if i>=319488u{let g=groveB(i32(i-319488u));return vec4f(g,bed(g.xy));}
 let k=i-172032u;let pt=(vec2f(f32(k%384u),f32(k/384u))+.5)/12.-16.+gridB();let s=shore[k];
 let axis=vec2i(0,1);let j=vec2i(i32(k%384u),i32(k/384u));
 let mid=lowerLevelGW(k);let tide=.25*cos(6.2831853*controls[1].x/96.)-.055;

 let offshore=smoothstep(6.1,9.,-pt.y)*(1.-smoothstep(10.8,14.,-pt.y));
 let bank=smoothstep(.16,.55,tide-s.x);
 let inshore=1.-offshore*bank;
 var smoothed=mid;
 if s.y>.008{
 var sum=mid*6.;var total=6.;

 var firstTwo=vec2f(0.);var up=0.;var down=0.;var closing=0.;var wet=0.;
 for(var n=1;n<=5;n++){
 let a=drawnSeaGW[max(k,384u*u32(n)+k%384u)-384u*u32(n)];let b=drawnSeaGW[min(k+384u*u32(n),147072u+k%384u)];
 let pair=a.x+b.x;let minimum=min(a.z,b.z);
 let w=f32(6-n)*smoothstep(.01,.14,minimum);
 sum+=w*pair;total+=2.*w;
 if n==1{firstTwo.x=pair;}else if n==2{firstTwo.y=pair;}else if n==4{up=a.x;down=b.x;closing=a.y-b.y;wet=smoothstep(.018,.12,minimum);}}

 let across=vec2i(1,0);var sideways=sum/total;var weightB=1.;

 let leftBase=k-u32(j.x);let rightBase=leftBase+383u;
 for(var n=1u;n<=10u;n+=2u){
 let a0=max(k+10u-n,leftBase+10u)-10u;let b0=min(rightBase,k+n);
 let a1=max(a0+1u,leftBase+2u)-2u;let b1=min(rightBase,b0+1u);
 let a=drawnSeaGW[a0];let b=drawnSeaGW[b0];let c=drawnSeaGW[a1];let d=drawnSeaGW[b1];
 let wetPair=min(vec2f(a.z,c.z),vec2f(b.z,d.z));
 let w=(1.-vec2f(f32(n),f32(n+1u))/11.)*smoothstep(vec2f(.02),vec2f(.19),wetPair);
 let pair=vec2f(a.x+b.x,c.x+d.x);
 sideways+=w.x*pair.x;sideways+=w.y*pair.y;weightB+=2.*w.x;weightB+=2.*w.y;}

 let foot=.375*mid+.25*firstTwo.x+.0625*firstTwo.y;
 let drop=up-down;
 let compression=smoothstep(.035,.76,closing);
 let shoulder=smoothstep(-.014,.081,(foot-up)+(foot-down));
 let bend=wet*compression*shoulder*smoothstep(.075,.43,drop);
 let broad=mix(sum/total,sideways/weightB,.46);
 let rounded=mix(foot,broad,inshore);

 let compact=.5*mid+.25*firstTwo.x;
 smoothed=mix(mid,mix(rounded,compact,bend),smoothstep(.008,.15,s.y));}

 let height=smoothed+min(.023,s.w);

 let sheetB=strandSmooth[k];
 let drift=gridB()-16.+(sheetB.xy+.5)/12.-sheetB.zw;
 let deltaB=clamp(sheetB.xy-vec2f(j),vec2f(-.5),vec2f(.5));
 let encoded=1.+dot(round((deltaB+.5)*1023.),vec2f(1.,1024.));
 return vec4f(height,drift,select(0.,encoded,sheetB.x>= -.5));}
fn viewShelfB(p:vec2f,base:f32)->vec4f{
 let reachB=max(smoothstep(23.1,29.65,-p.y),smoothstep(57.,63.5,abs(p.x-shelfOrigin())));
 var oceanB=vec4f(0.);
 if reachB>0.{let srcB=spectrumB(p,controls[1].x);let dB=max(0.,srcB.x-base);oceanB=vec4f(dB,dB*srcB.yz,0.);if reachB>=1.{return oceanB;}}
 if p.y>17.{return vec4f(0.);}
 let uv=(p-vec2f(shelfOrigin()-63.75,-29.75))*2.;let j=vec2i(floor(uv));let f=fract(uv);let x=vec2i(1,0);
 let a=mix(coastView[147456u+shelfIndex(j)],coastView[147456u+shelfIndex(j+x)],f.x);
 let b=mix(coastView[147456u+shelfIndex(j+x.yx)],coastView[147456u+shelfIndex(j+1)],f.x);
 let q=mix(a,b,f.y);let depth=max(0.,q.w+q.x-base)*smoothstep(.0,.033,q.x);
 return mix(vec4f(depth,q.yz*min(1.2,depth/max(.002,q.x)),0.),oceanB,reachB);}
`

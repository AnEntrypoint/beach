import './softSound.js'
export const heard=new Float32Array(48)
export const buffers={softGW:()=>10900*16,softArgsGW:()=>96,softHearGW:heard,softStirGW:()=>8*16,softLayerGW:(stride,{small})=>(1616+(small?1<<20:1<<21))*16}
export const textures={}
export const shader=`
const softCW=40u;const softCH=24u;const softCN=960u;const softJS=7u;const softJN=343u;
const softCP=64u;const softCV=1024u;const softCQ=1984u;const softCS=2944u;const softCM=3904u;
const softJP=4864u;const softJV=5207u;const softJQ=5550u;const softJU=5893u;const softJM=6236u;
const softCB=6579u;const softJB=6731u;
const softMapA=16u;const softMapB=1040u;const softPixAt=1616u;
const softRestX=vec2f(.04,.04);
const softRailX=-3.85;const softRailZ=6.75;const softRailHalf=.6;
const softRackN=vec2f(.878,-.479);const softRackA=vec2f(.479,.878);const softFold=17u;
const softStumpAt=vec2f(-3.,5.62);const softStumpLow=.3;const softStumpTop=.255;const softStumpH=.22;
const softGather=.84;const softNutR=.11;const softSit=.8;const softJellyHalf=.19;const softJellyTall=.145;
const softSK=10824u;const softTop=9800u;const softCK=6800u;const softCX=8720u;const softST=9700u;const softThick=.036;
const softQuiet=40.;

var<storage,read_write> softGW:array<vec4f>;
var<storage,read_write> softArgsGW:array<u32>;
var<storage,read_write> softLayerGW:array<vec4u>;
var<storage,read_write> softHearGW:array<vec4f>;
var<storage,read_write> softStirGW:array<vec4f>;
fn softStirRippleGW(p:vec2f)->f32{return 0.;}
fn softStirKickGW(p:vec2f,a:vec4f,dt:f32)->vec4f{return a;}
fn softStirWakeGW(p:vec2f)->f32{return 0.;}
fn softStirFoamGW(p:vec2f)->f32{return 0.;}

fn softPropsGW()->bool{return false;}
fn softOnGW()->bool{return softPropsGW()&&softCapableGW()&&controls[10].x==0.;}
fn softDtGW()->f32{return clamp(select(controls[7].z,1./30.,controls[10].x>0.),.001,.0372);}
fn softHeldGW()->bool{return softGW[0].y>0.;}
fn softRailTopGW()->f32{return bed(vec2f(softRailX,softRailZ))+.8;}
fn softRackXZ(x:f32,z:f32)->vec2f{return vec2f(softRailX,softRailZ)+softRackN*x+softRackA*z;}
fn softRackWorldGW(x:f32,y:f32,z:f32)->vec3f{let p=softRackXZ(x,z);return vec3f(p.x,y,p.y);}
fn softRackLocalGW(p:vec3f)->vec3f{let d=p.xz-vec2f(softRailX,softRailZ);return vec3f(dot(d,softRackN),p.y,dot(d,softRackA));}
fn softRailEndGW(k:u32)->vec3f{return softRackWorldGW(0.,softRailTopGW(),select(-softRailHalf,softRailHalf,k==1u));}
fn softPostFootGW(k:u32)->vec3f{let s=select(-1.,1.,k==1u);let p=softRackXZ(select(.05,-.03,k==1u),s*(softRailHalf+select(.045,.02,k==1u)));return vec3f(p.x,bed(p)-.15,p.y);}
fn softPostKneeGW(k:u32)->vec3f{let s=select(-1.,1.,k==1u);let p=softRackXZ(select(-.018,.026,k==1u),s*(softRailHalf+.004));return vec3f(p.x,mix(softPostFootGW(k).y,softRailTopGW(),.56),p.y);}
fn softStumpBaseGW()->f32{return bed(softStumpAt);}
fn softStumpRadiusGW(y:f32,base:f32)->f32{return mix(softStumpLow,softStumpTop,clamp((y-base)/softStumpH,0.,1.));}
fn softStumpGW(p:vec3f,r:f32)->vec3f{
 let d=p.xz-softStumpAt;let l=length(d);if l>softStumpLow+r{return p;}
 let base=softStumpBaseKeptGW();let top=base+softStumpH;let side=softStumpRadiusGW(p.y,base)+r-l;let over=top+r-p.y;
 if side<=0.||over<=0.{return p;}
 if over<side+.02{return vec3f(p.x,top+r,p.z);}
 let out_=d/max(l,.0001)*side;return vec3f(p.x+out_.x,p.y,p.z+out_.y);}
fn softGroundGW(p:vec2f)->vec2f{
 let uv=(p-gridB()+16.)*12.-.5;let j=vec2i(floor(uv));let f=fract(uv);
 if any(j<vec2i(1))||any(j>=vec2i(382)){return vec2f(bed(p),0.);}
 let a=coastView[idx(j)].xy;let b=coastView[idx(j+vec2i(1,0))].xy;let c=coastView[idx(j+vec2i(0,1))].xy;let d=coastView[idx(j+vec2i(1))].xy;
 let h=mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
 if !(abs(h.x)<40.){return vec2f(bed(p),0.);}
 return h;}
fn softFlowGW(p:vec2f)->vec2f{
 let j=vec2i(floor((p-gridB()+16.)*12.));
 if any(j<vec2i(1))||any(j>=vec2i(382)){return vec2f(0.);}
 let v=current[idx(j)].xy;if !(dot(v,v)<100.){return vec2f(0.);}return v;}
fn softTurnGW(q:vec4f,v:vec3f)->vec3f{return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
fn softUnturnGW(q:vec4f,v:vec3f)->vec3f{return softTurnGW(vec4f(-q.xyz,q.w),v);}
fn softMulGW(a:vec4f,b:vec4f)->vec4f{return vec4f(a.w*b.xyz+b.w*a.xyz+cross(a.xyz,b.xyz),a.w*b.w-dot(a.xyz,b.xyz));}

fn softClothUVGW(i:u32)->vec2f{return vec2f((f32(i%softCW)-19.5)*softRestX.x,(f32(i/softCW)-11.5)*softRestX.y);}
fn softClothHomeGW(i:u32)->vec3f{
 let uv=softClothUVGW(i);let r=.04;let arc=r*1.5708;let top=softRailTopGW();let u=(f32(i%softCW)-f32(softFold))*softRestX.x;let a=abs(u);let side=select(-1.,1.,u>=0.);
 var x=0.;var y=top;let z=uv.y*softGather+.05;
 if i%softCW==softFold{x=.032;y+=.032;}else if a<arc{let t=u/r;x=r*sin(t);y+=r*cos(t);}
 else{let drop=a-arc;let fold=smoothstep(0.,.18,drop);x=side*(r+drop*.07+fold*.03*sin((uv.y+.46)*20.5+side*.9));y-=drop*.985;}
 x=side*max(abs(x),.018);
 let floor_=bed(softRackXZ(x,z))+.016;
 if y<floor_{x+=side*(floor_-y);y=floor_;}
 return softRackWorldGW(x,y,z);}
fn softPinRowGW(k:u32)->u32{return array<u32,3>(1u,9u,17u)[k];}
fn softPinnedGW(i:u32)->bool{let y=i/softCW;return i%softCW==softFold&&(y==1u||y==9u||y==17u);}
fn softPegGW(k:u32)->vec3f{return softRackWorldGW(.034,softRailTopGW()+.028,(f32(softPinRowGW(k))-11.5)*softRestX.y*softGather+.05);}
fn softLatticeGW(i:u32)->vec3u{return vec3u(i%softJS,(i/softJS)%softJS,i/(softJS*softJS));}
fn softNodeAtGW(c:vec3u)->u32{return c.x+softJS*(c.y+softJS*c.z);}
fn softJellyRestGW(i:u32)->vec3f{
 let q=vec3f(softLatticeGW(i))/f32(softJS-1u)*2.-1.;
 let d=vec2f(q.x*sqrt(1.-q.z*q.z*.5),q.z*sqrt(1.-q.x*q.x*.5));let r=length(d);let t=(q.y+1.)*.5;
 var shape=1.-.3*pow(t,1.4);let rim=t*t*t*t;shape*=1.-.1*rim*rim-.05*pow(1.-t,8.);
 let flute=1.+.15*cos(6.*atan2(d.y,d.x+select(0.,.000001,r<.000001)))*clamp((r-.45)/.45,0.,1.)*(1.-.2*t);
 return vec3f(d.x*softJellyHalf*shape*flute,q.y*softJellyTall-.07*r*r*t*t*t+.014115,d.y*softJellyHalf*shape*flute);}
fn softJellyHomeGW()->vec3f{return vec3f(softStumpAt.x,softStumpBaseGW()+softStumpH+softJellyTall+.005,softStumpAt.y);}
fn softNutHomeGW(k:u32)->vec3f{let p=select(vec2f(-2.6,5.28),vec2f(-4.3,1.7),k==1u);return vec3f(p.x,bed(p)+softNutR*softSit+.004,p.y);}

fn softMeshRayGW(inst:u32,o0:vec3f,d0:vec3f,far:f32)->vec4f{
 let anchor=rootStock[3u*inst];let turn=rootStock[3u*inst+1u];let range=rootStock[3u*inst+2u];
 let size=anchor.w;if !(size>.001){return vec4f(0.,1.,0.,far+1.);}
 let o=turnLeaf(o0-anchor.xyz,turn)/size;let d=turnLeaf(d0,turn);
 let inv=1./select(vec3f(.000001),d,abs(d)>vec3f(.000001));
 var i=u32(range.x);let last=u32(range.y);var best=far/size;var face=vec3f(0.);
 for(var step=0;step<160;step++){
  if i>=last{break;}
  let node=plantNodeGW(i);let low=node[0];let high=node[1];
  let a=(low.xyz-o)*inv;let b=(high.xyz-o)*inv;let lo=min(a,b);let hi=max(a,b);
  if max(max(lo.x,lo.y),max(lo.z,0.))>min(min(hi.x,hi.y),min(hi.z,best)){i=u32(low.w);continue;}
  let count=u32(high.w);i+=2u;
  for(var n=0u;n<count;n++){
   let tri=plantFaceGW(i);let v=tri[0].xyz;let da=tri[1].xyz;let db=tri[2].xyz;i+=3u;
   let p=cross(d,db);let det=dot(da,p);if abs(det)<.000000001{continue;}
   let inverse=1./det;let diff=o-v;let f=dot(diff,p)*inverse;if f<0.||f>1.{continue;}
   let q=cross(diff,da);let g=dot(d,q)*inverse;if g<0.||f+g>1.{continue;}
   let at=dot(db,q)*inverse;if at<0.||at>=best{continue;}
   best=at;face=cross(da,db);}
 }
 if all(face==vec3f(0.)){return vec4f(0.,1.,0.,far+1.);}
 let w=vec2f(turn.x*face.x-turn.y*face.z,turn.y*face.x+turn.x*face.z);
 var n=normalize(vec3f(w.x,face.y-dot(w,turn.zw),w.y));
 if dot(n,d0)>0.{n=-n;}
 return vec4f(n,best*size);}
fn softStaticRayGW(list:u32,o:vec3f,d:vec3f,far:f32)->vec4f{
 var hit=vec4f(0.,1.,0.,far+1.);
 for(var k=0u;k<8u;k++){
  let id=softGW[list+k/4u][k%4u];if id<0.{break;}
  let h=softMeshRayGW(u32(id),o,d,min(far,hit.w));
  if h.w<=far&&h.w<hit.w{hit=h;}}
 return hit;}
fn softNearGW(list:u32,lo:vec3f,hi:vec3f){
 var found=array<f32,8>(-1.,-1.,-1.,-1.,-1.,-1.,-1.,-1.);var n=0u;
 for(var j=0u;j<146u&&n<8u;j++){
  let box=rootStock[5192u+j];let anchor=rootStock[3u*j];
  if !(anchor.w>.001){continue;}
  let near=clamp(anchor.xz,lo.xz,hi.xz)-anchor.xz;
  if dot(near,near)>box.x*box.x||lo.y>box.z+box.y||hi.y<box.z-box.y{continue;}
  found[n]=f32(j);n++;}
 softGW[list]=vec4f(found[0],found[1],found[2],found[3]);softGW[list+1u]=vec4f(found[4],found[5],found[6],found[7]);}

fn softSegGW(p:vec3f,a:vec3f,b:vec3f)->vec3f{let ab=b-a;let t=clamp(dot(p-a,ab)/max(dot(ab,ab),.000001),0.,1.);return a+ab*t;}
fn softPushSegGW(p:vec3f,a:vec3f,b:vec3f,r:f32)->vec3f{
 let c=softSegGW(p,a,b);let d=p-c;let l=length(d);
 if l<r&&l>.00001{return p+d/l*(r-l);}return p;}
fn softRackGW(p:vec3f,r:f32)->vec3f{
 let ends=array<vec3f,2>(softGW[softSK].xyz,softGW[softSK+1u].xyz);
 var q=softPushSegGW(p,ends[0],ends[1],.024+r);
 for(var k=0u;k<2u;k++){let foot=softGW[softSK+6u+2u*k].xyz;let knee=softGW[softSK+7u+2u*k].xyz;q=softPushSegGW(q,foot,knee,.04+r);q=softPushSegGW(q,knee,ends[k],.033+r);}
 return q;}
fn softPlayerGW(p:vec3f,r:f32)->vec3f{
 let eye=coastView[cvEyeGW].xyz;if p.y>eye.y{return p;}
 let d=p.xz-controls[2].xy;let l=length(d);let reach=.24+r;
 if l<reach&&l>.0001{return vec3f(p.x+d.x/l*(reach-l),p.y,p.z+d.y/l*(reach-l));}return p;}
fn softBoxPushGW(p:vec3f,r:f32)->vec3f{
 let c=softGW[6].xyz;let q=softGW[7];let l=softUnturnGW(q,p-c);
 let half_=vec3f(softJellyHalf*.9,softJellyTall,softJellyHalf*.9);let round=.07;let inner=half_-round;
 if any(abs(l)>half_+r){return p;}
 let k=clamp(l,-inner,inner);var d=l-k;var len=length(d);
 if len>=round+r{return p;}
 if len<.0001{let a=abs(l)/half_;d=select(select(vec3f(0.,0.,sign(l.z)),vec3f(0.,sign(l.y),0.),a.y>a.z),vec3f(sign(l.x),0.,0.),a.x>a.y&&a.x>a.z);len=1.;return p+softTurnGW(q,d*(round+r));}
 return p+softTurnGW(q,d/len*(round+r-len));}

fn softWaterForceGW(p:vec3f,v:vec3f,n0:vec3f,area:f32,mass:f32,h:f32,twoSided:bool)->vec3f{
 let e=.09;let here=softGroundGW(p.xz);let east=softGroundGW(p.xz+vec2f(e,0.));let south=softGroundGW(p.xz+vec2f(0.,e));
 let slope=clamp(vec2f(east.x+east.y-here.x-here.y,south.x+south.y-here.x-here.y)/e,vec2f(-1.),vec2f(1.))*select(0.,1.,east.y>.008&&south.y>.008);
 let flow=softFlowGW(p.xz);let stream=vec3f(flow.x,dot(flow,slope),flow.y);
 let rel=v-stream;let speed=length(rel);if speed<.0001{return v;}
 var n=n0;if twoSided&&dot(n,rel)<0.{n=-n;}
 let facing=dot(n,rel)/speed;if facing<=0.{return v;}
 let effective=area*(facing*.7+.3);
 let k=.5*1000.*1.*effective*speed/mass;
 var out_=stream+rel/(1.+k*h);
 let side=cross(n,rel);let l=length(side);
 if l>.00001{var lift=-.5*1000.*.35*effective*speed*cross(rel,side/l)/mass*h;let size=length(lift);if size>.3*speed{lift*=.3*speed/size;}out_+=lift;}
 return out_;}
fn softIcoGW(k:u32)->vec3f{
 let t=array<vec3f,12>(vec3f(-.526,.851,0.),vec3f(.526,.851,0.),vec3f(-.526,-.851,0.),vec3f(.526,-.851,0.),vec3f(0.,-.526,.851),vec3f(0.,.526,.851),vec3f(0.,-.526,-.851),vec3f(0.,.526,-.851),vec3f(.851,0.,-.526),vec3f(.851,0.,.526),vec3f(-.851,0.,-.526),vec3f(-.851,0.,.526));
 let f=array<vec3u,20>(vec3u(0,11,5),vec3u(0,5,1),vec3u(0,1,7),vec3u(0,7,10),vec3u(0,10,11),vec3u(1,5,9),vec3u(5,11,4),vec3u(11,10,2),vec3u(10,7,6),vec3u(7,1,8),vec3u(3,9,4),vec3u(3,4,2),vec3u(3,2,6),vec3u(3,6,8),vec3u(3,8,9),vec3u(4,9,5),vec3u(2,4,11),vec3u(6,2,10),vec3u(8,6,7),vec3u(9,8,1));
 let c=f[k];return (t[c.x]+t[c.y]+t[c.z])/3.;}
fn softContactGW(before:vec3f,p0:vec3f,r:f32,grip:f32)->vec3f{
 var p=softStumpGW(p0,r);if any(p!=p0){let slip=(p.xz-before.xz)*grip;if p.y>p0.y{p.x-=slip.x;p.z-=slip.y;}}
 let g=softGroundGW(p.xz).x+r;
 if p.y<g{p.y=g;let slide=p.xz-before.xz;let pull=slide*grip;p.x-=pull.x;p.z-=pull.y;}
 return p;}

var<workgroup> softMeshGW:u32;
var<workgroup> softPeakGW:atomic<u32>;
var<workgroup> softLowGW:array<atomic<i32>,3>;
var<workgroup> softHighGW:array<atomic<i32>,3>;
fn softMeasureGW(p:vec3f,speed:f32){
 let q=vec3i(round(p*4096.));
 atomicMin(&softLowGW[0],q.x);atomicMin(&softLowGW[1],q.y);atomicMin(&softLowGW[2],q.z);
 atomicMax(&softHighGW[0],q.x);atomicMax(&softHighGW[1],q.y);atomicMax(&softHighGW[2],q.z);
 atomicMax(&softPeakGW,u32(min(speed,100.)*4096.));}
fn softMeasureResetGW(){atomicStore(&softPeakGW,0u);for(var k=0;k<3;k++){atomicStore(&softLowGW[k],2147483647);atomicStore(&softHighGW[k],-2147483647);}}
fn softMeasureWriteGW(lo:u32){
 let low=vec3f(f32(atomicLoad(&softLowGW[0])),f32(atomicLoad(&softLowGW[1])),f32(atomicLoad(&softLowGW[2])))/4096.;
 let high=vec3f(f32(atomicLoad(&softHighGW[0])),f32(atomicLoad(&softHighGW[1])),f32(atomicLoad(&softHighGW[2])))/4096.;
 softGW[lo]=vec4f(low,softGW[lo].w);softGW[lo+1u]=vec4f(high,f32(atomicLoad(&softPeakGW))/4096.);}
fn softTetherGW(p0:vec3f,i:u32,held:u32,anchor:vec3f)->vec3f{
 var p=p0;
 if held<softCN&&i!=held&&!softPinnedGW(i){
  let reach=distance(softClothUVGW(i),softClothUVGW(held))*1.06+.004;let d=p-anchor;let l=length(d);
  if l>reach{p-=d/l*(l-reach)*.75;}}
 for(var k=0u;k<3u;k++){
  let pin=softPinRowGW(k)*softCW+softFold;
  let reach=distance(softClothUVGW(i),softClothUVGW(pin))*1.05+.012;let d=p-softPinHomeKeptGW(k);let l=length(d);
  if l>reach{p-=d/l*(l-reach);}}
 return p;}

fn softTopCellGW(j:vec2i)->f32{
 let c=clamp(j,vec2i(0),vec2i(63));let k=u32(c.x+64*c.y);return softGW[softTop+k/4u][k%4u];}
fn softTopAtGW(p:vec2f)->f32{
 let box=softGW[softTop-1u];if box.z<=0.{return -1e5;}
 let uv=(p-box.xy)/box.zw*64.-.5;if any(uv<vec2f(-1.))||any(uv>vec2f(64.)){return -1e5;}
 let j=vec2i(floor(uv));let f=uv-vec2f(j);
 let a=vec4f(softTopCellGW(j),softTopCellGW(j+vec2i(1,0)),softTopCellGW(j+vec2i(0,1)),softTopCellGW(j+vec2i(1)));
 let top=max(max(a.x,a.y),max(a.z,a.w));let b=max(a,vec4f(top-.015));
 return mix(mix(b.x,b.y,f.x),mix(b.z,b.w,f.x),f.y);}
@compute @workgroup_size(64) fn softHeightGW(@builtin(global_invocation_id) g:vec3u){
 let k=g.x;if k>=4096u{return;}
 let box=softGW[softTop-1u];let p=box.xy+(vec2f(f32(k%64u),f32(k/64u))+.5)/64.*box.zw;
 let from_=softGW[softTop-2u].y;let far=2.4;
 let hit=softStaticRayGW(16u,vec3f(p.x,from_,p.y),vec3f(0.,-1.,0.),far);
 softGW[softTop+k/4u][k%4u]=select(-1e5,from_-hit.w,hit.w<=far);}
var<workgroup> softClothPosGW:array<f32,2880>;
fn softClothAtGW(i:u32)->vec3f{return vec3f(softClothPosGW[3u*i],softClothPosGW[3u*i+1u],softClothPosGW[3u*i+2u]);}
fn softClothPutGW(i:u32,p:vec3f){softClothPosGW[3u*i]=p.x;softClothPosGW[3u*i+1u]=p.y;softClothPosGW[3u*i+2u]=p.z;}
fn softClothEdgeGW(a:u32,b:u32,rest:f32,give:f32,pinned:u32){
 var pa=softClothAtGW(a);var pb=softClothAtGW(b);let d=pa-pb;let l=length(d);if l<.000001{return;}
 let wa=select(1.,0.,a==pinned||softPinnedGW(a));let wb=select(1.,0.,b==pinned||softPinnedGW(b));
 if wa+wb==0.{return;}
 let shift=d/l*((l-rest)/(wa+wb+give));
 pa-=shift*wa;pb+=shift*wb;
 softClothPutGW(a,pa);softClothPutGW(b,pb);}
fn softColourGW(c:u32,n:u32,h:f32,pinned:u32){
 let odd=c&1u;var x=0u;var y=0u;var a=0u;var b=0u;var rest=0.;var soft=0.;
 switch c{
  case 0u,1u:{let wide=20u-odd;x=odd+2u*(n%wide);y=n/wide;a=x+softCW*y;b=a+1u;rest=softRestX.x;soft=.0000001;}
  case 2u,3u:{x=n%softCW;y=odd+2u*(n/softCW);a=x+softCW*y;b=a+softCW;rest=softRestX.y;soft=.0000001;}
  case 4u,5u:{x=n%(softCW-1u);y=odd+2u*(n/(softCW-1u));a=x+softCW*y;b=a+softCW+1u;rest=length(softRestX);soft=.000002;}
  case 6u,7u:{x=n%(softCW-1u);y=odd+2u*(n/(softCW-1u));a=x+1u+softCW*y;b=a+softCW-1u;rest=length(softRestX);soft=.000002;}
  case 8u,9u:{let wide=20u-2u*odd;let k=n%wide;x=4u*(k/2u)+2u*odd+(k&1u);y=n/wide;a=x+softCW*y;b=a+2u;rest=2.*softRestX.x;soft=.0006;}
  default:{let row=n/softCW;x=n%softCW;y=4u*(row/2u)+2u*odd+(row&1u);a=x+softCW*y;b=a+2u*softCW;rest=2.*softRestX.y;soft=.0006;}}
 softClothEdgeGW(a,b,rest,soft/(h*h),pinned);}
fn softColourCountGW(c:u32)->u32{return array<u32,12>(480u,456u,480u,440u,468u,429u,468u,429u,480u,432u,480u,400u)[c];}
fn softNeighboursGW(i:u32,span:f32,peak:f32){
 let p=softGW[softCP+i].xyz;let cell=vec2i(i32(i%softCW),i32(i/softCW));let v=softGW[softCV+i].xyz;
 var best=array<f32,8>(1e3,1e3,1e3,1e3,1e3,1e3,1e3,1e3);var who=array<f32,8>(-1.,-1.,-1.,-1.,-1.,-1.,-1.,-1.);
 let close_=softThick+.02;let reach=close_+(length(v)+peak)*span;var worst=close_;var spot=0u;var used=0u;
 for(var m=0u;m<15u;m++){
  if any(p<softGW[softCB+120u+2u*m].xyz-reach)||any(p>softGW[softCB+121u+2u*m].xyz+reach){continue;}
  for(var q=0u;q<4u;q++){
   let bx=(m%5u)*2u+q%2u;let by=(m/5u)*2u+q/2u;let b=bx+10u*by;
   if any(p<softGW[softCB+2u*b].xyz-reach)||any(p>softGW[softCB+2u*b+1u].xyz+reach){continue;}
   for(var k=0u;k<16u;k++){
    let x=bx*4u+k%4u;let y=by*4u+k/4u;if abs(i32(x)-cell.x)<=1&&abs(i32(y)-cell.y)<=1{continue;}
    let j=y*softCW+x;let d=p-softGW[softCP+j].xyz;if dot(d,d)>=reach*reach{continue;}
    let move_=(v-softGW[softCV+j].xyz)*span;let when=clamp(-dot(d,move_)/max(dot(move_,move_),.00000001),0.,1.);
    let far=length(d+move_*when);if far>=worst{continue;}
    if used<8u{spot=used;used++;}
    best[spot]=far;who[spot]=f32(j);
    if used==8u{worst=0.;for(var n=0u;n<8u;n++){if best[n]>worst{worst=best[n];spot=n;}}}}}}
 softGW[softCK+2u*i]=vec4f(who[0],who[1],who[2],who[3]);softGW[softCK+2u*i+1u]=vec4f(who[4],who[5],who[6],who[7]);}
fn softSelfGW(i:u32,held:u32)->vec3f{
 var fix=vec3f(0.);var hits=0.;
 if i!=held&&!softPinnedGW(i){
  let p=softClothAtGW(i);let was=softGW[softCQ+i].xyz;
  for(var k=0u;k<8u;k++){
   let id=softGW[softCK+2u*i+k/4u][k%4u];if id<0.{break;}
   let j=u32(id);let q=softClothAtGW(j);let d=p-q;let l=length(d);if l>softThick*1.8{continue;}
   let old=was-softGW[softCQ+j].xyz;let ol=length(old);let along=old/max(ol,.00001);
   let s=dot(d,along);let crossed=ol>.0001&&s<0.;
   if !crossed&&l>=softThick{continue;}
   var push=select(d/max(l,.00001)*(softThick-l),along*min(softThick-s,.02),crossed);
   let slip=(p-was)-(q-softGW[softCQ+j].xyz);push-=(slip-along*dot(slip,along))*.12;
   fix+=push*select(.5,1.,j==held||softPinnedGW(j));hits+=1.;}}
 return fix/max(1.,hits*.6);}
@compute @workgroup_size(64) fn softNearClothGW(@builtin(global_invocation_id) g:vec3u){
 if g.x<softCN{softNeighboursGW(g.x,softDtGW(),min(softGW[3].w,7.));}}
@compute @workgroup_size(256) fn softClothGW(@builtin(local_invocation_index) lane:u32){
 let steps=select(4u,7u,tierGW()>1u);let span=softDtGW();let h=span/f32(steps);
 let fresh=softGW[23].x>0.;let held=select(softCN,u32(softGW[0].z),softGW[0].y==1.);
 let target_=softGW[22].xyz;let poke=softGW[24];let pokeDir=softGW[25];
 if lane==0u{softMeasureResetGW();}
 for(var i=lane;i<softCN;i+=256u){
  if fresh{let p=softClothHomeGW(i);softGW[softCP+i]=vec4f(p,1.);softGW[softCV+i]=vec4f(0.);}
  if poke.w==1.{let d=distance(softGW[softCP+i].xyz,poke.xyz);if d<.2{let v=softGW[softCV+i].xyz+pokeDir.xyz*(1.-d/.2);softGW[softCV+i]=vec4f(v,0.);}}
  softGW[softCS+i]=softGW[softCP+i];softClothPutGW(i,softGW[softCP+i].xyz);}
 storageBarrier();workgroupBarrier();
 var fix=array<vec3f,4>();
 for(var s=0u;s<steps;s++){
  storageBarrier();workgroupBarrier();
  for(var i=lane;i<softCN;i+=256u){
   var p=softClothAtGW(i);var v=softGW[softCV+i].xyz;
   v.y-=9.81*h;v*=exp(-h*(.9+9.*(1.-smoothstep(.04,.3,length(v)))));
   let water=softGroundGW(p.xz);
   if water.y>.008&&p.y<water.x+water.y{
    v.y+=9.81*h*.7*min(1.,(water.x+water.y-p.y)/.05);
    v=softWaterForceGW(p,v,softGW[softCM+i].xyz,.0016,.0009,h,true);}
   softGW[softCQ+i]=vec4f(p,0.);
   if i==held{p=mix(softClothAtGW(i),target_,1.-exp(-60.*h));}else{p+=v*h;}
   if softPinnedGW(i){p=softPinHomeKeptGW((i/softCW)/8u);}
   softClothPutGW(i,p);}
  for(var c=0u;c<select(8u,12u,(s&1u)==1u);c++){
   workgroupBarrier();
   let count=softColourCountGW(c);
   for(var n=lane;n<count;n+=256u){softColourGW(c,n,h,held);}}
  workgroupBarrier();storageBarrier();
  for(var i=lane;i<softCN;i+=256u){fix[i>>8u]=softSelfGW(i,held);}
  workgroupBarrier();
  for(var i=lane;i<softCN;i+=256u){softClothPutGW(i,softClothAtGW(i)+fix[i>>8u]);}
  workgroupBarrier();
  var anchor=vec3f(0.);if held<softCN{anchor=softTetherGW(softClothAtGW(held),held,held,anchor);}
  workgroupBarrier();
  for(var i=lane;i<softCN;i+=256u){
   let before=softGW[softCQ+i].xyz;var p=softClothAtGW(i);let raw=p;
   if softPinnedGW(i){p=softPinHomeKeptGW((i/softCW)/8u);}else if i!=held{
    let top=softRailTopKeptGW();let col=i%softCW;var l=softRackLocalGW(p);
    if abs(l.x)<.3&&(col+1u<softFold||col>softFold+3u){p=softRackGW(p,.012);}
    else if softGW[0].y!=1.&&abs(l.x)<.09&&abs(l.z)<.56&&l.y>top-.08&&l.y<top+.08{p=softRackWorldGW(max(l.x,.029),l.y,l.z);}
    if any(p!=raw){p=mix(p,before+(p-raw),.6);}
    l=softRackLocalGW(p);
    if softGW[0].y!=1.&&(col+3u<softFold||col>softFold+3u)&&abs(l.z)<.56&&abs(l.x)<.3&&l.y<top-.05{let side=select(-1.,1.,col>softFold);let near=side*l.x;if near<.022{p=softRackWorldGW(l.x+side*(.022-near)*.3,l.y,l.z);}}
    p=softBoxPushGW(p,.012);
    for(var k=0u;k<2u;k++){let n=softGW[8u+3u*k].xyz;p=softPushSegGW(p,n,n,softNutR+.012);}
    p=softPlayerGW(p,.012);}
   if held<softCN&&!softPinnedGW(i){p=softTetherGW(p,i,held,anchor);}
   p=softContactGW(before,p,.012,.55);
   let rest_=softTopAtGW(p.xz)+.014;let resting=p.y<rest_&&before.y>rest_-.07&&!softPinnedGW(i);
   if resting{p.y=min(rest_,max(p.y,before.y)+.3*h);let slide=(p.xz-before.xz)*.5;p.x-=slide.x;p.z-=slide.y;}
   softClothPutGW(i,p);
   var v=(p-before)/h;if resting{v.y=min(v.y,0.);v*=.6;}let sp=length(v);if sp>7.{v*=7./sp;}
   softGW[softCV+i]=vec4f(v,0.);}
 }
 workgroupBarrier();
 for(var i=lane;i<softCN;i+=256u){softGW[softCP+i]=vec4f(softClothAtGW(i),1.);}
 storageBarrier();
 if lane==0u{softMeshGW=select(0u,1u,softGW[16].x>=0.);}
 if workgroupUniformLoad(&softMeshGW)>0u{
  for(var i=lane;i<softCN;i+=256u){
   let a=softGW[softCS+i].xyz;let b=softGW[softCP+i].xyz;let m=b-a;let l=length(m);if l<.004{continue;}
   let hit=softStaticRayGW(16u,a,m/l,l+.014);
   if hit.w<=l+.014&&hit.y<.6{
    let at=a+m/l*hit.w;let rest=b-at;let p=at+hit.xyz*.014+(rest-hit.xyz*dot(rest,hit.xyz))*.5;
    softGW[softCP+i]=vec4f(p,1.);
    let v=softGW[softCV+i].xyz;softGW[softCV+i]=vec4f((v-hit.xyz*min(0.,dot(v,hit.xyz)))*.6,0.);}}
 }
 storageBarrier();
 for(var i=lane;i<softCN;i+=256u){
  let p=softGW[softCP+i].xyz;softMeasureGW(p,length(p-softGW[softCS+i].xyz)/softDtGW());}
 workgroupBarrier();
 if lane==0u{softMeasureWriteGW(2u);}}

var<workgroup> softSumGW:array<vec4f,256>;
var<workgroup> softJellyPosGW:array<vec3f,343>;
var<workgroup> softJellyShapeGW:array<vec3f,343>;
fn softJellyEdgeGW(a:u32,b:u32,give:f32){
 let pa=softJellyPosGW[a];let pb=softJellyPosGW[b];let d=pa-pb;let l=length(d);if l<.000001{return;}
 let shift=d/l*((l-distance(softJellyShapeGW[a],softJellyShapeGW[b]))/(2.+give));
 softJellyPosGW[a]=pa-shift;softJellyPosGW[b]=pb+shift;}
@compute @workgroup_size(256) fn softJellyGW(@builtin(local_invocation_index) lane:u32){
 let steps=select(4u,7u,tierGW()>1u);let h=softDtGW()/f32(steps);
 let fresh=softGW[23].x>0.;let held=select(softJN,u32(softGW[0].z),softGW[0].y==2.);
 let target_=softGW[22].xyz;let poke=softGW[24];let pokeDir=softGW[25];
 let home=softJellyHomeGW();
 if lane==0u{softMeasureResetGW();if fresh{softGW[6]=vec4f(home,0.);softGW[7]=vec4f(0.,.2,0.,.9798);}}
 for(var i=lane;i<softJN;i+=256u){
  if fresh{let p=home+softTurnGW(vec4f(0.,.2,0.,.9798),softJellyRestGW(i));softGW[softJP+i]=vec4f(p,1.);softGW[softJV+i]=vec4f(0.);}
  if poke.w==2.{let d=distance(softGW[softJP+i].xyz,poke.xyz);if d<.2{let v=softGW[softJV+i].xyz+pokeDir.xyz*1.6*(1.-d/.2);softGW[softJV+i]=vec4f(v,0.);}}
  softGW[softJU+i]=softGW[softJP+i];softJellyPosGW[i]=softGW[softJP+i].xyz;softJellyShapeGW[i]=softJellyRestGW(i);}
 for(var s=0u;s<steps;s++){
  storageBarrier();workgroupBarrier();
  let grabbed=select(vec3f(0.),softJellyPosGW[min(held,softJN-1u)],held<softJN);
  workgroupBarrier();
  for(var i=lane;i<softJN;i+=256u){
   var p=softJellyPosGW[i];var v=softGW[softJV+i].xyz;
   v.y-=9.81*h;v*=exp(-h*(.35+5.*(1.-smoothstep(.02,.16,length(v)))));
   let water=softGroundGW(p.xz);
   if water.y>.008&&p.y<water.x+water.y{
    let c=softLatticeGW(i);let ends=vec3u(c==vec3u(0u))+vec3u(c==vec3u(softJS-1u));let faces=ends.x+ends.y+ends.z;
    if faces>0u{
     let cell=2.*softJellyHalf/f32(softJS-1u);let area=cell*cell*select(select(.75,1.,faces==2u),1.,faces==1u);let n=softGW[softJM+i].xyz;
     v.y+=clamp(-1000.*9.81*(water.x+water.y-p.y)*area*n.y/.16,-12.,40.)*h;
     v=softWaterForceGW(p,v,n,area,.16,h,false);}}
   softGW[softJQ+i]=vec4f(p,0.);p+=v*h;
   if held<softJN{let w=max(0.,1.-distance(softJellyShapeGW[i],softJellyShapeGW[held])/.17);p+=(target_-grabbed)*w*w*(1.-exp(-45.*h));}
   softJellyPosGW[i]=p;}
  for(var c=0u;c<6u;c++){
   workgroupBarrier();
   let axis=c/2u;var step_=vec3u(0u);step_[axis]=1u;
   for(var n=lane;n<147u;n+=256u){
    var q=vec3u(0u);q[axis]=(c&1u)+2u*(n%3u);q[(axis+1u)%3u]=(n/3u)%softJS;q[(axis+2u)%3u]=n/21u;
    softJellyEdgeGW(softNodeAtGW(q),softNodeAtGW(q+step_),.00018/(h*h));}
  }
  for(var c=0u;c<select(0u,8u,(s&1u)==0u);c++){
   workgroupBarrier();
   let odd=vec3u(c&1u,(c>>1u)&1u,c>>2u);
   for(var n=lane;n<108u;n+=256u){
    let cube=n/4u;let q=odd+2u*vec3u(cube%3u,(cube/3u)%3u,cube/9u);
    let near=vec3u(n&1u,(n>>1u)&1u,0u);
    softJellyEdgeGW(softNodeAtGW(q+near),softNodeAtGW(q+vec3u(1u)-near),.0004/(h*h));}
  }
  storageBarrier();workgroupBarrier();
  if lane<64u{
   var sum=vec3f(0.);var a0=vec3f(0.);var a1=vec3f(0.);var a2=vec3f(0.);
   for(var i=lane;i<softJN;i+=64u){
    let p=softJellyPosGW[i]-home;let r=softJellyShapeGW[i];
    sum+=p;a0+=p*r.x;a1+=p*r.y;a2+=p*r.z;}
   softSumGW[lane*4u]=vec4f(sum,0.);softSumGW[lane*4u+1u]=vec4f(a0,0.);softSumGW[lane*4u+2u]=vec4f(a1,0.);softSumGW[lane*4u+3u]=vec4f(a2,0.);}
  workgroupBarrier();
  if lane==0u{
   var sum=vec3f(0.);var a0=vec3f(0.);var a1=vec3f(0.);var a2=vec3f(0.);
   for(var k=0u;k<64u;k++){sum+=softSumGW[k*4u].xyz;a0+=softSumGW[k*4u+1u].xyz;a1+=softSumGW[k*4u+2u].xyz;a2+=softSumGW[k*4u+3u].xyz;}
   var q=softGW[7];if !(abs(length(q)-1.)<.1){q=vec4f(0.,0.,0.,1.);}
   for(var k=0;k<6;k++){
    let x=softTurnGW(q,vec3f(1.,0.,0.));let y=softTurnGW(q,vec3f(0.,1.,0.));let z=softTurnGW(q,vec3f(0.,0.,1.));
    let omega=(cross(x,a0)+cross(y,a1)+cross(z,a2))/(abs(dot(x,a0)+dot(y,a1)+dot(z,a2))+.000001);
    let w=length(omega);if w<.000001{break;}
    q=normalize(softMulGW(vec4f(omega/w*sin(w*.5),cos(w*.5)),q));}
   softGW[6]=vec4f(home+sum/f32(softJN),0.);softGW[7]=q;}
  storageBarrier();workgroupBarrier();
  let centre=softGW[6].xyz;let pose=softGW[7];let pull=1.-exp(-19.*h);
  workgroupBarrier();
  for(var i=lane;i<softJN;i+=256u){
   let before=softGW[softJQ+i].xyz;var p=softJellyPosGW[i];
   p=mix(p,centre+softTurnGW(pose,softJellyShapeGW[i]),pull);
   p=softRackGW(p,.004);
   for(var k=0u;k<2u;k++){let n=softGW[8u+3u*k].xyz;p=softPushSegGW(p,n,n,softNutR);}
   p=softPlayerGW(p,.01);
   p=softContactGW(before,p,.004,.8);
   softJellyPosGW[i]=p;
   var v=(p-before)/h;let sp=length(v);if sp>7.{v*=7./sp;}
   softGW[softJV+i]=vec4f(v,0.);}
 }
 workgroupBarrier();
 for(var i=lane;i<softJN;i+=256u){softGW[softJP+i]=vec4f(softJellyPosGW[i],1.);}
 storageBarrier();
 if lane==0u{softMeshGW=select(0u,1u,softGW[18].x>=0.);}
 if workgroupUniformLoad(&softMeshGW)>0u{
  for(var i=lane;i<softJN;i+=256u){
   let c=softLatticeGW(i);if all(c>vec3u(0u))&&all(c<vec3u(softJS-1u)){continue;}
   let a=softGW[softJU+i].xyz;let b=softGW[softJP+i].xyz;let core=softGW[6].xyz;
   let out_=b-core;let reach=length(out_);let radial=softStaticRayGW(18u,core,out_/max(reach,.0001),reach+.006);
   if radial.w<=reach+.006{
    softGW[softJP+i]=vec4f(core+out_/max(reach,.0001)*max(0.,radial.w-.008),1.);
    let v=softGW[softJV+i].xyz;softGW[softJV+i]=vec4f((v-radial.xyz*min(0.,dot(v,radial.xyz)))*.7,0.);continue;}
   let m=b-a;let l=length(m);if l<.00001{continue;}
   let hit=softStaticRayGW(18u,a,m/l,l+.006);
   if hit.w<=l+.006{softGW[softJP+i]=vec4f(a+m/l*hit.w+hit.xyz*.006,1.);
    let v=softGW[softJV+i].xyz;softGW[softJV+i]=vec4f((v-hit.xyz*min(0.,dot(v,hit.xyz)))*.7,0.);}}
 }
 storageBarrier();
 for(var i=lane;i<softJN;i+=256u){
  let p=softGW[softJP+i].xyz;softMeasureGW(p,length(p-softGW[softJU+i].xyz)/softDtGW());}
 workgroupBarrier();
 if lane==0u{softMeasureWriteGW(4u);}}

fn softWetGW(lo:vec3f,hi:vec3f)->bool{
 for(var k=0u;k<5u;k++){
  var p=(lo.xz+hi.xz)*.5;if k<4u{p=vec2f(select(lo.x,hi.x,(k&1u)!=0u),select(lo.z,hi.z,k>1u));}
  let w=softGroundGW(p);if w.y>.01&&w.x+w.y>lo.y-.008{return true;}}
 return false;}
fn softDugGW(lo:vec3f,hi:vec3f,slot:u32,quiet:f32)->bool{
 let g=softGroundGW((lo.xz+hi.xz)*.5).x;
 if quiet<softQuiet{softGW[slot]=vec4f(g,0.,0.,0.);return false;}
 return abs(g-softGW[slot].x)>.012;}
fn softPlayerNearGW(lo:vec3f,hi:vec3f)->bool{
 let d=controls[2].xy-clamp(controls[2].xy,lo.xz,hi.xz);return dot(d,d)<.0576;}
fn softPickGW(eye:vec3f,r:vec3f){
 var best=14.;var body=0.;var vert=0.;var point=vec3f(0.);
 for(var i=0u;i<softCN+softJN;i++){
  let jelly=i>=softCN;let p=softGW[select(softCP+i,softJP+i-softCN,jelly)].xyz;
  let t=dot(p-eye,r);if t<.2||t>=best{continue;}
  let off=p-eye-r*t;let reach=select(.05,.06,jelly);
  if dot(off,off)<reach*reach{best=t;body=select(1.,2.,jelly);vert=f32(select(i,i-softCN,jelly));point=p;}}
 for(var k=0u;k<2u;k++){
  let p=softGW[8u+3u*k].xyz;let t=dot(p-eye,r);let off=p-eye-r*t;
  if t>.2&&t-softNutR<best&&dot(off,off)<softNutR*softNutR*1.4{best=t;body=3.+f32(k);vert=0.;point=p;}}
 softGW[0]=vec4f(1.,body,vert,best);
 softGW[24]=vec4f(point,body);softGW[25]=vec4f(r*.9,0.);
 softGW[22]=vec4f(point,0.);}

fn softNutGW(k:u32,dt:f32){
 let at=8u+3u*k;var p=softGW[at].xyz;var quiet=softGW[at].w;var v=softGW[at+1u].xyz;var spin=softGW[at+2u];
 let grabbed=softGW[0].y==3.+f32(k);
 if softGW[23].x>0.{p=softNutHomeGW(k);v=vec3f(0.);quiet=0.;spin=normalize(select(vec4f(.3,.55,.2,.75),vec4f(-.5,.2,.6,.59),k==1u));}
 if softGW[24].w==3.+f32(k){v+=softGW[25].xyz*1.4;}
 let water=softGroundGW(p.xz);
 var omega=softGW[29u+k].xyz;if softGW[23].x>0.{omega=vec3f(0.);}
 let wet=water.y>.01&&water.x+water.y>p.y-softNutR;
 let touched=grabbed||wet||softPlayerNearGW(p-vec3f(softNutR),p+vec3f(softNutR))||(abs(p.y-softNutR*softSit-water.x)>.02&&distance(p.xz,softStumpAt)>softStumpLow+softNutR);
 var near=false;
 for(var b=0u;b<2u;b++){
  if softGW[23].y+softGW[23].z==0.{break;}
  if b==1u&&softGW[23].z>0.&&distance(p,softGW[6].xyz)<softJellyHalf*1.4+softNutR{near=true;}}
 if touched||near{quiet=0.;}else if length(v)<.04{quiet+=1.;}else{quiet=0.;}
 quiet=min(quiet,1000.);
 let awake=quiet<softQuiet;
 if awake{
  let list=20u;
  softNearGW(list,p-vec3f(.5),p+vec3f(.5));
  let h=dt/6.;
  for(var s=0;s<6;s++){
   let before=p;
   v.y-=9.81*h;
   let w=softGroundGW(p.xz);
   let under=clamp((w.x+w.y-(p.y-softNutR))/(2.*softNutR),0.,1.)*select(0.,1.,w.y>.01);
   if under>0.{
    let e=.09;let east=softGroundGW(p.xz+vec2f(e,0.));let south=softGroundGW(p.xz+vec2f(0.,e));let level=w.x+w.y;
    let slope=clamp(vec2f(east.x+east.y-level,south.x+south.y-level)/e,vec2f(-1.),vec2f(1.))*select(0.,1.,east.y>.008&&south.y>.008);
    let flow=softFlowGW(p.xz);let stream=vec3f(flow.x,dot(flow,slope),flow.y);
    let area=.7898*softNutR*softNutR;let mass=550.*4.18879*softNutR*softNutR*softNutR;
    var force=vec3f(0.);var torque=vec3f(0.);var damp=0.;
    for(var face=0u;face<20u;face++){
     let local=softTurnGW(spin,softIcoGW(face));let n=normalize(local);let arm=local*softNutR;let at=p+arm;
     let depth=level+dot(slope,arm.xz)-at.y;if depth<=0.{continue;}
     var f=vec3f(0.,-1000.*9.81*area*depth*n.y,0.);
     let rel=v+cross(omega,arm)-stream;let speed=length(rel);
     if speed>.0001&&dot(n,rel)>0.{
      let effective=area*(dot(n,rel)/speed*.7+.3);
      f-=.5*1000.*.6*effective*speed*rel;damp+=.5*1000.*.6*effective*speed;
      let side=cross(n,rel);let l=length(side);if l>.00001{f-=.5*1000.*.15*effective*speed*cross(rel,side/l);}}
     force+=f;torque+=cross(arm+vec3f(0.,.008,0.),f);}
    v+=force/mass*h/(1.+damp/mass*h);
    omega=(omega+torque/(.4*mass*softNutR*softNutR)*h)*exp(-3.*h);
    let size=length(omega);if size>9.{omega*=9./size;}}
   p+=v*h;
   if grabbed{p=mix(before,softGW[22].xyz,1.-exp(-22.*h));v=(p-before)/h;}
   p=softRackGW(p,softNutR);p=softPlayerGW(p,softNutR);p=softStumpGW(p,softNutR*softSit);
   let other=softGW[8u+3u*(1u-k)].xyz;p=softPushSegGW(p,other,other,2.*softNutR);
   p=softBoxPushGW(p,softNutR*.9);
   if softGW[20].x>=0.{
    let m=p-before;let l=length(m);
    if l>.00001{let hit=softStaticRayGW(list,before,m/l,l+softNutR);if hit.w<=l+softNutR{p=before+m/l*hit.w+hit.xyz*softNutR;v-=hit.xyz*min(0.,dot(v,hit.xyz))*1.35;}}
    for(var a=0u;a<6u;a++){var axis=vec3f(0.);axis[a/2u]=select(-1.,1.,(a&1u)!=0u);
     let hit=softStaticRayGW(list,p,axis,softNutR);
     if hit.w<=softNutR{let depth=max(0.,softNutR-hit.w*abs(dot(axis,hit.xyz)));p+=hit.xyz*depth;v-=hit.xyz*min(0.,dot(v,hit.xyz));}}}
   let g=softGroundGW(p.xz).x;
   if p.y<g+softNutR*softSit{
    let e=.08;let n=normalize(vec3f(softGroundGW(p.xz-vec2f(e,0.)).x-softGroundGW(p.xz+vec2f(e,0.)).x,2.*e,softGroundGW(p.xz-vec2f(0.,e)).x-softGroundGW(p.xz+vec2f(0.,e)).x));
    p.y=g+softNutR*softSit;let into=dot(v,n);if into<0.{v-=n*into*1.2;}v*=exp(-3.2*h);
    if length(v)<.22&&under==0.&&!grabbed{v=vec3f(0.);p=vec3f(before.x,p.y,before.z);}}
   if under==0.||p.y<g+softNutR*softSit+.004{let moved=p-before;omega=cross(vec3f(0.,1.,0.),moved)/(softNutR*h);}
   let angle=length(omega)*h;
   if angle>.00001&&angle<1.{spin=normalize(softMulGW(vec4f(normalize(omega)*sin(angle*.5),cos(angle*.5)),spin));}
  }}
 softGW[29u+k]=vec4f(omega,0.);
 softGW[at]=vec4f(p,quiet);softGW[at+1u]=vec4f(v,select(0.,1.,awake));softGW[at+2u]=spin;}

fn softArgGW(slot:u32,x:u32){softArgsGW[slot*3u]=x;softArgsGW[slot*3u+1u]=1u;softArgsGW[slot*3u+2u]=1u;}
fn softWakeGW(i:u32){
 if i>0u{return;}
 if !softOnGW(){for(var k=0u;k<7u;k++){softArgGW(k,0u);}softGW[0]=vec4f(0.);return;}
 softKeepFixedGW();
 let fresh=softGW[0].x<1.||controls[3].w>0.;
 softGW[23]=vec4f(select(0.,1.,fresh),softGW[23].yzw);
 if fresh{
  softGW[0]=vec4f(1.,0.,0.,0.);
  softGW[1]=vec4f(1.,0.,0.,0.);
  softGW[2]=vec4f(softRailX-.45,bed(vec2f(softRailX,softRailZ)),softRailZ-.6,0.);
  softGW[3]=vec4f(softRailX+.45,softRailTopGW()+.1,softRailZ+.6,1.);
  for(var k=0u;k<60u;k++){softGW[softCB+2u*k]=vec4f(1e5);softGW[softCB+2u*k+1u]=vec4f(-1e5);}
  let j=softJellyHomeGW();
  softGW[4]=vec4f(j-vec3f(.3),0.);softGW[5]=vec4f(j+vec3f(.3),1.);softGW[6]=vec4f(j,0.);softGW[7]=vec4f(0.,.2,0.,.9798);
  softGW[16]=vec4f(-1.);softGW[18]=vec4f(-1.);softGW[20]=vec4f(-1.);}
 let eye=coastView[cvEyeGW].xyz;
 let buttons=u32(handLiveGW[10].y);
 let press=(buttons&1u)!=0u||controls[0].z!=0.;
 let edge=press&&softGW[1].x==0.&&!fresh;
 softGW[24]=vec4f(0.);
 if !press{softGW[0]=vec4f(1.,0.,0.,0.);}
 if edge{softPickGW(eye,viewRay(controls[0].xy));}
 if softGW[0].y>0.{
  var aim=eye+viewRay(controls[0].xy)*softGW[0].w;
  aim.y=max(aim.y,softGroundGW(aim.xz).x+.06);
  softGW[22]=vec4f(aim,0.);}
 softGW[1]=vec4f(select(0.,1.,press),softGW[1].yzw);
 let held=softGW[0].y;
 var awake=array<bool,2>(false,false);
 for(var b=0u;b<2u;b++){
  let lo=softGW[2u+2u*b];let hi=softGW[3u+2u*b];var quiet=lo.w;
  var touched=fresh||held==f32(b+1u)||softWetGW(lo.xyz,hi.xyz)||softPlayerNearGW(lo.xyz,hi.xyz);
  if softDugGW(lo.xyz,hi.xyz,14u+b,quiet){touched=true;}
  for(var k=0u;k<2u;k++){
   let n=softGW[8u+3u*k];
   if softGW[9u+3u*k].w>0.&&all(n.xyz>lo.xyz-.14)&&all(n.xyz<hi.xyz+.14){touched=true;}}
  if b==0u&&softGW[23].z>0.&&all(softGW[4].xyz<hi.xyz)&&all(softGW[5].xyz>lo.xyz){touched=true;}
  if touched{quiet=0.;}else if hi.w<.06{quiet+=1.;}else{quiet=max(0.,quiet-4.);}
  quiet=min(quiet,1000.);
  softGW[2u+2u*b]=vec4f(lo.xyz,quiet);
  awake[b]=quiet<softQuiet;
  if awake[b]{softNearGW(16u+2u*b,lo.xyz-.15,hi.xyz+.15);}}
 softGW[23]=vec4f(softGW[23].x,select(0.,1.,awake[0]),select(0.,1.,awake[1]),softGW[23].w);
 softNutGW(0u,softDtGW());softNutGW(1u,softDtGW());
 let any_=awake[0]||awake[1];
 softArgGW(0u,select(0u,1u,awake[0]));softArgGW(6u,select(0u,15u,awake[0]));softArgGW(1u,select(0u,1u,awake[1]));
 softArgGW(2u,select(0u,1u,any_));softArgGW(3u,select(0u,115u,any_));
 let meshed=awake[0]&&softGW[16].x>=0.;
 let low=floor((.5*(softGW[2].xz+softGW[3].xz)-1.12)*3.125)*.32;let span=select(vec2f(0.),vec2f(2.56),meshed);
 let box=vec4f(low,span);let ids=dot(softGW[16],vec4f(1.,7.,49.,343.))+dot(softGW[17],vec4f(2401.,16807.,117649.,823543.));
 let seen=softGW[softTop-2u];let stale=meshed&&(any(box!=softGW[softTop-1u])||ids!=seen.x||seen.z>=30.);
 softGW[softTop-1u]=box;
 softGW[softTop-2u]=select(vec4f(seen.xy,seen.z+1.,0.),vec4f(ids,bed(low+span*.5)+1.7,0.,0.),stale);
 softArgGW(5u,select(0u,64u,stale));}

fn softFaceGW(f:u32,u:u32,v:u32)->u32{
 let n=softJS-1u;
 switch f{
  case 0u:{return softNodeAtGW(vec3u(0u,v,u));}
  case 1u:{return softNodeAtGW(vec3u(n,u,v));}
  case 2u:{return softNodeAtGW(vec3u(u,0u,v));}
  case 3u:{return softNodeAtGW(vec3u(v,n,u));}
  case 4u:{return softNodeAtGW(vec3u(v,u,0u));}
  default:{return softNodeAtGW(vec3u(u,v,n));}}}
fn softPutBoxGW(at:u32,lo:vec3f,hi:vec3f){softGW[at]=vec4f(lo,0.);softGW[at+1u]=vec4f(hi,0.);}
fn softJoinGW(at:u32,parts:u32,first:u32,stride:u32,columns:u32,wide:u32,tall:u32){
 var lo=vec3f(1e5);var hi=vec3f(-1e5);
 for(var y=0u;y<tall;y++){for(var x=0u;x<wide;x++){
  let c=first+(x+y*columns)*stride;lo=min(lo,softGW[c].xyz);hi=max(hi,softGW[c+1u].xyz);}}
 softPutBoxGW(at,lo,hi);}
@compute @workgroup_size(256) fn softRefitGW(@builtin(local_invocation_index) lane:u32){
 for(var i=lane;i<softCN;i+=256u){
  let x=i%softCW;let y=i/softCW;
  let a=softGW[softCP+y*softCW+min(x+1u,softCW-1u)].xyz-softGW[softCP+y*softCW+max(x,1u)-1u].xyz;
  let b=softGW[softCP+min(y+1u,softCH-1u)*softCW+x].xyz-softGW[softCP+(max(y,1u)-1u)*softCW+x].xyz;
  softGW[softCM+i]=vec4f(normalize(cross(a,b)+vec3f(0.,.000001,0.)),softGW[softCM+i].w);}
 for(var i=lane;i<softJN;i+=256u){
  let c=softLatticeGW(i);var n=vec3f(0.);
  for(var axis=0u;axis<3u;axis++){
   if c[axis]!=0u&&c[axis]!=softJS-1u{continue;}
   let u=(axis+1u)%3u;let v=(axis+2u)%3u;
   var lowU=c;var highU=c;var lowV=c;var highV=c;
   lowU[u]=max(c[u],1u)-1u;highU[u]=min(c[u]+1u,softJS-1u);lowV[v]=max(c[v],1u)-1u;highV[v]=min(c[v]+1u,softJS-1u);
   let face=normalize(cross(softGW[softJP+softNodeAtGW(highU)].xyz-softGW[softJP+softNodeAtGW(lowU)].xyz,softGW[softJP+softNodeAtGW(highV)].xyz-softGW[softJP+softNodeAtGW(lowV)].xyz));
   n+=face*select(-1.,1.,c[axis]!=0u);}
  softGW[softJM+i]=vec4f(normalize(n+vec3f(0.,.000001,0.)),0.);}
 for(var k=lane;k<60u;k+=256u){
  let x0=(k%10u)*4u;let y0=(k/10u)*4u;var lo=vec3f(1e5);var hi=vec3f(-1e5);
  for(var y=y0;y<=min(y0+4u,softCH-1u);y++){for(var x=x0;x<=min(x0+4u,softCW-1u);x++){
   let p=softGW[softCP+y*softCW+x].xyz;lo=min(lo,p);hi=max(hi,p);}}
  softPutBoxGW(softCB+2u*k,lo-.002,hi+.002);}
 for(var k=lane;k<24u;k+=256u){
  let f=k/4u;let x0=(k%2u)*3u;let y0=((k/2u)%2u)*3u;var lo=vec3f(1e5);var hi=vec3f(-1e5);
  for(var y=y0;y<=y0+3u;y++){for(var x=x0;x<=x0+3u;x++){
   let p=softGW[softJP+softFaceGW(f,x,y)].xyz;lo=min(lo,p);hi=max(hi,p);}}
  softPutBoxGW(softJB+2u*k,lo-.002,hi+.002);}
 storageBarrier();
 for(var k=lane;k<15u;k+=256u){
  let first=softCB+((k/5u)*20u+(k%5u)*2u)*2u;
  softJoinGW(softCB+120u+2u*k,4u,first,2u,10u,2u,2u);}
 for(var k=lane;k<6u;k+=256u){softJoinGW(softJB+48u+2u*k,4u,softJB+8u*k,2u,2u,2u,2u);}
 storageBarrier();
 if lane==0u{softJoinGW(softCB+150u,15u,softCB+120u,2u,5u,5u,3u);softJoinGW(softJB+60u,6u,softJB+48u,2u,6u,6u,1u);}}

struct softHit{t:f32,n:vec3f,uv:vec2f,kind:u32,shade:f32}
fn softBoxHitGW(at:u32,o:vec3f,inv:vec3f,far:f32)->bool{
 let a=(softGW[at].xyz-o)*inv;let b=(softGW[at+1u].xyz-o)*inv;let lo=min(a,b);let hi=max(a,b);
 return max(max(lo.x,lo.y),max(lo.z,0.))<=min(min(hi.x,hi.y),min(hi.z,far));}
fn softTriGW(o:vec3f,d:vec3f,a:vec3f,b:vec3f,c:vec3f,far:f32)->vec3f{
 let e1=b-a;let e2=c-a;let p=cross(d,e2);let det=dot(e1,p);if abs(det)<.000000001{return vec3f(far,0.,0.);}
 let inv=1./det;let s=o-a;let u=dot(s,p)*inv;if u<-.00002||u>1.00002{return vec3f(far,0.,0.);}
 let q=cross(s,e1);let v=dot(d,q)*inv;if v<-.00002||u+v>1.00002{return vec3f(far,0.,0.);}
 let t=dot(e2,q)*inv;if t<.0004||t>=far{return vec3f(far,0.,0.);}
 return vec3f(t,u,v);}
fn softCapsuleGW(o:vec3f,d:vec3f,a:vec3f,b:vec3f,r:f32)->vec4f{
 let ba=b-a;let oa=o-a;let baba=dot(ba,ba);let bard=dot(ba,d);let baoa=dot(ba,oa);let rdoa=dot(d,oa);let oaoa=dot(oa,oa);
 let qa=baba-bard*bard;var qb=baba*rdoa-baoa*bard;var qc=baba*oaoa-baoa*baoa-r*r*baba;var h=qb*qb-qa*qc;
 if h<0.{return vec4f(0.,0.,0.,-1.);}
 var t=(-qb-sqrt(h))/max(qa,.000001);let y=baoa+t*bard;
 if y<=0.||y>=baba{let oc=select(o-b,oa,y<=0.);qb=dot(d,oc);qc=dot(oc,oc)-r*r;h=qb*qb-qc;if h<0.{return vec4f(0.,0.,0.,-1.);}t=-qb-sqrt(h);}
 let p=o+d*t;return vec4f((p-softSegGW(p,a,b))/r,t);}
struct softStick{a:vec3f,b:vec3f,r:f32,kind:u32}
fn softStickGW(k:u32)->softStick{
 let a=softGW[softSK+2u*k];let b=softGW[softSK+2u*k+1u];return softStick(a.xyz,b.xyz,a.w,u32(b.w));}
fn softRailTopKeptGW()->f32{return softGW[softSK+34u].x;}
fn softStumpBaseKeptGW()->f32{return softGW[softSK+34u].y;}
fn softPinHomeKeptGW(k:u32)->vec3f{return softGW[softSK+35u+k].xyz;}
fn softKeepFixedGW(){
 for(var k=0u;k<17u;k++){let t=softStickMakeGW(k);softGW[softSK+2u*k]=vec4f(t.a,t.r);softGW[softSK+2u*k+1u]=vec4f(t.b,f32(t.kind));}
 softGW[softSK+34u]=vec4f(softRailTopGW(),softStumpBaseGW(),0.,0.);
 for(var k=0u;k<3u;k++){softGW[softSK+35u+k]=vec4f(softClothHomeGW(softPinRowGW(k)*softCW+softFold),0.);}}
fn softStickMakeGW(k:u32)->softStick{
 let along=vec3f(softRackA.x,0.,softRackA.y);let across=vec3f(softRackN.x,0.,softRackN.y);let up=vec3f(0.,1.,0.);
 let s=select(-1.,1.,(k&1u)!=0u);let e=k&1u;
 if k==0u{return softStick(softRailEndGW(0u),softRailEndGW(1u),.024,2u);}
 if k<3u{let w=k-1u;let end=softRailEndGW(w);let out_=select(-1.,1.,w==1u);
  return softStick(end,end+along*out_*select(.15,.23,w==1u)+up*select(.034,-.028,w==1u)+across*select(-.01,.035,w==1u),select(.022,.019,w==1u),2u);}
 if k<5u{return softStick(softPostFootGW(k-3u),softPostKneeGW(k-3u),.043,2u);}
 if k<7u{let w=k-5u;return softStick(softPostKneeGW(w),softRailEndGW(w)+up*select(.05,.075,w==1u)+across*select(.008,-.012,w==1u),.033,2u);}
 if k<9u{let w=k-7u;let end=softRailEndGW(w);return softStick(end-up*.1,end+up*select(.075,.11,w==1u)+along*select(-.045,.02,w==1u)+across*.055,.019,2u);}
 if k<11u{let w=k-9u;let end=softRailEndGW(w)+across*.006;return softStick(end-up*.038-along*.014,end+up*.012+along*.012,.04,5u);}
 if k<14u{let a=softPegGW(k-11u);return softStick(a-up*.04,a+vec3f(.012,.045,0.),.012,7u);}
 let angle=select(select(1.35,3.4,k==15u),4.95,k==16u);let dir=vec3f(cos(angle),0.,sin(angle));let base=softStumpBaseGW();
 let foot=softStumpAt+dir.xz*(softStumpLow+.12);
 return softStick(vec3f(softStumpAt.x,base+.045,softStumpAt.y)+dir*(softStumpLow-.09),vec3f(foot.x,bed(foot)-.085,foot.y),.038,6u);}
fn softAboveGW(p:vec3f)->bool{return p.y>=softGroundGW(p.xz).x-.002;}
fn softStumpRayGW(o:vec3f,d:vec3f,hit_:softHit)->softHit{
 var hit=hit_;let base=softStumpBaseKeptGW();let top=base+softStumpH;let q=o-vec3f(softStumpAt.x,base,softStumpAt.y);
 let grow=(softStumpTop-softStumpLow)/softStumpH;let r0=softStumpLow+grow*q.y;let dr=grow*d.y;
 let a=dot(d.xz,d.xz)-dr*dr;let b=dot(q.xz,d.xz)-r0*dr;let c=dot(q.xz,q.xz)-r0*r0;let h=b*b-a*c;
 if h>0.&&a>.000001{
  let t=(-b-sqrt(h))/a;let y=q.y+d.y*t;
  if t>.0004&&t<hit.t&&y>-.12&&y<=softStumpH&&softAboveGW(o+d*t){
   let at=q+d*t;let around=atan2(at.z,at.x);let flat_=normalize(at.xz);
   hit.t=t;hit.n=normalize(vec3f(flat_.x,-grow,flat_.y));hit.uv=vec2f(around,y);hit.kind=6u;}}
 if d.y< -.0001{
  let t=(top-o.y)/d.y;let at=(o+d*t).xz-softStumpAt;
  if t>.0004&&t<hit.t&&dot(at,at)<softStumpTop*softStumpTop{hit.t=t;hit.n=vec3f(0.,1.,0.);hit.uv=at;hit.kind=8u;}}
 return hit;}
fn softSeenGW(px:vec2u,part:u32)->bool{let r=softLayerGW[11u+part];return all(px>=r.xy)&&all(px<r.xy+r.zw);}
fn softStickPartGW(k:u32)->u32{if k==3u||k==5u||k==7u{return 1u;}if k==4u||k==6u||k==8u{return 2u;}return 0u;}
fn softRackRayGW(o:vec3f,d:vec3f,hit_:softHit,mask:u32)->softHit{
 var hit=hit_;
 let centre=vec3f(softRailX,softRailTopKeptGW()-.4,softRailZ)-o;let near=dot(centre,d);
 if (mask&7u)!=0u&&dot(centre,centre)-near*near<1.17{
  for(var k=0u;k<14u;k++){
   if (mask&(1u<<softStickPartGW(k)))==0u{continue;}
   let s=softStickGW(k);let c=softCapsuleGW(o,d,s.a,s.b,s.r);
   if c.w>.0004&&c.w<hit.t&&softAboveGW(o+d*c.w){hit.t=c.w;hit.n=c.xyz;hit.uv=vec2f(dot(o+d*c.w-s.a,normalize(s.b-s.a))+f32(k)*3.1,atan2(dot(c.xyz,cross(normalize(s.b-s.a),vec3f(.31,.2,.93))),dot(c.xyz,normalize(cross(cross(normalize(s.b-s.a),vec3f(.31,.2,.93)),normalize(s.b-s.a))))));hit.kind=s.kind;}}}
 let stump=vec3f(softStumpAt.x,softStumpBaseKeptGW()+softStumpH*.5,softStumpAt.y)-o;let mid=dot(stump,d);
 if (mask&8u)!=0u&&dot(stump,stump)-mid*mid<.26{
  hit=softStumpRayGW(o,d,hit);
  for(var k=14u;k<17u;k++){
   let s=softStickGW(k);let c=softCapsuleGW(o,d,s.a,s.b,s.r);
   if c.w>.0004&&c.w<hit.t&&softAboveGW(o+d*c.w){hit.t=c.w;hit.n=c.xyz;hit.uv=vec2f(atan2(c.z,c.x),(o+d*c.w).y-softStumpBaseKeptGW()-.02);hit.kind=6u;}}}
 return hit;}
fn softClothRayGW(o:vec3f,d:vec3f,hit_:softHit,any_:bool,mask:u32)->softHit{
 let inv=1./select(vec3f(.000001),d,abs(d)>vec3f(.000001));
 var hit=softRackRayGW(o,d,hit_,mask);
 if (mask&16u)==0u||!softBoxHitGW(softCB+150u,o,inv,hit.t){return hit;}
 for(var m=0u;m<15u;m++){
  if !softBoxHitGW(softCB+120u+2u*m,o,inv,hit.t){continue;}
  for(var k=0u;k<4u;k++){
   let cx=(m%5u)*2u+k%2u;let cy=(m/5u)*2u+k/2u;
   if !softBoxHitGW(softCB+2u*(cx+10u*cy),o,inv,hit.t){continue;}
   for(var y=cy*4u;y<min(cy*4u+4u,softCH-1u);y++){for(var x=cx*4u;x<min(cx*4u+4u,softCW-1u);x++){
    let i=y*softCW+x;
    for(var half_=0u;half_<2u;half_++){
     let ia=select(i,i+softCW+1u,half_==1u);let ib=select(i+1u,i+softCW,half_==1u);let ic=select(i+softCW,i+1u,half_==1u);
     let h=softTriGW(o,d,softGW[softCP+ia].xyz,softGW[softCP+ib].xyz,softGW[softCP+ic].xyz,hit.t);
     if h.x>=hit.t{continue;}
     let w=vec3f(1.-h.y-h.z,h.y,h.z);
     let uv=softClothUVGW(ia)*w.x+softClothUVGW(ib)*w.y+softClothUVGW(ic)*w.z;
     if abs(uv.x)>.735&&fract(uv.y*46.)>.55{continue;}
     hit.t=h.x;hit.uv=uv;hit.kind=1u;hit.shade=softGW[softCM+ia].w*w.x+softGW[softCM+ib].w*w.y+softGW[softCM+ic].w*w.z;
     hit.n=normalize(softGW[softCM+ia].xyz*w.x+softGW[softCM+ib].xyz*w.y+softGW[softCM+ic].xyz*w.z);
     if any_{return hit;}}}}}}
 return hit;}
fn softJellyRayGW(o:vec3f,d:vec3f,hit_:softHit,back:bool,any_:bool)->softHit{
 var hit=hit_;let inv=1./select(vec3f(.000001),d,abs(d)>vec3f(.000001));
 if !softBoxHitGW(softJB+60u,o,inv,hit.t){return hit;}
 for(var f=0u;f<6u;f++){
  if !softBoxHitGW(softJB+48u+2u*f,o,inv,hit.t){continue;}
  for(var k=0u;k<4u;k++){
   if !softBoxHitGW(softJB+8u*f+2u*k,o,inv,hit.t){continue;}
   let x0=(k%2u)*3u;let y0=(k/2u)*3u;
   for(var y=y0;y<y0+3u;y++){for(var x=x0;x<x0+3u;x++){
    let q=array<u32,4>(softFaceGW(f,x,y),softFaceGW(f,x+1u,y),softFaceGW(f,x,y+1u),softFaceGW(f,x+1u,y+1u));
    for(var half_=0u;half_<2u;half_++){
     let ia=q[select(0u,3u,half_==1u)];let ib=q[select(1u,2u,half_==1u)];let ic=q[select(2u,1u,half_==1u)];
     let h=softTriGW(o,d,softGW[softJP+ia].xyz,softGW[softJP+ib].xyz,softGW[softJP+ic].xyz,hit.t);
     if h.x>=hit.t{continue;}
     let n=normalize(softGW[softJM+ia].xyz*(1.-h.y-h.z)+softGW[softJM+ib].xyz*h.y+softGW[softJM+ic].xyz*h.z);
     if (dot(n,d)>0.)!=back{continue;}
     hit.t=h.x;hit.n=n;hit.kind=3u;
     if any_{return hit;}}}}}}
 return hit;}
fn softNutRayGW(k:u32,o:vec3f,d:vec3f,hit_:softHit)->softHit{
 var hit=hit_;let c=softGW[8u+3u*k].xyz;let q=softGW[10u+3u*k];
 let scale=vec3f(softNutR*.96,softNutR*.9,softNutR*1.16);
 let lo=softUnturnGW(q,o-c)/scale;let ld=softUnturnGW(q,d)/scale;
 let a=dot(ld,ld);let b=dot(lo,ld);let cc=dot(lo,lo)-1.;let h=b*b-a*cc;
 if h<0.{return hit;}
 let t=(-b-sqrt(h))/a;if t<.0004||t>=hit.t||!softAboveGW(o+d*t){return hit;}
 let l=lo+ld*t;hit.t=t;hit.n=normalize(softTurnGW(q,l/scale));hit.uv=vec2f(atan2(l.y,l.x),l.z);hit.kind=4u;
 return hit;}
fn softSlabGW(o:vec3f,d:vec3f)->vec2f{
 let q=softGW[7];let scale=vec3f(softJellyHalf*.92,softJellyTall*1.12,softJellyHalf*.92);
 let lo=softUnturnGW(q,o-softGW[6].xyz)/scale;let ld=softUnturnGW(q,d)/scale;
 let a=dot(ld,ld);let b=dot(lo,ld);let h=b*b-a*(dot(lo,lo)-1.);
 if h<0.{return vec2f(1.,-1.);}
 let root=sqrt(h);return vec2f((-b-root)/a,(-b+root)/a);}
fn softSceneRayGW(o:vec3f,d:vec3f,far:f32)->f32{
 var hit=softHit(far,vec3f(0.),vec2f(0.),0u,0.);var seen=1.;
 let c=softClothRayGW(o,d,hit,true,31u);if c.kind!=0u{return 0.;}
 for(var k=0u;k<2u;k++){if softNutRayGW(k,o,d,hit).kind!=0u{return 0.;}}
 let box=softSlabGW(o,d);if box.y>max(box.x,0.){seen=.4;}
 return seen;}

fn softMapRectGW(b:u32)->vec4f{
 let lo=softGW[2u+2u*b].xyz;let hi=softGW[3u+2u*b].xyz;
 let base=softGroundGW((lo.xz+hi.xz)*.5).x;
 let slide=-treeLight.xz/treeLight.y*clamp(hi.y-base,0.,2.5);
 let low=min(lo.xz,lo.xz+slide)-.22;let high=max(hi.xz,hi.xz+slide)+.22;
 return vec4f(low,max(high-low,vec2f(.1)));}
fn softShadowMapGW(i:u32){
 if i>=6400u{let v=i-6400u;if v<softCN{let p=softGW[softCP+v].xyz;let n=softGW[softCM+v].xyz;let toward=select(-1.,1.,dot(n,normalize(treeLight))>0.);
   softGW[softCM+v].w=1.-softSceneRayGW(p+n*toward*.014,normalize(treeLight),5.);}return;}
 let second=i>=4096u;let side=select(64u,48u,second);let k=select(i,i-4096u,second);
 if k>=side*side{return;}
 let b=select(0u,1u,second);let rect=softMapRectGW(b);
 if k==0u{softLayerGW[6u+b]=bitcast<vec4u>(rect);}
 let p=rect.xy+(vec2f(f32(k%side),f32(k/side))+.5)/f32(side)*rect.zw;
 let o=vec3f(p.x,softGroundGW(p).x+.008,p.y);
 let sun=normalize(treeLight);
 var shade=0.;
 if second{
  var box=softSlabGW(o,sun);if box.y>max(box.x,0.){shade=smoothstep(0.,.09,box.y-max(box.x,0.));}
  box=softSlabGW(o,vec3f(0.,1.,0.));if box.y>max(box.x,0.){shade=max(shade,.75*(1.-clamp(box.x/.5,0.,1.)));}
 }else if softClothRayGW(o,sun,softHit(6.,vec3f(0.),vec2f(0.),0u,0.),true,31u).kind!=0u{shade=1.;}
 let at=select(softMapA,softMapB,second)+k/4u;
 softLayerGW[at][k%4u]=bitcast<u32>(shade);}

fn softMapTapGW(base:u32,side:u32,j:vec2i)->f32{
 if any(j<vec2i(0))||any(j>=vec2i(i32(side))){return 0.;}
 let k=u32(j.x)+side*u32(j.y);return bitcast<f32>(softLayerGW[base+k/4u][k%4u]);}
fn softMapReadGW(b:u32,p:vec2f)->f32{
 let rect=bitcast<vec4f>(softLayerGW[6u+b]);
 let uv=(p-rect.xy)/rect.zw;if !all(uv>vec2f(0.))||!all(uv<vec2f(1.)){return 0.;}
 let side=select(64u,48u,b==1u);let base=select(softMapA,softMapB,b==1u);
 let c=uv*f32(side)-.5;let j=vec2i(floor(c));let f=fract(c);
 return mix(mix(softMapTapGW(base,side,j),softMapTapGW(base,side,j+vec2i(1,0)),f.x),mix(softMapTapGW(base,side,j+vec2i(0,1)),softMapTapGW(base,side,j+vec2i(1)),f.x),f.y);}
fn softCapableGW()->bool{return false;}
fn softShadeGW(q:vec3f)->vec3f{return vec3f(1.);}

fn softProjectGW(lo:vec3f,hi:vec3f)->vec4u{
 let eye=coastView[cvEyeGW].xyz;let axes=controls[9];let res=camera.resolution;
 var low=vec2f(1e6);var high=vec2f(-1e6);var front=0u;
 for(var k=0u;k<8u;k++){
  let v=vec3f(select(lo.x,hi.x,(k&1u)!=0u),select(lo.y,hi.y,(k&2u)!=0u),select(lo.z,hi.z,k>3u))-eye;
  let a=dot(v.xz,vec2f(axes.y,axes.x));let b=dot(v.xz,vec2f(axes.x,-axes.y));
  let depth=b*axes.w-v.y*axes.z;
  if depth<.12{continue;}
  front++;
  let x=a/depth;let y=(b*axes.z+v.y*axes.w)/depth;
  let px=vec2f(x/(1.04*controls[0].w)+.5,-y/1.04+.5)*res;
  low=min(low,px);high=max(high,px);}
 if front==0u{return vec4u(0u);}
 if front<8u{low=vec2f(0.);high=res;}
 let a=vec2u(clamp(floor(low)-1.,vec2f(0.),res));let b=vec2u(clamp(ceil(high)+1.,vec2f(0.),res));
 if any(b<=a){return vec4u(0u);}
 return vec4u(a,b-a);}
fn softPrepareGW(i:u32){
 if i>0u{return;}
 if !softOnGW()||softGW[0].x<1.{for(var k=0u;k<6u;k++){softLayerGW[k]=vec4u(0u);}softArgGW(4u,0u);return;}
 let capacity=arrayLength(&softLayerGW)-softPixAt;
 var total=0u;var bases=vec4u(0u);
 for(var b=0u;b<4u;b++){
  var lo=vec3f(0.);var hi=vec3f(0.);
  if b<2u{lo=softGW[2u+2u*b].xyz-.015;hi=softGW[3u+2u*b].xyz+.015;}
  else{let n=softGW[8u+3u*(b-2u)].xyz;lo=n-softNutR*1.2;hi=n+softNutR*1.2;}
  if b==0u{
   let stump=vec3f(softStumpAt.x,softStumpBaseGW(),softStumpAt.y);
   lo=min(lo,stump-vec3f(softStumpLow+.16,.16,softStumpLow+.16));hi=max(hi,stump+vec3f(softStumpLow+.16,softStumpH+.02,softStumpLow+.16));
   for(var k=0u;k<9u;k++){let s=softStickGW(k);lo=min(lo,min(s.a,s.b)-s.r-.02);hi=max(hi,max(s.a,s.b)+s.r+.02);}}
  var rect=softProjectGW(lo,hi);
  if total+rect.z*rect.w>capacity{rect=vec4u(0u);}
  softLayerGW[b]=rect;bases[b]=total;total+=rect.z*rect.w;}
 softLayerGW[4]=bases;
 for(var part=0u;part<5u;part++){
  var lo=vec3f(1e5);var hi=vec3f(-1e5);
  if part==4u{lo=softGW[softCB+150u].xyz-.01;hi=softGW[softCB+151u].xyz+.01;}
  else{for(var k=0u;k<17u;k++){if select(softStickPartGW(k),3u,k>13u)!=part{continue;}let t=softStickGW(k);lo=min(lo,min(t.a,t.b)-t.r-.01);hi=max(hi,max(t.a,t.b)+t.r+.01);}
   if part==3u{let foot=vec3f(softStumpAt.x,softStumpBaseKeptGW(),softStumpAt.y);lo=min(lo,foot-vec3f(softStumpLow+.01,.13,softStumpLow+.01));hi=max(hi,foot+vec3f(softStumpLow+.01,softStumpH+.01,softStumpLow+.01));}}
  softLayerGW[11u+part]=softProjectGW(lo,hi);}
 for(var k=0u;k<2u;k++){softLayerGW[8u+k]=bitcast<vec4u>(vec4f(softGW[8u+3u*k].xyz,softNutR));}
 if softGW[23].x>0.{softLayerGW[10]=vec4u(0u);}
 var stamp=bitcast<u32>(controls[0].w)^(u32(camera.resolution.x)<<16u)^u32(camera.resolution.y);
 let view=array<vec4f,4>(coastView[cvEyeGW],controls[9],vec4f(softGW[8].xyz,softGW[10].w),vec4f(softGW[11].xyz,softGW[13].w));
 for(var k=0u;k<16u;k++){stamp=(stamp^bitcast<u32>(view[k/4u][k%4u]))*16777619u;}
 for(var k=0u;k<4u;k++){let r=softLayerGW[k];stamp=(stamp^(r.x+(r.y<<11u)+(r.z<<22u)+r.w*977u))*16777619u;}
 let moving=softGW[23].x+softGW[23].y+softGW[23].z+softGW[9].w+softGW[12].w>0.;
 let same=!moving&&softLayerGW[10].x==stamp&&softLayerGW[5].x==total;
 softLayerGW[10]=vec4u(select(stamp,0u,moving),0u,0u,0u);softLayerGW[5]=vec4u(total,0u,0u,0u);
 softArgGW(4u,select((total+63u)/64u,0u,same));}

fn softLitGW(albedo:vec3f,n:vec3f,pos:vec3f,sun:f32,through:f32)->vec3f{
 let light=normalize(treeLight);
 let direct=vec3f(1.55,1.06,.64)*(max(0.,dot(n,light))*sun+through);
 let ambient=vec3f(.34,.4,.53)*(.66+.42*n.y)+vec3f(.16,.11,.07)*(.5-.5*n.y);
 return albedo*(direct+ambient);}
fn softBandGW(x:f32,a:f32,b:f32,w:f32)->f32{return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x));}
fn softSunGW(pos:vec3f,n:vec3f)->f32{
 let light=normalize(treeLight);
 let side=select(-1.,1.,dot(n,light)>0.);
 return softSceneRayGW(pos+n*side*.006,light,5.)*(1.-.85*groveShade(pos));}
fn softShadeHitGW(o:vec3f,d:vec3f,hit:softHit)->array<vec3f,2>{
 let pos=o+d*hit.t;var n=hit.n;let light=normalize(treeLight);
 var color=vec3f(0.);var pass_through=vec3f(0.);
 if hit.kind==1u{
  if dot(n,d)>0.{n=-n;}
  let u=hit.uv.x;let v=hit.uv.y;
  let band=fract(u*3.1+.5);
  let foot=hit.t*1.04/max(1.,camera.resolution.y);
  var dye=vec3f(.83,.76,.62);
  dye=mix(dye,vec3f(.012,.2,.24),softBandGW(band,0.,.3,foot*3.1));
  dye=mix(dye,vec3f(.75,.13,.055),softBandGW(band,.52,.6,foot*3.1));
  dye=mix(dye,vec3f(.9,.45,.05),softBandGW(band,.66,.69,foot*3.1));
  dye=mix(dye,vec3f(.8,.72,.58),smoothstep(.405-foot,.415+foot,abs(v)));
  let loop_=(1.-smoothstep(.0015,.005,foot))*(sin(u*520.)*sin(v*520.));
  let nap=foamNoise(hit.uv*140.)-.5;
  dye*=1.+.1*loop_+.2*nap*(1.-smoothstep(.002,.008,foot));
  let sun=(1.-hit.shade)*(1.-.85*groveShade(pos));
  let back=max(0.,dot(-n,light))*.3;
  let sheen=pow(1.-saturate(dot(-d,n)),4.)*.12;
  color=softLitGW(dye,n,pos,sun,back*sun)+vec3f(.9,.75,.6)*sheen*(.3+.7*sun);
 }else if hit.kind==2u||hit.kind==7u{
  let fine=1.-smoothstep(.0025,.009,hit.t*1.04/max(1.,camera.resolution.y));
  let warp=foamNoise(vec2f(hit.uv.x*7.,hit.uv.y*1.3))-.5;
  let grain=foamNoise(vec2f(hit.uv.x*6.+warp,hit.uv.y*9.+warp*3.))*.55+mix(.5,foamNoise(vec2f(hit.uv.x*14.,hit.uv.y*34.+warp*9.)),fine)*.45;
  let crack=fine*(1.-smoothstep(.04,.16,abs(foamNoise(vec2f(hit.uv.x*3.,hit.uv.y*13.+warp*4.))-.5)));
  let knot=smoothstep(.72,.86,foamNoise(vec2f(hit.uv.x*11.+4.,hit.uv.y*3.)));
  var wood=mix(vec3f(.15,.105,.07),vec3f(.47,.39,.29),smoothstep(.2,.8,grain));
  wood=mix(wood,vec3f(.09,.055,.032),max(crack*.55,knot*.7));
  if hit.kind==7u{wood=vec3f(.55,.38,.2)*(.75+.5*grain);}
  color=softLitGW(wood,n,pos,softSunGW(pos,n),0.);
 }else if hit.kind==5u{
  let turns=fract(hit.uv.x*95.+hit.uv.y*.35);let ridge=sin(turns*3.14159);
  let fibre=foamNoise(vec2f(hit.uv.x*190.,hit.uv.y*7.));
  let rope=mix(vec3f(.13,.09,.045),vec3f(.56,.44,.25),ridge*(.6+.6*fibre));
  color=softLitGW(rope,n,pos,softSunGW(pos,n),0.);
 }else if hit.kind==6u{
  let fine=1.-smoothstep(.0025,.009,hit.t*1.04/max(1.,camera.resolution.y));
  let ring=vec2f(cos(hit.uv.x),sin(hit.uv.x));
  let warp=foamNoise(ring*3.+vec2f(hit.uv.y*6.,0.))-.5;
  let furrow=foamNoise(ring*11.+vec2f(warp*2.,hit.uv.y*5.));
  let flake=mix(.5,foamNoise(ring*29.+vec2f(hit.uv.y*38.+warp*6.,warp*3.)),fine);
  let split=1.-smoothstep(.02,.13,abs(foamNoise(ring*8.5+vec2f(warp*2.5,hit.uv.y*2.4))-.5));
  let plate=1.-smoothstep(.015,.09,abs(foamNoise(ring*4.+vec2f(hit.uv.y*24.+warp*3.,warp))-.5));
  var bark=mix(vec3f(.12,.08,.052),vec3f(.33,.26,.19),smoothstep(.3,.72,furrow))*(.62+.76*flake);
  bark*=1.-.68*max(split,plate*.7)*fine;
  bark=mix(bark,vec3f(.5,.4,.27),smoothstep(softStumpH-.022,softStumpH-.004,hit.uv.y));
  n=normalize(n+vec3f(-ring.y,0.,ring.x)*(furrow-.5)*.9*fine+vec3f(0.,flake-.5,0.)*.4*fine);
  let dark=mix(.68,1.,smoothstep(-.02,.08,hit.uv.y));
  color=softLitGW(bark,n,pos,softSunGW(pos,hit.n),0.)*dark;
 }else if hit.kind==8u{
  let fine=1.-smoothstep(.002,.008,hit.t*1.04/max(1.,camera.resolution.y));
  let at=hit.uv-vec2f(.035,-.022);let r=length(at);let around=atan2(at.y,at.x);
  let wobble=(foamNoise(vec2f(cos(around),sin(around))*2.6+r*7.)-.5)*.016;
  let ringAt=(r+wobble)*62.;
  let ring=mix(.5,smoothstep(.55,.92,fract(ringAt))*(1.-smoothstep(.92,1.,fract(ringAt))),fine);
  var end=mix(vec3f(.55,.41,.24),vec3f(.25,.15,.075),ring*.85);
  end*=.85+.3*foamNoise(hit.uv*38.);
  let spoke=fine*(1.-smoothstep(.0,.055,abs(foamNoise(vec2f(around*4.5,r*5.))-.5)))*smoothstep(.04,.1,r)*step(.55,foamNoise(vec2f(around*2.2,3.)));
  end=mix(end,vec3f(.06,.035,.02),spoke*.8);
  end=mix(end,vec3f(.16,.1,.06),smoothstep(softStumpTop-.03,softStumpTop-.012,length(hit.uv)));
  color=softLitGW(end,n,pos,softSunGW(pos,n),0.);
 }else if hit.kind==4u{
  let z=hit.uv.y;let around=hit.uv.x;let ring=vec2f(cos(around),sin(around))*sqrt(max(0.,1.-z*z));
  let fine=1.-smoothstep(.0025,.009,hit.t*1.04/max(1.,camera.resolution.y));
  let wander=foamNoise(vec2f(z*9.,ring.x*2.5+ring.y*4.))-.5;
  let coarse=foamNoise(ring*3.2+vec2f(z*2.3,z*1.7));
  let strand=foamNoise(ring*24.+vec2f(wander*1.4,z*1.1+wander));
  let fleck=mix(.5,foamNoise(ring*47.+vec2f(z*5.+wander*3.,z*2.6)),fine);
  var husk=mix(vec3f(.09,.045,.019),vec3f(.25,.14,.058),coarse);
  husk*=.6+.8*mix(.5,strand,.5+.5*fine)+.34*(fleck-.5);
  husk=mix(husk,vec3f(.42,.29,.15),smoothstep(.66,.9,fleck)*.55);
  var pore=0.;
  for(var k=0;k<3;k++){let a=f32(k)*2.0944+.5;let away=length(ring-vec2f(cos(a),sin(a))*.27);pore=max(pore,(1.-smoothstep(.07,.13,away))*step(0.,z));}
  husk=mix(husk,vec3f(.022,.012,.007),pore);
  let tangent=normalize(cross(n,vec3f(.21,.93,.3)));let other=cross(n,tangent);
  n=normalize(n+(tangent*(strand-.5)*.45+other*(fleck-.5)*.45)*fine);
  let sun=softSunGW(pos,n);let rim=pow(1.-saturate(dot(-d,hit.n)),3.);
  color=softLitGW(husk,n,pos,sun,0.)+vec3f(.62,.4,.2)*rim*(.08+.2*sun)*(.4+strand)+vec3f(1.,.8,.55)*pow(saturate(dot(reflect(d,n),light)),6.)*.04*sun*strand;
 }else{
  if dot(n,d)>0.{n=-n;}
  var bent=refract(d,n,.75);if all(bent==vec3f(0.)){bent=d;}
  let thick=clamp(softSlabGW(pos,bent).y*1.9,.24,.8);
  let sun=1.-.85*groveShade(pos);
  let absorb=exp(-thick*vec3f(.35,4.6,3.4));
  let toward=clamp(softSlabGW(pos,light).y,.01,.7);
  let glow=vec3f(.86,.07,.14)*(.1+.3*max(0.,dot(n,light))*sun+.1*n.y+.66*exp(-toward*8.)*sun+.5*pow(saturate(dot(d,light)),3.)*exp(-thick*5.)*sun);
  let fresnel=.035+.96*pow(1.-saturate(dot(-d,n)),5.);
  let mirror=reflect(d,n);
  var env=skyB(vec3f(mirror.x,abs(mirror.y),mirror.z));
  if mirror.y<0.{env=mix(env,vec3f(.42,.29,.19),smoothstep(0.,.35,-mirror.y));}
  let spec=vec3f(1.,.86,.66)*(pow(saturate(dot(mirror,light)),220.)*5.+pow(saturate(dot(mirror,light)),30.)*.3)*sun;
  let rim=pow(saturate(dot(mirror,normalize(vec3f(-.5,.55,.65)))),60.)*.7;
  color=glow*(1.-absorb*.9)*(1.-fresnel)+env*fresnel+spec+rim;
  pass_through=absorb*(1.-fresnel)*.9;}
 let haze=1.-exp(-.006*max(0.,hit.t-4.));
 color=mix(color,vec3f(.34,.31,.37),haze);
 return array<vec3f,2>(color,pass_through);}

@compute @workgroup_size(64) fn softTraceGW(@builtin(global_invocation_id) g:vec3u){
 let total=softLayerGW[5].x;let i=g.x;if i>=total{return;}
 let bases=softLayerGW[4];
 var b=0u;for(var k=1u;k<4u;k++){if i>=bases[k]{b=k;}}
 let rect=softLayerGW[b];let k=i-bases[b];
 let px=rect.xy+vec2u(k%rect.z,k/rect.z);
 let o=coastView[cvEyeGW].xyz;
 var best=softHit(60.,vec3f(0.),vec2f(0.),0u,0.);var ray=vec3f(0.);var cover=0.;
 var mask=0u;if b==0u{for(var part=0u;part<5u;part++){if softSeenGW(px,part){mask|=1u<<part;}}if mask==0u{softLayerGW[softPixAt+i]=vec4u(0u,0u,0u,bitcast<u32>(1e9));return;}}
 for(var s=0u;s<select(2u,1u,tierGW()>1u);s++){
  if s==1u&&cover>0.&&abs(dot(best.n,ray))>.4&&!(best.kind==1u&&(abs(best.uv.x)>.72||abs(best.uv.y)>.43))&&best.kind!=2u{cover=1.;break;}
  let d=viewRay((vec2f(px)+select(vec2f(.25,.3),vec2f(.75,.7),s==1u))/camera.resolution);
  var hit=softHit(60.,vec3f(0.),vec2f(0.),0u,0.);
  if b==0u{hit=softClothRayGW(o,d,hit,false,mask);}
  else if b==1u{hit=softJellyRayGW(o,d,hit,false,false);}
  else{hit=softNutRayGW(b-2u,o,d,hit);}
  if hit.kind!=0u{cover+=select(.5,1.,tierGW()>1u);if hit.t<best.t{best=hit;ray=d;}}}
 var word=vec4u(0u,0u,0u,bitcast<u32>(1e9));
 if best.kind!=0u{
  let shade=softShadeHitGW(o,ray,best);
  let color=shade[0]*cover;
  word=vec4u(pack2x16float(color.rg),pack2x16float(vec2f(color.b,0.)),pack4x8unorm(vec4f(shade[1]*cover+1.-cover,1.)),bitcast<u32>(best.t));}
 softLayerGW[softPixAt+i]=word;}

fn softOverGW(base:vec4f,px:vec2u,uv:vec2f,scene:f32)->vec4f{return base;}

fn softSubmergedGW(p:vec3f,r:f32)->f32{let w=softGroundGW(p.xz);if w.y<=.01{return 0.;}return clamp((w.x+w.y-(p.y-r))/(2.*r),0.,1.);}
fn softSettledGW()->bool{return softGW[softST+8u].x>60.;}
fn softCountGW(at:u32,strength:f32){if softSettledGW(){softHearGW[at]=vec4f(softHearGW[at].x+1.,strength,softHearGW[at].zw);}}
fn softStirPutGW(b:u32,at:vec2f,radius:f32,bob:f32,drift:vec2f,sunk:f32,burst:f32){
 let was=softGW[softST+4u+b].x*exp(-softDtGW()*6.);let now=max(was,burst);softGW[softST+4u+b]=vec4f(select(now,0.,now<.02));
 softStirGW[2u*b]=vec4f(at,radius,bob);softStirGW[2u*b+1u]=vec4f(drift,sunk,softGW[softST+4u+b].x);}
fn softTellSumGW(lane:u32,at:u32,vel:u32,count:u32){
 var p=vec3f(0.);var v=vec3f(0.);var wetAt=vec3f(0.);var wetV=vec3f(0.);var wet=0.;var square=0.;
 for(var i=lane;i<count;i+=64u){
  let q=softGW[at+i].xyz;let u=softGW[vel+i].xyz;p+=q;v+=u;square+=dot(u,u);
  let ground=softGroundGW(q.xz);if ground.y>.01&&q.y<ground.x+ground.y+.01{wetAt+=q;wetV+=u;wet+=1.;}}
 softSumGW[lane*4u]=vec4f(p,wet);softSumGW[lane*4u+1u]=vec4f(v,square);softSumGW[lane*4u+2u]=vec4f(wetAt,0.);softSumGW[lane*4u+3u]=vec4f(wetV,0.);}
fn softTellClumpGW(b:u32,count:u32,radius:f32){
 var p=vec4f(0.);var v=vec4f(0.);var wetAt=vec3f(0.);var wetV=vec3f(0.);
 for(var k=0u;k<64u;k++){p+=softSumGW[k*4u];v+=softSumGW[k*4u+1u];wetAt+=softSumGW[k*4u+2u].xyz;wetV+=softSumGW[k*4u+3u].xyz;}
 let wet=p.w;let centroid=p.xyz/f32(count);let mean=v.xyz/f32(count);let spread=sqrt(max(0.,v.w/f32(count)-dot(mean,mean)));
 let was=softGW[softST+b];let held=softGW[0].y==f32(b+1u);
 let jerk=length(mean-was.xyz);let sunk=wet/f32(count);
 softHearGW[2u*b]=vec4f(centroid,spread+select(length(mean)*.35,0.,b==1u));
 let hit=2u*b+1u;
 if jerk>select(.1,.42,b==1u)&&!held{softCountGW(hit,jerk*select(8.,1.,b==1u));}
 var burst=0.;
 if sunk>.02&&was.w<=.001&&mean.y<-.25&&softSettledGW(){let strength=-mean.y+sunk*2.;burst=min(1.,strength*.5);
  softHearGW[hit]=vec4f(softHearGW[hit].xy,softHearGW[hit].z+1.,strength);}
 softGW[softST+b]=vec4f(mean,sunk);
 var centre=centroid;var drift=mean;if wet>0.{centre=wetAt/wet;drift=wetV/wet;}
 softStirPutGW(b,centre.xz,radius,clamp(drift.y,-1.2,1.2),drift.xz,min(1.,sunk*select(2.5,1.6,b==1u)),burst);}
fn softTellStillGW(b:u32){softHearGW[2u*b]=vec4f(softHearGW[2u*b].xyz,0.);softStirPutGW(b,vec2f(0.),.24,0.,vec2f(0.),0.,0.);}
fn softTellNutGW(k:u32){
 let p=softGW[8u+3u*k].xyz;let v=softGW[9u+3u*k].xyz;let was=softGW[softST+2u+k];
 let base=4u+3u*k;let sunk=softSubmergedGW(p,softNutR);let held=softGW[0].y==3.+f32(k);
 let change=v-was.xyz-vec3f(0.,-9.81*softDtGW(),0.);let dv=length(change);
 let g=softGroundGW(p.xz).x;let onGround=p.y-g<softNutR*softSit+.02;
 let rolling=select(0.,length(v.xz),onGround&&sunk<.2&&!held);
 softHearGW[base]=vec4f(p,rolling);
 if dv>.35&&!held&&sunk<.3&&softSettledGW(){
  var surface=0.;
  if distance(p.xz,softStumpAt)<softStumpLow+softNutR+.04||(abs(softRackLocalGW(p).x)<softNutR+.08&&abs(softRackLocalGW(p).z)<softRailHalf+.12){surface=1.;}
  if distance(p,softGW[8u+3u*(1u-k)].xyz)<2.*softNutR+.03{surface=2.;}
  softHearGW[base+1u]=vec4f(softHearGW[base+1u].x+1.,dv,surface,0.);}
 var burst=0.;
 if was.w<=0.&&sunk>0.&&v.y<-.4&&softSettledGW(){burst=min(1.,length(v)*.45);softHearGW[base+2u]=vec4f(softHearGW[base+2u].x+1.,length(v),0.,0.);}
 softGW[softST+2u+k]=vec4f(v,sunk);
 softStirPutGW(2u+k,p.xz,.15,clamp(v.y,-1.2,1.2),v.xz,select(0.,min(1.,sunk*1.6),sunk<.999||p.y>g+.3),burst);}
@compute @workgroup_size(64) fn softTellGW(@builtin(local_invocation_index) lane:u32){
 let on=softOnGW()&&softGW[0].x>=1.&&softGW[23].x==0.;
 let cloth=on&&softGW[23].y>0.;let jelly=on&&softGW[23].z>0.;
 if cloth{softTellSumGW(lane,softCP,softCV,softCN);}
 workgroupBarrier();
 if lane==0u&&cloth{softTellClumpGW(0u,softCN,.24);}
 workgroupBarrier();
 if jelly{softTellSumGW(lane,softJP,softJV,softJN);}
 workgroupBarrier();
 if lane==0u{
  if on{
   softGW[softST+8u].x=min(softGW[softST+8u].x+1.,1000.);
   if !cloth{softTellStillGW(0u);}
   if jelly{softTellClumpGW(1u,softJN,.24);}else{softTellStillGW(1u);}
   softTellNutGW(0u);softTellNutGW(1u);}
  else{for(var k=0u;k<8u;k++){softStirGW[k]=vec4f(0.);}
   for(var k=0u;k<9u;k++){softGW[softST+k]=vec4f(0.);}
   softGW[softST+2u]=vec4f(softGW[9].xyz,0.);softGW[softST+3u]=vec4f(softGW[12].xyz,0.);}}}
`

export const options={props:{shader:`
fn softPropsGW()->bool{return true;}
fn softStirRippleGW(p:vec2f)->f32{
 var drive=0.;
 for(var b=0u;b<4u;b++){
  let a=softStirGW[2u*b];let c=softStirGW[2u*b+1u];if c.z<=0.&&c.w<=0.{continue;}
  let d=p-a.xy;let l=length(d);let q=l/a.z;if q>=1.7{continue;}
  let out_=d/max(l,.001);let rim=exp(-6.*(q-.8)*(q-.8));
  drive+=c.z*(a.w*24.*exp(-2.5*q*q)-a.w*11.*rim+dot(c.xy,out_)*18.*rim)+c.w*16.*(rim-1.4*exp(-4.*q*q));}
 return drive;}
fn softStirKickGW(p:vec2f,a:vec4f,dt:f32)->vec4f{
 var out_=a;if a.x<=.003{return a;}
 for(var b=0u;b<4u;b++){
  let at=softStirGW[2u*b];let c=softStirGW[2u*b+1u];if c.z<=0.&&c.w<=0.{continue;}
  let d=p-at.xy;let r=max(at.z,.16);let q2=dot(d,d)/(r*r);if q2>4.{continue;}
  let w=exp(-q2*1.4);let flow=out_.yz/max(a.x,.03);
  let drag=(c.xy-flow)*c.z*min(.5,5.*dt);
  let shove=d/r*(c.w*min(.5,9.*dt)*1.4-at.w*c.z*min(.5,4.*dt));
  out_=vec4f(out_.x,out_.yz+(drag+shove)*w*min(.32,a.x),out_.w);}
 return out_;}
fn softStirFoamGW(p:vec2f)->f32{
 var foam=0.;
 for(var b=0u;b<4u;b++){
  let a=softStirGW[2u*b];let c=softStirGW[2u*b+1u];if c.z<=0.&&c.w<=0.{continue;}
  let d=p-a.xy;let q=length(d)/a.z;if q>=2.{continue;}
  foam+=c.w*exp(-3.*(q-.7)*(q-.7))+c.z*smoothstep(.45,1.4,length(c.xy))*exp(-2.*q*q)*.35;}
 return min(1.,foam);}
fn softStirWakeGW(p:vec2f)->f32{
 var wake=0.;
 for(var b=0u;b<4u;b++){
  let a=softStirGW[2u*b];let c=softStirGW[2u*b+1u];if c.z<=0.&&c.w<=0.{continue;}
  let d=p-a.xy;let q2=dot(d,d)/(a.z*a.z);if q2>2.5{continue;}
  wake=max(wake,exp(-q2*2.)*min(1.,smoothstep(.3,1.3,length(c.xy))*c.z*.8+c.w));}
 return wake;}
`}}

export const variants={softVisible:{storage:9,shader:`
fn softCapableGW()->bool{return true;}
fn softShadeGW(q:vec3f)->vec3f{
 if !softOnGW(){return vec3f(1.);}
 var shade=vec3f(1.)*(1.-.5*softMapReadGW(0u,q.xz));
 let jelly=softMapReadGW(1u,q.xz);
 if jelly>0.{shade*=mix(vec3f(1.),vec3f(.78,.54,.56),jelly);}
 let sun=normalize(treeLight);
 let stump=vec3f(softStumpAt.x,q.y,softStumpAt.y)-q;
 if dot(stump,stump)<1.4{
  let flat_=normalize(sun.xz);let along=clamp(dot(stump.xz,flat_),0.,softStumpH*length(sun.xz)/max(sun.y,.1));
  let off=length(stump.xz-flat_*along);
  shade*=1.-.5*(1.-smoothstep(softStumpTop*.82,softStumpTop*1.14,off));
  shade*=1.-.34*(1.-smoothstep(softStumpLow*.9,softStumpLow*1.75,length(stump.xz)));}
 for(var k=0u;k<2u;k++){
  let ball=softLayerGW[8u+k];let c=bitcast<vec4f>(ball).xyz;let d=c-q;
  if dot(d,d)>1.{continue;}
  let along=dot(d,sun);let off=length(d-sun*max(along,0.));
  shade*=1.-.5*(1.-smoothstep(softNutR*.75,softNutR*1.25,off));
  shade*=1.-.42*(1.-smoothstep(softNutR*.4,softNutR*1.7,length(d)));}
 return shade;}
fn softOverGW(base:vec4f,px:vec2u,uv:vec2f,scene:f32)->vec4f{
 if !softOnGW()||softLayerGW[5].x==0u{return base;}
 var color=array<vec3f,4>();var pass_=array<vec3f,4>();var depth=array<f32,4>();var count=0u;
 let bases=softLayerGW[4];
 for(var b=0u;b<4u;b++){
  let rect=softLayerGW[b];
  if any(px<rect.xy)||any(px>=rect.xy+rect.zw){continue;}
  let local=px-rect.xy;let word=softLayerGW[softPixAt+bases[b]+local.x+rect.z*local.y];
  let t=bitcast<f32>(word.w);if !(t<1e8){continue;}
  var at=count;
  while at>0u&&depth[at-1u]<t{depth[at]=depth[at-1u];color[at]=color[at-1u];pass_[at]=pass_[at-1u];at--;}
  depth[at]=t;color[at]=vec3f(unpack2x16float(word.x),unpack2x16float(word.y).x);pass_[at]=unpack4x8unorm(word.z).rgb;count++;}
 if count==0u{return base;}
 let plant=textureSampleLevel(groveView,nearestSampler,uv,0.).w;
 let foliage=select(1e5,plant,plant>.01&&plant<179.);
 let eye=coastView[cvEyeGW].xyz;let r=viewRay(uv);
 let vignette=1.-.24*dot(uv-.5,uv-.5);
 var out_=base.rgb;
 for(var k=0u;k<count;k++){
  let t=depth[k];if t>foliage{continue;}
  var seen=1.;
  if t>scene+.004{
   let p=eye+r*t;let water=softGroundGW(p.xz);let under=water.x+water.y-p.y;
   seen=select(0.,.65*exp(-11.*under),water.y>.01&&under>0.)*(1.-smoothstep(.4,.7,dot(base.rgb,vec3f(.25,.6,.15))));}
  out_=mix(out_,out_*pass_[k]+color[k]*vignette,seen);}
 return vec4f(out_,base.a);}
`}}

export const passes=[
{sim:true,shader:'softWakeGW',count:1},
{sim:true,shader:'softHeightGW',count:4096,indirect:['softArgsGW',60]},
{sim:true,shader:'softNearClothGW',count:960,indirect:['softArgsGW',72]},
{sim:true,shader:'softClothGW',count:256,indirect:['softArgsGW',0]},
{sim:true,shader:'softJellyGW',count:256,indirect:['softArgsGW',12]},
{sim:true,shader:'softRefitGW',count:256,indirect:['softArgsGW',24]},
{sim:true,shader:'softShadowMapGW',count:7360,indirect:['softArgsGW',36],every:[2,2,1]},
{sim:true,shader:'softTellGW',count:64},
{shader:'softPrepareGW',count:1},
{shader:'softTraceGW',count:64,indirect:['softArgsGW',48]},
]

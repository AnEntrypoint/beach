export const buffers={softGW:()=>6800*16,softArgsGW:()=>64,softLayerGW:(stride,{small})=>(1616+(small?1<<20:1<<21))*16}
export const textures={}
export const shader=`
const softCW=40u;const softCH=24u;const softCN=960u;const softJS=7u;const softJN=343u;
const softCP=64u;const softCV=1024u;const softCQ=1984u;const softCS=2944u;const softCM=3904u;
const softJP=4864u;const softJV=5207u;const softJQ=5550u;const softJU=5893u;const softJM=6236u;
const softCB=6579u;const softJB=6731u;
const softMapA=16u;const softMapB=1040u;const softPixAt=1616u;
const softRestX=vec2f(.04,.04);
const softRailX=-3.4;const softRailZ=7.06;const softRailHalf=.6;
const softGather=.84;const softNutR=.11;const softJellyHalf=.21;const softJellyRound=.38;
const softQuiet=40.;

var<storage,read_write> softGW:array<vec4f>;
var<storage,read_write> softArgsGW:array<u32>;
var<storage,read_write> softLayerGW:array<vec4u>;

fn softOnGW()->bool{return softCapableGW()&&controls[10].x==0.;}
fn softDtGW()->f32{return clamp(select(controls[7].z,1./30.,controls[10].x>0.),.001,.0372);}
fn softHeldGW()->bool{return softGW[0].y>0.;}
fn softRailTopGW()->f32{return bed(vec2f(softRailX,softRailZ))+.86;}
fn softRailEndGW(k:u32)->vec3f{return vec3f(softRailX,softRailTopGW(),softRailZ+select(-softRailHalf,softRailHalf,k==1u));}
fn softPostFootGW(k:u32)->vec3f{let z=softRailZ+select(-softRailHalf,softRailHalf,k==1u);return vec3f(softRailX,bed(vec2f(softRailX,z))-.15,z);}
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
 let uv=softClothUVGW(i);let r=.04;let arc=r*1.5708;let top=softRailTopGW();let a=abs(uv.x);let side=select(-1.,1.,uv.x>=0.);
 var p=vec3f(softRailX,top,softRailZ+uv.y);
 if i%softCW==20u{p.x+=.032;p.y+=.032;}else if a<arc{let t=uv.x/r;p.x+=r*sin(t);p.y+=r*cos(t);}
 else{let drop=a-arc;let fold=smoothstep(0.,.18,drop);p.x+=side*(r+drop*.07+fold*.03*sin((uv.y+.46)*20.5+side*.9));p.y-=drop*.985;}
 p.x=softRailX+side*max(abs(p.x-softRailX),.018);p.z=softRailZ+uv.y*softGather;
 return p;}
fn softPinnedGW(i:u32)->bool{let y=i/softCW;return i%softCW==20u&&(y==0u||y==8u||y==15u||y==23u);}
fn softPegGW(k:u32)->vec3f{let y=array<f32,4>(-11.5,-3.5,3.5,11.5)[k];return vec3f(softRailX+.034,softRailTopGW()+.028,softRailZ+y*softRestX.y*softGather);}
fn softLatticeGW(i:u32)->vec3u{return vec3u(i%softJS,(i/softJS)%softJS,i/(softJS*softJS));}
fn softNodeAtGW(c:vec3u)->u32{return c.x+softJS*(c.y+softJS*c.z);}
fn softJellyRestGW(i:u32)->vec3f{
 var p=vec3f(softLatticeGW(i))/f32(softJS-1u)*2.-1.;
 let inner=1.-softJellyRound;let c=clamp(p,vec3f(-inner),vec3f(inner));let d=p-c;let l=length(d);
 if l>.0001{p=c+d/l*softJellyRound;}
 return p*softJellyHalf;}
fn softJellyHomeGW()->vec3f{let p=vec2f(-2.75,5.5);return vec3f(p.x,bed(p)+softJellyHalf+.12,p.y);}
fn softNutHomeGW(k:u32)->vec3f{let p=select(vec2f(-2.45,4.85),vec2f(-4.3,1.7),k==1u);return vec3f(p.x,bed(p)+softNutR+.01,p.y);}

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
 var q=softPushSegGW(p,softRailEndGW(0u),softRailEndGW(1u),.024+r);
 q=softPushSegGW(q,softPostFootGW(0u),softRailEndGW(0u),.032+r);
 return softPushSegGW(q,softPostFootGW(1u),softRailEndGW(1u),.032+r);}
fn softPlayerGW(p:vec3f,r:f32)->vec3f{
 let eye=coastView[1355210u].xyz;if p.y>eye.y{return p;}
 let d=p.xz-controls[2].xy;let l=length(d);let reach=.24+r;
 if l<reach&&l>.0001{return vec3f(p.x+d.x/l*(reach-l),p.y,p.z+d.y/l*(reach-l));}return p;}
fn softBoxPushGW(p:vec3f,r:f32)->vec3f{
 let c=softGW[6].xyz;let q=softGW[7];let l=softUnturnGW(q,p-c);
 let round=softJellyHalf*softJellyRound;let inner=softJellyHalf-round;
 if any(abs(l)>vec3f(softJellyHalf+r)){return p;}
 let k=clamp(l,vec3f(-inner),vec3f(inner));var d=l-k;var len=length(d);
 if len>=round+r{return p;}
 if len<.0001{let a=abs(l);d=select(select(vec3f(0.,0.,sign(l.z)),vec3f(0.,sign(l.y),0.),a.y>a.z),vec3f(sign(l.x),0.,0.),a.x>a.y&&a.x>a.z);len=1.;return p+softTurnGW(q,d*(round+r));}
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
 var p=p0;let g=softGroundGW(p.xz).x+r;
 if p.y<g{p.y=g;let slide=p.xz-before.xz;let pull=slide*grip;p.x-=pull.x;p.z-=pull.y;}
 return p;}

fn softEdgeGW(a:u32,b:u32,rest:f32,compliance:f32,h:f32,pinned:u32){
 var pa=softGW[a].xyz;var pb=softGW[b].xyz;let d=pa-pb;let l=length(d);if l<.000001{return;}
 let wa=select(1.,0.,a==pinned||(a>=softCP&&a<softCP+softCN&&softPinnedGW(a-softCP)));let wb=select(1.,0.,b==pinned||(b>=softCP&&b<softCP+softCN&&softPinnedGW(b-softCP)));
 if wa+wb==0.{return;}
 let shift=d/l*((l-rest)/(wa+wb+compliance/(h*h)));
 pa-=shift*wa;pb+=shift*wb;
 softGW[a]=vec4f(pa,softGW[a].w);softGW[b]=vec4f(pb,softGW[b].w);}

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
fn softTetherGW(p0:vec3f,i:u32,held:u32)->vec3f{
 var p=p0;
 if held<softCN&&i!=held&&!softPinnedGW(i){
  let reach=distance(softClothUVGW(i),softClothUVGW(held))*1.06+.004;let d=p-softGW[softCP+held].xyz;let l=length(d);
  if l>reach{p-=d/l*(l-reach)*.75;}}
 for(var k=0u;k<4u;k++){
  let row=array<u32,4>(0u,8u,15u,23u)[k];let pin=row*softCW+20u;
  let reach=distance(softClothUVGW(i),softClothUVGW(pin))*1.05+.012;let d=p-softClothHomeGW(pin);let l=length(d);
  if l>reach{p-=d/l*(l-reach);}}
 return p;}

@compute @workgroup_size(256) fn softClothGW(@builtin(local_invocation_index) lane:u32){
 let steps=select(4u,7u,tierGW()>1u);let h=softDtGW()/f32(steps);
 let fresh=softGW[23].x>0.;let held=select(softCN,u32(softGW[0].z),softGW[0].y==1.);
 let target_=softGW[22].xyz;let poke=softGW[24];let pokeDir=softGW[25];
 if lane==0u{softMeasureResetGW();}
 for(var i=lane;i<softCN;i+=256u){
  if fresh{let p=softClothHomeGW(i);softGW[softCP+i]=vec4f(p,1.);softGW[softCV+i]=vec4f(0.);}
  if poke.w==1.{let d=distance(softGW[softCP+i].xyz,poke.xyz);if d<.2{let v=softGW[softCV+i].xyz+pokeDir.xyz*(1.-d/.2);softGW[softCV+i]=vec4f(v,0.);}}
  softGW[softCS+i]=softGW[softCP+i];}
 for(var s=0u;s<steps;s++){
  storageBarrier();
  for(var i=lane;i<softCN;i+=256u){
   var p=softGW[softCP+i].xyz;var v=softGW[softCV+i].xyz;
   v.y-=9.81*h;v*=exp(-h*(.9+9.*(1.-smoothstep(.04,.3,length(v)))));
   let water=softGroundGW(p.xz);
   if water.y>.008&&p.y<water.x+water.y{
    v.y+=9.81*h*.7*min(1.,(water.x+water.y-p.y)/.05);
    v=softWaterForceGW(p,v,softGW[softCM+i].xyz,.0016,.0009,h,true);}
   softGW[softCQ+i]=vec4f(p,0.);p+=v*h;
   if i==held{p=mix(softGW[softCP+i].xyz,target_,1.-exp(-60.*h));}
   if softPinnedGW(i){p=softClothHomeGW(i);}
   softGW[softCP+i]=vec4f(p,1.);}
  for(var c=0u;c<select(8u,12u,(s&1u)==1u);c++){
   storageBarrier();
   for(var i=lane;i<softCN;i+=256u){
    let x=i%softCW;let y=i/softCW;
    var dx=0;var dy=0;var from_=vec2u(x,y);var go=false;var soft=0.;
    switch c{
     case 0u,1u:{dx=1;go=(x&1u)==c&&x+1u<softCW;soft=.0000001;}
     case 2u,3u:{dy=1;go=(y&1u)==c-2u&&y+1u<softCH;soft=.0000001;}
     case 4u,5u:{dx=1;dy=1;go=(y&1u)==c-4u&&y+1u<softCH&&x+1u<softCW;soft=.000002;}
     case 6u,7u:{dx=-1;dy=1;from_=vec2u(x+1u,y);go=(y&1u)==c-6u&&y+1u<softCH&&x+1u<softCW;soft=.000002;}
     case 8u,9u:{dx=2;go=((x>>1u)&1u)==c-8u&&x+2u<softCW;soft=.0006;}
     default:{dy=2;go=((y>>1u)&1u)==c-10u&&y+2u<softCH;soft=.0006;}}
    if !go{continue;}
    let a=from_.x+softCW*from_.y;let b=u32(i32(from_.x)+dx)+softCW*u32(i32(from_.y)+dy);
    let rest=length(vec2f(f32(dx),f32(dy))*softRestX);
    softEdgeGW(softCP+a,softCP+b,rest,soft,h,softCP+held);}
  }
  storageBarrier();
  for(var i=lane;i<softCN;i+=256u){
   let before=softGW[softCQ+i].xyz;var p=softGW[softCP+i].xyz;let raw=p;
   if softPinnedGW(i){p=softClothHomeGW(i);}else if i!=held{
    let ends=softRailEndGW(0u);let col=i%softCW;if abs(p.x-ends.x)<.3&&(col<19u||col>23u){p=softRackGW(p,.012);}
    else if softGW[0].y!=1.&&abs(p.x-ends.x)<.09&&abs(p.z-softRailZ)<.56&&p.y>ends.y-.08&&p.y<ends.y+.08{p.x=max(p.x,ends.x+.029);}
    if any(p!=raw){p=mix(p,before+(p-raw),.6);}
    if softGW[0].y!=1.&&(col<17u||col>23u)&&abs(p.z-softRailZ)<.56&&abs(p.x-ends.x)<.3&&p.y<ends.y-.05{let side=select(-1.,1.,col>20u);let near=side*(p.x-ends.x);if near<.022{p.x+=side*(.022-near)*.3;}}
    p=softBoxPushGW(p,.012);
    for(var k=0u;k<2u;k++){let n=softGW[8u+3u*k].xyz;p=softPushSegGW(p,n,n,softNutR+.012);}
    p=softPlayerGW(p,.012);}
   if held<softCN&&!softPinnedGW(i){p=softTetherGW(p,i,held);}
   p=softContactGW(before,p,.012,.55);
   softGW[softCP+i]=vec4f(p,1.);
   var v=(p-before)/h;let sp=length(v);if sp>7.{v*=7./sp;}
   softGW[softCV+i]=vec4f(v,0.);}
 }
 storageBarrier();
 if lane==0u{softMeshGW=select(0u,1u,softGW[16].x>=0.);}
 if workgroupUniformLoad(&softMeshGW)>0u{
  for(var i=lane;i<softCN;i+=256u){
   let a=softGW[softCS+i].xyz;let b=softGW[softCP+i].xyz;let m=b-a;let l=length(m);
   let dir=select(vec3f(0.,-1.,0.),m/l,l>.00001);
   let hit=softStaticRayGW(16u,a,dir,l+.014);
   if hit.w<=l+.014{
    let at=a+dir*hit.w;let rest=b-at;var p=at+hit.xyz*.014+(rest-hit.xyz*dot(rest,hit.xyz))*.5;
    softGW[softCP+i]=vec4f(p,1.);
    let v=softGW[softCV+i].xyz;softGW[softCV+i]=vec4f((v-hit.xyz*min(0.,dot(v,hit.xyz)))*.6,0.);}}
  for(var c=0u;c<4u;c++){
   storageBarrier();
   for(var i=lane;i<softCN;i+=256u){
    let x=i%softCW;let y=i/softCW;var j=0u;
    if c<2u{if (x&1u)!=c||x+1u>=softCW{continue;}j=i+1u;}else{if (y&1u)!=c-2u||y+1u>=softCH{continue;}j=i+softCW;}
    let pa=softGW[softCP+i].xyz;let pb=softGW[softCP+j].xyz;let m=pb-pa;let l=length(m);if l<.001{continue;}
    let hit=softStaticRayGW(16u,pa,m/l,l);if hit.w>l{continue;}
    let at=pa+m/l*hit.w;var n=hit.xyz;
    if dot(softGW[softCS+i].xyz+softGW[softCS+j].xyz-2.*at,n)<0.{n=-n;}
    let depth=clamp(.006-min(dot(pa-at,n),dot(pb-at,n)),0.,.03);
    softGW[softCP+i]=vec4f(pa+n*depth,1.);softGW[softCP+j]=vec4f(pb+n*depth,1.);}}
 }
 storageBarrier();
 for(var i=lane;i<softCN;i+=256u){
  let p=softGW[softCP+i].xyz;softMeasureGW(p,length(p-softGW[softCS+i].xyz)/softDtGW());}
 workgroupBarrier();
 if lane==0u{softMeasureWriteGW(2u);}}

var<workgroup> softSumGW:array<vec4f,256>;
@compute @workgroup_size(256) fn softJellyGW(@builtin(local_invocation_index) lane:u32){
 let steps=select(4u,7u,tierGW()>1u);let h=softDtGW()/f32(steps);
 let fresh=softGW[23].x>0.;let held=select(softJN,u32(softGW[0].z),softGW[0].y==2.);
 let target_=softGW[22].xyz;let poke=softGW[24];let pokeDir=softGW[25];
 let home=softJellyHomeGW();
 if lane==0u{softMeasureResetGW();if fresh{softGW[6]=vec4f(home,0.);softGW[7]=vec4f(0.,.2,0.,.9798);}}
 for(var i=lane;i<softJN;i+=256u){
  if fresh{let p=home+softTurnGW(vec4f(0.,.2,0.,.9798),softJellyRestGW(i));softGW[softJP+i]=vec4f(p,1.);softGW[softJV+i]=vec4f(0.);}
  if poke.w==2.{let d=distance(softGW[softJP+i].xyz,poke.xyz);if d<.2{let v=softGW[softJV+i].xyz+pokeDir.xyz*1.6*(1.-d/.2);softGW[softJV+i]=vec4f(v,0.);}}
  softGW[softJU+i]=softGW[softJP+i];}
 let spacing=2.*softJellyHalf/f32(softJS-1u);
 for(var s=0u;s<steps;s++){
  storageBarrier();workgroupBarrier();
  let grabbed=select(vec3f(0.),softGW[softJP+min(held,softJN-1u)].xyz,held<softJN);
  workgroupBarrier();
  for(var i=lane;i<softJN;i+=256u){
   var p=softGW[softJP+i].xyz;var v=softGW[softJV+i].xyz;
   v.y-=9.81*h;v*=exp(-h*(.35+5.*(1.-smoothstep(.02,.16,length(v)))));
   let water=softGroundGW(p.xz);
   if water.y>.008&&p.y<water.x+water.y{
    let c=softLatticeGW(i);let ends=vec3u(c==vec3u(0u))+vec3u(c==vec3u(softJS-1u));let faces=ends.x+ends.y+ends.z;
    if faces>0u{
     let cell=2.*softJellyHalf/f32(softJS-1u);let area=cell*cell*select(select(.75,1.,faces==2u),1.,faces==1u);let n=softGW[softJM+i].xyz;
     v.y+=clamp(-1000.*9.81*(water.x+water.y-p.y)*area*n.y/.16,-12.,40.)*h;
     v=softWaterForceGW(p,v,n,area,.16,h,false);}}
   softGW[softJQ+i]=vec4f(p,0.);p+=v*h;
   if held<softJN{let w=max(0.,1.-distance(softJellyRestGW(i),softJellyRestGW(held))/.17);p+=(target_-grabbed)*w*w*(1.-exp(-45.*h));}
   softGW[softJP+i]=vec4f(p,1.);}
  for(var c=0u;c<6u;c++){
   storageBarrier();
   let axis=c/2u;var step_=vec3u(0u);step_[axis]=1u;
   for(var i=lane;i<softJN;i+=256u){
    let q=softLatticeGW(i);if (q[axis]&1u)!=(c&1u)||q[axis]+1u>=softJS{continue;}
    let a=softJP+i;let b=softJP+softNodeAtGW(q+step_);
    softEdgeGW(a,b,distance(softJellyRestGW(i),softJellyRestGW(b-softJP)),.00018,h,6800u);}
  }
  for(var c=0u;c<select(0u,8u,(s&1u)==0u);c++){
   storageBarrier();
   let odd=vec3u(c&1u,(c>>1u)&1u,c>>2u);
   for(var i=lane;i<softJN;i+=256u){
    let q=softLatticeGW(i);if any((q&vec3u(1u))!=odd)||any(q+vec3u(1u)>=vec3u(softJS)){continue;}
    for(var k=0u;k<4u;k++){
     let near=vec3u(k&1u,(k>>1u)&1u,0u);let far=vec3u(1u)-near;
     let a=softNodeAtGW(q+near);let b=softNodeAtGW(q+far);
     softEdgeGW(softJP+a,softJP+b,distance(softJellyRestGW(a),softJellyRestGW(b)),.0004,h,6800u);}}
  }
  storageBarrier();workgroupBarrier();
  if lane<64u{
   var sum=vec3f(0.);var a0=vec3f(0.);var a1=vec3f(0.);var a2=vec3f(0.);
   for(var i=lane;i<softJN;i+=64u){
    let p=softGW[softJP+i].xyz-home;let r=softJellyRestGW(i);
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
   let before=softGW[softJQ+i].xyz;var p=softGW[softJP+i].xyz;
   p=mix(p,centre+softTurnGW(pose,softJellyRestGW(i)),pull);
   p=softRackGW(p,.004);
   for(var k=0u;k<2u;k++){let n=softGW[8u+3u*k].xyz;p=softPushSegGW(p,n,n,softNutR);}
   p=softPlayerGW(p,.01);
   p=softContactGW(before,p,.004,.8);
   softGW[softJP+i]=vec4f(p,1.);
   var v=(p-before)/h;let sp=length(v);if sp>7.{v*=7./sp;}
   softGW[softJV+i]=vec4f(v,0.);}
 }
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
 if softGW[23].x>0.{p=softNutHomeGW(k);v=vec3f(0.);quiet=0.;spin=vec4f(0.,0.,0.,1.);}
 if softGW[24].w==3.+f32(k){v+=softGW[25].xyz*1.4;}
 let water=softGroundGW(p.xz);
 var omega=softGW[29u+k].xyz;if softGW[23].x>0.{omega=vec3f(0.);}
 let wet=water.y>.01&&water.x+water.y>p.y-softNutR;
 let touched=grabbed||wet||softPlayerNearGW(p-vec3f(softNutR),p+vec3f(softNutR))||abs(p.y-softNutR-water.x)>.02;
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
   p=softRackGW(p,softNutR);p=softPlayerGW(p,softNutR);
   let other=softGW[8u+3u*(1u-k)].xyz;p=softPushSegGW(p,other,other,2.*softNutR);
   p=softBoxPushGW(p,softNutR*.9);
   if softGW[20].x>=0.{
    let m=p-before;let l=length(m);
    if l>.00001{let hit=softStaticRayGW(list,before,m/l,l+softNutR);if hit.w<=l+softNutR{p=before+m/l*hit.w+hit.xyz*softNutR;v-=hit.xyz*min(0.,dot(v,hit.xyz))*1.35;}}
    for(var a=0u;a<6u;a++){var axis=vec3f(0.);axis[a/2u]=select(-1.,1.,(a&1u)!=0u);
     let hit=softStaticRayGW(list,p,axis,softNutR);
     if hit.w<=softNutR{let depth=max(0.,softNutR-hit.w*abs(dot(axis,hit.xyz)));p+=hit.xyz*depth;v-=hit.xyz*min(0.,dot(v,hit.xyz));}}}
   let g=softGroundGW(p.xz).x;
   if p.y<g+softNutR{
    let e=.08;let n=normalize(vec3f(softGroundGW(p.xz-vec2f(e,0.)).x-softGroundGW(p.xz+vec2f(e,0.)).x,2.*e,softGroundGW(p.xz-vec2f(0.,e)).x-softGroundGW(p.xz+vec2f(0.,e)).x));
    p.y=g+softNutR;let into=dot(v,n);if into<0.{v-=n*into*1.2;}v*=exp(-3.2*h);
    if length(v)<.22&&under==0.&&!grabbed{v=vec3f(0.);p=vec3f(before.x,p.y,before.z);}}
   if under==0.||p.y<g+softNutR+.004{let moved=p-before;omega=cross(vec3f(0.,1.,0.),moved)/(softNutR*h);}
   let angle=length(omega)*h;
   if angle>.00001&&angle<1.{spin=normalize(softMulGW(vec4f(normalize(omega)*sin(angle*.5),cos(angle*.5)),spin));}
  }}
 softGW[29u+k]=vec4f(omega,0.);
 softGW[at]=vec4f(p,quiet);softGW[at+1u]=vec4f(v,select(0.,1.,awake));softGW[at+2u]=spin;}

fn softArgGW(slot:u32,x:u32){softArgsGW[slot*3u]=x;softArgsGW[slot*3u+1u]=1u;softArgsGW[slot*3u+2u]=1u;}
fn softWakeGW(i:u32){
 if i>0u{return;}
 if !softOnGW(){for(var k=0u;k<5u;k++){softArgGW(k,0u);}softGW[0]=vec4f(0.);return;}
 let fresh=softGW[0].x<1.||controls[3].w>0.;
 softGW[23]=vec4f(select(0.,1.,fresh),softGW[23].yzw);
 if fresh{
  softGW[0]=vec4f(1.,0.,0.,0.);
  softGW[1]=vec4f(1.,0.,0.,0.);
  softGW[2]=vec4f(softRailX-.2,bed(vec2f(softRailX,softRailZ)),softRailZ-.65,0.);
  softGW[3]=vec4f(softRailX+.2,softRailTopGW()+.1,softRailZ+.65,1.);
  let j=softJellyHomeGW();
  softGW[4]=vec4f(j-vec3f(.3),0.);softGW[5]=vec4f(j+vec3f(.3),1.);softGW[6]=vec4f(j,0.);softGW[7]=vec4f(0.,.2,0.,.9798);
  softGW[16]=vec4f(-1.);softGW[18]=vec4f(-1.);softGW[20]=vec4f(-1.);}
 let eye=coastView[1355210u].xyz;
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
 softArgGW(0u,select(0u,1u,awake[0]));softArgGW(1u,select(0u,1u,awake[1]));
 softArgGW(2u,select(0u,1u,any_));softArgGW(3u,select(0u,115u,any_));}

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
fn softClothRayGW(o:vec3f,d:vec3f,hit_:softHit,any_:bool)->softHit{
 var hit=hit_;let inv=1./select(vec3f(.000001),d,abs(d)>vec3f(.000001));
 for(var post=0u;post<7u;post++){
  var a=softRailEndGW(0u);var b=softRailEndGW(1u);var r=.024;
  if post>2u{a=softPegGW(post-3u);b=a+vec3f(.012,.045,0.);a.y-=.04;r=.013;}else if post>0u{a=softPostFootGW(post-1u);b=softRailEndGW(post-1u);r=.032;b.y+=.035;}
  let c=softCapsuleGW(o,d,a,b,r);
  if c.w>.0004&&c.w<hit.t{hit.t=c.w;hit.n=c.xyz;let p=o+d*c.w;hit.uv=vec2f(select(p.y,p.z,post==0u),atan2(c.z,select(c.x,c.y,post==0u)));hit.kind=2u;}}
 if !softBoxHitGW(softCB+150u,o,inv,hit.t){return hit;}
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
 let t=(-b-sqrt(h))/a;if t<.0004||t>=hit.t{return hit;}
 let l=lo+ld*t;hit.t=t;hit.n=normalize(softTurnGW(q,l/scale));hit.uv=vec2f(atan2(l.y,l.x),l.z);hit.kind=4u;
 return hit;}
fn softSlabGW(o:vec3f,d:vec3f)->vec2f{
 let q=softGW[7];let lo=softUnturnGW(q,o-softGW[6].xyz);let ld=softUnturnGW(q,d);
 let inv=1./select(vec3f(.000001),ld,abs(ld)>vec3f(.000001));
 let a=(vec3f(-softJellyHalf*.96)-lo)*inv;let b=(vec3f(softJellyHalf*.96)-lo)*inv;let low=min(a,b);let high=max(a,b);
 return vec2f(max(low.x,max(low.y,low.z)),min(high.x,min(high.y,high.z)));}
fn softSceneRayGW(o:vec3f,d:vec3f,far:f32)->f32{
 var hit=softHit(far,vec3f(0.),vec2f(0.),0u,0.);var seen=1.;
 let c=softClothRayGW(o,d,hit,true);if c.kind!=0u{return 0.;}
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
 }else if softClothRayGW(o,sun,softHit(6.,vec3f(0.),vec2f(0.),0u,0.),true).kind!=0u{shade=1.;}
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
 let eye=coastView[1355210u].xyz;let axes=controls[9];let res=camera.resolution;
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
  if b==0u{lo=min(lo,min(softPostFootGW(0u),softPostFootGW(1u))-.04);hi=max(hi,softRailEndGW(1u)+.04);}
  var rect=softProjectGW(lo,hi);
  if total+rect.z*rect.w>capacity{rect=vec4u(0u);}
  softLayerGW[b]=rect;bases[b]=total;total+=rect.z*rect.w;}
 softLayerGW[4]=bases;
 for(var k=0u;k<2u;k++){softLayerGW[8u+k]=bitcast<vec4u>(vec4f(softGW[8u+3u*k].xyz,softNutR));}
 if softGW[23].x>0.{softLayerGW[10]=vec4u(0u);}
 var stamp=bitcast<u32>(controls[0].w)^(u32(camera.resolution.x)<<16u)^u32(camera.resolution.y);
 let view=array<vec4f,4>(coastView[1355210u],controls[9],vec4f(softGW[8].xyz,softGW[10].w),vec4f(softGW[11].xyz,softGW[13].w));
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
 }else if hit.kind==2u{
  let grain=foamNoise(vec2f(hit.uv.x*9.,hit.uv.y*11.))*.6+foamNoise(vec2f(hit.uv.x*60.,hit.uv.y*9.))*.4;
  let wood=mix(vec3f(.17,.09,.045),vec3f(.46,.31,.18),grain)*select(1.,1.5,pos.y>softRailTopGW()+.032&&abs(pos.z-softRailZ)<softRailHalf-.1);
  color=softLitGW(wood,n,pos,softSunGW(pos,n),0.);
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
  let thick=clamp(softSlabGW(pos,bent).y,.04,.7);
  let sun=1.-.85*groveShade(pos);
  let absorb=exp(-thick*vec3f(.35,4.6,3.4));
  let toward=clamp(softSlabGW(pos,light).y,.01,.7);
  let glow=vec3f(.86,.07,.14)*(.14+.78*exp(-toward*8.)*sun+.5*pow(saturate(dot(d,light)),3.)*exp(-thick*5.)*sun);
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
 let o=coastView[1355210u].xyz;
 var best=softHit(60.,vec3f(0.),vec2f(0.),0u,0.);var ray=vec3f(0.);var cover=0.;
 for(var s=0u;s<select(2u,1u,tierGW()>1u);s++){
  if s==1u&&cover>0.&&abs(dot(best.n,ray))>.4&&!(best.kind==1u&&(abs(best.uv.x)>.72||abs(best.uv.y)>.43))&&best.kind!=2u{cover=1.;break;}
  let d=viewRay((vec2f(px)+select(vec2f(.25,.3),vec2f(.75,.7),s==1u))/camera.resolution);
  var hit=softHit(60.,vec3f(0.),vec2f(0.),0u,0.);
  if b==0u{hit=softClothRayGW(o,d,hit,false);}
  else if b==1u{hit=softJellyRayGW(o,d,hit,false,false);}
  else{hit=softNutRayGW(b-2u,o,d,hit);}
  if hit.kind!=0u{cover+=.5;if hit.t<best.t{best=hit;ray=d;}}}
 var word=vec4u(0u,0u,0u,bitcast<u32>(1e9));
 if best.kind!=0u{
  let shade=softShadeHitGW(o,ray,best);
  let color=shade[0]*cover;
  word=vec4u(pack2x16float(color.rg),pack2x16float(vec2f(color.b,0.)),pack4x8unorm(vec4f(shade[1]*cover+1.-cover,1.)),bitcast<u32>(best.t));}
 softLayerGW[softPixAt+i]=word;}

fn softOverGW(base:vec4f,px:vec2u,uv:vec2f,scene:f32)->vec4f{return base;}
`

export const variants={softVisible:{storage:9,shader:`
fn softCapableGW()->bool{return true;}
fn softShadeGW(q:vec3f)->vec3f{
 if !softOnGW(){return vec3f(1.);}
 var shade=vec3f(1.)*(1.-.5*softMapReadGW(0u,q.xz));
 let jelly=softMapReadGW(1u,q.xz);
 if jelly>0.{shade*=mix(vec3f(1.),vec3f(.78,.54,.56),jelly);}
 let sun=normalize(treeLight);
 for(var k=0u;k<2u;k++){
  let ball=softLayerGW[8u+k];let c=bitcast<vec4f>(ball).xyz;let d=c-q;
  if dot(d,d)>1.{continue;}
  let along=dot(d,sun);let off=length(d-sun*max(along,0.));
  shade*=1.-.5*(1.-smoothstep(softNutR*.75,softNutR*1.25,off));
  shade*=1.-.35*(1.-smoothstep(softNutR*.4,softNutR*1.9,length(d)));}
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
 let eye=coastView[1355210u].xyz;let r=viewRay(uv);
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
{sim:true,shader:'softClothGW',count:256,indirect:['softArgsGW',0]},
{sim:true,shader:'softJellyGW',count:256,indirect:['softArgsGW',12]},
{sim:true,shader:'softRefitGW',count:256,indirect:['softArgsGW',24]},
{sim:true,shader:'softShadowMapGW',count:7360,indirect:['softArgsGW',36],every:[2,2,1]},
{shader:'softPrepareGW',count:1},
{shader:'softTraceGW',count:64,indirect:['softArgsGW',48]},
]

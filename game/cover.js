const COVER_SCALE=[.7,.5,.42],CANOPY_SCALE=[.6,.45,.38]
export const textures={coverView:{format:'rgba16float',size:1,scale:COVER_SCALE},canopyView:{format:'rgba16float',size:1,scale:CANOPY_SCALE}}

export const shader=`
const COVER_SCALE_GW=array<f32,3>(${COVER_SCALE});
const CANOPY_SCALE_GW=array<f32,3>(${CANOPY_SCALE});
const BLADE_CELL_GW:f32=.21;
const CROWN_CELL_GW:f32=4.6;
fn hashLandGW(c:vec2i,k:i32)->f32{return latticeLandGW(c*vec2i(17,23)+vec2i(k*131,k*71));}
fn swayLandGW(p:vec2f,t:f32)->vec2f{
 let gust=noiseLandGW(p*.11+vec2f(-t*.42,-t*.23));
 return vec2f(.83,.56)*(.035+.075*gust)*(.6+.4*sin(t*2.7+dot(p,vec2f(1.9,1.3))+gust*6.));}
fn bladeSpanGW(o:vec3f,d:vec3f,a:vec3f,b:vec3f)->vec3f{
 let u=b-a;let w=a-o;
 let uu=max(dot(u,u),1e-7);let ud=dot(u,d);let uw=dot(u,w);let dw=dot(d,w);
 let s=clamp((ud*dw-uw)/max(uu-ud*ud,1e-7),0.,1.);
 let along=dot(d,w+u*s);
 return vec3f(length(w+u*s-d*along),along,s);}
fn meadowGW(e:vec3f,r:vec3f,reach:f32,pixel:f32,clock:f32)->vec4f{
 let flat_=r.xz;let way=select(vec2f(-1.),vec2f(1.),flat_>=vec2f(0.));let inv=1./max(abs(flat_),vec2f(1e-5));
 var t=.12;if reach<60.&&r.y<-.02{t=max(t,reach-.04-clamp(.8/-r.y,.9,30.));}
 var clear=1.;var tint=vec3f(0.);
 var nearT=t;var nearFloor=terrainB(e.xz+r.xz*t).x;var farT=t+.9;var farFloor=terrainB(e.xz+r.xz*farT).x;
 let sun=normalize(vec3f(.27,.46,-.93));let glow=pow(max(0.,dot(r,normalize(vec3f(.187,.068,-1.)))),3.);
 let cells=select(28,52,tierGW()==0u);
 for(var i=0;i<cells;i++){
  if t>reach||clear<.08{break;}
  let at=e+r*t;
  if t>farT{
   nearT=select(t,farT,t<farT+.9);nearFloor=select(terrainB(e.xz+r.xz*nearT).x,farFloor,nearT==farT);
   farT=nearT+.9;farFloor=terrainB(e.xz+r.xz*farT).x;}
  let floorY=mix(nearFloor,farFloor,saturate((t-nearT)/.9));
  let above=at.y-floorY;
  if above<-.06{break;}
  if above>.56{t+=max(.06,(above-.52)/(max(0.,-r.y)+.42));continue;}
  let block=(floor(at.xz/(BLADE_CELL_GW*2.))+.5)*BLADE_CELL_GW*2.;
  let sparse=distance(block,e.xz)>5.2;let cell=select(BLADE_CELL_GW,BLADE_CELL_GW*2.,sparse);
  let scaled=at.xz/cell;let base=floor(scaled);let c=vec2i(base)+select(vec2i(0),vec2i(977,-613),sparse);
  let edge=(.5+.5*way-way*(scaled-base))*cell*inv;
  let leave=t+min(edge.x,edge.y)+.0015;
  let middle=(base+.5)*cell;
  let lush=vegetationGW(middle)*smoothstep(.08,.48,noiseLandGW(middle*.83+vec2f(2.,9.))+.45*noiseLandGW(middle*.19)-.18);
  if hashLandGW(c,0)<lush&&middle.y>14.{
   let root=(base+vec2f(.24)+.52*vec2f(hashLandGW(c,1),hashLandGW(c,2)))*cell;
   let toRoot=root-e.xz;
   let aside=abs(toRoot.x*flat_.y-toRoot.y*flat_.x)/max(length(flat_),1e-4);
   if aside<select(.31,.42,sparse)||length(flat_)<.25{
    let toward=dot(toRoot,flat_)/max(dot(flat_,flat_),1e-5);
    let foot=mix(nearFloor,farFloor,(toward-nearT)/.9)-.025;
    let level=e.y+r.y*toward;let slack=.04+abs(r.y)*select(.3,.45,sparse)/max(length(flat_),.3);
    if level<foot+.53+slack&&level>foot-slack{
    let dry=saturate(dryPatchGW(root)+.5*hashLandGW(c,3)-.22);
    let tall=(.13+.3*hashLandGW(c,4)*hashLandGW(c,4)+.09*noiseLandGW(root*.31))*(1.-.75*smoothstep(8.,select(11.5,16.,tierGW()==0u),t));
    let breeze=swayLandGW(root,clock);
    let blades=select(5,4,sparse);let pieces=select(3,2,sparse);
    for(var k=0;k<blades;k++){
     let turn=6.2831853*hashLandGW(c,5+k);let out=vec2f(cos(turn),sin(turn));
     let span=tall*(.55+.45*hashLandGW(c,11+k));
     let lean=out*(.025+.17*hashLandGW(c,17+k))+breeze*span*2.4;
     let spread=(.015+.075*hashLandGW(c,29+k))*select(1.,2.2,sparse);
     let start=vec3f(root.x+out.x*spread,foot,root.y+out.y*spread);
     if length(flat_)>.25{
      let off=start.xz-e.xz;
      if abs(off.x*flat_.y-off.y*flat_.x)/length(flat_)>length(lean)+.02{continue;}}
     var low=start;
     for(var s=1;s<=pieces;s++){
      let h=f32(s)/f32(pieces);
      let high=start+vec3f(lean.x*h*h,span*h*(1.-.22*h*h*length(lean)/max(span,.05)),lean.y*h*h);
      let near=bladeSpanGW(e,r,low,high);
      low=high;
      if near.y<.08||near.y>reach+.03{continue;}
      let up=(f32(s-1)+near.z)/f32(pieces);
      let width=select(.0096,.019,sparse)*(1.-.82*up*up);
      let grain=pixel*near.y;
      let cover=saturate((width+.6*grain-near.x)/(1.2*grain))*min(1.,2.4*width/max(grain,1e-5));
      if cover<=0.{continue;}
      let green=mix(vec3f(.045,.092,.016),vec3f(.2,.3,.055),up);
      let straw=mix(vec3f(.13,.082,.028),vec3f(.66,.5,.2),up);
      let lay=normalize(vec3f(out.x*.8,.75,out.y*.8));
      let lit=(.42+.95*abs(dot(lay,sun)))*(.34+.66*smoothstep(0.,.75,up));
      let ink=mix(green,straw,dry)*(.8+.45*hashLandGW(c,23+k))*lit+mix(vec3f(.36,.42,.06),vec3f(.62,.4,.1),dry)*glow*up*up*.85;
      tint+=clear*cover*ink;clear*=1.-cover;}
    }
    }
   }
  }
  t=max(leave,t+.02);
 }
 return vec4f(tint,1.-clear);}
fn forestGW(p:vec2f,eyeX:f32)->f32{
 let z=p.y-duneLineB(p.x);
 let behind=max(smoothstep(17.,27.,z),smoothstep(25.,33.,abs(p.x-eyeX))*smoothstep(1.5,7.,z));
 if behind<=0.{return 0.;}
 return behind*smoothstep(.27,.5,.7*noiseLandGW(p/41.+vec2f(13.,4.))+.3*noiseLandGW(p/13.));}
fn leafNoiseGW(p:vec3f)->f32{
 let slab=floor(p.y);let f=p.y-slab;
 return mix(noiseLandGW(p.xz+slab*vec2f(37.3,11.7)),noiseLandGW(p.xz+(slab+1.)*vec2f(37.3,11.7)),f*f*(3.-2.*f));}
struct Crown{t:f32,normal:vec3f,height:f32,depth:f32,seed:f32,wood:f32}
fn lobeGW(o:vec3f,r:vec3f,centre:vec3f,size:vec3f,best:ptr<function,Crown>,pixel:f32,seed:f32,part:f32){
 let q=(o-centre)/size;let d=r/size;
 let a=dot(d,d);let b=dot(q,d);let inside=b*b-a*(dot(q,q)-1.4);
 if inside<=0.{return;}
 let apart=(dot(q,q)-b*b/a);
 var t=(-b-sqrt(max(0.,b*b-a*(dot(q,q)-1.))))/a;
 if t<=0.||t>=(*best).t{return;}
 let at=o+r*t;
 let foot=pixel*t;
 let leafy=1.-smoothstep(.16,.8,foot);
 let shell=sqrt(max(0.,apart));
 var ragged=0.;
 if leafy>0.{ragged=((leafNoiseGW(at*1.55)-.5)*1.25+(leafNoiseGW(at*4.3+vec3f(7.))-.5)*.6*(1.-smoothstep(.07,.3,foot)))*leafy;}
 if shell+ragged>.98{return;}
 if leafy>0.&&shell>.55&&leafNoiseGW(at*2.7+vec3f(3.,9.,1.))<.27*leafy{t+=min(size.x,size.y)*.55;}
 var n=(q+d*t)/size;n=normalize(n);
 *best=Crown(t,n,saturate(.5+.5*q.y+.5*d.y*t),1.-shell,seed+part*.13,0.);}
fn treeGW(c:vec2i,e:vec3f,r:vec3f,best:ptr<function,Crown>,pixel:f32,eyeX:f32){
 let centre=(vec2f(c)+.15+.7*vec2f(hashLandGW(c,31),hashLandGW(c,32)))*CROWN_CELL_GW;
 let toTree=centre-e.xz;let flat2=max(dot(r.xz,r.xz),1e-5);
 let near=dot(toTree,r.xz)/flat2;
 if near<12.{return;}
 let aside=length(toTree-r.xz*near);
 let radius=CROWN_CELL_GW*(.36+.3*hashLandGW(c,33));
 if aside>radius*1.55||near>(*best).t+radius||hashLandGW(c,34)>forestGW(centre,eyeX){return;}
 let tall=2.+4.6*hashLandGW(c,35)*hashLandGW(c,36)+1.7*noiseLandGW(centre/29.);
 let bend=alongGW(e,r,near).y-(e.y+r.y*near);
 let floorY=bed(centre)-bend;
 let rayY=e.y+r.y*near;
 if rayY-radius*1.6*abs(r.y)/sqrt(flat2)>floorY+tall*1.25{return;}
 let heart=vec3f(centre.x,floorY+tall*.64,centre.y);
 let size=vec3f(radius,tall*.42,radius);
 let seed=hashLandGW(c,37);
 lobeGW(e,r,heart,size,best,pixel,seed,0.);
 let turn=6.2831853*hashLandGW(c,38);
 let out=vec3f(cos(turn),0.,sin(turn))*radius*.72;
 lobeGW(e,r,heart+out-vec3f(0.,tall*.16,0.),size*.68,best,pixel,seed,1.);
 lobeGW(e,r,heart-out*.8+vec3f(0.,tall*.12,0.),size*.6,best,pixel,seed,2.);
 let under=vec3f(centre.x,floorY+tall*.14,centre.y);
 lobeGW(e,r,under,vec3f(radius*.9,tall*.24,radius*.9),best,pixel,seed,-1.);
 let wood=.11+.022*tall;
 let t=near-sqrt(max(0.,wood*wood-aside*aside)/flat2);
 let y=e.y+r.y*t;
 if aside<wood&&t<(*best).t&&y>floorY&&y<heart.y{
  let n=(e.xz+r.xz*t-centre)/wood;
  *best=Crown(t,normalize(vec3f(n.x,0.,n.y)),saturate((y-floorY)/tall),1.,seed,1.);}}
fn canopyGW(e:vec3f,r:vec3f,reach:f32,pixel:f32)->vec4f{
 var best=Crown(reach,vec3f(0.),0.,0.,0.,0.);
 var t=17.;var seen=vec2i(-100000);
 let flat_=length(r.xz);if flat_<.05{return vec4f(0.);}
 let steps=select(44,80,tierGW()==0u);
 for(var i=0;i<steps;i++){
  if t>min(best.t+CROWN_CELL_GW/flat_,reach+3.){break;}
  let at=alongGW(e,r,t);
  if at.y>27.&&r.y>0.{break;}
  if at.z<12.{if r.z<=0.{break;}t+=max(1.,(12.-at.z)/max(r.z,.05));continue;}
  let stride=CROWN_CELL_GW*(.66+t*.0032)/flat_;
  if at.y-reliefGW(at.xz)>14.{t+=stride;continue;}
  let base=vec2i(floor(at.xz/CROWN_CELL_GW-.5));
  if any(base!=seen){
   for(var k=0;k<4;k++){
    let c=base+vec2i(k&1,k>>1);
    if any(c<seen)||any(c>seen+1){treeGW(c,e,r,&best,pixel,e.x);}}
   seen=base;}
  t+=stride;}
 if best.t>=reach{return vec4f(0.);}
 let away=best.t;
 let q=alongGW(e,r,best.t);let foot=pixel*best.t;
 let sun=normalize(vec3f(.27,.46,-.93));
 let haze=.86*(1.-exp(-max(0.,best.t-40.)/390.));
 if best.wood>.5{
  let bark=vec3f(.13,.095,.062)*(.45+1.1*max(0.,dot(best.normal,sun)))*(.45+.75*best.height);
  return vec4f(mix(bark,horizonTintGW(r),haze),away);}
 let leafy=1.-smoothstep(.16,.8,foot);
 let level=clamp(log2(max(foot*420.,1.)),0.,9.);
 let frond=dot(textureSampleLevel(grassGroundGW,repeatSampler,(q.xz+q.y*vec2f(.71,-.64))*.43,level).rgb,vec3f(1.1,2.3,.6));
 let leaf=saturate(mix(.5,leafNoiseGW(q*3.4),leafy)*.7+(frond-.36)*1.2+.15);
 let jitter=vec3f(leafNoiseGW(q*2.1)-.5,0.,leafNoiseGW(q*2.1+vec3f(5.))-.5)*1.3*leafy;
 let normal=normalize(best.normal+jitter);
 let face=max(0.,dot(normal,sun));
 let seed=fract(best.seed);
 let hue=mix(mix(vec3f(.036,.094,.026),vec3f(.1,.165,.03),smoothstep(.3,.75,seed)),vec3f(.19,.17,.038),smoothstep(.84,.97,seed));
 let open=(.28+.72*smoothstep(.05,.85,best.height))*(.62+.38*smoothstep(.0,.55,leafNoiseGW(q*.9+vec3f(2.))));
 let grainy=mix(.5,leafNoiseGW(q*8.5+vec3f(11.)),1.-smoothstep(.04,.16,foot));
 var ink=hue*(.4+1.6*face+.3*max(0.,normal.y))*open*(.35+1.3*leaf)*(.45+1.1*grainy);
 ink+=vec3f(.26,.18,.035)*pow(max(0.,dot(r,normalize(vec3f(.187,.068,-1.)))),3.)*(1.-saturate(best.depth*1.6))*(.4+1.2*leaf);
 ink+=vec3f(.006,.014,.03)*(.5+.5*normal.y);
 return vec4f(mix(coverTintGW(ink),horizonTintGW(r),haze),away);}
fn solidGW(uv:vec2f)->f32{
 let extent=vec2i(textureDimensions(hitMapGW));
 let hit=textureLoad(hitMapGW,clamp(vec2i(uv*vec2f(extent)),vec2i(0),extent-1),0).x;
 let plant=textureSampleLevel(groveView,nearestSampler,uv,0.).w;
 let solid=select(360.,hit,hit>=0.);
 return select(solid,min(solid,plant),plant>.01&&plant<179.);}
fn coverHiddenGW()->bool{return controls[10].z>.5||coastView[1205434u].w<0.;}
fn traceCanopyGW(p:Pixel)->vec4f{
 if coverHiddenGW(){return vec4f(0.);}
 let e=eyeB();let r=viewRay(p.uv);let solid=solidGW(p.uv);
 if solid<19.||max(e.z,e.z+r.z*solid)<15.{return vec4f(0.);}
 return canopyGW(e,r,solid,1.04/max(1.,camera.resolution.y*CANOPY_SCALE_GW[min(tierGW(),2u)]));}
fn traceCoverGW(p:Pixel)->vec4f{
 if coverHiddenGW(){return vec4f(0.);}
 let e=eyeB();let r=viewRay(p.uv);
 let solid=solidGW(p.uv);
 let reach=min(solid+.04,select(12.,17.,tierGW()==0u));
 if max(e.z,e.z+r.z*reach)<15.||(r.y>.05&&solid>=360.){return vec4f(0.);}
 let pixel=1.04/max(1.,camera.resolution.y*COVER_SCALE_GW[min(tierGW(),2u)]);
 let grass=meadowGW(e,r,reach,pixel,controls[1].x);
 if grass.a<=0.{return vec4f(0.);}
 let spot=e.xz+r.xz*min(solid,reach);
 let col=coverTintGW(grass.rgb)*mix(vec3f(.34,.36,.42),vec3f(1.),shadeB(spot,controls[1].x));
 return vec4f(col*(1.-.24*dot(p.uv-.5,p.uv-.5)),grass.a);}
fn canopyOverGW(base:vec3f,uv:vec2f)->vec3f{
 let size=vec2i(textureDimensions(canopyView));
 let at=uv*vec2f(size)-.5;let low=vec2i(floor(at));let f=fract(at);
 var sum=vec3f(0.);var held=0.;var solid=-1.;
 for(var k=0;k<4;k++){
  let step_=vec2i(k&1,k>>1);
  let tap=textureLoad(canopyView,clamp(low+step_,vec2i(0),size-1),0);
  if tap.a<=0.{continue;}
  if solid<0.{solid=solidGW(uv);}
  if tap.a>solid+.6{continue;}
  let w=select(1.-f,f,step_==vec2i(1));
  sum+=tap.rgb*w.x*w.y;held+=w.x*w.y;}
 return base*(1.-held)+sum*(1.-.24*dot(uv-.5,uv-.5));}
fn coverOverGW(base:vec4f,uv:vec2f)->vec4f{
 let grass=textureSampleLevel(coverView,linearSampler,uv,0.);
 var col=base.rgb;
 if !coverHiddenGW(){col=canopyOverGW(col,uv);}
 return vec4f(col*(1.-grass.a)+grass.rgb,base.a);}
`

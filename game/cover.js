const COVER_SCALE=[.7,.5,.42],CANOPY_SCALE=[.6,.45,.38]
export const textures={forestAtlasGW:{source:'cdn/value.684dad05ee450e449c1cdedc7f178e035b38f7a2a51b70a6b121934fe49a00dc.webp',small:'cdn/value.d5a38db92738dcd0cf97ff15b803d795110e6370a8223931869127fee9576f02.webp',format:'rgba8unorm',levels:5,later:[0,128,128,0]},forestDepthGW:{source:'cdn/value.cd39dd7e6bf17ce36cf876df36a62f8213bbb3a77529c57229ec8c1fa8e93b55.webp',small:'cdn/value.59243599c8dd46ea0472d4dfba4658a81d0fb536c08461b85020be88e4c1be29.webp',format:'r8unorm',levels:5,later:[128,0,0,255]},coverView:{format:'rgba16float',size:1,scale:COVER_SCALE},canopyView:{format:'rgba16float',size:1,scale:CANOPY_SCALE}}

export const buffers={groundArgsGW:()=>32}

export const shader=`
var<storage,read_write> groundArgsGW:array<u32>;
fn groundGateGW(i:u32){
 if i!=0u{return;}
 let key=bitcast<vec2u>(groundOriginGW());
 let ready=coastView[cvGroveGW].z!=0.;
 let run=ready&&(groundArgsGW[5]!=1u||groundArgsGW[3]!=key.x||groundArgsGW[4]!=key.y);
 groundArgsGW[0]=select(0u,4096u,run);groundArgsGW[1]=1u;groundArgsGW[2]=1u;
 if run{groundArgsGW[3]=key.x;groundArgsGW[4]=key.y;groundArgsGW[5]=1u;}}
const COVER_SCALE_GW=array<f32,3>(${COVER_SCALE});
const CANOPY_SCALE_GW=array<f32,3>(${CANOPY_SCALE});
const BLADE_CELL_GW:f32=.21;
const CROWN_CELL_GW:f32=4.6;
const FOREST_BOX_GW=array<vec4f,8>(vec4f(0.5024,0.4172,0.6215,0.6686),vec4f(0.5049,0.4134,0.6191,0.6683),vec4f(0.5085,0.4173,0.6244,0.6737),vec4f(0.5032,0.4308,0.6344,0.6778),vec4f(0.526,0.3363,0.5572,0.6422),vec4f(0.5068,0.4155,0.6219,0.6711),vec4f(0.6788,0.7395,1.0031,1.0224),vec4f(0.6999,0.9052,1.1669,1.1615));
const FOREST_TOP_GW=array<f32,8>(1.0048,1.0098,1.0171,1.0064,1.0521,1.0136,1.3575,1.3998);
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
struct Crown{t:f32,shade:f32,lean:vec2f,height:f32,seed:f32}
fn forestViewGW(slot:u32,cell:vec2i,o:vec3f,d:vec3f,box:vec4f,lod:f32,inset:vec2f)->vec4f{
 let e=vec2f(cell)*(2./3.)-1.;let t=vec2f(e.x+e.y,e.x-e.y)*.5;
 let way=normalize(vec3f(t.x,max(0.,1.-abs(t.x)-abs(t.y)),t.y));
 let right=normalize(vec3f(way.z,0.,-way.x));let up=cross(way,right);
 let start=dot(o,way);let rate=min(dot(d,way),-.2*length(d));let block=vec2f(f32(slot%4u),f32(slot/4u))*4.+vec2f(cell);
 var at=o-d*(start/rate);var tile=vec2f(.5+.5*dot(at,right)/box.y,.5-.5*dot(at,up)/box.z);
 let deep=textureSampleLevel(forestDepthGW,linearSampler,(block+clamp(tile,inset,1.-inset))/vec2f(16.,8.),lod).r;
 at=o+d*(((deep*2.-1.)*box.w-start)/rate);tile=vec2f(.5+.5*dot(at,right)/box.y,.5-.5*dot(at,up)/box.z);
 if any(tile<vec2f(0.))||any(tile>vec2f(1.)){return vec4f(0.);}
 return textureSampleLevel(forestAtlasGW,linearSampler,(block+clamp(tile,inset,1.-inset))/vec2f(16.,8.),lod);}
fn forestImpostorGW(slot:u32,o:vec3f,d:vec3f,lod:f32)->vec4f{
 let box=FOREST_BOX_GW[slot];
 let toEye=vec3f(o.x,max(o.y,0.),o.z);let flatGW=toEye/(abs(toEye.x)+toEye.y+abs(toEye.z));
 let grid=(vec2f(flatGW.x+flatGW.z,flatGW.x-flatGW.z)*.5+.5)*3.;
 let base=clamp(floor(grid),vec2f(0.),vec2f(2.));let f=grid-base;let cell=vec2i(base);
 let over=f.x+f.y>1.;
 var weight=select(vec3f(1.-f.x-f.y,f.x,f.y),vec3f(f.x+f.y-1.,1.-f.x,1.-f.y),over);
 weight=max(weight-.1,vec3f(0.));weight/=weight.x+weight.y+weight.z;
 let corner=select(vec2i(0),vec2i(1),over);
 let inset=vec2f(.5,.5)*exp2(min(lod,3.))/(vec2f(textureDimensions(forestAtlasGW))/vec2f(16.,8.));
 var sum=vec4f(0.);
 for(var k=0;k<3;k++){
  if weight[k]<=0.{continue;}
  let step_=select(select(vec2i(0,1),vec2i(1,0),k==1),corner,k==0);
  let tap=forestViewGW(slot,cell+step_,o,d,box,lod,inset);
  sum+=vec4f(tap.rgb*tap.a,tap.a)*weight[k];}
 return vec4f(sum.rgb/max(sum.a,1e-4),sum.a);}
fn treeGW(c:vec2i,e:vec3f,r:vec3f,best:ptr<function,Crown>,pixel:f32,eyeX:f32){
 let centre=(vec2f(c)+.15+.7*vec2f(hashLandGW(c,31),hashLandGW(c,32)))*CROWN_CELL_GW;
 let toTree=centre-e.xz;let flat2=max(dot(r.xz,r.xz),1e-5);
 let near=dot(toTree,r.xz)/flat2;
 if near*sqrt(flat2)<20.||near>=(*best).t{return;}
 let across=(r.x*toTree.y-r.z*toTree.x)/sqrt(flat2);
 if abs(across)>=2.6{return;}
 let tall=2.5+5.*hashLandGW(c,35)*hashLandGW(c,36)+1.7*hashLandGW(c,40);
 let wide=min(5.2,tall*(.68+.22*hashLandGW(c,33)));
 if abs(across)>=wide*.62||hashLandGW(c,34)>forestGW(centre,eyeX){return;}
 let bend=alongGW(e,r,near).y-(e.y+r.y*near);
 let foot=bed(centre)-bend-.15;
 let up=(e.y+r.y*near-foot)/tall;
 if up<=0.||up>=1.{return;}
 let kind=hashLandGW(c,38);
 let slot=select(u32(kind*7.3),6u+u32(kind*31.)%2u,kind>.82);
 let box=FOREST_BOX_GW[slot];let low=2.*box.x-FOREST_TOP_GW[slot];
 let tallScale=tall/(FOREST_TOP_GW[slot]-low);let wideScale=.66*wide/box.y;
 let turn=6.2831853*hashLandGW(c,39);let spin=vec2f(cos(turn),sin(turn));
 let from_=vec2f(-toTree.x,-toTree.y);
 let o=vec3f(dot(from_,spin)/wideScale,(e.y+bend-foot)/tallScale+low-box.x,dot(from_,vec2f(-spin.y,spin.x))/wideScale);
 let d=vec3f(dot(r.xz,spin)/wideScale,r.y/tallScale,dot(r.xz,vec2f(-spin.y,spin.x))/wideScale);
 let texels=f32(textureDimensions(forestAtlasGW).x)/16.;
 let lod=max(0.,log2(pixel*near*texels/(2.*box.y*wideScale))-.5);
 let tap=forestImpostorGW(slot,o,d,lod);
 let bole=select(array<f32,8>(.3,.45,.16,.52,.22,.07,.84,.84)[slot],.0,tall<3.5&&slot<6u);
 let stem=up<bole&&abs(across)<max(.014*tall,.55*pixel*near);
 if !stem&&tap.a<.4{return;}
 let local=vec2f(tap.g*2.-1.,tap.b*2.-1.);
 var lean=vec2f(local.x*spin.x-local.y*spin.y,local.x*spin.y+local.y*spin.x);
 if stem{lean=-normalize(r.xz);}
 *best=Crown(near,select(tap.r,min(tap.r,.1),stem),lean,up,hashLandGW(c,37));}
fn canopyGW(e:vec3f,r:vec3f,reach:f32,pixel:f32)->vec4f{
 var best=Crown(reach,0.,vec2f(0.),0.,0.);
 var t=17.;var seen=vec2i(-100000);
 let flat_=length(r.xz);if flat_<.05{return vec4f(0.);}
 let steps=select(select(44,34,tierGW()>1u),80,tierGW()==0u);
 for(var i=0;i<steps;i++){
  if t>min(best.t+CROWN_CELL_GW/flat_,reach+3.){break;}
  let at=alongGW(e,r,t);
  if at.y>27.&&r.y>0.{break;}
  if at.z<12.{if r.z<=0.{break;}t+=max(1.,(12.-at.z)/max(r.z,.05));continue;}
  let stride=CROWN_CELL_GW*(.66+t*.0032)/flat_;
  if at.y>14.&&at.y-reliefGW(at.xz)>14.{t+=stride;continue;}
  let base=vec2i(floor(at.xz/CROWN_CELL_GW-.5));
  if any(base!=seen){
   for(var k=0;k<4;k++){
    let c=base+vec2i(k&1,k>>1);
    if any(c<seen)||any(c>seen+1){treeGW(c,e,r,&best,pixel,e.x);}}
   seen=base;}
  t+=stride;}
 if best.t>=reach{return vec4f(0.);}
 let away=best.t;
 let sun=normalize(vec3f(.27,.46,-.93));
 let haze=.86*(1.-exp(-max(0.,best.t-40.)/390.));
 let normal=normalize(vec3f(best.lean.x,sqrt(max(0.,1.-dot(best.lean,best.lean))),best.lean.y));
 let face=max(0.,dot(normal,sun));
 if best.shade<.2{
  let bark=vec3f(.16,.12,.08)*(.45+1.1*face)*(.35+5.*best.shade);
  return vec4f(mix(coverTintGW(bark),horizonTintGW(r),haze),away);}
 let seed=best.seed;
 let hue=mix(mix(vec3f(.036,.094,.026),vec3f(.1,.165,.03),smoothstep(.3,.75,seed)),vec3f(.19,.17,.038),smoothstep(.84,.97,seed));
 let glint=pow(max(0.,dot(r,normalize(vec3f(.187,.068,-1.)))),3.);
 var ink=hue*(.45+1.5*face+.35*max(0.,normal.y))*max(.1,2.1*best.shade-.55)*(.7+.45*best.height);
 ink+=vec3f(.26,.18,.035)*glint*best.shade*(1.-face)*.7;
 ink+=vec3f(.006,.014,.03)*(.5+.5*normal.y);
 return vec4f(mix(coverTintGW(ink),horizonTintGW(r),haze),away);}
fn solidGW(uv:vec2f)->f32{
 let extent=vec2i(textureDimensions(hitMapGW));
 let hit=textureLoad(hitMapGW,clamp(vec2i(uv*vec2f(extent)),vec2i(0),extent-1),0).x;
 let plant=textureSampleLevel(groveView,nearestSampler,uv,0.).w;
 let solid=select(360.,hit,hit>0.);
 return select(solid,min(solid,plant),plant>.01&&plant<179.);}
fn coverHiddenGW()->bool{return controls[10].z>.5||coastView[cvEyeGW].w<0.;}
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
fn pocketCanopyGW(p:Pixel)->vec4f{
 if coastView[cvEyeGW].w<0.{return vec4f(0.);}
 let e=eyeB();let r=viewRay(p.uv);
 let ground=textureSampleLevel(phoneDistanceGW,nearestSampler,p.uv,0.).x;
 let plant=textureSampleLevel(groveView,nearestSampler,p.uv,0.).w;
 var solid=select(360.,ground,ground>0.);if plant>.01&&plant<179.{solid=min(solid,plant);}
 if solid<19.||max(e.z,e.z+r.z*solid)<15.{return vec4f(0.);}
 return canopyGW(e,r,solid,1.04/max(1.,camera.resolution.y*CANOPY_SCALE_GW[min(tierGW(),2u)]));}
fn canopyOverGW(base:vec3f,uv:vec2f,solid:f32)->vec3f{
 let crown=canopyTapGW(uv,solid);return base*(1.-crown.a)+crown.rgb;}
fn canopyTapGW(uv:vec2f,solid:f32)->vec4f{
 let size=vec2i(textureDimensions(canopyView));
 let at=uv*vec2f(size)-.5;let low=vec2i(floor(at));let f=fract(at);
 var sum=vec3f(0.);var held=0.;
 for(var k=0;k<4;k++){
  let step_=vec2i(k&1,k>>1);
  let tap=textureLoad(canopyView,clamp(low+step_,vec2i(0),size-1),0);
  if tap.a<=0.{continue;}
  if tap.a>solid+.6{continue;}
  let w=select(1.-f,f,step_==vec2i(1));
  sum+=tap.rgb*w.x*w.y;held+=w.x*w.y;}
 return vec4f(sum*(1.-.24*dot(uv-.5,uv-.5)),held);}
fn coveredSceneGW(p:Pixel)->vec4f{
 let grass=textureSampleLevel(coverView,linearSampler,p.uv,0.);
 var crown=vec4f(0.);if !coverHiddenGW(){crown=canopyTapGW(p.uv,solidGW(p.uv));}
 var base=vec4f(0.,0.,0.,1.);if (1.-crown.a)*(1.-grass.a)>.012{base=beachSceneGW(p);}
 return vec4f((base.rgb*(1.-crown.a)+crown.rgb)*(1.-grass.a)+grass.rgb,base.a);}
`

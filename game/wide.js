import {ripplePicture,foamPicture} from './paint.js'

const COLUMNS=384,ROWS=448,MAP=512,CURL=256
const GRID_INDICES=COLUMNS*ROWS*6

function meshIndices(){
 const out=new Uint32Array(GRID_INDICES),stride=COLUMNS+1
 let n=0
 for(let row=0;row<ROWS;row++)for(let column=0;column<COLUMNS;column++){
  const a=row*stride+column,b=a+stride
  out.set([a,b,a+1,a+1,b,b+1],n);n+=6
 }
 return out
}

export const buffers={
 meshGW:()=>(COLUMNS+1)*(ROWS+1)*16,
 meshRowGW:()=>(COLUMNS+1)*(ROWS+1)*4,
 meshBendGW:()=>(COLUMNS+1)*(ROWS+1)*16,
 curlLevelGW:()=>CURL*CURL*16,
 curlRawGW:()=>CURL*CURL*16,
 curlWideGW:()=>CURL*CURL*16,
 curlGW:()=>CURL*CURL*16,
 meshIndexGW:meshIndices(),
 meshArgsGW:new Uint32Array([GRID_INDICES,1,0,0,0]),
 groundMapGW:()=>MAP*MAP*16,
 foamCarryGW:()=>18432*16
}

export const textures={
 hitMapGW:{size:1,format:'rgba32float'},
 meshDepthGW:{size:1,format:'depth32float'},
 rippleTileGW:{paint:ripplePicture,extent:[256,256],format:'rgba8unorm'},
 foamTileGW:{paint:foamPicture,extent:[512,512],format:'rgba8unorm'}
}

export const options={curl:{shader:`
fn curlOnGW()->bool{return true;}
`}}

export const shader=`
var<storage,read_write> meshGW:array<vec4f>;
var<storage,read_write> foamCarryGW:array<vec4f>;
var<storage,read_write> groundMapGW:array<vec4u>;
var<storage,read_write> meshRowGW:array<f32>;
var<storage,read_write> meshBendGW:array<vec4f>;
var<storage,read_write> curlLevelGW:array<vec4f>;
var<storage,read_write> curlRawGW:array<vec4f>;
var<storage,read_write> curlWideGW:array<vec4f>;
var<storage,read_write> curlGW:array<vec4f>;

fn curlOnGW()->bool{return false;}
fn curlTickGW()->f32{return min(.0372,select(controls[7].z,1./30.,controls[10].x>0.));}
fn curlFirstGW()->vec2i{return vec2i(floor((gridB()-16.)*8.));}
fn curlSlotGW(c:vec2i)->u32{let s=((c%256)+256)%256;return u32(s.x+256*s.y);}
fn curlCellGW(i:u32)->vec2i{let first=curlFirstGW();let s=vec2i(i32(i%256u),i32(i/256u));return first+(((s-first)%256)+256)%256;}
fn curlTagGW(c:vec2i)->f32{let k=vec2i(floor(vec2f(c)/256.));return f32(k.x*4096+k.y);}
fn curlInsideGW(c:vec2i)->bool{let d=c-curlFirstGW();return all(d>=vec2i(0))&&all(d<vec2i(256));}
fn curlSeaGW(p:vec2f)->f32{
 let u=clamp((p-gridB()+16.)*12.-.5,vec2f(0.),vec2f(382.9));let j=vec2i(floor(u));let f=fract(u);
 let a=cvSurfGW+idx(j);
 return mix(mix(coastView[a].x,coastView[a+1u].x,f.x),mix(coastView[a+384u].x,coastView[a+385u].x,f.x),f.y);}

fn curlLevelPassGW(i:u32){
 if !curlOnGW(){return;}
 let c=curlCellGW(i);let p=(vec2f(c)+.5)/8.;
 let level=.2*curlSeaGW(p)+.15*(curlSeaGW(p+vec2f(.18,0.))+curlSeaGW(p-vec2f(.18,0.))+curlSeaGW(p+vec2f(0.,.1))+curlSeaGW(p-vec2f(0.,.1)))+.1*(curlSeaGW(p+vec2f(.4,0.))+curlSeaGW(p-vec2f(.4,0.)));
 let held=curlLevelGW[i];let tag=curlTagGW(c);
 var rise=0.;var smoothed=level;
 if held.z==tag&&held.w>0.{
  rise=mix(held.y,(level-held.x)/max(.001,curlTickGW()),.2);
  smoothed=mix(held.x,level,.7);}
 curlLevelGW[i]=vec4f(smoothed,rise,tag,1.);}

fn curlHeldGW(c:vec2i,other:f32)->f32{
 if !curlInsideGW(c){return other;}let v=curlLevelGW[curlSlotGW(c)];return select(other,v.x,v.z==curlTagGW(c));}

fn curlRawPassGW(i:u32){
 if !curlOnGW(){return;}
 let c=curlCellGW(i);let own=curlLevelGW[i];let h=own.x;
 let g=vec2f(curlHeldGW(c+vec2i(2,0),h)-curlHeldGW(c-vec2i(2,0),h),curlHeldGW(c+vec2i(0,2),h)-curlHeldGW(c-vec2i(0,2),h))*2.;
 let steep=length(g);let face=-g/max(.001,steep);
 var power=smoothstep(.16,.8,steep)*smoothstep(.15,.7,face.y)*smoothstep(.04,.35,own.y);
 if power<=0.{curlRawGW[i]=vec4f(0.);return;}
 var low=h;var high=h;
 for(var k=1;k<=4;k++){
  let along=face*f32(k)*3.;
  low=min(low,curlHeldGW(c+vec2i(round(along)),h));
  high=max(high,curlHeldGW(c-vec2i(round(along*.75)),h));}
 power*=smoothstep(.16,.5,high-low);
 curlRawGW[i]=vec4f(0.,power,low*power,high*power);}

fn curlWidePassGW(i:u32){
 if !curlOnGW(){return;}
 let c=curlCellGW(i);var sum=vec4f(0.);
 for(var k=-12;k<=12;k++){
  let at=c+vec2i(k*4,0);if !curlInsideGW(at){continue;}
  sum+=(1.-smoothstep(0.,1.,abs(f32(k))/13.))*curlRawGW[curlSlotGW(at)];}
 curlWideGW[i]=sum/13.;}

fn curlSettlePassGW(i:u32){
 if !curlOnGW(){return;}
 let c=curlCellGW(i);let tag=curlTagGW(c);var sum=vec4f(0.);
 for(var k=-3;k<=3;k++){
  let at=c+vec2i(0,k);if !curlInsideGW(at){continue;}
  sum+=(4.-abs(f32(k)))*curlWideGW[curlSlotGW(at)];}
 sum/=16.;
 let p=(vec2f(c)+.5)/8.;let off=abs(p-gridB());
 sum*=(1.-smoothstep(11.,15.,off.x))*(1.-smoothstep(12.,15.5,off.y));
 let tick=curlTickGW();
 let pace=3.3*tick*8.;
 var before=vec4f(0.);
 for(var side=-2;side<=2;side++){
  let from_=p*8.-.5+vec2f(f32(side*3),-pace);let base=vec2i(floor(from_));let f=fract(from_);
  let part=(3.-abs(f32(side)))/9.;
  for(var k=0;k<4;k++){
   let at=base+vec2i(k&1,k>>1);
   if curlInsideGW(at)&&curlLevelGW[curlSlotGW(at)].z==curlTagGW(at){before+=part*select(1.-f.x,f.x,(k&1)==1)*select(1.-f.y,f.y,(k>>1)==1)*curlGW[curlSlotGW(at)];}}}
 let rate=select(4.,9.,sum.y>before.y);
 var next=mix(before,sum,1.-exp(-tick*rate));
 let drive=smoothstep(.03,.22,sum.y);
 next.x=clamp(before.x+tick*(1.7*drive-1.1*(1.-drive)),0.,1.);
 if controls[3].w>0.||next.y<.002{next=vec4f(0.);}
 curlRawGW[i]=next;}
fn curlKeepPassGW(i:u32){curlGW[i]=curlRawGW[i];}

fn curlAtGW(p:vec2f)->vec4f{
 let u=p*8.-.5;let j=vec2i(floor(u+.5));let f=u-vec2f(j);
 let wx=vec3f(.5*(.5-f.x)*(.5-f.x),.75-f.x*f.x,.5*(.5+f.x)*(.5+f.x));
 let wy=vec3f(.5*(.5-f.y)*(.5-f.y),.75-f.y*f.y,.5*(.5+f.y)*(.5+f.y));
 var sum=vec4f(0.);
 for(var k=0;k<9;k++){
  let at=j+vec2i(k%3-1,k/3-1);if !curlInsideGW(at){continue;}
  sum+=wx[k%3]*wy[k/3]*curlGW[curlSlotGW(at)];}
 return sum;}

fn curlLevelAtGW(p:vec2f)->f32{
 let u=p*8.-.5;let j=vec2i(floor(u+.5));let f=u-vec2f(j);
 let wx=vec3f(.5*(.5-f.x)*(.5-f.x),.75-f.x*f.x,.5*(.5+f.x)*(.5+f.x));
 let wy=vec3f(.5*(.5-f.y)*(.5-f.y),.75-f.y*f.y,.5*(.5+f.y)*(.5+f.y));
 let own=curlSeaGW(p);var sum=0.;
 for(var k=0;k<9;k++){sum+=wx[k%3]*wy[k/3]*curlHeldGW(j+vec2i(k%3-1,k/3-1),own);}
 return sum;}

struct BendGW{shift:vec3f,amount:f32}
fn curlBendGW(p:vec2f)->BendGW{
 let field=curlAtGW(p+vec2f(0.,.32));
 if field.y<.004||field.x<=0.{return BendGW(vec3f(0.),0.);}
 let trough=field.z/field.y;let tall=max(.05,field.w/field.y-trough);
 let level=.24*curlLevelAtGW(p)+.22*(curlLevelAtGW(p-vec2f(.5,0.))+curlLevelAtGW(p+vec2f(.5,0.)))+.16*(curlLevelAtGW(p-vec2f(1.1,0.))+curlLevelAtGW(p+vec2f(1.1,0.)));
 let rise=saturate(((level-trough)/tall-.15)/.85);
 let k=smoothstep(.01,.3,field.y)*rise*rise*(2.-rise)*rise;
 let reach=min(1.5,1.7*tall)*smoothstep(0.,.7,field.x);
 let fall=min(.3,.25*tall)*smoothstep(.3,1.,field.x);
 let evened=k*smoothstep(.7,1.,rise)*clamp(trough+tall-curlSeaGW(p),-.2,.1);
 return BendGW(vec3f(0.,evened-fall*k*k,reach*k),k*field.x);}

fn curlPullGW(p:vec2f)->f32{
 let field=curlAtGW(p+vec2f(0.,.32));
 return smoothstep(.004,.25,field.y)*field.x;}
fn curlWarpGW(p:vec2f)->f32{
 let ahead=curlPullGW(p-vec2f(0.,.6))+curlPullGW(p-vec2f(0.,1.3))+.6*curlPullGW(p-vec2f(0.,2.1));
 let behind=curlPullGW(p+vec2f(0.,.9))+curlPullGW(p+vec2f(0.,1.8))+curlPullGW(p+vec2f(0.,2.8));
 return .15*behind-.29*ahead;}

struct CurlSpotGW{at:vec2f,normal:vec3f,level:f32}
fn curlSpotGW(q:vec2f,drag:f32)->CurlSpotGW{
 let at=q-vec2f(0.,drag);
 let e=.07;
 let slope=surfaceSlopeGW(at);
 let acrossX=vec3f(2.*e,2.*e*slope.x,0.);
 let acrossZ=vec3f(0.,2.*e*slope.y,2.*e)+curlBendGW(at+vec2f(0.,e)).shift-curlBendGW(at-vec2f(0.,e)).shift;
 return CurlSpotGW(at,normalize(cross(acrossZ,acrossX)+vec3f(0.,1e-6,0.)),curlLevelAtGW(at));}

fn meshSpanGW()->f32{
 let a=controls[9];let reach=vec2f(.52*controls[0].w,.52);
 if abs(a.z)>.001&&a.w<=abs(a.z)*reach.y{return 3.14159265;}
 let ahead=a.w-reach.y*abs(a.z);
 return min(3.14159265,ceil((atan2(reach.x,ahead)+.3)/.05)*.05);}
fn meshReachGW(row:f32)->f32{return 1.5*(exp(row*.0149236)-1.)+.02;}
fn meshWayGW(column:u32)->vec2f{
 let span=meshSpanGW();let stride=2.*span/384.;
 let turn=atan2(controls[9].x,controls[9].y);
 let angle=(round(turn/stride)+f32(column)-192.)*stride;
 return vec2f(sin(angle),-cos(angle));}
fn meshRowPassGW(column:u32){
 let eye=eyeB().xz;let way=meshWayGW(column);
 var total:array<f32,113>;total[0]=0.;
 for(var n=1u;n<113u;n++){
  let p=eye+way*meshReachGW(f32(n)*4.-2.);
  let c=vec2i(floor((p+vec2f(0.,.32))*8.));
  var busy=0.;
  if curlInsideGW(c){let v=curlGW[curlSlotGW(c)];busy=smoothstep(.004,.12,v.y)*smoothstep(0.,.35,v.x);}
  total[n]=total[n-1u]+1.+4.*busy;}
 var at=1u;
 for(var row=0u;row<449u;row++){
  let goal=total[112]*f32(row)/448.;
  while at<112u&&total[at]<goal{at++;}
  meshRowGW[row*385u+column]=4.*(f32(at)-1.+saturate((goal-total[at-1u])/max(.001,total[at]-total[at-1u])));}}
fn meshVertexGW(i:u32){
 let column=i%385u;
 let eye=eyeB();
 let way=meshWayGW(column);
 let reach=meshReachGW(meshRowGW[i]);
 let p=eye.xz+way*reach;
 let height=highB(p);
 var slope=vec2f(0.);
 if coastBlendB(p)>0.{
  let step_=.08+.012*reach;
  slope=(vec2f(highB(p+vec2f(step_,0.)),highB(p+vec2f(0.,step_)))-height)/step_;}
 let bend=curlBendGW(p);
 meshGW[i]=vec4f(vec3f(p.x,height,p.y)+bend.shift,bitcast<f32>(pack2x16snorm(clamp(slope*.25,vec2f(-1.),vec2f(1.)))));
 meshBendGW[i]=vec4f(bend.shift.yz,curlWarpGW(p),0.);}

struct MeshSpotGW{@builtin(position) at:vec4f,@location(0) rel:vec3f,@location(1) slope:vec2f,@location(2) flow:vec2f}
@vertex fn meshVertGW(@builtin(vertex_index) n:u32)->MeshSpotGW{
 let v=meshGW[n];
 let eye=eyeB();let axes=controls[9];
 var at=v.xyz-eye;
 at.y-=alongGW(vec3f(0.),vec3f(1.,0.,0.),length(at.xz)).y;
 let ahead=vec3f(axes.x*axes.w,-axes.z,-axes.y*axes.w);let right=vec3f(axes.y,0.,axes.x);let up=vec3f(axes.x*axes.z,axes.w,-axes.y*axes.z);
 let lens=vec2f(controls[0].w,1.)*.52;
 return MeshSpotGW(vec4f(vec2f(dot(at,right),dot(at,up))/lens,.02,dot(at,ahead)),at,unpack2x16snorm(bitcast<u32>(v.w))*4.,meshBendGW[n].yz);}
@fragment fn meshFragGW(spot:MeshSpotGW)->@location(0) vec4f{
 return vec4f(length(spot.rel),spot.slope,floor(spot.flow.x*500.)+clamp(spot.flow.y*.25+.5,.001,.999));}

fn groundOriginGW()->vec2i{return vec2i(round(controls[2].xy/4.))*32-vec2i(256);}
fn groundTagGW(cell:vec2i)->u32{return pack2x16snorm(vec2f(cell)/32767.)^0x5a5a0000u;}
fn groundBakeGW(i:u32){
 if coastView[cvGroveGW].z==0.{return;}
 let origin=groundOriginGW();let slot=vec2i(i32(i%512u),i32(i/512u));
 let cell=origin+(((slot-origin)%512)+512)%512;
 let tag=groundTagGW(cell);
 if groundMapGW[i].z==tag{return;}
 let p=(vec2f(cell)+.5)/8.;
 let dune=smoothstep(1.,12.,p.y-duneLineB(p.x)+cloudB(p)*3.);
 let shade=shadeB(p,0.);
 let ridge=cloudB(p*vec2f(.8,3.)+.48*sin(p*2.));
 let area=smoothstep(.36,.72,cloudB(p*.41));
 let bend=cloudB(p*.94);
 groundMapGW[i]=vec4u(pack4x8unorm(vec4f(shade,ridge,area,bend)),pack4x8unorm(vec4f(dune,0.,0.,0.)),tag,0u);}
struct GroundGW{shade:f32,ridge:f32,area:f32,bend:f32,dune:f32}
fn groundAtGW(p:vec2f)->GroundGW{
 let u=p*8.-.5;let base=vec2i(floor(u));let f=fract(u);
 var near=vec4f(0.);var dune=0.;
 for(var k=0;k<4;k++){
  let cell=base+vec2i(k&1,k>>1);let slot=((cell%512)+512)%512;
  let held=groundMapGW[slot.x+512*slot.y];
  let weight=select(1.-f.x,f.x,(k&1)==1)*select(1.-f.y,f.y,(k>>1)==1);
  var value=vec4f(1.,.5,.35,.5);var far=.8;
  if held.z==groundTagGW(cell){value=unpack4x8unorm(held.x);far=unpack4x8unorm(held.y).x;}
  near+=value*weight;dune+=far*weight;}
 return GroundGW(near.x,near.y,near.z,near.w,dune);}

fn surfaceSlopeGW(p:vec2f)->vec2f{
 let uv=(p-gridB()+16.)*12.;let j=vec2i(floor(uv));let f=fract(uv);
 let a=.5*(1.-f)*(1.-f);let c=.5*f*f;let m=1.-a-c;
 let da=f-1.;let dc=f;let dm=-da-dc;
 let ix=cvSurfGW+idx(clamp(j,vec2i(1),vec2i(382)));
 let top=vec3f(coastView[ix-385u].x,coastView[ix-384u].x,coastView[ix-383u].x);
 let mid=vec3f(coastView[ix-1u].x,coastView[ix].x,coastView[ix+1u].x);
 let low=vec3f(coastView[ix+383u].x,coastView[ix+384u].x,coastView[ix+385u].x);
 let wx=vec3f(a.x,m.x,c.x);let dx=vec3f(da.x,dm.x,dc.x);
 let wz=vec3f(a.y,m.y,c.y);let dz=vec3f(da.y,dm.y,dc.y);
 return 12.*vec2f(dot(wz,vec3f(dot(top,dx),dot(mid,dx),dot(low,dx))),dot(dz,vec3f(dot(top,wx),dot(mid,wx),dot(low,wx))));}

fn rippleTapGW(uv:vec2f,texels:f32)->vec2f{
 return textureSampleLevel(rippleTileGW,repeatSampler,uv,max(0.,log2(texels))).xy*2.-1.;}
fn windRippleGW(p:vec2f,t:f32,foot:f32,depth:f32)->vec2f{
 let u=p/CARRY_STEP_GW;let c=vec2i(floor(u));let f=smoothstep(vec2f(0.),vec2f(1.),fract(u));
 var power=0.;var fine=vec2f(0.);var chop=vec2f(0.);
 for(var k=0;k<4;k++){
  let o=vec2i(k&1,k>>1);let side=select(1.-f,f,o==vec2i(1));let share=side.x*side.y;
  if share<=.001{continue;}
  let at=p-foamCarryGW[9216u+carrySlotGW(c+o)].xy;let turned=mat2x2f(.8,.6,-.6,.8)*at;
  power+=share*share;
  fine+=share*(rippleTapGW(at*1.37+t*vec2f(-.0208333,-.0659722),foot*351.)+rippleTapGW(turned*.93+t*vec2f(.03125,-.0347222),foot*238.));
  chop+=share*(rippleTapGW(turned*.31+t*vec2f(.0069444,-.0173611),foot*79.)+rippleTapGW(at.yx*.097+t*vec2f(-.0034722,-.0027778),foot*25.));}
 return (fine*.23*smoothstep(.003,.08,depth)+chop*.27*smoothstep(.12,.6,depth))*inverseSqrt(power);}

fn foamTapGW(p:vec2f,footprint:f32)->vec3f{
 return textureSampleLevel(foamTileGW,repeatSampler,p,max(0.,log2(footprint))).xyz;}
struct FoamGW{field:f32,lit:f32,bubble:f32}
fn swirlGW(p:vec2f,scale:f32)->vec2f{
 let a=mat2x2f(.8,.6,-.6,.8)*p*scale;let b=mat2x2f(.28,.96,-.96,.28)*p*scale*2.9;
 return vec2f(foamNoise(a)-.5,foamNoise(a+vec2f(37.2,11.7))-.5)+.42*vec2f(foamNoise(b)-.5,foamNoise(b+vec2f(5.3,71.1))-.5);}
fn foamLayGW(m:vec2f,footprint:f32)->FoamGW{
 let bent=m+swirlGW(m,1.15)*.22+swirlGW(m,4.7)*.022;
 let broad=foamTapGW(bent*.29,footprint*149.);
 let turned=mat2x2f(.8,.6,-.6,.8)*bent;
 let small=foamTapGW(turned*.83,footprint*425.);
 let lit=foamTapGW((bent+vec2f(.012,-.04))*.29,footprint*149.);
 let fine=foamTapGW(mat2x2f(.6,-.8,.8,.6)*bent*2.27,footprint*1160.);
 let patchy=.7*(cloudB(mat2x2f(.96,.28,-.28,.96)*bent*.93)-.5)+.75*(cloudB(mat2x2f(.6,.8,-.8,.6)*bent*.37+19.)-.5);
 let lace=(mix(broad.x,small.x,.42)-.5)*1.2+(fine.z-.5)*.3+.5;
 return FoamGW(lace+patchy,lit.x-broad.x,mix(small.y,fine.y,.5));}
const CARRY_STEP_GW=1.1;
fn carrySlotGW(node:vec2i)->u32{let s=((node%96)+96)%96;return u32(s.x+96*s.y);}
fn carryTagGW(node:vec2i)->f32{let k=vec2i(floor(vec2f(node)/96.));return f32(k.x*4096+k.y);}
fn carryFoamGW(i:u32){
 let first=vec2i(floor(controls[2].xy/CARRY_STEP_GW))-48;
 let slot=vec2i(i32(i%96u),i32(i/96u));
 let node=first+(((slot-first)%96)+96)%96;
 let held=foamCarryGW[i];let tag=carryTagGW(node);let t=controls[1].x;
 var offset=held.xy;var passed=clamp(t-held.z,0.,.05);
 if held.w!=tag{offset=fract(vec2f(node)*vec2f(.618034,.754878))*11.;passed=0.;}
 var sum=vec2f(0.);var total=0.;var deep=0.;var stream=vec2f(0.);var wet=0.;
 for(var k=0;k<25;k++){
  let at=(vec2f(node)+(vec2f(f32(k%5),f32(k/5))-2.)*.3)*CARRY_STEP_GW;
  let j=vec2i(floor((at-gridB()+16.)*12.));if any(j<vec2i(0))||any(j>=vec2i(384)){continue;}
  let n=idx(j);if shore[n].y<=.003{continue;}
  stream+=alignedfizz[294912u+n].yz;wet+=1.;
  let gas=foamNowGW(n);let drive=fdGW(n);
  let weight=.00002+gas.y+gas.z;
  sum+=weight*mix(drive.xy,drive.zw,gas.z/max(.00001,gas.y+gas.z));deep+=weight*shore[n].y;total+=weight;}
 if total>0.{let drift=sum/total;offset+=drift*min(1.,mix(6.,.3,smoothstep(.08,.3,deep/total))/max(.001,length(drift)))*passed;}
 foamCarryGW[i]=vec4f(offset,t,tag);
 let before=foamCarryGW[9216u+i];
 var carried=before.xy;var since=clamp(t-before.z,0.,.05);
 if before.w!=tag{carried=fract(vec2f(node)*vec2f(.754878,.569840))*9.;since=0.;}
 if wet>0.{let flow=stream/wet;carried+=flow*min(1.,2.5/max(.001,length(flow)))*since;}
 foamCarryGW[9216u+i]=vec4f(carried,t,tag);}
fn foamMaterialGW(p:vec2f,shift:vec2f,footprint:f32)->FoamGW{
 let u=p/CARRY_STEP_GW;let c=vec2i(floor(u));let f=smoothstep(vec2f(0.),vec2f(1.),fract(u));
 var power=0.;var sum=FoamGW(0.,0.,0.);
 for(var k=0;k<4;k++){
  let o=vec2i(k&1,k>>1);let side=select(1.-f,f,o==vec2i(1));let share=side.x*side.y;
  if share<=.001{continue;}
  let one=foamLayGW(p-foamCarryGW[carrySlotGW(c+o)].xy+shift,footprint);
  power+=share*share;sum.field+=share*(one.field-.5);sum.lit+=share*one.lit;sum.bubble+=share*one.bubble;}
 return FoamGW(.5+sum.field*inverseSqrt(power),sum.lit,sum.bubble);}

fn waterBodyGW(q:vec3f,r:vec3f,n:vec3f,depth:f32,l:f32,foam:f32,roller:f32,eye:vec3f,floorY:f32)->vec3f{
 let ray=refract(r,n,.751);let down=max(.29,-ray.y);var len=min(4.,depth/down);
 if l<18.{let bedY=terrainB(q.xz+ray.xz*len).x;len=mix(clamp((q.y-bedY)/down,len*.4,len*1.6),len,smoothstep(13.,18.,l));}
 let tint=mix(vec3f(.008,.29,.263),vec3f(.004,.056,.133),smoothstep(.29,2.,depth));
 let sigma=vec3f(3.9,1.72,1.52)+vec3f(foam*1.8);
 let steps=select(2.,5.,l<17.);let absorb=exp(-sigma*len/steps);let through=exp(-sigma*len);
 let back=.58*smoothstep(.36,.99,-r.z)*smoothstep(.08,.68,depth)*roller;
 let fall=-max(0.,-ray.y)*2.25*len/steps;
 let ambient=.58*tint;
 let beams=.55*tint+vec3f(.055,.35,.215)*back+vec3f(.17,.23,.21)*foam;
 let lit=exp(fall);
 let scatter=ambient*(1.-through)+beams*(1.-absorb)*.96*exp(.5*fall)*(1.-through*exp(fall*steps))/max(vec3f(.001),1.-absorb*lit);
 if through.z<.0005&&len>3.9{return scatter;}
 let descent=max(.12,-r.y);var floorPt=q.xz;
 if l<16.&&r.y< -.12{
  let travel=(eye.y-floorY)/descent;let pt=eye.xz+r.xz*travel;
  floorPt=eye.xz+r.xz*mix(travel,(eye.y-terrainB(pt).x)/descent,.9);}
 let locked=smoothstep(.12,.32,-r.y)*(1.-smoothstep(11.,16.,l));
 floorPt=mix(q.xz+ray.xz*len,floorPt,locked);
 var focus=1.;if locked>0.&&roller<1.&&distance(floorPt,controls[2].xy)<14.{focus=mix(1.,sandSun(floorPt),.67*locked);}
 focus=mix(focus,1.,roller);
 let bottom=gritB(floorPt,l)*vec3f(.54,.67,.73)*(1.+(focus-1.)*.97*(1.-.82*foam));
 let glow=vec3f(.105,.14,.10)*max(0.,focus-1.)*exp(-len*1.8)*(1.-.85*foam)*smoothstep(.025,.12,depth);
 return scatter+through*bottom+glow;}

fn beachSandGW(q:vec3f,l:f32,light:f32,cut:f32,at:GroundGW,footprint:f32,soak:f32,depth:f32)->vec3f{
 var ridge=at.ridge;var grain=.5;
 if footprint<.01{grain=.5+(foamNoise(q.xz*98.)-.5)*(1.-smoothstep(.002,.01,footprint));}
 var sand=gritB(q.xz,l)*(.39+1.04*light)*(1.-.2*smoothstep(.006,.04,cut))*strataB(q,cut)*(.76+.4*ridge+.17*(grain-.5)/(1.+l*.3))*mix(vec3f(.07,.045,.02),vec3f(1.),at.shade)*softShadeGW(q)*(1.-.46*at.dune)*mix(vec3f(1.),vec3f(.66,.59,.51),soak);
 if q.z>3.9&&l<17.&&depth<.005{
  let dry=smoothstep(6.5,13.,q.z)*(1.-soak);
  var wave=0.;var area=0.;
  if l<14.{wave=sin(35.*q.z+11.*q.x+5.*at.bend+1.7*sin(q.x*2.9+q.z*1.4));area=at.area*(1.-smoothstep(5.,14.,l));}
  sand*=mix(vec3f(1.),vec3f(1.23,1.31,1.38)*(1.+area*(.082*wave-.048*wave*wave)),dry);}
 return shellSandGW(sand,q,l,depth);}

fn beachSceneGW(p:Pixel)->vec4f{
 let extent=vec2i(textureDimensions(hitMapGW));
 let found=textureLoad(hitMapGW,vec2i(p.uv*vec2f(extent)),0);
 let hit=found.x>0.;let l=found.x;
 let e=eyeB();let r=viewRay(p.uv);let t=controls[1].x;let sun=normalize(vec3f(.187,.068,-1.));
 let submerged=coastView[cvEyeGW].w<0.;
 let front=textureSampleLevel(groveView,nearestSampler,p.uv,0.);
 let vignette=1.-.24*dot(p.uv-.5,p.uv-.5);let glare=vec3f(.095,.045,.012)*pow(max(0.,dot(r,sun)),18.);
 if front.w>.01&&front.w<min(select(160.,l,hit),179.){return vec4f((plantAirGW(front.rgb,r,front.w)+glare)*vignette,1.);}
 if !hit&&!submerged{return vec4f((openViewGW(e,r)+glare)*vignette,1.);}
 var col=vec3f(0.);
 if !hit{col=skyB(r);}
 else{
  var q=alongGW(e,r,l);
  let edge=coastBlendB(q.xz);
  let flowing=found.w>0.;let drag=select(0.,floor(found.w)/500.,flowing);let warp=select(0.,(fract(found.w)-.5)*4.,flowing);let curled=smoothstep(.02,.16,drag);
  let squeeze=smoothstep(.1,.6,drag);
  var m=q.xz;var bent=CurlSpotGW(q.xz,vec3f(0.,1.,0.),q.y);if drag>.02{bent=curlSpotGW(q.xz,drag);m=bent.at;}
  let stream=m-vec2f(0.,warp);
  let base=terrainB(m);let skin=min(.023,max(0.,base.w));
  var depth=mix(base.y,max(0.,q.y-base.x-skin),smoothstep(.014,.085,base.y));
  var slope=found.yz;if edge<1.{slope=mix(surfaceSlopeGW(m),slope,edge);}
  var normal=normalize(vec3f(-slope.x,1.,-slope.y));
  if curled>0.{var turned=bent.normal;turned=normalize(turned-2.*r*max(0.,dot(turned,r)));normal=normalize(mix(normal,turned,curled));}
  let steep=min(3.,length(slope));
  let light=max(0.,dot(normal,normalize(vec3f(.27,.46,-.93))));let footprint=l*1.04/max(1.,camera.resolution.y);
  var damp=vec3f(0.);
  if depth<.038{
   let at=groundAtGW(q.xz);
   var original=base.x;
   let cellAt=(q.xz-gridB()+16.)*12.-.5;let j=vec2i(floor(cellAt));let f=fract(cellAt);
   if all(j>=vec2i(0))&&all(j<vec2i(383))&&edge<=0.{original=mix(mix(cachedBedGW(j).x,cachedBedGW(j+vec2i(1,0)).x,f.x),mix(cachedBedGW(j+vec2i(0,1)).x,cachedBedGW(j+1).x,f.x),f.y);}
   var sand=beachSandGW(q,l,light,original-base.x,at,footprint,base.z,depth);
   sand=groundLitGW(sand,q,normal,l,at.shade);
   let film=smoothstep(.6,1.,base.z)*(.64+.36*at.ridge);let sheet=normalize(mix(normal,vec3f(0.,1.,0.),.18*film)+vec3f(0.,0.,at.ridge-.5)*.092);
   damp=sand;if film>0.{let mirror=reflect(r,sheet);let glint=max(0.,dot(mirror,sun));damp=mix(sand,skyB(mirror),film*(.012+.16*pow(1.-saturate(dot(-r,sheet)),4.)))+vec3f(1.,.49,.18)*film*(.045*pow(glint,36.)+.18*pow(glint,320.));}
   col=damp;}
  let foamHere=l<47.&&(depth>.002||base.z>.2);
  var gas=vec4f(0.);if foamHere&&edge<1.{gas=gasSmoothGW(stream+(swirlGW(q.xz,.5)*vec2f(2.8,1.6)+swirlGW(q.xz,1.7)*vec2f(.8,.5))*smoothstep(.04,.3,base.y),edge);}
  var joined=0.;if depth>.008&&l<60.{joined=joinedB(stream)*(1.-edge);}
  if depth>.002{
   let radial=distance(q.xz,controls[2].xy);
   var bend=vec2f(0.);if radial<15.9{bend=lensB(q.xz,0.).xy;}
   var fine=vec2f(0.);if l<45.{fine=windRippleGW(stream-bend*.12,t,footprint/max(.11,-r.y),depth)*(1.-smoothstep(24.,45.,l));}
   fine*=1.-.95*max(.76*base.w/(.016+max(0.,base.w)),.88*smoothstep(.0014,.009,base.w));
   let tilt=bend*.82+fine;
   let n=normalize(normal+vec3f(-tilt.x,0.,-tilt.y)/(1.+l*.024));
   let mirrored=reflect(r,n);let facing=max(0.,dot(n,-r));let sheetDepth=smoothstep(.008,.126,depth);
   let fres=(.021+.88*pow(1.-facing,5.))*mix(.22,1.,sheetDepth);let spec=max(0.,dot(mirrored,sun));
   let roller=max(smoothstep(.012,.135,joined),smoothstep(.08,.4,1.-normal.y)*smoothstep(.1,.38,depth));
   var water=vec3f(.012,.134,.205);
   if l<35.{water=mix(waterBodyGW(q-vec3f(0.,skin,0.),r,normalize(mix(normal,n,.18+.42*roller)),depth,l,gas.x/(.038+max(0.,gas.x)),roller,e,base.x),water,smoothstep(21.,35.,l));}
   let soft=smoothstep(.003,.025,footprint);
   let seenSky=skyB(mirrored);
   col=mix(water,seenSky,fres)+vec3f(1.,.65,.23)*mix(.12,1.,sheetDepth)*(9.*pow(spec,mix(990.,140.,soft))/(1.+6.*soft)+.52*pow(spec,30.));
   let face=smoothstep(.12,.6,steep)*smoothstep(.06,.3,depth)*(1.-smoothstep(27.,57.,l));
   if face>0.{
    let through=mix(vec3f(.008,.11,.17),vec3f(.1,.43,.4),smoothstep(.3,.95,normal.y))*(.6+.5*light);
    col=mix(col,through,face*(1.-fres)*.6);}
   let facet=(1.-smoothstep(.19,.79,depth))*(1.-.88*roller)*mix(.32,1.,sheetDepth)*dot(fine,vec2f(.18,-.98))*.7;
   col=col*clamp(1.+facet*1.7,.69,1.32)+vec3f(.68,.85,.94)*.16*smoothstep(.058,.19,facet);
   col=mix(damp,col,smoothstep(.002,.038,depth));
   if curled>0.{
    var seen=reflect(r,n);seen.y=abs(seen.y);
    let hollow=smoothstep(.02,.2,drag)*(1.-smoothstep(.9,1.35,drag));
    let gleam=(.02+.5*pow(1.-saturate(dot(n,-r)),5.))*(1.-.85*hollow);
    let through=mix(vec3f(.008,.12,.17),vec3f(.1,.45,.42),saturate(.25+.75*smoothstep(-.02,.55,q.y-bent.level)+.2*bent.normal.y))*(.65+.45*light)*(1.-.45*smoothstep(0.,.6,-bent.normal.y))*(1.-.3*hollow);
    col=mix(col,mix(through,skyB(seen),gleam)+vec3f(1.,.65,.23)*.4*pow(max(0.,dot(seen,sun)),60.)*(1.-hollow),mix(curled*.8,.95,hollow));}
  if foamHere{
    var falling=0.;if joined>.002{falling=max(0.,-jetColumnGW(q).w);}
    let crash=smoothstep(.008,.11,joined)*(.35+.65*smoothstep(.42,3.,falling));
    let shallows=1.-smoothstep(.1,.3,base.y);
    let mass=gas.y*mix(.3,1.7,max(shallows,crash))+gas.z*1.1+.012*smoothstep(.7,1.5,drag);
    if mass>.00012||crash>.001{
     var lace=foamMaterialGW(mix(stream,vec2f(q.x,q.z-1.1*(q.y-bent.level)-warp),curled),vec2f(0.),footprint);
     if squeeze>0.{let thrown=foamMaterialGW(vec2f(q.x,q.z-1.1*(q.y-bent.level)-5.*controls[1].x),vec2f(0.),footprint);lace=FoamGW(mix(lace.field,thrown.field,squeeze),mix(lace.lit,thrown.lit,squeeze),mix(lace.bubble,thrown.bubble,squeeze));}
     let present=smoothstep(.00012,.0012,mass+crash*.002)*max(smoothstep(.003,.009,base.y),smoothstep(.00012,.00047,gas.z)*smoothstep(.2,.36,base.z));
     let fill=max(mass/(mass+.009),crash*.76)*present;
     let soft=.035+min(.12,footprint*2.5);
     let cover=smoothstep(1.-fill-soft,1.-fill+soft,lace.field)*smoothstep(.02,.14,fill);
     let thick=smoothstep(1.-fill,1.-fill+.55,lace.field);
     let bubble=mix(lace.bubble,.55,smoothstep(.003,.015,footprint));
     let body=saturate(.08+light*.34+.3*thick-lace.lit*.9*(1.-smoothstep(.004,.02,footprint))+.14*normal.y);
     let milk=mix(vec3f(.2,.37,.42),vec3f(.975,.94,.884),body)*vec3f(1.29,1.25,1.22)*(.62+.42*bubble);
     col=mix(col,milk,cover*(.62+.34*thick)*(1.-.65*curled*smoothstep(.1,.5,-bent.normal.y))*(1.-smoothstep(25.,47.,l)));}}
  }
  col=hazeGW(col,r,l);}
 if hit&&l>31.{col=farBlendGW(col,e,r,l);}
 if submerged{
  let way=select(12.,l,hit);
  let murk=vec3f(.004,.14,.18)*(.45+.55*smoothstep(-.64,.51,r.y));
  let beam=cloudB(r.xz*9.+r.y*4.+t*.4);
  var window=vec3f(0.);if r.y>.54{window=skyB(refract(r,vec3f(0.,-1.,0.),1.325))*smoothstep(.54,.99,r.y);}
  col=mix(murk*(.87+.47*beam),col*.74+window*.42,exp(-way*vec3f(3.,.91,.82)));}
 col=fallenGW(col,e,r,select(160.,l,hit));return vec4f((col+glare)*vignette,1.);}

fn seaHitGW(uv:vec2f)->vec2f{
 let extent=vec2i(textureDimensions(hitMapGW));
 let found=textureLoad(hitMapGW,clamp(vec2i(uv*vec2f(extent)),vec2i(0),extent-1),0);
 return vec2f(select(-1.,found.x,found.x>0.),0.);}
fn beachGW(p:Pixel)->vec4f{let h=seaHitGW(p.uv).x;return softOverGW(coveredSceneGW(p),p.px,p.uv,select(1e5,h,h>=0.));}
fn beachFlameGW(p:Pixel)->vec4f{
 let c=beachGW(p);let flame=textureSampleLevel(flameView,linearSampler,p.uv,0.);
 return vec4f(c.rgb*(1.-flame.a)+flame.rgb,c.a);}
`

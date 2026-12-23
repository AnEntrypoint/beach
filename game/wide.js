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
 meshRowGW:()=>(COLUMNS+1)*(ROWS+1)*8,
 meshBendGW:()=>(COLUMNS+1)*(ROWS+1)*8,
 curlRawGW:()=>CURL*CURL*32,
 curlWideGW:()=>CURL*CURL*32,
 curlGW:()=>CURL*CURL*32,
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
var<storage,read_write> meshBendGW:array<vec2f>;
var<storage,read_write> curlRawGW:array<vec4f>;
var<storage,read_write> curlWideGW:array<vec4f>;
var<storage,read_write> curlGW:array<vec4f>;

fn curlOnGW()->bool{return false;}
fn curlTickGW()->f32{return min(.0372,select(controls[7].z,1./30.,controls[10].x>0.));}
fn curlFirstGW()->vec2i{return vec2i(floor((gridB()-16.)*8.));}
fn curlSlotGW(c:vec2i)->u32{let s=((c%256)+256)%256;return u32(s.x+256*s.y);}
fn curlCellGW(i:u32)->vec2i{let first=curlFirstGW();let s=vec2i(i32(i%256u),i32(i/256u));return first+(((s-first)%256)+256)%256;}
fn curlInsideGW(c:vec2i)->bool{let d=c-curlFirstGW();return all(d>=vec2i(0))&&all(d<vec2i(256));}
fn curlSeaGW(p:vec2f)->f32{
 let u=clamp((p-gridB()+16.)*12.-.5,vec2f(0.),vec2f(382.9));let j=vec2i(floor(u));let f=fract(u);
 let a=cvSurfGW+idx(j);
 return mix(mix(coastView[a].x,coastView[a+1u].x,f.x),mix(coastView[a+384u].x,coastView[a+385u].x,f.x),f.y);}

fn curlWaterGW(p:vec2f)->vec2f{
 let u=clamp((p-gridB()+16.)*12.-.5,vec2f(0.),vec2f(382.9));let j=vec2i(floor(u));
 return vec2f(curlSeaGW(p),shore[idx(j+vec2i(round(fract(u))))].y);}

fn curlRawPassGW(i:u32){
 if !curlOnGW(){return;}
 let p=(vec2f(curlCellGW(i))+.5)/8.;let here=curlWaterGW(p);let h=here.x;
 let east=curlWaterGW(p+vec2f(.15,0.));let west=curlWaterGW(p-vec2f(.15,0.));
 let south=curlWaterGW(p+vec2f(0.,.15));let north=curlWaterGW(p-vec2f(0.,.15));
 let wet=vec4f(smoothstep(.02,.15,east.y),smoothstep(.02,.15,west.y),smoothstep(.02,.15,south.y),smoothstep(.02,.15,north.y));
 let fall=-vec2f((east.x-h)*wet.x+(h-west.x)*wet.y,(south.x-h)*wet.z+(h-north.x)*wet.w)/.3;
 let steep=length(fall);let way=fall/max(.001,steep);
 var low=h;var high=h;
 for(var k=1;k<=8;k++){
  let ahead=curlWaterGW(p+way*f32(k)*.22);let behind=curlWaterGW(p-way*f32(k)*.22);
  low=min(low,mix(h,ahead.x,smoothstep(.02,.15,ahead.y)));high=max(high,mix(h,behind.x,smoothstep(.02,.15,behind.y)));}
 let tall=high-low;
 let amount=1.6*tanh(1.5*tall*smoothstep(0.,1.2,steep)*smoothstep(0.,.8,tall)*smoothstep(0.,max(.05,.6*tall),here.y)/1.6);
 let power=pow(amount,6.);
 curlRawGW[i]=power*vec4f(1.,low,high,0.);curlRawGW[i+65536u]=vec4f(power*way,0.,0.);}

fn curlKernelGW(x:f32)->f32{let q=max(0.,1.-x*x);return pow(q*q,6.);}
fn curlWidePassGW(i:u32){
 if !curlOnGW(){return;}
 let c=curlCellGW(i);var sum=vec4f(0.);var way=vec4f(0.);
 for(var k=-18;k<=18;k++){
  let at=c+vec2i(k*4,0);if !curlInsideGW(at){continue;}
  let share=curlKernelGW(f32(k)/19.);let slot=curlSlotGW(at);
  sum+=share*curlRawGW[slot];way+=share*curlRawGW[slot+65536u];}
 curlWideGW[i]=sum/4.4;curlWideGW[i+65536u]=way/4.4;}

fn curlSettlePassGW(i:u32){
 if !curlOnGW(){return;}
 let c=curlCellGW(i);var sum=vec4f(0.);var way=vec4f(0.);
 for(var k=-18;k<=18;k++){
  let at=c+vec2i(0,k*4);if !curlInsideGW(at){continue;}
  let share=curlKernelGW(f32(k)/19.);let slot=curlSlotGW(at);
  sum+=share*curlWideGW[slot];way+=share*curlWideGW[slot+65536u];}
 let p=(vec2f(c)+.5)/8.;let off=abs(p-gridB());
 let window=(1.-smoothstep(10.,14.5,off.x))*(1.-smoothstep(10.,14.5,off.y));
 var next=vec4f(0.);var toward=vec4f(0.);
 if sum.x>1e-18{
  let amount=pow(sum.x/4.4,1./6.);
  let depth=.2*(curlWaterGW(p).y+curlWaterGW(p+vec2f(.3,0.)).y+curlWaterGW(p-vec2f(.3,0.)).y+curlWaterGW(p+vec2f(0.,.3)).y+curlWaterGW(p-vec2f(0.,.3)).y);
  let held=amount*window*smoothstep(.01,max(.08,.6*amount),depth)*smoothstep(0.,.08,curlWaterGW(p).y);
  next=vec4f(1.,sum.yz/sum.x,0.)*held;toward=vec4f(way.xy/sum.x*held,0.,0.);}
 curlRawGW[i]=next;curlRawGW[i+65536u]=toward;}
fn curlKeepPassGW(i:u32){
 let rate=1.-exp(-curlTickGW()*14.);let clear=controls[3].w>0.;
 curlGW[i]=select(mix(curlGW[i],curlRawGW[i],rate),vec4f(0.),clear);
 curlGW[i+65536u]=select(mix(curlGW[i+65536u],curlRawGW[i+65536u],rate),vec4f(0.),clear);}

struct FieldGW{way:vec2f,amount:f32,rise:vec2f,low:f32,tall:f32}
fn curlFieldGW(p:vec2f)->FieldGW{
 var none=FieldGW(vec2f(0.,1.),0.,vec2f(0.),0.,1.);
 if !curlOnGW(){return none;}
 let u=p*8.-.5;let j=vec2i(floor(u+.5));let f=u-vec2f(j);
 let wx=vec3f(.5*(.5-f.x)*(.5-f.x),.75-f.x*f.x,.5*(.5+f.x)*(.5+f.x));
 let wy=vec3f(.5*(.5-f.y)*(.5-f.y),.75-f.y*f.y,.5*(.5+f.y)*(.5+f.y));
 let dx=vec3f(f.x-.5,-2.*f.x,f.x+.5)*8.;let dy=vec3f(f.y-.5,-2.*f.y,f.y+.5)*8.;
 var sum=vec4f(0.);var toward=vec2f(0.);var rise=vec2f(0.);
 for(var k=0;k<9;k++){
  let at=j+vec2i(k%3-1,k/3-1);if !curlInsideGW(at){continue;}
  let v=curlGW[curlSlotGW(at)];toward+=wx[k%3]*wy[k/3]*curlGW[curlSlotGW(at)+65536u].xy;
  sum+=wx[k%3]*wy[k/3]*v;rise+=v.x*vec2f(dx[k%3]*wy[k/3],wx[k%3]*dy[k/3]);}
 if sum.x<1e-5{return none;}
 let wet=smoothstep(.05,.2+.5*sum.x,terrainB(p).y);
 if wet<=0.{return none;}
 let low=sum.y/sum.x;
 return FieldGW(toward/sum.x,sum.x*wet,rise*wet,low,max(.15,sum.z/sum.x-low));}

struct BendGW{shift:vec3f,normal:vec3f}
fn curlRiseGW(field:FieldGW,h:f32)->vec2f{
 let raw=max(0.,(h-field.low)/field.tall);
 if raw<=.75{return vec2f(raw,1./field.tall);}
 let over=tanh((raw-.75)*4.);
 return vec2f(.75+.25*over,(1.-over*over)/field.tall);}
fn curlBendGW(field:FieldGW,h:f32,slope:vec2f)->BendGW{
 let rise=curlRiseGW(field,h);let e=rise.x;let e2=e*e;
 let low=saturate(1.-e);let drag=e2*e-.45*low*low-.3*e*low;let lean=field.amount*drag;let sink=field.amount*(.15*e2*e+.18*low*low);
 let climb=field.amount*(3.*e2+.9*low-.3*(1.-2.*e))*rise.y;let fold=1.-field.amount*(.45*e2-.36*low)*rise.y;
 let turnX=climb*slope.x+drag*field.rise.x;let turnZ=climb*slope.y+drag*field.rise.y;
 let way=vec3f(field.way.x,0.,field.way.y);
 let acrossX=vec3f(1.,slope.x*fold,0.)+way*turnX;
 let acrossZ=vec3f(0.,slope.y*fold,1.)+way*turnZ;
 var shift=way*lean;shift.y=-sink;
 return BendGW(shift,normalize(cross(acrossZ,acrossX)+vec3f(0.,1e-6,0.)));}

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
 var dense:array<f32,225>;
 var last=highB(eye);var near=0.;
 for(var n=1u;n<225u;n++){
  let far=meshReachGW(f32(n)*2.-1.);let p=eye+way*far;
  let level=highB(p);let steep=abs(level-last)/max(.02,far-near);last=level;near=far;
  var busy=0.;
  if coastBlendB(p)<=0.{let field=curlFieldGW(p);if field.amount>0.{
   let rise=curlRiseGW(field,curlSeaGW(p));busy=min(1.,2.*field.amount*rise.x/field.tall+.3*field.amount);}}
  dense[n]=1.+3.*busy+8.*smoothstep(.15,1.4,steep);}
 var total:array<f32,225>;total[0]=0.;
 for(var n=1;n<225;n++){
  var sum=0.;
  for(var k=-3;k<=3;k++){sum+=(4.-abs(f32(k)))*dense[clamp(n+k,1,224)];}
  total[n]=total[n-1]+sum/16.;}
 for(var n=0u;n<225u;n++){meshRowGW[n*385u+column]=total[n]/total[224];}}
fn meshRowSpreadPassGW(i:u32){
 if i>=86625u{return;}
 let column=i32(i%385u);let row=i-i%385u;
 var sum=0.;
 for(var k=-12;k<=12;k++){sum+=(13.-abs(f32(k)))*meshRowGW[row+u32(clamp(column+k,0,384))];}
 meshRowGW[172865u+i]=sum/169.;}
fn meshRowAtGW(i:u32)->f32{
 let column=i%385u;let goal=f32(i/385u)/448.;
 var low=0u;var high=224u;
 for(var k=0;k<8;k++){
  if high-low<=1u{break;}
  let mid=(low+high)/2u;
  if meshRowGW[172865u+mid*385u+column]<goal{low=mid;}else{high=mid;}}
 let under=meshRowGW[172865u+low*385u+column];
 return 2.*(f32(low)+saturate((goal-under)/max(1e-6,meshRowGW[172865u+high*385u+column]-under)));}
fn meshVertexGW(i:u32){
 let column=i%385u;
 let eye=eyeB();
 let way=meshWayGW(column);
 let reach=meshReachGW(meshRowAtGW(i));
 let p=eye.xz+way*reach;
 let height=highB(p);
 var slope=vec2f(0.);var shift=vec3f(0.);
 if coastBlendB(p)>0.{
  let step_=.08+.012*reach;
  slope=(vec2f(highB(p+vec2f(step_,0.)),highB(p+vec2f(0.,step_)))-height)/step_;}
 else{shift=curlBendGW(curlFieldGW(p),height,vec2f(0.)).shift;}
 meshGW[i]=vec4f(vec3f(p.x,height,p.y)+shift,bitcast<f32>(pack2x16snorm(clamp(slope*.25,vec2f(-1.),vec2f(1.)))));
 meshBendGW[i]=vec2f(shift.xz);}

struct MeshSpotGW{@builtin(position) at:vec4f,@location(0) rel:vec3f,@location(1) slope:vec2f,@location(2) shift:vec2f}
@vertex fn meshVertGW(@builtin(vertex_index) n:u32)->MeshSpotGW{
 let v=meshGW[n];
 let eye=eyeB();let axes=controls[9];
 var at=v.xyz-eye;
 at.y-=alongGW(vec3f(0.),vec3f(1.,0.,0.),length(at.xz)).y;
 let ahead=vec3f(axes.x*axes.w,-axes.z,-axes.y*axes.w);let right=vec3f(axes.y,0.,axes.x);let up=vec3f(axes.x*axes.z,axes.w,-axes.y*axes.z);
 let lens=vec2f(controls[0].w,1.)*.52;
 return MeshSpotGW(vec4f(vec2f(dot(at,right),dot(at,up))/lens,.02,dot(at,ahead)),at,unpack2x16snorm(bitcast<u32>(v.w))*4.,meshBendGW[n]);}
@fragment fn meshFragGW(spot:MeshSpotGW)->@location(0) vec4f{
 return vec4f(length(spot.rel),spot.slope+spot.shift,0.);}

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
fn carriedGW(p:vec2f)->vec4f{
 let u=p/CARRY_STEP_GW-.5;let c=vec2i(floor(u));let f=fract(u);
 var sum=vec4f(0.);
 for(var k=0;k<4;k++){
  let o=vec2i(k&1,k>>1);let side=select(1.-f,f,o==vec2i(1));let slot=carrySlotGW(c+o);
  sum+=side.x*side.y*vec4f(foamCarryGW[slot].xy,foamCarryGW[9216u+slot].xy);}
 return sum;}
fn windRippleGW(p:vec2f,foot:f32,depth:f32)->vec2f{
 let carried=carriedGW(p);let at=p-carried.xy;let turned=mat2x2f(.8,.6,-.6,.8)*at;
 let fine=rippleTapGW(at*1.37,foot*351.)+rippleTapGW(turned*.93,foot*238.);
 let chop=rippleTapGW(turned*.31,foot*79.)+rippleTapGW(at.yx*.097,foot*25.);
 let speed=length(carried.zw);let way=carried.zw/max(.001,speed);
 var slope=fine*.23*smoothstep(.003,.08,depth)+chop*.27*smoothstep(.12,.6,depth);
 slope=mix(slope,way*dot(slope,way)*1.7,.7*smoothstep(.05,.8,speed));
 return slope*mix(.3,1.25,smoothstep(.02,.9,speed));}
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
 let lace=(mix(broad.x,small.x,.42)-.5)*1.2+(fine.z-.5)*.3+.5;
 return FoamGW(lace,lit.x-broad.x,mix(small.y,fine.y,.5));}
const CARRY_STEP_GW=1.1;
fn carrySlotGW(node:vec2i)->u32{let s=((node%96)+96)%96;return u32(s.x+96*s.y);}
fn carryTagGW(node:vec2i)->f32{let k=vec2i(floor(vec2f(node)/96.));return f32(k.x*4096+k.y);}
fn carryFoamGW(i:u32){
 let first=vec2i(floor(controls[2].xy/CARRY_STEP_GW))-48;
 let slot=vec2i(i32(i%96u),i32(i/96u));
 let node=first+(((slot-first)%96)+96)%96;
 let held=foamCarryGW[i];let tag=carryTagGW(node);let t=controls[1].x;
 var offset=held.xy;var passed=clamp(t-held.z,0.,.05);
 var pace=foamCarryGW[9216u+i].xy;var lay=foamCarryGW[9216u+i].zw;
 var around=vec2f(0.);var aroundLay=vec2f(0.);var aroundPace=vec2f(0.);var known=0.;
 for(var k=0;k<4;k++){
  let next=node+vec2i(select(0,select(-1,1,k==1),k<2),select(0,select(-1,1,k==3),k>1));let slot=carrySlotGW(next);let other=foamCarryGW[slot];
  if other.w==carryTagGW(next){let flowing=foamCarryGW[9216u+slot];around+=other.xy;aroundPace+=flowing.xy;aroundLay+=flowing.zw;known+=1.;}}
 around/=max(1.,known);aroundLay/=max(1.,known);aroundPace/=max(1.,known);
 if held.w!=tag{offset=around;lay=aroundLay;passed=0.;pace=aroundPace;}
 var stream=vec2f(0.);var wet=0.;var close=0.;
 for(var k=0;k<25;k++){
  let grid=vec2f(f32(k%5),f32(k/5))-2.;let at=(vec2f(node)+grid*.7)*CARRY_STEP_GW;
  let j=vec2i(floor((at-gridB()+16.)*12.));if any(j<vec2i(0))||any(j>=vec2i(384)){if all(abs(grid)<vec2f(1.5)){close+=1.;}continue;}
  let n=idx(j);let weight=smoothstep(.003,.03,shore[n].y);if weight<=0.{continue;}
  if all(abs(grid)<vec2f(1.5)){close+=weight;}
  stream+=curGW(u32(n)).xy*weight;wet+=weight;}
 let afloat=smoothstep(0.,3.,close);let drift=passed*afloat;
 if known>0.{
  let settle=1.-exp(-drift*11.);offset=mix(offset,around,settle);lay=mix(lay,aroundLay,1.-exp(-drift*(11.+40.*smoothstep(.6,1.6,length(lay-aroundLay)/CARRY_STEP_GW))));
  pace=mix(pace,aroundPace,1.-exp(-drift*14.));}
 var motion=vec2f(0.);
 let at=(vec2f(node)+.5)*CARRY_STEP_GW;
 if wet>0.{
  let flow=stream/max(1.,wet);let speed=length(flow);
  motion=flow*min(1.,2.5/max(.001,speed))*smoothstep(.015,.08,speed);
  if all(abs(at-gridB())<vec2f(15.)){
   var fall=vec2f(0.);var deep=0.;
   for(var k=-2;k<=2;k++){
    let spot=at+vec2f(f32(k)*1.3,0.);let share=(3.-abs(f32(k)))/9.;
    fall+=share*vec2f(curlSeaGW(spot-vec2f(.9,0.))-curlSeaGW(spot+vec2f(.9,0.)),curlSeaGW(spot-vec2f(0.,.9))-curlSeaGW(spot+vec2f(0.,.9)))/1.8;
    deep+=share*max(0.,terrainB(spot).y);}
   let steep=length(fall);let way=fall/max(.001,steep);
   let top=smoothstep(.03,.5,steep)*smoothstep(-.4,.6,way.y)*smoothstep(.02,.25,deep);
   motion=mix(motion,way*min(3.5,1.1*sqrt(9.81*deep)),top);}}
 pace=mix(pace,motion,1.-exp(-passed*1.6));
 offset+=pace*drift;
 lay+=pace*drift*mix(.8,2.,smoothstep(-.5,.8,pace.y));
 foamCarryGW[i]=vec4f(offset,t,tag);
 foamCarryGW[9216u+i]=vec4f(pace,lay);}
fn laidGW(p:vec2f)->vec2f{
 let u=p/CARRY_STEP_GW-.5;let c=vec2i(floor(u));let f=fract(u);
 var sum=vec2f(0.);
 for(var k=0;k<4;k++){
  let o=vec2i(k&1,k>>1);let side=select(1.-f,f,o==vec2i(1));
  sum+=side.x*side.y*foamCarryGW[9216u+carrySlotGW(c+o)].zw;}
 return sum;}
fn foamMaterialGW(p:vec2f,shift:vec2f,footprint:f32)->FoamGW{
 return foamLayGW(p-laidGW(p)+shift,footprint);}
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
  let shift=select(vec2f(0.),found.yz,curlOnGW()&&edge<=0.);let bent=any(shift!=vec2f(0.));
  let m=q.xz-shift;var level=q.y;if bent{level=highB(m);}
  let base=terrainB(m);let skin=min(.023,max(0.,base.w));
  var depth=mix(base.y,max(0.,level-base.x-skin),smoothstep(.014,.085,base.y));
  var slope=found.yz;if edge<1.{
   slope=surfaceSlopeGW(m);
   let stretch=l*1.04/max(1.,camera.resolution.y)/max(.06,-r.y);
   if stretch>.08{let along=normalize(r.xz+vec2f(0.,1e-5))*min(.45,.5*stretch);slope=.5*slope+.25*(surfaceSlopeGW(m-along)+surfaceSlopeGW(m+along));}
   if edge>0.{slope=mix(slope,found.yz,edge);}}
  var normal=normalize(vec3f(-slope.x,1.,-slope.y));
  if bent{normal=curlBendGW(curlFieldGW(m),level,slope).normal;normal=normalize(normal-2.*r*max(0.,dot(normal,r)));}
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
  var gas=vec4f(0.);if foamHere&&edge<1.{gas=gasSmoothGW(m,edge);}
  var joined=0.;if depth>.008&&l<60.{joined=joinedB(m)*(1.-edge);}
  if depth>.002{
   let radial=distance(m,controls[2].xy);
   var bend=vec2f(0.);if radial<15.9{bend=lensB(m,0.).xy;}
   var fine=vec2f(0.);if l<45.{fine=windRippleGW(m-bend*.12,footprint/max(.11,-r.y),depth)*(1.-smoothstep(24.,45.,l));}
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
   col=mix(damp,col,smoothstep(.002,.038,depth));}
  if foamHere{
    var falling=0.;if joined>.002{falling=max(0.,-jetColumnGW(q).w);}
    let crash=smoothstep(.008,.11,joined)*(.35+.65*smoothstep(.42,3.,falling));
    let shallows=1.-smoothstep(.1,.3,base.y);
    let mass=gas.y*mix(.3,1.7,max(shallows,crash))+gas.z*1.1;
    if mass>.00012||crash>.001{
     let lace=foamMaterialGW(m,vec2f(0.),footprint);
     let present=smoothstep(.00012,.0012,mass+crash*.002)*max(smoothstep(.003,.009,base.y),smoothstep(.00012,.00047,gas.z)*smoothstep(.2,.36,base.z));
     var held_=0.;if curlOnGW(){let field=curlFieldGW(m);if field.amount>0.{held_=smoothstep(0.,.3,field.amount)*smoothstep(0.,.35,-dot(slope,field.way))*(1.-smoothstep(.82,1.,curlRiseGW(field,level).x));}}
     let fill=max(mass/(mass+.009),crash*.76)*present*(1.-held_);
     let soft=.035+min(.12,footprint*2.5);
     let cover=smoothstep(1.-fill-soft,1.-fill+soft,lace.field)*smoothstep(.008,.03,fill)*(1.-smoothstep(.3,.75,steep));
     let thick=smoothstep(1.-fill,1.-fill+.55,lace.field);
     let bubble=mix(lace.bubble,.55,smoothstep(.003,.015,footprint));
     let body=saturate(.08+light*.34+.3*thick-lace.lit*.9*(1.-smoothstep(.004,.02,footprint))+.14*normal.y);
     let milk=mix(vec3f(.2,.37,.42),vec3f(.975,.94,.884),body)*vec3f(1.29,1.25,1.22)*(.62+.42*bubble);
     col=mix(col,milk,cover*(.88+.1*thick)*(1.-smoothstep(25.,47.,l)));}}
  col=hazeGW(col,r,l);}
 if hit&&l>31.{col=farBlendGW(col,e,r,l);}
 if submerged{
  let way=select(12.,l,hit);
  let murk=vec3f(.004,.14,.18)*(.45+.55*smoothstep(-.64,.51,r.y));
  let beam=cloudB(r.xz*9.+r.y*4.);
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

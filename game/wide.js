import {ripplePicture,foamPicture} from './paint.js'

const COLUMNS=384,ROWS=448,MAP=512,FRONT_SLOTS=2048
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
 meshGW:()=>(COLUMNS+1)*(ROWS+1)*32,
 meshIndexGW:meshIndices(),
 meshArgsGW:new Uint32Array([GRID_INDICES,1,0,0,0]),
 groundMapGW:()=>(MAP*MAP+FRONT_SLOTS)*16,
 foamCarryGW:()=>9216*16
}

export const textures={
 hitMapGW:{size:1,format:'rgba32float'},
 meshDepthGW:{size:1,format:'depth32float'},
 rippleTileGW:{paint:ripplePicture,extent:[256,256],format:'rgba8unorm'},
 foamTileGW:{paint:foamPicture,extent:[512,512],format:'rgba8unorm'}
}

export const shader=`
var<storage,read_write> meshGW:array<vec4f>;
var<storage,read_write> foamCarryGW:array<vec4f>;
var<storage,read_write> groundMapGW:array<vec4u>;

const ROLL_GW=262144u;
fn rollSlotGW(k:i32,rank:u32)->u32{return u32(((k%256)+256)%256)+256u*rank;}
fn rollHeightGW(j:vec2i)->f32{return coastView[cvSurfGW+idx(j)].x;}

fn rollScanGW(i:u32){
 let rank=i/256u;let parity=select(0u,1u,controls[10].w>0.);
 let first=i32(floor(controls[2].x*8.))-128;
 let k=first+((i32(i%256u)-first)%256+256)%256;
 let x=(f32(k)+.5)/8.;let start=gridB().y-15.5;
 let jx=i32(floor((x-gridB().x+16.)*12.));
 let count=i32(clamp((9.-start)*4.,0.,124.));
 var h:array<f32,128>;
 for(var n=0;n<count;n++){h[n]=rollHeightGW(vec2i(jx,3*n+6));}
 var best=vec2f(0.);var pick=vec2i(-1);
 for(var pass_=0;pass_<2;pass_++){
  for(var n=3;n<count-6;n++){
   let drop=h[n-2]-h[n+2];
   if drop<=max(.16,best[pass_])||(pass_==1&&abs(n-pick.x)<11){continue;}
   if h[n-1]-h[n+1]<h[n-2]-h[n]||h[n-1]-h[n+1]<=h[n]-h[n+2]{continue;}
   let z=start+f32(n)*.25;
   if coastView[idx(vec2i(jx,3*n+12))].y<.04||max(joinedB(vec2f(x,z-.25)),joinedB(vec2f(x,z-.75)))<.006{continue;}
   best[pass_]=drop;pick[pass_]=n;}}
 var found:array<vec4f,2>;
 for(var p=0;p<2;p++){
  let n=pick[p];if n<0{continue;}
  var crest=h[n];var top=n;for(var m=max(0,n-4);m<n;m++){if h[m]>crest{crest=h[m];top=m;}}
  var toe=h[n];for(var m=n+1;m<min(count,n+6);m++){toe=min(toe,h[m]);}
  let half_=.5*(crest+toe);var at=f32(n);
  for(var m=top;m<min(count-1,n+5);m++){if h[m]>=half_&&h[m+1]<half_{at=f32(m)+(h[m]-half_)/max(.0001,h[m]-h[m+1]);break;}}
  let z=start+at*.25;
  let body=max(max(joinedB(vec2f(x,z-.2)),joinedB(vec2f(x,z-.6))),joinedB(vec2f(x,z-1.)));
  found[p]=vec4f(z,crest,toe,smoothstep(.2,.55,crest-toe)*smoothstep(.008,.07,body));}
 if found[0].w<=0.||(found[1].w>0.&&found[1].x<found[0].x){let swap=found[0];found[0]=found[1];found[1]=swap;}
 let v=found[rank];
 groundMapGW[ROLL_GW+parity*512u+rollSlotGW(k,rank)]=vec4u(bitcast<u32>(v.x),pack2x16float(v.yz),bitcast<u32>(v.w),bitcast<u32>(k));

 var sum=vec3f(0.);var weight=0.;var power=0.;var total=0.;
 let own=rollRawGW(1u-parity,k,rank);
 for(var d=-5;d<=5;d++){
  let share=6.-abs(f32(d));total+=share;
  var near=vec4f(0.);var gap=.9;
  for(var q=0u;q<2u;q++){let e=rollRawGW(1u-parity,k+d,q);let off=abs(e.x-own.x);if e.w>0.&&off<gap{near=e;gap=off;}}
  if near.w<=0.{continue;}
  sum+=share*near.w*near.xyz;weight+=share*near.w;power+=share*near.w;}
 var next=vec4f(0.);
 if own.w>0.&&weight>0.{next=vec4f(sum/weight,smoothstep(.08,.7,power/total));}
 let slot=ROLL_GW+1024u+rollSlotGW(k,rank);let was=groundMapGW[slot];
 if was.w==bitcast<u32>(k){
  let old=vec4f(bitcast<f32>(was.x),unpack2x16float(was.y),bitcast<f32>(was.z));
  if old.w>0.&&next.w>0.&&abs(old.x-next.x)<.8{next=vec4f(next.x,mix(old.yz,next.yz,.3),mix(old.w,next.w,.2));}
  else if old.w>.05&&next.w<=0.{next=vec4f(old.x+.1,old.yz,old.w*.8);}}
 groundMapGW[slot]=vec4u(bitcast<u32>(next.x),pack2x16float(next.yz),bitcast<u32>(next.w),bitcast<u32>(k));}
fn rollRawGW(parity:u32,k:i32,rank:u32)->vec4f{
 let e=groundMapGW[ROLL_GW+parity*512u+rollSlotGW(k,rank)];
 if e.w!=bitcast<u32>(k){return vec4f(0.);}
 return vec4f(bitcast<f32>(e.x),unpack2x16float(e.y),bitcast<f32>(e.z));}
fn rollHeldGW(k:i32,rank:u32)->vec4f{
 let e=groundMapGW[ROLL_GW+1024u+rollSlotGW(k,rank)];
 if e.w!=bitcast<u32>(k){return vec4f(0.);}
 return vec4f(bitcast<f32>(e.x),unpack2x16float(e.y),bitcast<f32>(e.z));}
fn rollWidenGW(i:u32){
 let rank=i/256u;let first=i32(floor(controls[2].x*8.))-128;
 let k=first+((i32(i%256u)-first)%256+256)%256;
 let own=rollHeldGW(k,rank);
 var ref_=own.x;
 if own.w<=0.{for(var d=1;d<=8;d++){let a=rollHeldGW(k-d,rank);let b=rollHeldGW(k+d,rank);if a.w>0.{ref_=a.x;break;}if b.w>0.{ref_=b.x;break;}}}
 var sum=vec3f(0.);var square=0.;var weight=0.;var total=0.;
 for(var d=-9;d<=9;d++){
  let share=10.-abs(f32(d));total+=share;
  var near=vec4f(0.);var gap=2.;
  for(var q=0u;q<2u;q++){let e=rollHeldGW(k+d,q);let off=abs(e.x-ref_);if e.w>0.&&off<gap{near=e;gap=off;}}
  if near.w<=0.{continue;}
  let part=share*near.w;sum+=part*near.xyz;square+=part*near.x*near.x;weight+=part;}
 var next=vec4f(0.);
 if weight>0.{
  let mean=sum/weight;let spread=sqrt(max(0.,square/weight-mean.x*mean.x));
  next=vec4f(mean,smoothstep(.1,.85,weight/total)*(1.-smoothstep(.22,.7,spread)));}
 groundMapGW[ROLL_GW+1536u+rollSlotGW(k,rank)]=vec4u(bitcast<u32>(next.x),pack2x16float(next.yz),bitcast<u32>(next.w),bitcast<u32>(k));}
fn rollAtGW(k:i32,rank:u32)->vec4f{
 let e=groundMapGW[ROLL_GW+1536u+rollSlotGW(k,rank)];
 if e.w!=bitcast<u32>(k){return vec4f(0.);}
 return vec4f(bitcast<f32>(e.x),unpack2x16float(e.y),bitcast<f32>(e.z));}
fn rollMatchGW(k:i32,z:f32)->vec4f{
 let a=rollAtGW(k,0u);let b=rollAtGW(k,1u);
 let da=select(9.,abs(a.x-z),a.w>0.);let db=select(9.,abs(b.x-z),b.w>0.);
 if min(da,db)>.9{return vec4f(0.);}
 return select(a,b,db<da);}
fn rollOpenGW(front:vec4f)->f32{return smoothstep(.34,.8,front.y-front.z);}
fn rollCurveGW(a:vec2f,b:vec2f,c:vec2f,d:vec2f,u:f32)->vec2f{
 return .5*(2.*b+(c-a)*u+(2.*a-5.*b+4.*c-d)*u*u+(3.*b-a-3.*c+d)*u*u*u);}
fn rollLumpGW(x:f32,s:f32,t:f32)->f32{return foamNoise(vec2f(x*2.3,s*9.-t*3.4))+.5*foamNoise(vec2f(x*5.9+17.,s*21.-t*7.))-.75;}
fn rollNearGW(k:i32,z:f32)->vec4f{
 let a=rollAtGW(k,0u);let b=rollAtGW(k,1u);
 let da=select(99.,abs(a.x-z),a.w>0.);let db=select(99.,abs(b.x-z),b.w>0.);
 if min(da,db)>3.{return vec4f(0.);}
 return select(a,b,db<da);}
fn rollSteadyGW(k:i32,z:f32)->vec4f{
 var a=rollNearGW(k,z);if a.w<=0.{return a;}
 let left=rollNearGW(k-2,a.x);let right=rollNearGW(k+2,a.x);
 let step_=max(select(.6,abs(left.x-a.x),left.w>0.),select(.6,abs(right.x-a.x),right.w>0.));
 a.w*=1.-smoothstep(.16,.55,step_);return a;}
fn rollFrontGW(p:vec2f)->vec4f{
 let site=p.x*8.-.5;let k=i32(floor(site));
 var a=rollSteadyGW(k,p.y);var b=rollSteadyGW(k+1,p.y);
 if a.w<=0.{a=vec4f(select(a.xyz,b.xyz,all(a.xyz==vec3f(0.))),0.);}
 if b.w<=0.{b=vec4f(select(b.xyz,a.xyz,all(b.xyz==vec3f(0.))),0.);}
 return mix(a,b,fract(site));}
struct CurlGW{at:vec3f,u:f32,amount:f32}
fn rollCurlGW(p:vec3f,front:vec4f,fade:f32,t:f32)->CurlGW{
 var out=CurlGW(p,0.,0.);
 let tall=front.y-front.z;
 if front.w<=0.||tall<.25{return out;}
 let size=clamp(tall,.45,1.3);
 let u=(p.z-front.x+1.05*size)/(2.1*size);
 if u<=0.||u>=1.{return out;}
 let x=p.x;
 let mouth=smoothstep(.25,.75,foamNoise(vec2f(x*.45-t*.7,x*.13+t*.31)));
 let throw_=.82+.36*foamNoise(vec2f(x*.8+3.,t*.9+x*.23));
 let tip=foamNoise(vec2f(x*2.6+foamNoise(vec2f(x*.9,t*1.3)),t*2.1))-.5;
 var knot=array<vec2f,15>(
  vec2f(-1.05,.84),vec2f(-.66,1.),vec2f(-.24,1.13),vec2f(.24,1.2),vec2f(.74,1.12),
  vec2f(1.13,.86),vec2f(1.33,.5),vec2f(1.12,.46),vec2f(.95,.66),vec2f(.66,.8),
  vec2f(.3,.77),vec2f(.12,.56),vec2f(.2,.3),vec2f(.52,.08),vec2f(1.05,0.));
 knot[5]=vec2f(knot[5].x*throw_,knot[5].y+.06*mouth);
 knot[6]=vec2f(knot[6].x*throw_+.1*tip,knot[6].y-.12+.3*mouth+.22*tip);
 knot[7]=vec2f(knot[7].x*throw_,knot[7].y-.1+.3*mouth+.14*tip);
 let along=u*14.;let n=min(13,i32(along));let f=along-f32(n);
 let a=knot[max(0,n-1)];let b=knot[n];let c=knot[n+1];let d=knot[min(14,n+2)];
 let here=rollCurveGW(a,b,c,d,f);
 let tangent=normalize(rollCurveGW(a,b,c,d,f+.03)-rollCurveGW(a,b,c,d,f-.03));
 let env=smoothstep(0.,.3,u)*(1.-smoothstep(.8,1.,u));
 let amount=front.w*fade*rollOpenGW(front)*env*(.8+.2*mouth);
 let lump=(rollLumpGW(x,u,t)*.11*(1.-.7*smoothstep(.4,.55,u))+.02)*smoothstep(.12,.34,u)*(1.-smoothstep(.62,.95,u));
 let spot=here+vec2f(-tangent.y,tangent.x)*lump;
 out.at=vec3f(p.x,mix(p.y,front.z+spot.y*tall,amount),mix(p.z,front.x+spot.x*size,amount));
 out.u=u;out.amount=amount;return out;}

fn meshSpanGW()->f32{
 let a=controls[9];let reach=vec2f(.52*controls[0].w,.52);
 if abs(a.z)>.001&&a.w<=abs(a.z)*reach.y{return 3.14159265;}
 let ahead=a.w-reach.y*abs(a.z);
 return min(3.14159265,ceil((atan2(reach.x,ahead)+.05)/.05)*.05);}
fn rollGatherGW(k:i32,reach:f32,way:f32,eye:f32)->f32{
 var shift=0.;
 for(var rank=0u;rank<2u;rank++){
  let front=rollAtGW(k,rank);if front.w<=0.{continue;}
  let gap=reach-clamp((front.x-eye)/way,0.,60.);let wide=1.4/max(.25,abs(way));
  shift+=front.w*gap*exp(-gap*gap/(wide*wide));}
 return shift;}
fn meshGatherGW(reach:f32,way:vec2f,eye:vec3f)->f32{
 let level=smoothstep(.15,.6,abs(way.y));
 if level<=0.{return reach;}
 let site=(eye.x+way.x*reach)*8.-.5;let k=i32(floor(site));
 return reach-.8*level*mix(rollGatherGW(k,reach,way.y,eye.z),rollGatherGW(k+1,reach,way.y,eye.z),fract(site));}
fn meshVertexGW(i:u32){
 let column=i%385u;let row=i/385u;
 let eye=eyeB();let span=meshSpanGW();let stride=2.*span/384.;
 let turn=atan2(controls[9].x,controls[9].y);
 let angle=(round(turn/stride)+f32(column)-192.)*stride;
 let way=vec2f(sin(angle),-cos(angle));
 let even=1.5*(exp(f32(row)*.0149236)-1.)+.02;
 let reach=meshGatherGW(even,way,eye);
 let p=eye.xz+way*reach;
 let height=highB(p);
 var slope=vec2f(0.);
 if coastBlendB(p)>0.{
  let step_=.08+.012*reach;
  slope=(vec2f(highB(p+vec2f(step_,0.)),highB(p+vec2f(0.,step_)))-height)/step_;}
 var spot=vec3f(p.x,height,p.y);var normal=vec3f(-slope.x,1.,-slope.y);var u=0.;var amount=0.;
 let fade=(1.-smoothstep(30.,44.,reach))*smoothstep(1.6,4.,reach);
 if fade>0.&&coastBlendB(p)<1.{
  let front=rollFrontGW(p);
  let t=controls[1].x;
  let curl=rollCurlGW(spot,front,fade,t);
  if curl.amount>0.{
   let base=surfaceSlopeGW(p);let e=.04;
   let ahead=rollCurlGW(spot+vec3f(0.,base.y*e,e),front,fade,t).at;
   let behind=rollCurlGW(spot-vec3f(0.,base.y*e,e),front,fade,t).at;
   let side=rollCurlGW(spot+vec3f(e,base.x*e,0.),rollFrontGW(p+vec2f(e,0.)),fade,t).at;
   normal=cross((ahead-behind)*.5,side-curl.at);
   spot=curl.at;u=curl.u;amount=curl.amount;}}
 meshGW[2u*i]=vec4f(spot,bitcast<f32>(pack2x16snorm(clamp(slope*.25,vec2f(-1.),vec2f(1.)))));
 var packed=0u;if amount>0.{packed=packCurlGW(spot.z-p.y,u,amount);}
 meshGW[2u*i+1u]=vec4f(normalize(normal),bitcast<f32>(packed));}
fn packCurlGW(dz:f32,u:f32,amount:f32)->u32{
 let d=u32(round(saturate(dz/8.+.5)*65535.));
 return (d&65535u)|(u32(round(saturate(u)*255.))<<16u)|(u32(round(saturate(amount)*255.))<<24u);}

struct MeshSpotGW{@builtin(position) at:vec4f,@location(0) rel:vec3f,@location(1) slope:vec2f,@location(2) normal:vec3f,@location(3) curl:vec3f}
@vertex fn meshVertGW(@builtin(vertex_index) n:u32)->MeshSpotGW{
 let v=meshGW[2u*n];let extra=meshGW[2u*n+1u];
 let packed=bitcast<u32>(extra.w);
 var curl=vec3f(0.);if packed!=0u{curl=vec3f((f32(packed&65535u)/65535.-.5)*8.,f32((packed>>16u)&255u)/255.,f32(packed>>24u)/255.);}
 let eye=eyeB();let axes=controls[9];
 var at=v.xyz-eye;
 at.y-=alongGW(vec3f(0.),vec3f(1.,0.,0.),length(at.xz)).y;
 let ahead=vec3f(axes.x*axes.w,-axes.z,-axes.y*axes.w);let right=vec3f(axes.y,0.,axes.x);let up=vec3f(axes.x*axes.z,axes.w,-axes.y*axes.z);
 let lens=vec2f(controls[0].w,1.)*.52;
 return MeshSpotGW(vec4f(vec2f(dot(at,right),dot(at,up))/lens,.02,dot(at,ahead)),at,unpack2x16snorm(bitcast<u32>(v.w))*4.,extra.xyz,curl);}
fn packNormalGW(n:vec3f)->f32{
 let v=n/max(.00001,abs(n.x)+abs(n.y)+abs(n.z));var e=v.xz;
 if v.y<0.{e=(1.-abs(v.zx))*select(vec2f(-1.),vec2f(1.),v.xz>=vec2f(0.));}
 let c=vec2u(round(saturate(e*.5+.5)*4095.));
 return f32(c.x*4096u+c.y);}
fn unpackNormalGW(f:f32)->vec3f{
 let c=u32(f);let e=vec2f(f32(c>>12u),f32(c&4095u))/4095.*2.-1.;
 var v=vec3f(e.x,1.-abs(e.x)-abs(e.y),e.y);
 if v.y<0.{let k=(1.-abs(v.zx))*select(vec2f(-1.),vec2f(1.),v.xz>=vec2f(0.));v=vec3f(k.x,v.y,k.y);}
 return normalize(v);}
@fragment fn meshFragGW(spot:MeshSpotGW)->@location(0) vec4f{
 let l=length(spot.rel);
 if spot.curl.z>.004{return vec4f(l,packNormalGW(normalize(spot.normal)),spot.curl.x,floor(spot.curl.y*255.)+.99*saturate(spot.curl.z));}
 return vec4f(l,spot.slope,0.);}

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
 let turned=mat2x2f(.8,.6,-.6,.8)*p;
 let fine=rippleTapGW(p*1.37+t*vec2f(.07,.26),foot*351.)+rippleTapGW(turned*.93-t*vec2f(.145,-.156),foot*238.);
 let chop=rippleTapGW(turned*.31+t*vec2f(-.035,.132),foot*79.)+rippleTapGW(p.yx*.097+t*vec2f(.011,.031),foot*25.);
 return fine*.23*smoothstep(.003,.08,depth)+chop*.27*smoothstep(.12,.6,depth);}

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
 var sum=vec2f(0.);var total=0.;
 for(var k=0;k<25;k++){
  let at=(vec2f(node)+(vec2f(f32(k%5),f32(k/5))-2.)*.3)*CARRY_STEP_GW;
  let j=vec2i(floor((at-gridB()+16.)*12.));if any(j<vec2i(0))||any(j>=vec2i(384)){continue;}
  let n=idx(j);if shore[n].y<=.003{continue;}
  let gas=foamNowGW(n);let drive=fdGW(n);
  let weight=.00002+gas.y+gas.z;
  sum+=weight*mix(drive.xy,drive.zw,gas.z/max(.00001,gas.y+gas.z));total+=weight;}
 if total>0.{offset+=sum/total*passed;}
 foamCarryGW[i]=vec4f(offset,t,tag);}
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
  let seen=alongGW(e,r,l);let curled=found.w>0.;
  var q=seen;var u=0.;var amount=0.;if curled{q.z-=found.z;u=floor(found.w)/255.;amount=fract(found.w)/.99;}
  let edge=coastBlendB(q.xz);
  let base=terrainB(q.xz);let skin=min(.023,max(0.,base.w));
  var depth=mix(base.y,max(0.,q.y-base.x-skin),smoothstep(.014,.085,base.y));
  if curled{depth=mix(depth,base.y,saturate(amount*8.));q.y=mix(q.y,base.x+base.y,saturate(amount*8.));}
  var slope=found.yz;if curled{slope=surfaceSlopeGW(q.xz);}
  else if edge<1.{slope=mix(surfaceSlopeGW(q.xz),slope,edge);}
  var normal=normalize(vec3f(-slope.x,1.,-slope.y));
  if curled{
   var bent=unpackNormalGW(found.y);if dot(bent,r)>0.{bent=normalize(bent-r*(dot(bent,r)*1.6));}
   normal=normalize(mix(normal,bent,smoothstep(.02,.55,amount)));}
  let turned=smoothstep(.02,.3,amount);
  let lip=turned*smoothstep(.2,.36,u)*(1.-smoothstep(.56,.74,u));
  let barrel=turned*smoothstep(.44,.58,u)*(1.-smoothstep(.8,.96,u));
  let steep=min(3.,length(slope)+2.*turned);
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
  var gas=vec4f(0.);if foamHere&&edge<1.{gas=gasSmoothGW(q.xz+(swirlGW(q.xz,.5)*vec2f(2.8,1.6)+swirlGW(q.xz,1.7)*vec2f(.8,.5))*smoothstep(.04,.3,base.y),edge);}
  var joined=0.;if depth>.008&&l<60.{joined=joinedB(q.xz)*(1.-edge);}
  if depth>.002{
   let radial=distance(q.xz,controls[2].xy);
   var bend=vec2f(0.);if radial<15.9{bend=lensB(q.xz,0.).xy;}
   var fine=vec2f(0.);if l<45.{fine=windRippleGW(q.xz+turned*vec2f(0.,u*2.1-t*.5),t,footprint/max(.11,-r.y),depth)*(1.-smoothstep(24.,45.,l))*(1.+.6*turned);}
   fine*=1.-.95*max(.76*base.w/(.016+max(0.,base.w)),.88*smoothstep(.0014,.009,base.w));
   let tilt=bend*.82+fine;
   let n=normalize(normal+vec3f(-tilt.x,0.,-tilt.y)/(1.+l*.024));
   let mirrored=reflect(r,n);let facing=max(0.,dot(n,-r));let sheetDepth=smoothstep(.008,.126,depth);
   let fres=(.021+.88*pow(1.-facing,5.))*mix(.22,1.,sheetDepth);let spec=max(0.,dot(mirrored,sun));
   let roller=max(smoothstep(.012,.135,joined),smoothstep(.08,.4,1.-normal.y)*smoothstep(.1,.38,depth));
   var water=vec3f(.012,.134,.205);
   if l<35.{water=mix(waterBodyGW(q-vec3f(0.,skin,0.),r,normalize(mix(normal,n,.18+.42*roller)),depth,l,gas.x/(.038+max(0.,gas.x)),roller,e,base.x),water,smoothstep(21.,35.,l));}
   let soft=smoothstep(.003,.025,footprint);
   var seenSky=skyB(mirrored);if curled{seenSky=mix(seenSky,water*.9+vec3f(.01,.03,.04),turned*smoothstep(.04,-.22,mirrored.y));}
   col=mix(water,seenSky,fres*(1.-.5*barrel))+vec3f(1.,.65,.23)*mix(.12,1.,sheetDepth)*(9.*pow(spec,mix(990.,140.,soft))/(1.+6.*soft)+.52*pow(spec,30.));
   let face=smoothstep(.12,.6,steep)*smoothstep(.06,.3,depth)*(1.-smoothstep(27.,57.,l));
   if face>0.{
    let through=mix(vec3f(.008,.11,.17),vec3f(.1,.43,.4),smoothstep(.3,.95,normal.y))*(.6+.5*light);
    col=mix(col,through,face*(1.-fres)*.6);}
   let facet=(1.-smoothstep(.19,.79,depth))*(1.-.88*roller)*mix(.32,1.,sheetDepth)*dot(fine,vec2f(.18,-.98))*.7;
   col=col*clamp(1.+facet*1.7,.69,1.32)+vec3f(.68,.85,.94)*.16*smoothstep(.058,.19,facet);
   col=mix(damp,col,smoothstep(.002,.038,depth));
   if turned>0.{
    let cords=foamNoise(vec2f(q.x*8.+1.6*foamNoise(vec2f(q.x*2.1,u*7.-t*2.4)),u*13.-t*4.2));
    let backlit=vec3f(.06,.42,.34)*(.55+.6*cords)*smoothstep(-.3,.95,-r.z);
    col=mix(col,backlit+col*.25,lip*(1.-fres)*.62);
    col=mix(col,col*vec3f(.16,.4,.46)+vec3f(0.,.012,.018),barrel*.9*(1.-.3*cords));
    col*=1.+turned*(cords-.5)*.3;}

   var curlFoam=0.;
   if curled{
    let ragged=foamNoise(vec2f(q.x*3.7,t*1.9));
    curlFoam=turned*max(.82*smoothstep(.27+.12*ragged,.42,u)*(1.-smoothstep(.45,.54,u)),max(.62*smoothstep(.78,.92,u),.3*smoothstep(.08,.26,u)*(1.-smoothstep(.3,.45,u))));}
  if foamHere||curlFoam>0.{
    var falling=0.;if joined>.002{falling=max(0.,-jetColumnGW(q).w);}
    let crash=smoothstep(.008,.11,joined)*(.35+.65*smoothstep(.42,3.,falling));
    let shallows=1.-smoothstep(.1,.3,base.y);
    let mass=gas.y*mix(.3,1.7,max(shallows,crash))+gas.z*1.1;
    if mass>.00012||crash>.001||curlFoam>0.{
     let lace=foamMaterialGW(q.xz-vec2f(0.,q.y*.8),vec2f(0.,turned*(min(u,.5)-.5)*2.4),footprint);
     let present=smoothstep(.00012,.0012,mass+crash*.002)*max(smoothstep(.003,.009,base.y),smoothstep(.00012,.00047,gas.z)*smoothstep(.2,.36,base.z));
     let fill=max(max(mass/(mass+.009),crash*.76)*present*(1.-.45*lip),curlFoam);
     let soft=.035+min(.12,footprint*2.5);
     let cover=smoothstep(1.-fill-soft,1.-fill+soft,lace.field)*smoothstep(.02,.14,fill);
     let thick=smoothstep(1.-fill,1.-fill+.55,lace.field);
     let bubble=mix(lace.bubble,.55,smoothstep(.003,.015,footprint));
     let body=saturate(.08+light*.34+.3*thick-lace.lit*.9*(1.-smoothstep(.004,.02,footprint))+.14*normal.y);
     let milk=mix(vec3f(.2,.37,.42),vec3f(.975,.94,.884),body)*vec3f(1.29,1.25,1.22)*(.62+.42*bubble)*(1.-.3*barrel);
     col=mix(col,milk,cover*(.62+.34*thick)*(1.-smoothstep(25.,47.,l)));}}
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

import {ripplePicture,foamPicture} from './paint.js'

const COLUMNS=384,ROWS=384,MAP=512,ROLL_COLUMNS=256,ROLL_STEPS=24,ROLL_BASE=(COLUMNS+1)*(ROWS+1)
const GRID_INDICES=COLUMNS*ROWS*6,ROLL_INDICES=2*ROLL_COLUMNS*ROLL_STEPS*6

function meshIndices(){
 const out=new Uint32Array(GRID_INDICES+ROLL_INDICES),stride=COLUMNS+1
 let n=0
 for(let row=0;row<ROWS;row++)for(let column=0;column<COLUMNS;column++){
  const a=row*stride+column,b=a+stride
  out.set([a,b,a+1,a+1,b,b+1],n);n+=6
 }
 for(let strip=0;strip<2*ROLL_COLUMNS;strip++)for(let step=0;step<ROLL_STEPS;step++){
  const a=ROLL_BASE+strip*2*(ROLL_STEPS+1)+step,b=a+ROLL_STEPS+1
  out.set([a,a+1,b,b,a+1,b+1],n);n+=6
 }
 return out
}

export const buffers={
 meshGW:()=>(COLUMNS+1)*(ROWS+1)*16,
 meshIndexGW:meshIndices(),
 meshArgsGW:new Uint32Array([GRID_INDICES+ROLL_INDICES,1,0,0,0]),
 groundMapGW:()=>(MAP*MAP+6*ROLL_COLUMNS)*16
}

export const textures={
 hitMapGW:{size:1,format:'rgba16float'},
 meshDepthGW:{size:1,format:'depth32float'},
 rippleTileGW:{paint:ripplePicture,extent:[256,256],format:'rgba8unorm'},
 foamTileGW:{paint:foamPicture,extent:[512,512],format:'rgba8unorm'}
}

export const shader=`
var<storage,read_write> meshGW:array<vec4f>;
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
fn rollAtGW(k:i32,rank:u32)->vec4f{
 let e=groundMapGW[ROLL_GW+1024u+rollSlotGW(k,rank)];
 if e.w!=bitcast<u32>(k){return vec4f(0.);}
 return vec4f(bitcast<f32>(e.x),unpack2x16float(e.y),bitcast<f32>(e.z));}
fn rollMatchGW(k:i32,z:f32)->vec4f{
 let a=rollAtGW(k,0u);let b=rollAtGW(k,1u);
 let da=select(9.,abs(a.x-z),a.w>0.);let db=select(9.,abs(b.x-z),b.w>0.);
 if min(da,db)>.9{return vec4f(0.);}
 return select(a,b,db<da);}
fn rollOpenGW(front:vec4f)->f32{return smoothstep(.45,.95,front.y-front.z);}
fn rollCurveGW(a:vec2f,b:vec2f,c:vec2f,d:vec2f,u:f32)->vec2f{
 return .5*(2.*b+(c-a)*u+(2.*a-5.*b+4.*c-d)*u*u+(3.*b-a-3.*c+d)*u*u*u);}
fn rollLumpGW(x:f32,s:f32,t:f32)->f32{return foamNoise(vec2f(x*2.7,s*6.-t*4.4))+.55*foamNoise(vec2f(x*6.1+17.,s*13.-t*9.))-.775;}
fn rollMouthGW(x:f32,t:f32)->f32{return .3+.7*smoothstep(.28,.6,foamNoise(vec2f(x*.42-t*.9,x*.11+t*.23)));}
fn rollPointGW(x:f32,s:f32,front:vec4f,t:f32)->vec3f{
 let tall=front.y-front.z;let open_=rollOpenGW(front);
 let tip=foamNoise(vec2f(x*1.9+1.3*foamNoise(vec2f(x*.7,t*.9)),t*1.7));
 var knot=array<vec2f,6>(
  vec2f(-.95,.78),vec2f(-.52,1.1),mix(vec2f(-.02,1.12),vec2f(.22,1.3),open_),
  mix(vec2f(.36,.92),vec2f(.95,1.2),open_),mix(vec2f(.62,.5),vec2f(1.42,.86),open_),mix(vec2f(.82,-.06),vec2f(1.46,-.06+.16*tip+.62*rollMouthGW(x,t)),open_));
 let along=clamp(s,0.,1.)*5.;let n=min(4,i32(along));let u=along-f32(n);
 let here=rollCurveGW(knot[max(0,n-1)],knot[n],knot[n+1],knot[min(5,n+2)],u);
 let ahead=rollCurveGW(knot[max(0,n-1)],knot[n],knot[n+1],knot[min(5,n+2)],u+.05);
 let tangent=normalize(ahead-here);
 let throw_=.72+.56*foamNoise(vec2f(x*.85+3.,t*.8+x*.23));
 let swell_=rollLumpGW(x,s,t)*(.34-.14*open_)*smoothstep(.04,.3,s)*(1.-.6*smoothstep(.86,1.,s));
 var spot=here+vec2f(-tangent.y,tangent.x)*swell_;
 spot.x*=mix(1.,throw_,smoothstep(.25,.7,s));
 let grow=smoothstep(0.,.45,front.w);
 let size=min(tall,1.5);
 return vec3f(x,front.z+spot.y*tall*mix(.55,1.,grow)-(1.-grow)*.3*tall,front.x+spot.x*size*mix(.4,1.,grow));}

fn rollShadeGW(q:vec3f,r:vec3f,s:f32,rank:u32,t:f32,footprint:f32)->vec3f{
 let site=q.x*8.-.5;let k=i32(floor(site));
 var a=rollAtGW(k,rank);var b=rollMatchGW(k+1,a.x);
 if a.w<=0.{a=rollAtGW(k+1,rank);b=a;}
 if b.w<=0.{b=a;}
 let front=mix(a,b,fract(site));
 if front.w<=0.{return vec3f(.62,.72,.74);}
 let here=rollPointGW(q.x,s,front,t);
 let down=rollPointGW(q.x,min(1.,s+.025),front,t)-rollPointGW(q.x,max(0.,s-.025),front,t);
 let across=rollPointGW(q.x+.05,s,front,t)-here+vec3f(0.,(b.y-a.y)*.4*(1.-s),(b.x-a.x)*.4);
 var n=normalize(cross(down,across));
 let toward=dot(n,-r);if toward<0.{n=-n;}
 let inside=toward< -.22&&s>.38;
 let open_=rollOpenGW(front);let tall=front.y-front.z;
 let ripple=rippleTapGW(vec2f(q.x*.9,s*(1.+.5*tall)*.55-t*.8),footprint*230.)+rippleTapGW(vec2f(q.x*2.6+.3,s*(1.+.5*tall)*1.4-t*1.7),footprint*660.);
 n=normalize(n+vec3f(ripple.x,ripple.y*.6,ripple.y*.6)*.55);
 let sun=normalize(vec3f(.27,.46,-.93));let light=max(0.,dot(n,sun));
 let run=s*(1.+.5*tall);
 let coarse=foamTapGW(vec2f(q.x*.52,run*.34-t*.62),footprint*190.);
 let fine=foamTapGW(vec2f(q.x*1.21+.37,run*.9-t*1.55),footprint*420.);
 let cords=foamNoise(vec2f(q.x*11.+1.4*foamNoise(vec2f(q.x*2.6,run*2.-t*3.)),run*2.4-t*4.6));
 let field=.55*coarse.x+.33*fine.x+.12*cords;
 let fill=saturate(mix(.12,.82,smoothstep(.2,.8,s))+.3*(1.-open_)+.22*smoothstep(.86,1.,s)-.22*rollMouthGW(q.x,t)*open_*(1.-smoothstep(.82,.98,s)));
 let cover=smoothstep(1.-fill-.14,1.-fill+.14,field);
 let thin=smoothstep(.12,.55,s)*open_;
 var water=mix(vec3f(.008,.135,.16),vec3f(.05,.36,.31),thin*(.45+.55*smoothstep(-.2,.9,-r.z)));
 water*=.66+.68*cords;
 let flecks=foamTapGW(vec2f(q.x*3.1,run*1.9-t*3.1),footprint*1500.);
 water=mix(water,vec3f(.62,.76,.76),smoothstep(.74,.93,flecks.x)*.55*smoothstep(.1,.4,s));
 let fres=.021+.88*pow(1.-max(0.,dot(n,-r)),5.);
 water=mix(water,skyB(reflect(r,n)),fres*.8)+vec3f(1.,.65,.23)*1.6*pow(max(0.,dot(reflect(r,n),normalize(vec3f(.187,.068,-1.)))),90.);
 let body=saturate(.12+light*.34+.34*smoothstep(1.-fill,1.,field)+fine.z*.26+.16*n.y);
 var milk=mix(vec3f(.17,.34,.39),vec3f(.975,.94,.885),body)*vec3f(1.27,1.23,1.21)*(.62+.42*fine.y);
 let fold=.5+.62*rollLumpGW(q.x,s,t);
 milk*=mix(vec3f(.66,.76,.82),vec3f(1.06,1.04,1.02),saturate(fold*1.5-.2));
 let band=foamNoise(vec2f(q.x*1.35+foamNoise(vec2f(q.x*3.1,run)),run*3.4-t*4.4));
 milk*=mix(vec3f(.74,.83,.87),vec3f(1.05),smoothstep(.22,.62,band));
 var col=mix(water,milk,cover*.94);
 if inside{col=mix(vec3f(.003,.075,.085),vec3f(.025,.33,.29),smoothstep(.3,.95,s))*(.7+.6*cords)+milk*cover*.06*smoothstep(.6,1.,s);}
 col*=mix(.78,1.,smoothstep(0.,.22,s));
 return col;}

struct RollWashGW{shade:f32,wash:f32,face:f32}
fn rollWashAtGW(q:vec3f)->RollWashGW{
 var out=RollWashGW(0.,0.,0.);
 let site=q.x*8.-.5;let k=i32(floor(site));
 for(var rank=0u;rank<2u;rank++){
  let a=rollAtGW(k,rank);if a.w<=0.{continue;}
  var b=rollMatchGW(k+1,a.x);if b.w<=0.{b=a;}
  let front=mix(a,b,fract(site));
  let tall=max(.2,front.y-front.z);let rel=(q.z-front.x)/min(tall,1.5);
  let under=smoothstep(-.5,-.1,rel)*(1.-smoothstep(.6,1.25,rel))*(1.-smoothstep(.6,1.,(q.y-front.z)/tall));
  out.shade=max(out.shade,under*front.w*(.45+.55*rollOpenGW(front)));
  out.wash=max(out.wash,smoothstep(.55,1.05,rel)*(1.-smoothstep(1.2,3.1,rel))*front.w);
  out.face=max(out.face,smoothstep(-.7,-.2,rel)*(1.-smoothstep(.5,.9,rel))*front.w);}
 return out;}

fn meshSpanGW()->f32{
 let a=controls[9];let reach=vec2f(.52*controls[0].w,.52);
 if abs(a.z)>.001&&a.w<=abs(a.z)*reach.y{return 3.14159265;}
 let ahead=a.w-reach.y*abs(a.z);
 return min(3.14159265,ceil((atan2(reach.x,ahead)+.05)/.05)*.05);}
fn meshVertexGW(i:u32){
 if i<512u{rollScanGW(i);}
 let column=i%385u;let row=i/385u;
 let eye=eyeB();let span=meshSpanGW();let stride=2.*span/384.;
 let turn=atan2(controls[9].x,controls[9].y);
 let angle=(round(turn/stride)+f32(column)-192.)*stride;
 let reach=1.5*(exp(f32(row)*.0174109)-1.)+.02;
 let way=vec2f(sin(angle),-cos(angle));
 let p=eye.xz+way*reach;
 let height=highB(p);
 var slope=vec2f(0.);
 if coastBlendB(p)>0.{
  let step_=.08+.012*reach;
  slope=(vec2f(highB(p+vec2f(step_,0.)),highB(p+vec2f(0.,step_)))-height)/step_;}
 meshGW[i]=vec4f(p.x,height,p.y,bitcast<f32>(pack2x16snorm(clamp(slope*.25,vec2f(-1.),vec2f(1.)))));}

struct MeshSpotGW{@builtin(position) at:vec4f,@location(0) rel:vec3f,@location(1) slope:vec2f,@location(2) @interpolate(flat) kind:f32,@location(3) tear:vec3f}
@vertex fn meshVertGW(@builtin(vertex_index) n:u32)->MeshSpotGW{
 if n>=148225u{return rollVertGW(n-148225u);}
 let v=meshGW[n];
 return meshSpotGW(v.xyz,unpack2x16snorm(bitcast<u32>(v.w))*4.,1.);}
fn rollVertGW(n:u32)->MeshSpotGW{
 let step_=n%25u;let side=(n/25u)%2u;let strip=n/50u;let rank=strip/256u;
 let k=i32(floor(controls[2].x*8.))-128+i32(strip%256u);
 let a=rollAtGW(k,rank);let b=rollMatchGW(k+1,a.x);
 if a.w<=0.||b.w<=0.{return MeshSpotGW(vec4f(0.,0.,0.,1.),vec3f(0.),vec2f(0.),0.,vec3f(0.));}
 let s=f32(step_)/24.;
 let p=rollPointGW((f32(k)+.5+f32(side))/8.,s,select(a,b,side==1u),controls[1].x);
 return meshSpotGW(p,vec2f(s,f32(rank)),2.);}
fn meshSpotGW(p:vec3f,extra:vec2f,kind:f32)->MeshSpotGW{
 let eye=eyeB();let axes=controls[9];
 var at=p-eye;
 at.y-=alongGW(vec3f(0.),vec3f(1.,0.,0.),length(at.xz)).y;
 let ahead=vec3f(axes.x*axes.w,-axes.z,-axes.y*axes.w);let right=vec3f(axes.y,0.,axes.x);let up=vec3f(axes.x*axes.z,axes.w,-axes.y*axes.z);
 let lens=vec2f(controls[0].w,1.)*.52;
 let tear=vec3f(p.x*8.,extra.x*11.-controls[1].x*7.,extra.x);
 return MeshSpotGW(vec4f(vec2f(dot(at,right),dot(at,up))/lens,.02,dot(at,ahead)),at,extra,kind,tear);}
@fragment fn meshFragGW(spot:MeshSpotGW)->@location(0) vec4f{
 if spot.kind>1.5&&spot.tear.z>.9{
  if foamNoise(spot.tear.xy+vec2f(2.*foamNoise(spot.tear.xy*.4),0.))<(spot.tear.z-.9)*4.{discard;}}
 return vec4f(length(spot.rel),spot.slope,spot.kind);}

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

fn flowAtGW(p:vec2f)->vec2f{
 let g=(p-gridB()+16.)*12.-.5;let i=vec2i(floor(g));let w=fract(g);let a=vec2i(1,0);
 if any(i<vec2i(0))||any(i>=vec2i(383)){return vec2f(0.);}
 let flow=mix(mix(curGW(idx(i)).xy,curGW(idx(i+a)).xy,w.x),mix(curGW(idx(i+a.yx)).xy,curGW(idx(i+1)).xy,w.x),w.y);
 return flow/max(1.,length(flow)*1.4);}
fn foamTapGW(p:vec2f,footprint:f32)->vec3f{
 return textureSampleLevel(foamTileGW,repeatSampler,p,max(0.,log2(footprint))).xyz;}
fn foamFieldGW(p:vec2f,flow:vec2f,t:f32,footprint:f32)->vec3f{
 let phase=fract(t*.45);let other=fract(phase+.5);
 let first=foamTapGW((p-flow*(phase-.5)*2.2)*.37,footprint*190.);
 let second=foamTapGW((p-flow*(other-.5)*2.2)*.37+vec2f(.37,.61),footprint*190.);
 return mix(first,second,abs(phase*2.-1.));}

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
 else if found.w>1.5{
  col=hazeGW(rollShadeGW(alongGW(e,r,l),r,found.y,u32(found.z+.5),t,l*1.04/max(1.,camera.resolution.y)),r,l);}
 else{
  let q=alongGW(e,r,l);let edge=coastBlendB(q.xz);
  let base=terrainB(q.xz);let skin=min(.023,max(0.,base.w));
  let depth=mix(base.y,max(0.,q.y-base.x-skin),smoothstep(.014,.085,base.y));
  var slope=found.yz;
  if edge<1.{slope=mix(surfaceSlopeGW(q.xz),slope,edge);}
  let normal=normalize(vec3f(-slope.x,1.,-slope.y));
  let steep=length(slope);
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
  var gas=vec4f(0.);if foamHere&&edge<1.{gas=gasSmoothGW(q.xz,edge);}
  var joined=0.;if depth>.008&&l<60.{joined=joinedB(q.xz)*(1.-edge);}
  if depth>.002{
   let radial=distance(q.xz,controls[2].xy);
   var bend=vec2f(0.);if radial<15.9{bend=lensB(q.xz,0.).xy;}
   var fine=vec2f(0.);if l<45.{fine=windRippleGW(q.xz,t,footprint/max(.11,-r.y),depth)*(1.-smoothstep(24.,45.,l));}
   fine*=1.-.95*max(.76*base.w/(.016+max(0.,base.w)),.88*smoothstep(.0014,.009,base.w));
   let tilt=bend*.82+fine;
   let n=normalize(normal+vec3f(-tilt.x,0.,-tilt.y)/(1.+l*.024));
   let mirrored=reflect(r,n);let facing=max(0.,dot(n,-r));let sheetDepth=smoothstep(.008,.126,depth);
   let fres=(.021+.88*pow(1.-facing,5.))*mix(.22,1.,sheetDepth);let spec=max(0.,dot(mirrored,sun));
   let roller=max(smoothstep(.012,.135,joined),smoothstep(.08,.4,1.-normal.y)*smoothstep(.1,.38,depth));
   var water=vec3f(.012,.134,.205);
   if l<35.{water=mix(waterBodyGW(q-vec3f(0.,skin,0.),r,normalize(mix(normal,n,.18+.42*roller)),depth,l,gas.x/(.038+max(0.,gas.x)),roller,e,base.x),water,smoothstep(21.,35.,l));}
   let soft=smoothstep(.003,.025,footprint);
   col=mix(water,skyB(mirrored),fres)+vec3f(1.,.65,.23)*mix(.12,1.,sheetDepth)*(9.*pow(spec,mix(990.,140.,soft))/(1.+6.*soft)+.52*pow(spec,30.));
   let face=smoothstep(.12,.6,steep)*smoothstep(.06,.3,depth)*(1.-smoothstep(27.,57.,l));
   if face>0.{
    let through=mix(vec3f(.008,.11,.17),vec3f(.1,.43,.4),smoothstep(.3,.95,normal.y))*(.6+.5*light);
    col=mix(col,through,face*(1.-fres)*.6);}
   let facet=(1.-smoothstep(.19,.79,depth))*(1.-.88*roller)*mix(.32,1.,sheetDepth)*dot(fine,vec2f(.18,-.98))*.7;
   col=col*clamp(1.+facet*1.7,.69,1.32)+vec3f(.68,.85,.94)*.16*smoothstep(.058,.19,facet);
   col=mix(damp,col,smoothstep(.002,.038,depth));
   if steep>.22&&l<60.{col=cascadeGW(col,q,depth,light,t,footprint);}
  }
  var rolled=RollWashGW(0.,0.,0.);if depth>.002&&l<47.{rolled=rollWashAtGW(q);}
  if foamHere{
   var falling=0.;if joined>.002{falling=max(0.,-jetColumnGW(q).w);}
   let crash=smoothstep(.008,.11,joined)*(.35+.65*smoothstep(.42,3.,falling));
   let shallows=1.-smoothstep(.1,.3,base.y);
   let mass=gas.y*mix(.3,1.7,max(shallows,crash))+gas.z*1.1;
   if mass>.00012||crash>.001{
    let carried=q.xz+vec2f(0.,q.y*.6);
    let flow=flowAtGW(q.xz);
    let broad=foamFieldGW(carried,flow,t,footprint);
    let small=foamTapGW(mat2x2f(.8,.6,-.6,.8)*(carried-flow*.3)*1.63,footprint*834.);
    let fill=max(mass/(mass+.009),crash*.76);
    let field=mix(broad.x,small.x,.36);
    let cover=smoothstep(1.-fill-.1,1.-fill+.16,field)*smoothstep(.00012,.0012,mass+crash*.002);
    let bubble=mix(small.y,.55,smoothstep(.003,.015,footprint));
    let body=saturate(.04+light*.36+.4*smoothstep(1.-fill,1.,field)+small.z*.3);
    let milk=mix(vec3f(.16,.315,.36),vec3f(.975,.939,.882),body)*vec3f(1.31,1.27,1.24)*(.5+.6*bubble);
    let opacity=cover*(.29+.5*smoothstep(.001,.009,mass)+.06*crash)*max(smoothstep(.003,.009,base.y),smoothstep(.00012,.00047,gas.z)*smoothstep(.2,.36,base.z))*(1.-smoothstep(25.,47.,l));
    col=mix(col,milk,saturate(opacity));}}
  if rolled.wash+rolled.face>.001{
   let surge=foamTapGW(vec2f(q.x*.47,q.z*.36-q.y*.5-t*1.25),footprint*210.);
   let lace=foamTapGW(vec2f(q.x*1.13+.21,q.z*.95-q.y*1.3-t*2.6),footprint*480.);
   let field=.62*surge.x+.38*lace.x;
   let fill=max(rolled.wash*.74,rolled.face*.5);
   let cover=smoothstep(1.-fill-.08,1.-fill+.2,field)*smoothstep(.02,.2,fill)*smoothstep(.01,.06,depth);
   let white=mix(vec3f(.3,.5,.55),vec3f(1.22,1.15,1.06),saturate(.25+light*.4+lace.z*.45))*(.66+.36*lace.y);
   col=mix(col,white,cover*.86);}
  col=mix(col,vec3f(.008,.15,.16)+col*vec3f(.05,.13,.13)+vec3f(.09,.3,.27)*smoothstep(.42,.86,foamTapGW(vec2f(q.x*1.6,q.y*.5-t*1.9),footprint*480.).x),saturate(rolled.shade));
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

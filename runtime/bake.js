const NOISE = `
const TAU=6.28318530718;
@group(0) @binding(9) var<uniform> lim:vec4i;
fn hashU(v:u32)->u32{let s=v*747796405u+2891336453u;let w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
fn hash2(c:vec2i,seed:u32)->u32{return hashU(u32(c.x)+hashU(u32(c.y)+hashU(seed)));}
fn rnd(c:vec2i,seed:u32)->f32{return f32(hash2(c,seed)>>8u)/16777216.;}
fn rnd3(c:vec2i,seed:u32)->vec3f{let a=hash2(c,seed);let b=hashU(a);let d=hashU(b);return vec3f(vec3u(a,b,d)>>vec3u(8u))/16777216.;}
fn wrapi(c:vec2i,per:vec2i)->vec2i{return vec2i(vec2u(c+per*1024)%vec2u(per));}
fn noise(p:vec2f,per:vec2i,seed:u32)->f32{
 let i=vec2i(floor(p));let f=fract(p);let k=f*f*f*(f*(f*6.-15.)+10.);
 var v=vec4f(0.);
 for(var n=0;n<4+lim.x;n++){let o=vec2i(n&1,n>>1u);let h=hash2(wrapi(i+o,per),seed);
  v[n]=dot(vec2f(vec2u(h>>16u,h&65535u))/32767.5-1.,f-vec2f(o));}
 return 1.7*mix(mix(v.x,v.y,k.x),mix(v.z,v.w,k.x),k.y);}
fn fbm(uv:vec2f,freq:vec2i,octaves:i32,gain:f32,seed:u32)->f32{
 var sum=0.;var amp=1.;var total=0.;var f=freq;
 for(var o=0;o<octaves+lim.x;o++){sum+=amp*noise(uv*vec2f(f),f,seed+u32(o)*17u);total+=amp;amp*=gain;f*=2;}
 return sum/total;}
struct Cells{f1:f32,f2:f32,id:vec2i,to:vec2f}
fn cells(p:vec2f,per:vec2i,seed:u32)->Cells{
 let i=vec2i(floor(p));var best=Cells(9.,9.,vec2i(0),vec2f(0.));
 for(var y=-1;y<=1+lim.x;y++){for(var x=-1;x<=1+lim.x;x++){let c=i+vec2i(x,y);let w=wrapi(c,per);let h=rnd3(w,seed);
  let to=p-(vec2f(c)+.1+.8*h.xy);let d=length(to);
  if d<best.f1{best.f2=best.f1;best.f1=d;best.id=w;best.to=to;}else if d<best.f2{best.f2=d;}}}
 return best;}
fn rgb(r:f32,g:f32,b:f32)->vec3f{return vec3f(r,g,b)/255.;}
`;

const SAND = `
@group(0) @binding(0) var out:texture_storage_2d<rgba8unorm,write>;
fn pebbles(uv:vec2f,col:vec3f,freq:i32,chance:f32,seed:u32)->vec3f{
 var result=col;let p=uv*f32(freq);let i=vec2i(floor(p));
 for(var y=-1;y<=1+lim.x;y++){for(var x=-1;x<=1+lim.x;x++){let c=i+vec2i(x,y);let w=wrapi(c,vec2i(freq));let h=rnd3(w,seed);let k=rnd3(w,seed+1u);
  if h.z>chance{continue;}
  var d=p-(vec2f(c)+h.xy);let angle=k.x*TAU;let axis=vec2f(cos(angle),sin(angle));
  d=vec2f(dot(d,axis),dot(d,vec2f(-axis.y,axis.x))*(1.15+.6*k.y));
  let radius=(.0028+.0052*k.z*k.z)*f32(freq);
  let ragged=1.+.22*noise(uv*190.,vec2i(190),seed+3u);
  let r=length(d)/(radius*ragged);
  let shade=length(p-(vec2f(c)+h.xy)-vec2f(.55,.7)*radius)/radius;
  result*=1.-.38*(1.-smoothstep(.55,1.35,shade))*smoothstep(.8,1.05,r);
  if r<1.15{
   let pale=k.y<.62;
   var stone=select(rgb(104.,92.,80.),rgb(231.,207.,180.),pale);
   if pale&&k.x<.25{stone=rgb(214.,166.,132.);}
   if !pale&&k.x>.7{stone=rgb(146.,92.,52.);}
   let normal=(p-(vec2f(c)+h.xy))/radius;
   stone*=.92-.2*dot(normal,vec2f(.6,.75))+.1*noise(uv*420.,vec2i(420),seed+5u);
   result=mix(result,stone,1.-smoothstep(.86,1.12,r));}}}
 return result;}
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) g:vec3u){
 let size=textureDimensions(out);if any(g.xy>=size){return;}
 let uv=(vec2f(g.xy)+.5)/vec2f(size);
 let warp=fbm(uv,vec2i(3),4,.5,11u);let warpB=fbm(uv,vec2i(9),3,.55,23u);
 let fork=fbm(uv,vec2i(7),2,.5,29u);
 let phase=3.*uv.x+5.*uv.y+.95*warp+.3*warpB+.24*fork;
 let s=fract(phase);
 let wave=.82*(sin(TAU*s)+.34*sin(2.*TAU*s+1.3)+.12*sin(3.*TAU*s+.4))+.34*cos(TAU*s+.5);
 let strength=clamp(.82+.75*fbm(uv,vec2i(5),3,.5,31u),0.2,1.35);
 let broad=fbm(uv,vec2i(4),4,.6,41u);let mid=fbm(uv,vec2i(24),3,.6,43u);
 var col=rgb(201.,160.5,108.);
 col+=rgb(16.,16.5,14.5)*wave*strength+rgb(11.,12.,11.)*broad+rgb(8.,9.,9.)*mid;
 let clump=fbm(uv,vec2i(96),2,.6,47u);let fine=noise(uv*256.,vec2i(256),53u);
 let texel=rnd(vec2i(g.xy),59u)-.5;
 let rough=1.+.45*max(0.,-wave);
 col+=(rgb(17.,18.,18.)*clump+rgb(15.,16.,16.)*fine+rgb(16.,17.,18.)*texel)*rough;
 let emboss=noise(uv*170.,vec2i(170),61u)-noise((uv-vec2f(.0022,.0028))*170.,vec2i(170),61u);
 col+=rgb(17.,16.,14.)*emboss*rough;
 let grains=cells(uv*230.,vec2i(230),67u);let pick=rnd(grains.id,71u);
 let grit=grains.f1*(1.+.9*noise(uv*410.,vec2i(410),69u));
 if pick>.86{col=mix(col,rgb(238.,214.,174.),(1.-smoothstep(.22,.5,grit))*.8);}
 else if pick<.018{col=mix(col,rgb(128.,92.,56.),(1.-smoothstep(.1,.34,grit))*.5);}
 let shards=cells((uv+.004*vec2f(clump,fine))*vec2f(150.,190.),vec2i(150,190),75u);let shard=rnd(shards.id,77u);
 col+=rgb(31.,31.,28.)*(shard-.5)*smoothstep(.02,.3,shards.f2-shards.f1);
 col-=rgb(13.,13.,11.)*(1.-smoothstep(.02,.16,shards.f2-shards.f1))*smoothstep(-.2,.3,clump);
 let flakes=cells(uv*105.,vec2i(105),73u);let flake=rnd(flakes.id,79u);
 if flake>.93{let d=length(flakes.to*vec2f(1.,1.9));col=mix(col,rgb(232.,206.,170.),1.-smoothstep(.2,.34,d));}
 else if flake<.035{col=mix(col,rgb(92.,70.,50.),1.-smoothstep(.16,.3,flakes.f1));}
 col=rgb(200.4,160.6,109.)+(col-rgb(200.4,160.6,109.))*1.09;
 col=pebbles(uv,col,13,.34,83u);
 textureStore(out,g.xy,vec4f(clamp(col,vec3f(0.),vec3f(1.)),1.));}
`;

const ROCK_HEIGHT = `
@group(0) @binding(0) var<storage,read_write> heights:array<vec4f>;
@group(0) @binding(1) var<uniform> side:vec4u;
struct Facet{h:f32,edge:f32,tone:f32}
fn facet(uv:vec2f,freq:vec2i,shear:i32,seed:u32)->Facet{
 let q=vec2f(uv.x+f32(shear)*uv.y,uv.y)*vec2f(freq);
 let i=vec2i(floor(q));var best=9.;var id=vec2i(0);var to=vec2f(0.);var at_=vec2f(0.);
 for(var y=-1;y<=1+lim.x;y++){for(var x=-1;x<=1+lim.x;x++){let c=i+vec2i(x,y);let w=wrapi(c,freq);let h=rnd3(w,seed);
  let site=vec2f(c)+.08+.84*h.xy;let d=dot(q-site,q-site);if d<best{best=d;id=w;to=q-site;at_=site;}}}
 var edge=9.;
 for(var y=-2;y<=2+lim.x;y++){for(var x=-2;x<=2+lim.x;x++){let c=i+vec2i(x,y);let w=wrapi(c,freq);let h=rnd3(w,seed);
  let site=vec2f(c)+.08+.84*h.xy;let d=site-at_;if dot(d,d)<1e-5{continue;}
  edge=min(edge,dot(.5*(at_+site)-q,normalize(d)));}}
 let tilt=rnd3(id,seed+9u)-.5;
 return Facet(tilt.z*.6+dot(tilt.xy,to),edge,rnd(id,seed+4u));}
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) g:vec3u){
 let n=side.x;if g.x>=n||g.y>=n{return;}
 let uv=(vec2f(g.xy)+.5)/f32(n);
 let warp=vec2f(fbm(uv,vec2i(5),5,.55,101u),fbm(uv,vec2i(5),5,.55,103u));
 let jag=vec2f(fbm(uv,vec2i(22),4,.6,105u),fbm(uv,vec2i(22),4,.6,106u));
 let warped=uv+.038*warp+.011*jag;
 let big=facet(warped,vec2i(3,4),1,107u);let mid=facet(warped+.014*warp.yx,vec2i(8,7),-1,109u);let small=facet(warped+.012*jag.yx,vec2i(19,23),0,113u);
 let tiny=facet(warped+.007*jag,vec2i(53,47),1,115u);
 let ridge=1.-abs(fbm(uv+.04*warp,vec2i(6),5,.6,127u));
 let detail=fbm(uv,vec2i(20),5,.65,131u);let grain=fbm(uv,vec2i(128),3,.6,137u);
 let openBig=smoothstep(-.22,.12,fbm(uv,vec2i(6),3,.55,139u));
 let openMid=smoothstep(-.1,.2,fbm(uv,vec2i(7),3,.55,149u));
 let openSmall=smoothstep(.0,.24,fbm(uv,vec2i(11),3,.55,151u));
 let deep=(1.-smoothstep(.003,.034,big.edge+.02*fbm(uv,vec2i(40),3,.6,141u)))*openBig;
 let seam=(1.-smoothstep(.004,.045,mid.edge+.03*fbm(uv,vec2i(64),2,.6,143u)))*openMid;
 let hair=(1.-smoothstep(.01,.08,small.edge))*openSmall;
 let fault=(1.-smoothstep(.001,.007,abs(fract(warped.x*1.+warped.y*.0+.34*warped.y-.62)-.5)))*smoothstep(-.25,.15,fbm(uv,vec2i(3),3,.5,157u));
 let h=.047*big.h+.021*mid.h+.0085*small.h+.0028*tiny.h+.036*ridge*ridge+.016*detail+.034*fbm(uv+.05*warp,vec2i(3),3,.55,145u)+.0026*grain
  -.014*deep-.007*seam-.0028*hair-.012*fault;
 let crack=max(max(.92*deep,.72*seam),max(.45*hair,fault));
 heights[g.x+n*g.y]=vec4f(h,crack,fract(big.tone+.45*mid.tone),small.tone);}
`;

const ROCK_PAINT = `
@group(0) @binding(0) var<storage,read> heights:array<vec4f>;
@group(0) @binding(1) var<uniform> side:vec4u;
@group(0) @binding(2) var face:texture_storage_2d<rgba8unorm,write>;
@group(0) @binding(3) var relief:texture_storage_2d<rgba8unorm,write>;
fn at(p:vec2i)->f32{let n=i32(side.x);let q=((p%n)+n)%n;return heights[q.x+n*q.y].x;}
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) g:vec3u){
 let n=side.x;if g.x>=n||g.y>=n{return;}
 let p=vec2i(g.xy);let uv=(vec2f(g.xy)+.5)/f32(n);
 let here=heights[g.x+n*g.y];
 let du=(at(p+vec2i(1,0))-at(p-vec2i(1,0)))*.5*f32(n);
 let dv=(at(p+vec2i(0,1))-at(p-vec2i(0,1)))*.5*f32(n);
 let texel=vec2f(rnd(p,171u),rnd(p,173u))-.5;
 let slope=vec2f(-du,dv)*.228+texel*.045;
 let normal=normalize(vec3f(slope,1.));
 textureStore(relief,g.xy,vec4f(normal*.5+.5,1.));
 let wide=here.x-.125*(at(p+vec2i(9,0))+at(p-vec2i(9,0))+at(p+vec2i(0,9))+at(p-vec2i(0,9))+at(p+vec2i(26,26))+at(p-vec2i(26,26))+at(p+vec2i(26,-26))+at(p+vec2i(-26,26)));
 let w=vec2f(fbm(uv,vec2i(4),4,.55,181u),fbm(uv,vec2i(4),4,.55,183u));
 let zone=fbm(uv+.12*w,vec2i(3),5,.55,191u);let zoneB=fbm(uv+.08*w.yx,vec2i(5),5,.6,193u);
 var col=rgb(130.,103.,79.);
 col=mix(col,rgb(122.,88.,62.),smoothstep(.02,.32,zone));
 col=mix(col,rgb(128.,112.,94.),smoothstep(.04,.34,-zone));
 col=mix(col,rgb(163.,135.,103.),smoothstep(.12,.38,zoneB)*(.55+.45*here.z));
 col*=1.+.17*(here.z-.5)+.12*(here.w-.5);
 let mottle=fbm(uv+.02*w,vec2i(16),5,.68,197u);let speckle=fbm(uv,vec2i(72),3,.75,199u);
 col*=1.+.2*mottle+.17*speckle+.11*texel.x;
 let fleck=cells(uv*120.,vec2i(120),201u);
 let rough=fleck.f1*(1.+1.4*noise(uv*230.,vec2i(230),209u));
 if rnd(fleck.id,203u)>.9{col=mix(col,select(rgb(74.,54.,41.),rgb(172.,153.,128.),rnd(fleck.id,207u)>.55),(1.-smoothstep(.15,.55,rough))*.5);}
 let flakeA=smoothstep(.07,.1,fbm(uv+.03*w,vec2i(13),4,.62,213u));
 col*=1.+.17*(flakeA-.4)*smoothstep(-.1,.25,fbm(uv,vec2i(5),3,.55,217u));
 let flakeB=smoothstep(.16,.18,fbm(uv+.04*w.yx,vec2i(22),4,.62,219u));
 col=mix(col,col*vec3f(.78,.76,.74),flakeB*.55);
 col+=rgb(14.,3.,-6.)*fbm(uv+.1*w,vec2i(9),4,.6,211u);
 col*=1.+clamp(wide*7.5,-.2,.2);
 let steep=vec2f(-du,dv)*.3;
 col*=1.+clamp(dot(normalize(vec3f(steep,1.)),normalize(vec3f(-.45,.6,.66)))-.66,-.3,.22)*.55;
 col*=1.+.1*(here.w-.5);
 col=mix(col,rgb(68.,50.,38.),here.y*.62);
 let patchy=smoothstep(.08,.3,fbm(uv,vec2i(7),4,.6,223u));
 let lichen=smoothstep(.18,.42,fbm(uv+.02*w,vec2i(48),3,.65,227u))*patchy;
 col=mix(col,rgb(150.,146.,126.),lichen*.62);
 let yellow=smoothstep(.3,.46,fbm(uv,vec2i(80),2,.6,229u))*smoothstep(.1,.3,fbm(uv,vec2i(6),3,.6,233u));
 col=mix(col,rgb(157.,136.,62.),yellow*.75);
 col=rgb(130.9,104.9,80.4)+(col-rgb(130.9,104.9,80.4))*.92+rgb(8.4,7.9,6.3);
 textureStore(face,g.xy,vec4f(clamp(col,vec3f(0.),vec3f(1.)),1.));}
`;

const BARK = `
@group(0) @binding(0) var out:texture_storage_2d<rgba8unorm,write>;
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) g:vec3u){
 let size=textureDimensions(out);if any(g.xy>=size){return;}
 let uv=(vec2f(g.xy)+.5)/vec2f(size);
 let shake=noise(uv*vec2f(96.,48.),vec2i(96,48),301u);
 let x=uv+vec2f(.0035*noise(uv*vec2f(24.,40.),vec2i(24,40),303u),0.);
 let ringPos=uv.y*6.;let near=i32(round(ringPos));
 let ring=((near%6)+6)%6;
 let wobble=.085*noise(vec2f(uv.x*5.,f32(ring)+.5),vec2i(5,6),307u)+.038*noise(vec2f(uv.x*17.,f32(ring)+.5),vec2i(17,6),311u)+.016*shake;
 let d=ringPos-f32(near)-wobble;
 let thick=1.+.5*noise(vec2f(uv.x*9.,f32(ring)+.5),vec2i(9,6),313u);
 let blot=fbm(uv,vec2i(5,7),4,.6,317u);let blotB=fbm(uv,vec2i(4,9),4,.55,319u);
 var col=rgb(147.,123.,93.);
 col=mix(col,rgb(127.,95.,64.),smoothstep(.03,.34,blot));
 col=mix(col,rgb(146.,134.,115.),smoothstep(.06,.36,-blot));
 col=mix(col,rgb(184.,160.,126.),smoothstep(.16,.42,fbm(uv,vec2i(14,18),4,.65,323u))*.8);
 col*=1.+.2*blotB;
 let strand=noise(x*vec2f(192.,22.),vec2i(192,22),329u);
 let strandB=noise(x*vec2f(96.,11.)+vec2f(.37,.61),vec2i(96,11),331u);
 let strandC=noise(x*vec2f(384.,56.),vec2i(384,56),337u);
 let fibre=.62*strand+.5*strandB+.42*strandC;
 col*=1.+.37*fibre;
 let groove=smoothstep(.34,.68,noise(x*vec2f(80.,7.),vec2i(80,7),347u))*smoothstep(-.1,.3,noise(x*vec2f(20.,13.),vec2i(20,13),349u));
 col*=1.-.42*groove;
 let knot=cells(uv*vec2f(14.,6.),vec2i(14,6),353u);
 if rnd(knot.id,359u)>.975{let r=length(knot.to*vec2f(2.9,1.));col=mix(col,rgb(58.,42.,30.),1.-smoothstep(.16,.34,r+.06*shake));}
 let line=1.-smoothstep(.014,.047,abs(d)/thick);
 let soft=exp(-pow(d/(.13*thick),2.));
 let broken=.8+.4*noise(x*vec2f(64.,12.),vec2i(64,12),367u);
 col*=1.-.25*soft;
 col=mix(col,rgb(57.,45.,32.),clamp(line*broken,0.,.93));
 col*=1.+.13*exp(-pow((d-.14)/.09,2.))-.06*smoothstep(.55,1.,fract(ringPos-wobble));
 col+=vec3f(.15)*(rnd(vec2i(g.xy),373u)-.5);
 col=rgb(141.6,118.7,90.9)+(col-rgb(134.,111.,84.))*1.01;
 textureStore(out,g.xy,vec4f(clamp(col,vec3f(0.),vec3f(1.)),1.));}
`;

const LEAF = `
@group(0) @binding(0) var out:texture_storage_2d<rgba8unorm,write>;
struct Ink{col:vec3f,a:f32}
fn cover(d:f32,px:f32)->f32{return clamp(.5-d/px,0.,1.);}
fn over(base:Ink,col:vec3f,a:f32)->Ink{return Ink(mix(base.col,col,a),base.a+a*(1.-base.a));}
fn segment(p:vec2f,a:vec2f,b:vec2f)->vec2f{let d=b-a;let h=clamp(dot(p-a,d)/dot(d,d),0.,1.);return vec2f(length(p-a-d*h),h);}
fn tone(q:vec2f,seed:u32)->f32{return fbm(q,vec2i(7),4,.6,seed);}
fn frond(q:vec2f,px:f32)->Ink{
 let mottle=tone(q,401u);
 var ink=Ink(rgb(84.,117.,32.)*(1.+.3*mottle),0.);
 let cx=.508;let side=select(-1.,1.,q.x>=cx);let local=vec2f(abs(q.x-cx),q.y);
 for(var i=0;i<34+lim.x;i++){
  let t=(f32(i)+.5*select(.0,.8,side>0.))/34.;
  let h=rnd3(vec2i(i,i32(side)+2),409u);
  let root=vec2f(.004,mix(.915,.085,t));
  let angle=mix(.2,1.16,pow(t,1.3))-.3*(1.-smoothstep(.0,.16,t))+.09*(h.x-.5);
  let length_=(.43*(.58+.42*sin(3.14159*clamp(t*.82+.16,0.,1.)))*(1.-.72*smoothstep(.62,1.,t))*(.74+.26*smoothstep(.0,.2,t))+.035)*(.92+.16*h.y);
  let dir=vec2f(cos(angle),-sin(angle));
  let rel=local-root;let s=dot(rel,dir)/length_;
  if s<-.02||s>1.02{continue;}
  let across=dot(rel,vec2f(-dir.y,dir.x))-.035*length_*s*s*2.+.01*length_*sin(s*3.);
  let width=.0136*pow(max(0.,sin(3.14159*clamp(s*.86+.09,0.,1.))),.62)*(1.-.45*s);
  let a=cover(max(abs(across)-width,max(-s,s-1.)*length_),px);
  if a<=0.{continue;}
  var col=mix(rgb(56.,88.,13.),rgb(112.,142.,58.),h.z)*(1.+.34*mottle);
  col=mix(col,rgb(146.,166.,88.),(1.-smoothstep(.0,.3,abs(across)/(width+1e-4)))*.6);
  col*=1.+.16*sign(across)*side+.18*noise(vec2f(s*30.,across*700.),vec2i(4096),419u);
  ink=over(ink,col,a);}
 ink.col*=vec3f(.9,.95,.82);
 let stem=segment(q,vec2f(cx,.995),vec2f(cx,.06));
 ink=over(ink,rgb(161.,142.,42.)*(1.+.2*mottle)*(1.-.18*smoothstep(0.,.008,q.x-cx)),cover(stem.x-mix(.0105,.0015,stem.y),px));
 return ink;}
fn broadHalf(y:f32)->f32{
 var ys=array<f32,13>(.022,.05,.11,.19,.29,.41,.55,.69,.8,.88,.93,.958,.972);
 var ws=array<f32,13>(.004,.068,.15,.214,.262,.29,.306,.301,.292,.256,.17,.07,.008);
 if y<ys[0]||y>ys[12]{return -.05;}
 for(var i=1;i<13+lim.x;i++){if y<=ys[i]{return mix(ws[i-1],ws[i],(y-ys[i-1])/(ys[i]-ys[i-1]));}}
 return 0.;}
fn broad(q:vec2f,px:f32)->Ink{
 let cx=.502+.012*sin(q.y*3.);let dx=q.x-cx;let ax=abs(dx);
 let w=broadHalf(q.y)*(1.+.018*noise(q*23.,vec2i(23),431u));
 var d=ax-w;
 var tears=array<vec4f,7>(vec4f(.27,-1.,.13,.0),vec4f(.355,-1.,.075,0.),vec4f(.545,-1.,.19,0.),vec4f(.745,-1.,.06,0.),vec4f(.43,1.,.16,0.),vec4f(.53,1.,.11,0.),vec4f(.66,1.,.05,0.));
 for(var i=0;i<7+lim.x;i++){let t=tears[i];if sign(dx)!=t.y{continue;}
  let inward=(w-ax)/t.z;let line=q.y-t.x-.2*(ax-w);
  if inward<1.{d=max(d,(.015*(1.-clamp(inward,0.,1.))-abs(line))*.9);}}
 let slope=q.y+.3*ax+.09*ax*ax;
 let vein=noise(vec2f(slope*170.,ax*9.),vec2i(4096),433u);
 let veinB=noise(vec2f(slope*66.,ax*5.),vec2i(4096),439u);
 let fold=noise(vec2f(slope*11.,ax*3.5+select(0.,7.,dx>0.)),vec2i(4096),443u);
 var col=rgb(68.,109.,27.);
 col=mix(col,rgb(50.,87.,9.),smoothstep(-.05,.6,-fold));
 col=mix(col,rgb(102.,138.,56.),smoothstep(.22,.85,fold)*smoothstep(.02,.1,ax));
 col*=1.+.21*vein+.13*veinB+.11*tone(q,449u);
 col*=1.-.14*(1.-smoothstep(.0,.06,ax))+.07*select(-1.,1.,dx>0.);
 col=mix(col,rgb(122.,142.,36.),(1.-smoothstep(.0,.009,-d))*.75);
 var ink=Ink(col,cover(d,px));
 let t=clamp((q.y-.03)/.94,0.,1.);
 let rib=segment(q,vec2f(cx,.995),vec2f(.502+.012*sin(.09),.03));
 ink=over(ink,mix(rgb(188.,200.,84.),rgb(128.,151.,42.),smoothstep(.0,.012,dx+.003)),cover(ax-mix(.002,.017,t),px)*step(.03,q.y)*step(q.y,.97));
 ink=over(ink,rgb(138.,160.,48.),cover(abs(q.x-cx)-.013,px)*step(.955,q.y)*step(q.y,.996));
 return ink;}
fn fern(q:vec2f,px:f32)->Ink{
 let mottle=tone(q,457u);
 var ink=Ink(rgb(94.,137.,18.)*(1.+.25*mottle),0.);
 let cx=.505;let side=select(-1.,1.,q.x>=cx);let local=vec2f(abs(q.x-cx),q.y);
 for(var i=0;i<12+lim.x;i++){
  let t=f32(i)/11.;
  let h=rnd3(vec2i(i,i32(side)+2),461u);
  let root=vec2f(0.,mix(.845,.085,pow(t,.94))+.008*side*(1.-t));
  let angle=mix(.235,.74,pow(t,1.2))+.05*(h.x-.5);
  let length_=(.452*pow(1.-t,.9)+.028)*(.96+.08*h.y);
  let dir=vec2f(cos(angle),-sin(angle));
  let rel=local-root;let along=dot(rel,dir);let s=along/length_;
  if s<-.02||s>1.02{continue;}
  let across=dot(rel,vec2f(-dir.y,dir.x))+.018*sin(3.14159*s)*length_;
  let reach=(.06*(1.-.45*t))*pow(max(0.,1.-s),.62)+.0035;
  let ac=abs(across);
  let lobe=fract((along-ac*.62)/.0245);
  let round_=sqrt(max(0.,1.-pow(2.*lobe-1.,2.)));
  let tooth=abs(fract((along*.6+ac)/.0085)-.5)*2.;
  let width=reach*(.2+.8*round_)*(1.-.24*tooth*smoothstep(.006,.02,ac));
  let a=cover(max(ac-width,max(-s,s-1.)*length_),px);
  if a<=0.{continue;}
  var col=mix(rgb(72.,113.,6.),rgb(124.,163.,44.),h.z*.6+.4*s)*(1.+.3*mottle);
  col*=1.+.2*(round_-.5)-.1*tooth+.15*noise(q*260.,vec2i(260),463u);
  let pin=abs(fract((along-ac*.62)/.0245)-.5)*.0245;
  col=mix(col,rgb(143.,168.,54.),(1.-smoothstep(.0004,.0022,pin))*.55*step(ac,width*.8));
  col=mix(col,rgb(86.,103.,26.),1.-smoothstep(.001,.0038,ac));
  ink=over(ink,col,a);}
 let stem=segment(q,vec2f(cx,.995),vec2f(cx,.035));
 ink=over(ink,rgb(97.,105.,27.),cover(stem.x-mix(.0085,.0012,stem.y),px));
 return ink;}
fn bezier(p:vec2f,a:vec2f,b:vec2f,c:vec2f)->vec2f{
 var best=vec2f(9.,0.);var prior=a;
 for(var i=1;i<=14+lim.x;i++){let t=f32(i)/14.;let next=mix(mix(a,b,t),mix(b,c,t),t);let s=segment(p,prior,next);
  if s.x<best.x{best=vec2f(s.x,(f32(i-1)+s.y)/14.);}prior=next;}
 return best;}
fn round_(q:vec2f,px:f32)->Ink{
 let c=vec2f(.502,.458);let r=(q-c)/vec2f(.457,.43);
 let angle=atan2(r.x,-r.y);
 let edge=1.+.012*noise(vec2f(angle*7.,0.),vec2i(4096),467u)+.02*max(0.,cos(angle))-.06*exp(-pow((abs(angle)-3.14159)/.09,2.));
 let d=(length(r)-edge)*.44;
 let mottle=tone(q,479u);let pebbled=cells(q*75.,vec2i(75),487u);
 var col=rgb(49.,88.,15.);
 col=mix(col,rgb(32.,69.,4.),smoothstep(-.05,.4,-mottle));
 col*=1.-.17*smoothstep(.0,.3,q.x-c.x)*smoothstep(.0,.4,q.y-.3);
 col=mix(col,rgb(92.,124.,66.),smoothstep(.1,.55,fbm(q+vec2f(.0,.1),vec2i(3),3,.5,491u))*smoothstep(.75,.2,length(r-vec2f(-.35,-.4)))*.9);
 col*=1.+.34*(pebbled.f2-pebbled.f1-.25)+.14*noise(q*190.,vec2i(190),499u);
 let fine=cells(q*22.+.35*vec2f(noise(q*31.,vec2i(31),503u),noise(q*31.,vec2i(31),509u)),vec2i(22),521u);
 col=mix(col,rgb(108.,120.,52.),(1.-smoothstep(.01,.07,fine.f2-fine.f1))*.4);
 let mirrored=vec2f(abs(q.x-c.x),q.y);let side=select(0.,.014,q.x>c.x);
 var veins=9.;var glow=9.;
 var starts=array<f32,6>(.85,.75,.63,.5,.35,.19);
 var ctrls=array<vec2f,6>(vec2f(.17,.855),vec2f(.21,.71),vec2f(.21,.575),vec2f(.18,.42),vec2f(.13,.275),vec2f(.075,.135));
 var ends=array<vec2f,6>(vec2f(.4,.66),vec2f(.385,.47),vec2f(.355,.31),vec2f(.29,.185),vec2f(.2,.095),vec2f(.11,.055));
 for(var i=0;i<6+lim.x;i++){
  let v=bezier(mirrored,vec2f(0.,starts[i]+side),ctrls[i]+vec2f(0.,side),ends[i]+vec2f(0.,side));
  let w=mix(.0052,.0009,v.y);
  veins=min(veins,v.x-w);glow=min(glow,v.x-2.4*w);
  for(var k=1;k<4+lim.x;k++){let t=f32(k)*.24+.1;let a=vec2f(0.,starts[i]+side);let b=ctrls[i]+vec2f(0.,side);let e=ends[i]+vec2f(0.,side);
   let from_=mix(mix(a,b,t),mix(b,e,t),t);let twig=segment(mirrored,from_,from_+vec2f(.085,-.012-.012*f32(k)));
   veins=min(veins,twig.x-mix(.0017,.0002,twig.y));}}
 let rib=segment(q,vec2f(c.x,.93),vec2f(c.x,.04));
 veins=min(veins,rib.x-mix(.0095,.0014,rib.y));glow=min(glow,rib.x-mix(.022,.004,rib.y));
 col=mix(col,rgb(118.,131.,40.),(1.-smoothstep(-.004,.006,glow))*.5);
 col=mix(col,rgb(146.,86.,60.)*(1.+.14*noise(q*150.,vec2i(150),523u)),cover(veins,px*1.4));
 col=mix(col,rgb(124.,120.,38.),(1.-smoothstep(.0,.011,-d))*.7);
 var ink=Ink(col,cover(d,px));
 let stalk=segment(q,vec2f(c.x,.998),vec2f(c.x,.87));
 ink=over(ink,rgb(134.,60.,38.)*(1.-.22*smoothstep(.0,.01,q.x-c.x)),cover(stalk.x-.0125,px));
 return ink;}
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) g:vec3u){
 let size=textureDimensions(out);if any(g.xy>=size){return;}
 let uv=(vec2f(g.xy)+.5)/vec2f(size);
 let q=fract(uv*2.);let tile=vec2u(uv*2.);let px=2./f32(size.x);
 var ink:Ink;
 if tile.y==0u{if tile.x==0u{ink=frond(q,px);}else{ink=broad(q,px);}}
 else{if tile.x==0u{ink=fern(q,px);}else{ink=round_(q,px);}}
 textureStore(out,g.xy,vec4f(clamp(ink.col,vec3f(0.),vec3f(1.)),clamp(ink.a,0.,1.)));}
`;

const SKY = `
@group(0) @binding(0) var out:texture_storage_2d<rgba8unorm,write>;
const ROWS=array<f32,18>(0.,.1,.2,.3,.4,.5,.6,.68,.75,.8,.85,.88,.91,.94,.955,.97,.985,1.);
const GRADIENT=array<u32,108>(
 0x2b5289u,0x2b5289u,0x2b5289u,0x2b5289u,0x2b5289u,0x2b5289u,
 0x30578eu,0x31598eu,0x30578du,0x2f578eu,0x2c578fu,0x2a558du,
 0x3a6296u,0x3b6397u,0x3b6396u,0x3f6396u,0x315a91u,0x3d5e94u,
 0x4a6e9fu,0x4b6e9fu,0x51709fu,0x41699cu,0x3b649au,0x5f71a0u,
 0x667da6u,0x657da6u,0x5e7aa5u,0x5877a4u,0x5873a2u,0x3968a0u,
 0x8990acu,0x838caau,0x7a88a9u,0x7b83a6u,0x5275a5u,0x4371a5u,
 0xac9faau,0xa79cabu,0xa69aa9u,0x998ea2u,0x727b9eu,0x6281aau,
 0xceaaa3u,0xcaa9a5u,0xb9a3a8u,0x9a8392u,0x6c799bu,0x66799cu,
 0xe6b197u,0xe4b096u,0xc39a93u,0xb69fa1u,0x6c7391u,0x646c8du,
 0xf2b388u,0xf0b188u,0xcf9882u,0x8d7486u,0x746a85u,0x7e6c85u,
 0xfecf66u,0xf5ad75u,0xdb9c79u,0x95717du,0x8f7b88u,0x666383u,
 0xfdc35au,0xf2a062u,0xd7916du,0x996f74u,0x8a6f80u,0x5e5c7cu,
 0xfecc54u,0xfcb458u,0xdd8a65u,0xa77271u,0x7f697cu,0x685f7cu,
 0xfde353u,0xf9944du,0xd27d5fu,0xa96f6cu,0x846779u,0x77647bu,
 0xfee54bu,0xfca044u,0xe88756u,0xb77468u,0x956c75u,0x876a7cu,
 0xfeed6au,0xfd9f3eu,0xf6914du,0xd78060u,0xa87171u,0x8a6b7cu,
 0xfef19fu,0xfc9740u,0xf28d4eu,0xd98060u,0xab7170u,0x816b7fu,
 0xf8a63cu,0xf59246u,0xe98652u,0xc87b63u,0x9f7070u,0x7b6a7fu);
fn unpackRgb(v:u32)->vec3f{return vec3f(f32(v>>16u),f32((v>>8u)&255u),f32(v&255u))/255.;}
fn gradientAt(row:u32,du:f32)->vec3f{
 var stops=array<f32,6>(0.,.04,.1,.2,.35,.5);
 var i=0u;while i<4u&&du>stops[i+1u]{i++;}
 let f=smoothstep(0.,1.,clamp((du-stops[i])/(stops[i+1u]-stops[i]),0.,1.));
 let soft=mix(f,clamp((du-stops[i])/(stops[i+1u]-stops[i]),0.,1.),.6);
 return mix(unpackRgb(GRADIENT[row*6u+i]),unpackRgb(GRADIENT[row*6u+i+1u]),soft);}
fn gradient(du:f32,v:f32)->vec3f{
 var rows=ROWS;var i=0u;while i<16u&&v>rows[i+1u]{i++;}
 let f=clamp((v-rows[i])/(rows[i+1u]-rows[i]),0.,1.);
 return mix(gradientAt(i,du),gradientAt(i+1u,du),f);}
fn wrapX(d:f32)->f32{return d-1920.*round(d/1920.);}
fn wnoise(p:vec2f,scale:vec2f,seed:u32)->f32{
 let per=max(1,i32(round(1920./scale.x)));
 return noise(vec2f(p.x/1920.*f32(per),p.y/scale.y),vec2i(per,4096),seed);}
fn wfbm(p:vec2f,scale:vec2f,octaves:i32,gain:f32,seed:u32)->f32{
 var sum=0.;var amp=1.;var total=0.;var s=scale;
 for(var o=0;o<octaves;o++){sum+=amp*wnoise(p,s,seed+u32(o)*13u);total+=amp;amp*=gain;s*=.5;}
 return sum/total;}
const SCALES=array<vec2f,20>(vec2f(240.,90.),vec2f(90.,40.),vec2f(220.,9.),vec2f(80.,80.),vec2f(80.,80.),vec2f(96.,30.),vec2f(60.,60.),vec2f(60.,60.),vec2f(16.,16.),vec2f(16.,16.),vec2f(9.,6.),vec2f(52.,26.),vec2f(17.,13.),vec2f(52.,26.),vec2f(17.,13.),vec2f(160.,80.),vec2f(21.,9.),vec2f(150.,60.),vec2f(16.,4.),vec2f(70.,3.5));
const OCTAVES=array<i32,20>(4,1,4,1,1,5,3,3,2,2,3,4,4,4,4,1,4,3,3,3);
const GAINS=array<f32,20>(.55,1.,.6,1.,1.,.62,.55,.55,.6,.6,.6,.6,.65,.6,.65,1.,.65,.5,.6,.6);
const SEEDS=array<u32,20>(501u,503u,509u,511u,513u,517u,601u,607u,613u,617u,521u,801u,809u,801u,809u,811u,821u,823u,827u,829u);
fn puff(p:vec2f,seed:u32)->f32{
 let i=vec2i(floor(p));var best=2.;
 for(var y=-1;y<=1+lim.x;y++){for(var x=-1;x<=1+lim.x;x++){let c=i+vec2i(x,y);let h=rnd3(c,seed);
  best=min(best,length(p-vec2f(c)-h.xy)-.18*h.z);}}
 return clamp(1.-best*best*1.25,0.,1.);}
struct Cloud{field:f32,base:f32}
fn cumulusField(l:vec2f,r:vec2f,seed:u32,fine:bool)->f32{
 var warp=vec2f(0.);
 for(var j=0;j<2+lim.x;j++){warp[j]=noise(l/23.,vec2i(4096),seed+1u+u32(j));}
 let q=l+warp*8.;
 var body=-1.;
 for(var i=0;i<9+lim.x;i++){let h=rnd3(vec2i(i,7),seed);let k=rnd3(vec2i(i,11),seed);
  var centre=vec2f((h.x-.5)*1.5,(h.y-.62)*.95);var radius=.27+.3*h.z;
  if i==0{centre=vec2f(0.,.08);radius=.66;}
  if i==1{centre=vec2f(-.48,.3);radius=.42;}
  if i==2{centre=vec2f(.46,.28);radius=.44;}
  let d=(q/r-centre)*vec2f(1.,r.y/r.x*1.22);
  body=max(body,1.-length(d)/(radius*(1.-.18*abs(centre.x))));}
 var scales=vec4f(.19*r.x+7.,.085*r.x+3.5,.036*r.x+2.2,.018*r.x+1.6);var weights=vec4f(.46,.23,.13,.07);
 var f=body;
 for(var j=0;j<select(2,4,fine)+lim.x;j++){f+=weights[j]*(puff(q/scales[j],seed+3u+u32(j))-.55);}
 f+=select(0.,.16,fine)*fbm(q/97.+.5,vec2i(64),3,.6,seed+6u);
 var floor_=r.y*.62;
 for(var j=0;j<2+lim.x;j++){floor_+=select(4.,9.,j==0)*noise(vec2f(q.x/select(9.,31.,j==0),0.),vec2i(4096),seed+8u+u32(j));}
 return f-max(0.,q.y-floor_)/(r.y*.2);}
struct Stroke{a:vec2f,b:vec2f,w:vec2f,strength:f32,bend:f32}
fn cirrus(p:vec2f,warp:vec2f,fine:vec2f)->vec2f{
 var strokes=array<Stroke,17>(
  Stroke(vec2f(196.,8.),vec2f(590.,318.),vec2f(16.,46.),1.,18.),
  Stroke(vec2f(20.,70.),vec2f(285.,280.),vec2f(14.,40.),.82,-22.),
  Stroke(vec2f(-90.,130.),vec2f(250.,262.),vec2f(22.,34.),.8,10.),
  Stroke(vec2f(330.,200.),vec2f(700.,362.),vec2f(30.,40.),.95,-14.),
  Stroke(vec2f(478.,66.),vec2f(668.,222.),vec2f(36.,22.),.92,26.),
  Stroke(vec2f(596.,58.),vec2f(676.,180.),vec2f(26.,24.),.8,-10.),
  Stroke(vec2f(766.,188.),vec2f(886.,250.),vec2f(17.,13.),.8,6.),
  Stroke(vec2f(880.,258.),vec2f(1082.,362.),vec2f(9.,19.),.66,10.),
  Stroke(vec2f(1062.,96.),vec2f(1352.,372.),vec2f(19.,55.),1.,34.),
  Stroke(vec2f(1150.,104.),vec2f(1322.,300.),vec2f(12.,26.),.9,8.),
  Stroke(vec2f(1350.,44.),vec2f(1420.,272.),vec2f(34.,20.),.85,-36.),
  Stroke(vec2f(1540.,28.),vec2f(1424.,190.),vec2f(20.,30.),.7,18.),
  Stroke(vec2f(1262.,392.),vec2f(1660.,192.),vec2f(52.,11.),.93,-10.),
  Stroke(vec2f(1556.,268.),vec2f(1935.,84.),vec2f(28.,44.),.9,16.),
  Stroke(vec2f(1676.,184.),vec2f(1930.,150.),vec2f(9.,30.),.8,-6.),
  Stroke(vec2f(700.,372.),vec2f(975.,480.),vec2f(20.,34.),.55,-12.),
  Stroke(vec2f(1090.,470.),vec2f(1500.,350.),vec2f(30.,24.),.62,14.));
 var cover_=0.;var warm=0.;
 let curl=p+warp*9.+fine*.5;
 for(var i=0;i<17+lim.x;i++){
  let s=strokes[i];let d=s.b-s.a;let len=length(d);let dir=d/len;
  let rel=vec2f(wrapX(curl.x-s.a.x-d.x*.5)+d.x*.5,curl.y-s.a.y);
  let along=dot(rel,dir)/len;
  if along<-.15||along>1.15{continue;}
  let across=dot(rel,vec2f(-dir.y,dir.x))-s.bend*sin(3.14159*clamp(along,0.,1.));
  let width=1.28*mix(s.w.x,s.w.y,clamp(along,0.,1.))*(1.+.35*noise(vec2f(along*5.,f32(i)),vec2i(4096),619u));
  let t=across/width;
  if abs(t)>2.6{continue;}
  let u=along*len;let flare=u-abs(across)*1.7;
  var at=array<vec2f,3>(vec2f(flare/88.,across/7.5+f32(i)*17.),vec2f(u/70.,across/5.+f32(i)*31.),vec2f(flare/16.,across/2.7+f32(i)*13.));
  var fibres=vec3f(0.);
  for(var j=0;j<3+lim.x;j++){fibres[j]=noise(at[j],vec2i(4096),631u+u32(j)*8u);}
  let barb=fibres.x;let fil=fibres.y;
  let fluff=fbm(vec2f(flare,across*2.3)/640.+f32(i)*.13,vec2i(22),4,.65,643u);
  let env=smoothstep(-.12,.22,along)*(1.-smoothstep(.76,1.12,along))*exp(-t*t*.95);
  let grain_=fibres.z;
  let body=env*(.9+.5*barb+.66*fil+1.3*fluff+.28*grain_)+.16*env;
  let a=smoothstep(.04,1.24,body)*s.strength;
  cover_=cover_+a*(1.-cover_);
  warm=max(warm,a*exp(-pow((t+.18)*1.9,2.))*smoothstep(.1,.6,along));}
 return vec2f(cover_,warm);}
struct Puffy{c:vec2f,r:vec2f,warm:f32,alpha:f32}
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) g:vec3u){
 let size=textureDimensions(out);if any(g.xy>=size){return;}
 let uv=(vec2f(g.xy)+.5)/vec2f(size);let p=uv*vec2f(1920.,640.);
 let du=abs(uv.x-.5);
 let near=exp(-du*du/(.17*.17));
 var col=gradient(du,uv.y);
 var n:array<f32,20>;
 for(var k=0;k<20+lim.x;k++){
  var offset=vec2f(0.);
  if k==2{offset=vec2f(0.,6.*n[1]);}
  if k==5{offset=22.*vec2f(n[3],n[4]);}
  if k==13||k==14{offset=vec2f(0.,-5.);}
  n[k]=wfbm(p+offset,SCALES[k],OCTAVES[k],GAINS[k],SEEDS[k]);}
 col*=1.+.012*n[0];
 let low=smoothstep(.62,.93,uv.y);
 let band=n[2];
 let veil=smoothstep(.02,.42,band)*low*(1.-smoothstep(.97,1.,uv.y));
 col=mix(col,mix(rgb(168.,122.,132.),rgb(255.,186.,98.),near),veil*.42);
 let haze=n[5];
 let hazeArea=smoothstep(.45,.66,uv.y)*(1.-smoothstep(.9,.97,uv.y));
 col=mix(col,mix(rgb(192.,152.,156.),rgb(255.,206.,128.),near),smoothstep(.06,.4,haze)*hazeArea*.55);
 let ci=cirrus(p,vec2f(n[6],n[7]),vec2f(n[8],n[9]));
 let height=smoothstep(.12,.72,uv.y);
 var thin=mix(rgb(158.,146.,176.),rgb(196.,159.,171.),height);
 var lit=mix(rgb(222.,170.,165.),rgb(255.,195.,139.),height);
 thin=mix(thin,rgb(255.,205.,150.),near*low);lit=mix(lit,rgb(255.,226.,148.),near*low);
 let flecks=n[10];
 let cirrusColour=mix(thin,lit,clamp(ci.y*1.25+.3*flecks,0.,1.));
 col=mix(col,cirrusColour,clamp(ci.x*(.9+.25*flecks),0.,.93));
 var list=array<Puffy,25>(
  Puffy(vec2f(1830.,452.),vec2f(88.,48.),.3,1.),
  Puffy(vec2f(10.,447.),vec2f(62.,44.),.2,1.),
  Puffy(vec2f(123.,412.),vec2f(108.,86.),.62,1.),
  Puffy(vec2f(190.,458.),vec2f(62.,28.),.4,.92),
  Puffy(vec2f(352.,440.),vec2f(34.,11.),.0,.8),
  Puffy(vec2f(478.,472.),vec2f(94.,60.),.45,1.),
  Puffy(vec2f(538.,418.),vec2f(32.,27.),.1,.9),
  Puffy(vec2f(654.,423.),vec2f(76.,50.),.75,1.),
  Puffy(vec2f(792.,486.),vec2f(58.,37.),.7,1.),
  Puffy(vec2f(640.,538.),vec2f(72.,43.),.3,1.),
  Puffy(vec2f(973.,531.),vec2f(66.,22.),.85,1.),
  Puffy(vec2f(1095.,494.),vec2f(31.,27.),.85,1.),
  Puffy(vec2f(1246.,494.),vec2f(78.,58.),.72,1.),
  Puffy(vec2f(1340.,501.),vec2f(30.,31.),.35,1.),
  Puffy(vec2f(1360.,449.),vec2f(32.,16.),.1,.85),
  Puffy(vec2f(1578.,445.),vec2f(148.,100.),.6,1.),
  Puffy(vec2f(1738.,366.),vec2f(58.,44.),.8,.96),
  Puffy(vec2f(1494.,540.),vec2f(104.,30.),.2,.95),
  Puffy(vec2f(55.,535.),vec2f(100.,44.),.55,1.),
  Puffy(vec2f(180.,556.),vec2f(76.,30.),.2,.95),
  Puffy(vec2f(600.,562.),vec2f(60.,19.),.2,.9),
  Puffy(vec2f(1322.,548.),vec2f(52.,33.),.3,1.),
  Puffy(vec2f(1878.,534.),vec2f(84.,42.),.5,1.),
  Puffy(vec2f(1765.,569.),vec2f(92.,28.),.25,.95),
  Puffy(vec2f(808.,564.),vec2f(70.,12.),.3,.85));
 for(var i=0;i<25+lim.x;i++){
  let c=list[i];let l=vec2f(wrapX(p.x-c.c.x),p.y-c.c.y);
  let reachX=c.r.x*1.6+22.;let reachY=c.r.y*1.6+30.;
  if abs(l.x)>reachX||abs(l.y)>reachY{continue;}
  let inside=(1.-smoothstep(.72,1.,abs(l.x)/reachX))*(1.-smoothstep(.72,1.,abs(l.y)/reachY));
  let seed=700u+u32(i)*19u;
  let f=cumulusField(l,c.r,seed,true);
  let scatter=fbm(l/61.+.5,vec2i(64),4,.7,seed+10u);
  let around=1.-smoothstep(.0,.55,-f);
  let wisp=smoothstep(.22,.5,scatter)*around*.55*inside;
  if f<=-.1&&wisp<=0.{continue;}
  let side=select(-1.,1.,wrapX(960.-c.c.x)>0.);
  let toward=normalize(vec2f(side*.85,-.55));
  let step_=4.+.09*c.r.x;
  var taps=array<vec2f,4>(toward*step_,vec2f(side*.35,1.)*step_*.9,vec2f(0.),-toward*step_*.45);
  var probe=vec4f(0.);
  for(var k=0;k<4+lim.x;k++){probe[k]=cumulusField(l+taps[k],c.r,seed,false);}
  let fs=probe.x;let fd=probe.y;let fc=probe.z;
  let grain_=f-fc;
  let rim=clamp((fc-fs)*2.6,0.,1.);
  let under=clamp((fc-fd)*1.6,0.,1.);
  let edge=1.-smoothstep(.02,.42,f);
  let closeness=1.-clamp(abs(wrapX(960.-c.c.x))/900.,0.,1.);
  let deep=clamp(c.c.y/600.,0.,1.);
  var shadow=mix(rgb(104.,94.,132.),rgb(152.,101.,113.),closeness*deep);
  shadow=mix(shadow,rgb(214.,128.,98.),smoothstep(.72,.98,closeness)*deep);
  let bright=mix(mix(rgb(218.,151.,132.),rgb(244.,172.,108.),closeness),rgb(252.,203.,132.),rim*rim);
  let relief=probe.w-fc;
  let sunward=clamp(.5+.55*l.x/c.r.x*side-.62*l.y/c.r.y,0.,1.);
  var pair=vec2f(0.);
  for(var k=0;k<2+lim.x;k++){pair[k]=puff((l+toward*select(-3.,3.,k==0))/(.1*c.r.x+4.),seed+4u);}
  let lumps=pair.x-pair.y;
  var body=mix(shadow,mix(shadow,bright,.34),smoothstep(.6,1.2,sunward+.18*lumps));
  body=mix(body,rgb(108.,94.,130.),smoothstep(.0,.9,l.y/c.r.y)*.45*(1.-closeness*.6));
  body*=1.+.075*clamp(-lumps*2.,-1.,1.)*(.3+sunward)+.04*clamp(relief*3.,-1.,1.)+.05*fbm(l/83.+.3,vec2i(64),3,.6,seed+12u);
  let glow=clamp(rim*smoothstep(.2,.95,sunward)*1.15+max(0.,-lumps)*.3*smoothstep(.65,1.,sunward)*c.warm,0.,1.);
  body=mix(body,bright,glow*(.6+.4*c.warm));
  body*=1.+clamp(grain_*.9,-.11,.11);
  body=mix(body,rgb(240.,146.,101.),under*.62*(.45+closeness*.55));
  body=mix(body,col,.1+.22*edge*(1.-rim)+.22*smoothstep(.82,.97,uv.y));
  var alpha=smoothstep(-.02,.09,f)*inside*c.alpha*(1.-.18*edge*smoothstep(.0,.3,scatter));
  if wisp>alpha{col=mix(col,mix(shadow,bright,clamp(rim+.35*sunward,0.,1.)),wisp);}
  col=mix(col,body,alpha);}
 let ridge=n[11];let crest=n[12];
 let bumps=puff(vec2f(p.x/1920.*96.,p.y/17.),831u)-.55;
 let shelf=exp(-pow((p.y-561.-9.*ridge+11.*bumps)/(23.+11.*n[15]),2.));
 let gap=smoothstep(.03,.2,du);
 let mass=shelf*(.74+1.1*ridge+.8*crest+.5*bumps)*(.3+.7*gap);
 let cloud=smoothstep(.3,.6,mass)*(.8+.3*smoothstep(-.3,.3,n[16]));
 let crestLight=cloud*(1.-smoothstep(.4,1.,shelf*(.62+1.1*n[13]+.8*n[14])*(.3+.7*gap)));
 var shelfColour=mix(rgb(108.,90.,124.),rgb(176.,100.,104.),near);
 shelfColour=mix(shelfColour,mix(rgb(218.,148.,122.),rgb(255.,184.,92.),near),clamp(crestLight*.8,0.,.75));
 col=mix(col,shelfColour,cloud*(.82-.2*smoothstep(560.,592.,p.y)));
 let dots=n[16];
 let dotArea=smoothstep(.7,.8,uv.y)*(1.-smoothstep(.93,.96,uv.y))*smoothstep(.0,.25,n[17]);
 col=mix(col,mix(rgb(137.,113.,143.),rgb(228.,132.,86.),near),smoothstep(.24,.4,dots)*dotArea*.8);
 let glitter=n[18];
 let glitterArea=exp(-du*du/(.08*.08))*exp(-pow((uv.y-.945)/.03,2.));
 col=mix(col,rgb(255.,231.,130.),smoothstep(.12,.4,glitter)*glitterArea*.8);
 let sun=(p-vec2f(961.,628.))*vec2f(1.,1.45);let r=length(sun);
 col*=vec3f(.99,.993,1.);
 col=mix(col,rgb(255.,222.,70.),exp(-pow(length(sun*vec2f(.45,1.))/34.,2.))*.6);
 col=mix(col,rgb(255.,249.,196.),1.-smoothstep(5.,19.,r));
 col+=rgb(60.,48.,10.)*exp(-pow(r/30.,2.));
 let streak=n[19];
 col*=1.+.05*streak*smoothstep(.9,.96,uv.y);
 col+=(rnd(vec2i(g.xy),839u)-.5)/170.;
 textureStore(out,g.xy,vec4f(clamp(col,vec3f(0.),vec3f(1.)),1.));}
`;

const PORE = `
@group(0) @binding(0) var<storage,read_write> out:array<u32>;
fn sprayBits(v:vec3u)->vec3u{
 var h=v*1664525u+1013904223u;
 h.x+=h.y*h.z;h.y+=h.z*h.x;h.z+=h.x*h.y;
 h=h^(h>>vec3u(16u));
 h.x+=h.y*h.z;h.y+=h.z*h.x;h.z+=h.x*h.y;return h;}
fn sprayRand(v:vec3u)->vec3f{return vec3f(sprayBits(v)>>vec3u(8u))/16777216.;}
fn field(v:vec3f)->vec2f{
 var sum=vec2f(0.);var variance=.012;
 for(var side=0;side<2;side++){
 let off=.5*f32(side);let base=floor(v-off);
 for(var k=0;k<8;k++){
 let cell=base+vec3f(f32(k&1),f32((k>>1)&1),f32(k>>2));
 let extent=abs(v-(cell+off));let farAxis=max(extent.x,max(extent.y,extent.z));
 let closest=max(extent-.225,vec3f(0.));
 if farAxis>=1.||dot(closest,closest)>=.93458{continue;}
 let key=bitcast<vec3u>(((vec3i(cell)+15)%15)*2+vec3i(side));
 let n=sprayRand(key+vec3u(371u,827u,3321u));
 let delta=v-(cell+off+.45*(n-.5));
 let rr=dot(delta,delta);if rr>=.93458{continue;}
 let weight=sprayRand(key+vec3u(411u,29u,9173u));
 let w=max(0.,1.-rr*(1.07+.45*weight.z));
 let lobe=w*w*w*(1.-smoothstep(.82,1.,farAxis));
 sum+=lobe*(weight.xy-.5);variance+=lobe*lobe;}}
 return sum*inverseSqrt(variance);}
fn texel(p:vec2u)->u32{
 let tile=p/121u;let uv=vec2f(p%121u);
 let b=vec2u(clamp(round(field(vec3f(uv,f32(tile.x+12u*tile.y))/8.)*155.+128.),vec2f(0.),vec2f(255.)));
 return b.x|(b.y<<8u);}
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) g:vec3u){
 if g.x>=726u||g.y>=1210u{return;}
 out[g.x+768u*g.y]=texel(vec2u(2u*g.x,g.y))|(texel(vec2u(2u*g.x+1u,g.y))<<16u);}
`;

const REDUCE = `
override colour:bool=false;
override cutout:bool=false;
@group(0) @binding(0) var source:texture_2d<f32>;
@group(0) @binding(1) var target_:texture_storage_2d<rgba8unorm,write>;
fn toLinear(c:vec3f)->vec3f{return select(pow((c+.055)/1.055,vec3f(2.4)),c/12.92,c<=vec3f(.04045));}
fn toSrgb(c:vec3f)->vec3f{return select(1.055*pow(c,vec3f(1./2.4))-.055,c*12.92,c<=vec3f(.0031308));}
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) g:vec3u){
 let size=textureDimensions(target_);if any(g.xy>=size){return;}
 let from_=textureDimensions(source);let step_=vec2f(from_)/vec2f(size);
 var sum=vec3f(0.);var alpha=0.;var weight=0.;var total=0.;
 let lo=vec2f(g.xy)*step_;let hi=lo+step_;
 for(var y=u32(lo.y);f32(y)<hi.y-1e-4;y++){for(var x=u32(lo.x);f32(x)<hi.x-1e-4;x++){
  let area=(min(hi.x,f32(x)+1.)-max(lo.x,f32(x)))*(min(hi.y,f32(y)+1.)-max(lo.y,f32(y)));
  let t=textureLoad(source,min(vec2u(x,y),from_-1u),0);
  let c=select(t.rgb,toLinear(t.rgb),colour);
  let w=area*select(1.,max(t.a,1./255.),cutout);
  sum+=c*w;weight+=w;alpha+=t.a*area;total+=area;}}
 let mean=sum/weight;
 textureStore(target_,g.xy,vec4f(select(mean,toSrgb(mean),colour),alpha/total));}
`;

export const bakedNames = ['sandPic', 'rockFaceGW', 'rockReliefGW', 'palmBark', 'leafSurfaceGW', 'eveningGW', 'poreBasisGW'];

const levelsFor = (width, height) => 1 + Math.floor(Math.log2(Math.max(width, height)));

export async function bakeTextures(device, { small = false } = {}) {
  const half = small ? 2 : 1;
  const compute = (code, constants) => device.createComputePipelineAsync({ layout: 'auto', compute: { module: device.createShaderModule({ code }), entryPoint: 'main', constants } });
  const [sand, rockHeight, rockPaint, bark, leaf, sky, pore, plain, colour, cutout] = await Promise.all([
    compute(NOISE + SAND), compute(NOISE + ROCK_HEIGHT), compute(NOISE + ROCK_PAINT), compute(NOISE + BARK),
    compute(NOISE + LEAF), compute(NOISE + SKY), compute(PORE),
    compute(REDUCE, {}), compute(REDUCE, { colour: 1 }), compute(REDUCE, { colour: 1, cutout: 1 }),
  ]);

  const scratch = [];
  const textures = {};
  const encoder = device.createCommandEncoder();
  const copies = [];
  const pass = encoder.beginComputePass();
  const limit = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM });
  scratch.push(limit);
  const bind = (pipeline, resources) => {
    const entries = resources.map((resource, binding) => ({ binding, resource }));
    if (pipeline !== pore && pipeline !== plain && pipeline !== colour && pipeline !== cutout) entries.push({ binding: 9, resource: { buffer: limit } });
    return device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries });
  };
  const run = (pipeline, resources, width, height) => {
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bind(pipeline, resources));
    pass.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
  };
  const picture = (name, width, height, format) => {
    const size = [width / half, height / half];
    const mipLevelCount = levelsFor(...size);
    const work = device.createTexture({ label: name, size, format: 'rgba8unorm', mipLevelCount, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC });
    const views = Array.from({ length: mipLevelCount }, (_, level) => work.createView({ baseMipLevel: level, mipLevelCount: 1 }));
    return { name, size, format, work, views };
  };
  const finish = ({ name, size, format, work, views }, reducer) => {
    for (let level = 1; level < views.length; level++) run(reducer, [views[level - 1], views[level]], Math.max(1, size[0] >> level), Math.max(1, size[1] >> level));
    if (format === 'rgba8unorm') {
      textures[name] = work;
      return;
    }
    const texture = device.createTexture({ label: name, size, format, mipLevelCount: views.length, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC });
    textures[name] = texture;
    scratch.push(work);
    for (let level = 0; level < views.length; level++) copies.push([work, texture, level, Math.max(1, size[0] >> level), Math.max(1, size[1] >> level)]);
  };

  const sandPic = picture('sandPic', 1024, 1024, 'rgba8unorm-srgb');
  run(sand, [sandPic.views[0]], ...sandPic.size);
  finish(sandPic, colour);

  const rockFace = picture('rockFaceGW', 1024, 1024, 'rgba8unorm-srgb');
  const rockRelief = picture('rockReliefGW', 1024, 1024, 'rgba8unorm');
  const [side] = rockFace.size;
  const heights = device.createBuffer({ size: side * side * 16, usage: GPUBufferUsage.STORAGE });
  const sideUniform = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(sideUniform, 0, new Uint32Array([side, 0, 0, 0]));
  scratch.push(heights, sideUniform);
  run(rockHeight, [{ buffer: heights }, { buffer: sideUniform }], side, side);
  run(rockPaint, [{ buffer: heights }, { buffer: sideUniform }, rockFace.views[0], rockRelief.views[0]], side, side);
  finish(rockFace, colour);
  finish(rockRelief, plain);

  const palmBark = picture('palmBark', 768, 768, 'rgba8unorm-srgb');
  run(bark, [palmBark.views[0]], ...palmBark.size);
  finish(palmBark, colour);

  const leafSurface = picture('leafSurfaceGW', 2048, 2048, 'rgba8unorm-srgb');
  run(leaf, [leafSurface.views[0]], ...leafSurface.size);
  finish(leafSurface, cutout);

  const evening = picture('eveningGW', 3840, 1280, 'rgba8unorm-srgb');
  run(sky, [evening.views[0]], ...evening.size);
  finish(evening, colour);

  const poreBytes = device.createBuffer({ size: 3072 * 1210, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
  scratch.push(poreBytes);
  textures.poreBasisGW = device.createTexture({ label: 'poreBasisGW', size: [1452, 1210], format: 'rg8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC });
  run(pore, [{ buffer: poreBytes }], 726, 1210);
  pass.end();

  for (const [from, to, mipLevel, width, height] of copies) encoder.copyTextureToTexture({ texture: from, mipLevel }, { texture: to, mipLevel }, [width, height]);
  encoder.copyBufferToTexture({ buffer: poreBytes, bytesPerRow: 3072 }, { texture: textures.poreBasisGW }, [1452, 1210]);
  device.queue.submit([encoder.finish()]);
  for (const resource of scratch) resource.destroy();
  return textures;
}

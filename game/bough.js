import {plantPack} from './groveData.js'
import {placedData} from './placement.js'
import {fellBuffers,fellTextures,fellShader} from './fell.js'
export const buffers={...fellBuffers,woodPoseGW:()=>2597*16,treeBoxGW:()=>584*16,plantPlacedGW:placedData,plantPackGW:plantPack,rootStock:new Float32Array(146*12+32*24*16+146*4+1536*4+146*4+32*24*4),plantTrisGW:()=>(27*8192+27*4)*4,plantListGW:()=>2*27*146*4,plantArgsGW:()=>(2*27*4+4)*4}
export const textures={...fellTextures,rockFaceGW:{source:'cdn/value.ea48e0e47ad42c8bd312476178b1248ec66f0eb19156a26a1c222f2a40caaf2d.jpg',small:'cdn/value.5b44ccecb78c8ce629d8ca96e16cf243ca8923ae586ff8c145b0392adae49d6c.webp',compressed:{source:'cdn/value.20d97f3ceac7893ad0ba69b70f43e517dbeb9701d9c01d665af894a49dda23bb.ktx2'},later:[59,37,21,255]},rockReliefGW:{source:'cdn/value.c6423169583f31715cf0636954bad524e806848a5f2861fcea6794275f726ff0.jpg',format:'rgba8unorm',small:'cdn/value.aba1c8934dcc90878f3da782693b50cecc216e0197c3334921ce511d746d00d1.webp',later:[128,128,255,255]},leafSurfaceGW:{source:'cdn/value.3b7644b3b81fecb7b968f444fe1094c6ed8b6c135b9c605ce5aeb4985f0dce8c.webp',small:'cdn/value.294acfeb04d32b1489d3d661f6677a8a23d43eda6f3529247b4fde49d2fefb4d.webp',compressed:{source:'cdn/value.4ee1038c68fb16abd6df316744b7a0c07c3872214c206758fc233182cfa2a66a.ktx2'},later:[22,45,5,112]},palmBark:{source:'cdn/value.1ade3320d92f727e70b421721305e403cf0730440eae480aee2d336ddd44923e.jpg',small:'cdn/value.0b189cbdc33a1f3d79b6921a00cf477a58cd5e975d50b69a824c2bb862adef2e.webp',later:[73,50,29,255]},groveView:{format:'rgba16float',size:1},plantSeenGW:{format:'r32uint',size:1},plantDepthGW:{format:'depth32float',size:1},plantSunGW:{format:'depth32float',size:[768,512]}}
const resolveShaderGW=`fn resolvePlantGW(found:PalmTrace,selectedGW:u32,weightsGW:vec3f,j:u32,orientationGW:f32,e:vec3f,r:vec3f,isLight:bool,pieceGW:u32)->PalmTrace{
 var hit=found;
 let tri=plantFaceGW(selectedGW);let v=tri[0];let da=tri[1];let db=tri[2];let at=hit.t;let det=orientationGW;
 let turn=rootStock[3u*j-2u];let rangeB=rootStock[3u*j-1u];let selectedAnchor=rootStock[3u*j-3u];let size=selectedAnchor.w;let origin=e-selectedAnchor.xyz;
 let detailIndex=u32(v.w);let skin=plantSkinGW(detailIndex);let values=skin[0];let w=weightsGW;
 let uv=vec2f(dot(vec3f(db.w,values.xy),w),dot(vec3f(values.zw,skin[1].x),w));
 let kind=u32(da.w);
 let lod=clamp(log2(max(.001,select(at/controls[1].w,.026,isLight)*select(1510.,6300.,j<=12u)/size)),0.,5.);
 let leaf=leafInk(kind,uv,lod);
 if isLight{return hit;}
 var face=cross(da.xyz,db.xyz)*sign(det);
 if kind==10u{let ns=skin[1].yzw;let soft=w.x*stoneNGW(ns.x)+w.y*stoneNGW(ns.y)+w.z*stoneNGW(ns.z);face=mix(normalize(face),soft*sign(det),.85);}
 if pieceGW!=0u{face=fellOutGW(pieceGW,face);}
 let world=vec2f(turn.x*face.x-turn.y*face.z,turn.y*face.x+turn.x*face.z);
 hit.normal=normalize(vec3f(world.x,face.y-dot(world,turn.zw),world.y));
 hit.rgb=leaf.rgb;hit.typeId=kind;hit.tone=fract(da.w)*16.*(.82+.36*rangeB.z);hit.altitude=(origin.y+at*r.y)/size;
 return hit;}
`
const woodShaderGW=`fn cacheWoodGW(i:u32){
 let slab=i/1536u;let pos=i%1536u;
 let pixel=vec2i(i32(i32((slab%32u)*24u+pos%24u)),i32(i32((slab/32u)*64u+pos/24u)));
 let idWood=woodSlotGW(pixel);let stored=textureLoad(plantSunGW,pixel,0);
 coastView[cvWoodGW+idWood/2u][2u*(idWood%2u)]=select(-132.,stored*512.-64.,stored>0.);}
`
const drawShaderGW=`fn plantTrisBuildGW(v:u32){
 let span=plantPackGW[v];let note=221184u+4u*v;let version=u32(plantPackGW[27].x);
 if plantTrisGW[note]==span.x&&plantTrisGW[note+1u]==span.y&&plantTrisGW[note+2u]==version{return;}
 var i=span.x;var n=0u;
 while i<span.y{
  let count=plantPackGW[i+1u].y>>24u;i+=2u;
  for(var k=0u;k<count&&n<8192u;k++){plantTrisGW[v*8192u+n]=i+3u*k;n++;}
  i+=3u*count;}
 plantTrisGW[note]=span.x;plantTrisGW[note+1u]=span.y;plantTrisGW[note+2u]=version;plantTrisGW[note+3u]=n;}
fn sunStampGW(i:u32){if i!=0u{return;}
 let old=woodPoseGW[292u];let center=groveCenter();
 var changed=old.w!=5.||any(old.xy!=center)||old.z!=plantVersionGW();
 for(var j=0u;j<292u;j++){let now=rootStock[3u*(j/2u)+j%2u];if any(woodPoseGW[j]!=now){woodPoseGW[j]=now;changed=true;}}
 if fellStampGW()>.5{for(var j=0u;j<146u;j++){if fellDirtyGW(j){changed=true;}}}
 woodPoseGW[292u]=vec4f(center,plantVersionGW(),5.);
 for(var job=0u;job<768u;job++){woodPoseGW[1829u+job]=vec4f(select(0.,28.,changed),0.,0.,0.);}
 plantArgsGW[216u]=select(0u,6144u,changed);plantArgsGW[217u]=1u;plantArgsGW[218u]=1u;plantArgsGW[219u]=u32(changed);}
fn plantDrawsGW(i:u32){if i!=0u{return;}
 let changed=plantArgsGW[219u]!=0u;
 let eye=eyeB();let axes=controls[9];
 let ahead=vec3f(axes.x*axes.w,-axes.z,-axes.y*axes.w);let right=vec3f(axes.y,0.,axes.x);let up=vec3f(axes.x*axes.z,axes.w,-axes.y*axes.z);
 let half_=vec2f(controls[0].w,1.)*.52;let slope=treeLight.xz/treeLight.y;let center=groveCenter();
 let felled=fellBrokenCountGW()>0u;
 var seen=array<u32,27>();var cast_=array<u32,27>();
 for(var j=0u;j<146u;j++){
  let kin=plantPlacedGW[292u+j];if kin.y<=kin.x{continue;}
  let box=treeBoxGW[j];let anchor=treeBoxGW[146u+j];
  if felled&&fellAtGW(j,anchor.xz)!=0u{continue;}
  let variant=min(26u,u32(kin.w));let radius=length(box.xy);
  let at=vec3f(anchor.x,box.z,anchor.z)-eye;let v=vec3f(dot(at,right),dot(at,up),dot(at,ahead));
  if v.z>-radius&&all(abs(v.xy)<=half_*max(v.z,0.)+radius*sqrt(1.+half_*half_)){
   plantListGW[variant*146u+seen[variant]]=j;seen[variant]++;}
  let ground=abs(vec2f(anchor.x,anchor.z)-box.z*slope-center);
  if changed&&all(ground<=vec2f(30.,24.)+box.x+box.y*abs(slope)){
   plantListGW[3942u+variant*146u+cast_[variant]]=j;cast_[variant]++;}}
 for(var variant=0u;variant<27u;variant++){
  let corners=3u*plantTrisGW[221184u+4u*variant+3u];let first=variant*24576u;
  let a=4u*variant;let b=108u+4u*variant;
  plantArgsGW[a]=corners;plantArgsGW[a+1u]=seen[variant];plantArgsGW[a+2u]=first;plantArgsGW[a+3u]=0u;
  plantArgsGW[b]=corners;plantArgsGW[b+1u]=cast_[variant];plantArgsGW[b+2u]=first;plantArgsGW[b+3u]=0u;}}
fn plantCornerGW(base:u32,corner:u32,j:u32)->vec3f{
 let tri=plantFaceGW(base);
 let p=tri[0].xyz+select(vec3f(0.),tri[1].xyz,corner==1u)+select(vec3f(0.),tri[2].xyz,corner==2u);
 let anchor=rootStock[3u*j];let turn=rootStock[3u*j+1u];
 let h=vec2f(p.x*turn.x-p.z*turn.y,p.x*turn.y+p.z*turn.x)/dot(turn.xy,turn.xy)+turn.zw*p.y;
 return anchor.xyz+anchor.w*vec3f(h.x,p.y,h.y);}
struct PlantSpotGW{@builtin(position) at:vec4f,@location(0) @interpolate(flat) id:u32}
@vertex fn plantSeenVertGW(@builtin(vertex_index) n:u32,@builtin(instance_index) k:u32)->PlantSpotGW{
 let slot=n/3u;let base=plantTrisGW[slot];let j=plantListGW[slot/8192u*146u+k];
 let at=plantCornerGW(base,n%3u,j)-eyeB();let axes=controls[9];
 let ahead=vec3f(axes.x*axes.w,-axes.z,-axes.y*axes.w);let right=vec3f(axes.y,0.,axes.x);let up=vec3f(axes.x*axes.z,axes.w,-axes.y*axes.z);
 let lens=vec2f(controls[0].w,1.)*.52;
 return PlantSpotGW(vec4f(vec2f(dot(at,right),dot(at,up))/lens,.02,dot(at,ahead)),((j+1u)<<20u)|base);}
@fragment fn plantSeenFragGW(spot:PlantSpotGW)->@location(0) u32{return spot.id;}
@vertex fn plantSunVertGW(@builtin(vertex_index) n:u32,@builtin(instance_index) k:u32)->@builtin(position) vec4f{
 let slot=n/3u;let base=plantTrisGW[slot];let j=plantListGW[3942u+slot/8192u*146u+k];
 let at=plantCornerGW(base,n%3u,j);
 let ground=(at.xz-at.y*treeLight.xz/treeLight.y-groveCenter())/vec2f(30.,24.);
 let height=at.y/normalize(treeLight).y;
 return vec4f(ground.x,-ground.y,(height+64.)/512.,1.);}
`
const traceShaderGW=`fn traceGrove(p:Pixel)->vec4f{
 var broken=vec4f(0.,0.,0.,180.);if fellBrokenCountGW()>0u{let seen=textureLoad(brokenView,vec2i(p.px),0);if seen.w>0.{broken=seen;}}
 let id=textureLoad(plantSeenGW,vec2i(p.px),0).x;if id==0u{return broken;}
 let base=id&1048575u;let j=(id>>20u)-1u;
 let e=eyeB();let ray=viewRay(p.uv);
 let anchor=rootStock[3u*j];let turn=rootStock[3u*j+1u];
 let o=turnLeaf(e-anchor.xyz,turn)/anchor.w;let d=turnLeaf(ray,turn);
 let tri=plantFaceGW(base);let da=tri[1].xyz;let db=tri[2].xyz;
 let side=cross(d,db);let det=dot(da,side);if abs(det)<.000000001{return broken;}
 let diff=o-tri[0].xyz;let across=cross(diff,da);
 let at=dot(db,across)*anchor.w/det;if at<.026||at>=min(broken.w,179.){return broken;}
 let f=clamp(dot(diff,side)/det,0.,1.);let g=clamp(dot(d,across)/det,0.,1.-f);
 let h=resolvePlantGW(PalmTrace(vec3f(0.),at,vec3f(0.,1.,0.),0u,1.,0.),base,vec3f(1.-g-f,f,g),j+1u,sign(det),e,ray,false,0u);
 return shadePlantGW(h,e,ray);}
fn shadePlantGW(h:PalmTrace,e:vec3f,ray:vec3f)->vec4f{
 let pos=e+ray*h.t;let nl=dot(h.normal,normalize(treeLight));
 let sky=.5+.5*h.normal.y;let shade=groveShade(pos);
 if h.typeId>=10u{
 let stone=h.typeId==10u;
 let coord=select(pos.xy,pos.zy,abs(h.normal.x)>abs(h.normal.z));
 let uv=select(coord,pos.xz,abs(h.normal.y)>.68);
 let lod=clamp(log2(1.+h.t*1350./controls[1].w),0.,6.);
 if stone{
  let pRock=pos*.61;
 let ax=abs(h.normal);let raw=ax*ax*ax*ax;let w=raw/dot(raw,vec3f(1.));
 let level=max(0.,log2(max(.1,h.t*621./controls[1].w)));
 var cx=vec3f(0.);var nx=vec2f(0.);if w.x>0.{cx=textureSampleLevel(rockFaceGW,repeatSampler,pRock.zy,level).rgb;nx=textureSampleLevel(rockReliefGW,repeatSampler,pRock.zy,level).xy*2.-1.;}
 var cy=vec3f(0.);var ny=vec2f(0.);if w.y>0.{cy=textureSampleLevel(rockFaceGW,repeatSampler,pRock.xz,level).rgb;ny=textureSampleLevel(rockReliefGW,repeatSampler,pRock.xz,level).xy*2.-1.;}
 var cz=vec3f(0.);var nz=vec2f(0.);if w.z>0.{cz=textureSampleLevel(rockFaceGW,repeatSampler,pRock.xy,level).rgb;nz=textureSampleLevel(rockReliefGW,repeatSampler,pRock.xy,level).xy*2.-1.;}
 let bump=w.x*vec3f(0.,-nx.y,nx.x)+w.y*vec3f(ny.x,0.,-ny.y)+w.z*vec3f(nz.x,-nz.y,0.);
 let nn=normalize(h.normal+1.25*(bump-h.normal*dot(h.normal,bump)));
 let color=cx*w.x+cy*w.y+cz*w.z;
 let albedo=mix(color,vec3f(dot(color,vec3f(.29,.57,.14))),.39)*(.71+.53*h.tone);
 let lightDir=normalize(treeLight);let direct=max(0.,dot(nn,lightDir));
 let sun=vec3f(1.55,1.01,.58)*direct*(1.-.89*shade);
 let ambient=vec3f(.39,.45,.58)*(.65+.43*nn.y)+vec3f(.113,.074,.05);
 let contactGW=smoothstep(.0,.23,pos.y-terrainB(pos.xz).x);
 let ao=(.38+.62*contactGW)*(.65+.35*smoothstep(.02,.14,color.g));
 let litRock=albedo*(sun+ambient)*ao;
 return vec4f(mix(litRock,vec3f(.34,.31,.37),1.-exp(-.006*h.t)),h.t);}
 let tex=textureSampleLevel(palmBark,repeatSampler,uv*vec2f(1.4,.91),lod).rgb;
 let grit=textureSampleLevel(sandPic,repeatSampler,uv*2.2,lod).rgb;
 let rings=.5+.5*cos(191.*h.rgb.y+7.*tex.r+2.4*sin(6.*h.rgb.z));
 let drift=vec3f(.46,.357,.26)*(.19+1.13*h.rgb.x+.22*grit.r+.32*rings);
 let rgb=drift*(.41+.59*h.tone);
 let lightB=vec3f(.3,.36,.5)*(.44+.8*sky)+vec3f(1.48,1.04,.62)*max(0.,nl)*(1.-shade*.86);
 let drifted=fellCharGW(rgb*lightB*(.26+.74*smoothstep(.0,.18,h.altitude)),lightB*.5,false)+rgb*fellLightGW(pos,h.normal)*fellSootGW;
 return vec4f(mix(drifted,vec3f(.34,.31,.37),1.-exp(-.006*h.t)),h.t);}
 let wood=h.typeId==0u||h.typeId==6u||h.typeId==4u;
 let height=smoothstep(-.02,.6,h.altitude);
 let translucence=select(.73*max(-nl,0.),0.,wood);
 let facing=max(nl,.0)+translucence;
 let ambient=vec3f(.26,.35,.51)*(.64+.7*sky)+vec3f(.018,.015,.021);
 let light=vec3f(1.58,1.08,.54)*(.14+.94*facing)*(1.-shade*.89);
 let wax=pow(max(.001,dot(h.normal,normalize(normalize(treeLight)-ray))),14.)*(1.-shade)*select(.094,.008,wood);
 let albedo=mix(h.rgb,vec3f(dot(h.rgb,vec3f(.22,.66,.12))),.17);
 let color=(albedo*(light+ambient)*h.tone+vec3f(1.,.78,.53)*wax+vec3f(.006,.009,.015))*(.46+.54*height);
 let haze=1.-exp(-.006*max(0.,h.t-4.));
 let burnt=fellCharGW(color,light*.55+ambient*.5,!wood)+albedo*fellLightGW(pos,h.normal)*fellSootGW;
 return vec4f(mix(burnt,vec3f(.34,.31,.37),haze),h.t);}
`
export const shader=fellShader+`
var<storage,read> plantPackGW:array<vec2u>;
fn plantVersionGW()->f32{return f32(plantPackGW[27].x);}
fn plantNodeGW(i:u32)->mat2x4f{
 let a=plantPackGW[i];let b=plantPackGW[i+1u];
 let p=unpack2x16float(a.x);let q=unpack2x16float(a.y);let r=unpack2x16float(b.x);
 return mat2x4f(vec4f(p,q.x,f32(b.y&1048575u)),vec4f(q.y,r,f32(b.y>>24u)));}
fn plantPairGW(w:u32)->vec2f{return vec2f(vec2i(i32(w<<16u),i32(w))>>vec2u(16u))*(1./8192.);}
fn plantFaceGW(i:u32)->mat3x4f{
 let a=plantPackGW[i];let b=plantPackGW[i+1u];let c=plantPackGW[i+2u];
 let p=plantPairGW(a.y);let q=plantPairGW(c.x);
 let va=vec3f(plantPairGW(a.x),p.x);let vb=vec3f(p.y,plantPairGW(b.x));let vc=vec3f(plantPairGW(b.y),q.x);
 let kind=f32((c.y>>20u)&15u);let tone=f32(c.y>>24u)/128.;
 return mat3x4f(vec4f(va,f32(c.y&1048575u)),vec4f(vb-va,kind+tone*.0625),vec4f(vc-va,unpack2x16unorm(c.x).y*3.-1.));}
fn plantSkinGW(i:u32)->mat2x4f{
 let a=plantPackGW[i];let b=plantPackGW[i+1u];
 return mat2x4f(vec4f(unpack2x16unorm(a.x)*3.-1.,unpack2x16unorm(a.y)*48.),
  vec4f(unpack2x16unorm(b.x).x*48.,f32(b.x>>16u),f32(b.y&65535u),f32(b.y>>16u)));}
var<storage,read> rootStock:array<vec4f>;

fn groveVariant(j:u32,seed:f32)->u32{
 if j>=134u{return 15u+j-134u;}
 var variant=j%5u;
 if j>=12u{variant+=5u;}
 if j>=46u{variant=10u+select(array<u32,3>(0u,1u,3u)[j%3u],select(2u,4u,seed>.5),j%4u==0u);}
 if j>=94u{variant=select(9u,5u+j%2u,j%3u==0u);}
 return variant;}
var<storage,read> treeBoxGW:array<vec4f>;
var<storage,read> plantPlacedGW:array<vec4f>;

fn plantBoxGW(old:vec4f,id:u32,dt:f32)->vec4f{
 let j=id%146u;
 if id>=146u{return plantPlacedGW[id-146u];}
 let anchor=plantPlacedGW[j];let scale=anchor.w;let kin=plantPlacedGW[292u+j];
 if kin.y<=kin.x{return vec4f(0.);}
 let root=plantNodeGW(u32(kin.x));let lo=root[0].xyz;let hi=root[1].xyz;
 let h=(lo.y+hi.y)*.5;let dy=(hi.y-lo.y)*.5;
 let radius=length(max(abs(lo.xz),abs(hi.xz)))+select(.04,.14,j>=46u&&j<94u)*max(abs(lo.y),abs(hi.y));
 let y=anchor.y+h*scale;
 let felled=select(0.,2.*dy+.2,(fellAtGW(j,anchor.xz)&2u)!=0u);
return vec4f((radius+felled)*scale,dy*scale,y,scale);}
fn plantRoots(old:vec4f,id:u32,dt:f32)->vec4f{
 if id>=5192u&&id<5338u{return treeBoxGW[id-5192u];}
 if id>=438u{return old;}
 return treeBoxGW[146u*(1u+id%3u)+id/3u];}
fn turnLeaf(v:vec3f,turn:vec4f)->vec3f{
 let h=v.xz-turn.zw*v.y;
 return vec3f(dot(h,turn.xy),v.y,dot(h,vec2f(-turn.y,turn.x)));}
fn leafInk(kind:u32,uv:vec2f,lod:f32)->vec4f{
 let coords=clamp(vec2f(uv.x,1.-uv.y),vec2f(.004),vec2f(.996));
 if kind==0u||kind==6u{
 let wood=textureSampleLevel(palmBark,repeatSampler,uv*vec2f(1.,.37),lod).rgb;
 return vec4f(wood*select(vec3f(1.04,1.15,1.32),vec3f(.76,.60,.39),kind==6u),1.);}
 if kind==4u{return vec4f(.33,.205,.045,1.);}
 if kind==10u||kind==11u||kind==12u{return vec4f(1.);}
 if kind==9u{return vec4f(vec3f(.67,.415,.154)*(.87+.13*sin(uv.y*47.)),1.);}
 let vein=abs(uv.x-.5);
 let fold=.5+.5*cos(125.*(uv.y-.28*vein));
 let fleck=textureSampleLevel(palmBark,repeatSampler,uv*vec2f(.33,.71),lod).r;
 if kind==11u{return vec4f(vec3f(fleck,uv.x,uv.y),1.);}
 let green=select(vec3f(.078,.163,.023),vec3f(.19,.245,.048),kind==8u);
 let dye=select(green,vec3f(.4,.215,.065),kind==5u);
 let tile=vec2f(select(0.,1.,kind==2u||kind==7u),select(0.,1.,kind==3u||kind==7u));
 let detailGW=textureSampleLevel(leafSurfaceGW,repeatSampler,(tile+.5+(coords-.5)*vec2f(.63,.78))*.5,lod);
 let speck=foamNoise(uv*vec2f(31.,86.));
 let colorGW=mix(dye,detailGW.rgb,.47*detailGW.a*select(1.,0.,kind==5u||kind==8u));
 return vec4f(colorGW*(.53+.13*fold+.72*fleck+.34*exp(-vein*58.)+.23*uv.y+.31*speck),1.);}
struct PalmTrace{ rgb:vec3f, t:f32, normal:vec3f, typeId:u32, tone:f32, altitude:f32 }

var<storage,read_write> woodPoseGW:array<vec4f>;
var<storage,read_write> plantTrisGW:array<u32>;
var<storage,read_write> plantListGW:array<u32>;
var<storage,read_write> plantArgsGW:array<u32>;
fn stoneNGW(x:f32)->vec3f{
 let code=u32(x);let o=(vec2f(f32(code&255u),f32(code>>8u))-128.)/127.;
 var n=vec3f(o,1.-abs(o.x)-abs(o.y));
 if n.z<0.{n=vec3f((1.-abs(n.yx))*select(vec2f(-1.),vec2f(1.),n.xy>=vec2f(0.)),n.z);}
 return normalize(n);}
${resolveShaderGW}${drawShaderGW}
const treeLight=vec3f(.288,.61,-1.);

fn groveCenter()->vec2f{return round(vec2f(controls[2].x,max(28.,controls[2].y))*vec2f(12.8,512./48.))/vec2f(12.8,512./48.);}
fn woodSlotGW(j:vec2i)->u32{let dim=vec2i(768,512);let offset=vec2i(round(groveCenter()*vec2f(12.8,512./48.)));let k=((j+offset)%dim+dim)%dim;return u32(k.x+768*k.y);}

${woodShaderGW}
fn shadowTapGW(j:vec2i)->f32{let p=woodSlotGW(j);return coastView[cvWoodGW+p/2u][2u*(p%2u)];}
fn groveShade(pt:vec3f)->f32{
 let plane=pt.xz-pt.y*treeLight.xz/treeLight.y;
 let uv=(plane-groveCenter())/vec2f(60.,48.)+.5;
 if any(uv<vec2f(.004))||any(uv>vec2f(.996)){return 0.;}
 let coord=uv*vec2f(768.,512.)-.5;let edge=vec2i(floor(coord));let f=fract(coord);
 let base=pt.y/normalize(treeLight).y;
 let shadow=vec4f(shadowTapGW(edge),shadowTapGW(edge+vec2i(1,0)),shadowTapGW(edge+vec2i(0,1)),shadowTapGW(edge+vec2i(1)));
 let amount=smoothstep(vec4f(.14),vec4f(.46),shadow-base);
 return mix(mix(amount.x,amount.y,f.x),mix(amount.z,amount.w,f.x),f.y);}
${traceShaderGW}
`

import {plantPack} from './groveData.js'
import {fellBuffers,fellTextures,fellShader} from './fell.js'
export const buffers={...fellBuffers,woodPoseGW:()=>2981*16,treeBoxGW:()=>584*16,treeMasksGW:()=>4240*16,plantPackGW:plantPack,rootStock:new Float32Array(146*12+32*24*16+146*4+1536*4+146*4+32*24*4),groveKeepGW:(stride,{tier,small})=>(16+3*(tier===0?0:small?1280*720:1920*1200))*4}
export const textures={...fellTextures,rockFaceGW:{source:'cdn/value.ea48e0e47ad42c8bd312476178b1248ec66f0eb19156a26a1c222f2a40caaf2d.jpg',small:'cdn/value.5b44ccecb78c8ce629d8ca96e16cf243ca8923ae586ff8c145b0392adae49d6c.webp',compressed:{source:'cdn/value.20d97f3ceac7893ad0ba69b70f43e517dbeb9701d9c01d665af894a49dda23bb.ktx2'},later:[59,37,21,255]},rockReliefGW:{source:'cdn/value.c6423169583f31715cf0636954bad524e806848a5f2861fcea6794275f726ff0.jpg',format:'rgba8unorm',small:'cdn/value.aba1c8934dcc90878f3da782693b50cecc216e0197c3334921ce511d746d00d1.webp',later:[128,128,255,255]},leafSurfaceGW:{source:'cdn/value.3b7644b3b81fecb7b968f444fe1094c6ed8b6c135b9c605ce5aeb4985f0dce8c.webp',small:'cdn/value.294acfeb04d32b1489d3d661f6677a8a23d43eda6f3529247b4fde49d2fefb4d.webp',compressed:{source:'cdn/value.4ee1038c68fb16abd6df316744b7a0c07c3872214c206758fc233182cfa2a66a.ktx2'},later:[22,45,5,112]},palmBark:{source:'cdn/value.1ade3320d92f727e70b421721305e403cf0730440eae480aee2d336ddd44923e.jpg',small:'cdn/value.0b189cbdc33a1f3d79b6921a00cf477a58cd5e975d50b69a824c2bb862adef2e.webp',later:[73,50,29,255]},groveView:{format:'rgba16float',size:1}}
const rayGW=on=>`fn groveRay${on?'F':''}(e:vec3f,r:vec3f,isLight:bool,tile:u32,subset:u32)->PalmTrace{
 var selectedGW=0u;var weightsGW=vec3f(0.);var winnerGW=0u;var orientationGW=1.;
 var hit=PalmTrace(vec3f(0.),180.,vec3f(0.,1.,0.),0u,1.,0.);
 if (e.z<5.&&r.z<=0.)||(e.y<.25&&r.y<0.){return hit;}
 let start=438u+2u*tile;
 var bits=0u;var offset=0u;var orderCode=0u;var orderLeft=0u;
 var m0=vec4u(0u);var m1=vec4u(rootStock[start+1u]);

 if subset==1u{bits=m1.w&8190u;offset=133u;}
 else{
  m0=vec4u(rootStock[start]);if subset==2u{m1.w&=1u;}
  if all((m0|m1)==vec4u(0u)){return hit;}
  let order=rootStock[3656u+tile];orderCode=u32(order.x);orderLeft=u32(order.y);}
 var j=0u;var count=0u;var i=0u;var last=0u;

 var deferredGW=0u;var splitGW=0u;var forksGW=0u;
 var origin=vec3f(0.);var size=1.;var turn=vec4f(0.);var rangeB=vec4f(0.);
 var o=vec3f(0.);var d=vec3f(0.);var inv=vec3f(0.);

${on?` var flagsGW=0u;var partGW=0u;var winPartGW=0u;var capGW=false;var capSideGW=0.;
 var cutA=vec4f(0.);var cutB=vec4f(0.);var cutC=vec4f(0.);var cutD=vec4f(0.);
 fellHitGW=vec4f(0.);fellGlowGW=0.;
`:``} var finishedGW=false;
 let tierNow=tierGW();var lodGW=0.;
 if tierNow>0u{lodGW=select(select(1.25,3.,tierNow==2u)*1.04/controls[1].w,select(1.,2.,tierNow==2u)*.078,isLight);}
 for(var groupLeafGW=0u;groupLeafGW<44u&&!finishedGW;groupLeafGW++){
 for(var stepLeaf=0;stepLeaf<64;stepLeaf++){
 if groupLeafGW==43u&&stepLeaf>=48{break;}
 if count==0u&&i>=last&&deferredGW!=0u{i=deferredGW;last=splitGW;deferredGW=0u;}
 if count==0u&&i>=last{
${on?` if partGW==1u{
  partGW=2u;let pivot=fellPivotGW(cutA,cutB,cutC);let spin=vec2f(cos(cutA.w),sin(cutA.w));
  o=pivot+fellBackGW(o+fellShiftGW(cutB,cutC)-pivot,cutB.xy,spin);d=fellBackGW(d,cutB.xy,spin);
  inv=1./select(vec3f(.000001),d,abs(d)>vec3f(.000001));
  i=u32(rangeB.x);last=u32(rangeB.y);forksGW=select(2u,0u,isLight);
  let face=fellFaceGW(o,d,size,hit.t,1.,cutA,cutB,cutC);
  if face.y<5.{hit.t=face.x;winnerGW=j;winPartGW=2u;capGW=true;capSideGW=face.y;if isLight{hit.typeId=j;return hit;}}
 }else{
`:``} while bits==0u&&orderLeft>0u{
  let lane=orderCode&7u;orderCode>>=3u;orderLeft-=1u;
  bits=select(m0,m1,lane>=4u)[lane%4u];offset=lane*19u;}
 if bits==0u{finishedGW=true;break;}
 var choice=firstTrailingBit(bits);
 if !isLight&&(bits&(bits-1u))!=0u{

  var rest=bits;var nearT=1e6;
  while rest!=0u{
   let laneGW=firstTrailingBit(rest);rest&=rest-1u;let idGW=offset+laneGW;
   let bnd=rootStock[5192u+idGW];let center=rootStock[3u*idGW].xyz;
   let to=vec3f(center.x,bnd.z,center.z)-e;let t=dot(to,r);
   let radius2=dot(bnd.xy,bnd.xy);let radius=sqrt(radius2);
   if t< -radius||t>hit.t+radius||dot(to,to)-t*t>radius2{bits&=~(1u<<laneGW);continue;}
   let dist=t-radius;if dist<nearT{nearT=dist;choice=laneGW;}}
  if bits==0u||nearT>hit.t{bits=0u;continue;}}
 j=offset+choice;bits&=~(1u<<choice);
 let anchor=rootStock[3u*j];origin=e-anchor.xyz;size=anchor.w;
 let boxGW=rootStock[5192u+j];let to=vec3f(origin.x,e.y-boxGW.z,origin.z);let t=-dot(to,r);let radius2=dot(boxGW.xy,boxGW.xy);let radius=sqrt(radius2);
 j+=1u;
 if t< -radius||t>hit.t+radius||dot(to,to)-t*t>radius2{continue;}
 turn=rootStock[3u*j-2u];rangeB=rootStock[3u*j-1u];
 o=turnLeaf(origin,turn)/size;if isLight{d=rootStock[3510u+j-1u].xyz;}else{d=turnLeaf(r,turn);}
 inv=1./select(vec3f(.000001),d,abs(d)>vec3f(.000001));
 i=u32(rangeB.x);last=u32(rangeB.y);forksGW=select(2u,0u,isLight);
${on?` partGW=0u;flagsGW=fellAtGW(j-1u,anchor.xz);
 if flagsGW!=0u{let at_=4u*j-3u;cutA=fellGW[at_];cutB=fellGW[at_+1u];cutC=fellGW[at_+2u];cutD=fellGW[at_+3u];
  if (flagsGW&2u)!=0u{
   partGW=1u;let face=fellFaceGW(o,d,size,hit.t,-1.,cutA,cutB,cutC);
   if face.y<5.{hit.t=face.x;winnerGW=j;winPartGW=1u;capGW=true;capSideGW=face.y;if isLight{hit.typeId=j;return hit;}}}}
 }}
`:` }
`} if count==0u{
 let node=plantNodeGW(i);let low=node[0];let high=node[1];
 let a=(low.xyz-o)*inv;let b=(high.xyz-o)*inv;
 let nearB=min(a,b);let farB=max(a,b);
 if max(max(nearB.x,nearB.y),max(nearB.z,.025/size))>min(min(farB.x,farB.y),min(farB.z,hit.t/size)){i=u32(low.w);continue;}
 if lodGW>0.${on?`&&flagsGW==0u`:``}{
  let diag=high.xyz-low.xyz;let middle=(low.xyz+high.xyz)*.5;let along=dot(middle-o,d)/dot(d,d);
  if length(diag)*select(1.,size,isLight)<lodGW*select(along,1.,isLight){
   let aside=o+d*along-middle;let at=along*size;
   if dot(aside,aside)<=.09*dot(diag,diag)&&at>=.026&&at<hit.t{
    hit.t=at;
    if isLight{hit.typeId=j;return hit;}
    var leafAt=i;for(var deep=0u;deep<32u&&plantNodeGW(leafAt)[1].w==0.;deep++){leafAt+=2u;}
    selectedGW=leafAt+2u;weightsGW=vec3f(1./3.);winnerGW=j;${on?`winPartGW=0u;capGW=false;`:``}
    let sample=plantFaceGW(leafAt+2u);orientationGW=select(-1.,1.,dot(sample[1].xyz,cross(d,sample[2].xyz))>=0.);}
   i=u32(low.w);continue;}}
 i+=2u;
 count=u32(high.w);
 if forksGW>0u&&count==0u{
  let leftNode=plantNodeGW(i);let left=leftNode[0];let rightIndex=u32(left.w);
  if rightIndex<last{
   let rightNode=plantNodeGW(rightIndex);let right=rightNode[0];let leftHi=leftNode[1];let rightHi=rightNode[1];
   let al=(left.xyz-o)*inv;let ah=(leftHi.xyz-o)*inv;
   let bl=(right.xyz-o)*inv;let bh=(rightHi.xyz-o)*inv;
   let a0=min(al,ah);let b0=min(bl,bh);let a1=max(al,ah);let b1=max(bl,bh);
   let an=max(a0.x,max(a0.y,a0.z));let bn=max(b0.x,max(b0.y,b0.z));
   let af=min(a1.x,min(a1.y,a1.z));let bf=min(b1.x,min(b1.y,b1.z));
   let loT=.025/size;let hiT=hit.t/size;
   let leftLive=max(an,loT)<=min(af,hiT);let rightLive=max(bn,loT)<=min(bf,hiT);

   let escape=u32(low.w);
   if !leftLive&&!rightLive{i=escape;forksGW=0u;continue;}

   let reverse=leftLive&&rightLive&&escape==last&&bn<an&&(forksGW==2u||bf+.001<an);
   if reverse{deferredGW=i;splitGW=rightIndex;forksGW=0u;}
   else if leftLive&&rightLive{forksGW=0u;}
   else if !rightLive&&escape==last{last=rightIndex;forksGW-=1u;}
   else{forksGW-=1u;}
   if !leftLive||reverse{i=rightIndex+2u;count=u32(rightHi.w);}else{i+=2u;count=u32(leftHi.w);}
   if count!=0u{forksGW=0u;}
  }
 }else{forksGW=0u;}
 continue;}
 count-=1u;
 let base=i;i+=3u;
 let tri=plantFaceGW(base);let v=tri[0];let da=tri[1];let db=tri[2];
 let p=cross(d,db.xyz);let det=dot(da.xyz,p);if abs(det)<.000000001{continue;}
 let diff=o-v.xyz;let num=dot(diff,p);if num<min(0.,det)||num>max(0.,det){continue;}let invDet=1./det;let f=num*invDet;
 let q=cross(diff,da.xyz);let g=dot(d,q)*invDet;if g<0.||f+g>1.{continue;}
 let at=dot(db.xyz,q)*size*invDet;if at<.026||at>=hit.t{continue;}
${on?` if flagsGW!=0u{
  let ly=o.y+d.y*at/size;
  if (partGW==1u&&ly>=cutA.z)||(partGW==2u&&ly<cutA.z){continue;}
  if partGW!=0u&&((430u>>u32(da.w))&1u)==0u&&fellWoodGW(o+d*(at/size),cutA,cutB,cutC){continue;}
  if cutD.x>0.&&((430u>>u32(da.w))&1u)!=0u&&fellHashGW(vec3f(f32(base&4095u),f32(j),3.))<smoothstep(.12,.72,cutD.x){continue;}}
`:``} if isLight{hit.t=at;hit.typeId=j;return hit;}
${on?` winPartGW=partGW;capGW=false;
`:``} hit.t=at;selectedGW=base;weightsGW=vec3f(1.-g-f,f,g);winnerGW=j;orientationGW=sign(det);
 }}
 if winnerGW!=0u{
${on?` let state_=fellAtGW(winnerGW-1u,rootStock[3u*winnerGW-3u].xz);
 var tree_=vec3f(0.);
 if state_!=0u{
  let at_=4u*winnerGW-3u;cutA=fellGW[at_];cutB=fellGW[at_+1u];cutC=fellGW[at_+2u];cutD=fellGW[at_+3u];
  let anchor=rootStock[3u*winnerGW-3u];let spun=rootStock[3u*winnerGW-2u];
  let start=turnLeaf(e-anchor.xyz,spun)/anchor.w;let way=turnLeaf(r,spun);
  tree_=start+way*(hit.t/anchor.w);
  if winPartGW==2u{let pivot=fellPivotGW(cutA,cutB,cutC);tree_=pivot+fellBackGW(tree_+fellShiftGW(cutB,cutC)-pivot,cutB.xy,vec2f(cos(cutA.w),sin(cutA.w)));}
  fellHitGW=vec4f(tree_*anchor.w,cutD.x);fellGlowGW=cutD.z;}
 if capGW{
  if isLight{return hit;}
  let spun=rootStock[3u*winnerGW-2u];
  var face=vec3f(0.,select(-1.,1.,winPartGW==1u),0.);
  if capSideGW!=0.{face=normalize(vec3f(-cutB.x/1.25,-capSideGW,-cutB.y/1.25));}
  if winPartGW==2u{face=fellForthGW(face,cutB.xy,vec2f(cos(cutA.w),sin(cutA.w)));}
  let world=vec2f(spun.x*face.x-spun.y*face.z,spun.y*face.x+spun.x*face.z);
  hit.normal=normalize(vec3f(world.x,face.y-dot(world,spun.zw),world.y));
  let rel=(tree_.xz-cutC.xy)/cutC.z;let ring=fellNoiseGW(vec3f(rel*3.,f32(winnerGW)));
  let band=.5+.5*sin(length(rel)*31.+ring*4.);
  let split=smoothstep(.62,.85,fellNoiseGW(vec3f(rel*9.,3.)));
  hit.rgb=mix(vec3f(.6,.4,.19),vec3f(.34,.19,.075),band*.75)*(1.-.35*split)*(1.-.55*smoothstep(.78,1.,length(rel)));
  if capSideGW!=0.{let grain=tree_*rootStock[3u*winnerGW-3u].w;let fibre=fellNoiseGW(grain*vec3f(70.,7.,70.));let chip=fellNoiseGW(grain*vec3f(9.,34.,9.)+5.);
   hit.rgb=mix(vec3f(.78,.43,.13),vec3f(.3,.13,.035),smoothstep(.35,.75,fibre))*(.7+.6*chip);hit.tone=1.25;}
  hit.typeId=4u;if capSideGW==0.{hit.tone=1.;}hit.altitude=.6;return hit;}
`:``} let tri=plantFaceGW(selectedGW);let v=tri[0];let da=tri[1];let db=tri[2];let at=hit.t;let det=orientationGW;
 j=winnerGW;turn=rootStock[3u*j-2u];rangeB=rootStock[3u*j-1u];let selectedAnchor=rootStock[3u*j-3u];size=selectedAnchor.w;origin=e-selectedAnchor.xyz;
 let detailIndex=u32(v.w);let skin=plantSkinGW(detailIndex);let values=skin[0];let w=weightsGW;
 let uv=vec2f(dot(vec3f(db.w,values.xy),w),dot(vec3f(values.zw,skin[1].x),w));
 let kind=u32(da.w);
 let lod=clamp(log2(max(.001,select(at/controls[1].w,.026,isLight)*select(1510.,6300.,j<=12u)/size)),0.,5.);
 let leaf=leafInk(kind,uv,lod);

 hit.t=at;
 if isLight{return hit;}
 var face=cross(da.xyz,db.xyz)*sign(det);
 if kind==10u{let ns=skin[1].yzw;let soft=w.x*stoneNGW(ns.x)+w.y*stoneNGW(ns.y)+w.z*stoneNGW(ns.z);face=mix(normalize(face),soft*sign(det),.85);}

${on?` if winPartGW==2u{face=fellForthGW(face,cutB.xy,vec2f(cos(cutA.w),sin(cutA.w)));}
 let world=vec2f(turn.x*face.x`:` let world=vec2f(turn.x*face.x`}-turn.y*face.z,turn.y*face.x+turn.x*face.z);
 hit.normal=normalize(vec3f(world.x,face.y-dot(world,turn.zw),world.y));
 hit.rgb=leaf.rgb;hit.typeId=kind;hit.tone=fract(da.w)*16.*(.82+.36*rangeB.z);${on?`hit.altitude=select((origin.y+at*r.y)/size,tree_.y,state_!=0u);`:`hit.altitude=(origin.y+at*r.y)/size;`}
 }
 return hit;}

`
const woodGW=on=>`fn ${on?'cacheFelledGW':'cacheWoodGW'}(i:u32){

 let slab=i/1536u;let pos=i%1536u;let job=1829u+3u*slab+(pos+24u)/528u;
 let flags=u32(woodPoseGW[job].x);if flags==0u{return;}
 let pixel=vec2i(i32(i32((slab%32u)*24u+pos%24u)),i32(i32((slab/32u)*64u+pos/24u)));
 var overlap=false;
 if (flags&3u)!=0u{let prev=pixel+vec2i(woodPoseGW[job].yz);
  overlap=all(prev>=vec2i(0))&&all(prev<vec2i(768,512));
  if overlap&&(flags&1u)!=0u{return;}}
 let idWood=woodSlotGW(pixel);let slot=1564900u+idWood/2u;let channel=2u*(idWood%2u);
 if (flags&12u)==0u{coastView[slot][channel]=-132.;return;}
 let tile=u32(woodPoseGW[job].w);let uv=(vec2f(pixel)+.5)/vec2f(768.,512.);
 let plane=groveCenter()+(uv-.5)*vec2f(60.,48.);let light=normalize(treeLight);let e=vec3f(plane.x,0.,plane.y)+light*48.;
 var depthGW=-132.;
 if (flags&4u)!=0u{
  if overlap&&(flags&2u)!=0u{depthGW=coastView[slot][channel+1u];}
  else{let st=groveRay${on?'F':''}(e,-light,true,tile,1u);depthGW=48.-st.t;coastView[slot][channel+1u]=depthGW;}}
 if (flags&8u)!=0u{let hit=groveRay${on?'F':''}(e,-light,true,tile,2u);depthGW=max(depthGW,48.-hit.t);}
 coastView[slot][channel]=depthGW;}
`
const traceTextGW=on=>`fn ${on?'traceFelledGW':'traceGrove'}(p:Pixel)->vec4f{
 let tile=min(vec2u(31u,23u),vec2u(p.uv*vec2f(32.,24.)));
 let bound=rootStock[5338u+tile.x+32u*tile.y];let slope=(p.uv-.5)*vec2f(controls[0].w,1.)*1.04;
 if any(slope<bound.xy)||any(slope>bound.zw){return vec4f(0.,0.,0.,180.);}
 if tierGW()==0u{return ${on?'shadeFelledGW':'shadeGroveGW'}(p,tile);}
 let size=vec2u(round((vec2f(p.px)+.5)/p.uv));let index=p.px.x+size.x*p.px.y;
 if index>=(arrayLength(&groveKeepGW)-16u)/3u{return ${on?'shadeFelledGW':'shadeGroveGW'}(p,tile);}
 let slot=16u+3u*index;let key=((groveKeepGW[0]*2654435761u)^(size.x|(size.y<<16u)))|1u;
 if groveKeepGW[slot+2u]==key{return vec4f(unpack2x16float(groveKeepGW[slot]),unpack2x16float(groveKeepGW[slot+1u]));}
 let color=${on?'shadeFelledGW':'shadeGroveGW'}(p,tile);
 let front=pack2x16float(color.xy);let back=pack2x16float(color.zw);
 groveKeepGW[slot]=front;groveKeepGW[slot+1u]=back;groveKeepGW[slot+2u]=select(key,0u,wetRockGW);
 return vec4f(unpack2x16float(front),unpack2x16float(back));}
fn ${on?'shadeFelledGW':'shadeGroveGW'}(p:Pixel,tile:vec2u)->vec4f{
 let e=eyeB();let ray=viewRay(p.uv);
 let h=groveRay${on?'F':''}(e,ray,false,768u+tile.x+32u*tile.y,0u);
 if h.t>=179.{return vec4f(0.,0.,0.,180.);}
 let pos=e+ray*h.t;let nl=dot(h.normal,normalize(treeLight));
 let sky=.5+.5*h.normal.y;let shade=groveShade(pos);
 if h.typeId>=10u{
 let stone=h.typeId==10u;
 let coord=select(pos.xy,pos.zy,abs(h.normal.x)>abs(h.normal.z));
 let uv=select(coord,pos.xz,abs(h.normal.y)>.68);
 let lod=clamp(log2(1.+h.t*1350./controls[1].w),0.,6.);
 if stone{
 wetRockGW=true;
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
${on?` let drifted=fellCharGW(rgb*lightB*(.26+.74*smoothstep(.0,.18,h.altitude)),lightB*.5,false)+rgb*fellLightGW(pos,h.normal);
 return vec4f(mix(drifted,vec3f(.34,.31,.37),1.-exp(-.006*h.t)),h.t);}`:` return vec4f(mix(rgb*lightB*(.26+.74*smoothstep(.0,.18,h.altitude)),vec3f(.34,.31,.37),1.-exp(-.006*h.t)),h.t);}`}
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
${on?` let burnt=fellCharGW(color,light*.55+ambient*.5,!wood)+albedo*fellLightGW(pos,h.normal);
 return vec4f(mix(burnt,vec3f(.34,.31,.37),haze),h.t);}`:` return vec4f(mix(color,vec3f(.34,.31,.37),haze),h.t);}`}
`
export const shader=fellShader+`
var<storage,read> plantPackGW:array<vec2u>;
fn plantRangeGW(variant:u32)->vec2f{return vec2f(plantPackGW[variant]);}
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

fn groveSeed(j:u32)->vec4f{
 if j>=134u{return coastView[467038u+j-134u];}
 var g=coastView[select(319488u+min(j,45u),466990u+min(47u,j-46u),j>=46u)];
 if j>=94u{

 let tree=coastView[319488u+(j-94u)%24u];let idB=vec2f(f32(j),tree.x);
 let offset=vec2f(diceLL(idB)-.5,diceLL(idB+4.)-.5)*vec2f(5.1,4.6);
 g=vec4f(tree.xy+offset,select(1.35, .72,j>=118u)+1.14*diceLL(idB-9.),0.);
 }
 return g;}
fn groveScale(g:vec4f,j:u32)->f32{if j>=134u{return g.z;}return g.z*select(select(1.22,1.39,j>=46u&&j<94u),.88,j<12u);}

fn groveFrame()->mat3x3f{
 let f=vec3f(controls[9].x,0.,-controls[9].y);let up=vec3f(0.,1.,0.);
 return transpose(mat3x3f(vec3f(-f.z,0.,f.x),-f*controls[9].z-up*controls[9].w,f*controls[9].w-up*controls[9].z));}

fn groveVariant(j:u32,seed:f32)->u32{
 if j>=134u{return 15u+j-134u;}
 var variant=j%5u;
 if j>=12u{variant+=5u;}
 if j>=46u{variant=10u+select(array<u32,3>(0u,1u,3u)[j%3u],select(2u,4u,seed>.5),j%4u==0u);}
 if j>=94u{variant=select(9u,5u+j%2u,j%3u==0u);}
 return variant;}
var<storage,read> treeBoxGW:array<vec4f>;

fn plantBoxGW(old:vec4f,id:u32,dt:f32)->vec4f{
 let j=id%146u;
 if id>=292u&&id<438u{return windPoseGW(j);}
 let g=groveSeed(j);let scale=groveScale(g,j);
 if id>=146u&&id<292u{
  if all(old.xz==g.xy)&&old.w==scale&&any(abs(g.xy-gridB())>vec2f(16.)){return old;}
  return vec4f(g.x,terrainB(g.xy).x-.027*scale,g.y,scale);}
 let seed=diceLL(g.xy+17.);let variant=groveVariant(j,seed);
 if id>=438u{return vec4f(plantRangeGW(variant),seed,f32(variant));}
 let root=plantNodeGW(u32(plantRangeGW(variant).x));let lo=root[0].xyz;let hi=root[1].xyz;
 let h=(lo.y+hi.y)*.5;let dy=(hi.y-lo.y)*.5;
 let radius=length(max(abs(lo.xz),abs(hi.xz)))+select(.04,.14,j>=46u&&j<94u)*max(abs(lo.y),abs(hi.y));
 let y=terrainB(g.xy).x+(h-.027)*scale;
 let felled=select(0.,2.*dy+.2,(fellAtGW(j,g.xy)&2u)!=0u);
return vec4f((radius+felled)*scale,dy*scale,y,scale);}
fn groveBin(index:u32)->vec4f{
 let tile=(index/2u)%768u;let shadow=index<1536u;
 let halfTile=.5/vec2f(32.,24.);
 let uv=(vec2f(f32(f32(tile%32u)),f32(f32(tile/32u)))+.5)*2.*halfTile;
 let center=groveCenter()+(uv-.5)*vec2f(60.,48.);
 let pad=halfTile*vec2f(60.,48.)+.14;
 let eye=eyeB();let frame=groveFrame();let width=vec2f(controls[0].w,1.)*1.04;
 let slope=(uv-.5)*width;let spread=halfTile*width;
 if shadow{

 let base=vec3f(center.x,0.,center.y)-eye;
 let v=frame*base;let dir=frame*(treeLight/treeLight.y);
 let margin=length(pad)*(1.+.5*width);

 let edge=vec4f(.5*width*v.z+margin+v.xy,.5*width*v.z+margin-v.xy);
 let slopeY=vec4f(.5*width*dir.z+dir.xy,.5*width*dir.z-dir.xy);
 let entering=select(vec4f(-100.),-edge/max(vec4f(.000001),slopeY),slopeY>vec4f(.000001));
 let leaving=select(vec4f(100.),-edge/min(vec4f(-.000001),slopeY),slopeY<vec4f(-.000001));
 let low=max(-3.,max(max(entering.x,entering.y),max(entering.z,entering.w)));
 let high=min(22.,min(min(leaving.x,leaving.y),min(leaving.z,leaving.w)));
 if low>high{return vec4f(0.);}
 }
 var masks=vec4u(0u);
 for(var k=0u;k<76u;k++){
 let j=k+76u*(index%2u);if j>=146u{break;}
 let box=treeBoxGW[j];let xz=treeBoxGW[146u+j].xz;let radius=box.x;let dy=box.y;let y=box.z;
 if shadow{
 let delta=abs(center-xz+y*treeLight.xz/treeLight.y);
 if any(delta>pad+radius+dy*abs(treeLight.xz/treeLight.y)){continue;}
 }else{
 let v=frame*(vec3f(xz.x,y,xz.y)-eye);let r=length(box.xy);
 if v.z< -r||any(abs(v.xy-v.z*slope)>spread*max(v.z,0.)+r*(1.+abs(slope)+spread)){continue;}
 }
 masks[k/19u]|=1u<<(k%19u);
 }
 return vec4f(masks);}
var<storage,read> treeMasksGW:array<vec4f>;

fn branchRectGW(id:u32)->vec4f{
 let j=id/8u;let turn=treeBoxGW[292u+j];let anchor=treeBoxGW[146u+j];
 let dir=treeBoxGW[438u+j];var node=u32(dir.x);
 if dir.y<=dir.x{return vec4f(1e7,1e7,-1e7,-1e7);}
 for(var bit=2u;bit!=0u;bit>>=1u){
  if plantNodeGW(node)[1].w!=0.{break;}
  let left=node+2u;node=select(left,u32(plantNodeGW(left)[0].w),(id&bit)!=0u);}
 let found=plantNodeGW(node);var lo=found[0].xyz;var hi=found[1].xyz;
 if (fellAtGW(j,anchor.xz)&2u)!=0u{let span=fellBoundsGW(j,lo,hi);lo=span[0];hi=span[1];}
 let mid=(lo+hi)*(.5*anchor.w);let ext=(hi-lo)*(.5*anchor.w);

 let a=turn.xy/dot(turn.xy,turn.xy);let b=vec2f(-a.y,a.x);
 let xz=anchor.xz+a*mid.x+b*mid.z+turn.zw*mid.y;let h=anchor.y+mid.y;
 if (id&4u)==0u{
  let slope=treeLight.xz/treeLight.y;let c=xz-h*slope;
  let span=abs(a)*ext.x+abs(b)*ext.z+abs(turn.zw-slope)*ext.y+.004;
  return vec4f(c-span,c+span);}
 let frame=groveFrame();let c=frame*(vec3f(xz.x,h,xz.y)-eyeB());
 let span=abs(frame*vec3f(a.x,0.,a.y))*ext.x+abs(frame*vec3f(b.x,0.,b.y))*ext.z+
   abs(frame*vec3f(turn.z,1.,turn.w))*ext.y+.004;
 let nearZ=c.z-span.z;let farZ=c.z+span.z;
 if farZ<0.{return vec4f(1e7,1e7,-1e7,-1e7);}
 if nearZ<=.001{return vec4f(-1e7,-1e7,1e7,1e7);}
 let low=c.xy-span.xy;let high=c.xy+span.xy;
 return vec4f(min(low/nearZ,low/farZ),max(high/nearZ,high/farZ));}
fn masksOnceGW(old:vec4f,i:u32,dt:f32)->vec4f{
 if i>=3072u{return branchRectGW(i-3072u);}
 return groveBin(i);}
fn trimGroveGW(i:u32)->vec4f{
 var masks=vec4u(treeMasksGW[i]);if all(masks==vec4u(0u)){return vec4f(0.);}
 let tile=(i/2u)%768u;let light=i<1536u;
 let dims=select(vec2f(controls[0].w,1.)*1.04,vec2f(60.,48.),light);
 let halfTile=.5/vec2f(32.,24.);let extent=halfTile*dims+.0001;
 let center=((vec2f(f32(f32(tile%32u)),f32(f32(tile/32u)))+.5)*2.*halfTile-.5)*dims+select(vec2f(0.),groveCenter(),light);
 let low=center-extent;let high=center+extent;
 for(var lane=0u;lane<4u;lane++){
  var bits=masks[lane];while bits!=0u{
   let pos=firstTrailingBit(bits);bits&=bits-1u;
   let j=(i%2u)*76u+lane*19u+pos;let start=3072u+8u*j+select(4u,0u,light);
   var keepBranch=false;
   for(var child=0u;child<4u;child++){
    let rect=treeMasksGW[start+child];
    if all(rect.xy<=high)&&all(rect.zw>=low){keepBranch=true;break;}}
   if !keepBranch{masks[lane]&=~(1u<<pos);}}}
 return vec4f(masks);}
fn windSecondsGW()->f32{let seconds=controls[1].x;let tier=tierGW();if tier==0u{return seconds;}
 let rate=select(20.,10.,tier==2u);return floor(seconds*rate)/rate;}
fn windPoseGW(j:u32)->vec4f{let xz=groveSeed(j).xy;let seed=diceLL(xz+17.);let angle=select(6.28*seed,1.72*(seed-.5),j<12u);

 if j>=134u{return vec4f(cos(angle),sin(angle),0.,0.);}
 let phase=windSecondsGW()*1.6-.35*xz.x-.2*xz.y;
 let bend=select(select(.028,.11,j>=46u&&j<94u),.005,j<12u);
 let calm=select(1.,0.,(fellAtGW(j,xz)&2u)!=0u&&fellGW[4u*j+1u].w>.05);
 return vec4f(cos(angle),sin(angle),calm*bend*(.7*sin(phase)+.39*sin(phase*1.77+seed)),calm*bend*.48*cos(.76*phase));}
fn tileRectGW(tile:u32)->vec4f{
 let dims=vec2f(controls[0].w,1.)*1.04;let halfTile=.5/vec2f(32.,24.);let extent=halfTile*dims+.0001;
 let center=((vec2f(f32(tile%32u),f32(tile/32u))+.5)*2.*halfTile-.5)*dims;
 let low=center-extent;let high=center+extent;
 var bound=vec4f(1e7,1e7,-1e7,-1e7);
 for(var side=0u;side<2u;side++){let masks=vec4u(treeMasksGW[1536u+tile*2u+side]);
  for(var lane=0u;lane<4u;lane++){var bits=masks[lane];while bits!=0u{
   let j=side*76u+lane*19u+firstTrailingBit(bits);bits&=bits-1u;
   for(var child=0u;child<4u;child++){
    let rect=treeMasksGW[3076u+8u*j+child];
    if all(rect.xy<=high)&&all(rect.zw>=low){bound=vec4f(min(bound.xy,max(rect.xy,low)),max(bound.zw,min(rect.zw,high)));}}}}}
 return bound;}
fn plantRoots(old:vec4f,id:u32,dt:f32)->vec4f{
 if id>=5338u{return tileRectGW(id-5338u);}
 if id>=5192u{return treeBoxGW[id-5192u];}
 if id>=3656u{
  let tile=id-3656u;let eye=eyeB();let frame=groveFrame();var depth=array<f32,8>(1e5,1e5,1e5,1e5,1e5,1e5,1e5,1e5);
  for(var side=0u;side<2u;side++){let masks=vec4u(treeMasksGW[tile*2u+side]);
   for(var k=0u;k<4u;k++){var bits=masks[k];let n=4u*side+k;
    while bits>0u{let j=n*19u+firstTrailingBit(bits);bits&=bits-1u;let box=treeBoxGW[j];let p=treeBoxGW[146u+j].xz;
     let center=vec3f(p.x,box.z,p.y);let dist=select((frame*(center-eye)).z,-dot(center,normalize(treeLight)),tile<768u);
     depth[n]=min(depth[n],dist-length(box.xy));}}}
  var code=0u;var count=0u;
  for(var n=0u;n<8u;n++){var best=1e5;var which=0u;
   for(var k=0u;k<8u;k++){if depth[k]<best{best=depth[k];which=k;}}
   if best>=1e5{break;}depth[which]=1e5;code|=which<<(3u*n);count++;}
  return vec4f(f32(code),f32(count),0.,0.);}
 if id>=3510u{let j=id-3510u;return vec4f(turnLeaf(-normalize(treeLight),treeBoxGW[292u+j]),treeBoxGW[j].z);}
 if id>=438u{return trimGroveGW(id-438u);}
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
fn rememberWoodGW(i:u32){if i<292u{woodPoseGW[i]=rootStock[3u*(i/2u)+i%2u];}
 if i==292u{woodPoseGW[i]=vec4f(groveCenter(),plantVersionGW(),5.);}
 if i>=293u&&i<1829u{let k=i-293u;woodPoseGW[i]=rootStock[438u+k];
  if k%2u==0u{let slot=2597u+k/4u;let lane=k%4u;let order=rootStock[3656u+k/2u];woodPoseGW[slot][lane]=order.x;woodPoseGW[slot][lane+1u]=order.y;}}}
fn stoneNGW(x:f32)->vec3f{
 let code=u32(x);let o=(vec2f(f32(code&255u),f32(code>>8u))-128.)/127.;
 var n=vec3f(o,1.-abs(o.x)-abs(o.y));
 if n.z<0.{n=vec3f((1.-abs(n.yx))*select(vec2f(-1.),vec2f(1.),n.xy>=vec2f(0.)),n.z);}
 return normalize(n);}
${rayGW(false)}${rayGW(true)}
const treeLight=vec3f(.288,.61,-1.);

fn groveCenter()->vec2f{return round(vec2f(controls[2].x,max(28.,controls[2].y))*vec2f(12.8,512./48.))/vec2f(12.8,512./48.);}
fn woodSlotGW(j:vec2i)->u32{let dim=vec2i(768,512);let offset=vec2i(round(groveCenter()*vec2f(12.8,512./48.)));let k=((j+offset)%dim+dim)%dim;return u32(k.x+768*k.y);}

fn sunCornerGW(tile:vec2i)->vec2i{return vec2i(tile.x*24,(tile.y*64+1)/3);}
fn sunTileGW(pixel:vec2i)->vec2i{return vec2i(pixel.x/24,(pixel.y*3+1)/64);}
fn savedOrderGW(prev:u32)->vec2f{let pair=woodPoseGW[2597u+prev/2u];return select(pair.xy,pair.zw,prev%2u!=0u);}
var<storage,read_write> groveKeepGW:array<u32>;
fn stampGroveGW(){
 let eye=eyeB();let axes=controls[9];
 var seen=array<f32,13>(eye.x,eye.y,eye.z,axes.x,axes.y,axes.z,axes.w,controls[0].w,controls[1].w,controls[2].x,controls[2].y,plantVersionGW(),fellStampGW());
 var moved=groveKeepGW[0]==0u;
 for(var k=0u;k<13u;k++){let word=bitcast<u32>(seen[k]);if groveKeepGW[1u+k]!=word{groveKeepGW[1u+k]=word;moved=true;}}
 for(var i=0u;i<292u&&!moved;i++){moved=any(woodPoseGW[i]!=rootStock[3u*(i/2u)+i%2u]);}
 if moved{groveKeepGW[0]+=1u;}}
fn shadowTestGW(tile:u32){
 if tile==0u&&tierGW()>0u{stampGroveGW();}
 let old=woodPoseGW[292u];let shift=vec2i(round((groveCenter()-old.xy)*vec2f(12.8,512./48.)));
 let xy=vec2i(i32(tile%32u),i32(tile/32u));let dim=vec2i(768,512);
 let lo=sunCornerGW(xy)+shift;let hi=sunCornerGW(xy+1)+shift;
 let inside=all(lo>=vec2i(0))&&all(hi<=dim);
 let valid=old.z==plantVersionGW()&&old.w==5.&&all(hi>vec2i(0))&&all(lo<dim);
 let a=rootStock[438u+tile*2u];let b=rootStock[439u+tile*2u];
 let rocks=u32(b.w)&8190u;let moving=any(a!=vec4f(0.))||any(b.xyz!=vec3f(0.))||(u32(b.w)&1u)!=0u;
 var staticValid=valid&&rocks!=0u;var reuse=valid;
 if valid{
  let first=sunTileGW(max(lo,vec2i(0)));let last=sunTileGW(min(hi,dim)-1);
  let order=rootStock[3656u+tile].xy;
  for(var y=first.y;y<=last.y;y++){for(var x=first.x;x<=last.x;x++){
   let prev=u32(x+32*y);let prevB=woodPoseGW[294u+prev*2u];
   if rocks!=(u32(prevB.w)&8190u){staticValid=false;reuse=false;}
   if any(prevB!=b)||any(woodPoseGW[293u+prev*2u]!=a){reuse=false;}

   if moving&&any(savedOrderGW(prev)!=order){reuse=false;}
  }}
  if staticValid{var left=rocks;while left!=0u{
   let j=133u+firstTrailingBit(left);left&=left-1u;
   if any(woodPoseGW[j*2u]!=rootStock[j*3u])||any(woodPoseGW[j*2u+1u]!=rootStock[j*3u+1u]){staticValid=false;reuse=false;break;}}}
  if reuse&&moving{for(var lane=0u;lane<8u&&reuse;lane++){
   var bits=u32(select(a,b,lane>=4u)[lane%4u]);if lane==7u{bits&=1u;}
   while bits!=0u{let j=lane*19u+firstTrailingBit(bits);bits&=bits-1u;
    if any(woodPoseGW[j*2u]!=rootStock[j*3u])||any(woodPoseGW[j*2u+1u]!=rootStock[j*3u+1u]){reuse=false;break;}}}}
  if fellStampGW()>.5{for(var lane=0u;lane<8u;lane++){
   var bits=u32(select(a,b,lane>=4u)[lane%4u]);
   while bits!=0u{let j=lane*19u+firstTrailingBit(bits);bits&=bits-1u;
    if j<146u&&(u32(fellGW[4u*j+4u].w)&4u)!=0u{reuse=false;staticValid=false;}}}}
 }

 let job=3u*(tile%32u+32u*(tile/96u))+(tile/32u)%3u;
 var flags=0u;
 if !(reuse&&inside){flags=16u|select(0u,1u,reuse)|select(0u,2u,staticValid)|select(0u,4u,rocks!=0u)|select(0u,8u,moving);}
 woodPoseGW[1829u+job]=vec4f(f32(flags),vec2f(shift),f32(tile));}
${woodGW(false)}${woodGW(true)}
fn shadowTapGW(j:vec2i)->f32{let p=woodSlotGW(j);return coastView[1564900u+p/2u][2u*(p%2u)];}
fn groveShade(pt:vec3f)->f32{
 let plane=pt.xz-pt.y*treeLight.xz/treeLight.y;
 let uv=(plane-groveCenter())/vec2f(60.,48.)+.5;
 if any(uv<vec2f(.004))||any(uv>vec2f(.996)){return 0.;}
 let coord=uv*vec2f(768.,512.)-.5;let edge=vec2i(floor(coord));let f=fract(coord);
 let base=pt.y/normalize(treeLight).y;
 let shadow=vec4f(shadowTapGW(edge),shadowTapGW(edge+vec2i(1,0)),shadowTapGW(edge+vec2i(0,1)),shadowTapGW(edge+vec2i(1)));
 let amount=smoothstep(vec4f(.14),vec4f(.46),shadow-base);
 return mix(mix(amount.x,amount.y,f.x),mix(amount.z,amount.w,f.x),f.y);}
var<private> wetRockGW:bool;
${traceTextGW(false)}${traceTextGW(true)}
`

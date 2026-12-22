export const RECORDS=24,REC=64,RECS=150,EMIT=RECS+RECORDS*REC,EMITTERS=64,CHIP=EMIT+2*EMITTERS,CHIPS=48,CHARS=CHIP+3*CHIPS,LIGHTS=CHARS+256*RECORDS,GRIDS=LIGHTS+10,GRID_SLOTS=8,GRID_SIZE=6912,SHADE=GRIDS+GRID_SLOTS*GRID_SIZE,SHADES=12,BROKEN=SHADE+SHADES,BROKEN_MAX=96,TOTAL=BROKEN+2+4*BROKEN_MAX

export const breakShader=`
var<storage,read> fellGW:array<vec4f>;
var<private> fellHitGW:vec4f;
var<private> fellGlowGW:f32;
var<private> fellSootGW:f32;
var<private> fellCapOnGW:u32;
var<private> fellCapRecGW:u32;
var<private> fellCapPieceGW:u32;
var<private> fellCapPGW:vec3f;
var<private> fellCapNGW:vec3f;
var<private> fellCapWGW:vec3f;
fn fellStampGW()->f32{return fellGW[0].x;}
fn fellAtGW(j:u32,xz:vec2f)->u32{if j>=146u{return 0u;}let slot=fellGW[4u+j];
 if slot.z<.5||any(abs(slot.xy-xz)>vec2f(.06)){return 0u;}return u32(slot.w);}
fn fellRecGW(j:u32)->u32{return `+RECS+`u+`+REC+`u*(u32(fellGW[4u+j].z)-1u);}
fn fellDirtyGW(j:u32)->bool{return (u32(fellGW[4u+j].w)&4u)!=0u;}
fn fellCalmGW(j:u32)->bool{return (u32(fellGW[4u+j].w)&10u)!=0u;}
fn fellTurnGW(q:vec4f,v:vec3f)->vec3f{let t=2.*cross(q.xyz,v);return v+q.w*t+cross(q.xyz,t);}
fn fellToGW(piece:u32,p:vec3f)->vec3f{let a=fellGW[piece].xyz;let q=fellGW[piece+1u];let t=fellGW[piece+2u].xyz;
 return a+fellTurnGW(vec4f(-q.xyz,q.w),p-t-a);}
fn fellSwingGW(piece:u32,d:vec3f)->vec3f{let q=fellGW[piece+1u];return fellTurnGW(vec4f(-q.xyz,q.w),d);}
fn fellOutGW(piece:u32,d:vec3f)->vec3f{return fellTurnGW(fellGW[piece+1u],d);}
fn fellBoundsGW(j:u32,lo:vec3f,hi:vec3f)->mat2x3f{
 let rec=fellRecGW(j);let count=u32(fellGW[rec].y);var low=vec3f(1e4);var high=vec3f(-1e4);
 for(var k=0u;k<count;k++){let piece=rec+24u+9u*k;let a=fellGW[piece].xyz;let t=fellGW[piece+2u].xyz;
  for(var c=0u;c<8u;c++){let corner=select(lo,hi,vec3<bool>((c&1u)!=0u,(c&2u)!=0u,(c&4u)!=0u));
   let p=a+fellOutGW(piece,corner-a)+t;low=min(low,p);high=max(high,p);}}
 return mat2x3f(low,high);}
var<private> fellBendGW:vec4f;var<private> fellCrownGW:vec4f;
var<private> fellSkipOnGW:bool;
fn fellBrokenCountGW()->u32{return u32(fellGW[`+BROKEN+`u].x);}
fn fellUpGW(piece:u32)->vec3f{return fellSwingGW(piece,vec3f(0.,1.,0.));}
fn fellReachGW(d:f32)->f32{return clamp(d/max(.001,fellCrownGW.w),0.,1.);}
fn fellSagGW(out_:f32,y:f32)->f32{return 1.5*(fellBendGW.w-1.)*smoothstep(0.,.5,out_)*max(0.,y-fellBendGW.x-.2);}
fn fellBentGW(piece:u32,v:vec3f,size:f32,base:f32)->vec3f{
 let a=fellGW[piece].xyz;let y=base+size*(fellOutGW(piece,v-a)+a+fellGW[piece+2u].xyz).y;
 let out_=fellReachGW(length(v-fellCrownGW.xyz));
 let loose=y-fellBendGW.z*out_*out_-fellSagGW(out_,y);
 let floor_=fellBendGW.x+.04+.22*out_*fellHashGW(floor(v*7.));let soft=.1;let d=(loose-floor_)/soft;
 let held=floor_+soft*select(log(1.+exp(d)),d,d>14.);
 return v+fellUpGW(piece)*((held-y)/size);}
fn brokenRayGW(e:vec3f,r:vec3f,isLight:bool)->PalmTrace{
 var hit=PalmTrace(vec3f(0.),180.,vec3f(0.,1.,0.),0u,1.,0.);
 let head=`+BROKEN+`u;let count=u32(fellGW[head].x);
 let safe=1./select(vec3f(.000001),r,abs(r)>vec3f(.000001));
 {let a=(vec3f(fellGW[head].yzw)-e)*safe;let b=(fellGW[head+1u].xyz-e)*safe;let lo=min(a,b);let hi=max(a,b);
  if max(max(lo.x,lo.y),max(lo.z,.02))>min(hi.x,min(hi.y,hi.z)){return hit;}}
 var winner=0u;var selected=0u;var weights=vec3f(0.);var orient=1.;var winPiece=0u;var winSlot=0u;var capped=false;
 for(var k=0u;k<count;k++){
  let at_=head+2u+4u*k;let low_=fellGW[at_];let high_=fellGW[at_+1u];
  {let a=(low_.xyz-e)*safe;let b=(high_.xyz-e)*safe;let lo=min(a,b);let hi=max(a,b);
   if max(max(lo.x,lo.y),max(lo.z,.02))>min(min(hi.x,hi.y),min(hi.z,hit.t)){continue;}}
  let j=u32(low_.w);let index=u32(high_.w);
  let anchor=rootStock[3u*j];let turn=rootStock[3u*j+1u];let range=rootStock[3u*j+2u];let size=anchor.w;
  let rec=fellRecGW(j);let piece=rec+24u+9u*index;let flags=u32(fellGW[4u+j].w);
  let o=fellToGW(piece,turnLeaf(e-anchor.xyz,turn)/size);let d=fellSwingGW(piece,turnLeaf(r,turn));
  let inv=1./select(vec3f(.000001),d,abs(d)>vec3f(.000001));
  fellBendGW=fellGW[at_+2u];fellCrownGW=fellGW[at_+3u];
  let bending=!isLight&&fellBendGW.w>0.;
  let up=fellUpGW(piece);let pivot_=fellGW[piece].xyz;let height=anchor.y+size*(pivot_.y+fellGW[piece+2u].y);
  if !isLight{let t=fellCapGW(rec,piece,o*size*1000.,d,hit.t);if t<hit.t{hit.t=t;winner=j+1u;winPiece=piece;capped=true;}}
  var i=u32(range.x);let last=u32(range.y);
  for(var step_=0;step_<3000&&i<last;step_++){
   let node=plantNodeGW(i);let low=node[0];let high=node[1];
   if fellCulledGW(piece,low.xyz*size*1000.,high.xyz*size*1000.){i=u32(low.w);continue;}
   var bmin=low.xyz;var bmax=high.xyz;
   if bending{
    let mid=(bmin+bmax)*.5;let halfB=(bmax-bmin)*.5;let half_=size*dot(abs(up),halfB);let centre=height+size*dot(up,mid-pivot_);
    let span=length(halfB);let apart=length(mid-fellCrownGW.xyz);
    let lowY=centre-half_;let highY=centre+half_;
    let far_=fellReachGW(apart+span);let near_=fellReachGW(apart-span);
    let deep=max(-fellSagGW(far_,highY)-abs(fellBendGW.z)*far_*far_,fellBendGW.x+.04-highY);
    let shallow=max(-fellSagGW(near_,lowY)+abs(fellBendGW.z)*far_*far_,fellBendGW.x+.04+.22*far_+.07-lowY);
    let down=up*(deep/size);let lift=up*(shallow/size);
    bmin+=min(down,lift);bmax+=max(down,lift);}
   let a=(bmin-o)*inv;let b=(bmax-o)*inv;let nearB=min(a,b);let farB=max(a,b);
   if max(max(nearB.x,nearB.y),max(nearB.z,.025/size))>min(min(farB.x,farB.y),min(farB.z,hit.t/size)){i=u32(low.w);continue;}
   i+=2u;
   for(var n=u32(high.w);n>0u;n--){
    let base=i;i+=3u;
    let tri=plantFaceGW(base);var v=tri[0].xyz;var da=tri[1].xyz;var db=tri[2].xyz;
    let leafy=((430u>>u32(tri[1].w))&1u)!=0u;
    let still=v+(da+db)*.333;
    if bending&&leafy{if fellClipGW(piece,still*size*1000.)<0.{continue;}let p0=fellBentGW(piece,v,size,anchor.y);let p1=fellBentGW(piece,v+da,size,anchor.y);let p2=fellBentGW(piece,v+db,size,anchor.y);v=p0;da=p1-p0;db=p2-p0;}
    let p=cross(d,db);let det=dot(da,p);if abs(det)<.000000001{continue;}
    let diff=o-v;let num=dot(diff,p);if num<min(0.,det)||num>max(0.,det){continue;}let invDet=1./det;let f=num*invDet;
    let q=cross(diff,da);let g=dot(d,q)*invDet;if g<0.||f+g>1.{continue;}
    let at=dot(db,q)*size*invDet;if at<.026||at>=hit.t{continue;}
    let lp=(o+d*(at/size))*size*1000.;
    if (flags&18u)!=0u&&!(bending&&leafy)&&!fellKeepGW(rec,piece,lp,leafy){continue;}
    if leafy&&(flags&32u)!=0u{let burn=fellBurnGW(rec,lp).x;if burn>.04&&fellNoiseGW(lp*.028)*.65+fellNoiseGW(lp*.09+7.)*.35<smoothstep(.04,.42,burn)*.95{continue;}}
    hit.t=at;winner=j+1u;winPiece=piece;capped=false;selected=base;weights=vec3f(1.-g-f,f,g);orient=sign(det);
    if isLight{return hit;}
   }
  }
 }
 if winner==0u||isLight{return hit;}
 let anchor=rootStock[3u*winner-3u];let spun=rootStock[3u*winner-2u];
 let tree_=fellToGW(winPiece,turnLeaf(e-anchor.xyz,spun)/anchor.w+turnLeaf(r,spun)*(hit.t/anchor.w));
 let rec=fellRecGW(winner-1u);
 let burnt=fellBurnGW(rec,tree_*anchor.w*1000.);fellHitGW=vec4f(tree_*anchor.w,burnt.x);fellGlowGW=burnt.y;
 if capped{
  let pmm=tree_*anchor.w*1000.;let inner=fellNormalGW(rec,winPiece,pmm);let face=fellOutGW(winPiece,inner);
  let world=vec2f(spun.x*face.x-spun.y*face.z,spun.y*face.x+spun.x*face.z);
  hit.normal=normalize(vec3f(world.x,face.y-dot(world,spun.zw),world.y));
  fellCapOnGW=1u;fellCapPGW=pmm;fellCapNGW=inner;fellCapWGW=hit.normal;fellCapRecGW=rec;fellCapPieceGW=winPiece;
  hit.rgb=vec3f(.5);hit.tone=1.;hit.typeId=4u;hit.altitude=.6;return hit;}
 hit=resolvePlantGW(hit,selected,weights,winner,orient,e,r,false,winPiece);
 hit.altitude=tree_.y;return hit;}
fn traceBrokenGW(p:Pixel)->vec4f{
 let e=eyeB();let ray=viewRay(p.uv);
 let h=brokenRayGW(e,ray,false);
 if h.t>=179.{return vec4f(0.,0.,0.,180.);}
 if fellCapOnGW!=0u{let pos=e+ray*h.t;let inner=fellShadeCapGW(fellCapRecGW,fellCapPieceGW,h.t,ray,groveShade(pos),pos);return vec4f(mix(inner,vec3f(.34,.31,.37),1.-exp(-.006*h.t)),h.t);}
 return shadePlantGW(h,e,ray);}
fn cacheBrokenGW(i:u32){
 let slab=i/1536u;let pos=i%1536u;let job=1829u+3u*slab+(pos+24u)/528u;
 let flags=u32(woodPoseGW[job].x);if flags==0u||(flags&12u)==0u{return;}
 let pixel=vec2i(i32(i32((slab%32u)*24u+pos%24u)),i32(i32((slab/32u)*64u+pos/24u)));
 if (flags&1u)!=0u{let prev=pixel+vec2i(woodPoseGW[job].yz);if all(prev>=vec2i(0))&&all(prev<vec2i(768,512)){return;}}
 let idWood=woodSlotGW(pixel);let slot=cvWoodGW+idWood/2u;let channel=2u*(idWood%2u);
 let uv=(vec2f(pixel)+.5)/vec2f(768.,512.);
 let plane=groveCenter()+(uv-.5)*vec2f(60.,48.);let light=normalize(treeLight);
 let depth=48.-brokenRayGW(vec3f(plane.x,0.,plane.y)+light*48.,-light,true).t;
 if depth>coastView[slot][channel]{coastView[slot][channel]=depth;}}
fn fellHashGW(p:vec3f)->f32{var a=fract(p*.1031);a+=dot(a,a.zyx+31.32);return fract((a.x+a.y)*a.z);}
fn fellNoiseGW(p:vec3f)->f32{let i=floor(p);let f=p-i;let w=f*f*(3.-2.*f);let x=vec2f(1.,0.);
 return mix(mix(mix(fellHashGW(i),fellHashGW(i+x.xyy),w.x),mix(fellHashGW(i+x.yxy),fellHashGW(i+x.xxy),w.x),w.y),
  mix(mix(fellHashGW(i+x.yyx),fellHashGW(i+x.xyx),w.x),mix(fellHashGW(i+x.yxx),fellHashGW(i+1.),w.x),w.y),w.z);}
fn fellCellGW(base:u32,at:u32)->vec2f{let u=bitcast<u32>(fellGW[base+at/4u][at%4u]);
 return vec2f(f32(i32(u&65535u)-16000),f32(i32(u>>16u)-16000));}
fn fellFieldGW(region:u32,p:vec3f)->vec2f{
 let lo=fellGW[region];let cell=fellGW[region+1u];let dims=vec3u(fellGW[region+2u].xyz);
 let rise=p.y-lo.y;let slant=fellGW[region+4u].zw;var q=(vec3f(p.x-slant.x*rise,p.y,p.z-slant.y*rise)-lo.xyz)/cell.xyz;
 if any(q<vec3f(0.))||any(q>=vec3f(dims)){return vec2f(-10000.,-10000.);}
 q=clamp(q-.5,vec3f(0.),vec3f(dims)-1.001);let i=vec3u(q);let f=q-vec3f(i);
 let at=i.x+dims.x*(i.y+dims.y*i.z);let base=u32(cell.w);let sy=dims.x;let sz=dims.x*dims.y;
 let a=mix(mix(fellCellGW(base,at),fellCellGW(base,at+1u),f.x),mix(fellCellGW(base,at+sy),fellCellGW(base,at+sy+1u),f.x),f.y);
 let b=mix(mix(fellCellGW(base,at+sz),fellCellGW(base,at+sz+1u),f.x),mix(fellCellGW(base,at+sz+sy),fellCellGW(base,at+sz+sy+1u),f.x),f.y);
 return mix(a,b,f.z);}
fn fellRaggedGW(p:vec3f,n:vec3f,at:vec3f,kind:u32,seed:f32,amp:f32)->f32{
 let q=p-n*dot(p,n);
 if kind==1u{
  let w=q.xz+(vec2f(fellNoiseGW(vec3f(q.xz*.021,seed+9.)),fellNoiseGW(vec3f(q.xz*.021,seed+17.)))-.5)*26.;
  let lump=fellNoiseGW(vec3f(w*.011,seed))-.5;let torn=smoothstep(.4,.72,fellNoiseGW(vec3f(w*.019,seed+2.)));
  let shard=fellNoiseGW(vec3f(w.x*.085,seed*1.7,w.y*.034));let needle=fellNoiseGW(vec3f(w.x*.19,w.y*.11,seed+4.));
  return amp*(lump*1.6+torn*pow(shard,4.)*3.4+pow(needle,5.)*(.25+torn*.7)-.6);}
 if kind==2u{
  let r=length(p-at);let s=vec3f(dot(q,vec3f(.8,.36,-.48)),dot(q,vec3f(-.6,.48,-.64)),dot(q,vec3f(0.,.8,.6)));
  let w=fellNoiseGW(s*.0047+seed);let v=fellNoiseGW(s.zxy*.0113+seed+7.);
  return amp*(sin(r*.072+w*7.)*exp(-r*.0032)*.6+(w-.5)*2.4+(v-.5)*.7);}
 return amp*((fellNoiseGW(vec3f(q.x*.06,q.y*.007,q.z*.06)+seed)-.5)*2.+(fellNoiseGW(vec3f(q.x*.2,q.y*.03,q.z*.2))-.5)*.7);}
fn fellClipGW(piece:u32,p:vec3f)->f32{
 var s=10000.;let count=u32(fellGW[piece+2u].w);
 for(var c=0u;c<count;c++){let a=fellGW[piece+3u+2u*c];let b=fellGW[piece+4u+2u*c];
  let flat_=dot(p,a.xyz)-a.w;let amp=b.y;
  if abs(flat_)>amp*2.6+4.{s=min(s,b.x*flat_);continue;}
  let at=select(vec3f(0.,a.w,0.),a.xyz*a.w,b.z==2.);
  s=min(s,b.x*(flat_-fellRaggedGW(p,a.xyz,at,u32(b.z),b.w*.013,amp)));}
 return s;}
fn fellProbeGW(rec:u32,piece:u32,p:vec3f)->vec2f{
 let count=u32(fellGW[rec].x);var orig=-10000.;var carve=-10000.;
 for(var r=0u;r<count;r++){let f=fellFieldGW(rec+5u+7u*r,p);orig=max(orig,f.x);carve=max(carve,f.y);}
 return vec2f(min(min(orig,-carve),fellClipGW(piece,p)),orig);}
fn fellCulledGW(piece:u32,low:vec3f,high:vec3f)->bool{
 let count=u32(fellGW[piece+2u].w);let mid=(low+high)*.5;let half_=(high-low)*.5;
 for(var c=0u;c<count;c++){let a=fellGW[piece+3u+2u*c];let b=fellGW[piece+4u+2u*c];
  if b.x*(dot(mid,a.xyz)-a.w)+dot(half_,abs(a.xyz))< -(b.y*2.6+4.){return true;}}
 return false;}
fn fellKeepGW(rec:u32,piece:u32,p:vec3f,leaf:bool)->bool{
 if fellClipGW(piece,p)<0.{return false;}
 if leaf{return true;}
 let count=u32(fellGW[rec].x);
 for(var r=0u;r<count;r++){let f=fellFieldGW(rec+5u+7u*r,p);if f.y>0.{return false;}}
 return true;}
fn fellCapGW(rec:u32,piece:u32,o:vec3f,d:vec3f,far:f32)->f32{
 var best=far;let count=u32(fellGW[rec].x);let m=d*1000.;
 let inv=1./select(vec3f(.0001),m,abs(m)>vec3f(.0001));
 for(var r=0u;r<count;r++){
  let region=rec+5u+7u*r;let lo=fellGW[region+5u].xyz;let hi=fellGW[region+6u].xyz;
  let a=(lo-o)*inv;let b=(hi-o)*inv;let near_=min(a,b);let farB=max(a,b);
  let t0=max(max(near_.x,near_.y),max(near_.z,.03));let t1=min(min(farB.x,farB.y),min(farB.z,best));
  if t1<=t0{continue;}
  let step_=max((t1-t0)/110.,.0055);var t=t0;var last=vec2f(1.,-1.);var u=t0;var v=t0;var refine=0;
  for(var k=0;k<120;k++){
   let at=select(t,(u+v)*.5,refine>0);let now=fellProbeGW(rec,piece,o+m*at);
   if refine>0{
    if now.x>0.{v=at;}else{u=at;}
    refine+=1;if refine>5{best=min(best,v);break;}
   }else if now.x>0.&&last.x<=0.&&last.y>0.{v=at;refine=1;}
   else{last=now;u=at;if at>=t1{break;}t=min(at+step_,t1);}}}
 return best;}
fn fellNormalGW(rec:u32,piece:u32,p:vec3f)->vec3f{
 var g=vec3f(0.);
 for(var k=0u;k<4u;k++){
  let corner=2.*vec3f(f32(((k+3u)>>1u)&1u),f32((k>>1u)&1u),f32(k&1u))-1.;
  g+=corner*fellProbeGW(rec,piece,p+corner*2.5).x;}
 return -g/max(length(g),.001);}
fn fellBurnGW(rec:u32,p:vec3f)->vec2f{
 let index=u32(fellGW[rec].w);if index==0u{return vec2f(0.);}
 let base=`+CHARS+`u+256u*(index-1u);let ax=fellGW[rec+19u];let az=fellGW[rec+20u];
 let level=(p.y-ax.z)/ax.w;let s=level/16.;let centre=vec2f(ax.x,ax.y)+vec2f(az.x,az.y)*s+fellGW[rec+21u].xy*s*s;
 let d=p.xz-centre;let u=sign(d)*sqrt(min(abs(d)/az.zw,vec2f(1.)));
 let q=clamp(vec3f((u.x+1.)*4.,level,(u.y+1.)*4.)-.5,vec3f(0.),vec3f(6.999,14.999,6.999));
 let i=vec3u(q);let f=q-vec3f(i);let at=i.x+8u*(i.y+16u*i.z);var sum=vec2f(0.);
 for(var c=0u;c<8u;c++){let o=vec3u(c&1u,(c>>1u)&1u,c>>2u);let n=at+o.x+8u*o.y+128u*o.z;let v=fellGW[base+n/4u][n%4u];
  let weight=select(1.-f,f,o==vec3u(1u));sum+=vec2f(v%256.,floor(v/256.))*weight.x*weight.y*weight.z;}
 return vec2f(sum.x/255.,sum.y/1600.);}
fn fellPlateGW(p:vec3f)->vec2f{
 let cell=floor(p);let f=p-cell;var near_=9.;var next=9.;var id=0.;
 let corner=step(vec3f(.5),f)-1.;
 for(var k=0u;k<8u;k++){
  let o=corner+vec3f(f32(k&1u),f32((k>>1u)&1u),f32(k>>2u));let c=cell+o;
  let r=o+.5+(vec3f(fellHashGW(c),fellHashGW(c+19.1),fellHashGW(c+47.7))-.5)*.8-f;
  let d=dot(r,r);if d<near_{next=near_;near_=d;id=fellHashGW(c+3.3);}else if d<next{next=d;}}
 return vec2f(sqrt(next)-sqrt(near_),id);}
fn fellCharGW(color:vec3f,light:vec3f,leaf:bool)->vec3f{
 fellSootGW=1.;let burn=fellHitGW.w;if burn<=.001{return color;}
 let q=fellHitGW.xyz;let grain=fellNoiseGW(q*vec3f(11.,5.,11.));
 let amount=smoothstep(.0,.42,burn*2.2-.22*grain);
 let ash=smoothstep(.62,.9,fellNoiseGW(q*17.+7.))*smoothstep(.55,.95,burn);
 let w=q*vec3f(19.,7.,19.)+(vec3f(fellNoiseGW(q*9.),fellNoiseGW(q*9.+13.),fellNoiseGW(q*9.+29.))-.5)*1.1;
 var plate=vec2f(.5,.5);if !leaf{plate=fellPlateGW(w);}let crack=smoothstep(.015,.17,plate.x);
 let black=mix(vec3f(.008,.0065,.006),vec3f(.2,.19,.18),ash)*(.2+.8*min(light,vec3f(1.)))*(.22+.78*crack)*(.7+.75*plate.y*(1.-.6*ash)+.3*smoothstep(.12,.45,plate.x));
 let coal=smoothstep(.22,.7,amount);fellSootGW=1.-.93*coal*(1.-.6*ash);
 let scorched=select(color*vec3f(.55,.4,.3),color*vec3f(1.15,.62,.24),leaf);
 var out=mix(color,scorched,smoothstep(0.,.35,amount));out=mix(out,black,coal);
 let breathe=fellNoiseGW(q*3.6+vec3f(0.,-fellGW[0].z*.7,0.));
 let hot=smoothstep(.22,.85,fellGlowGW)*smoothstep(.2,.6,burn)*smoothstep(.47,.76,breathe);
 let seam=(1.-smoothstep(.0,.09,plate.x))*(.35+1.1*smoothstep(.3,.7,fellNoiseGW(q*11.)));
 let glow=fellGW[3].w*hot*(seam*1.15+.16*(1.-smoothstep(.1,.5,plate.x))*smoothstep(.55,.8,breathe));
 return out+mix(vec3f(.8,.07,.002),vec3f(2.3,.72,.07),smoothstep(.25,.95,glow))*glow;}
fn fellLightGW(pos:vec3f,n:vec3f)->vec3f{
 var sum=vec3f(0.);let count=u32(fellGW[3].z);
 for(var k=0u;k<count;k++){let a=fellGW[`+LIGHTS+`u+k];
  let to=a.xyz+vec3f(0.,.3,0.)-pos;let d2=dot(to,to);
  sum+=vec3f(1.9,.7,.18)*a.w*(.4+.6*max(0.,dot(n,to*inverseSqrt(max(d2,.01)))))/(.5+d2*.7);}
 return sum/(1.+.75*sum.r)*fellGW[3].w;}
fn fellInnerGW(rec:u32,at:vec3f,facing:vec3f,orig:f32,foot:f32)->vec3f{
 let lie=fellGW[rec+22u];var p=at;var n=facing;
 if lie.x>1.5{p=vec3f(at.x-lie.z,at.z,at.y-lie.y);n=facing.xzy;}else if lie.x>.5{p=vec3f(at.z-lie.z,at.x,at.y-lie.y);n=facing.zxy;}
 let face=fellGW[rec+1u];let late=fellGW[rec+2u];let bark=fellGW[rec+3u];let kind=fellGW[rec+4u];
 let fine=1.-smoothstep(2.,9.,foot);let mid=1.-smoothstep(6.,24.,foot);
 if kind.z<1.{
  let q=p*.00061;let ax=abs(n);var w=ax*ax*ax*ax;w/=dot(w,vec3f(1.));let level=max(0.,log2(max(.1,foot*.55)));
  let stone=pow(textureSampleLevel(rockFaceGW,repeatSampler,q.zy+.37,level).rgb*w.x+textureSampleLevel(rockFaceGW,repeatSampler,q.xz+.61,level).rgb*w.y+textureSampleLevel(rockFaceGW,repeatSampler,q.xy+.13,level).rgb*w.z,vec3f(.4545));
  let a=fellNoiseGW(p*.19);let b=fellNoiseGW(p*.11+19.);let c=fellNoiseGW(p*.012+5.);
  var color=mix(stone,face.rgb,.3)*(.92+.3*c);
  color=mix(color,late.rgb,smoothstep(.66,.8,a)*fine*.6);
  color=mix(color,vec3f(.86,.82,.78),smoothstep(.74,.86,b)*fine*.45);
  color=mix(color,vec3f(.8,.72,.64),(1.-smoothstep(.006,.02,abs(fellNoiseGW(p*.0045)-.5)))*.4);
  return mix(color,stone*.82,1.-smoothstep(8.,30.,orig));}
 let axisA=fellGW[rec+8u];let axisY=fellGW[rec+9u].xy;
 let h=clamp((p.y-axisY.x)/max(1.,axisY.y-axisY.x),-.5,1.5);let rel=p.xz-select(mix(axisA.xy,axisA.zw,h),vec2f(0.),lie.x>.5);
 let radius=select(max(60.,kind.w),max(30.,lie.w),lie.x>.5);let rad=length(rel);
 let warp=fellNoiseGW(vec3f(rel*.022,p.y*.004));
 let across=normalize(vec2f(-n.z,n.x)+vec2f(.0001,0.));let s=dot(rel,across);
 let endOn=smoothstep(.6,.9,abs(n.y));
 let strand=fellNoiseGW(vec3f(s*.13+warp*.5,p.y*.0018,rad*.004));let thread=fellNoiseGW(vec3f(s*.43+warp*.7,p.y*.006,rad*.01)+5.);
 let grain=mix(.5,strand*.62+thread*.38,max(mid,.3));
 var color=mix(late.rgb*1.08,face.rgb,smoothstep(.27,.56,grain));
 color=mix(color,face.rgb*1.2,smoothstep(.62,.8,grain)*fine);
 var section=face.rgb;
 if face.w>0.{let band=fract((rad+warp*face.w*.9)/face.w);
  section=mix(section,late.rgb,smoothstep(.55,.86,band)*(1.-smoothstep(.9,.99,band))*mix(.3,1.,mid));}
 if late.w>0.{let ray=fellNoiseGW(vec3f(atan2(rel.y,rel.x)*late.w*.42,rad*.012,p.y*.02));section=mix(section,face.rgb*1.22,smoothstep(.68,.8,ray)*fine);}
 if bark.w>0.{let dots=fellNoiseGW(vec3f(p.x*.16,p.y*.01,p.z*.16));section=mix(section*1.08,late.rgb*.7,smoothstep(.6,.76,dots)*mix(.25,1.,smoothstep(.2,.9,rad/radius))*mix(.4,1.,mid));
  color=mix(color,late.rgb*.66,smoothstep(.66,.78,fellNoiseGW(vec3f(s*.21+warp,p.y*.004,rad*.05)+19.))*.7*mid*smoothstep(.3,.9,rad/radius));}
 color=mix(color,section,endOn);
 color*=mix(.78,1.05,smoothstep(.1,.75,rad/radius));
 let depth=orig+(fellNoiseGW(p*.05)-.5)*7.;
 color*=mix(1.04,.5,smoothstep(20.,max(40.,radius*.95),depth));
 color=mix(color,face.rgb*1.3,(1.-smoothstep(23.,31.,depth))*smoothstep(15.,19.,depth)*.8);
 color=mix(color,late.rgb*.45,(1.-smoothstep(.5,3.5,abs(depth-15.)))*.75);
 let skin=bark.rgb*(.55+.9*fellNoiseGW(vec3f(p.x*.11,p.y*.05,p.z*.11)));
 return mix(color,skin,1.-smoothstep(11.,15.,depth));}
fn fellShadeCapGW(rec:u32,piece:u32,t:f32,ray:vec3f,shade:f32,pos:vec3f)->vec3f{
 let p=fellCapPGW;var n=fellCapNGW;let kind=fellGW[rec+4u];
 let foot=t*1040./controls[1].w;
 let wood=kind.z>=1.;
 let fade=1.-smoothstep(3.,14.,foot);
 var world=fellCapWGW;var tone=1.;
 if wood{
  let lie=fellGW[rec+22u].x;var axis=vec3f(0.,1.,0.);if lie>1.5{axis=vec3f(0.,0.,1.);}else if lie>.5{axis=vec3f(1.,0.,0.);}
  var across=cross(axis,n);across=select(vec3f(1.,0.,0.),normalize(across),dot(across,across)>.01);
  let s=dot(p,across);let along_=dot(p,axis);
  let step_=along_/31.+(fellNoiseGW(vec3f(s*.018,along_*.012,3.))-.5)*2.2+s*.004;
  let id=floor(step_);let f=step_-id;
  let pick=fellHashGW(vec3f(id,7.,kind.w));let lean=fellHashGW(vec3f(id,19.,kind.w));
  let ridge=fellNoiseGW(vec3f((s+2.)*.13,along_*.003,11.))-fellNoiseGW(vec3f((s-2.)*.13,along_*.003,11.));
  let side=1.-smoothstep(.55,.9,abs(dot(n,axis)));
  let tilt=(axis*(pick-.5)*.7+across*(lean-.5)*.45)*side+across*ridge*1.1;
  let splint=vec3f(fellNoiseGW(p*.11+3.),fellNoiseGW(p*.11+11.),fellNoiseGW(p*.11+23.))-.5;
  let delta=(tilt+splint*(1.-side)*.9)*fade;
  n=normalize(n+delta);
  world=normalize(world+fellOutGW(piece,delta));
  tone=mix(1.,(.8+.36*pick)*(1.-.55*(1.-smoothstep(.0,.16,f)))*(1.+.3*smoothstep(.84,.97,f)),side*fade);
 }else{
  let q=p*.09;let bump=(vec3f(fellNoiseGW(q+3.),fellNoiseGW(q+11.),fellNoiseGW(q+23.))-.5)*.8*fade;
  world=normalize(world+bump);n=normalize(n+bump);
 }
 let count=u32(fellGW[rec].x);var orig=-10000.;var carve=-10000.;
 for(var r=0u;r<count;r++){let f=fellFieldGW(rec+5u+7u*r,p);if f.x>orig{orig=f.x;carve=f.y;}}
 let sun=normalize(treeLight);
 var open_=1.;var ao=0.;var inside=0.;
 for(var k=0;k<16;k++){
  var at=p+n*f32(k-7)*11.;
  if k<8{if open_<1.{continue;}at=p+fellCapNGW*8.+sun*f32((k+1)*(k+1))*3.5;}
  else if k>=12{let c=k-12;let side=select(vec3f(0.,0.,1.),vec3f(1.,0.,0.),c<2)*select(-34.,34.,(c&1)==0);at=p+n*18.+side+vec3f(0.,select(-24.,24.,(c&1)==0),0.);}
  if fellProbeGW(rec,piece,at).x<=0.{continue;}
  if k<8{open_=.25;}else if k<12{ao+=.25;}else{inside+=.25;}}
 let albedo=pow(fellInnerGW(rec,p,fellCapNGW,orig,foot),vec3f(2.2))*tone;
 let nl=max(0.,dot(world,sun));
 let sky=.5+.5*world.y;
 let light=vec3f(1.5,1.04,.56)*(.08+1.05*nl)*(1.-shade*.85)*open_+vec3f(.28,.36,.5)*(.5+.65*sky)*(1.-.7*ao-.3*inside);
 var color=albedo*light*(.66+.2*world.y)*(1.-.5*ao)*mix(1.,.5+.5*smoothstep(-.7,.45,world.y),select(0.,1.,wood))+vec3f(1.,.8,.55)*pow(max(0.,dot(world,normalize(sun-ray))),24.)*.05*open_*(1.-shade);
 color=fellCharGW(color,light*.5,false);color+=albedo*fellLightGW(pos,world)*fellSootGW;
 return color;}
`

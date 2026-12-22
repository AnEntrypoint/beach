export const RECORDS=24,REC=64,RECS=150,EMIT=RECS+RECORDS*REC,EMITTERS=64,CHIP=EMIT+2*EMITTERS,CHIPS=48,CHARS=CHIP+3*CHIPS,LIGHTS=CHARS+256*RECORDS,GRIDS=LIGHTS+10,GRID_SLOTS=8,GRID_SIZE=6912,TOTAL=GRIDS+GRID_SLOTS*GRID_SIZE
export const AIR=[48,64,48]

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
fn fellCharGW(color:vec3f,light:vec3f,leaf:bool)->vec3f{
 fellSootGW=1.;let burn=fellHitGW.w;if burn<=.001{return color;}
 let q=fellHitGW.xyz;let grain=fellNoiseGW(q*vec3f(11.,5.,11.));
 let amount=smoothstep(.0,.42,burn*2.2-.22*grain);
 let ash=smoothstep(.62,.9,fellNoiseGW(q*17.+7.))*smoothstep(.55,.95,burn);
 let wr=vec2f(fellNoiseGW(q*9.),fellNoiseGW(q*9.+13.))*1.7;let ca=fract(q.y*19.+wr.x);let cb=fract((q.x+q.z)*27.+wr.y+floor(q.y*19.+wr.x)*.37);
 let crack=smoothstep(.02,.16,min(ca,1.-ca))*smoothstep(.02,.14,min(cb,1.-cb));
 let black=mix(vec3f(.009,.007,.007),vec3f(.2,.19,.18),ash)*(.25+.7*min(light,vec3f(1.)))*(.3+.7*crack);
 let coal=smoothstep(.22,.7,amount);fellSootGW=1.-.93*coal*(1.-.6*ash);
 let scorched=select(color*vec3f(.55,.4,.3),color*vec3f(1.15,.62,.24),leaf);
 var out=mix(color,scorched,smoothstep(0.,.35,amount));out=mix(out,black,coal);
 let flicker=.6+.4*fellNoiseGW(q*31.+vec3f(0.,-fellGW[0].z*1.7,0.));
 let ember=smoothstep(.3,.9,fellGlowGW)*smoothstep(.2,.65,burn)*(.7*smoothstep(.62,.84,fellNoiseGW(q*23.))*(1.-.5*crack))*flicker*smoothstep(.5,.8,fellNoiseGW(q*4.5));
 return out+vec3f(1.5,.3,.02)*ember;}
fn fellLightGW(pos:vec3f,n:vec3f)->vec3f{
 var sum=vec3f(0.);let count=u32(fellGW[3].z);
 for(var k=0u;k<count;k++){let a=fellGW[`+LIGHTS+`u+k];
  let to=a.xyz+vec3f(0.,.3,0.)-pos;let d2=dot(to,to);
  sum+=vec3f(1.9,.7,.18)*a.w*(.4+.6*max(0.,dot(n,to*inverseSqrt(max(d2,.01)))))/(.5+d2*.7);}
 return sum*(.85+.15*fellNoiseGW(vec3f(fellGW[0].z*9.,0.,0.)));}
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
 let radius=select(max(60.,kind.w),max(30.,lie.w),lie.x>.5);let rad=length(rel);let ang=atan2(rel.y,rel.x);
 let warp=fellNoiseGW(vec3f(rel*.022,p.y*.004));
 var color=face.rgb;
 if face.w>0.{let band=fract((rad+warp*face.w*.9)/face.w);
  let dark=smoothstep(.52,.86,band)*(1.-smoothstep(.9,.99,band));
  color=mix(color,late.rgb,mix(.3,dark,mid));
  color*=.9+.18*smoothstep(.0,.5,band);
  color=mix(color,color*vec3f(.72,.6,.52),1.-smoothstep(radius*.3,radius*.5,rad));}
 if late.w>0.{let ray=fellNoiseGW(vec3f(ang*late.w*.42,rad*.012,p.y*.02));color=mix(color,face.rgb*1.22,smoothstep(.68,.8,ray)*fine*(1.-abs(n.y)*.3));}
 if bark.w>0.{
  let dots=fellNoiseGW(vec3f(p.x*.15,p.y*.0035,p.z*.15)+vec3f(0.,0.,warp*2.));let endOn=mix(.2,1.,smoothstep(.72,.94,abs(n.y)));
  color=mix(face.rgb*1.18,face.rgb*.82,smoothstep(.35,1.,rad/radius));
  color=mix(color,late.rgb*.8,mix(.12,smoothstep(.64,.82,dots)*.4*endOn,mid)*mix(.35,1.,smoothstep(.25,.9,rad/radius)));
  color=mix(color,face.rgb*1.22,smoothstep(.55,.62,dots)*(1.-smoothstep(.62,.68,dots))*fine*.35*endOn);}
 let streak=fellNoiseGW(vec3f(p.x*.2,p.y*.0028,p.z*.2));let tuft=fellNoiseGW(vec3f(p.x*.065,p.y*.008,p.z*.065)+7.);
 let hair=fellNoiseGW(vec3f(p.x*.45,p.y*.01,p.z*.45)+3.);
 color*=mix(1.,.8+.4*streak,fine)*mix(1.,.9+.2*tuft,mid)*mix(1.,.92+.16*hair,1.-smoothstep(1.,2.6,foot));
 color*=mix(.82,1.06,smoothstep(.15,.75,rad/radius));
 let along_=fellNoiseGW(vec3f(p.x*.055+warp*1.6,p.y*.0026,p.z*.055));let chipped=fellNoiseGW(vec3f(p.x*.02,p.y*.035+warp*2.,p.z*.02)+31.);
 color*=mix(1.,.72+.56*along_,1.-abs(n.y))*(.86+.28*smoothstep(.3,.7,chipped));
 color=mix(color,late.rgb*.62,(1.-smoothstep(.012,.04,abs(fellNoiseGW(vec3f(p.x*.075,p.y*.004,p.z*.075)+47.)-.5)))*.18*mid*(1.-abs(n.y)));
 let depth=orig+(fellNoiseGW(p*.05)-.5)*9.;
 color=mix(color,face.rgb*1.16,(1.-smoothstep(24.,34.,depth))*smoothstep(15.,21.,depth));
 let skin=bark.rgb*(.55+.9*fellNoiseGW(vec3f(p.x*.11,p.y*.05,p.z*.11)));
 return mix(color,skin,1.-smoothstep(14.,19.,depth));}
fn fellShadeCapGW(rec:u32,piece:u32,t:f32,ray:vec3f,shade:f32,pos:vec3f)->vec3f{
 let p=fellCapPGW;var n=fellCapNGW;let kind=fellGW[rec+4u];
 let foot=t*1040./controls[1].w;
 let wood=kind.z>=1.;
 let q=p*select(vec3f(.09),vec3f(.24,.014,.24),wood);
 let bump=vec3f(fellNoiseGW(q+3.),fellNoiseGW(q+11.),fellNoiseGW(q+23.))-.5;
 let relief=select(.8,.85,wood)*(1.-smoothstep(3.,14.,foot));
 var world=fellCapWGW;world=normalize(world+bump*relief);
 n=normalize(n+bump*relief);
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
 let albedo=pow(fellInnerGW(rec,p,fellCapNGW,orig,foot),vec3f(2.2));
 let nl=max(0.,dot(world,sun));
 let sky=.5+.5*world.y;
 let light=vec3f(1.5,1.04,.56)*(.08+1.05*nl)*(1.-shade*.85)*open_+vec3f(.28,.36,.5)*(.5+.65*sky)*(1.-.45*ao-.3*inside);
 var color=albedo*light*.92+vec3f(1.,.8,.55)*pow(max(0.,dot(world,normalize(sun-ray))),24.)*.05*open_*(1.-shade);
 color=fellCharGW(color,light*.5,false);color+=albedo*fellLightGW(pos,world)*fellSootGW;
 return color;}
`

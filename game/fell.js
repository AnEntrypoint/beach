import {trees,readTrees,slide,aim,ground,placeLocal,eachTriangle,LEAF_KINDS} from './walk.js'
import {shoreTrees} from './groveData.js'

const SLOTS=146,STRIDE=4,FLAMES=48,FLAME_AT=1+SLOTS*STRIDE,WIND=[.83,.56]
export const fellData=new Float32Array((FLAME_AT+FLAMES*2)*4)
export const fellBuffers={fellGW:fellData}
export const fellTextures={flameView:{format:'rgba16float',size:.5}}
export const fellState=new Map()
export const fellShader=`
var<storage,read> fellGW:array<vec4f>;
var<private> fellHitGW:vec4f;
var<private> fellGlowGW:f32;
fn fellStampGW()->f32{return fellGW[0].x;}
fn fellAtGW(j:u32,xz:vec2f)->u32{let base=1u+4u*j;let w=fellGW[base+3u].w;
 if w<.5||any(abs(fellGW[base].xy-xz)>vec2f(.06)){return 0u;}return u32(w);}
fn fellBackGW(v:vec3f,dir:vec2f,turn:vec2f)->vec3f{
 let u=dot(v.xz,dir);let side=v.xz-dir*u;let flat_=side+dir*(u*turn.x-v.y*turn.y);
 return vec3f(flat_.x,u*turn.y+v.y*turn.x,flat_.y);}
fn fellPivotGW(cutA:vec4f,cutB:vec4f,cutC:vec4f)->vec3f{let xz=cutC.xy+cutB.xy*cutC.z;return vec3f(xz.x,cutA.z,xz.y);}
fn fellShiftGW(cutB:vec4f,cutC:vec4f)->vec3f{return vec3f(-cutB.x*cutB.w,cutC.w,-cutB.y*cutB.w);}
fn fellForthGW(v:vec3f,dir:vec2f,turn:vec2f)->vec3f{return fellBackGW(v,dir,vec2f(turn.x,-turn.y));}
fn fellHashGW(p:vec3f)->f32{var a=fract(p*.1031);a+=dot(a,a.zyx+31.32);return fract((a.x+a.y)*a.z);}
fn fellBoundsGW(j:u32,lo:vec3f,hi:vec3f)->mat2x3f{
 let at_=1u+4u*j;let cutA=fellGW[at_];let cutB=fellGW[at_+1u];let cutC=fellGW[at_+2u];
 var low=vec3f(1e4);var high=vec3f(-1e4);
 if lo.y<cutA.z{low=lo;high=vec3f(hi.x,min(hi.y,cutA.z),hi.z);}
 if hi.y>=cutA.z{let pivot=fellPivotGW(cutA,cutB,cutC);let spin=vec2f(cos(cutA.w),sin(cutA.w));let under=vec3f(lo.x,max(lo.y,cutA.z),lo.z);
  for(var k=0u;k<8u;k++){let corner=select(under,hi,vec3<bool>((k&1u)!=0u,(k&2u)!=0u,(k&4u)!=0u));
   let p=pivot+fellForthGW(corner-pivot,cutB.xy,spin)-fellShiftGW(cutB,cutC);low=min(low,p);high=max(high,p);}}
 return mat2x3f(low,high);}
fn fellNoiseGW(p:vec3f)->f32{let i=floor(p);let f=p-i;let w=f*f*(3.-2.*f);let x=vec2f(1.,0.);
 return mix(mix(mix(fellHashGW(i),fellHashGW(i+x.xyy),w.x),mix(fellHashGW(i+x.yxy),fellHashGW(i+x.xxy),w.x),w.y),
  mix(mix(fellHashGW(i+x.yyx),fellHashGW(i+x.xyx),w.x),mix(fellHashGW(i+x.yxx),fellHashGW(i+1.),w.x),w.y),w.z);}
fn fellCharGW(color:vec3f,light:vec3f,leaf:bool)->vec3f{
 let burn=fellHitGW.w;if burn<=0.{return color;}
 let q=fellHitGW.xyz;let grain=fellNoiseGW(q*vec3f(9.,4.,9.));
 let amount=smoothstep(0.,.34,burn*1.7-.3*grain);
 let ash=smoothstep(.62,.9,fellNoiseGW(q*13.+7.))*smoothstep(.45,.9,burn);
 let black=mix(vec3f(.016,.012,.011),vec3f(.19,.175,.16),ash)*(.35+.75*light);
 let scorched=select(color*vec3f(.55,.4,.3),color*vec3f(1.15,.62,.24),leaf);
 var out=mix(color,scorched,smoothstep(0.,.45,amount));out=mix(out,black,smoothstep(.35,1.,amount));
 let cells=fellNoiseGW(q*vec3f(19.,9.,19.)+vec3f(0.,-fellGW[0].z*.35,0.));
 let ember=smoothstep(.66,.86,cells)*smoothstep(.3,.8,amount)*(fellGlowGW*.75+.08*(1.-smoothstep(.9,1.,burn)));
 return out+vec3f(1.35,.27,.015)*ember*(.75+.25*sin(fellGW[0].z*7.+40.*grain));}
fn fellLightGW(pos:vec3f,n:vec3f)->vec3f{
 var sum=vec3f(0.);let count=min(u32(fellGW[0].y),48u);
 for(var k=0u;k<count;k+=4u){let a=fellGW[585u+2u*k];let b=fellGW[586u+2u*k];
  let to=a.xyz+vec3f(0.,b.x*.45,0.)-pos;let d2=dot(to,to);
  sum+=vec3f(1.9,.66,.16)*b.y*a.w*(.45+.55*max(0.,dot(n,to*inverseSqrt(max(d2,.01)))))/(.5+d2);}
 return sum;}
fn fellWoodGW(q:vec3f,cutA:vec4f,cutB:vec4f,cutC:vec4f)->bool{
 let rel=q.xz-cutC.xy;let a=-dot(rel,cutB.xy);
 return cutB.z>0.&&a>cutC.z*(1.-1.5*cutB.z)+abs(q.y-cutA.z)*1.25&&dot(rel,rel)<cutC.z*cutC.z*2.6;}
fn fellFaceGW(o:vec3f,d:vec3f,size:f32,far:f32,side:f32,cutA:vec4f,cutB:vec4f,cutC:vec4f)->vec2f{
 var best=vec2f(far,9.);let a0=cutC.z*(1.-1.5*cutB.z);
 let a=-dot(o.xz-cutC.xy,cutB.xy);let da=-dot(d.xz,cutB.xy);
 let flat_=(cutA.z-o.y)/d.y;let slope=-(o.y-cutA.z-side*(a-a0)/1.25)/(d.y-side*da/1.25);
 for(var k=0;k<2;k++){
  let tau=select(flat_,slope,k==1);let t=tau*size;if !(t>.026&&t<best.x){continue;}
  let rel=o.xz+d.xz*tau-cutC.xy;let along=-dot(rel,cutB.xy);
  if dot(rel,rel)>=cutC.z*cutC.z||(k==0&&cutB.z>0.&&along>a0)||(k==1&&(cutB.z<=0.||along<a0)){continue;}
  best=vec2f(t,select(0.,side,k==1));}
 return best;}
fn fellSpanGW(o:vec3f,d:vec3f,centre:vec3f,radii:vec3f)->vec2f{
 let p=(o-centre)/radii;let v=d/radii;let a=dot(v,v);let b=dot(p,v);let c=dot(p,p)-1.;let disc=b*b-a*c;
 if disc<=0.{return vec2f(1.,0.);}let root=sqrt(disc);return vec2f((-b-root)/a,(-b+root)/a);}
fn traceFlameGW(p:Pixel)->vec4f{
 let count=min(u32(fellGW[0].y),48u);if count==0u{return vec4f(0.);}
 let e=eyeB();let ray=viewRay(p.uv);let time=fellGW[0].z;
 let plant=textureSampleLevel(groveView,nearestSampler,p.uv,0.).w;
 let limit=select(70.,plant,plant>.01&&plant<179.);
 let jitter=.5;
 var color=vec3f(0.);var alpha=0.;
 for(var k=0u;k<count&&alpha<.985;k++){
  let a=fellGW[585u+2u*k];let b=fellGW[586u+2u*k];
  let base=a.xyz;let radius=a.w;let height=b.x;let power=b.y;let seed=b.z;
  let span=fellSpanGW(e,ray,base+vec3f(0.,height*.5,0.),vec3f(radius*1.45,height*.62,radius*1.45));
  let t0=max(span.x,.05);let t1=min(span.y,limit+radius*.6);
  if t1<=t0{continue;}
  let steps=18;let dt=(t1-t0)/f32(steps);
  for(var s=0;s<steps&&alpha<.985;s++){
   let pos=e+ray*(t0+(f32(s)+jitter)*dt);let q=(pos-base)/vec3f(radius,height,radius);
   let rise=clamp(q.y,0.,1.);
   let flow=vec3f(pos.x*4.2,pos.y*2.6-time*5.2,pos.z*4.2)/(.55+radius)+seed;
   let n=.64*fellNoiseGW(flow)+.36*fellNoiseGW(flow*2.3-vec3f(0.,time*3.1,0.));
   let sway=vec2f(fellNoiseGW(vec3f(pos.y*2.2-time*2.6,seed,time*.7))-.5,fellNoiseGW(vec3f(pos.y*2.2-time*2.3,seed+9.,time*.6))-.5);
   let reach=length(q.xz+sway*rise*1.5)/max(.12,1.-.82*rise);
   let body=smoothstep(0.,.8,(n-.5)*3.2+1.-reach-rise*.75)*smoothstep(0.,.1,q.y+.04);
   if body<=0.{continue;}
   let heat=clamp(body*(1.25-rise*1.15)+(n-.5)*.9,0.,1.);
   var glow=mix(vec3f(.27,.014,.002),vec3f(.82,.115,.001),smoothstep(.08,.48,heat));
   glow=mix(glow,vec3f(1.08,.36,.008),smoothstep(.48,.82,heat));
   glow=mix(glow,vec3f(1.12,.72,.16),smoothstep(.82,1.,heat));
   let cover=1.-exp(-body*dt*(3.2+3.*power)/(.3+radius));
   color+=(1.-alpha)*cover*glow*(.75+.3*power);alpha+=(1.-alpha)*cover*.82;}}
 var smoke=vec3f(0.);var veil=0.;
 for(var k=0u;k<count&&veil<.85;k+=3u){
  let a=fellGW[585u+2u*k];let b=fellGW[586u+2u*k];if b.w<=0.{continue;}
  let height=b.x*3.2;let radius=a.w*2.1;let base=a.xyz+vec3f(0.,b.x*.7,0.);
  let centre=base+vec3f(.83,0.,.56)*height*.22+vec3f(0.,height*.5,0.);
  let span=fellSpanGW(e,ray,centre,vec3f(radius+height*.2,height*.55,radius+height*.2));
  let t0=max(span.x,.05);let t1=min(span.y,limit);if t1<=t0{continue;}
  let dt=(t1-t0)/8.;
  for(var s=0;s<8&&veil<.8;s++){
   let pos=e+ray*(t0+(f32(s)+jitter)*dt);let rise=clamp((pos.y-base.y)/height,0.,1.);
   let drift=pos.xz-base.xz-vec2f(.83,.56)*rise*rise*height*.45;
   let flow=vec3f(pos.x*1.9-time*.7,pos.y*1.6-time*1.5,pos.z*1.9)+b.z;
   let n=.66*fellNoiseGW(flow)+.34*fellNoiseGW(flow*2.7);
   let body=smoothstep(0.,.45,(n-.42)*2.2+.45-length(drift)/(radius*(.45+rise)))*smoothstep(0.,.22,rise)*(1.-smoothstep(.6,1.,rise));
   let cover=1.-exp(-body*dt*2.6*b.w);
   smoke+=(1.-veil)*cover*mix(vec3f(.055,.038,.032),vec3f(.19,.165,.175),rise);veil+=(1.-veil)*cover;}}
 return vec4f(color+smoke*(1.-alpha),alpha+veil*(1.-alpha));}
`


const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)}
const keyOf=tree=>Math.round(tree.x*8)+','+Math.round(tree.z*8)
const stone=tree=>tree.variant>=15&&tree.variant<21
const heightOf=tree=>shoreTrees[tree.start*4+5]

const points=new Map()
function flamePoints(tree){
 const wanted=tree.size>2?9:4
 let found=points.get(tree.start+':'+wanted)
 if(found)return found
 const all=[]
 let n=0
 eachTriangle(tree.start,tree.end,null,(ax,ay,az,ux,uy,uz,vx,vy,vz)=>{if(n++%5===0)all.push([ax+(ux+vx)/3,ay+(uy+vy)/3,az+(uz+vz)/3])})
 found=[all.reduce((best,p)=>p[1]<best[1]?p:best,all[0]??[0,0,0])]
 const apart=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])
 while(found.length<wanted&&all.length){
  let far=null,most=-1
  for(const p of all){let d=Infinity;for(const q of found)d=Math.min(d,apart(p,q));if(d>most){most=d;far=p}}
  found.push(far)
 }
 for(let pass=0;pass<6&&all.length;pass++){
  const sums=found.map(()=>[0,0,0,0])
  for(const p of all){let best=0,d=Infinity;found.forEach((q,k)=>{const e=apart(p,q);if(e<d){d=e;best=k}});const s=sums[best];s[0]+=p[0];s[1]+=p[1];s[2]+=p[2];s[3]++}
  found=found.map((q,k)=>sums[k][3]?[sums[k][0]/sums[k][3],sums[k][1]/sums[k][3],sums[k][2]/sums[k][3]]:q)
 }
 points.set(tree.start+':'+wanted,found)
 return found
}

function section(tree,h,cx,cz){
 const cuts=[]
 eachTriangle(tree.start,tree.end,(t,at)=>t[at+1]<=h&&t[at+5]>=h,(ax,ay,az,ux,uy,uz,vx,vy,vz,kind)=>{
  if(LEAF_KINDS.has(kind)||kind===10)return
  const p=[[ax,ay,az],[ax+ux,ay+uy,az+uz],[ax+vx,ay+vy,az+vz]],edge=[]
  for(let k=0;k<3;k++){const a=p[k],b=p[(k+1)%3];if((a[1]<h)!==(b[1]<h)){const s=(h-a[1])/(b[1]-a[1]);edge.push([a[0]+(b[0]-a[0])*s,a[2]+(b[2]-a[2])*s])}}
  if(edge.length===2)cuts.push([(edge[0][0]+edge[1][0])/2,(edge[0][1]+edge[1][1])/2])
 })
 if(cuts.length<3)return null
 cuts.sort((a,b)=>Math.hypot(a[0]-cx,a[1]-cz)-Math.hypot(b[0]-cx,b[1]-cz))
 const limit=.45/tree.size
 let x=cuts[0][0],z=cuts[0][1],near=[]
 for(let pass=0;pass<3;pass++){
  near=cuts.filter(p=>Math.hypot(p[0]-x,p[1]-z)<limit)
  x=near.reduce((s,p)=>s+p[0],0)/near.length;z=near.reduce((s,p)=>s+p[1],0)/near.length
 }
 const r=near.reduce((s,p)=>s+Math.hypot(p[0]-x,p[1]-z),0)/near.length
 return {x,z,r:clamp(r*1.08,.01,.4/tree.size)}
}

function entry(tree){
 const key=keyOf(tree)
 let found=fellState.get(key)
 if(!found)fellState.set(key,found={key,cut:null,burn:0,heat:0,lit:false,igniteY:0,settle:0})
 return found
}

export function eyeOf(view){return [view.x,ground(view.x,view.z)+1.55,view.z]}
export function lookOf(view){return [Math.sin(view.yaw)*Math.cos(view.tilt),-Math.sin(view.tilt),-Math.cos(view.yaw)*Math.cos(view.tilt)]}

export function chop(view){
 const eye=eyeOf(view),dir=lookOf(view),hit=aim(eye,dir,3.4,kind=>!LEAF_KINDS.has(kind)&&kind!==10)
 if(!hit||hit.tree.variant>=15)return false
 const {tree}=hit,state=entry(tree)
 if(state.cut&&state.cut.phase>0)return false
 if(!state.cut){
  const h=clamp(hit.local[1],.3/tree.size,1.1/tree.size),cap=section(tree,h,hit.local[0],hit.local[2])
  if(!cap||heightOf(tree)-h<.35/tree.size)return false
  state.cut={h,cap,strikes:0,phase:0,angle:0,omega:0,drop:0,slip:0,shake:0,dx:1,dz:0,px:cap.x,pz:cap.z,max:1.5,rest:1.57}
 }
 const cut=state.cut
 cut.strikes++;cut.shake=1
 const flat=Math.hypot(dir[0],dir[2])||1,wx=dir[0]/flat,wz=dir[2]/flat
 cut.dx=wx*tree.c+wz*tree.s;cut.dz=-wx*tree.s+wz*tree.c
 cut.px=cut.cap.x+cut.dx*cut.cap.r;cut.pz=cut.cap.z+cut.dz*cut.cap.r
 if(cut.strikes>=3){
  const long=(heightOf(tree)-cut.h)*tree.size
  cut.phase=1;cut.angle=.04;cut.omega=.12;cut.length=long
  const floor=Math.max(0,cut.h-cut.cap.r*1.15)
  cut.max=touching(tree,cut,0,.04)
  cut.rest=touching(tree,cut,floor,.5)
 }
 return true
}

export function ignite(view){
 const hit=aim(eyeOf(view),lookOf(view),9,kind=>kind!==10)
 if(!hit||stone(hit.tree))return false
 const state=entry(hit.tree)
 if(state.burn>=1)return false
 state.lit=true;state.heat=1;state.igniteY=hit.local[1]
 return true
}

function touching(tree,cut,drop,from){
 const samples=[]
 let n=0
 eachTriangle(tree.start,tree.end,null,(ax,ay,az,ux,uy,uz,vx,vy,vz,kind)=>{
  const leaf=LEAF_KINDS.has(kind)
  if(n++%(leaf?9:4)===0&&ay>cut.h+1.4/tree.size)samples.push([ax,ay,az,leaf?-2.6:-.06])
 })
 for(let angle=from;angle<2.5;angle+=.02){
  const probe={...tree,fall:{h:cut.h,angle,dx:cut.dx,dz:cut.dz,px:cut.px,pz:cut.pz,drop,slip:drop?cut.cap.r*2.6:0}}
  for(const p of samples){const w=placeLocal(probe,p,true);if(w[1]-ground(w[0],w[2])<p[3])return angle}
 }
 return 2.5
}

function fall(cut,dt){
 cut.shake=Math.max(0,cut.shake-dt*2.2)
 if(cut.phase===1){
  cut.omega+=dt*1.5*9.81/Math.max(.6,cut.length)*Math.sin(cut.angle)
  cut.angle+=cut.omega*dt
  if(cut.angle>=cut.max){cut.angle=cut.max;cut.omega*=-.22;if(Math.abs(cut.omega)<.25){cut.phase=2;cut.from=cut.angle;cut.slide=0}}
 }else if(cut.phase===2){
  cut.slide=Math.min(1,cut.slide+dt*2.4)
  cut.angle=cut.from+(cut.rest-cut.from)*cut.slide*cut.slide
  cut.drop=Math.max(0,cut.h-cut.cap.r*1.15)*cut.slide*cut.slide
  cut.slip=cut.cap.r*2.6*cut.slide*cut.slide
  if(cut.slide>=1)cut.phase=3
 }
}

const shownAngle=cut=>cut.angle+(cut.phase===0?.022*Math.sin(cut.shake*38)*cut.shake:0)
const fallOf=cut=>({h:cut.h,angle:shownAngle(cut),dx:cut.dx,dz:cut.dz,px:cut.px,pz:cut.pz,drop:cut.drop,slip:cut.slip})

function centre(tree,state){
 const mid=[0,heightOf(tree)*.6,0]
 return placeLocal(tree,mid,Boolean(state?.cut&&mid[1]>=state.cut.h))
}

export function simulate(dt){
 const burning=[]
 for(const state of fellState.values()){
  if(state.cut){fall(state.cut,dt);if(state.cut.phase===1||state.cut.phase===2||state.cut.shake>0)state.settle=20}
 }
 for(const tree of trees){
  const state=fellState.get(keyOf(tree))
  tree.fall=state?.cut?fallOf(state.cut):null
  if(state?.lit&&state.burn<1)burning.push([tree,state,smooth(0,.14,state.burn)*(1-smooth(.62,1,state.burn))])
 }
 for(const [tree,state] of burning){
  state.burn=Math.min(1,state.burn+dt/(14+9*tree.size))
  state.settle=20
  if(state.burn>=1)state.lit=false
 }
 for(const other of trees){
  if(stone(other))continue
  const known=fellState.get(keyOf(other))
  if(known&&(known.lit||known.burn>0))continue
  let gain=0
  for(const [tree,,power] of burning){
   const dx=other.x-tree.x,dz=other.z-tree.z,d=Math.hypot(dx,dz)
   if(d>7)continue
   const downwind=Math.max(0,(dx*WIND[0]+dz*WIND[1])/(d||1))
   const gap=d-(tree.reach+other.reach)*.42-downwind*1.1
   gain+=power*Math.max(0,1.5-Math.max(0,gap))*.16
  }
  if(!gain){if(known?.heat)known.heat=Math.max(0,known.heat-dt*.1);continue}
  const state=entry(other)
  state.heat+=gain*dt
  if(state.heat>=1){state.lit=true;state.igniteY=.1}
 }
 return burning
}

let version=1,last='',clock=0,pending=false,since=99
export function fellActive(){return trees.some(tree=>{const state=fellState.get(keyOf(tree));return Boolean(state&&(state.cut||state.burn>0||state.lit))})}
export function fellFrame(flags){if(fellData[0]>0&&fellActive())flags.add('felled')}

export function pack(burning,view,dt){
 clock+=dt
 fellData.fill(0,4)
 let dynamic=false
 for(const tree of trees){
  const state=fellState.get(keyOf(tree))
  if(!state||!(state.cut||state.burn>0||state.lit))continue
  if(state.slot!==tree.j){state.slot=tree.j;state.settle=20}
  const at=(1+tree.j*STRIDE)*4,cut=state.cut
  if(cut){
   const f=tree.fall
   fellData.set([tree.x,tree.z,f.h,f.angle,f.dx,f.dz,cut.strikes/3,f.slip,cut.cap.x,cut.cap.z,cut.cap.r,f.drop],at)
  }else fellData.set([tree.x,tree.z,1e3,0,1,0,0,0,0,0,0,0],at)
  const glow=state.lit?smooth(0,.1,state.burn):0
  fellData.set([state.burn,state.igniteY,glow,1+(cut?2:0)+(state.settle>0?4:0)],at+12)
  if(state.settle>0){state.settle--;dynamic=true}
 }
 const eye=eyeOf(view),flames=[]
 for(const [tree,state,power] of burning){
  if(power<=.01)continue
  const spread=smooth(0,.45,state.burn)
  flamePoints(tree).forEach((p,k)=>{
   const reachY=state.igniteY+.15+spread*heightOf(tree)*1.3
   if(Math.abs(p[1]-state.igniteY)>reachY-state.igniteY+.1)return
   const world=placeLocal(tree,p,Boolean(state.cut&&p[1]>=state.cut.h))
   const radius=clamp(tree.size*.17,.12,.75)*(.4+.6*power)
   flames.push([world[0],world[1]-radius*1.1,world[2],radius,radius*(3.4+1.4*power),power,state.seed??=Math.random()*40+k*7.3,smooth(.05,.3,state.burn)])
  })
 }
 const far=f=>(f[0]-eye[0])**2+(f[1]-eye[1])**2+(f[2]-eye[2])**2
 flames.sort((a,b)=>far(a)-far(b))
 flames.length=Math.min(FLAMES,flames.length)
 flames.forEach((f,k)=>fellData.set(f,(FLAME_AT+2*k)*4))
 let sum=''
 for(const state of fellState.values())if(state.settle>0)sum+=state.key+':'+Math.floor(clock*15)+';'
 const now=sum+trees.length+':'+[...fellState.values()].map(s=>s.slot).join()
 if(now!==last){last=now;version=version%1e6+1}
 fellData[0]=version;fellData[1]=flames.length;fellData[2]=clock%600
 return dynamic||flames.length>0
}

function applyFalls(){for(const tree of trees){const state=fellState.get(keyOf(tree));tree.fall=state?.cut?fallOf(state.cut):null}}

export function refresh(read){
 if(pending)return
 pending=true
 read('treeBoxGW',584*16).then(bytes=>{readTrees(new Float32Array(bytes));applyFalls();pending=false},()=>{pending=false})
}

let uploaded=false
export function tickFell(dt,{read,chopNow,igniteNow,view}){
 if(++since>8){since=0;refresh(read)}
 if(!trees.length)return false
 const burning=simulate(dt)
 if(chopNow)chop(view)
 if(igniteNow)ignite(view)
 if(!fellState.size)return false
 applyFalls()
 const had=fellData[1]>0,live=pack(burning,view,dt)
 gpu.writeBuffer(fellData)
 const flames=fellData[1]>0
 const wanted=flames||had||uploaded
 uploaded=had&&!flames
 return wanted
}

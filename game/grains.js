const CAP=4096;
const live={sim:true,tiers:[1,2]}
const drawn={count:CAP,indirect:['grainArgsGW',0],tiers:[1,2]}
export const simPasses=[
{...live,shader:'grainPlanGW',count:1},
{...live,shader:'grainEmitGW',count:2272},
{...live,shader:'grainStepGW',count:CAP,indirect:['grainArgsGW',0]}]
export const widePasses=[{...drawn,shader:'grainEraseGW'},{...drawn,shader:'grainSplatGW'}]
export const phonePasses=[{...drawn,shader:'grainEraseGW'},{...drawn,shader:'grainPocketSplatGW'}]
export const buffers={
grainPoolGW:()=>CAP*48,
grainMarkGW:()=>CAP*16,
grainArgsGW:()=>16,
grainCtlGW:()=>16,
grainScreenGW:(stride,{small})=>(small?1280*800:1920*1200)*4}
export const variants={grainOverGW:{tiers:[1,2],storage:9,shader:`
fn grainOverGW(under:vec3f,uv:vec2f)->vec3f{
 let dims=grainDimsGW();let at=min(vec2u(uv*vec2f(dims)),dims-1u);
 let key=atomicLoad(&grainScreenGW[at.x+at.y*dims.x]);if key==0u{return under;}
 let c=vec3f(f32((key>>11u)&63u),f32((key>>5u)&63u),f32(key&31u))/vec3f(63.,63.,31.);
 return mix(under,c*c*1.6,f32((key>>17u)&7u)/7.);}`}}
export const shader=`
var<storage,read_write> grainPoolGW:array<vec4f>;
var<storage,read_write> grainMarkGW:array<vec4u>;
var<storage,read_write> grainArgsGW:array<u32>;
var<storage,read_write> grainCtlGW:array<atomic<u32>>;
var<storage,read_write> grainScreenGW:array<atomic<u32>>;

fn grainHashGW(x:u32)->u32{let s=x*747796405u+2891336453u;let w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
fn grainRandGW(seed:ptr<function,u32>)->f32{*seed=grainHashGW(*seed);return f32(*seed>>8u)*(1./16777216.);}
fn grainDiscGW(seed:ptr<function,u32>)->vec2f{let a=6.2831853*grainRandGW(seed);let r=sqrt(grainRandGW(seed));return r*vec2f(cos(a),sin(a));}
fn grainCellGW(p:vec2f)->i32{let j=vec2i(floor((p-gridB()+16.)*12.));if any(j<vec2i(1))||any(j>vec2i(382)){return -1;}return j.x+384*j.y;}
fn grainCentreGW(c:i32)->vec2f{return (vec2f(f32(c%384),f32(c/384))+.5)/12.-16.+gridB();}
fn grainGroundGW(p:vec2f)->vec2f{
 let uv=(p-gridB()+16.)*12.-.5;if any(uv<vec2f(0.))||any(uv>vec2f(382.9)){return vec2f(bed(p),0.);}
 let j=vec2i(uv);let f=fract(uv);let base=u32(j.x+384*j.y);
 return mix(mix(shore[base].xy,shore[base+1u].xy,f.x),mix(shore[base+384u].xy,shore[base+385u].xy,f.x),f.y);}
fn grainNormalGW(p:vec2f)->vec3f{let e=vec2f(.0834,0.);
 return normalize(vec3f(grainGroundGW(p-e).x-grainGroundGW(p+e).x,.1668,grainGroundGW(p-e.yx).x-grainGroundGW(p+e.yx).x));}
fn grainSpawnGW(at:vec3f,vel:vec3f,wet:f32,size:f32,seed:f32,kind:f32,life:f32){
 let slot=atomicAdd(&grainCtlGW[0],1u)%(arrayLength(&grainPoolGW)/3u);
 grainPoolGW[3u*slot]=vec4f(at,life);grainPoolGW[3u*slot+1u]=vec4f(vel,0.);grainPoolGW[3u*slot+2u]=vec4f(size,wet,seed,kind);
 atomicAdd(&grainCtlGW[1],1u);}
fn grainSizeGW(seed:ptr<function,u32>)->f32{let a=grainRandGW(seed);return .007+.016*a*a;}

fn grainPlanGW(i:u32){
 let busy=atomicExchange(&grainCtlGW[1],0u);var linger=atomicLoad(&grainCtlGW[2]);
 if busy>0u{linger=4u;}else if linger>0u{linger-=1u;}
 atomicStore(&grainCtlGW[2],linger);
 grainArgsGW[0]=select(0u,64u,linger>0u);grainArgsGW[1]=1u;grainArgsGW[2]=1u;}

fn grainBrushGW(seed:ptr<function,u32>){
 let tool=alignedshore[147456u];if tool.z==0.{return;}
 let pour=tool.z>0.;let spread=grainDiscGW(seed);
 let c=grainCellGW(tool.xy+spread*.48);if c<0{return;}
 let ground=shore[c];let moved=(ground.x-alignedshore[c].x)*sign(tool.z);
 if moved<.0012||ground.y>.012||grainRandGW(seed)>.34*saturate(moved/.035){return;}
 let size=grainSizeGW(seed);let chance=grainRandGW(seed);
 if pour{
  let p=tool.xy+grainDiscGW(seed)*.2;let h=grainGroundGW(p).x;
  let drift=grainDiscGW(seed)*.16;
  grainSpawnGW(vec3f(p.x,h+.28+.3*grainRandGW(seed),p.y),vec3f(drift.x,-.35-.5*grainRandGW(seed),drift.y),ground.z,size,chance,0.,4.5);return;}
 let p=grainCentreGW(c)+(vec2f(grainRandGW(seed),grainRandGW(seed))-.5)/12.;
 let out=spread/max(.05,length(spread));let jitter=grainDiscGW(seed)*.4;
 let v=out*(.7+1.6*grainRandGW(seed))+jitter;
 grainSpawnGW(vec3f(p.x,ground.x+.03,p.y),vec3f(v.x,1.5+1.9*grainRandGW(seed),v.y),ground.z,size,chance,0.,4.5);}

fn grainKickGW(seed:ptr<function,u32>){
 let stamp=controls[3].y;if stamp==0.{return;}
 let dir=vec2f(controls[9].x,-controls[9].y);
 let foot=controls[2].xy+vec2f(-dir.y,dir.x)*sign(stamp)*.127;
 let spread=grainDiscGW(seed);let p=foot+spread*.14;let c=grainCellGW(p);if c<0{return;}
 let ground=shore[c];if ground.y>.01||grainRandGW(seed)>.1*(1.-.7*ground.z){return;}
 let v=spread*(.25+.5*grainRandGW(seed))+dir*.2;
 grainSpawnGW(vec3f(p.x,ground.x+.012,p.y),vec3f(v.x,.35+.65*grainRandGW(seed),v.y),ground.z,.8*grainSizeGW(seed),grainRandGW(seed),0.,4.5);}

fn grainSlopeGW(n:u32,seed:ptr<function,u32>){
 let tool=alignedshore[147456u];let dir=vec2f(controls[9].x,-controls[9].y);
 var centre=controls[2].xy+dir*3.6;var radius=4.2;if n<512u{centre=tool.xy;radius=1.8;}
 let c=grainCellGW(centre+grainDiscGW(seed)*radius);if c<0{return;}
 let ground=shore[c];let fall=alignedshore[c].x-ground.x;
 if fall<.0009||fall>.25||ground.y>.006{return;}
 let p=grainCentreGW(c);
 if tool.z!=0.&&distance(p,tool.xy)<.66{return;}
 if controls[3].y!=0.&&distance(p,controls[2].xy)<.45{return;}
 let grad=vec2f(shore[c+1].x-shore[c-1].x,shore[c+384].x-shore[c-384].x)*6.;let steep=length(grad);
 if steep<.22||grainRandGW(seed)>.3*saturate(fall/.005){return;}
 let at=p+(vec2f(grainRandGW(seed),grainRandGW(seed))-.5)/12.;
 let v=-grad/steep*(.18+.45*grainRandGW(seed))+grainDiscGW(seed)*.08;
 grainSpawnGW(vec3f(at.x,grainGroundGW(at).x+.014,at.y),vec3f(v.x,.05+.3*grainRandGW(seed),v.y),ground.z,grainSizeGW(seed),grainRandGW(seed),0.,4.5);}

fn grainSplashGW(seed:ptr<function,u32>){
 let col=grainHashGW(*seed+17u)%20736u;*seed=grainHashGW(*seed);
 let j=vec2i(i32(col%192u),i32(col/192u)+18)*2+vec2i(i32(*seed&1u),i32((*seed>>1u)&1u));
 let c=idx(j);let ground=shore[c];if ground.y<.003||ground.y>.6{return;}
 let slam=saturate(-jetReturn[col].w*8.);let bore=bmGW(c).x;let v=curGW(c).xy;
 let surge=smoothstep(1.,2.1,length(v))*(1.-smoothstep(.07,.2,ground.y))*smoothstep(.004,.02,ground.y)*(.45+.55*smoothstep(.03,.25,bore));
 let force=max(smoothstep(.05,.45,slam)*(1.-smoothstep(.3,.6,ground.y)),.6*surge);
 if grainRandGW(seed)>force{return;}
 let p=grainCentreGW(i32(c))+(vec2f(grainRandGW(seed),grainRandGW(seed))-.5)/6.;
 if distance(p,controls[2].xy)>16.{return;}
 for(var k=0;k<5;k++){
  let side=grainDiscGW(seed);let w=v*.45+side*.65;let q=p+side*.07;
  grainSpawnGW(vec3f(q.x,ground.x+ground.y+.015,q.y),vec3f(w.x,(1.3+2.3*grainRandGW(seed))*(.45+.55*force),w.y),.4,.85*grainSizeGW(seed),grainRandGW(seed),.75,4.5);}}

fn grainSeaGW(seed:ptr<function,u32>){
 let dir=vec2f(controls[9].x,-controls[9].y);
 let c=grainCellGW(controls[2].xy+dir*6.+grainDiscGW(seed)*10.);if c<0{return;}
 let ground=shore[c];if ground.y<.03{return;}
 let h=ground.x+ground.y;let east=shore[c+1];let west=shore[c-1];let north=shore[c+384];let south=shore[c-384];
 if min(min(east.y,west.y),min(north.y,south.y))<.02{return;}
 let sides=vec4f(east.x+east.y,west.x+west.y,north.x+north.y,south.x+south.y);
 let ahead=vec2f(sides.x-h,sides.z-h);let behind=vec2f(h-sides.y,h-sides.w);
 let grad=select(behind,ahead,abs(ahead)>abs(behind))*12.;let steep=length(grad);
 let before=alignedshore[c];let rise=(h-before.x-before.y)/max(.008,controls[7].z);
 let curve=(sides.x+sides.y+sides.z+sides.w-4.*h)*144.;
 if steep<.35||rise<.3||rise>8.||curve>-2.{return;}
 let forward=-grad/steep;let across=vec2f(-forward.y,forward.x);let speed=sqrt(9.81*min(ground.y,.5));
 let count=1u+u32(min(3.,steep*2.));let p=grainCentreGW(c);
 for(var k=0u;k<count;k++){
  let at=p+across*(grainRandGW(seed)-.5)*.16+forward*(grainRandGW(seed)-.5)*.08;
  let v=forward*speed*(.45+.6*grainRandGW(seed))+grainDiscGW(seed)*.35;
  grainSpawnGW(vec3f(at.x,h+.03,at.y),vec3f(v.x,.9+min(rise,2.5)*.55+1.3*grainRandGW(seed),v.y),1.,.0055+.009*grainRandGW(seed),grainRandGW(seed),1.,2.5);}}

fn grainEmitGW(i:u32){
 if controls[3].w>0.||controls[1].x<.5||alignedshore[147457u].z!=2.{return;}
 var seed=grainHashGW((i*2654435761u)^bitcast<u32>(controls[1].x));
 if i<64u{grainBrushGW(&seed);}
 else if i<96u{grainKickGW(&seed);}
 else if i<1120u{grainSlopeGW(i-96u,&seed);}
 else if i<1504u{grainSplashGW(&seed);}
 else{grainSeaGW(&seed);}}

fn grainStepGW(i:u32){
 var a=grainPoolGW[3u*i];if a.w<=0.{return;}
 if controls[3].w>0.{grainPoolGW[3u*i].w=0.;return;}
 var b=grainPoolGW[3u*i+1u];let extra=grainPoolGW[3u*i+2u];let size=extra.x;
 let dt=min(.034,select(controls[7].z,1./30.,controls[10].x>0.));
 var pos=a.xyz;var v=b.xyz;var rest=b.w;var life=a.w-dt;
 if extra.w>=1.{grainWaterGW(i,a,v,extra,dt);return;}
 var seed=grainHashGW((i*2246822519u)^bitcast<u32>(controls[1].x));
 let repose=12.*mix(.044,.025,saturate(extra.y));
 if rest>0.{
  let ground=grainGroundGW(pos.xz);let floorY=ground.x+.55*size;
  let under=grainNormalGW(pos.xz);if abs(pos.y-floorY)>.018||length(under.xz)/under.y>repose+.08{rest=0.;}else{pos.y=floorY;rest+=dt;if rest>.9{life=0.;}}
 }else{
  let here=grainGroundGW(pos.xz);
  v.y-=9.81*dt;v*=exp(-dt*.5);
  if here.y>.006&&pos.y<here.x+here.y&&v.y<0.{
   life=min(life,.35);v*=exp(-dt*9.);v.y=max(v.y,-.45);
   let c=grainCellGW(pos.xz);if c>=0{let flow=curGW(u32(c)).xy*(1.-exp(-dt*5.));v+=vec3f(flow.x,0.,flow.y);}}
  pos+=v*dt;
  let ground=grainGroundGW(pos.xz);let floorY=ground.x+.55*size;
  if pos.y<=floorY{
   let n=grainNormalGW(pos.xz);pos.y=floorY;let into=dot(v,n);
   if into<0.{
    let push=-1.18*into;v+=n*push;
    let slide=v-n*dot(v,n);let speed=length(slide);
    let keep=max(0.,1.-.62*push/max(.0001,speed));
    v=slide*keep+n*dot(v,n);}
   let excess=length(n.xz)/n.y-repose;
   if excess>0.&&ground.y<.01{
    let down=normalize(vec3f(n.x*n.y,-dot(n.xz,n.xz),n.z*n.y));
    v=mix(v,down*min(1.1,.3+1.6*excess),1.-exp(-dt*7.));
    let generation=round(fract(extra.w)*4.);
    if generation<2.&&grainRandGW(&seed)<.45*excess*dt{
     let off=grainDiscGW(&seed)*.05;let child=pos.xz+off;
     grainSpawnGW(vec3f(child.x,grainGroundGW(child).x+.55*size,child.y),v*(.6+.4*grainRandGW(&seed)),extra.y,grainSizeGW(&seed),grainRandGW(&seed),.25*(generation+1.),1.8);}
   }else if length(v)<.14||(length(v)<.45&&grainRandGW(&seed)<-6.*excess*dt){rest=dt;v=vec3f(0.);}}
 }
 if life<=0.||any(abs(pos.xz-controls[2].xy)>vec2f(40.)){life=0.;}else{atomicAdd(&grainCtlGW[1],1u);}
 grainPoolGW[3u*i]=vec4f(pos,life);grainPoolGW[3u*i+1u]=vec4f(v,rest);}

fn grainWaterGW(i:u32,a:vec4f,velocity:vec3f,extra:vec4f,dt:f32){
 var pos=a.xyz;var v=velocity;var life=a.w-dt;var kind=extra.w;
 let c=grainCellGW(pos.xz);if c<0{grainPoolGW[3u*i].w=0.;return;}
 let water=grainGroundGW(pos.xz);let level=water.x+water.y;let flow=curGW(u32(c)).xy;
 if kind<2.{
  v.y-=9.81*dt;v*=exp(-dt*1.4);pos+=v*dt;
  let under=grainGroundGW(pos.xz);
  if pos.y<under.x+under.y&&v.y<0.{
   if under.y>.004&&fract(extra.z*7.31)<.45{kind=2.;life=.35+.8*fract(extra.z*13.7);v=vec3f(0.);pos.y=under.x+under.y+.014;}else{life=0.;}}
 }else{
  if water.y<.004{life=0.;}
  pos.x+=flow.x*dt;pos.z+=flow.y*dt;pos.y=level+.014;v=vec3f(flow.x,0.,flow.y);}
 if life<=0.{life=0.;}else{atomicAdd(&grainCtlGW[1],1u);}
 grainPoolGW[3u*i]=vec4f(pos,life);grainPoolGW[3u*i+1u]=vec4f(v,0.);grainPoolGW[3u*i+2u].w=kind;}

fn grainDimsGW()->vec2u{let res=camera.resolution;let s=min(1.,sqrt(f32(arrayLength(&grainScreenGW))/(res.x*res.y)));return max(vec2u(floor(res*s)),vec2u(1u));}

fn grainEraseGW(i:u32){
 let mark=grainMarkGW[i];if mark.y==0u{return;}
 for(var y=0u;y<mark.z;y++){for(var x=0u;x<mark.y;x++){atomicStore(&grainScreenGW[mark.x+y*mark.w+x],0u);}}
 grainMarkGW[i]=vec4u(0u);}

struct GrainViewGW{uv:vec2f,depth:f32,dist:f32}
fn grainProjectGW(d:vec3f)->vec3f{
 let axes=controls[9];
 let z=dot(d,vec3f(axes.x,0.,-axes.y));let side=dot(d,vec3f(axes.y,0.,axes.x));
 let depth=z*axes.w-d.y*axes.z;
 let q=vec2f(side,z*axes.z+d.y*axes.w)/max(depth,.001);
 return vec3f(q/(vec2f(controls[0].w,-1.)*1.04)+.5,depth);}
fn grainViewGW(i:u32)->GrainViewGW{
 let a=grainPoolGW[3u*i];if a.w<=0.{return GrainViewGW(vec2f(0.),0.,0.);}
 let d=a.xyz-eyeB();let dist=length(d);let at=grainProjectGW(d);
 if at.z<.2||dist>22.||any(at.xy<vec2f(-.01))||any(at.xy>vec2f(1.01)){return GrainViewGW(vec2f(0.),0.,0.);}
 return GrainViewGW(at.xy,at.z,dist);}
fn grainHiddenGW(view:GrainViewGW,surface:f32)->bool{
 let plant=textureSampleLevel(groveView,nearestSampler,view.uv,0.).w;
 if plant>.01&&plant<160.&&view.dist>plant{return true;}
 return surface>0.&&view.dist>surface+.025+.004*surface;}

fn grainToneGW(at:vec3f,wet:f32,dist:f32,phone:bool)->vec3f{
 let p=at.xz;
 if phone{return gritB(p,dist)*mix(vec3f(1.),vec3f(.63,.58,.54),wet);}
 let ridge=cloudB(p*vec2f(.8,3.)+.48*sin(p*2.));let ground=grainGroundGW(p).x;
 var tone=gritB(p,dist)*(1.-.36*smoothstep(.006,.04,bed(p)-ground))*(.76+.4*ridge)*shadeB(p,controls[1].x)*(1.-.46*smoothstep(1.,12.,p.y-duneLineB(p.x)+cloudB(p)*3.))*mix(vec3f(1.),vec3f(.66,.59,.51),wet);
 if p.y>3.9{tone*=mix(vec3f(1.),vec3f(1.23,1.31,1.38),smoothstep(6.5,13.,p.y)*(1.-wet));}
 return tone;}
fn grainPackGW(rank:u32,cover:u32,colour:vec3f)->u32{
 let c=vec3u(round(sqrt(saturate(colour*.625))*vec3f(63.,63.,31.)));
 return (rank<<20u)|(cover<<17u)|(c.x<<11u)|(c.y<<5u)|c.z;}

fn grainPaintGW(i:u32,view:GrainViewGW,phone:bool){
 let a=grainPoolGW[3u*i];let b=grainPoolGW[3u*i+1u];let extra=grainPoolGW[3u*i+2u];
 let dims=grainDimsGW();let centre=view.uv*vec2f(dims);
 let still=smoothstep(0.,.55,b.w);let fade=(1.-smoothstep(.4,.9,b.w))*saturate(a.w*4.);
 let radius=min(3.8,extra.x*f32(dims.y)/(1.04*view.depth));
 let water=extra.w>=1.;let foam=extra.w>=2.;
 var weight=fade*min(1.,radius*radius*1.8);
 if water{weight=select(.68,.6,foam)*saturate(a.w*3.)*min(1.,.25+radius*radius);}
 if weight<.07{return;}
 let reach=max(.5,radius);
 let trail=grainProjectGW(a.xyz-b.xyz*select(.009*(1.-still),select(.014,0.,foam),water)-eyeB()).xy*vec2f(dims)-centre;
 let tail=trail*min(1.,5./max(.001,length(trail)));let tailSq=max(.000001,dot(tail,tail));
 var lo=vec2i(floor(centre+min(tail,vec2f(0.))-reach));var hi=vec2i(floor(centre+max(tail,vec2f(0.))+reach));
 if radius<.9&&tailSq<1.{lo=vec2i(floor(centre));hi=lo;}
 lo=max(lo,vec2i(0));hi=min(hi,vec2i(dims)-1);
 if any(hi<lo){return;}
 var tone=vec3f(.8,.86,.9)+.1*extra.z;if !water{tone=grainToneGW(a.xyz,extra.y,view.dist,phone)*(1.+(extra.z-.5)*.5*(1.-still));}
 let ground=grainNormalGW(a.xz);let axes=controls[9];
 let right=vec3f(axes.y,0.,axes.x);let ahead=vec3f(axes.x,0.,-axes.y);
 let up=ahead*axes.z+vec3f(0.,axes.w,0.);let back=vec3f(0.,axes.z,0.)-ahead*axes.w;
 let sun=normalize(vec3f(.27,.46,-.93));
 let rank=1u+u32(4094.*(1.-saturate(log2(view.dist/.05)/9.)));
 let stride=dims.x;
 grainMarkGW[i]=vec4u(u32(lo.x)+u32(lo.y)*stride,u32(hi.x-lo.x+1),u32(hi.y-lo.y+1),stride);
 for(var y=lo.y;y<=hi.y;y++){for(var x=lo.x;x<=hi.x;x++){
  let pixel=vec2f(f32(x),f32(y))+.5-centre;let along=saturate(dot(pixel,tail)/tailSq);
  let off=(pixel-tail*along)/reach;var r=length(off);if radius>2.{r*=1.+.3*sin(atan2(off.y,off.x)*3.+extra.z*43.)*sin(atan2(off.y,off.x)*2.+extra.z*17.);}
  var edge=saturate((1.-r)*reach+.55)*(1.-.45*along);if radius<.9&&tailSq<1.{edge=1.;}
  let cover=u32(round(7.*edge*weight));if cover==0u{continue;}
  var round_=vec3f(0.,1.,0.);
  if radius>=.9{let o=off*min(1.,.92/max(.001,r));round_=normalize(right*o.x-up*o.y+back*sqrt(max(0.,1.-dot(o,o)))+vec3f(0.,.45,0.));}
  let normal=normalize(mix(round_,ground,still));
  let lit=max(0.,dot(normal,sun));
  var light=.39+1.04*lit;if phone{light=.51+.76*lit;}
  light+=.08*(1.-still)*saturate(1.-radius*.4);
  if water{light=.78+.3*lit+.5*pow(saturate(extra.z*2.-1.),4.);}
  atomicMax(&grainScreenGW[u32(x)+u32(y)*stride],grainPackGW(rank,cover,tone*light));}}}

fn grainSplatGW(i:u32){
 let view=grainViewGW(i);if view.depth<=0.{return;}
 let extent=vec2f(textureDimensions(hitMapGW));
 let surface=textureLoad(hitMapGW,vec2i(clamp(view.uv*extent,vec2f(0.),extent-1.)),0).x;
 if grainHiddenGW(view,surface){return;}
 grainPaintGW(i,view,false);}
fn grainPocketSplatGW(i:u32){
 let view=grainViewGW(i);if view.depth<=0.{return;}
 let extent=vec2f(textureDimensions(phoneDistanceGW));
 let surface=textureLoad(phoneDistanceGW,vec2i(clamp(view.uv*extent,vec2f(0.),extent-1.)),0).x;
 if grainHiddenGW(view,surface){return;}
 grainPaintGW(i,view,true);}

fn grainOverGW(under:vec3f,uv:vec2f)->vec3f{return under;}
`

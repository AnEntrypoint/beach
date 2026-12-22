import './look.js'
import './pocket.js'
import './tide.js'

export const MAX_FIGURES=11,FIGURE_STRIDE=3
export const figureData=new Float32Array((1+MAX_FIGURES*FIGURE_STRIDE)*4)
export const buffers={figureGW:figureData,netToolGW:()=>16}

export const options={room:{shader:`
fn netIdleGW()->bool{return controls[12].x<.5;}
fn netSandGW(p:vec2f,sand:f32)->f32{var out_=sand;
 for(var k=0u;k<min(u32(controls[12].x),15u);k++){let slot=controls[13u+k];let far=length(p-slot.xy);
  if far<.63{let base=bed(p);out_=clamp(out_+slot.z*(1.-smoothstep(.08,.63,far))*2.6,base-1.3,base+1.45);}}
 return out_;}
`}}

export const figurePasses=light=>[
 {sim:true,shader:'netCursorGW',count:1},
 ...(light?[{shader:'figurePocketGW',target:'surface',when:'peers',blend:true}]:[
  {shader:'figurePocketGW',target:'surface',when:'peers',blend:true,standIn:true},
  {shader:'figureWideGW',target:'surface',when:'peers',blend:true,late:true}])]

export const shader=`
var<storage,read> figureGW:array<vec4f>;
var<storage,read_write> netToolGW:array<vec4f>;
fn netCursorGW(i:u32){if i==0u{netToolGW[0]=alignedshore[147456u];}}
fn figLimbGW(p:vec3f,a:vec3f,b:vec3f,ra:f32,rb:f32)->f32{let pa=p-a;let ba=b-a;let h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(ra,rb,h);}
fn figJoinGW(a:f32,b:f32,k:f32)->f32{let h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
fn figPickGW(best:vec2f,d:f32,kind:f32)->vec2f{if d<best.x{return vec2f(d,kind);}return best;}
fn figDistGW(p:vec3f,pose:vec4f,time:f32)->vec2f{
 let amp=pose.y;let work=pose.z;
 let bob=.035*amp*abs(cos(pose.x))-.13*work;let lean=.035*amp+.27*work;
 let mirrored=vec3f(p.x*.82,p.y,p.z*1.24);
 let pelvis=vec3f(0.,.93+bob,0.);let waist=vec3f(0.,1.08+bob,lean*.4*1.24);let chest=vec3f(0.,1.32+bob,lean*1.24);
 let trunk=figJoinGW(figLimbGW(mirrored,pelvis,waist,.128,.108),figLimbGW(mirrored,waist,chest,.108,.15),.07)/1.24;
 let yoke=figLimbGW(p,vec3f(-.16,1.385+bob,lean),vec3f(.16,1.385+bob,lean),.066,.066);
 let torso=figJoinGW(trunk,yoke,.06);
 var best=vec2f(torso,select(1.,2.,p.y<1.015+bob));
 for(var k=0;k<2;k++){
  let side=f32(2*k-1);let phase=pose.x+f32(k)*3.14159265;
  let swing=amp*.62*sin(phase)+.5*work*f32(1-k);let bend=amp*1.15*max(0.,cos(phase))+1.05*work;
  let hip=vec3f(side*.092,.91+bob,0.);
  let knee=hip+.43*vec3f(0.,-cos(swing),sin(swing));
  let ankle=knee+.42*vec3f(0.,-cos(swing-bend),sin(swing-bend));
  let thigh=figLimbGW(p,hip,knee,.09,.06);
  best=figPickGW(best,thigh,select(0.,2.,p.y>hip.y-.25));
  let shin=figJoinGW(figLimbGW(p,knee,ankle,.061,.038),figLimbGW(p,ankle,ankle+vec3f(0.,-.035,.13),.046,.036),.03);
  best=figPickGW(best,shin,0.);
  let arm=mix(-amp*.6*sin(phase),1.02+.32*sin(time*9.+f32(k)*1.3),work);
  let shoulder=vec3f(side*.212,1.375+bob,lean);
  let elbow=shoulder+.29*normalize(vec3f(side*.17,-cos(arm),sin(arm)));
  let wrist=elbow+.26*normalize(vec3f(side*.03,-cos(arm+.34),sin(arm+.34)));
  let upper=figLimbGW(p,shoulder,elbow,.056,.039);
  best=figPickGW(best,upper,select(0.,1.,dot(p-shoulder,elbow-shoulder)<.05));
  best=figPickGW(best,figJoinGW(figLimbGW(p,elbow,wrist,.038,.025),length(p-wrist-(wrist-elbow)*.16)-.037,.02),0.);}
 let head=vec3f(0.,1.625+bob,lean*1.12+.015);
 let neck=figLimbGW(p,vec3f(0.,1.41+bob,lean),head-vec3f(0.,.08,0.),.052,.042);
 best=figPickGW(best,figJoinGW(neck,length((p-head)*vec3f(1.1,.9,1.02))-.108,.03),0.);
 let cap=max(length(p-head-vec3f(0.,.024,-.014))-.118,(p.z-head.z)*.75-(p.y-head.y)-.04);
 best=figPickGW(best,cap,3.);
 return best;}
fn figureOverGW(p:Pixel,scene:f32)->vec4f{
 let count=min(u32(figureGW[0].x),11u);
 let e=eyeB();let r=viewRay(p.uv);let time=controls[1].x;
 let plant=textureSampleLevel(groveView,nearestSampler,p.uv,0.).w;
 let leaves=select(1e5,plant,plant>.01&&plant<179.);
 let sun=normalize(vec3f(.27,.46,-.93));let away=normalize(-sun.xz);
 let ground=e+r*min(scene,120.);
 var color=vec3f(0.);var cover=0.;var front=1e5;var shade=0.;
 for(var n=0u;n<count;n++){
  let at_=figureGW[1u+3u*n];let pose=figureGW[2u+3u*n];let tint=figureGW[3u+3u*n];
  if scene<90.&&abs(ground.y-at_.y)<.5{
   let v=ground.xz-at_.xz;let along=clamp(dot(v,away),0.,1.7);
   let cast_=.32*(1.-smoothstep(.09,.34,length(v-away*along)))*(1.-along/2.3);
   let touch=.34*(1.-smoothstep(.08,.42,length(v)));
   shade=max(shade,max(cast_,touch)*pose.w);}
  let right=vec2f(cos(at_.w),sin(at_.w));let ahead=vec2f(sin(at_.w),-cos(at_.w));
  let rel=e-at_.xyz;
  let o=vec3f(dot(rel.xz,right),rel.y,dot(rel.xz,ahead));
  let d=vec3f(dot(r.xz,right),r.y,dot(r.xz,ahead));
  let mid=o-vec3f(0.,.9,0.);let b=dot(mid,d);let disc=b*b-dot(mid,mid)+1.1;
  if disc<=0.{continue;}
  let root=sqrt(disc);let far=-b+root;var t=max(-b-root,.05);
  if far<=.05||t>min(leaves,front){continue;}
  var closest=1e5;var near=t;
  for(var s=0;s<48&&t<far;s++){
   let pix=t*1.04/max(1.,camera.resolution.y);
   let h=figDistGW(o+d*t,pose,time).x;
   if h/pix<closest{closest=h/pix;near=t;}
   if h<pix*.25{break;}
   t+=max(h*.85,pix*.5);}
  var alpha=(1.-smoothstep(.0,1.,closest))*pose.w*smoothstep(.35,.8,near);
  if alpha<=.01||near>leaves||near>front{continue;}
  let at=o+d*near;
  if near>scene+.03{if at.y<.5&&near<scene+.8{alpha*=.3;}else{continue;}}
  let w=vec2f(1.,-1.)*.004;
  let normal=normalize(w.xyy*figDistGW(at+w.xyy,pose,time).x+w.yyx*figDistGW(at+w.yyx,pose,time).x+w.yxy*figDistGW(at+w.yxy,pose,time).x+w.xxx*figDistGW(at+w.xxx,pose,time).x);
  let kind=figDistGW(at,pose,time).y;
  let skin=mix(vec3f(.62,.34,.21),vec3f(.2,.095,.05),tint.w);
  var albedo=skin;
  if kind>2.5{albedo=mix(vec3f(.022,.012,.008),vec3f(.2,.11,.04),fract(tint.w*3.7));}
  else if kind>1.5{albedo=vec3f(.035,.07,.11)+tint.rgb*.08;}
  else if kind>.5{albedo=tint.rgb*(.92+.08*smoothstep(-.2,.2,sin(at.y*95.)));}
  let world=vec3f(right.x*normal.x+ahead.x*normal.z,normal.y,right.y*normal.x+ahead.y*normal.z);
  let lambert=max(0.,dot(world,sun));let wrap=max(0.,dot(world,sun)*.5+.5);
  let sky=mix(vec3f(.3,.22,.16),vec3f(.32,.45,.6),world.y*.5+.5);
  let occlusion=clamp(.55+9.*figDistGW(at+normal*.05,pose,time).x,0.,1.);
  let edge=pow(clamp(1.+dot(world,r),0.,1.),3.);
  let half_=normalize(sun-r);
  var lit=albedo*(vec3f(1.45,1.18,.88)*(lambert*.85+wrap*wrap*.2)+sky*.62*occlusion);
  if kind<.5{lit+=albedo*vec3f(.35,.09,.04)*wrap*(1.-lambert)*.5;}
  lit+=vec3f(1.,.72,.45)*edge*(.14+.55*max(0.,dot(r,sun)))*occlusion;
  lit+=vec3f(1.,.85,.6)*pow(max(0.,dot(world,half_)),select(28.,70.,kind>2.5))*select(.06,.16,kind<.5||kind>2.5);
  color=airGW(lit,r,near)*(1.-.24*dot(p.uv-.5,p.uv-.5));cover=alpha;front=near;}
 let total=cover+shade*(1.-cover);
 if total<=.004{return vec4f(0.);}
 return vec4f(color*cover/total,total);}
fn figureWideGW(p:Pixel)->vec4f{let h=seaHitGW(p.uv).x;return figureOverGW(p,select(1e5,h,h>=0.));}
fn figurePocketGW(p:Pixel)->vec4f{let d=textureSampleLevel(phoneDistanceGW,linearSampler,p.uv,0.).x;return figureOverGW(p,select(1e5,d,d>0.));}
`

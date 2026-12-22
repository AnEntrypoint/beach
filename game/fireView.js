import {EMIT,CHIP,LIGHTS,SHADE,SHADES} from './breakView.js'


export const fireShader=`
fn flameColourGW(t:f32)->vec3f{
 var c=mix(vec3f(.09,.004,0.),vec3f(.75,.07,.002),smoothstep(.08,.34,t));
 c=mix(c,vec3f(1.6,.38,.012),smoothstep(.32,.62,t));
 c=mix(c,vec3f(2.1,1.02,.16),smoothstep(.6,.86,t));
 return mix(c,vec3f(2.2,1.7,.75),smoothstep(.86,1.1,t));}
fn fellGroundGW(e:vec3f,ray:vec3f,plant:f32)->vec3f{
 let count=min(u32(fellGW[3].z),10u);if count==0u||ray.y>-.02{return vec3f(0.);}
 var t=max(.1,(e.y-terrainB(e.xz+ray.xz*4.).x)/-ray.y);
 for(var k=0;k<6;k++){let q=e+ray*t;t+=clamp((q.y-terrainB(q.xz).x)/-ray.y*.6,-1.5,1.5);}
 if t<.1||t>40.||(plant>.01&&plant<t-.05){return vec3f(0.);}
 let p=e+ray*t;let time=fellGW[0].z;let flick=fellGW[3].w;var sum=vec3f(0.);
 for(var k=0u;k<count;k++){
  let a=fellGW[`+LIGHTS+`u+k];let near_=length(p.xz-a.xz);if near_>7.{continue;}
  let lift=clamp(a.y-p.y,.25,1.6);
  let at=vec3f(a.x+sin(time*9.1+f32(k)*2.)*.09*flick+sin(time*5.3+f32(k))*.06,p.y+lift,a.z+cos(time*7.7+f32(k)*3.)*.09*flick);
  let to=at-p;let d2=dot(to,to);var seen=1.;
  for(var s=0u;s<`+SHADES+`u;s++){
   let c=fellGW[`+SHADE+`u+s];if c.z<=0.{break;}
   let rel=c.xy-p.xz;let along=clamp(dot(rel,to.xz)/max(.0001,dot(to.xz,to.xz)),0.,1.);
   if length(rel)<c.z*1.05||p.y+to.y*along>p.y+c.w{continue;}
   seen*=smoothstep(c.z*.7,c.z*(1.3+along*1.4),length(rel-to.xz*along));}
  let warm=a.w*flick*(1.-smoothstep(4.,7.,near_));
  sum+=vec3f(1.,.3,.04)*warm*seen*(to.y*inverseSqrt(d2))*.42/(.55+d2*1.15);
  let ground_=a.y-p.y;
  if ground_<1.6&&near_<.7{
   let cell=floor(p.xz*19.);let pick=fellHashGW(vec3f(cell,9.+f32(k)));
   let spot=cell+.5+(vec2f(fellHashGW(vec3f(cell,1.)),fellHashGW(vec3f(cell,2.)))-.5)*.5;
   let disc=1.-smoothstep(.08,.46,length(p.xz*19.-spot)+(fellNoiseGW(p*47.)-.5)*.8);
   let beat=.55+.45*sin(time*(2.3+4.*pick)+pick*40.)*flick;
   let bed=(1.-smoothstep(.15,.7,near_))*(1.-smoothstep(.9,1.6,ground_));
   sum+=mix(vec3f(.8,.05,0.),vec3f(2.3,.55,.04),fellHashGW(vec3f(cell,4.))*beat)*disc*step(.66,pick)*beat*bed*min(1.,a.w)*.55;}}
 return sum*vec3f(.9,.82,.7);}
fn fellPartsGW(e:vec3f,ray:vec3f,limit:f32,under_:vec4f)->vec4f{
 var color=under_.rgb;var alpha=under_.a;
 let count=min(u32(fellGW[3].z),10u);let time=fellGW[0].z;let flick=fellGW[3].w;let wind=vec3f(fellGW[3].x,0.,fellGW[3].y);
 var used=0u;
 for(var k=0u;k<count&&used<5u;k++){
  let a=fellGW[`+LIGHTS+`u+k];let base=a.xyz;
  let flat_=dot(ray.xz,ray.xz);let reach=max(0.,dot(base.xz-e.xz,ray.xz)/max(.0001,flat_));
  let aside=length(e.xz+ray.xz*reach-base.xz);let high=e.y+ray.y*reach-base.y;
  if aside>6.||high< -2.||high>10.||reach>limit+3.{continue;}
  used++;
  for(var s=0u;s<14u;s++){
   let seed=fellHashGW(vec3f(f32(k),f32(s),31.));let span=2.+1.3*seed;let life=time*(1.5/7.)*(.8+.4*seed)+f32(s)/14.+seed*.3;
   let age=fract(life);let turn=fellHashGW(vec3f(f32(k),floor(life),f32(s)));
   let at=base+vec3f((turn-.5)*.9,.55+age*span*(1.3+turn),(fract(turn*7.)-.5)*.9)+wind*age*age*(2.6+turn)*(.7+.5*flick)
    +vec3f(sin(age*5.+turn*9.+time*.6),0.,cos(age*4.+turn*13.))*.3*age;
   let rel=at-e;let d=dot(rel,ray);if d<.2||d>limit{continue;}
   let off_=rel-ray*d;let radius=(.24+.24*turn)*(1.+3.6*age)*(.7+.3*min(1.,a.w));
   let r2=dot(off_,off_)/(radius*radius);if r2>=1.{continue;}
   let ball=(at+off_*-1.)*(4.2/(1.+age))+vec3f(0.,-time*.9,turn*11.);
   let puff=fellNoiseGW(ball)*.55+fellNoiseGW(ball*2.6+4.)*.3+fellNoiseGW(ball*6.1+9.)*.15;
   let dense=smoothstep(0.,.75,1.-r2-(1.-puff)*.85)*.74*smoothstep(0.,.1,age)*(1.-smoothstep(.55,1.,age));
   let lit=1.-smoothstep(.02,.3,age);
   let tint=mix(mix(vec3f(.035,.029,.027),vec3f(.33,.32,.33),smoothstep(.22,.85,age)),vec3f(.62,.2,.035)*flick,lit*(.65+.35*smoothstep(-.3,.6,-off_.y/radius)));
   color+=(1.-alpha)*dense*tint;alpha+=(1.-alpha)*dense;}
  for(var s=0u;s<24u;s++){
   let soot=s>=16u;let seed=fellHashGW(vec3f(f32(k),f32(s),47.));
   let span=select(.55+.45*seed,.7+.6*seed,soot);let life=time/span+seed*13.;
   let age=fract(life)*span;let turn=fellHashGW(vec3f(floor(life),f32(s),f32(k)+3.));let other=fract(turn*17.31);
   if other>.35+.6*flick{continue;}
   let angle=turn*6.283;let cone=.42*sqrt(fract(turn*5.7));let speed=(1.4+.8*other)*(1.+.35*flick);
   let v0=vec3f(cos(angle)*cone,1.,sin(angle)*cone)*speed;let drag=(1.-exp(-1.4*age))/1.4;
   let curl=vec3f(sin(time*5.+age*11.+angle*3.),sin(age*7.+angle)*.4,cos(time*4.3+age*9.+angle*5.))*.11*age;
   let root=base+vec3f(cos(angle*3.),.1,sin(angle*3.))*.22*other;
   let at=root+v0*drag+wind*age*age*1.3+vec3f(0.,.45*age*age,0.)+curl;
   let rel=at-e;let d=dot(rel,ray);if d<.2||d>limit{continue;}
   let part=age/span;
   let vel=v0*exp(-1.4*age)+wind*2.6*age+vec3f(0.,.9*age,0.);
   let off_=ray*d-rel;
   if dot(off_,off_)>.02{continue;}
   let pixel=d*.0016;
   if soot{
    let spin=time*(6.+9.*other)+angle;let size=max(.012+.014*other,pixel);
    let u=normalize(cross(ray,vec3f(0.,1.,0.)));let w=cross(u,ray);
    let q=vec2f(dot(off_,u),dot(off_,w));let c=cos(spin);let sn=sin(spin);
    let r=vec2f(c*q.x+sn*q.y,(c*q.y-sn*q.x)*(1.6+.9*sin(spin*.7)));
    let flake=(1.-smoothstep(size*.7,size,abs(r.x)+abs(r.y)*.8))*(1.-smoothstep(.7,1.,part));
    color=mix(color,vec3f(.028,.006,.003),flake*.92);alpha=max(alpha,flake*.92);
   }else{
    let dir=vel/max(.001,length(vel));let stretch=(.016+.012*other)*(1.+length(vel)*.55);
    let along=clamp(dot(off_,dir),-stretch,stretch);let dist=length(off_-dir*along);
    let width=max(.0035+.004*other,pixel*.8);
    let core=(1.-smoothstep(width*.35,width,dist))*(1.-.55*abs(along)/stretch);
    let heat=(.25+2.*fract(turn*29.))*(1.-part*.75);
    let hue=mix(mix(vec3f(.42,.02,0.),vec3f(2.4,.66,.03),smoothstep(.15,.85,heat)),vec3f(3.,2.2,.9),smoothstep(1.,1.9,heat));
    let glow=core*(1.-smoothstep(.72,1.,part));
    color+=hue*glow*(1.-alpha*.35);alpha=max(alpha,glow*.9);}}
  let beat=time*(1.7+.5*fellHashGW(vec3f(f32(k),2.,2.)));let since=fract(beat)/1.7;let burst=floor(beat);
  if since<.55&&fellHashGW(vec3f(f32(k),burst,71.))>.45{
   let pop=base+vec3f(fellHashGW(vec3f(burst,1.,f32(k)))-.5,fellHashGW(vec3f(burst,2.,f32(k)))*.8-.1,fellHashGW(vec3f(burst,3.,f32(k)))-.5)*.8;
   for(var s=0u;s<8u;s++){
    let h=vec3f(fellHashGW(vec3f(burst,f32(s),5.)),fellHashGW(vec3f(burst,f32(s),6.)),fellHashGW(vec3f(burst,f32(s),7.)));
    let v0=(h-vec3f(.5,.2,.5))*vec3f(4.5,3.6,4.5);
    if since>.25+.3*h.x{continue;}
    let at=pop+v0*since+vec3f(0.,-3.5*since*since,0.);
    let rel=at-e;let d=dot(rel,ray);if d<.2||d>limit{continue;}
    let dist=length(rel-ray*d);let width=max(.004,d*.0014);
    let glow=(1.-smoothstep(width*.3,width,dist))*step(.25,fract(since*23.+h.z*9.))*(1.-since*1.7);
    color+=vec3f(3.5,2.3,.9)*max(0.,glow)*(1.-alpha*.3);alpha=max(alpha,glow);}}
  let heart=base+vec3f(0.,.3,0.)-e;let close=dot(heart,ray);
  if close>.2&&close<limit+.8{
   let miss=length(heart-ray*close);
   let halo=(.14*exp(-miss*miss*7.)+.035*exp(-miss*miss*.55))*a.w*flick*flick;
   color+=vec3f(1.,.36,.06)*halo*(1.-alpha*.6);}}
 return vec4f(color,alpha);}
fn traceFlameGW(p:Pixel)->vec4f{
 let chips=min(u32(fellGW[0].w),48u);let burning=fellGW[3].z>0.;
 if chips==0u&&!burning{return vec4f(0.);}
 let e=eyeB();let ray=viewRay(p.uv);let time=fellGW[0].z;
 let plant=textureSampleLevel(groveView,nearestSampler,p.uv,0.).w;
 var limit=select(70.,plant,plant>.01&&plant<179.);
 var color=vec3f(0.);var alpha=0.;
 var near_=limit;var chipColour=vec3f(0.);var chipHit=false;
 for(var k=0u;k<chips;k++){
  let a=fellGW[`+CHIP+`u+3u*k];let b=fellGW[`+CHIP+`u+1u+3u*k];let c=fellGW[`+CHIP+`u+2u+3u*k];
  let age=time-a.w;if age<0.||age>7.{continue;}
  let flight=min(age,c.w);var at=a.xyz+b.xyz*flight+vec3f(0.,-4.9,0.)*flight*flight;
  let rel=at-e;let reach=dot(rel,ray);if reach<.05||reach>near_+abs(b.w){continue;}
  if dot(rel,rel)-reach*reach>b.w*b.w*5.{continue;}
  let spin=f32(k)*2.4+flight*11.;
  let axis=normalize(vec3f(sin(spin),.55+.5*cos(spin*.7),cos(spin*1.3)));
  let u=normalize(cross(axis,vec3f(.31,.11,.94)));let v=cross(axis,u);
  let oc=e-at;let half_=select(vec3f(.22,1.5,.6),vec3f(.5,.9,.7),b.w<0.)*abs(b.w);
  let lo=vec3f(dot(oc,u),dot(oc,axis),dot(oc,v));let ld=vec3f(dot(ray,u),dot(ray,axis),dot(ray,v));
  let taper=1.-.75*smoothstep(.2,1.,abs(lo.y-dot(lo,ld)*ld.y)/half_.y);
  let inv_=1./select(vec3f(.00001),ld,abs(ld)>vec3f(.00001));let qa=-lo*inv_;let qb=half_*vec3f(taper,1.,taper)*abs(inv_);
  let enter=qa-qb;let leave=qa+qb;let t=max(enter.x,max(enter.y,enter.z));
  if t>min(leave.x,min(leave.y,leave.z))||t<.05||t>=near_{continue;}
  let side=step(vec3f(t-.00001),enter)*-sign(ld);let normal=normalize(u*side.x+axis*side.y+v*side.z);
  let grit=.6+.8*fellNoiseGW(vec3f(dot(oc+ray*t,u)*900.,dot(oc+ray*t,axis)*60.,dot(oc+ray*t,v)*900.));
  near_=t;chipHit=true;chipColour=c.rgb*grit*.62*(vec3f(.3,.34,.44)*(1.+.6*normal.y)+vec3f(1.5,1.05,.6)*max(0.,dot(normal,normalize(treeLight))));}
 if chipHit{limit=near_;}
 if burning{
  let flat_=max(.0001,dot(ray.xz,ray.xz));let wind=fellGW[3].xy;
  let count=min(u32(fellGW[0].y),64u);
  for(var k=0u;k<count;k++){
   let a=fellGW[`+EMIT+`u+2u*k];let b=fellGW[`+EMIT+`u+1u+2u*k];
   for(var n=0u;n<3u;n++){
    let seed=fellHashGW(vec3f(f32(k),f32(n),11.));let cycle=time*(.8+.8*seed)+seed*9.;let flick=fellGW[3].w;let phase=fract(cycle);
    let turn=fellHashGW(vec3f(f32(k),floor(cycle),5.+f32(n)))*6.283;
    let root=a.xyz+vec3f(cos(turn),phase*.9-.45,sin(turn))*a.w*vec3f(.62,.7,.62);
    let life=smoothstep(0.,.18,phase)*(1.-smoothstep(.6,1.,phase));
    let tall=a.w*(1.5+2.6*seed)*(.55+.45*b.x)*(.6+.8*phase)*(.45+.55*flick);
    let t=dot(root.xz-e.xz,ray.xz)/flat_;if t<.1||t>limit{continue;}
    let at=e+ray*t;let s=(at.y-root.y)/tall;if s<0.||s>1.{continue;}
    let wide=a.w*(.32+.24*seed)*sqrt(min(1.,s*4.+.06))*pow(1.-smoothstep(.1,1.,s),.8)*(.4+.6*life);
    let sway_=vec2f(sin(s*6.5-time*8.7+seed*40.),cos(s*5.2-time*7.1+seed*17.))*a.w*.34*s+wind*s*s*tall*.4+vec2f(cos(seed*71.),sin(seed*71.))*.28*s*tall;
    let aside=at.xz-root.xz-sway_;var off_=length(aside);
    if off_>wide*2.2{continue;}
    off_+=(fellNoiseGW(vec3f(at.x*15.,at.y*5.-time*7.,at.z*15.))-.5)*wide*1.7*(.25+s)+(fellNoiseGW(vec3f(at.x*38.,at.y*13.-time*13.,at.z*38.))-.5)*wide*.55*(.3+s);
    let shape=(1.-smoothstep(wide*.42,wide,off_))*life;if shape<=.003{continue;}
    let heat=shape*(1.04-.86*s)*(.72+.22*b.x)*(.75+.25*shape);
    let edge=shape*(1.-shape);
    color+=(flameColourGW(heat)*shape*.5+vec3f(.7,.09,0.)*edge*.7)*(.7+.4*flick)*smoothstep(0.,.14,s)*(1.-alpha*.3);alpha+=(1.-alpha)*shape*.5*smoothstep(0.,.14,s);}}}
 if burning{
  let made=fellPartsGW(e,ray,limit,vec4f(color,alpha));color=made.rgb;alpha=made.a;
  color+=(1.-alpha)*fellGroundGW(e,ray,plant);}
 if chipHit{color+=(1.-alpha)*chipColour;alpha=1.;}
 return vec4f(color,alpha);}
`

import {EMIT,CHIP,AIR} from './breakView.js'

export const AIR_CELLS=AIR[0]*AIR[1]*AIR[2]

export const fireShader=`
var<storage,read> fireGW:array<vec4f>;
fn airAtGW(q:vec3f)->vec2f{
 let dims=vec3f(`+AIR.map(v=>v+'.').join()+`);
 if any(q<vec3f(0.))||any(q>dims-1.){return vec2f(0.);}
 let i=vec3u(min(q,dims-1.001));let f=q-vec3f(i);let at=i.x+`+AIR[0]+`u*(i.y+`+AIR[1]+`u*i.z);
 let sy=`+AIR[0]+`u;let sz=`+AIR[0]*AIR[1]+`u;
 let a=mix(mix(fireGW[at].xy,fireGW[at+1u].xy,f.x),mix(fireGW[at+sy].xy,fireGW[at+sy+1u].xy,f.x),f.y);
 let b=mix(mix(fireGW[at+sz].xy,fireGW[at+sz+1u].xy,f.x),mix(fireGW[at+sz+sy].xy,fireGW[at+sz+sy+1u].xy,f.x),f.y);
 return mix(a,b,f.z);}
fn stepFireGW(old:vec4f,i:u32,dt:f32)->vec4f{
 let box=fellGW[1];let prior=fellGW[2];let time=fellGW[0].z;
 if prior.w<.5{return vec4f(0.);}
 let cell=vec3u(i%`+AIR[0]+`u,(i/`+AIR[0]+`u)%`+AIR[1]+`u,i/`+AIR[0]*AIR[1]+`u);
 let p=box.xyz+(vec3f(cell)+.5)*box.w;
 let w=p*vec3f(3.4,1.5,3.4)+vec3f(0.,-time*3.6,0.);
 let curl=vec3f(fellNoiseGW(w),fellNoiseGW(w+vec3f(31.7,0.,5.1)),fellNoiseGW(w+vec3f(7.3,19.1,0.)))-.5
  +.5*(vec3f(fellNoiseGW(w*2.7),fellNoiseGW(w*2.7+13.),fellNoiseGW(w*2.7+29.))-.5);
 let here=airAtGW((p-prior.xyz)/box.w-.5);
 let velocity=vec3f(fellGW[3].x,0.,fellGW[3].y)*smoothstep(0.,1.5,here.x*2.+here.y)+vec3f(0.,.7+3.9*here.x,0.)+curl*vec3f(2.1+2.4*here.x,1.2,2.1+2.4*here.x);
 let back=airAtGW((p-velocity*dt-prior.xyz)/box.w-.5);
 var heat=back.x*exp(-dt*(3.+7.*(1.-back.x)*max(0.,.5+curl.y*1.6)));
 var soot=back.y*exp(-dt*.28)+back.x*dt*(4.5+6.*max(0.,curl.x));
 let count=min(u32(fellGW[0].y),64u);
 for(var k=0u;k<count;k++){
  let a=fellGW[`+EMIT+`u+2u*k];let to=(p-a.xyz)*vec3f(1.,.75,1.);let d2=dot(to,to)/(a.w*a.w);
  if d2>=1.{continue;}
  let b=fellGW[`+EMIT+`u+1u+2u*k];
  let flick=smoothstep(.42,.66,fellNoiseGW(p*vec3f(9.,3.,9.)+vec3f(f32(k)*3.7,-time*5.3,0.)));
  heat=max(heat,sqrt(1.-d2)*(.55+.7*b.x)*flick);}
 let edge=vec3f(cell);
 if edge.x<1.||edge.z<1.||edge.x>`+(AIR[0]-2)+`.||edge.z>`+(AIR[2]-2)+`.{heat=0.;soot=0.;}
 return vec4f(min(heat,1.2),min(soot,1.),0.,0.);}
fn flameColourGW(t:f32)->vec3f{
 var c=mix(vec3f(.09,.004,0.),vec3f(.75,.07,.002),smoothstep(.08,.34,t));
 c=mix(c,vec3f(1.6,.38,.012),smoothstep(.32,.62,t));
 c=mix(c,vec3f(2.1,1.02,.16),smoothstep(.6,.86,t));
 return mix(c,vec3f(2.2,1.7,.75),smoothstep(.86,1.1,t));}
fn traceFlameGW(p:Pixel)->vec4f{
 let chips=min(u32(fellGW[0].w),48u);let box=fellGW[1];let burning=fellGW[2].w>.5;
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
  let extent=vec3f(`+AIR.map(v=>v+'.').join()+`)*box.w;
  let inv=1./select(vec3f(.00001),ray,abs(ray)>vec3f(.00001));
  let a=(box.xyz-e)*inv;let b=(box.xyz+extent-e)*inv;let near3=min(a,b);let far3=max(a,b);
  let t0=max(max(near3.x,near3.y),max(near3.z,.05));let t1=min(min(far3.x,far3.y),min(far3.z,limit));
  if t1>t0{
   let step_=max(min(box.w*.4,.035),(t1-t0)/150.);
   var t=t0+step_*fellHashGW(vec3f(vec2f(p.px),1.));
   for(var s=0;s<170&&t<t1&&alpha<.985;s++){
    let pos=e+ray*t;let here=airAtGW((pos-box.xyz)/box.w-.5);
    if here.x+here.y>.008{
     let curl=vec3f(fellNoiseGW(pos*vec3f(5.,2.6,5.)+vec3f(0.,-time*4.2,0.)),fellNoiseGW(pos*vec3f(3.1,1.7,3.1)+vec3f(11.,-time*2.7,4.)),fellNoiseGW(pos*vec3f(5.,2.6,5.)+vec3f(23.,-time*4.2,9.)))-.5;
     let q=pos+curl*vec3f(.3,.16,.3)*(.35+.65*(1.-here.x));
     let air=airAtGW((q-box.xyz)/box.w-.5);
     let n1=fellNoiseGW(q*vec3f(12.,4.2,12.)+vec3f(0.,-time*7.5,0.));let n2=fellNoiseGW(q*vec3f(27.,10.,27.)+vec3f(0.,-time*15.,0.));
     let sheet=smoothstep(.3,.7,n1);let fork=smoothstep(.3,.7,n2);
     let body=air.x*1.9-(1.-sheet*.68-fork*.32)*.95;
     let heat=clamp(body*(.6+.45*air.x),0.,1.15);
     let glow=smoothstep(.02,.13,body);
     let cover=1.-exp(-glow*step_*(11.+24.*heat));
     let skin=glow*(1.-smoothstep(.11,.3,body));
     color+=(1.-alpha)*cover*(flameColourGW(heat*.95)*(.75+.55*fork)+vec3f(.5,.07,0.)*skin);alpha+=(1.-alpha)*cover*(.25+.5*heat);
     let dark=1.-exp(-air.y*smoothstep(.34,.7,n1*.65+n2*.35+air.y*.2)*(1.-glow)*step_*5.);
     color+=(1.-alpha)*dark*mix(vec3f(.02,.016,.015),vec3f(.17,.155,.165),clamp((pos.y-box.y)/extent.y*1.6,0.,1.))*.8;
     alpha+=(1.-alpha)*dark;}
    t+=step_;}}}
 let sources=min(u32(fellGW[0].y),64u);
 if burning&&sources>0u{
  for(var k=0u;k<40u;k++){
   let seed=fellHashGW(vec3f(f32(k),3.,7.));let phase=fract(time*(.28+.3*seed)+seed*7.);
   let a=fellGW[`+EMIT+`u+2u*((k*7u)%sources)];
   let swirl=vec2f(sin(time*3.1+seed*40.+phase*9.),cos(time*2.3+seed*23.+phase*7.))*.22*phase;
   let at=a.xyz+vec3f(fellGW[3].x*phase*1.6+swirl.x,phase*(1.6+2.2*seed),fellGW[3].y*phase*1.6+swirl.y)+(vec3f(seed,fract(seed*13.),fract(seed*29.))-.5)*a.w;
   let rel=at-e;let reach=dot(rel,ray);if reach<.1||reach>limit{continue;}
   let streak=rel-ray*reach;let off_=length(streak*vec3f(1.,.45,1.));let size=.006+.004*seed;
   let glow=(1.-smoothstep(size*.5,max(size*1.8,reach*.0012),off_))*(1.-phase);
   color+=vec3f(3.,1.05,.2)*glow*(1.-alpha*.5);alpha=max(alpha,glow*.8);}}
 if chipHit{color+=(1.-alpha)*chipColour;alpha=1.;}
 return vec4f(color,alpha);}
`

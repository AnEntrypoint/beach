export const shader=`
fn swellTiltGW(p:vec2f,t:f32,foot:f32)->vec3f{
 var tilt=vec2f(0.);var lost=0.;
 var way=vec2f(.242,.97);var len=23.;var steep=.052;
 for(var k=0;k<7;k++){
  let keep=1.-smoothstep(.22,.75,foot/len);
  if keep>0.{
   let wave=6.2831853/len;
   let side=vec2f(-way.y,way.x);
   let bend=1.9*(noiseLandGW(p/(len*1.7)+vec2f(f32(k)*7.3,1.))-.5)+.9*sin(dot(p,side)*wave*.37+f32(k)*2.1);
   let beat=6.2831853/14400.;let phase=dot(p,way)*wave-round(sqrt(9.81*wave)/beat)*beat*t+bend*2.4+f32(k)*1.7;
   let gather=.45+1.1*noiseLandGW((p-way*t*.5*sqrt(9.81/wave))/(len*2.3)+vec2f(3.,f32(k)*5.1));
   let rise=sin(phase);
   tilt+=way*steep*keep*gather*cos(phase)*(1.+.55*rise);}
  lost+=(1.-keep)*steep*steep*.5;
  way=mat2x2f(.62,.785,-.785,.62)*way;len*=.63;steep*=.95;}
 return vec3f(tilt,sqrt(lost));}
fn horizonTintGW(r:vec3f)->vec3f{let level=normalize(vec3f(r.x,0.,r.z-1e-5));return skyB(vec3f(level.x,.004,level.z));}
fn farHazeGW(d:f32)->f32{return max(.93*(1.-exp(-d/1100.)),.62*smoothstep(110.,340.,d));}
fn farSeaGW(e:vec3f,r:vec3f,fallback:f32)->vec3f{
 let tide=.25*cos(controls[1].x*(6.2831853/96.))-.055;
 var reach=seaReachGW(max(.3,e.y-tide),r.y);if reach<0.{reach=fallback;}
 let far=min(reach,4000.);
 let p=e.xz+r.xz*far;
 let pixel=1.04/max(1.,camera.resolution.y);
 let foot=far*pixel/max(.02,sqrt(abs(r.y)));
 let wave=swellTiltGW(p,controls[1].x,foot);
 let n=normalize(vec3f(-wave.x,1.,-wave.y));
 var back=reflect(r,n);back.y=abs(back.y)+.012+.55*wave.z;back=normalize(back);
 let facing=saturate(dot(-r,n)+.5*wave.z);
 let mirror=.02+.98*pow(1.-facing,5.);
 let sun=normalize(vec3f(.187,.068,-1.));
 let sky=skyB(vec3f(back.x,min(back.y,.6),back.z));
 let deep=vec3f(.004,.082,.128)+vec3f(.004,.06,.05)*saturate(dot(n.xz,sun.xz)*4.+.35);
 var col=mix(deep,min(sky,vec3f(1.6)),saturate(mirror)*.9);
 let spread=.00032+wave.z*wave.z*.5+.000002*far;
 let off=normalize(sun-r)-n;
 col+=vec3f(1.,.7,.36)*min(2.4,.0009/spread*exp(-dot(off.xz,off.xz)/spread*.8))*(.35+.65*saturate(mirror*6.));
 let cap=noiseLandGW((p-vec2f(.242,.97)*controls[1].x*.25)/17.)*noiseLandGW((p-vec2f(.242,.97)*controls[1].x*.18)/3.1);
 let white=smoothstep(.55,.72,cap+length(wave.xy)*.9-.08)*(1.-smoothstep(.6,2.6,foot));
 col=mix(col,vec3f(.86,.82,.8),.7*white);
 return mix(col,horizonTintGW(r),farHazeGW(far));}
fn farBlendGW(col:vec3f,e:vec3f,r:vec3f,l:f32)->vec3f{
 let at=alongGW(e,r,l);
 if at.z>4.{return mix(col,horizonTintGW(r),.82*(1.-exp(-max(0.,l-45.)/330.)));}
 let fade=mix(smoothstep(31.,81.,l),smoothstep(46.,190.,l),smoothstep(.12,.65,-r.z));
 if fade<=0.{return col;}
 var far=farSeaGW(e,r,l);if r.y>=0.{far=mix(col,horizonTintGW(r),farHazeGW(l)+.25*smoothstep(90.,300.,l));}
 return mix(col,far,fade);}
fn openViewGW(e:vec3f,r:vec3f)->vec3f{
 let tide=.25*cos(controls[1].x*(6.2831853/96.))-.055;
 let reach=seaReachGW(max(.3,e.y-tide),r.y);
 if reach>40.&&e.z+r.z*min(reach,4000.)<4.{return farSeaGW(e,r,reach);}
 return skyB(r);}
`

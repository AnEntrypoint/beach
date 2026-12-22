const raw=(width,height,offset)=>({source:'cdn/value.01b9549386661218ae8cfe74f65bd0413ab920315e7855fa8a4151509858d28a.bin',raw:{size:[width,height],offset},format:'rgba16float'})

export const shader=`
fn alongGW(e:vec3f,r:vec3f,l:f32)->vec3f{return e+r*l;}
fn liftGW(y:f32)->f32{return y;}
fn seaReachGW(h:f32,ry:f32)->f32{if ry>=-.00005{return -1.;}return h/-ry;}
fn hazeGW(col:vec3f,r:vec3f,l:f32)->vec3f{return mix(col,vec3f(.64,.79,.81),.34*smoothstep(14.,90.,l));}
fn airGW(col:vec3f,r:vec3f,l:f32)->vec3f{return col;}
fn plantAirGW(col:vec3f,r:vec3f,l:f32)->vec3f{return col;}
fn coverTintGW(c:vec3f)->vec3f{return c;}
`

export const options={
curve:{shader:`
const PLANET_RADIUS_GW:f32=63600.;
fn alongGW(e:vec3f,r:vec3f,l:f32)->vec3f{let v=e+r*l;return vec3f(v.x,v.y+l*l*max(0.,1.-r.y*r.y)/(2.*PLANET_RADIUS_GW),v.z);}
fn liftGW(y:f32)->f32{return y+sqrt(3.2/PLANET_RADIUS_GW)*(1.-smoothstep(0.,.15,y));}
fn seaReachGW(h:f32,ry:f32)->f32{let bend=max(0.,1.-ry*ry)/(2.*PLANET_RADIUS_GW);let inside=ry*ry-4.*bend*h;if ry>=0.||inside<0.{return -1.;}return 2.*h/(-ry+sqrt(inside));}
`},
sky:{textures:{atmSkyGW:raw(128,192,0),atmAirGW:raw(32,64,196608)},shader:`
const SUN_WAY_GW:vec3f=vec3f(.18405,.06696,-.98064);
const SUN_TINT_GW:vec3f=vec3f(1.384,.917,.605);
const SKY_EXPOSURE_GW:f32=8.5;
const SKY_GRADE_GW:vec3f=vec3f(1.1,.9,1.1);
fn azimuthGW(r:vec3f)->f32{
 let level=r.xz/max(1e-5,length(r.xz));
 return sqrt(acos(clamp(dot(level,normalize(SUN_WAY_GW.xz)),-1.,1.))/3.14159265);}
fn filmicGW(v:vec3f)->vec3f{let c=v*SKY_GRADE_GW;return saturate(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14));}
fn clearSkyGW(u:f32,up:f32)->vec3f{
 let v=sqrt(asin(clamp(up,0.,1.))*.63661977);
 return textureSampleLevel(atmSkyGW,linearSampler,vec2f((u*127.+.5)/128.,(v*191.+.5)/192.),0.).rgb;}
fn skyB(r:vec3f)->vec3f{
 let up=saturate(liftGW(r.y));let mu=saturate(dot(r,SUN_WAY_GW));
 let air=filmicGW(clearSkyGW(azimuthGW(r),up)*SKY_EXPOSURE_GW);
 let altitude=asin(up)*.63661977;
 let az=atan2(r.x+.187*r.z,.187*r.x-r.z+1e-7)*.159154943;
 let painted=textureSampleLevel(eveningGW,linearSampler,vec2f(.5+az,1.-altitude*(1.+.52*(1.-altitude))),0.).rgb*vec3f(1.14,1.13,1.12);
 let cloud=smoothstep(-.45,.05,(painted.r-painted.b)/(painted.r+painted.b+1e-4))*smoothstep(0.,.05,altitude);
 let disk=vec3f(5.,4.6,3.)*smoothstep(.999965,.999983,mu);
 return mix(air,painted,.94*cloud)+SUN_TINT_GW*(.1*pow(mu,355.)+.5*pow(mu,4500.))+disk;}
fn airGW(col:vec3f,r:vec3f,l:f32)->vec3f{
 if l<4.||coastView[1205434u].w<0.{return col;}
 let slice=sqrt(min(1.,l*.1/64.))*32.-1.;
 let u=(azimuthGW(r)*31.+.5)/32.;let row=clamp(slice,0.,31.)+.5;let near=saturate(slice+1.);
 let light=textureSampleLevel(atmAirGW,linearSampler,vec2f(u,row/64.),0.).rgb*near;
 let kept=mix(vec3f(1.),textureSampleLevel(atmAirGW,linearSampler,vec2f(u,(row+32.)/64.),0.).rgb,near);
 let lost=max(vec3f(1.)-kept,vec3f(1e-4));
 return col*kept+filmicGW(light/lost*SKY_EXPOSURE_GW)*lost;}
fn hazeGW(col:vec3f,r:vec3f,l:f32)->vec3f{return airGW(col,r,l);}
fn sunMatchGW()->vec3f{return mix(vec3f(1.),SUN_TINT_GW,.3);}
fn plantAirGW(col:vec3f,r:vec3f,l:f32)->vec3f{return airGW(col*sunMatchGW(),r,l);}
fn coverTintGW(c:vec3f)->vec3f{return c*sunMatchGW();}
fn bounceGW(lit:f32,up:f32)->vec3f{
 let tone=mix(vec3f(1.2,1.05,.86),vec3f(1.),smoothstep(.3,1.,lit)*smoothstep(.55,.99,up));
 return lit*tone*mix(vec3f(.9,.97,1.14),sunMatchGW(),smoothstep(.2,1.,lit));}
`}}

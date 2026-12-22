const raw=(width,height,offset)=>({source:'cdn/value.a9fc9a785f6fcd17f114d4d923adb9f44a7c7e3cb5e30fcb83159c7a2d14c605.bin',raw:{size:[width,height],offset},format:'rgba16float'})

export const shader=`
fn alongGW(e:vec3f,r:vec3f,l:f32)->vec3f{return e+r*l;}
fn liftGW(y:f32)->f32{return y;}
fn hazeGW(col:vec3f,r:vec3f,l:f32)->vec3f{return mix(col,vec3f(.64,.79,.81),.34*smoothstep(14.,90.,l));}
fn airGW(col:vec3f,r:vec3f,l:f32)->vec3f{return col;}
fn plantAirGW(col:vec3f,r:vec3f,l:f32)->vec3f{return col;}
`

export const options={
curve:{shader:`
const PLANET_RADIUS_GW:f32=63600.;
fn alongGW(e:vec3f,r:vec3f,l:f32)->vec3f{let v=e+r*l;return vec3f(v.x,v.y+l*l*max(0.,1.-r.y*r.y)/(2.*PLANET_RADIUS_GW),v.z);}
fn liftGW(y:f32)->f32{return y+sqrt(3.2/PLANET_RADIUS_GW)*(1.-smoothstep(0.,.15,y));}
`},
sky:{textures:{atmTransmitGW:raw(256,128,0),atmScatterGW:raw(64,768,262144)},shader:`
const ATM_BOTTOM_GW:f32=6360.;
const ATM_TOP_GW:f32=6500.;
const ATM_SPAN_GW:f32=1341.7898494175606;
const ATM_PER_METRE_GW:f32=.1;
const ATM_EYE_GW:f32=6360.16;
const ATM_RAYLEIGH_GW:vec3f=vec3f(.005802,.013558,.0331);
const ATM_MIE_GW:f32=.003996;
const ATM_MIE_LOSS_GW:f32=.00444;
const ATM_SUN_GW:vec3f=vec3f(1.474,1.8504,1.91198);
const SUN_WAY_GW:vec3f=vec3f(.1836,.0668,-.9807);
fn atmUvGW(r:f32,mu:f32)->vec2f{
 let rho=sqrt(max(r*r-ATM_BOTTOM_GW*ATM_BOTTOM_GW,0.));let near=ATM_TOP_GW-r;let far=rho+ATM_SPAN_GW;
 let reach=max(-r*mu+sqrt(max(r*r*(mu*mu-1.)+ATM_TOP_GW*ATM_TOP_GW,0.)),0.);
 return vec2f(saturate(rho/ATM_SPAN_GW),saturate((reach-near)/(far-near)));}
fn atmScatterAtGW(mu:f32,sunMu:f32)->vec4f{
 let warped=atanh(clamp(sunMu*tanh(1.4),-.999999,.999999))/1.4;
 let layer=clamp(saturate(.5*warped+.5)*24.-.5,0.,23.);let low=floor(layer);let high=min(low+1.,23.);
 let uv=atmUvGW(ATM_EYE_GW,mu);let y=clamp(uv.y*32.,.5,31.5);
 let a=textureSampleLevel(atmScatterGW,linearSampler,vec2f(uv.x,(low*32.+y)/768.),0.);
 let b=textureSampleLevel(atmScatterGW,linearSampler,vec2f(uv.x,(high*32.+y)/768.),0.);
 return mix(a,b,layer-low);}
fn sunChromaGW()->vec3f{
 let t=textureSampleLevel(atmTransmitGW,linearSampler,atmUvGW(ATM_EYE_GW,SUN_WAY_GW.y),0.).rgb;
 let c=pow(t/max(t.r,1e-4),vec3f(.25));return c/dot(c,vec3f(.2126,.7152,.0722));}
fn sunMatchGW()->vec3f{return mix(vec3f(1.),sunChromaGW(),.3);}
fn skyB(r:vec3f)->vec3f{
 let up=saturate(liftGW(r.y));let nu=dot(r,SUN_WAY_GW);let mu=saturate(nu);
 let s=atmScatterAtGW(max(up,.002),SUN_WAY_GW.y);
 let rayleigh=3./(16.*3.14159265)*(1.+nu*nu);let shape=max(1.64-1.6*nu,1e-4);
 let mie=3./(8.*3.14159265)*.36/2.64*(1.+nu*nu)/(shape*sqrt(shape));
 let warm=mix(vec3f(1.),sunChromaGW(),.8);
 let radiance=ATM_SUN_GW*(s.rgb*ATM_RAYLEIGH_GW*rayleigh+.16*warm*s.a*ATM_MIE_GW*mie);
 let c=radiance*vec3f(.82,.8,1.22)*9.;
 var air=saturate(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14));
 let scattered=vec3f(.22,.13,.27)*(1.-exp(-ATM_RAYLEIGH_GW*18./(up+.06)));
 air=saturate(air+scattered*(1.-.5*air));
 let altitude=asin(up)*.63661977;
 let az=atan2(r.x+.187*r.z,.187*r.x-r.z+1e-7)*.159154943;
 let painted=textureSampleLevel(eveningGW,linearSampler,vec2f(.5+az,1.-altitude*(1.+.52*(1.-altitude))),0.).rgb*vec3f(1.14,1.13,1.12);
 let cloud=smoothstep(-.45,.05,(painted.r-painted.b)/(painted.r+painted.b+1e-4))*smoothstep(0.,.05,altitude);
 let aureole=vec3f(1.,.56,.19)*(.13*pow(mu,23.)+.58*pow(mu,355.)+1.25*pow(mu,4500.));
 let disk=vec3f(5.,4.6,3.)*smoothstep(.999965,.999983,mu);
 return mix(air,painted,.94*cloud)+aureole+disk;}
fn airGW(col:vec3f,r:vec3f,l:f32)->vec3f{
 if l<4.||coastView[1355210u].w<0.{return col;}
 let kept=exp(-(ATM_RAYLEIGH_GW+ATM_MIE_LOSS_GW)*l*ATM_PER_METRE_GW);
 let level=normalize(vec3f(r.x,0.,r.z-1e-5));
 return col*kept+skyB(vec3f(level.x,.006,level.z))*(1.-kept);}
fn hazeGW(col:vec3f,r:vec3f,l:f32)->vec3f{return airGW(col,r,l);}
fn plantAirGW(col:vec3f,r:vec3f,l:f32)->vec3f{return airGW(col*sunMatchGW(),r,l);}
fn bounceGW(lit:f32,up:f32)->vec3f{
 let tone=mix(vec3f(1.2,1.05,.86),vec3f(1.),smoothstep(.3,1.,lit)*smoothstep(.55,.99,up));
 return lit*tone*mix(vec3f(.9,.97,1.14),sunMatchGW(),smoothstep(.2,1.,lit));}
`}}

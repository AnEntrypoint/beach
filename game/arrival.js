export const schema='bool'; export const local=true
export const shader=`
fn diceLL(p:vec2f)->f32{var a=fract(vec3f(p.xyx)*vec3f(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
fn gust(c:vec3f,u:vec2f,t:f32)->vec3f{
let power=smoothstep(2.,5.,t)*(1.-smoothstep(6.,9.,t));if power==0.{return c;}
var col=c;for(var i=0;i<3;i++){
let f=f32(i);let p=(u-vec2f(.31,-.12)*t*(1.+f*.31))*vec2f(14,10)*(1.+f*.5);let h=diceLL(floor(p));let v=fract(p)-.5+.29*sin(vec2f(12.,6.)*h+t*3.);let d=length(vec2f(v.x*.56,v.y+v.x*.38));let a=power*smoothstep(.2,.7,h);col+=vec3f(1,.17,.012)*a*(.03+exp(-10.*d)*.7+select(0.,1.5,d<.043));}return col;}`

function lattice(x,y){
 let h=(Math.imul(x,0x8da6b343)^Math.imul(y,0xd8163841))>>>0
 h=Math.imul(h^(h>>>16),0x7feb352d)>>>0
 h=Math.imul(h^(h>>>15),0x846ca68b)>>>0
 return ((h^(h>>>16))>>>8)/16777216
}
export function noise(x,y){
 const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,a=u*u*(3-2*u),b=v*v*(3-2*v)
 const low=lattice(i,j)+(lattice(i+1,j)-lattice(i,j))*a,high=lattice(i,j+1)+(lattice(i+1,j+1)-lattice(i,j+1))*a
 return low+(high-low)*b
}
const smooth=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)}
export function relief(x,y){
 if(y<=34)return 0
 const wx=x+22*(noise(x/57,y/57)-.5),wy=y+22*(noise(x/57+31,y/57+17)-.5)
 const crest=1-Math.abs(2*noise(wx/88,wy/88)-1)
 return smooth(34,92,y)*(.6+10.5*crest*crest+4.2*(noise(wx/31+7,wy/31+3)-.35)+1.3*(noise(wx/11.5+19,wy/11.5+43)-.5))
}

const picture=(full,small,later)=>({source:'cdn/'+full,small:'cdn/'+small,later})
const {sin,cos,min,max}=Math
const clamp=(v,lo,hi)=>min(hi,max(lo,v))
const smoothstep=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)}
const mix=(a,b,t)=>a+(b-a)*t

function coast3(x,y){return y+.98*sin(.55*x)+1.1*sin(.23*x+1);}
function barAxisB(x){return -9.55+1.68*sin(.146*x-.44)+.46*sin(.31*x+.81);}
function duneLineB(x){return 23.3+2.42*sin(.182*x+.73)+1.46*sin(.43*x-.3);}
function beachBedGW(x,y){
 const d=coast3(x,y);const z=y-barAxisB(x);
 const bar=.205*smoothstep(-2.65,.16,z)*(1-smoothstep(.16,3.45,z))-.12*smoothstep(-5,-3.7,z)*(1-smoothstep(-3.7,-1,z));
 return bar+.093*clamp(d,-22,24)+.21*smoothstep(1,6,d)*sin(.95*x+.3*y)*sin(y*.99)+.052*clamp(.33*d+1.17,0,1)*sin(x*1.7+y)*cos(.93*y);}
function inlandBedGW(x,y,beach){
 const z=y-duneLineB(x);const ridge=smoothstep(-5.8,1.8,z)*(1-smoothstep(1.8,7.4,z));
 const basin=.09*sin(.49*x+.47*y)+.058*sin(.77*y-.79*x)+.026*sin(x*1.41+.96*y);
 const sand=.8+.031*clamp(y-8,0,23)+basin+.085*cos(1.33*y+.97*sin(.54*x));
 const bank=ridge*(.92+.48*sin(.31*x+.4)+.21*cos(.79*x+.55*y));
 const jungle=smoothstep(1,16,z)*(1.7+.41*sin(.27*x+.23*y)+.33*cos(.53*y));
 return mix(beach,sand+bank+jungle,smoothstep(6.5,11.8,y));}

export const duneLine=duneLineB
export function bedHeight(x,y){
 const beach=beachBedGW(x,y)
 if(y<6.5)return beach
 return inlandBedGW(x,y,beach)+relief(x,y)}

const shaderForm=form=>{
 const [,name,params,body]=String(form).match(/^function (\w+)\(([^)]*)\)\{([\s\S]*)\}$/)
 return `fn ${name}(${params.split(',').map(p=>p+':f32')})->f32{${body.replace(/\bconst /g,'let ')}}`
}
const bedForms=[coast3,barAxisB,duneLineB,beachBedGW,inlandBedGW].map(shaderForm).join('\n')

export const textures={
grassGroundGW:picture('value.dfefecf9273300d229a04f67cb7063088fa0140802864d7f77cc1abe4538d6e9.jpg','value.906fd7687ee7d080a7c46169111f010941e20e919259e2ecc60ed6cf24a55b1c.webp',[108,101,47,255]),
rockGroundGW:picture('value.208e2c15e211593fa1db5756a7ac2d69127b9a8fd37e36ef460dc9d5f5882fc3.jpg','value.be5e89bf94d13efafc8f10a00ccdd3f7ad29b9dc6eb14deabea9b84228493941.webp',[92,88,73,255])}

export const shader=`
${bedForms}
fn bed(p:vec2f)->f32{
 let beach=beachBedGW(p.x,p.y);if p.y<6.5{return beach;}
 return inlandBedGW(p.x,p.y,beach)+reliefGW(p);}
fn anchorGW(id:u32)->vec3f{
 let f=f32(id);let group=floor(f/4.);let member=f%4.;
 let mid=group*5.7-32.;let tile=round((controls[2].x-mid)/68.4);
 let seed=vec2f(group,tile)+.57;let pick=diceLL(seed*3.4);
 let x=mid+tile*68.4+2.8*(pick-.5)+1.05*(member-1.5);
 let line=duneLineB(x);
 var z=line-5.2+5.5*diceLL(seed-1.7)+1.54*sin(f*33.4+tile);
 let far=min(1.,abs(tile));let roam=vec2f(diceLL(vec2f(f,tile*7.3))-.5,diceLL(vec2f(tile*3.1,f+9.))-.5)*far;
 var size=(.68+.65*diceLL(seed+7.))*(.72+.44*cos(f*3.+pick));
 if id>=48u&&id<54u{z=line-4.+4.*pick;size=1.6+2.4*diceLL(seed+member);}
 z+=roam.y*5.;size*=1.+.7*roam.x*roam.y*4.;
 if id>=54u{
  let driftX=array<f32,6>(-9.6,15.,-24.,8.7,-13.1,22.)[id-54u];
  let lap=round((controls[2].x-driftX)/54.);let stray=(diceLL(vec2f(f,lap*5.7))-.5)*min(1.,abs(lap));
  let dx=driftX+54.*lap+22.*stray;
  return vec3f(dx,10.8+2.7*sin(f*6.85+dx*.19)+2.*stray,select(.73,1.97,id==54u||id==55u));}
 return vec3f(x+14.*roam.x,z,size);}

fn obstacleGW(p:vec2f)->f32{return obstacleHitGW(p).x;}
fn obstacleAxisGW(a:vec3f)->vec2f{let turn=6.28*diceLL(floor(a.xy*64.)/64.+17.);return vec2f(cos(turn),sin(turn));}
fn obstacleRimGW(id:u32,k:u32)->vec2f{
 let a=anchorGW(id);let axis=obstacleAxisGW(a);let angle=.7853982*f32(k)+.3926991;let c=cos(angle);let s=sin(angle);
 let local=select(vec2f(.52*c,.57*s),vec2f(.34*sign(c)+.23*c,.02+.23*s),id>=54u);
 return a.xy+a.z*(local.x*axis+local.y*vec2f(-axis.y,axis.x));}
fn obstacleHitGW(p:vec2f)->vec2f{
 if p.y<5.8{return vec2f(0.);}
 var top=0.;var owner=0u;
 for(var id=select(54u,48u,p.y>11.);id<select(60u,54u,p.y>17.);id++){
  let a=anchorGW(id);let d=p-a.xy;if dot(d,d)>.45*a.z*a.z{continue;}
  let axis=obstacleAxisGW(a);
  let local=vec2f(dot(d,axis),dot(d,vec2f(-axis.y,axis.x)))/a.z;
  var rise=0.;
  if id>=54u{let r=length(vec2f(max(abs(local.x)-.34,0.),local.y-.02))/.19;rise=.2*a.z*sqrt(max(0.,1.-r*r));}
  else{let r=length(local/vec2f(.46,.5));rise=.36*a.z*sqrt(max(0.,1.-r*r));}
  if rise>top{top=rise;owner=id;}}
 return vec2f(top,f32(owner));}
fn latticeLandGW(c:vec2i)->f32{
 var h=(bitcast<u32>(c.x)*0x8da6b343u)^(bitcast<u32>(c.y)*0xd8163841u);
 h=(h^(h>>16u))*0x7feb352du;h=(h^(h>>15u))*0x846ca68bu;
 return f32((h^(h>>16u))>>8u)/16777216.;}
fn noiseLandGW(p:vec2f)->f32{
 let base=floor(p);let c=vec2i(base);let f=p-base;let k=f*f*(3.-2.*f);
 return mix(mix(latticeLandGW(c),latticeLandGW(c+vec2i(1,0)),k.x),mix(latticeLandGW(c+vec2i(0,1)),latticeLandGW(c+1),k.x),k.y);}
fn reliefGW(p:vec2f)->f32{
 if p.y<=34.{return 0.;}
 let w=p+22.*(vec2f(noiseLandGW(p/57.),noiseLandGW(p/57.+vec2f(31.,17.)))-.5);
 let crest=1.-abs(2.*noiseLandGW(w/88.)-1.);
 return smoothstep(34.,92.,p.y)*(.6+10.5*crest*crest+4.2*(noiseLandGW(w/31.+vec2f(7.,3.))-.35)+1.3*(noiseLandGW(w/11.5+vec2f(19.,43.))-.5));}
fn skyClearGW(v:vec3f)->f32{return select(8.,27.,v.z>30.);}
fn vegetationGW(p:vec2f)->f32{
 let z=p.y-duneLineB(p.x);
 return smoothstep(-1.4,4.5,z+7.*(noiseLandGW(p/6.3)-.5)+2.6*(noiseLandGW(p/1.9+vec2f(5.,9.))-.5));}
fn dryPatchGW(p:vec2f)->f32{
 return smoothstep(.42,.7,.65*noiseLandGW(p/13.+vec2f(3.,71.))+.35*noiseLandGW(p/3.7))*(1.-.6*smoothstep(10.,40.,p.y-duneLineB(p.x)));}
fn turfGW(p:vec2f,l:f32)->vec3f{
 let level=clamp(log2(max(l,1.)*.45),0.,7.);
 let turned=vec2f(.8*p.x-.6*p.y,.6*p.x+.8*p.y);
 let fine=textureSampleLevel(grassGroundGW,repeatSampler,p*.31,level).rgb;
 let broad=textureSampleLevel(grassGroundGW,repeatSampler,turned*.067,max(level-2.,0.)).rgb;
 let green=mix(fine,broad,.42)*vec3f(.82,.98,.72);
 let straw=vec3f(dot(green,vec3f(.3,.55,.15)))*vec3f(1.95,1.5,.78);
 return mix(green,straw,dryPatchGW(p))*(.74+.52*noiseLandGW(p/23.+vec2f(11.,2.)));}
fn cragGW(q:vec3f,n:vec3f,l:f32)->vec3f{
 let level=clamp(log2(max(l,1.)*.3),0.,7.);
 var w=abs(n);w=w*w*w*w;w/=w.x+w.y+w.z;
 let across=textureSampleLevel(rockGroundGW,repeatSampler,q.zy*.16,level).rgb;
 let flat_=textureSampleLevel(rockGroundGW,repeatSampler,q.xz*.14,level).rgb;
 let along=textureSampleLevel(rockGroundGW,repeatSampler,q.xy*.16,level).rgb;
 return (across*w.x+flat_*w.y+along*w.z)*vec3f(1.5,1.34,1.14);}
fn groundGW(sand:vec3f,q:vec3f,n:vec3f,l:f32,t:f32)->vec3f{
 if q.z<10.{return sand;}
 return groundLitGW(sand,q,n,l,shadeB(q.xz,t));}
fn groundLitGW(sand:vec3f,q:vec3f,n:vec3f,l:f32,shade:f32)->vec3f{
 if q.z<10.{return sand;}
 let steep=smoothstep(.13,.34,1.-n.y+.07*(noiseLandGW(q.xz/2.6)-.5))*smoothstep(31.,44.,q.z);
 let turf=vegetationGW(q.xz);
 if turf<=0.&&steep<=0.{return sand;}
 let sun=normalize(vec3f(.27,.46,-.93));
 let lit=(.33+1.12*max(0.,dot(n,sun)))*mix(vec3f(.2,.2,.24),vec3f(1.),shade)*mix(vec3f(.86,.9,1.08),vec3f(1.12,1.,.86),smoothstep(.1,.7,dot(n,sun)));
 var col=sand;
 if turf>0.{
  let soil=turfGW(q.xz,l);
  let litter=smoothstep(.45,.75,noiseLandGW(q.xz/2.2+vec2f(41.,7.)))*smoothstep(4.,14.,q.z-duneLineB(q.x));
  col=mix(sand,mix(soil,soil*vec3f(.9,.56,.34),.7*litter)*lit,turf);}
 if steep>0.{col=mix(col,cragGW(q,n,l)*lit,steep);}
 return col;}
`

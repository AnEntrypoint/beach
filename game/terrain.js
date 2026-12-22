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
export const textures={
grassGroundGW:picture('value.dfefecf9273300d229a04f67cb7063088fa0140802864d7f77cc1abe4538d6e9.jpg','value.906fd7687ee7d080a7c46169111f010941e20e919259e2ecc60ed6cf24a55b1c.webp',[108,101,47,255]),
rockGroundGW:picture('value.208e2c15e211593fa1db5756a7ac2d69127b9a8fd37e36ef460dc9d5f5882fc3.jpg','value.be5e89bf94d13efafc8f10a00ccdd3f7ad29b9dc6eb14deabea9b84228493941.webp',[92,88,73,255])}

export const shader=`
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
 let steep=smoothstep(.13,.34,1.-n.y+.07*(noiseLandGW(q.xz/2.6)-.5))*smoothstep(31.,44.,q.z);
 let turf=vegetationGW(q.xz);
 if turf<=0.&&steep<=0.{return sand;}
 let sun=normalize(vec3f(.27,.46,-.93));
 let lit=(.33+1.12*max(0.,dot(n,sun)))*mix(vec3f(.2,.2,.24),vec3f(1.),shadeB(q.xz,t))*mix(vec3f(.86,.9,1.08),vec3f(1.12,1.,.86),smoothstep(.1,.7,dot(n,sun)));
 var col=sand;
 if turf>0.{
  let soil=turfGW(q.xz,l);
  let litter=smoothstep(.45,.75,noiseLandGW(q.xz/2.2+vec2f(41.,7.)))*smoothstep(4.,14.,q.z-duneLineB(q.x));
  col=mix(sand,mix(soil,soil*vec3f(.9,.56,.34),.7*litter)*lit,turf);}
 if steep>0.{col=mix(col,cragGW(q,n,l)*lit,steep);}
 return col;}
`

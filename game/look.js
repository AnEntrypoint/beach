import './barrelLight.js'

const RAFT_SIZE=384,RAFT_SPAN=24,RAFT_ORIGIN=[-12,-18],RAFT_SEAM=2

function mixedBits(x,y,z){
 let a=(Math.imul(x,1664525)+1013904223)>>>0,b=(Math.imul(y,1664525)+1013904223)>>>0,c=(Math.imul(z,1664525)+1013904223)>>>0
 a=(a+Math.imul(b,c))>>>0;b=(b+Math.imul(c,a))>>>0;c=(c+Math.imul(a,b))>>>0
 a=(a^(a>>>16))>>>0;b=(b^(b>>>16))>>>0;c=(c^(c>>>16))>>>0
 a=(a+Math.imul(b,c))>>>0;b=(b+Math.imul(c,a))>>>0;c=(c+Math.imul(a,b))>>>0
 return [(a>>>8)/16777216,(b>>>8)/16777216,(c>>>8)/16777216]
}

function lobeTable(){
 const known=new Map()
 return (cx,cy,cz,side)=>{
  const key=(cx&1023)<<21|(cy&1023)<<11|(cz&1023)<<1|side
  let found=known.get(key)
  if(!found){
   const x=(cx*2+side)>>>0,y=(cy*2+side)>>>0,z=(cz*2+side)>>>0
   const n=mixedBits(x+371,y+827,z+3321),w=mixedBits(x+411,y+29,z+9173)
   known.set(key,found=[.45*(n[0]-.5),.45*(n[1]-.5),.45*(n[2]-.5),w[0]-.5,w[1]-.5,1.07+.45*w[2]])
  }
  return found
 }
}

function poreField(lobes,mx,my,mz,turnX,turnY){
 const d=2*(mx*.36+my*.48+mz*.8),vx=mx-d*.36,vy=my-d*.48,vz=mz-d*.8
 let sum=0,variance=.012
 for(let side=0;side<2;side++){
  const off=.5*side,bx=Math.floor(vx-off),by=Math.floor(vy-off),bz=Math.floor(vz-off)
  for(let k=0;k<8;k++){
   const cx=bx+(k&1),cy=by+((k>>1)&1),cz=bz+(k>>2)
   const ex=Math.abs(vx-cx-off),ey=Math.abs(vy-cy-off),ez=Math.abs(vz-cz-off),far=Math.max(ex,ey,ez)
   const nx=Math.max(ex-.225,0),ny=Math.max(ey-.225,0),nz=Math.max(ez-.225,0)
   if(far>=1||nx*nx+ny*ny+nz*nz>=.93458)continue
   const lobe=lobes(cx,cy,cz,side)
   const dx=vx-cx-off-lobe[0],dy=vy-cy-off-lobe[1],dz=vz-cz-off-lobe[2],rr=dx*dx+dy*dy+dz*dz
   if(rr>=.93458)continue
   const w=Math.max(0,1-rr*lobe[5]),edge=Math.min(1,Math.max(0,(far-.82)/.18))
   const weight=w*w*w*(1-edge*edge*(3-2*edge))
   sum+=weight*(lobe[3]*turnX+lobe[4]*turnY);variance+=weight*weight
  }
 }
 return sum/Math.sqrt(variance)
}

function seamTaps(s){
 const t=Math.min(1,Math.max(0,(s-(RAFT_SPAN-RAFT_SEAM))/RAFT_SEAM)),w=t*t*(3-2*t)
 return w>0?[[s,1-w],[s-RAFT_SPAN,w]]:[[s,1]]
}

function bakeRaft(){
 const lobes=lobeTable(),out=new Float32Array(RAFT_SIZE*RAFT_SIZE)
 const field=(x,y)=>.44*poreField(lobes,(.941*x+.337*y)*2.17,(.941*y-.337*x)*2.17,14.29,.6,.8)+.79*poreField(lobes,(.492*x-.871*y)*5.91,(.492*y+.871*x)*5.91,-4.31,.8,-.6)
 const taps=Array.from({length:RAFT_SIZE},(_,i)=>seamTaps((i+.5)/RAFT_SIZE*RAFT_SPAN))
 for(let j=0;j<RAFT_SIZE;j++){
  const rows=taps[j]
  for(let i=0;i<RAFT_SIZE;i++){
   const columns=taps[i]
   let sum=0,power=0
   for(let row=0;row<rows.length;row++)for(let column=0;column<columns.length;column++){
    const w=rows[row][1]*columns[column][1]
    sum+=w*field(columns[column][0]+RAFT_ORIGIN[0],rows[row][0]+RAFT_ORIGIN[1]);power+=w*w
   }
   out[i+RAFT_SIZE*j]=.5+sum/Math.sqrt(power)
  }
 }
 return out
}

export const buffers={raftBakeGW:globalThis.pointer?.touch?new Float32Array(1):bakeRaft()}

export const variants={lagoonMarchGW:{needs:'shader-f16',shader:`fn lagoonMarchGW(ambient:vec3f,beams:vec3f,absorb:vec3f,shaft:f32,ratio:f32,steps:i32)->mat2x3f{
 if tierGW()==0u{
  var passed=vec3f(1.);var gathered=vec3f(0.);var beam=shaft;
  for(var k=0;k<steps;k++){gathered+=passed*(ambient+beams*beam);passed*=absorb;beam*=ratio;}
  return mat2x3f(gathered,passed);}
 var passed=vec3<f16>(1.h);var gathered=vec3<f16>(0.h);var beam=f16(shaft);
 let still=vec3<f16>(ambient);let lit=vec3<f16>(beams);let keep=vec3<f16>(absorb);let fade=f16(ratio);
 for(var k=0;k<steps;k++){gathered+=passed*(still+lit*beam);passed*=keep;beam*=fade;}
 return mat2x3f(vec3f(gathered),vec3f(passed));}`}}

export const textures={coarseRayGW:{size:.125,scale:[0,1,1],format:"r16float"},pastSeaGW:{size:1,scale:[0,.707,.5],format:"rgba16float"},eveningGW:{source:"cdn/value.033c68e6668817674057d6d740d0852fec6d7fad04b954b34ea52fa07d398727.jpg",small:'cdn/value.ce933e46982b6f53f57bc3a1e78c889b07856b44a64287a7928e348ec9ad2035.webp',compressed:{source:'cdn/value.f3da21274f2cf49847ed6045e53ae6deaa97463b51a7286ba77cde770bb80374.ktx2'},later:[66,52,74,255]},hitMapGW:{size:1,scale:[1,.707,.707],format:"rg16float"},poreBasisGW:{source:"cdn/value.7f9b9e5399948c6880fae9c36250d82282f1ecefa8d06792063c18ab09d8eaad.webp",format:"rg8unorm",later:[128,128,0,255]},sandPic:{source:"cdn/value.8f6da5b6f03975226ee501f6ac91e08f24fad2c5da0e25078adf346695c6d6b6.webp",small:'cdn/value.9ce784d7cf1def7d71597fee23777af56402fdce1dc0a6f66a1f2340719725ae.webp',compressed:{source:'cdn/value.765bf32c7393bd53e2bfaa87329681f0793eee996f583dc394af744d5cf4919d.ktx2'},later:[147,89,38,255]}}
export const shader=`

fn coastBlendB(p:vec2f)->f32{let d=abs(p-gridB());return smoothstep(11.7,15.75,max(d.x,d.y));}
fn extensionB(p:vec2f)->vec4f{
 let land=bed(p);
 let wash=viewShelfB(p,land).x;

 return vec4f(land,wash,max(1.-smoothstep(.08,.51,land),smoothstep(.0,.065,wash)),0.);}
fn terrainB(p:vec2f)->vec4f{
 if p.y< -29.65&&coastBlendB(p)>=1.{let floorY=.093*p.y;return vec4f(floorY,sea(p,controls[1].x)-floorY,0.,0.);}
 let k=coastBlendB(p);if k>=1.{return extensionB(p);}
 let uv=(p-gridB()+16.)*12.-.5;let q=vec2i(floor(uv));let f=fract(uv);let b=mix(mix(coastView[idx(q)],coastView[idx(q+vec2i(1,0))],f.x),mix(coastView[idx(q+vec2i(0,1))],coastView[idx(q+vec2i(1))],f.x),f.y);
 if k<=0.{return b;}let outer=extensionB(p);return mix(b,outer,k);}
fn joinedB(p:vec2f)->f32{
 let uv=(p-gridB()+vec2f(16.,13.))*6.;
 if any(uv<vec2f(0.))||any(uv>=vec2f(191.,107.)){return 0.;}
 let j=vec2u(floor(uv));let i=j.x+j.y*192u;let f=fract(uv);

 let ax=.5*(1.-f)*(1.-f);let bx=.5+f-f*f;let cx=.5*f*f;
 let wx=vec3f(ax.x,bx.x,cx.x);
 var head=0.;
 for(var k=0;k<3+opaqueZeroGW();k++){
 let row=u32(clamp(i32(j.y)+k-1,0,107))*192u;
 let mid=row+j.x;
 let h=vec3f(shGetGW(max(mid,row+1u)-1u).x,shGetGW(mid).x,shGetGW(mid+1u).x);
 head+=dot(h,wx)*vec3f(ax.y,bx.y,cx.y)[k];}

 return head*smoothstep(0.,2.,min(min(uv.x,191.-uv.x),min(uv.y,107.-uv.y)));}

fn highB(p:vec2f)->f32{
 let k=coastBlendB(p);if p.y< -29.65&&k>=1.{return sea(p,controls[1].x);}
 var seaTopB=0.;
 if k>0.{let outer=extensionB(p);seaTopB=outer.x+outer.y+outer.w;if k>=1.{return seaTopB;}}
 let uv=(p-gridB()+16.)*12.;let j=vec2i(floor(uv));let f=fract(uv);
 let a=.5*(1.-f)*(1.-f);let c=.5*f*f;let m=1.-a-c;
 let ix=cvSurfGW+idx(clamp(j,vec2i(1),vec2i(382)));
 let wx=vec3f(a.x,m.x,c.x);
 let level=dot(vec3f(a.y,m.y,c.y),vec3f(coastRowGW(ix-384u,wx),coastRowGW(ix,wx),coastRowGW(ix+384u,wx)));
 return mix(level,seaTopB,k);}

fn heightDiffGW(p:vec2f,offset:vec2f)->f32{
 let plus=p+offset;let minus=p-offset;let u=(minus-gridB()+16.)*12.;let v=(plus-gridB()+16.)*12.;
 if max(abs(offset.x),abs(offset.y))>.042||any(floor(u)!=floor(v))||coastBlendB(minus)>0.||coastBlendB(plus)>0.{
  var endsGW=vec2f(0.);let bothGW=2u+u32(opaqueZeroGW());
  for(var k=0u;k<bothGW;k++){endsGW[k]=highB(select(minus,plus,k==1u));}
  return endsGW.x-endsGW.y;}
 let f=fract(u);let g=fract(v);let a=.5*(1.-f)*(1.-f);let b=.5*f*f;let c=.5*(1.-g)*(1.-g);let d=.5*g*g;
 let k=cvSurfGW+idx(clamp(vec2i(floor(u)),vec2i(1),vec2i(382)));
 let x=vec3f(a.x,1.-a.x-b.x,b.x);let y=vec3f(c.x,1.-c.x-d.x,d.x);
 let l=vec3f(coastView[k-385u].x,coastView[k-384u].x,coastView[k-383u].x);
 let m=vec3f(coastView[k-1u].x,coastView[k].x,coastView[k+1u].x);
 let h=vec3f(coastView[k+383u].x,coastView[k+384u].x,coastView[k+385u].x);
 return dot(vec3f(a.y,1.-a.y-b.y,b.y),vec3f(dot(l,x),dot(m,x),dot(h,x)))-dot(vec3f(c.y,1.-c.y-d.y,d.y),vec3f(dot(l,y),dot(m,y),dot(h,y)));}
fn opaqueZeroGW()->i32{return i32(max(0.,-controls[1].x));}
fn coastRowGW(i:u32,w:vec3f)->f32{return dot(w,vec3f(coastView[i-1u].x,coastView[i].x,coastView[i+1u].x));}
fn seedCornerGW(x:vec2f)->f32{return round(255.*diceLL(x))/255.;}
fn latticeGW(p:vec2f)->f32{let i=floor(p);let a=fract(p);let b=a*a*(3.-2.*a);
return mix(mix(seedCornerGW(i),seedCornerGW(i+vec2f(1,0)),b.x),mix(seedCornerGW(i+vec2f(0,1)),seedCornerGW(i+1.),b.x),b.y);}

fn bedStampGW(i:u32){if i==0u{coastView[cvStampGW]=vec4f(gridB(),0.,18.);}}

fn rememberBedGW(i:u32){let prior=coastView[cvStampGW];
 if prior.w==18.&&all(prior.xy==gridB()){return;}
 let row=i32(i/16u);let lane=i32(i%16u);
 let shift=vec2i(round((gridB()-prior.xy)*12.));
 let full=prior.w!=18.||row+shift.y<0||row+shift.y>=384||abs(shift.x)>=384;
 let start=select(384-shift.x,0,full||shift.x<=0);
 let width=select(abs(shift.x),384,full);
 for(var k=lane;k<width;k+=16){cacheBedCellGW(vec2i(start+k,row));}}
fn cacheBedCellGW(j:vec2i){let p=(vec2f(j)+.5)/12.-16.+gridB();let k=cvBedGW+u32(((j.x+i32(round(gridB().x*12.)))%384+384)%384+384*(((j.y+i32(round(gridB().y*12.)))%384+384)%384));let old=coastView[k];
 if old.w>=1.&&all(abs(old.xy-p)<vec2f(.001)){return;}let ridge=cloudB(p*vec2f(.8,3.)+.48*sin(p*2.));
 coastView[k]=vec4f(p,bed(p),1.+ridge);}
fn cachedBedGW(j:vec2i)->vec2f{let t=j+vec2i(round(gridB()*12.));let a=((t%384)+384)%384;return coastView[cvBedGW+u32(a.x+384*a.y)].zw;}

fn skyB(r:vec3f)->vec3f{
 let sunDir=normalize(vec3f(.187,.068,-1.));let mu=saturate(dot(r,sunDir));
 let altitude=asin(saturate(liftGW(r.y)))*.63661977;
 let az=atan2(r.x+.187*r.z,.187*r.x-r.z+1e-7)*.159154943;
 let uv=vec2f(.5+az,1.-altitude*(1.+.52*(1.-altitude)));
 let cloud=textureSampleLevel(eveningGW,linearSampler,uv,0.).rgb;
 let mist=mix(vec3f(.52,.43,.47),vec3f(1.,.52,.24),pow(mu,6.));
 let haze=1.-smoothstep(0.,.032,altitude);
 let sky=mix(cloud*vec3f(1.14,1.13,1.12),mist,haze*.81);
 let aureole=vec3f(1.,.56,.19)*(.13*pow(mu,23.)+.58*pow(mu,355.)+1.25*pow(mu,4500.));
 let disk=vec3f(5.,4.6,3.)*smoothstep(.999965,.999983,mu);
 return sky+aureole+disk;}

fn groveB(j:i32)->vec3f{
 if j==0{return vec3f(-17.6,17.8,9.4);}
 if j==1{return vec3f(-19.4,18.6,7.6);}
 let g=originalB(j);let tx=round((controls[2].x-g.x)/46.);
 let lineX=g.x+46.*tx;let line=duneLineB(lineX);
 let first=line+g.y-7.7;let tz=max(0.,round((controls[2].y-first)/21.));
 let seed=diceLL(vec2f(f32(j)+5.1*tx,tz));let far=min(1.,abs(tx)+tz);
 let roam=vec2f(diceLL(vec2f(tx*9.1+f32(j),tz+3.))-.5,diceLL(vec2f(tz*4.7-f32(j),tx+11.))-.5)*far;
 return vec3f(lineX+1.35*(seed-.5)+19.*roam.x,first+21.*tz+1.7*(seed-.5)+9.*roam.y,g.z*(.91+.38*seed)*(1.+.55*roam.x*roam.y*4.));}
fn originalB(j:i32)->vec3f{
 let f=f32(j);let a=sin(f*21.);let b=cos(f*3.7);
 if j<12{return array<vec3f,12>(vec3f(-3.25,9.63,8.2),vec3f(-19.,14.,8.),vec3f(-15.,16.,6.),vec3f(-10.,12.,6.7),vec3f(-8.6,13.8,8.6),vec3f(-6.3,16.,4.9),vec3f(-3.9,19.,7.),vec3f(5.,16.,6.7),vec3f(7.3,12.,5.3),vec3f(9.,14.,8.4),vec3f(15.,13.,6.),vec3f(18.,15.,8.7))[j];}
 if j<25{return vec3f((f-18.)*3.85+.61*a,19.+1.5*b,3.2+.83*a);}
 if j<36{return vec3f((f-30.)*3.65+.86*b,13.7+2.*a+1.6*b,1.63+.61*b);}
 let base=select(-8.,7.6,j>40);return vec3f(base+4.4*b,10.6+1.84*a,.57+.29*b);}
fn shadeB(p:vec2f,t:f32)->f32{
 var shade=0.;
 if p.y>10.{
 let canopy=groveShade(vec3f(p.x,bed(p),p.y));
 shade=.71*canopy;
 for(var i=0u;i<46u;i++){
 let g=coastView[cvGroveGW+i];let d=p-g.xy;
 let size=select(g.z*.42,g.z*.039,i<12u);
 shade=max(shade,.84*exp(-dot(d,d)/(size*size)));}}
 if p.y>6.&&p.y<32.{
 for(var k=48u;k<60u;k++){
 let item=coastView[cvAnchorGW+k];let offset=(p-item.xy)/item.z;
 if k<54u{shade=max(shade,.79*(1.-smoothstep(.25,.51,length(offset))));}
 let wide=select(.36,.5,k>=54u);let span=select(.69,.23,k>=54u);
 let shadow=vec2f((offset.x+.17*offset.y)/wide,(offset.y-span*.45)/span);
 shade=max(shade,.72*max(exp(-dot(shadow,shadow)*2.),exp(-dot(offset,offset)*13.)));}}
 let shadeEdge=smoothstep(-1.5,8.,p.y-duneLineB(p.x)+4.*cloudB(p*.48+t*.013));return (1.-min(.88,shade))*(1.-.48*shadeEdge);}

fn fallenGW(under:vec3f,e:vec3f,r:vec3f,l:f32)->vec3f{
 let hit=e+r*l;if hit.z<9.3||l>17.||r.y>-.06{return under;}
 var result=under;var nearL=l;
 for(var j=0;j<2;j++){
 let id=floor((hit.xz-r.xz*f32(j)*.15)*1.64);let seed=diceLL(id+23.);
 let center=(id+.26+.48*vec2f(diceLL(id),diceLL(id-9.)))/1.64;
 let size=(.48+.72*diceLL(id+59.))/1.64;
 if seed<.61||center.y+1.7*sin(.8*center.x)<11.+10.*diceLL(id+75.)||distance(center,hit.xz)>.34{continue;}
 let axis=vec2f(cos(seed*58.),sin(seed*58.));let side=vec2f(-axis.y,axis.x);
 let halfL=.164*size;let width=(.025+.036*diceLL(id+52.))*size;
 let rest=hit.xz-center+vec2f(-.019,.098)*size*.4;let soft=vec2f(dot(rest,axis)/(halfL*1.2),dot(rest,side)/(width*1.7));
 result*=1.-.3*exp(-2.2*dot(soft,soft));
 let base=terrainB(center).x+.006;
 let slope=(terrainB(center+axis*halfL).x-terrainB(center-axis*halfL).x)/2.;
 for(var k=0;k<2;k++){
 let normalXZ=axis*slope/halfL+side*select(-.42,.42,k==1);
 let t=(base-e.y+dot(normalXZ,e.xz-center))/(r.y-dot(normalXZ,r.xz));
 if t<=0.||t>=nearL{continue;}
 let delta=e.xz+r.xz*t-center;let x=dot(delta,axis)/halfL;let y=dot(delta,side)/width*select(-1.,1.,k==1);
 if y<0.||y>1.-abs(x)*.66-x*x*.34{continue;}
 nearL=t;let n=normalize(vec3f(-normalXZ.x,1.,-normalXZ.y));
 result=mix(vec3f(.127,.046,.01),vec3f(.54,.267,.059),diceLL(id-41.))*(.38+.69*max(0.,dot(n,normalize(treeLight)))+.24*exp(-y*12.)+.12*sin(48.*x-11.*y));}}
 return result;}
fn gritB(p:vec2f,l:f32)->vec3f{let a=textureSampleLevel(sandPic,repeatSampler,p*.42,clamp(log2(l*.27),0.,4.)).rgb;return mix(a,textureSampleLevel(sandPic,repeatSampler,p.yx*.14,1.).rgb,.31)*vec3f(1.21,1.19,1.33);}
fn lensB(p:vec2f,amount:f32)->vec3f{
 let uv=(p-gridB()+16.)*24.-.5;let j=vec2i(floor(uv));let f=fract(uv);let base=i32(rippleSlotB(j));let dx=select(1,-767,base%768==767);let dz=select(768,-589056,base>=589056);
 let o=mix(mix(opGetGW(u32(base)),opGetGW(u32(base+dx)),f.x),mix(opGetGW(u32(base+dz)),opGetGW(u32(base+dx+dz)),f.x),f.y);
 let energy=mix(1.,o.z,smoothstep(.8,1.,o.w));
 var resultLens=vec3f(o.xy,energy);
 if amount>.001{
 let lensAt=i32(cvLensGW)+base;let slow=mix(mix(coastView[lensAt],coastView[lensAt+dx],f.x),mix(coastView[lensAt+dz],coastView[lensAt+dx+dz],f.x),f.y);
 resultLens=mix(resultLens,slow.xyz,amount*smoothstep(.8,1.,o.w)*(1.-smoothstep(.04,.11,abs(controls[1].x-slow.w))));}
 return mix(resultLens,vec3f(0.,0.,1.),smoothstep(14.,15.9,distance(vec2f(p.x,p.y),controls[2].xy)));}

fn shortSea(p:vec2f,t:f32,depthR:f32,foot:f32,bend:vec2f)->vec2f{
 if (foot*58.>=2.25||depthR<=.003)&&(foot*9.7>=2.1||depthR<=.22){return vec2f(0.);}
 let gridR=(p-gridB()+16.)*12.-.5;let j=vec2i(floor(gridR));let f=fract(gridR);let x=vec2i(1,0);
 let flow=mix(mix(curGW(idx(j)).xy,curGW(idx(j+x)).xy,f.x),mix(curGW(idx(j+x.yx)).xy,curGW(idx(j+1)).xy,f.x),f.y);
 let flowSpeedGW=length(flow);let deepR=smoothstep(.18,.62,depthR);

 let offshore=smoothstep(.22,.94,depthR);
 let energyR=mix(smoothstep(.035,.42,flowSpeedGW),1.,deepR)*(1.-.94*offshore);
 let dir=(flow+deepR*vec2f(.09,.08))/(.25+flowSpeedGW);
 var slope=vec2f(0.);if foot*58.<2.25 && depthR>.003{

 let base=p+.044*bend-.043*dir;
 let uvR=base*3.7;
 let eddyR=vec2f(foamNoise(uvR),foamNoise(uvR.yx+24.7))-.5;
 let warp=base+.075*eddyR;

 for(var k=0;k<9;k++){
 let m=f32(k);let d=array<vec2f,9>(vec2f(0.333487092,0.942754666),vec2f(0.316077964,-0.948733219),vec2f(-0.505533341,0.862807071),vec2f(0.916803109,0.399339529),vec2f(-0.784315925,-0.620361612),vec2f(0.905090563,-0.425218852),vec2f(-0.990104560,0.140331606),vec2f(0.666869635,0.745174402),vec2f(-0.139543115,0.990215996))[k];let freq=array<f32,9>(63.,102.,78.,117.,58.,91.,135.,149.,109.)[k];
 if freq*foot>=2.25{continue;}
 let packet=foamNoise(base*(3.1+.47*m)+vec2f(m*17.,m*9.));
 let ph=freq*dot(warp,d)-sqrt(freq*(9.81+.000074*freq*freq))*t+m*1.59+4.7*(packet-.5);
 let amp=energyR*mix(smoothstep(.0,.44,dot(dir,d)),1.,deepR)*(.024+.061*max(0.,dot(dir,d))+.013*min(1.,flowSpeedGW))*(.13+1.29*smoothstep(.28,.73,packet))*(1.-smoothstep(.75,2.25,freq*foot))*smoothstep(.003,.043,depthR);
 slope+=d*(amp*cos(ph)/(1.-.55*sin(ph)));}}
 if offshore>.001 && foot*9.7<2.1{
  let reach=p+.035*bend-.021*dir;
  let group=vec2f(foamNoise(reach*.68+t*vec2f(-.09,-.29)),foamNoise(reach.yx*.91+t*vec2f(-.24,.13)))-.5;
  let fetch=reach+.158*group+.42*(vec2f(foamNoise(reach*.29+3.1),foamNoise(reach.yx*.33+17.))-.5);
  let heading=normalize(vec2f(.31,.95)+.42*dir);
  for(var k=0;k<7;k++){
   let d=array<vec2f,7>(vec2f(0.237702626,0.971337975),vec2f(-0.548023937,0.836462650),vec2f(0.908633496,0.417594504),vec2f(-0.928368967,0.371659872),vec2f(0.605186406,0.796083799),vec2f(-0.109778301,0.993956098),vec2f(0.994043202,-0.108986752))[k];
   let freq=array<f32,7>(9.7,14.3,18.7,12.6,25.3,33.1,23.7)[k];
   if freq*foot>=2.1{continue;}
   let moving=fetch-.5*sqrt(9.81/freq)*t*d;
   let envelope=foamNoise(vec2f(dot(moving,vec2f(-d.y,d.x))*(.17*freq),dot(moving,d)*(.06*freq))+11.93*f32(k));
   let phase=freq*dot(fetch,d)-sqrt(9.81*freq)*t+2.51*f32(k)+7.*(envelope-.5)+4.*group.x*d.y-4.*group.y*d.x;
   let amplitude=offshore*(.017+.031*max(0.,dot(d,heading)))*(.08+1.44*envelope)*(1.-smoothstep(.74,2.1,freq*foot));
   slope+=d*(amplitude*cos(phase)/(1.-.45*sin(phase)));
  }
 }
 return slope;}
fn seabedLux(j:vec2i)->f32{
 let a=clamp(j,vec2i(0),vec2i(767));return coastView[cvShadeGW+idx(a/2)][u32((a.x%2)+2*(a.y%2))];}
fn sandSun(p:vec2f)->f32{
 let uv=(p-gridB()+16.)*24.-.5;let j=vec2i(floor(uv));let f=fract(uv);let x=vec2i(1,0);
 let v=mix(mix(seabedLux(j),seabedLux(j+x),f.x),mix(seabedLux(j+x.yx),seabedLux(j+1),f.x),f.y);
 return mix(1.,v,1.-smoothstep(11.,14.,distance(p,controls[2].xy)));}
fn lagoonMarchGW(ambient:vec3f,beams:vec3f,absorb:vec3f,shaft:f32,ratio:f32,steps:i32)->mat2x3f{
 var passed=vec3f(1.);var gathered=vec3f(0.);var beam=shaft;
 for(var k=0;k<steps;k++){gathered+=passed*(ambient+beams*beam);passed*=absorb;beam*=ratio;}
 return mat2x3f(gathered,passed);}
fn lagoonLight(q:vec3f,r:vec3f,n:vec3f,depthW:f32,l:f32,t:f32,foam:f32,roller:f32,eye:vec3f,floorY:f32)->vec3f{
let ray=refract(r,n,.751);let down=max(.29,-ray.y);var len=min(4.,depthW/down);
if l<18.{let bedY=terrainB(q.xz+ray.xz*len).x;len=mix(clamp((q.y-bedY)/down,len*.4,len*1.6),len,smoothstep(13.,18.,l));}
let tintSea=mix(vec3f(.008,.29,.263),vec3f(.004,.056,.133),smoothstep(.29,2.,depthW));
let grid=(q.xz-gridB()+16.)*12.-.5;let ij=vec2i(floor(grid));let frac=fract(grid);
var grains=0.;if distance(q.xz,controls[2].xy)<15.{grains=mix(mix(sediment[sandSlotGW(idx(ij))].x,sediment[sandSlotGW(idx(ij+vec2i(1,0)))].x,frac.x),mix(sediment[sandSlotGW(idx(ij+vec2i(0,1)))].x,sediment[sandSlotGW(idx(ij+1))].x,frac.x),frac.y);}
let silt=smoothstep(.002,.055,grains/max(.03,depthW))*(1.-smoothstep(13.,15.,distance(q.xz,controls[2].xy)));
let sigma=vec3f(3.9,1.72,1.52)+vec3f(foam*1.8)+silt*vec3f(1.4,2.1,3.3);
let steps=select(2,5,l<17.);let ds=len/f32(steps);let absorb=exp(-sigma*ds);
let back=.58*smoothstep(.36,.99,-r.z)*smoothstep(.08,.68,depthW)*roller;

let fallGW=-max(0.,-ray.y)*2.25*ds;
let tintGW=vec3f(.42,.32,.16);
let ambientGW=(1.-absorb)*mix(.58*tintSea,.64*tintGW,silt*.62);
let beamsGW=(1.-absorb)*mix(.55*tintSea+vec3f(.055,.35,.215)*back+vec3f(.17,.23,.21)*foam,.44*tintGW,silt*.62);
let marchedGW=lagoonMarchGW(ambientGW,beamsGW,absorb,.96*exp(.5*fallGW),exp(fallGW),steps);
let scatter=marchedGW[0];let throughput=marchedGW[1];

if throughput.z<.0005 && len>3.9{return scatter;}
let descent=max(.12,-r.y);var floorPt=q.xz;
if l<16.&&r.y< -.12{
 var travel=(eye.y-floorY)/descent;
 for(var k=0;k<3+opaqueZeroGW();k++){
 let pt=eye.xz+r.xz*travel;
 travel=mix(travel,(eye.y-terrainB(pt).x)/descent,.78);}
 floorPt=eye.xz+r.xz*travel;}
let locked=smoothstep(.12,.32,-r.y)*(1.-smoothstep(11.,16.,l));
floorPt=mix(q.xz+ray.xz*len,floorPt,locked);
var focus=1.;if locked>0. && roller<1. && distance(floorPt,controls[2].xy)<14.{focus=mix(1.,sandSun(floorPt),.67*locked);}
focus=mix(focus,1.,roller);
let bottom=gritB(floorPt,l)*vec3f(.54,.67,.73)*(1.+(focus-1.)*.97*(1.-.82*silt)*(1.-.82*foam));
let glow=vec3f(.105,.14,.10)*max(0.,focus-1.)*exp(-len*1.8)*(1.-.85*foam)*(1.-.7*silt)*smoothstep(.025,.12,depthW);
return scatter+throughput*bottom+glow;}
fn foamHeadGW(point:vec2f)->f32{
 let grid=(raggedGW(point)-gridB()+16.)*12.-.5;
 let i=vec2i(floor(grid));let w=fract(grid);let a=vec2i(1,0);
 return mix(mix(coastView[cvSurfGW+idx(i)].x,coastView[cvSurfGW+idx(i+a)].x,w.x),mix(coastView[cvSurfGW+idx(i+a.yx)].x,coastView[cvSurfGW+idx(i+1)].x,w.x),w.y);}
fn washClassGW(c:vec2i)->vec4f{let k=vec2u(clamp(c,vec2i(0),vec2i(383)))/8u;return coastView[cvWashGW+k.x+48u*k.y];}
fn gasB(p:vec2f)->vec4f{return gasEdgeGW(p,coastBlendB(p));}
fn gasEdgeGW(p:vec2f,edge:f32)->vec4f{
 let u=(p-gridB()+16.)*12.-.5;let c=vec2i(floor(u));let f=fract(u);
 if washClassGW(c).w<2.{return vec4f(0.);}return gasKnownGW(p,edge);}
fn raggedGW(p:vec2f)->vec2f{return p+.03*vec2f(sin(p.y*2.3+1.6*sin(p.x*1.1))+.4*sin(p.x*3.9+p.y*2.7),sin(p.x*2.0+1.7*sin(p.y*1.3))+.4*sin(p.y*3.5-p.x*2.6));}
fn strataB(q:vec3f,cut:f32)->vec3f{
 if cut<=.015{return vec3f(1.);}
 let warp=cut+.045*(foamNoise(q.xz*2.3)-.5)+.016*(foamNoise(q.xz*11.)-.5);
 var layer=mix(vec3f(1.),vec3f(.84,.8,.76),smoothstep(.015,.04,warp));
 let grain=foamNoise(q.xz*47.+q.y*53.);
 let lamina=warp+.011*sin(warp*71.)+.007*sin(warp*163.+2.);
 let dark=smoothstep(.45,.95,.5+.3*sin(lamina*137.)+.2*sin(lamina*89.+1.7))*smoothstep(.3,.7,foamNoise(q.xz*5.3+warp*19.)+.25*(grain-.5));
 layer*=mix(vec3f(1.),vec3f(.68,.64,.63),dark*(1.-smoothstep(.28,.34,warp))*smoothstep(.04,.06,warp));
 layer*=.94+.12*grain;
 let shells=smoothstep(.13,.15,warp)*(1.-smoothstep(.21,.23,warp));
 if shells>0.{let fleck=smoothstep(.66,.8,foamNoise(q.xz*61.+q.y*37.));layer*=1.+shells*(fleck*vec3f(.72,.68,.6)-.04);}
 let packed=smoothstep(.29,.35,warp);
 if packed>0.{layer=mix(layer,vec3f(.66,.47,.32)*(.82+.36*foamNoise(q.xz*14.+q.y*9.)),packed);}
 return layer;}
fn gasSmoothGW(p:vec2f,edge:f32)->vec4f{
 let u=(raggedGW(p)-gridB()+16.)*12.-.5;let c=vec2i(floor(u+.5));let d=u-vec2f(c);
 let lo=.5*(.5-d)*(.5-d);let hi=.5*(.5+d)*(.5+d);let mid=1.-lo-hi;var sum=vec4f(0.);
 for(var y=-1;y<=1;y++){let across=select(select(mid.y,hi.y,y==1),lo.y,y==-1);
  sum+=across*(lo.x*foamNowGW(idx(c+vec2i(-1,y)))+mid.x*foamNowGW(idx(c+vec2i(0,y)))+hi.x*foamNowGW(idx(c+vec2i(1,y))));}
 return sum*(1.-edge);}
fn gasKnownGW(p:vec2f,edge:f32)->vec4f{
 let u=(raggedGW(p)-gridB()+16.)*12.-.5;let c=vec2i(floor(u));let f=fract(u);
 return mix(mix(foamNowGW(idx(c)),foamNowGW(idx(c+vec2i(1,0))),f.x),mix(foamNowGW(idx(c+vec2i(0,1))),foamNowGW(idx(c+1)),f.x),f.y)*(1.-edge);}

fn filmB(uv:vec2f,height:f32,fill:f32,change:f32,pressure:f32,ageB:f32,px:f32)->vec4f{

 let speedPop=2.*max(.5,controls[4].x);
 let activity=max(pressure,smoothstep(.008,.24,abs(change)));
 let corner=vec2i(floor(uv));var result=vec4f(0.);
 let maxLipGW=1.13*(.31+.047*pressure)+.176*activity+.096+px*.36;
 let limitSqGW=min(1.42,maxLipGW*maxLipGW);let inversePop=1./(1.+1.6*pressure);
 for(var k=0;k<8;k++){
 let level=floor(height)+f32(k>>2);
 let dz=height-level;
 let tile=vec2f(corner+vec2i(k&1,(k>>1)&1));
 let id=tile+level*vec2f(31.,57.);
 if max(abs(dz),max(abs(uv.x-tile.x),abs(uv.y-tile.y)))>=1.{continue;}

 let deltaGW=max(abs(vec3f(uv-tile,dz))-vec3f(.49,.49,.47),vec3f(0.));
 if dot(deltaGW,deltaGW)>limitSqGW+.0002{continue;}
 let keyGW=bitcast<vec3u>(vec3i(vec3f(tile,level)));
 let traitsB=sprayRand(keyGW+vec3u(931u,53u,8741u));
 let siteB=traitsB.z;
 let keepB=smoothstep(.09,.24,siteB+.57*pressure);if keepB<=0.{continue;}

 let support=1.-smoothstep(.74,1.,max(abs(dz),max(abs(uv.x-tile.x),abs(uv.y-tile.y))));
 let scatter=sprayRand(keyGW+vec3u(713u,159u,937u));let seed=scatter.z;
 let center=tile+.98*(scatter.xy-.5);
 let dh=dz-.94*(traitsB.y-.5);
 if support==0.{continue;}let d=uv-center;let distSq=dot(d,d)+dh*dh;if distSq>limitSqGW{continue;}
 let gp=center*.29;var group=0.;if all(gp>vec2f(-255.,-191.))&&all(gp<vec2f(766.,318.)){group=latticeGW(gp);}else{group=foamNoise(gp);}

 let threshold=.026+.48*traitsB.x+.17*group;

 let breathB=sin(ageB*2.+6.2831853*seed);
 let margin=fill-threshold+.115*pressure*breathB;
 let crowd=.13+.24*diceLL(id-43.);

 let travel=speedPop*select(-margin,margin-crowd,change>0.)*inversePop;

 let intact=smoothstep(-.045,.042,margin*speedPop)*(1.-smoothstep(-.022,.035,(margin-crowd)*speedPop));
 let phase=smoothstep(-.031,.205,travel);
 let pop=activity*smoothstep(-.036,-.004,travel)*(1.-smoothstep(.04,.205,travel));
 let radius=(.12+.19*seed+.047*pressure)*mix(.68,1.,max(intact,pop));
 let lip=1.13*radius+.176*phase*activity;
 let radiusBoundGW=lip+.096+px*.36;
 if (intact==0. && pop==0.)||distSq>radiusBoundGW*radiusBoundGW{continue;}
 let dist=sqrt(distSq);let rim=(1.-smoothstep(.016,.096+px*.36,abs(dist-lip)))/(1.+px*2.);
 let inside=1.-smoothstep(lip-.091,lip+.012,dist);
 let glint=saturate(.46-dot(d,vec2f(1.4,1.9)));
 let flash=pop*(1.-smoothstep(.002,.045,travel));
 result=max(result,support*keepB*vec4f(inside*intact,rim*(.56*intact+pop)*(.5+glint),flash*rim*(.42+glint),inside*pop));}
 return result;}
fn filmGradB(site:vec2f,d:vec2f,clockB:f32)->f32{
 let angleB=6.2831853*diceLL(site)+clockB*select(-1.,1.,diceLL(site+41.)>.5);
 return dot(d,vec2f(cos(angleB),sin(angleB)));}
fn evolvingB(uv:vec2f,clockB:f32)->f32{
 let site=floor(uv);let d=fract(uv);let k=d*d*d*(d*(d*6.-15.)+10.);let x=vec2f(1.,0.);
 return .5+.78*mix(mix(filmGradB(site,d,clockB),filmGradB(site+x,d-x,clockB),k.x),mix(filmGradB(site+x.yx,d-x.yx,clockB),filmGradB(site+1.,d-1.,clockB),k.x),k.y);}

fn poreFieldB(m:vec3f,turn:vec2f)->f32{
 let v=m-2.*dot(m,vec3f(.36,.48,.8))*vec3f(.36,.48,.8);
 var sum=0.;var variance=.012;
 for(var side=0;side<2;side++){
 let off=.5*f32(side);let base=floor(v-off);
 for(var k=0;k<8;k++){
 let cell=base+vec3f(f32(k&1),f32((k>>1)&1),f32(k>>2));

 let extent=abs(v-(cell+off));let farAxis=max(extent.x,max(extent.y,extent.z));
 let closestGW=max(extent-.225,vec3f(0.));
 if farAxis>=1.||dot(closestGW,closestGW)>=.93458{continue;}
 let key=bitcast<vec3u>(vec3i(cell)*2+vec3i(side));
 let n=sprayRand(key+vec3u(371u,827u,3321u));
 let delta=v-(cell+off+.45*(n-.5));
 let rrGW=dot(delta,delta);if rrGW>=.93458{continue;}
 let weight=sprayRand(key+vec3u(411u,29u,9173u));
 let w=max(0.,1.-rrGW*(1.07+.45*weight.z));

 let lobe=w*w*w*(1.-smoothstep(.82,1.,farAxis));
 let signal=dot(weight.xy-.5,turn);
 sum+=lobe*signal;variance+=lobe*lobe;}}
 return sum*inverseSqrt(variance);}

fn poreSliceGW(uv:vec2f,z:f32)->vec2f{
 let tile=vec2f(z-12.*floor(z/12.),floor(z/12.));
 return textureSampleLevel(poreBasisGW,linearSampler,(tile*121.+uv+.5)/vec2f(1452.,1210.),0.).rg;}
fn finePoreGW(m:vec3f,turn:vec2f)->f32{
 return poreAtGW(poreProjectGW(m),turn);}
fn poreProjectGW(m:vec3f)->vec3f{return m-2.*dot(m,vec3f(.36,.48,.8))*vec3f(.36,.48,.8);}

fn porePairGW(center:vec3f,delta:vec3f,turn:vec2f)->vec2f{
 let a=fract((center+delta)/15.)*120.;let b=fract((center-delta)/15.)*120.;
 let z=floor(a.z);let w=floor(b.z);let next=select(z+1.,0.,z>=119.);
 let lo=poreSliceGW(a.xy,z);let hi=poreSliceGW(a.xy,next);
 let lb=poreSliceGW(b.xy,w);let hb=poreSliceGW(b.xy,select(w+1.,0.,w>=119.));
 let sa=mix(lo,hi,fract(a.z));let sb=mix(lb,hb,fract(b.z));
 return vec2f(dot(sa-128./255.,turn),dot(sb-128./255.,turn))*1.69;}
fn poreAtGW(v:vec3f,turn:vec2f)->f32{
 let uv=fract(v/15.)*120.;let z=floor(uv.z);
 let basis=mix(poreSliceGW(uv.xy,z),poreSliceGW(uv.xy,select(z+1.,0.,z>=119.)),fract(uv.z));
 return dot(basis-128./255.,turn)*1.69;}
fn raftSupportGW(d:vec2f)->f32{
 let x=abs(d);let v=max(vec2f(0.),1.5-x);
 let k=select(.5*v*v,.75-x*x,x<vec2f(.5));return k.x*k.y;}

fn islandJumpGW(raw:f32,base:f32,strength:f32)->f32{
 let d=raw-base;
 let rare=smoothstep(.055,.21,abs(d));
 let jump=rare*d*(.095/(.095+abs(d)));
 return mix(raw,base+jump,strength);}
fn steadyIslandsGW(point:vec2f,raw:f32,firstDrift:vec2f,firstValue:f32)->f32{
 if controls[8].w==0.{return raw;}
 let p=(point-gridB()+16.)*12.-.5;let c=vec2i(floor(p+.5));
 if any(c<vec2i(1))||any(c>vec2i(382)){return raw;}
 var sum=0.;var total=0.;
 var lastDrift=firstDrift;var lastValue=firstValue;
 for(var i=0;i<9;i++){
 let j=c+vec2i(i%3-1,i/3-1);let a=coastView[cvSurfGW+idx(j)];if a.w<.5{continue;}
 let w=raftSupportGW(p-vec2f(j));if w<.0001{continue;}
 if any(a.yz!=lastDrift){lastDrift=a.yz;if all(a.yz==firstDrift){lastValue=firstValue;}else{lastValue=raftIslandsB(point-a.yz)-.5;}}
 sum+=w*lastValue;total+=w;}
 return islandJumpGW(raw,.5+sum/max(.0001,total),controls[8].w*smoothstep(.0,.22,total));}
var<storage,read> raftBakeGW:array<f32>;
fn raftLookupGW(q:vec2f)->f32{
 let s=fract((q-vec2f(-12.,-18.))/24.)*384.-.5;
 let base=floor(s);let f=s-base;
 let a=vec2u((vec2i(base)+vec2i(384))%vec2i(384));let b=(a+vec2u(1u))%vec2u(384u);
 return mix(mix(raftBakeGW[a.x+384u*a.y],raftBakeGW[b.x+384u*a.y],f.x),mix(raftBakeGW[a.x+384u*b.y],raftBakeGW[b.x+384u*b.y],f.x),f.y);}
fn raftIslandsB(q:vec2f)->f32{if tierGW()>0u{return raftLookupGW(q);}return raftBandsGW(q,0.);}
fn raftBandsGW(q:vec2f,strength:f32)->f32{
 let a=vec2f(.941*q.x+.337*q.y,.941*q.y-.337*q.x);
 let b=vec2f(.492*q.x-.871*q.y,.492*q.y+.871*q.x);
 let wide=poreFieldB(vec3f(a*2.17,14.29),vec2f(.6,.8));
 let close=poreFieldB(vec3f(b*5.91,-4.31),vec2f(.8,-.6));
 return .5+mix(.44,.83,strength)*wide+mix(.79,.42,strength)*close;}

struct SheetSampleB{motion:vec3f,broad:f32,boil:f32,slots:array<vec3f,9>,gain:f32, countGW:i32}
fn boilAtB(p:vec2f)->vec3f{
 if any(p<vec2f(0.))||any(p>vec2f(383.)){return vec3f(0.);}
 let c=vec2i(floor(p));let f=fract(p);let e=vec2i(1,0);
 return mix(mix(coastView[cvBoilGW+idx(c)].xyw,coastView[cvBoilGW+idx(c+e)].xyw,f.x),mix(coastView[cvBoilGW+idx(c+e.yx)].xyw,coastView[cvBoilGW+idx(c+1)].xyw,f.x),f.y);}
fn sheetSampleB(point:vec2f)->SheetSampleB{
 let p=(point-gridB()+16.)*12.-.5;let c=vec2i(floor(p+.5));
 var s:SheetSampleB;
 let classGW=washClassGW(c);
 if classGW.z==0.{let stateGW=boilAtB(p);s.countGW=1;s.slots[0].z=1.;s.slots[0]=vec3f(vec2f(0.),s.slots[0].z);s.motion=vec3f(0.,0.,controls[1].x*1.8*controls[5].y+stateGW.x);s.broad=stateGW.z;s.boil=stateGW.y*saturate((controls[6].x-1.)*.65);s.gain=1.;return s;}
 var total=0.;var power=0.;var mean=vec2f(0.);

 for(var k=0;k<9;k++){
 let j=c+vec2i(k%3-1,k/3-1);let a=coastView[cvSurfGW+idx(j)];if a.w<=.5{continue;}
 let code=u32(max(0.,a.w-1.));
 let sub=vec2f(f32(code&1023u),f32(code>>10u))/1023.-.5;
 let d=p-vec2f(j)-sub;let r2=dot(d,d);
 let kernel=max(0.,1.-r2);
 let w=kernel*kernel*(1.+.46*r2);
 if w>0.{s.slots[s.countGW]=vec3f(a.yz,s.slots[s.countGW].z);s.slots[s.countGW].z=w;s.countGW++;total+=w;}}

 var tol=.0014+.006*clamp(controls[5].z,0.,1.);var singleRadiusGW=.16*tol;

 if classGW.z==1.&&total>.00001{s.countGW=1;s.slots[0]=vec3f(classGW.xy,s.slots[0].z);s.slots[0].z=1.;total=1.;}
 if s.countGW>1{let axis=vec2i(1,0);let flow=curGW(idx(c)).xy;let delta=curGW(idx(c+axis)).xy-curGW(idx(c-axis)).xy;let crossFlow=curGW(idx(c+axis.yx)).xy-curGW(idx(c-axis.yx)).xy;
 let coherence=1.-smoothstep(.0001,.026,dot(delta,delta)+dot(crossFlow,crossFlow));let settled=1.-smoothstep(.001,.04,dot(flow,flow));tol+=coherence*mix(.00085,.00165,settled);singleRadiusGW=.16*tol+coherence*mix(.00065,.0012,settled);}
 let boiling=boilAtB(p);
 let clockB=controls[1].x*1.8*controls[5].y+boiling.x;
 if s.countGW==1&&total>.00001{s.slots[0].z=1.;s.motion=vec3f(s.slots[0].xy,clockB);s.boil=boiling.y*saturate((controls[6].x-1.)*.65);s.broad=boiling.z;s.gain=1.;return s;}
 if total>.00001&&s.countGW>1{var center=vec2f(0.);var spread=0.;
 for(var k=0;k<s.countGW;k++){let d=s.slots[k].xy-s.slots[0].xy;spread=max(spread,dot(d,d));center+=s.slots[k].xy*s.slots[k].z;}
 if spread<singleRadiusGW*singleRadiusGW{s.slots[0]=vec3f(center/total,s.slots[0].z);s.slots[0].z=1.;s.countGW=1;s.motion=vec3f(s.slots[0].xy,clockB);s.broad=boiling.z;s.boil=boiling.y*saturate((controls[6].x-1.)*.65);s.gain=1.;return s;}}

 for(var i=0;i<s.countGW;i++){
  if s.slots[i].z<=0.{continue;}
  for(var j=i+1;j<s.countGW;j++){
   if s.slots[j].z<=0.{continue;}
   let offset=s.slots[i].xy-s.slots[j].xy;let norm=dot(offset,offset);
   if norm<tol*tol{let dist=sqrt(norm);
    let q=s.slots[j].z*(1.-smoothstep(max(singleRadiusGW,.33*tol),tol,dist));
    s.slots[i]=vec3f(mix(s.slots[i].xy,s.slots[j].xy,q/(q+s.slots[i].z)),s.slots[i].z);s.slots[i].z+=q;s.slots[j].z-=q;}}

  power+=s.slots[i].z*s.slots[i].z;}
 if total<.00001{s.countGW=1;s.slots[0]=vec3f(vec2f(0.),s.slots[0].z);s.slots[0].z=1.;total=1.;power=1.;}
 var used=0;for(var i=0;i<s.countGW;i++){let amount=s.slots[i].z/total;if amount<=0.{continue;}s.slots[used]=vec3f(s.slots[i].xy,s.slots[used].z);s.slots[used].z=amount;used++;}s.countGW=used;
 s.motion=vec3f(0.,0.,clockB);s.broad=boiling.z;s.boil=boiling.y*saturate((controls[6].x-1.)*.65);
 s.gain=min(1.58,total*inverseSqrt(max(.00000001,power)));return s;}

fn sprayBits(v:vec3u)->vec3u{
 var h=v*1664525u+1013904223u;
 h.x+=h.y*h.z;h.y+=h.z*h.x;h.z+=h.x*h.y;
 h=h^(h>>vec3u(16u));
 h.x+=h.y*h.z;h.y+=h.z*h.x;h.z+=h.x*h.y;return h;}
fn sprayRand(v:vec3u)->vec3f{return vec3f(sprayBits(v)>>vec3u(8u))/16777216.;}

fn jetColumnGW(v:vec3f)->vec4f{
 let u=(v.xz-gridB()+vec2f(16.,13.))*6.-.5;
 if any(u<vec2f(0.))||any(u>=vec2f(191.,107.)){return vec4f(0.,-2.,0.,0.);}
 let i=vec2u(u);let id=i.x+192u*i.y;let f=fract(u);
 let a=shGetGW(id);let b=shGetGW(id+1u);let c=shGetGW(id+192u);let d=shGetGW(id+193u);
 let blend=mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
 return blend;}

fn waterGapB(v:vec3f)->f32{return v.y-highB(v.xz);}

fn tileOutsideGW(p:vec2f,d:vec2f)->bool{let delta=p-gridB();return any((abs(delta)>=vec2f(15.75))&(delta*d>=vec2f(0.)));}
fn poseSigGW()->vec2f{
 let eyeAndRoute=vec4f(eyeB(),controls[10].x);
 return fract(vec2f(dot(eyeAndRoute,vec4f(17.31,29.77,11.13,53.7)),dot(controls[9],vec4f(41.3,23.9,31.7,19.1))+controls[0].w*7.77));}
fn clearAboveGW(uv:vec2f,d:f32)->bool{let v=eyeB()+viewRay(uv)*d;return v.y-highB(v.xz)>.1+.008*d;}
fn coarseSeaGW(p:Pixel)->vec4f{
 if controls[10].z>.5||tierGW()==0u||coastView[cvEyeGW].w<0.{return vec4f(0.);}
 let e=eyeB();let r=viewRay(p.uv);var l=.04;var safe=.04;
 for(var i=0;i<48;i++){
  let v=alongGW(e,r,l);let h=v.y-highB(v.xz);
  if h<.18+.02*l{break;}
  safe=l;
  if l>40.||(r.y>0.&&v.y>8.){safe=40.;break;}
  l+=max(.08+.02*l,h*.5);}
 return vec4f(safe,0.,0.,1.);}
fn keepSeaGW(p:Pixel)->vec4f{
 let extent=vec2i(textureDimensions(hitMapGW));
 let at=clamp(vec2i(p.uv*vec2f(extent)),vec2i(0),extent-vec2i(1));
 return vec4f(textureLoad(hitMapGW,at,0).x,poseSigGW(),1.);}
fn seedSeaGW(p:Pixel)->f32{
 if coastView[cvEyeGW].w<0.{return .04;}
 var start=.04;
 let coarseExtent=vec2i(textureDimensions(coarseRayGW));
 if coarseExtent.x>1{
  let at=vec2i(p.uv*vec2f(coarseExtent));var safe=1000.;
  for(var k=0;k<9;k++){safe=min(safe,textureLoad(coarseRayGW,clamp(at+vec2i(k%3-1,k/3-1),vec2i(0),coarseExtent-vec2i(1)),0).x);}
  start=max(start,.8*safe-.25);}
 let pastExtent=vec2i(textureDimensions(pastSeaGW));
 if pastExtent.x>1{
  let at=vec2i(p.uv*vec2f(pastExtent));let pose=poseSigGW();var closest=1000.;
  for(var k=0;k<9;k++){
   let kept=textureLoad(pastSeaGW,clamp(at+vec2i(k%3-1,k/3-1),vec2i(0),pastExtent-vec2i(1)),0);
   if kept.w<.5||kept.x<0.||any(abs(kept.yz-pose)>vec2f(.002)){closest=0.;break;}
   closest=min(closest,kept.x);}
  start=max(start,.85*closest-.3);}
 if start>.04&&!clearAboveGW(p.uv,start){start=.04;}
 return start;}
fn traceSeaGW(p:Pixel)->vec4f{
 if controls[10].z>.5{return vec4f(0.);}
 var start=.04;if tierGW()>0u{start=seedSeaGW(p);}
 return seaMarchGW(p.uv,start);}
fn plantNearGW(at:vec2i,extent:vec2i)->bool{let w=textureSampleLevel(groveView,nearestSampler,(vec2f(at)+.5)/vec2f(extent),0.).w;return w>.01&&w<160.;}
fn seaHitGW(uv:vec2f)->vec2f{
 let extent=vec2i(textureDimensions(hitMapGW));
 if tierGW()==0u||all(vec2f(extent)==camera.resolution){return textureLoad(hitMapGW,vec2i(uv*vec2f(extent)),0).xy;}
 let texel=uv*vec2f(extent)-.5;let base=vec2i(floor(texel));let f=fract(texel);let top=extent-vec2i(1);
 let atA=clamp(base,vec2i(0),top);let atB=clamp(base+vec2i(1,0),vec2i(0),top);let atC=clamp(base+vec2i(0,1),vec2i(0),top);let atD=clamp(base+vec2i(1),vec2i(0),top);
 let a=textureLoad(hitMapGW,atA,0).xy;let b=textureLoad(hitMapGW,atB,0).xy;let c=textureLoad(hitMapGW,atC,0).xy;let d=textureLoad(hitMapGW,atD,0).xy;
 let depth=vec4f(a.x,b.x,c.x,d.x);let mask=vec4f(a.y,b.y,c.y,d.y);
 let ownPlant=textureSampleLevel(groveView,nearestSampler,uv,0.).w;
 if all(depth<vec4f(0.)){
  if ownPlant>.01&&ownPlant<160.{return a;}
  if plantNearGW(atA,extent)||plantNearGW(atB,extent)||plantNearGW(atC,extent)||plantNearGW(atD,extent){return seaMarchGW(uv,.04).xy;}
  return a;}
 let low=min(min(depth.x,depth.y),min(depth.z,depth.w));let high=max(max(depth.x,depth.y),max(depth.z,depth.w));
 let sameKind=low>=0.&&(all(mask<=vec4f(-8.))||all(mask>vec4f(-8.)));
 if sameKind&&high-low<=.04+.02*low+.002*low*low{
  let w=vec4f((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y);
  return vec2f(1./dot(w,vec4f(1.)/max(depth,vec4f(.001))),dot(w,mask));}
 if ownPlant>.01&&ownPlant<min(low,160.){return a;}
 var start=.04;
 if low>=0.{let seed=.8*low-.25;if seed>.04&&clearAboveGW(uv,seed){start=seed;}}
 return seaMarchGW(uv,start).xy;}
fn seaMarchGW(uv:vec2f,start:f32)->vec4f{
let e=eyeB();let r=viewRay(uv);let t=controls[1].x;var l=start;var last=select(0.,start-.05,start>.04);var hit=false;
 let tierNowGW=tierGW();
 let budgetGW=select(424,select(300,220,tierNowGW>1u),tierNowGW>0u);
 let swellCeilingB=1.44+1.82*clamp(controls[6].w-1.,0.,1.2);
 let submergedGW=coastView[cvEyeGW].w<0.;let raySignGW=select(1.,-1.,submergedGW);
 let rayInvGW=1./max(vec2f(.000001),abs(r.xz));let raySideGW=sign(r.xz);
 let localEyeGW=e.xz-gridB()+16.;
 let tileBiasGW=.5+.5*raySideGW;
 let stepDownGWInv=1./max(.0001,-r.y);let stepUpGWInv=1./max(.0001,r.y);

 if controls[10].x==0.&&!submergedGW&&e.z< -16.&&e.y>swellCeilingB+.34{
 let pixelSpanGW=camera.resolution;let angularPadGW=length(8.32*vec2f(controls[0].w,1.)/pixelSpanGW);
 if r.z< -angularPadGW&&r.y>angularPadGW{return vec4f(-1.,0.,1.,0.);}}
 let outerSizeGW=clamp(controls[6].w,1.,2.2);
 let tideOffGW=.25*cos(t*(6.2831853/96.))-.055;
 let spreadOffGW=max(.98,.98+.25*floor(controls[7].y/256.)*.01);
 let maxOffGW=tideOffGW+.425*outerSizeGW*(2.18*spreadOffGW*.737+.165-.398)+.052;
 let minOffGW=tideOffGW-.425*outerSizeGW*.398-.052;
 let plantLimit=textureSampleLevel(groveView,nearestSampler,uv,0.).w;
 var roofGW=1000.;if tierNowGW>0u&&!submergedGW{roofGW=max(max(coastView[(cvBayGW+5u)].x,coastView[(cvBayGW+6u)].x),max(coastView[(cvBayGW+9u)].x,coastView[(cvBayGW+10u)].x));}
 var crossingHeightGW=0.;var below=0.;var priorGap=0.;var priorY=e.y+r.y*last;

 for(var i=0;i<424;i++){
 if i>=budgetGW{break;}
 var growGW=1.;if tierNowGW>0u{growGW=1.+.2*f32(tierNowGW)*smoothstep(8.,60.,l)+2.*smoothstep(.6,1.,f32(i)/f32(budgetGW));if submergedGW{growGW*=1.6;}}
 if plantLimit>.01&&plantLimit<160.&&l>plantLimit+.001{break;}let v=alongGW(e,r,l);let deep=(v.z< -16.&&l>16.)||(l>36.&&v.z<1.);
 if deep&&v.z< -29.65&&r.z<=0.&&tileOutsideGW(v.xz,r.xz){
 let safeGapGW=select(v.y-maxOffGW,minOffGW-v.y,submergedGW);
 if safeGapGW>0.{let toward=-raySignGW*r.y;if toward<=0.{break;}
 let hopGW=safeGapGW/toward;if hopGW>4.5{priorGap=safeGapGW;priorY=v.y;last=l;l+=hopGW;if l>320.{break;}continue;}}}
 if deep&&v.y>swellCeilingB&&v.z< -16.&&r.z<=0.&&!submergedGW{
 if r.y>=0.{break;}
 let farClear=(v.y-swellCeilingB)*stepDownGWInv;
 if farClear>4.5{last=l;priorGap=v.y-swellCeilingB;priorY=v.y;l+=farClear;if l>320.{break;}continue;}}
 if deep&&v.y>swellCeilingB&&r.y>=0.&&v.z< -16.{break;}

 let tileUV=localEyeGW+r.xz*l;var clearTileGW=false;
 if !deep&&!submergedGW&&all(tileUV>=vec2f(5.))&&all(tileUV<vec2f(27.)){
  if all(tileUV>=vec2f(8.))&&all(tileUV<vec2f(24.)){
 if v.y>roofGW+.34{let leave=select(tileUV-vec2f(8.),vec2f(24.)-tileUV,raySideGW>vec2f(0.))*rayInvGW;let jump=min(min(leave.x,leave.y)+.00002,(v.y-roofGW-.335)*stepDownGWInv);if jump>.011{priorGap=v.y-roofGW;priorY=v.y;last=l;l+=jump;continue;}}
 let bay=vec2u(tileUV*.125);let cap=coastView[cvBayGW+bay.x+4u*bay.y];
 if v.y>cap.x+select(.34,.02,cap.z<.00012){let edge=(tileBiasGW-raySideGW*fract(tileUV*.125))*8.*rayInvGW;
 let jump=min(min(edge.x,edge.y)+.00002,(v.y-cap.x-select(.335,0.,cap.z<.00012))*stepDownGWInv);if jump>.011{priorGap=v.y-cap.x;priorY=v.y;last=l;l+=jump;continue;}}
 let big=vec2u(tileUV*.25);let hi=coastView[cvBigGW+big.x+8u*big.y];
 if v.y>hi.x+select(.34,.02,hi.z<.00012){let crossTile=(tileBiasGW-raySideGW*fract(tileUV*.25))*4.*rayInvGW;
 let advance=min(min(crossTile.x,crossTile.y)+.00002,(v.y-hi.x-select(.335,0.,hi.z<.00012))*stepDownGWInv);
 if advance>.011{priorGap=v.y-hi.x;priorY=v.y;last=l;l+=advance;continue;}}}
  let tile=vec2u(tileUV);let bound=coastView[cvTileGW+tile.y*32u+tile.x];
  clearTileGW=bound.z<.00012;let dh=v.y-bound.x;
  if dh>select(.34,.02,clearTileGW){
   let stepToFace=(tileBiasGW-raySideGW*fract(tileUV))*rayInvGW;
   let jump=min(min(stepToFace.x,stepToFace.y)+.00002,(dh-select(.335,0.,clearTileGW))*stepDownGWInv);
   if jump>.011{priorY=v.y;priorGap=dh;last=l;l+=jump;continue;}}}
 if submergedGW&&all(tileUV>=vec2f(5.))&&all(tileUV<vec2f(27.)){
 if all(tileUV>=vec2f(8.))&&all(tileUV<vec2f(24.)){
 let block=vec2u(tileUV*.125);let floorGW=coastView[cvBayGW+block.x+4u*block.y].y;
 if v.y<floorGW-.02{let edge=(tileBiasGW-raySideGW*fract(tileUV*.125))*8.*rayInvGW;let jump=min(min(edge.x,edge.y)+.00002,(floorGW-v.y)*stepUpGWInv);if jump>.011{last=l;priorGap=floorGW-v.y;priorY=v.y;l+=jump;continue;}}
 let middle=vec2u(tileUV*.25);let bottom=coastView[cvBigGW+middle.x+8u*middle.y].y;
 if v.y<bottom-.02{let edge=(tileBiasGW-raySideGW*fract(tileUV*.25))*4.*rayInvGW;let jump=min(min(edge.x,edge.y)+.00002,(bottom-v.y)*stepUpGWInv);if jump>.011{last=l;priorGap=bottom-v.y;priorY=v.y;l+=jump;continue;}}}
 let cell=vec2u(tileUV);let lo=coastView[cvTileGW+cell.y*32u+cell.x].y;
 if v.y<lo-.02{let edge=(tileBiasGW-raySideGW*fract(tileUV))*rayInvGW;let jump=min(min(edge.x,edge.y)+.00002,(lo-v.y)*stepUpGWInv);if jump>.011{last=l;priorGap=lo-v.y;priorY=v.y;l+=jump;continue;}}}
 let topGW=highB(v.xz);let h=raySignGW*(v.y-topGW);if h<0.{crossingHeightGW=topGW;below=h;hit=true;break;}

 let rise=max(0.,(priorGap-h+v.y-priorY)/max(.001,l-last));
 let crestB=smoothstep(.025,.29,max(v.y-h,rise))*smoothstep(-19.,-14.,v.z)*(1.-smoothstep(5.,8.,v.z));
 priorGap=h;priorY=v.y;last=l;
 if deep{
 let offshoreStep=min(4.5,.39+.052*l);
 let nearLip=smoothstep(.018,.16,max(rise,v.y-h))*(1.-smoothstep(.22,.84,h));
 let scan=mix(offshoreStep,offshoreStep*.14,nearLip);
 l+=max(max(scan,h*mix(.86,.43,nearLip))*growGW,(v.y-swellCeilingB)/max(.01,-r.y));}
 else{
 let regular=max(.025+.013*l,h*.64);
 let underLip=smoothstep(-15.,-12.,v.z)*(1.-smoothstep(-5.,-2.,v.z))*(1.-smoothstep(10.,13.,l));
 let closeStep=max((.017+.002*l)/3.,h*mix(.415,.165,underLip));

 let budgetB=1.-smoothstep(195.,268.,f32(i));
 let denseB=max(crestB*budgetB,crestB*smoothstep(.12,.55,rise)*(1.-smoothstep(268.,305.,f32(i))));
 var march=mix(regular,closeStep,denseB*(1.-smoothstep(.65,1.65,h)));
 if clearTileGW&&rise<.04&&crestB<.18&&h>.005&&r.y<-.25{march=max(march,min(.11,.79*h/(.08+rise-r.y)));}
 l+=march*growGW;}
 if l>320.||v.y>skyClearGW(v){break;}}
 if !hit&&!submergedGW&&l>320.&&e.z+r.z*l>34.{
 let far=farLandGW(e,r,l);if far>0.{l=far;hit=true;last=far;}}
if hit{
 let toleranceGW=.00035;
 for(var j=0;j<11+opaqueZeroGW();j++){if l-last<toleranceGW{break;}
 var m=(last+l)*.5;
 if j<3&&priorGap>0.&&priorGap-below<1.4*(l-last){m=mix(last,l,clamp(priorGap/(priorGap-below),.15,.85));}
 let trialGW=alongGW(e,r,m);let nextTopGW=highB(trialGW.xz);let gap=raySignGW*(trialGW.y-nextTopGW);if gap<0.{crossingHeightGW=nextTopGW;l=m;below=gap;}else{last=m;priorGap=gap;}}}
 var maskRainGW=f32(submergedGW);
 if hit&&!submergedGW{let atGW=alongGW(e,r,l);if atGW.z< -29.65&&coastBlendB(atGW.xz)>=1.{maskRainGW=-8.-max(0.,crossingHeightGW-.093*atGW.z);}}
 if !hit{return vec4f(-1.,maskRainGW,0.,0.);}
 return vec4f(l,maskRainGW,0.,0.);}

fn farLandGW(e:vec3f,r:vec3f,start:f32)->f32{
 var s=start;var before=start;
 for(var i=0;i<34+opaqueZeroGW();i++){
  let v=alongGW(e,r,s);
  if (v.y>18.&&r.y>0.)||v.z>WORLD_FAR_GW{break;}
  let gap=v.y-bed(v.xz);
  if gap<0.{
   for(var k=0;k<6+opaqueZeroGW();k++){let m=.5*(before+s);let q=alongGW(e,r,m);if q.y<bed(q.xz){s=m;}else{before=m;}}
   return s;}
  before=s;s+=max(gap,s*.03+2.);}
 return -1.;}
const WORLD_FAR_GW:f32=1100.;
fn drySandGW(q:vec3f,l:f32,light:f32,cut:f32,ridge:f32,grain:f32,shade:f32,soak:f32,depth:f32)->vec3f{
var sand=gritB(q.xz,l)*(.39+1.04*light)*(1.-.2*smoothstep(.006,.04,cut))*strataB(q,cut)*(.76+.4*ridge+.17*(grain-.5)/(1.+l*.3))*mix(vec3f(.07,.045,.02),vec3f(1.),shade)*softShadeGW(q)*(1.-.46*smoothstep(1.,12.,q.z-duneLineB(q.x)+cloudB(q.xz)*3.))*mix(vec3f(1.),vec3f(.66,.59,.51),soak);if q.z>3.9&&l<17.&&depth<.005{
 let dryB=smoothstep(6.5,13.,q.z)*(1.-soak);let sandP=q.xz;
 var rippleB=0.;var rippleAreaB=0.;if l<14.{rippleB=sin(35.*sandP.y+11.*sandP.x+5.*cloudB(sandP*.94)+1.7*sin(sandP.x*2.9+sandP.y*1.4));
 rippleAreaB=smoothstep(.36,.72,cloudB(sandP*.41))*(1.-smoothstep(5.,14.,l));}
 sand*=mix(vec3f(1.),vec3f(1.23,1.31,1.38)*(1.+rippleAreaB*(.082*rippleB-.048*rippleB*rippleB)),dryB);
 }let shellReachGW=select(10.,8.,tierGW()>1u);if l<shellReachGW&&q.y>.22&&depth<.008{
let cell=floor(q.xz*6.);let seed=diceLL(cell);let density=.065+.32*exp(-64.*(q.y-.52)*(q.y-.52));
if seed<density{
let spin=6.28*diceLL(cell+32.);let rot=vec2f(cos(spin),sin(spin));let sv=fract(q.xz*6.)-.5+.29*(vec2f(diceLL(cell-3.),diceLL(cell+6.))-.5);
let shellP=vec2f(dot(sv,rot),dot(sv,vec2f(-rot.y,rot.x))*1.53)/(.05+.14*diceLL(cell+5.));
let radius=length(shellP);let lip=smoothstep(.65,1.,radius);
let nacre=mix(vec3f(.24,.106,.061),vec3f(.97,.79,.56),diceLL(cell+10.));
let rib=.9+.13*cos(16.*atan2(shellP.y,1.+shellP.x));
sand*=1.-.54*(1.-smoothstep(.6,1.34,length(shellP-vec2f(-rot.y,rot.x)*.42)));
sand=mix(sand,nacre*rib*(1.-.43*lip)*(.9-.38*dot(shellP,vec2f(rot.y,rot.x))), (1.-smoothstep(.75,1.1,radius))*(1.-select(smoothstep(6.,10.,l),smoothstep(5.,8.,l),tierGW()>1u)));}}
return sand;}
fn cascadeGW(col:vec3f,q:vec3f,depth:f32,light:f32,t:f32,foot:f32)->vec3f{
 let drop=vec2f(terrainB(q.xz-vec2f(.16,0.)).x-terrainB(q.xz+vec2f(.16,0.)).x,terrainB(q.xz-vec2f(0.,.16)).x-terrainB(q.xz+vec2f(0.,.16)).x)/.32;
 let steep=length(drop);if steep<.3{return col;}
 let down=drop/steep;
 let site=(q.xz-gridB()+16.)*12.-.5;let j=vec2i(floor(site));let f=fract(site);
 let flow=mix(mix(curGW(idx(j)).xy,curGW(idx(j+vec2i(1,0))).xy,f.x),mix(curGW(idx(j+vec2i(0,1))).xy,curGW(idx(j+1)).xy,f.x),f.y);
 let pour=smoothstep(.3,.8,steep)*smoothstep(.005,.035,depth)*smoothstep(.04,.35,dot(flow,down))*(1.-smoothstep(.45,.9,depth));
 if pour<=0.{return col;}
 let across=dot(q.xz,vec2f(-down.y,down.x));let along=dot(q.xz,down)*1.3+(1.-q.y)*2.2;
 let fall=along-t*2.6;
 let cords=foamNoise(vec2f(across*9.+1.3*foamNoise(vec2f(across*2.3,fall*.7)),fall*1.15));
 let fine=foamNoise(vec2f(across*27.+foamNoise(vec2f(across*6.,fall*2.)),fall*3.4+7.));
 let keep=1.-smoothstep(.01,.05,foot);
 let white=smoothstep(.42,.75,cords*.68+mix(.5,fine,keep)*.32+.12*pour);
 let glassy=mix(col,vec3f(.12,.36,.36)*(.55+.75*light),.45*pour);
 let spray=vec3f(.78,.86,.9)*(.55+.55*light)*(.86+.3*fine*keep);
 return mix(glassy,spray,white*pour*.92);}
fn photoFlameGW(p:Pixel)->vec4f{
 let c=photo(p);let flame=textureSampleLevel(flameView,linearSampler,p.uv,0.);
 return vec4f(c.rgb*(1.-flame.a)+flame.rgb,c.a);}
fn photo(p:Pixel)->vec4f{let hitSoftGW=seaHitGW(p.uv).x;return softOverGW(coverOverGW(softSceneGW(p),p.uv),p.px,p.uv,select(1e5,hitSoftGW,hitSoftGW>=0.));}
fn softSceneGW(p:Pixel)->vec4f{

 let recGW=seaHitGW(p.uv);var recorded=vec4f(recGW.x,0.,0.,recGW.y);
 let hit=recorded.x>=0.;let l=recorded.x;
 let e=eyeB();let r=viewRay(p.uv);let t=controls[1].x;let sun=normalize(vec3f(.187,.068,-1.));
 let submergedGW=recorded.w>.5;
 let foregroundGW=textureSampleLevel(groveView,nearestSampler,p.uv,0.);
 let vignetteGW=1.-.24*dot(p.uv-.5,p.uv-.5);let glareGW=vec3f(.095,.045,.012)*pow(max(0.,dot(r,sun)),18.);
 if foregroundGW.w>.01&&foregroundGW.w<min(select(160.,l,hit),179.){return vec4f((plantAirGW(foregroundGW.rgb,r,foregroundGW.w)+glareGW)*vignetteGW,1.);}
 if !hit&&!submergedGW{return vec4f((openViewGW(e,r)+glareGW)*vignetteGW,1.);}
 var col=vec3f(0.);
 if !hit{col=skyB(r);}
if hit{
let hitB=alongGW(e,r,l);let q=hitB;let ptRebuiltGW=q.xz;let mixRebuiltGW=coastBlendB(ptRebuiltGW);var tileRebuiltGW=0.;if mixRebuiltGW<1.{tileRebuiltGW=washClassGW(vec2i(floor((ptRebuiltGW-gridB()+16.)*12.-.5))).w;}recorded.y=joinedB(ptRebuiltGW);recorded.z=select(mixRebuiltGW,bitcast<f32>(bitcast<u32>(mixRebuiltGW)|2147483648u),tileRebuiltGW<2.);let surfaceUV=q.xz;var baseWater=vec4f(0.);if recorded.w<= -8.{baseWater=vec4f(.093*q.z,-recorded.w-8.,0.,0.);}else{baseWater=terrainB(q.xz);}let skinB=min(.023,max(0.,baseWater.w));let b=vec4f(baseWater.x,mix(baseWater.y,max(0.,hitB.y-baseWater.x-skinB),smoothstep(.014,.085,baseWater.y)),baseWater.zw);let g=.034+.001*l+.011*max(0.,l-19.);let x=vec2f(g,0);var gradB=vec2f(0.);var pairGW=vec2f(0.);var refineB=0.;
let joinedGW=recorded.y;let tapsGW=4u+u32(opaqueZeroGW());
var offsetsGW=array<vec2f,4>(x,x.yx,x+x.yx,x-x.yx);
for(var k=0u;k<tapsGW;k++){
 if k==2u{refineB=smoothstep(.025,.24,max(joinedGW,length(gradB)/(2.*g)))*smoothstep(.035,.23,b.y)*(1.-smoothstep(18.,28.,l));if refineB<=.001{break;}}
 let slopeGW=heightDiffGW(q.xz,offsetsGW[k]);
 if k<2u{gradB[k]=slopeGW;}else{pairGW[k-2u]=slopeGW;}}
if refineB>.001{gradB=mix(gradB,.5*vec2f(pairGW.x+pairGW.y,pairGW.x-pairGW.y),.5*refineB);}
var normal=normalize(vec3f(gradB.x,2.*g,gradB.y));

 var columnGW=vec4f(0.);if joinedGW>.008{columnGW=jetColumnGW(q);}
 let edgeMixGW=abs(recorded.z);let fluidGW=smoothstep(.008,.15,joinedGW)*(1.-edgeMixGW);
 let wallGW=fluidGW*smoothstep(.035,.37,length(gradB)/(2.*g));
 let foldGW=fluidGW;
let light=max(0.,dot(normal,normalize(vec3f(.27,.46,-.93))));let footprintB=l*1.04/max(1.,camera.resolution.y);var damp=vec3f(0.);if b.y<.038{var ridge=.5;var grain=.5;if footprintB<.01{grain=.5+(foamNoise(q.xz*98.)-.5)*(1.-smoothstep(.002,.01,footprintB));}
var originalBed=0.;let sandGrid=(q.xz-gridB()+16.)*12.-.5;let bedJ=vec2i(floor(sandGrid));let bedF=fract(sandGrid);
 if all(bedJ>=vec2i(0))&&all(bedJ<vec2i(383)){let baseSandGW=mix(mix(cachedBedGW(bedJ),cachedBedGW(bedJ+vec2i(1,0)),bedF.x),mix(cachedBedGW(bedJ+vec2i(0,1)),cachedBedGW(bedJ+1),bedF.x),bedF.y);originalBed=baseSandGW.x;ridge=baseSandGW.y-1.;if footprintB<.013{ridge=mix(cloudB(q.xz*vec2f(.8,3.)+.48*sin(q.xz*2.)),ridge,smoothstep(.004,.013,footprintB));}}else{originalBed=bed(q.xz);ridge=cloudB(q.xz*vec2f(.8,3.)+.48*sin(q.xz*2.));}
var sand=drySandGW(q,l,light,originalBed-b.x,ridge,grain,shadeB(q.xz,t),b.z,b.y);
sand=groundGW(sand,q,normal,l,t);
let film=smoothstep(.6,1.,b.z)*(.64+.36*ridge);let sheetN=normalize(mix(normal,vec3f(0.,1.,0.),.18*film)+vec3f(grain-.5,0.,ridge-.5)*.092);
damp=sand;if film>0.{let mirror=reflect(r,sheetN);let glint=max(0.,dot(mirror,sun));damp=mix(sand,skyB(mirror),film*(.012+.16*pow(1.-saturate(dot(-r,sheetN)),4.)))+vec3f(1.,.49,.18)*film*(.045*pow(glint,36.)+.18*pow(glint,320.));}col=damp;}

 if b.y>.002||b.z>.2||fluidGW>0.{
 var localFilmGW=vec4f(0.);if (bitcast<u32>(recorded.z)&2147483648u)==0u{localFilmGW=gasSmoothGW(surfaceUV,edgeMixGW);}
 let faceSlope=length(gradB)/(2.*g);
 let wallB=max(smoothstep(.085,.46,faceSlope),foldGW)*smoothstep(.06,.25,b.y)*(1.-smoothstep(27.,57.,l));
 let faceFoot=footprintB/max(.34,abs(dot(normal,r)));
 let supportFilmGW=baseWater.y>.003||(b.z>.2&&max(b.w,localFilmGW.z)>.00012);
 var sampledB:SheetSampleB;
 if fluidGW>.0001 || (wallB>.001 && faceFoot<.11) || (supportFilmGW&&l<47. && max(max(localFilmGW.y,localFilmGW.z),b.w)>.000119){sampledB=sheetSampleB(surfaceUV);}

 let phaseB=sampledB.motion.z;

 let broadPhaseGW=sampledB.broad;

 let heatB=sampledB.boil;
 var lifeB=0.;
 if heatB>.0001&&(fluidGW>0.||wallB>0.||(supportFilmGW&&(b.w>0.||max(localFilmGW.y,localFilmGW.z)>0.))){for(var i=0;i<sampledB.countGW;i++){
 let w=sampledB.slots[i].z;if w<.0001{continue;}
 lifeB+=w*(evolvingB((surfaceUV-sampledB.slots[i].xy)*18.6,broadPhaseGW*1.22)-.5);}}
 let fineKeep=1.;
var creaseB=vec2f(0.);
if wallB>.001 && faceFoot<.11{
 for(var fEdge=0;fEdge<sampledB.countGW;fEdge++){
 let weight=sampledB.slots[fEdge].z;if weight<.0001{continue;}
 let delta=sampledB.slots[fEdge].xy;let sheet=hitB-vec3f(delta.x,0.,delta.y);
 let foldUV=vec2f(sheet.x+.29*sheet.z,sheet.y-.43*sheet.z);
 let bendUV=foldUV+.034*(vec2f(foamNoise(foldUV*2.9),foamNoise(foldUV.yx*3.3+7.))-.5);
 creaseB+=weight*(vec2f(foamNoise(bendUV*vec2f(6.,3.)),foamNoise(bendUV.yx*vec2f(9.,4.)+16.))-.5)*(1.-smoothstep(.035,.11,faceFoot));
 if faceFoot<.047{creaseB+=weight*.47*(vec2f(foamNoise(bendUV*16.),foamNoise(bendUV.yx*19.-4.))-.5)*(1.-smoothstep(.012,.047,faceFoot));}}
}

if b.y>.002{
let u=q.xz;let radialGW=distance(u,controls[2].xy);var lensFaceGW=vec3f(0.,0.,1.);

let exposedLensGW=smoothstep(.13,.62,normal.z)*smoothstep(.18,.55,b.y)*(1.-smoothstep(.028,.095,faceFoot))*(1.-smoothstep(12.,16.,radialGW));
let glintGainGW=floor(controls[7].w*.001)*.001;
let riseLensGW=exposedLensGW*glintGainGW;
if radialGW<15.9{lensFaceGW=lensB(u,exposedLensGW*step(.001,riseLensGW));}let bendGW=lensFaceGW.xy;
var alongFaceGW=vec3f(0.);var wrinkleGW=vec2f(0.);if riseLensGW>.001{alongFaceGW=normalize(vec3f(0.,normal.z+.00001,-normal.y)+vec3f(0.,.00001,0.));
wrinkleGW=clamp(2.45*bendGW+.33*creaseB*(controls[7].w%1000.)*.01,vec2f(-.22),vec2f(.22));}var fineSea=vec2f(0.);if l<17.&&radialGW<16.{fineSea=shortSea(u,t,b.y,footprintB/max(.11,-r.y),bendGW)*(1.-smoothstep(11.,17.,l));}

let shelterB=max(.76*b.w/(.016+max(0.,b.w)),.88*smoothstep(.0014,.009,b.w));
fineSea*=1.-.95*shelterB;
let waveSlope=bendGW*(1.-.82*shelterB)+fineSea.xy;
var farSlope=vec2f(0.);if radialGW>12. && b.y>.12 && l<300.{let seaWind=u*vec2f(.63,1.65)-vec2f(.19,.92)*t;
farSlope=.56*(vec2f(foamNoise(seaWind),foamNoise(seaWind.yx+23.))-.5);
if l<83.{farSlope+=.86*(1.-smoothstep(18.,83.,l))*(vec2f(cloudB(u*3.-t*.35),cloudB(u*vec2f(3.,7.)-vec2f(.31,1.)*t))-.5);}
farSlope*=smoothstep(.12,.51,b.y)*(1.-smoothstep(100.,300.,l));}
let slopeB=mix(waveSlope,farSlope*.35,smoothstep(12.,16.,radialGW));
let n=normalize(normal+riseLensGW*(alongFaceGW*wrinkleGW.y-vec3f(wrinkleGW.x,0.,0.))+.29*wallB*vec3f(creaseB.x,creaseB.y,-.38*creaseB.x)+vec3f(-slopeB.x,0.,-slopeB.y)*(1.-.58*refineB*smoothstep(2.,10.,l))/(1.+l*.024));let ref_=reflect(r,n);let cosV=max(0.,dot(n,-r));let sheetDepth=smoothstep(.008,.126,b.y);let fres=(.021+.88*pow(1.-cosV,5.))*mix(.22,1.,sheetDepth);let spec=max(0.,dot(ref_,sun));let gas=localFilmGW;
let head=joinedGW*(1.-edgeMixGW);

let roller=max(smoothstep(.012,.135,head),smoothstep(.08,.4,1.-normal.y)*smoothstep(.1,.38,b.y));
var water=vec3f(.012,.134,.205);if l<35.{water=mix(lagoonLight(q-vec3f(0.,skinB,0.),r,normalize(mix(normal,n,.18+.42*roller)),b.y,l,t,gas.x/(.038+max(0.,gas.x)),roller,e,b.x),water,smoothstep(21.,35.,l));}
var shadeGW=vec2f(0.);if radialGW<22.7 && edgeMixGW<1.{
 let tilePos=hitB.xz-gridB()+16.;var mayShade=true;
 if all(tilePos>=vec2f(3.))&&all(tilePos<vec2f(29.)){
 let c=vec2u(tilePos);let first=cvTileGW+c.x+32u*c.y;
 mayShade=false;for(var k=0u;k<4u;k++){let left=first-32u*k;
 if max(coastView[left].z,coastView[left+1u].z)>.00001{mayShade=true;break;}}}
 if mayShade{shadeGW=foldShadowGW(hitB)*(1.-edgeMixGW);}}
let blockedGW=.49*shadeGW.x+.51*shadeGW.y;
water*=vec3f(1.)-blockedGW*vec3f(.58,.46,.32);
let reflectedGW=mix(skyB(ref_),water*1.18,shadeGW.y*(.45+.41*smoothstep(.0,.6,ref_.y)));
col=mix(water,reflectedGW,fres)+vec3f(1.,.65,.23)*(1.-.98*shadeGW.x)*mix(.12,1.,sheetDepth)*(9.*pow(spec,mix(990.,140.,smoothstep(.003,.025,footprintB)))/(1.+6.*smoothstep(.003,.025,footprintB))+.52*pow(spec,30.));

 if foldGW>.002{
 let tubeShade=tubeLightGW(col,hitB,r,n,footprintB,blockedGW);
 col=mix(col,tubeShade,foldGW);
 }

 if riseLensGW>.001{
 let lensTurnGW=dot(wrinkleGW,vec2f(-.49,1.));
 let causticFaceGW=clamp(lensFaceGW.z-1.,-.51,.81);
 let reliefFaceGW=clamp(2.85*lensTurnGW+.51*causticFaceGW,-.53,.66);
 let shineFaceGW=smoothstep(.09,.32,lensTurnGW+.14*causticFaceGW);
 col=col*(1.+riseLensGW*reliefFaceGW*vec3f(1.,.91,.72))+vec3f(.21,.32,.31)*shineFaceGW*riseLensGW*(1.-blockedGW);
 }

 let facet=(1.-smoothstep(.19,.79,b.y))*(1.-.88*roller)*mix(.32,1.,sheetDepth)*dot(fineSea.xy,vec2f(.18,-.98));
 col=col*clamp(1.+facet*1.7,.69,1.32)+vec3f(.68,.85,.94)*.16*smoothstep(.058,.19,facet);
 col=mix(damp,col,smoothstep(.002,.038,b.y));
 if length(gradB)/(2.*g)>.22&&l<60.{col=cascadeGW(col,q,b.y,light,t,footprintB);}
}
if fluidGW>0.||wallB>0.||(supportFilmGW&&(b.w>0.||max(localFilmGW.y,localFilmGW.z)>0.)){

let outerFilm=edgeMixGW;
let lipAir=smoothstep(.009,.18,joinedGW);
let narrowB=smoothstep(.14,.61,gradB.y/(2.*g));

var capFilm=smoothstep(.0018,.017,localFilmGW.y);

 let deepFaceB=smoothstep(.16,.49,baseWater.y)*(1.-outerFilm)*(1.-smoothstep(17.,25.,l));
 var crownSkinB=1.;
 if deepFaceB>.001 && (foldGW>.001||b.w>.0001||capFilm>.001){
  var summitH=q.y;
  for(var k=-3;k<=3+opaqueZeroGW();k++){
   if k==0{continue;}let delta=f32(k);let reach=vec2f(0.,delta*(.155+.067*abs(delta)));
   let atB=surfaceUV+reach;
   let ridge=highB(atB);
   summitH=max(summitH,ridge-.034*abs(delta));if summitH-q.y>=.2{break;}}
  let distanceDown=summitH-q.y;
  let topFacing=smoothstep(.2,.94,normal.y);
  crownSkinB=(1.-smoothstep(.018,.14+.059*topFacing,distanceDown))*(.36+.64*topFacing);}
 var rimSeedGW=vec2f(0.);var fleckGW=0.;
 if fluidGW>.0001{for(var k=0;k<sampledB.countGW;k++){
 let w=sampledB.slots[k].z;if w<.0001{continue;}
 let d=hitB.xz-sampledB.slots[k].xy;
 let seedGW=vec2f(d.x*3.6+hitB.y*.83,hitB.y*3.1+d.y*2.3);
 rimSeedGW+=w*seedGW;fleckGW+=w*cloudB(seedGW+cloudB(seedGW*2.2)*.91);}}
 let tornGW=saturate(fleckGW+.49*heatB*lifeB);
 let fallingGW=-columnGW.w;
 let impactGW=fluidGW*smoothstep(.42,3.,fallingGW);
 let lipEdgeGW=fluidGW*smoothstep(.45,.8,tornGW)*(1.-smoothstep(.012,.086,columnGW.z))*smoothstep(.48,2.9,abs(fallingGW));
 let mainCrashGW=impactGW;
 let breakupGW=fluidGW*smoothstep(1.92,4.36,fallingGW)*smoothstep(.45,.79,tornGW);

 let climbingGW=smoothstep(.08,2.64,-fallingGW);
 let exposedGW=smoothstep(-.27,.69,normal.y)*smoothstep(.0,.12,joinedGW);
 let skinAir=fluidGW*(.18+.82*max(climbingGW,exposedGW))*smoothstep(.31,.72,tornGW)*crownSkinB;
 let collar=fluidGW*smoothstep(.001,.015,localFilmGW.y)*crownSkinB*climbingGW;
 let plungingB=smoothstep(.61,2.85,fallingGW)*fluidGW;
 let tornLipB=lipEdgeGW*max(crownSkinB,.44*plungingB);
 let spillB=max(impactGW,max(breakupGW,tornLipB));

 let movingAirGW=localFilmGW.y;
 let flatRushGW=smoothstep(.54,.93,normal.y)*(1.-fluidGW);

 let shorewardGW=vec2f(0.,.76);
 var frontH_GW=q.y;var rearH_GW=q.y;

 if (baseWater.y>.15||movingAirGW>.002)&&(max(movingAirGW,b.w)>.00001||fluidGW>.0001||wallB>.0001){frontH_GW=foamHeadGW(q.xz+shorewardGW);rearH_GW=foamHeadGW(q.xz-shorewardGW);}
 let faceDropGW=q.y-frontH_GW;
 let stepDownGW=max(faceDropGW,rearH_GW-frontH_GW);
 let activeEdgeGW=mix(1.,smoothstep(.012,.092,stepDownGW),smoothstep(.15,.4,baseWater.y));

 var sourceFilmGW=0.;if movingAirGW>.00012&&stepDownGW>.012{sourceFilmGW=gasB(q.xz-.56*shorewardGW).y;}
 let toeFilmGW=flatRushGW*smoothstep(.002,.017,movingAirGW)*max(impactGW,smoothstep(.002,.014,sourceFilmGW))*smoothstep(.045,.19,rearH_GW-hitB.y);

 let feedGW=max(sourceFilmGW,.72*movingAirGW);
 let pouringGW=smoothstep(.00028,.006,movingAirGW)*smoothstep(.00035,.005,feedGW)*smoothstep(.025,.145,stepDownGW);
 let surfaceCoverB=mix(1.,max(max(crownSkinB,spillB),max(.96*pouringGW,toeFilmGW)),deepFaceB)*activeEdgeGW;
 let faceClearB=deepFaceB*(1.-surfaceCoverB)*max(wallB,foldGW);
 col*=mix(vec3f(1.),mix(vec3f(.76,1.04,1.03),vec3f(.52,1.21,1.11),floor(controls[7].w*.001)*.001),faceClearB);
 let aeratedGW=max(max(skinAir,collar*.85),max(spillB,.84*pouringGW));
 if foldGW>.004&&max(impactGW,max(breakupGW,tornLipB))>0.{
 let crumb=cloudB(hitB.xy*12.6+hitB.z*5.2+rimSeedGW+tornGW*3.);
 let scale=evolvingB(hitB.xy*96.+vec2f(hitB.z*64.,0.),phaseB*1.63);
 let boilingGW=smoothstep(.24,.79,.38*tornGW+.43*crumb+.19*scale);
 let tornWater=vec3f(.31,.62,.65)+vec3f(.81,.55,.49)*boilingGW;
 let veil=max(.84*breakupGW,max(tornLipB*.78,impactGW*.94));
 col=mix(col,tornWater,foldGW*max(veil,.45*mainCrashGW)*(.49+.51*boilingGW));}
 let crownAir=smoothstep(.0012,.012,movingAirGW);

 let surfaceAir=smoothstep(.15,.39,baseWater.y)*crownAir;
 capFilm=max(max(capFilm*(1.-fluidGW)*surfaceAir,.86*crownAir*wallGW)*surfaceCoverB,aeratedGW);
 capFilm*=activeEdgeGW;

 let oldSurfaceB=max(flatRushGW,smoothstep(.16,.68,normal.y)*(1.-fluidGW))*(1.-outerFilm);
 let oldMassB=localFilmGW.z*oldSurfaceB;

 let wetToeGW=smoothstep(.004,.014,baseWater.y);
 let toeSupportGW=max(wetToeGW,smoothstep(.0012,.004,movingAirGW)*smoothstep(.003,.008,baseWater.y));
 capFilm*=toeSupportGW;
 let filmDepth=max(max(movingAirGW,b.w)*activeEdgeGW*toeSupportGW,oldMassB)+1.30*.021*capFilm;
if filmDepth>.00012 && l<47. && (baseWater.y>.003 || (max(b.w,oldMassB)>.00012 && b.z>.2)){
 let localGas=localFilmGW;
 let fanX=vec2f(.096,.041);let fanY=vec2f(-.041,.096);
 var fanGas=localGas;if localGas.y+localGas.z>.00022{fanGas=.25*(gasB(q.xz+fanX)+gasB(q.xz-fanX)+gasB(q.xz+fanY)+gasB(q.xz-fanY));}
 let gas=mix(localGas,fanGas,.32*smoothstep(.00022,.004,localGas.y+localGas.z));
 let massB=gas.y+gas.z;
 let scumB=smoothstep(.00012,.00047,oldMassB)*smoothstep(.2,.36,b.z);
 let fringeB=max(smoothstep(.001,.004,baseWater.y),scumB);
 if fringeB>0.&&(scumB>0.||baseWater.y>.003){

 let seaHeight=hitB.y-(.25*cos(6.2831853*t/96.)-.055);

 let sheetHeightGW=.055*seaHeight+.80*sign(seaHeight)*max(0.,abs(seaHeight)-.11);
 var clusterB=.5;var firstValueGW=0.;var firstDriftGW=vec2f(1e8);
 for(var j=0;j<sampledB.countGW;j++){
 let w=sampledB.slots[j].z;if w<.0001{continue;}
 let valueGW=raftIslandsB(surfaceUV-sampledB.slots[j].xy)-.5;
 if j==0{firstValueGW=valueGW;firstDriftGW=sampledB.slots[j].xy;}
 clusterB+=w*valueGW;}
 clusterB=steadyIslandsGW(surfaceUV,clusterB,firstDriftGW,firstValueGW);
 let patchAirB=smoothstep(.44,.84,clusterB);
 let localLiveGW=mix(min(gas.y,movingAirGW),gas.y,wetToeGW);
 let surfaceMassB=mix(localLiveGW,max(0.,b.w),outerFilm)*activeEdgeGW*toeSupportGW;
 let wetLaceB=mix(.028,.34,patchAirB*patchAirB);

 let compactB=smoothstep(.32,.72,clusterB);
 let oldColumnB=oldMassB*(.82+1.94*compactB);
 let oldCoverB=smoothstep(.00058,.0046,oldColumnB)*oldSurfaceB;
 let amount=max(oldColumnB,surfaceMassB*mix(wetLaceB,1.,surfaceCoverB))+1.30*.021*capFilm;
 let lipFilmB=mix(1.,max(.035,aeratedGW),smoothstep(.21,.88,fluidGW))*mix(.11+.55*patchAirB,1.,max(surfaceCoverB,oldCoverB));

 let filmHeight=sheetHeightGW;

 let swashB=max(oldCoverB,max(toeFilmGW,1.-smoothstep(.16,.37,baseWater.y)));
 let riderB=smoothstep(.003,.021,massB)*max(swashB,max(capFilm,smoothstep(.024,.24,gradB.y/(2.*g))));
 let activeLipB=max(.83*riderB,max(capFilm,smoothstep(.1,.62,narrowB)*smoothstep(.004,.023,amount)));
 let whiteB=max(activeLipB,.91*swashB);
 let path=min(.095,max(amount,.023*swashB)/max(.38,dot(-r,normal)));
 let ridgePackB=max(.77*swashB,max(capFilm,.77*riderB))*smoothstep(.003,.016,amount);
 let visibleFilmB=amount*mix(.32,1.,max(swashB,max(activeLipB,smoothstep(.065,.44,gradB.y/(2.*g)))))*(1.+.79*ridgePackB);
 let fill=visibleFilmB/(visibleFilmB+mix(.032,.013,whiteB));
 let growth=clamp(gas.w*.37,-1.,1.);

 let filmAxisB=normalize(vec3f(controls[9].y,0.,controls[9].x));
 let upFilmB=normalize(cross(filmAxisB,r));
 let rightFilmB=cross(r,upFilmB);
 let normalRayB=dot(normal,r);
 let planeScaleB=sign(normalRayB)/max(.22,abs(normalRayB));

 var noiseB=vec3f(0.);
 for(var tapFrame=0;tapFrame<sampledB.countGW;tapFrame++){
 let uvTap=(surfaceUV-sampledB.slots[tapFrame].xy)*12.;
 let seedTap=bitcast<vec2u>(vec2i(floor(uvTap)));let fTap=smoothstep(vec2f(0.),vec2f(1.),fract(uvTap));
 let loTap=mix(sprayRand(vec3u(seedTap,33791u)),sprayRand(vec3u(seedTap+vec2u(1,0),33791u)),fTap.x);
 let hiTap=mix(sprayRand(vec3u(seedTap+vec2u(0,1),33791u)),sprayRand(vec3u(seedTap+1u,33791u)),fTap.x);
 noiseB+=sampledB.slots[tapFrame].z*mix(loTap,hiTap,fTap.y);}
 let dxAA=(rightFilmB-r*(dot(rightFilmB,normal)*planeScaleB))*footprintB;
 let dyAA=(upFilmB-r*(dot(upFilmB,normal)*planeScaleB))*footprintB;
 let pairAA=vec2f(.25)+.36*(noiseB.xy-.5);
 let otherAA=vec2f(-.25,.25)+.36*(vec2f(noiseB.z,1.-noiseB.y)-.5);
 let aa0GW=dxAA*pairAA.x+dyAA*pairAA.y;let aa1GW=dxAA*otherAA.x+dyAA*otherAA.y;
 let poreRotGW=mat2x2f(.87,.49,-.49,.87);
 let poreOff0=poreRotGW*aa0GW.xz;let poreOff1=poreRotGW*aa1GW.xz;
 let strandA0=poreProjectGW(aa0GW.xzy*(58.*1.21));let strandA1=poreProjectGW(aa1GW.xzy*(58.*1.21));
 let poreA0=poreProjectGW(vec3f(poreOff0,aa0GW.y)*(53.*1.21));let poreA1=poreProjectGW(vec3f(poreOff1,aa1GW.y)*(53.*1.21));
 let baseBankB=(clusterB-.5)*mix(.29,.43,fineKeep)+.91*(fill-.57)+.008*growth-.027*smoothstep(.002,.04,filmDepth);

 let areaGW=sqrt(max(.00000001,length(cross(dxAA,dyAA))));
 let unresolvedGW=smoothstep(.008,.048,areaGW);
 let poreEdge=mix(.049,.147,smoothstep(.004,.029,areaGW));
 var cells=0.;var filmBank=0.;var poreCoverageB=0.;
 var farFoamGW=0.;var detailGW=1.;
 if tierGW()==1u{farFoamGW=smoothstep(.4,.75,unresolvedGW);detailGW=1.-smoothstep(22.,34.,l);}
 if tierGW()>1u{farFoamGW=max(smoothstep(.05,.35,unresolvedGW),smoothstep(5.,9.,l));detailGW=1.-smoothstep(12.,20.,l);}
 let axesGW=select(2,1,farFoamGW>=1.);var cellsFirstGW=0.;
 let basisGW=mat3x3f(.36,.48,-.8,-.8,.6,0.,.48,.64,.6);let halfShadowGW=poreProjectGW(basisGW*vec3f(.064,-.192,0.));
 var banksB=vec4f(0.);var depthsB=vec3f(0.);var shadeB1=vec3f(0.);
 let turnWideGW=vec2f(cos(broadPhaseGW),sin(broadPhaseGW));let turnFineGW=vec2f(cos(phaseB),sin(phaseB));
 let deepTurnB=vec2f(cos(.83*phaseB),sin(.83*phaseB));
 let rotB=mat2x2f(.932327,-.361615,.361615,.932327);
 let capPxGW=max(.025,20.*l/max(1.,camera.resolution.y));
 let hotB=max(lipAir*smoothstep(.002,.014,massB),max(capFilm,max(.72*riderB,narrowB*smoothstep(.004,.023,amount))));
 let fizzB=max(hotB,max(whiteB,smoothstep(.002,.015,visibleFilmB)));
 var capsB=vec4f(0.);

 for(var frame=0;frame<sampledB.countGW;frame++){
 let wt=sampledB.slots[frame].z;if wt<.0001{continue;}

 let patch_=hitB.xz-sampledB.slots[frame].xy;
 let varianceB=wt*sampledB.gain*(1.-.42*unresolvedGW);let poreCentreGW=poreRotGW*patch_;

 let midStrand=poreProjectGW(vec3f(patch_,filmHeight)*(58.*1.21));let midPore=poreProjectGW(vec3f(poreCentreGW,filmHeight)*(53.*1.21));

 for(var axis=0;axis<axesGW;axis++){
 let sa=select(strandA0,strandA1,axis==1);let ca=select(poreA0,poreA1,axis==1);
 var strandsAA=vec2f(.5);var cellsAA=vec2f(.5);
 if detailGW>0.{
  strandsAA+=.62*detailGW*porePairGW(midStrand,sa,turnWideGW);
  cellsAA+=.62*detailGW*porePairGW(midPore,ca,turnFineGW);}
 if axis==0{cellsFirstGW+=.25*wt*(cellsAA.x+cellsAA.y);}
 let bankPair=varianceB*((cellsAA-.5)*(.67+.24*heatB)+.315*(strandsAA-.5));
 banksB[2*axis]+=bankPair.x;banksB[2*axis+1]+=bankPair.y;
 cells+=.25*wt*(cellsAA.x+cellsAA.y);}
 }
 if farFoamGW>0.{banksB=vec4f(banksB.xy,mix(banksB.zw,banksB.xy,farFoamGW));cells=mix(cells,2.*cellsFirstGW,farFoamGW);}
 let bankAA=mix(banksB,vec4f(dot(banksB,vec4f(.25))),.55*unresolvedGW)+baseBankB+.45*heatB*lifeB;
 filmBank=dot(bankAA,vec4f(.25));
 poreCoverageB=dot(smoothstep(vec4f(.023-poreEdge),vec4f(.023+poreEdge),bankAA),vec4f(.25));
 let faceCarry=smoothstep(.08,.72,capFilm)*smoothstep(.04,.3,gradB.y/(2.*g));
 let coverage=poreCoverageB*mix(.84+.09*faceCarry,1.,fineKeep)*mix(.69,1.,max(narrowB,whiteB))*(1.-smoothstep(25.,47.,l));

 let bubbleReachGW=select(13.,9.,tierGW()>1u);let layersTracedGW=select(3,2,tierGW()>1u&&farFoamGW>=1.);
 if coverage>0.&&path>0.&&lipFilmB>0.&&max(scumB,baseWater.y-.003)>0.{
 let depthStepGW=poreProjectGW(basisGW*(r.xzy*(path*64.)+vec3f(1.2,-.9,0.)))/3.;
 let centreShiftGW=halfShadowGW+.5*depthStepGW;
 for(var frame=0;frame<sampledB.countGW;frame++){
 let wt=sampledB.slots[frame].z;if wt<.0001{continue;}
 let patch_=hitB.xz-sampledB.slots[frame].xy;let varianceB=wt*sampledB.gain*(1.-.42*unresolvedGW);
 if l<bubbleReachGW && fizzB>0.{

 let cap=filmB(rotB*patch_*27.,filmHeight*27.,fill,gas.w,fizzB,phaseB,capPxGW*1.421);
 capsB+=wt*cap;}

 let originGW=poreProjectGW(basisGW*(vec3f(patch_,filmHeight)*64.))+centreShiftGW+4.5*(noiseB-.5);
 if detailGW>0.{for(var h=0;h<layersTracedGW;h++){
 let paired=.62*detailGW*varianceB*porePairGW(originGW+f32(h)*depthStepGW,halfShadowGW,deepTurnB);
 depthsB[h]+=paired.y;shadeB1[h]+=paired.x;}}}
 if layersTracedGW<3{depthsB.z=depthsB.y;shadeB1.z=shadeB1.y;}
}
 if coverage>0.{
 let thickness=mix(.32,1.43,smoothstep(-.13,.33,filmBank));

 var tau=0.;var litTau=0.;let layers=3;
 for(var h=0;h<layers;h++){
 let z=(f32(h)+.5)/f32(layers);
 let density=smoothstep(.24,.78,.5+depthsB[h]+.17*z);
 let occlusion=.5+shadeB1[h];
 if density==0.{continue;}let stepDepth=density*thickness*path*59./f32(layers);
 litTau+=stepDepth*exp(-1.25*occlusion*z-.38*tau);tau+=stepDepth;}

 var bubble=vec4f(0.);
 if l<bubbleReachGW && fizzB>0.{
 let nearFizz=(1.-select(smoothstep(4.,13.,l),smoothstep(3.,9.,l),tierGW()>1u))*fizzB;
 bubble=capsB*nearFizz*(1.-.56*unresolvedGW);
 }

 let edgeB=max(smoothstep(.003,.009,baseWater.y),scumB);
 let liveB=(1.-exp(-tau*(1.+.48*ridgePackB)))*coverage;
 let opacity=(.68-.085*activeLipB)*lipFilmB*fringeB*edgeB*(1.-.16*wallB)*liveB*mix(.61,1.,whiteB)*(1.-.99*saturate(bubble.w));

 let cloudShade=.79+.24*smoothstep(-.08,.28,filmBank+(clusterB-.5)*.17);
 let milk=cloudShade*mix(vec3f(.16,.315,.36),vec3f(.975,.939,.882),saturate(.04+light*.36+litTau/max(.001,tau)*.61+cells*.17));
 let sparkle=(bubble.y*.31+bubble.z*.53)*vec3f(1.,.94,.81);
 col=mix(col,milk*vec3f(1.31,1.27,1.24)*(.76+.34*cells- .64*saturate(bubble.x))+sparkle,opacity);
 col+=lipFilmB*fringeB*vec3f(1.,.95,.83)*fizzB*coverage*(.38*bubble.z+.15*bubble.y);}
;}
 }

 }
}
 col=hazeGW(col,r,l);}
if hit&&l>31.{col=farBlendGW(col,e,r,l);}if submergedGW{
 let distGW=select(12.,l,hit);
 let underwater=vec3f(.004,.14,.18)*(.45+.55*smoothstep(-.64,.51,r.y));
 let sunbeam=cloudB(r.xz*9.+r.y*4.+t*.4);
 var window=vec3f(0.);if r.y>.54{window=skyB(refract(r,vec3f(0.,-1.,0.),1.325))*smoothstep(.54,.99,r.y);}
 col=mix(underwater*(.87+.47*sunbeam),col*.74+window*.42,exp(-distGW*vec3f(3.,.91,.82)));}
col=fallenGW(col,e,r,select(160.,l,hit));return vec4f((col+glareGW)*vignetteGW,1.);}`

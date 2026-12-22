import {MATERIALS} from './materials.js'
import {FIRE,FIRE_CELLS,charAt} from './burning.js'
export * from './burning.js'

export const BOLE=[24,48,24],LUMP=[32,24,32],CELLS=27648
export const SPLINTER=1,CONCHOIDAL=2,CLEFT=3
const MAX_REGIONS=2,MAX_PIECES=4,MAX_CLIPS=3,EMPTY=-2000

export const hashInt=(a,b=0,c=0)=>{let h=Math.imul(a|0,0x27d4eb2d)^Math.imul((b|0)+0x165667b1,0x85ebca6b)^Math.imul((c|0)+0x61c88647,0xc2b2ae35);h=Math.imul(h^(h>>>15),0x2c1b3c6d);h=Math.imul(h^(h>>>12),0x297a2d39);return (h^(h>>>15))>>>0}
const isqrt=v=>Math.floor(Math.sqrt(v))
const clamp=(v,a,b)=>v<a?a:v>b?b:v
const unit=(x,y,z)=>{const l=isqrt(x*x+y*y+z*z)||1;return [Math.trunc(x*1024/l),Math.trunc(y*1024/l),Math.trunc(z*1024/l)]}
const cross=(a,b)=>unit(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
const along=(d,x,y,z)=>Math.trunc((x*d[0]+y*d[1]+z*d[2])/1024)
const step=(p,dir,s)=>[p[0]+Math.trunc(dir[0]*s/1024),p[1]+Math.trunc(dir[1]*s/1024),p[2]+Math.trunc(dir[2]*s/1024)]

function stance(material,triangles){
 const shape=MATERIALS[material].shape
 if(shape!=='bole')return {shape,lying:0,middle:[0,0,0]}
 const {lo,hi}=extent(triangles),wide=hi[0]-lo[0],deep=hi[2]-lo[2]
 if((hi[1]-lo[1])*2>Math.max(wide,deep))return {shape,lying:0,middle:[0,0,0]}
 const lying=wide>deep?1:2,across=lying===1?2:0
 const median=list=>list.sort((a,b)=>a-b)[list.length>>1]
 const ys=[],sides=[]
 for(const t of triangles)for(let k=0;k<9;k+=3){ys.push(t[k+1]);sides.push(t[k+across])}
 const cy=median(ys),cs=median(sides)
 const radius=median(ys.map((y,i)=>isqrt((y-cy)**2+(sides[i]-cs)**2)))
 return {shape:'lump',lying,middle:[cy,cs,radius]}
}

export function createInstance(key,material,triangles){
 return {key,material,triangles,...stance(material,triangles),regions:[],pieces:[{clips:[],anchored:true}],cracks:[],notches:[],fire:null,strikes:0}
}

export const slid=(region,y,k)=>Math.trunc(region.shear[k]*(y-region.lo[1])/4096)

export function sample(region,x,y,z){
 const {lo,cell,dims}=region
 const i=Math.floor((x-slid(region,y,0)-lo[0])/cell[0]),j=Math.floor((y-lo[1])/cell[1]),k=Math.floor((z-slid(region,y,1)-lo[2])/cell[2])
 if(i<0||j<0||k<0||i>=dims[0]||j>=dims[1]||k>=dims[2])return -1
 return i+dims[0]*(j+dims[1]*k)
}

const stateOf=(inst,x,y,z)=>{
 let found=0
 for(const region of inst.regions){const at=sample(region,x,y,z);if(at<0)continue;if(region.carve[at]>0)return -1;if(region.orig[at]>0)found=1}
 return found
}
export const solidAt=(inst,p)=>stateOf(inst,p[0],p[1],p[2])>0

export function carvedAt(inst,p){
 for(const region of inst.regions){const at=sample(region,p[0],p[1],p[2]);if(at>=0&&region.carve[at]>0)return true}
 return false
}

const keepsAt=(piece,x,y,z)=>{
 for(const c of piece.clips)if(c.sgn*(along(c.n,x,y,z)-c.off)<0)return false
 return true
}
export const keeps=(piece,p)=>keepsAt(piece,p[0],p[1],p[2])

function section(inst,h,x,z,reach){
 let sx=0,sz=0,n=0
 const hits=[]
 for(const t of inst.triangles){
  if(Math.min(t[1],t[4],t[7])>h||Math.max(t[1],t[4],t[7])<h)continue
  const mx=Math.round((t[0]+t[3]+t[6])/3),mz=Math.round((t[2]+t[5]+t[8])/3)
  if((mx-x)*(mx-x)+(mz-z)*(mz-z)>reach*reach)continue
  hits.push(mx,mz);sx+=mx;sz+=mz;n++
 }
 if(!n)return null
 const cx=Math.round(sx/n),cz=Math.round(sz/n)
 let sum=0
 for(let i=0;i<hits.length;i+=2)sum+=isqrt((hits[i]-cx)**2+(hits[i+1]-cz)**2)
 return {x:cx,z:cz,r:clamp(Math.round(sum/n*1.1),40,900)}
}

function spans(triangles,keep,lo,cell,dims,shear,axis,across){
 const columns=dims[across],rows=columns*dims[1],low=new Float64Array(rows).fill(1e9),high=new Float64Array(rows).fill(-1e9)
 const sa=across===0?shear[0]:shear[1],sw=axis===0?shear[0]:shear[1],base=lo[1]
 for(const t of triangles){
  if(keep&&!keep(t))continue
  const av=t[1],bv=t[4],cv=t[7]
  const au=t[across]-Math.trunc(sa*(av-base)/4096),bu=t[3+across]-Math.trunc(sa*(bv-base)/4096),cu=t[6+across]-Math.trunc(sa*(cv-base)/4096)
  const det=(bu-au)*(cv-av)-(cu-au)*(bv-av)
  if(!det)continue
  const i0=Math.max(0,Math.ceil((Math.min(au,bu,cu)-lo[across])/cell[across]-.5)),i1=Math.min(columns-1,Math.floor((Math.max(au,bu,cu)-lo[across])/cell[across]-.5))
  const j0=Math.max(0,Math.ceil((Math.min(av,bv,cv)-base)/cell[1]-.5)),j1=Math.min(dims[1]-1,Math.floor((Math.max(av,bv,cv)-base)/cell[1]-.5))
  if(i1<i0||j1<j0)continue
  const aw=t[axis]-Math.trunc(sw*(av-base)/4096),bw=t[3+axis]-Math.trunc(sw*(bv-base)/4096),cw=t[6+axis]-Math.trunc(sw*(cv-base)/4096)
  for(let j=j0;j<=j1;j++){
   const v=base+(j+.5)*cell[1]+.29
   for(let i=i0;i<=i1;i++){
    const u=lo[across]+(i+.5)*cell[across]+.13
    const b=((u-au)*(cv-av)-(cu-au)*(v-av))/det,c=((bu-au)*(v-av)-(u-au)*(bv-av))/det
    if(b<0||c<0||b+c>1)continue
    const w=aw+b*(bw-aw)+c*(cw-aw),row=j*columns+i
    if(w<low[row])low[row]=w
    if(w>high[row])high[row]=w
   }
  }
 }
 return {low,high}
}

function extent(triangles){
 const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]
 for(const t of triangles)for(let k=0;k<9;k++){const a=k%3;if(t[k]<lo[a])lo[a]=t[k];if(t[k]>hi[a])hi[a]=t[k]}
 return {lo,hi}
}

function bole(inst,point){
 const y0=Math.max(-300,point[1]-750),y1=y0+1800
 const here=section(inst,point[1],point[0],point[2],700)
 if(!here)return null
 const reach=Math.max(220,here.r*2),low=Math.max(y0+120,60),high=y1-200
 const under=section(inst,low,here.x,here.z,reach+250)??here,over=section(inst,high,here.x,here.z,reach+250)??here
 const half=clamp(Math.round(here.r*17/10),130,900)
 const shear=[Math.trunc((over.x-under.x)*4096/((high-low)||1)),Math.trunc((over.z-under.z)*4096/((high-low)||1))]
 const midX=under.x-Math.trunc(shear[0]*(low-y0)/4096),midZ=under.z-Math.trunc(shear[1]*(low-y0)/4096)
 const slope=(a,b,y)=>a+(b-a)*(y-low)/(high-low||1)
 const keep=t=>{for(let k=0;k<9;k+=3){const y=t[k+1],dx=t[k]-slope(under.x,over.x,y),dz=t[k+2]-slope(under.z,over.z,y);if(dx*dx+dz*dz>reach*reach)return false}return true}
 return {dims:BOLE,lo:[midX-half,y0,midZ-half],hi:[midX+half,y1,midZ+half],shear,keep,radius:here.r,axis:{a:[under.x,low,under.z],b:[over.x,high,over.z]}}
}

function lump(inst,point,fine){
 let {lo,hi}=extent(inst.triangles)
 for(let k=0;k<3;k++){lo[k]-=60;hi[k]+=60}
 if(fine){const half=clamp((hi[0]-lo[0])>>3,320,560);lo=point.map(v=>v-half);hi=point.map(v=>v+half)}
 const mx=(lo[0]+hi[0])>>1,mz=(lo[2]+hi[2])>>1
 return {dims:LUMP,lo,hi,shear:[0,0],keep:null,radius:Math.min(hi[0]-lo[0],hi[2]-lo[2])>>1,axis:{a:[mx,lo[1],mz],b:[mx,hi[1],mz]}}
}

function buildRegion(inst,point,fine){
 const frame=inst.shape==='bole'?bole(inst,point):lump(inst,point,fine)
 if(!frame)return null
 const {dims,lo,hi,shear,keep,radius,axis}=frame
 const cell=[0,1,2].map(k=>Math.max(8,Math.ceil((hi[k]-lo[k])/dims[k])))
 const [nx,ny,nz]=dims,orig=new Int16Array(CELLS),carve=new Int16Array(CELLS).fill(EMPTY)
 const xs=spans(inst.triangles,keep,lo,cell,dims,shear,0,2),zs=spans(inst.triangles,keep,lo,cell,dims,shear,2,0)
 let filled=0,at=0
 for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
  const x=lo[0]+(i+.5)*cell[0],z=lo[2]+(k+.5)*cell[2],a=j*nz+k,b=j*nx+i
  const d=Math.min(x-xs.low[a],xs.high[a]-x,z-zs.low[b],zs.high[b]-z)
  at=i+nx*(j+ny*k)
  orig[at]=clamp(Math.round(d),-200,900)
  if(orig[at]>0)filled++
 }
 if(!filled)return null
 return {lo,cell,dims,orig,carve,axis,radius,shear,version:1}
}

const inside=(region,p,margin=0)=>{
 const x=p[0]-slid(region,p[1],0),y=p[1],z=p[2]-slid(region,p[1],1),{lo,cell,dims}=region
 return x>=lo[0]-margin&&x<lo[0]+cell[0]*dims[0]+margin&&y>=lo[1]-margin&&y<lo[1]+cell[1]*dims[1]+margin&&z>=lo[2]-margin&&z<lo[2]+cell[2]*dims[2]+margin
}

function carveShape(region,centre,reach,shape){
 const {lo,cell,dims,orig,carve}=region,[nx,ny,nz]=dims
 const index=(v,k)=>clamp(Math.floor((v-lo[k])/cell[k]),0,dims[k]-1)
 const j0=index(centre[1]-reach,1),j1=index(centre[1]+reach,1)
 const sheared=k=>{const a=slid(region,centre[1]-reach,k),b=slid(region,centre[1]+reach,k);return a<b?[a,b]:[b,a]}
 const sx=sheared(0),sz=sheared(1),c0=centre[0]-reach,c1=centre[0]+reach,d0=centre[2]-reach,d1=centre[2]+reach
 const i0=index(Math.min(c0,c0-sx[1]),0),i1=index(Math.max(c0-sx[0],c1-sx[0]),0)
 const k0=index(Math.min(d0,d0-sz[1]),2),k1=index(Math.max(d0-sz[0],d1-sz[0]),2)
 let removed=0
 for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++){
  const y=Math.round(lo[1]+(j+.5)*cell[1]),ox=slid(region,y,0),oz=slid(region,y,1),z=Math.round(lo[2]+(k+.5)*cell[2])+oz
  for(let i=i0;i<=i1;i++){
   const at=i+nx*(j+ny*k),d=clamp(Math.round(shape(Math.round(lo[0]+(i+.5)*cell[0])+ox,y,z,carve[at])),EMPTY,900)
   if(d<=carve[at])continue
   if(d>0&&carve[at]<=0&&orig[at]>0)removed++
   carve[at]=d
  }
 }
 region.version++
 return removed
}

function carveAll(inst,centre,reach,shape){
 const coarse=inst.shape==='lump'&&inst.regions.length>1
 let removed=0
 for(let n=coarse?1:0;n<inst.regions.length;n++)removed+=carveShape(inst.regions[n],centre,reach,shape)
 return removed
}

function surfaceAlong(inst,piece,from,dir,solid){
 for(let s=0;s<=900;s+=4){const p=step(from,dir,s);if(solid(inst,p)&&keeps(piece,p))return p}
 return null
}

function thickness(inst,piece,from,dir){
 let deep=0
 for(let s=0;s<=4000;s+=12){
  const p=step(from,dir,s)
  for(const r of inst.regions){const at=sample(r,p[0],p[1],p[2]);if(at>=0&&r.orig[at]>0){if(keeps(piece,p))deep=s;break}}
 }
 return deep
}

const NOW=new Int32Array(2048),WAS=new Int32Array(2048),slice={now:0,was:0,y:0,char:0}

function cut(inst,region,piece,j){
 const [nx,ny,nz]=region.dims,{lo,cell,orig,carve}=region
 const y=Math.round(lo[1]+(j+.5)*cell[1]),ox=slid(region,y,0),oz=slid(region,y,1)
 let now=0,was=0,char=0,fuelled=0
 for(let k=0;k<nz;k++){
  const z=Math.round(lo[2]+(k+.5)*cell[2])+oz
  for(let i=0;i<nx;i++){
   const at=i+nx*(j+ny*k)
   if(orig[at]<=0)continue
   const x=Math.round(lo[0]+(i+.5)*cell[0])+ox
   if(!keepsAt(piece,x,y,z))continue
   WAS[was++]=x;WAS[was++]=z
   if(carve[at]>0)continue
   NOW[now++]=x;NOW[now++]=z
   const c=charAt(inst,x,y,z)
   if(c>=0){char+=c;fuelled++}
  }
 }
 slice.now=now;slice.was=was;slice.y=y;slice.char=fuelled?Math.round(char*2/fuelled):0
 return slice
}

const middle=(list,length,k)=>{let sum=0;for(let i=k;i<length;i+=2)sum+=list[i];return Math.round(sum/(length/2||1))}

function modulus(list,length,u){
 if(!length)return 0
 const cx=middle(list,length,0),cz=middle(list,length,1)
 let i2=0,most=1
 for(let i=0;i<length;i+=2){const s=Math.trunc(((list[i]-cx)*u[0]+(list[i+1]-cz)*u[2])/1024);i2+=s*s;if(Math.abs(s)>most)most=Math.abs(s)}
 return Math.floor(i2/most)
}

export function weakest(inst,piece,wind){
 const m=MATERIALS[inst.material]
 let worst=null
 for(const region of inst.regions){
  for(let j=2;j<region.dims[1]-2;j++){
   const s=cut(inst,region,piece,j)
   if(s.was<16||(s.now===s.was&&s.char<20))continue
   let u=unit(middle(WAS,s.was,0)-middle(NOW,s.now,0),0,middle(WAS,s.was,1)-middle(NOW,s.now,1))
   if(!u[0]&&!u[2])u=wind?[wind.x,0,wind.z]:[1024,0,0]
   const whole=modulus(WAS,s.was,u)||1
   const ratio=Math.floor(Math.floor(modulus(NOW,s.now,u)*1024/whole)*(512-s.char)/512)
   const area=Math.floor(s.now*1024/s.was)
   const push=wind?Math.max(0,along(u,wind.x,0,wind.z))*wind.speed>>10:0
   const demand=Math.floor(m.hold*(1024+push)/1024)
   const load=Math.min(ratio,area)-demand
   if(load<0&&(!worst||load<worst.load))worst={load,y:s.y,u,region,ratio,area}
  }
 }
 return worst
}

function split(inst,index,clip,towards){
 const piece=inst.pieces[index]
 if(inst.pieces.length>=MAX_PIECES||piece.clips.length>=MAX_CLIPS)return null
 inst.pieces[index]={clips:[...piece.clips,{...clip,sgn:-1}],anchored:piece.anchored}
 inst.pieces.push({clips:[...piece.clips,{...clip,sgn:1}],anchored:false})
 return {under:index,over:inst.pieces.length-1,towards,clip}
}

function burntThrough(inst){
 const f=inst.fire,[nx,ny,nz]=FIRE
 let worst=null
 for(let j=0;j<ny;j++){
  let sum=0,count=0,x=0,z=0,weight=0
  for(let k=0;k<nz;k++)for(let i=0;i<nx;i++){
   const at=i+nx*(j+ny*k)
   if(!f.fuel[at]&&!f.char[at]||f.leaf[at])continue
   sum+=f.char[at];count++
  }
  const mean=count?Math.floor(sum/count):0
  if(mean>215&&(!worst||mean>worst.mean))worst={mean,j}
 }
 if(!worst)return
 const y=Math.round(f.y0+(worst.j+.5)*f.dy),s=(worst.j+.5)/ny,[a,b]=f.axis
 const region=buildRegion(inst,[Math.round(a[0]+a[1]*s+a[2]*s*s),Math.max(350,y),Math.round(b[0]+b[1]*s+b[2]*s*s)],false)
 if(region)inst.regions.push(region)
}

export function support(inst,wind,tick){
 const m=MATERIALS[inst.material]
 if(inst.shape!=='bole')return null
 if(inst.fire?.charred&&!inst.regions.length)burntThrough(inst)
 for(let index=0;index<inst.pieces.length;index++){
  const piece=inst.pieces[index]
  if(!piece.anchored||inst.fire?.charred&&piece.clips.some(c=>c.kind===SPLINTER&&c.sgn<0))continue
  const found=weakest(inst,inst.pieces[index],wind)
  if(!found)continue
  const amp=Math.round(found.region.radius*m.fibrous/255*(150-Math.min(100,m.brittle>>1))/270)
  const made=split(inst,index,{n:[0,1024,0],off:found.y,amp,kind:SPLINTER,seed:hashInt(inst.key,tick,found.y)&4095,at:[0,found.y,0]},found.u)
  if(made)return made
 }
 return null
}

function regionFor(inst,point,isLump){
 if(isLump&&!inst.regions.length){const whole=buildRegion(inst,point,false);if(whole)inst.regions.push(whole)}
 for(let n=isLump?1:0;n<inst.regions.length;n++)if(inside(inst.regions[n],point,-40))return inst.regions[n]
 if(inst.regions.length>=MAX_REGIONS)return inst.regions.find(r=>inside(r,point))
 const made=buildRegion(inst,point,isLump)
 if(made)inst.regions.push(made)
 return made
}

const RIPPLE_WIDE=7,RIPPLE_FINE=3,RIPPLE_DEEP=8

function ripple(x,y,z,size,seed){
 const i=Math.floor(x/size),j=Math.floor(y/size),k=Math.floor(z/size),u=Math.trunc((x-i*size)*256/size),v=Math.trunc((y-j*size)*256/size),w=Math.trunc((z-k*size)*256/size)
 const at=(a,b,c)=>(hashInt(i+a,j+b,Math.imul(k+c,31)+seed)&255)-128
 const mix=(a,b,t)=>a+((b-a)*t>>8)
 return mix(mix(mix(at(0,0,0),at(1,0,0),u),mix(at(0,1,0),at(1,1,0),u),v),mix(mix(at(0,0,1),at(1,0,1),u),mix(at(0,1,1),at(1,1,1),u),v),w)
}

function hew(inst,m,index,hit,dir,power,tick){
 const depth=clamp(Math.round(power*2/5),4,110)
 const edge=Math.abs(dir[1])>900?cross([1024,0,0],dir):cross([0,1024,0],dir)
 const normal=cross(dir,edge)
 const up=normal[1]<0?normal.map(v=>-v):normal
 let notch=inst.notches.find(n=>n.index===index&&Math.abs(n.y-hit[1])<150&&(n.x-hit[0])**2+(n.z-hit[2])**2<280**2)
 if(!notch)inst.notches.push(notch={index,x:hit[0],y:hit[1],z:hit[2],count:0})
 notch.count++
 const down=inst.lying||!inst.pieces[index].anchored,mouth=down?Math.min(70,12+notch.count*6):Math.min(150,18+notch.count*13),half=100+hashInt(inst.key,inst.strikes,7)%45,tip=depth+6,seed=hashInt(inst.key,inst.strikes)&4095
 const tilt=hashInt(inst.key,inst.strikes,tick)%141-70+(notch.count%2?-25:25)
 const sx=hit[0],sy=Math.round((hit[1]+notch.y*3)/4),sz=hit[2]
 const removed=carveAll(inst,[sx,sy,sz],Math.max(mouth,half*2,tip)+90,(x,y,z,held)=>{
  const rx=x-sx,ry=y-sy,rz=z-sz
  const s=along(dir,rx,ry,rz),a=along(up,rx,ry,rz),b=along(edge,rx,ry,rz)
  const reach=tip-Math.trunc(tip*Math.min(b*b,half*half)/(half*half*2))
  const flank=Math.trunc(mouth*Math.max(0,reach-s)/tip)+9-Math.abs(a-Math.trunc(s*tilt/1024)-Math.trunc(b*(tilt>>1)/1024)),side=half-Math.abs(b)+Math.min(0,(reach-s)>>1)
  const bound=Math.min(flank+RIPPLE_WIDE+RIPPLE_FINE,side,reach-s+RIPPLE_WIDE)
  if(bound<=held)return bound
  const rough=Math.min(flank+(ripple(x,y,z,48,seed)>>4)+(ripple(x,y>>2,z,17,seed+1)>>5),side)
  return rough<=reach-s-RIPPLE_DEEP?rough:Math.min(rough,reach-s+(ripple(x,y>>2,z,22,seed+2)>>4))
 })
 const grain=inst.lying===1?[1024,0,0]:inst.lying===2?[0,0,1024]:inst.pieces[index].anchored?null:[0,1024,0]
 if(grain&&Math.abs(along(grain,dir[0],dir[1],dir[2]))<600)return {removed,cleave:{n:grain,advance:Math.round(depth*48/m.along)+4,kind:SPLINTER}}
 const cleave=Math.abs(dir[1])>600?{n:edge,advance:Math.round(power*Math.max(40,256-m.across*16)/160)+20}:null
 return {removed,cleave}
}

function chip(inst,m,hit,dir,power){
 const radius=clamp(75+Math.round(power*m.brittle/100),40,240)
 const t=cross(dir,[0,1024,0]),n=cross(t,dir),key=inst.key
 const removed=carveAll(inst,hit,radius+90,(x,y,z)=>{
  const rx=x-hit[0],ry=y-hit[1],rz=z-hit[2]
  const s=along(dir,rx,ry,rz)*2,a=along(n,rx,ry,rz),b=along(t,rx,ry,rz)
  return radius-isqrt(s*s+a*a+b*b)+(hashInt(x>>5,y>>5,z>>5^key)%41)-20
 })
 const lean=hashInt(inst.key,hit[0]>>7,hit[2]>>7)%601-300
 const plane=m.grain>128?unit(1024,lean>>1,lean):unit(t[0]+(lean>>1),lean,t[2])
 return {removed,cleave:{n:plane,advance:Math.round(power*m.brittle/90)+30}}
}

function fissure(inst,m,index,hit,dir,cleave,tick){
 let crack=inst.cracks.find(c=>c.index===index&&Math.abs(along(c.n,hit[0],hit[1],hit[2])-c.off)<220)
 if(!crack)inst.cracks.push(crack={index,n:cleave.n,off:along(cleave.n,hit[0],hit[1],hit[2]),depth:0,o:hit,dir})
 crack.depth+=cleave.advance
 const {n,o,off,depth}=crack,ahead=crack.dir,side=cross(n,dir)
 const gape=Math.max(9,inst.regions[inst.regions.length-1].cell[0]>>1)
 carveAll(inst,hit,depth+60,(x,y,z)=>{
  const rx=x-o[0],ry=y-o[1],rz=z-o[2]
  const s=along(ahead,rx,ry,rz),b=Math.abs(along(side,rx,ry,rz))
  return Math.min(gape-Math.abs(along(n,x,y,z)-off),depth-s,s+40,depth-b)
 })
 const fibre=m.cleave==='fibre'
 const wide=thickness(inst,inst.pieces[index],o,ahead)
 if(wide<40||depth<wide*(fibre&&cleave.kind===SPLINTER?3:4)/5)return null
 const made=split(inst,index,{n,off,amp:fibre?22:Math.round(28*m.brittle/255)+16,kind:cleave.kind??(fibre?CLEFT:CONCHOIDAL),seed:hashInt(inst.key,tick,off)&4095,at:hit},n)
 if(made)inst.cracks=inst.cracks.filter(c=>c!==crack)
 return made
}

function middleAlong(inst,piece,n){
 const region=inst.regions[0],{lo,cell,dims,orig}=region
 let sum=0,count=0
 for(let k=1;k<dims[2];k+=3)for(let j=1;j<dims[1];j+=2)for(let i=1;i<dims[0];i+=3){
  if(orig[i+dims[0]*(j+dims[1]*k)]<=0)continue
  const x=lo[0]+i*cell[0],y=lo[1]+j*cell[1],z=lo[2]+k*cell[2]
  if(!keepsAt(piece,x,y,z))continue
  sum+=along(n,x,y,z);count++
 }
 return {off:count?Math.trunc(sum/count):0,count}
}

function shatter(inst,m,first,hit,dir,tick){
 if(inst.shape!=='lump'||m.cleave!=='conchoidal')return []
 const h=hashInt(inst.key,tick,first.clip.off),tilt=(h%701)-350
 const side=cross(first.clip.n,dir)
 const n=unit(side[0]+Math.trunc(first.clip.n[0]*tilt/1024),side[1]+((h>>>10)%801-400),side[2]+Math.trunc(first.clip.n[2]*tilt/1024))
 const a=middleAlong(inst,inst.pieces[first.over],n),b=middleAlong(inst,inst.pieces[first.under],n)
 const index=a.count>=b.count?first.over:first.under,found=a.count>=b.count?a:b
 if(found.count<12)return []
 const off=found.off+((h>>>5)%121-60)
 const made=split(inst,index,{n,off,amp:first.clip.amp,kind:CONCHOIDAL,seed:(h>>>20)&4095,at:hit},n)
 return made?[made]:[]
}

export function strike(inst,event,wind){
 const m=MATERIALS[inst.material]
 const point=[event.x,event.y,event.z],dir=unit(event.dx,event.dy,event.dz)
 const region=regionFor(inst,point,inst.shape==='lump')
 if(!region)return null
 let index=inst.pieces.findIndex(p=>keeps(p,point))
 if(index<0)index=0
 const from=step(point,dir,-70),piece=inst.pieces[index]
 const hit=surfaceAlong(inst,piece,from,dir,solidAt)??surfaceAlong(inst,piece,from,dir,(body,p)=>body.regions.some(r=>{const at=sample(r,p[0],p[1],p[2]);return at>=0&&r.orig[at]>0}))
 if(!hit)return null
 inst.strikes++
 const tough=m.toughness*(600+m.moisture)/600*(1024+Math.abs(dir[1]))/1024
 const power=Math.max(1,Math.round(event.energy*100/tough))
 const blow=m.cleave==='fibre'?hew(inst,m,index,hit,dir,power,event.tick):chip(inst,m,hit,dir,power)
 const result={kind:'chip',material:inst.material,point:hit,dir,index,split:null,splits:[],removed:blow.removed}
 if(blow.cleave){
  result.kind='crack'
  const made=fissure(inst,m,index,hit,dir,blow.cleave,event.tick)
  if(made){result.split=made;result.splits=[made,...shatter(inst,m,made,hit,dir,event.tick)];result.kind='break'}
 }
 if(!result.split&&inst.pieces[index].anchored){const made=support(inst,wind,event.tick);if(made){result.split=made;result.splits=[made];result.kind='break'}}
 return result
}

export function encodeStrike(body,event){
 const view=new DataView(new ArrayBuffer(16))
 view.setUint32(0,body,true)
 view.setInt16(4,event.x,true);view.setInt16(6,event.y,true);view.setInt16(8,event.z,true)
 view.setInt8(10,Math.round(event.dx*127/1024));view.setInt8(11,Math.round(event.dy*127/1024));view.setInt8(12,Math.round(event.dz*127/1024))
 view.setUint8(13,event.energy);view.setUint16(14,event.tick,true)
 return new Uint8Array(view.buffer)
}

export function decodeStrike(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,16),axis=n=>Math.round(view.getInt8(n)*1024/127)
 return {body:view.getUint32(0,true),event:{x:view.getInt16(4,true),y:view.getInt16(6,true),z:view.getInt16(8,true),dx:axis(10),dy:axis(11),dz:axis(12),energy:view.getUint8(13),tick:view.getUint16(14,true)}}
}

export function stateHash(instances){
 let h=2166136261
 const mix=v=>{h=Math.imul(h^(v|0),16777619)>>>0}
 for(const inst of instances){
  mix(inst.key);mix(inst.material)
  for(const r of inst.regions){for(const v of r.lo)mix(v);for(let i=0;i<CELLS;i++){mix(r.orig[i]);mix(r.carve[i])}}
  for(const p of inst.pieces)for(const c of p.clips){mix(c.sgn);mix(c.off);mix(c.kind);mix(c.seed);for(const v of c.n)mix(v)}
  if(inst.fire)for(let i=0;i<FIRE_CELLS;i++){mix(inst.fire.heat[i]);mix(inst.fire.fuel[i]);mix(inst.fire.char[i]);mix(inst.fire.wet[i])}
 }
 return h.toString(16)
}

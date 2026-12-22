import {MATERIALS} from './materials.js'

export const FIRE=[8,16,8],FIRE_CELLS=1024
const [NX,NY,NZ]=FIRE
const clamp=(v,a,b)=>v<a?a:v>b?b:v

const warp=(d,reach)=>Math.sign(d)*Math.sqrt(Math.min(1,Math.abs(d)/reach))

function stem(triangles,lo,hi){
 const wood=triangles.filter(t=>t[9]!==1),from=wood.length?wood:triangles
 let low=1e9,high=-1e9
 for(const t of from){low=Math.min(low,t[1]);high=Math.max(high,t[1])}
 const points=[.08,.5,.92].map(at=>{
  const y=low+(high-low)*at,band=Math.max(120,(high-low)*.08)
  let x=0,z=0,n=0
  for(const t of from){if(Math.abs(t[1]-y)>band)continue;x+=t[0];z+=t[2];n++}
  return n?[x/n,z/n]:[(lo[0]+hi[0])/2,(lo[2]+hi[2])/2]
 })
 const t0=(low+(high-low)*.08-lo[1])/(hi[1]-lo[1]||1),t2=(low+(high-low)*.92-lo[1])/(hi[1]-lo[1]||1),t1=(t0+t2)/2
 return [0,1].map(k=>{
  const [p,q,r]=[points[0][k],points[1][k],points[2][k]]
  const s01=(q-p)/(t1-t0||1),s12=(r-q)/(t2-t1||1),c=(s12-s01)/(t2-t0||1),b=s01-c*(t0+t1)
  return [Math.round(p-b*t0-c*t0*t0),Math.round(b),Math.round(c)]
 })
}

export function fireIndex(f,x,y,z){
 const j=Math.floor((y-f.y0)/f.dy)
 if(j<0||j>=NY)return -1
 const t=(y-f.y0)/(f.dy*NY),[a,b]=f.axis
 const u=warp(x-(a[0]+a[1]*t+a[2]*t*t),f.reach[0]),w=warp(z-(b[0]+b[1]*t+b[2]*t*t),f.reach[1])
 return Math.min(NX-1,Math.floor((u+1)*NX/2))+NX*(j+NY*Math.min(NZ-1,Math.floor((w+1)*NZ/2)))
}

export function createFire(inst,toWorld){
 const m=MATERIALS[inst.material],triangles=inst.triangles.all??inst.triangles
 const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]
 for(const t of triangles)for(let k=0;k<9;k++){const a=k%3;if(t[k]<lo[a])lo[a]=t[k];if(t[k]>hi[a])hi[a]=t[k]}
 const y0=lo[1],dy=Math.max(1,Math.ceil((hi[1]-lo[1]+2)/NY)),axis=stem(triangles,lo,hi),reach=[1,1]
 for(const t of triangles)for(let k=0;k<9;k+=3){
  const s=(t[k+1]-y0)/(dy*NY)
  for(let a=0;a<2;a++){const c=axis[a];reach[a]=Math.max(reach[a],Math.ceil(Math.abs(t[k+a*2]-(c[0]+c[1]*s+c[2]*s*s)))+2)}
 }
 const frame={y0,dy,axis,reach}
 const fuel=new Int32Array(FIRE_CELLS),wood=new Int32Array(FIRE_CELLS),leaf=new Uint8Array(FIRE_CELLS)
 for(const t of triangles){
  const long=Math.max(Math.abs(t[3]-t[0])+Math.abs(t[4]-t[1])+Math.abs(t[5]-t[2]),Math.abs(t[6]-t[0])+Math.abs(t[7]-t[1])+Math.abs(t[8]-t[2]))
  const count=clamp(Math.round(long/220),1,4),isLeaf=t[9]===1,amount=isLeaf?18:60
  for(let n=0;n<count;n++){
   const u=(n+1)/(count+2),v=(count-n)/(count+2),w=1-u-v
   const at=fireIndex(frame,Math.round(t[0]*w+t[3]*u+t[6]*v),Math.round(t[1]*w+t[4]*u+t[7]*v),Math.round(t[2]*w+t[5]*u+t[8]*v))
   if(at<0)continue
   fuel[at]+=amount
   if(!isLeaf)wood[at]+=amount
  }
 }
 const heat=new Int32Array(FIRE_CELLS),wet=new Int32Array(FIRE_CELLS),char=new Uint8Array(FIRE_CELLS),world=new Int32Array(FIRE_CELLS*3)
 for(let at=0;at<FIRE_CELLS;at++){
  leaf[at]=fuel[at]>0&&wood[at]*2<fuel[at]?1:0
  if(fuel[at]){fuel[at]=Math.min(leaf[at]?260:m.fuel*14,leaf[at]?fuel[at]:fuel[at]*2+600);wet[at]=leaf[at]?m.moisture>>1:m.moisture}
 }
 return placeFire({y0,dy,axis,reach,fuel,leaf,heat,wet,char,world,next:new Int32Array(FIRE_CELLS),power:new Uint8Array(FIRE_CELLS),charred:false,burning:0,warm:false,version:1,steps:0},toWorld)
}

export function placeFire(f,toWorld){
 const box=f.box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]
 for(let at=0;at<FIRE_CELLS;at++){
  const i=at%NX,j=Math.floor(at/NX)%NY,k=Math.floor(at/(NX*NY))
  const s=(j+.5)/NY,out=[0,f.y0+(j+.5)*f.dy,0]
  for(let a=0;a<2;a++){const c=f.axis[a],u=((a?k:i)+.5)*2/(a?NZ:NX)-1;out[a*2]=c[0]+c[1]*s+c[2]*s*s+Math.sign(u)*u*u*f.reach[a]}
  const p=toWorld(out)
  for(let a=0;a<3;a++){const mm=f.world[at*3+a]=Math.round(p[a]*1000);box[a]=Math.min(box[a],mm);box[a+3]=Math.max(box[a+3],mm)}
 }
 return f
}

export function charAt(inst,x,y,z){
 const f=inst.fire
 if(!f)return 0
 const at=fireIndex(f,x,y,z)
 if(at<0)return 0
 return f.char[at]||f.fuel[at]?f.char[at]:-1
}

const distance2=(f,at,centre)=>{const dx=f.world[at*3]-centre[0],dy=f.world[at*3+1]-centre[1],dz=f.world[at*3+2]-centre[2];return dx*dx+dy*dy+dz*dz}

export function heatCells(inst,centre,radius,heat){
 const f=inst.fire
 let found=0,best=-1,near=1e18
 for(let at=0;at<FIRE_CELLS;at++){
  if(!f.fuel[at])continue
  const d=distance2(f,at,centre)
  if(d<near){near=d;best=at}
  if(d<radius*radius){f.heat[at]=Math.min(1600,f.heat[at]+heat);f.wet[at]=0;found++}
 }
 if(!found&&best>=0){f.heat[best]=heat;f.wet[best]=0;found=1}
 f.warm=found>0||f.warm
 return found
}

export function radiate(inst,hits,radius){
 const f=inst.fire,{box,world,fuel}=f,near=[],r2=radius*radius
 for(let n=0;n<hits.length;n+=4){
  let gap=0
  for(let a=0;a<3;a++){const past=Math.max(box[a]-hits[n+a],0,hits[n+a]-box[a+3]);gap+=past*past}
  if(gap<r2)near.push(hits[n],hits[n+1],hits[n+2],hits[n+3])
 }
 if(!near.length)return
 for(let at=0;at<FIRE_CELLS;at++){
  if(!fuel[at])continue
  const x=world[at*3],y=world[at*3+1],z=world[at*3+2]
  let heat=f.heat[at]
  for(let n=0;n<near.length&&(heat<1600||!f.warm);n+=4){
   const dx=x-near[n],dy=y-near[n+1],dz=z-near[n+2]
   if(dx*dx+dy*dy+dz*dz>=r2)continue
   heat=Math.min(1600,heat+near[n+3])
   f.warm=true
  }
  f.heat[at]=heat
 }
}

const STEPS=6,DI=[1,-1,0,0,0,0],DJ=[0,0,1,-1,0,0],DK=[0,0,0,0,1,-1],STRIDE=[1,-1,NX,-NX,NX*NY,-NX*NY],weights=new Int32Array(STEPS)

export function stepFire(inst,wind){
 const f=inst.fire
 if(!f||!f.warm)return 0
 const m=MATERIALS[inst.material],{heat,next,fuel,wet,char,leaf,power}=f
 next.set(heat)
 const pace=Math.max(1,Math.round(m.density/240)),grow=++f.steps%pace?0:1
 const push=(wind.x*wind.speed)>>10,side=(wind.z*wind.speed)>>10
 weights[0]=40+(push>>1);weights[1]=40-(push>>2);weights[2]=104;weights[3]=20;weights[4]=40+(side>>1);weights[5]=40-(side>>2)
 for(let at=0;at<FIRE_CELLS;at++){
  if(heat[at]<=60)continue
  const i=at%NX,j=(at/NX|0)%NY,k=at/(NX*NY)|0
  for(let s=0;s<STEPS;s++){
   const a=i+DI[s],b=j+DJ[s],c=k+DK[s]
   if(a<0||b<0||c<0||a>=NX||b>=NY||c>=NZ)continue
   const to=at+STRIDE[s]
   if(!fuel[to]&&!DJ[s])continue
   const flow=Math.trunc((heat[at]-heat[to])*weights[s]/640)
   if(flow>0){next[to]+=flow;next[at]-=flow>>1}
  }
 }
 let burning=0,warm=false
 for(let at=0;at<FIRE_CELLS;at++){
  let h=next[at]
  power[at]=0
  if(wet[at]>0&&h>380){const dry=Math.min(wet[at],1+((h-380)>>5));wet[at]-=dry;h-=dry*7}
  if(wet[at]<=0&&fuel[at]>0&&h>=(leaf[at]?m.ignition-140:m.ignition)){
   const rate=Math.min(fuel[at],leaf[at]?9:3+(m.flammability>>6))
   fuel[at]-=rate
   char[at]=Math.min(255,char[at]+(leaf[at]?rate*4:grow))
   f.charred=true
   h+=rate*(leaf[at]?48:66)*(128+m.flammability)/256|0
   power[at]=clamp(leaf[at]?110+rate*12:80+(fuel[at]>>3),0,255)
   burning++
  }
  h=Math.min(1600,h-(h>>4)-3)
  heat[at]=Math.max(0,h)
  if(heat[at]>60)warm=true
 }
 f.burning=burning
 f.warm=warm
 f.version++
 return burning
}

export function emitters(inst,out){
 const f=inst.fire
 if(!f||!f.burning)return
 for(let k=0;k<NZ;k+=2)for(let j=0;j<NY;j+=2)for(let i=0;i<NX;i+=2){
  let power=0,x=0,y=0,z=0,leafy=0
  for(let n=0;n<8;n++){
   const at=i+(n&1)+NX*(j+(n>>1&1)+NY*(k+(n>>2&1))),p=f.power[at]
   if(!p)continue
   power+=p;x+=f.world[at*3]*p;y+=f.world[at*3+1]*p;z+=f.world[at*3+2]*p;leafy+=f.leaf[at]*p
  }
  if(power)out.push({inst,x:x/power/1000,y:y/power/1000,z:z/power/1000,power:Math.min(1,power/600),leaf:leafy/power,radius:Math.min(.55,.13+Math.sqrt(power)/170)})
 }
}

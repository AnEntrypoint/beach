import {createHash} from 'node:crypto'
import {writeFileSync} from 'node:fs'

const BOTTOM=6360,TOP=6460,EYE=BOTTOM+.16
const RAYLEIGH=[.005802,.013558,.0331],MIE=.003996,MIE_EXT=.00444,OZONE=[.00065,.001881,.000085]
const SUN=[1.474,1.8504,1.91198],ALBEDO=.3,G=.8
const sunRaw=[.1836,.0668,-.9807],sunLength=Math.hypot(...sunRaw),SUN_MU=sunRaw[1]/sunLength

const density=h=>[Math.exp(-h/8),Math.exp(-h/1.2),Math.max(0,1-Math.abs(h-25)/15)]
function medium(r){
 const [dr,dm,dz]=density(Math.max(0,r-BOTTOM))
 const scatterR=RAYLEIGH.map(v=>v*dr),scatterM=MIE*dm
 return {scatterR,scatterM,extinct:scatterR.map((v,c)=>v+MIE_EXT*dm+OZONE[c]*dz)}
}
const toTop=(r,mu)=>-r*mu+Math.sqrt(Math.max(0,r*r*(mu*mu-1)+TOP*TOP))
const hitsGround=(r,mu)=>mu<0&&r*r*(mu*mu-1)+BOTTOM*BOTTOM>=0
const toGround=(r,mu)=>-r*mu-Math.sqrt(Math.max(0,r*r*(mu*mu-1)+BOTTOM*BOTTOM))

function marchDepth(r,mu,steps){
 const far=toTop(r,mu),depth=[0,0,0]
 let last=0
 for(let i=0;i<steps;i++){
  const next=far*((i+1)/steps)**2,step=next-last,t=last+step/2
  last=next
  const at=medium(Math.sqrt(r*r+t*t+2*r*mu*t))
  for(let c=0;c<3;c++)depth[c]+=at.extinct[c]*step
 }
 return depth
}

function table(width,height,fill){
 const data=Array.from({length:width*height},(_,i)=>fill((i%width)/(width-1),Math.floor(i/width)/(height-1)))
 return (u,v)=>{
  const x=Math.min(1,Math.max(0,u))*(width-1),y=Math.min(1,Math.max(0,v))*(height-1)
  const i=Math.min(width-2,Math.floor(x)),j=Math.min(height-2,Math.floor(y)),a=x-i,b=y-j
  const at=(p,q)=>data[p+width*q]
  return at(i,j).map((v00,c)=>(v00*(1-a)+at(i+1,j)[c]*a)*(1-b)+(at(i,j+1)[c]*(1-a)+at(i+1,j+1)[c]*a)*b)
 }
}

const height=v=>BOTTOM+v*v*(TOP-BOTTOM)
const heightV=r=>Math.sqrt(Math.max(0,r-BOTTOM)/(TOP-BOTTOM))
const horizonMu=r=>-Math.sqrt(Math.max(0,1-(BOTTOM/r)**2))
const muOf=(u,r)=>{const h=horizonMu(r);return h+u*u*(1-h)}
const muU=(mu,r)=>{const h=horizonMu(r);return Math.sqrt(Math.max(0,mu-h)/(1-h))}

const depthTable=table(192,48,(u,v)=>{const r=height(v);return marchDepth(r,muOf(u,r),96)})
const transmit=(r,mu)=>hitsGround(r,mu)?[0,0,0]:depthTable(muU(mu,r),heightV(r)).map(d=>Math.exp(-d))

const spheres=[]
for(let i=0;i<64;i++){
 const y=1-2*(i+.5)/64,s=Math.sqrt(1-y*y),a=i*Math.PI*(3-Math.sqrt(5))
 spheres.push([s*Math.cos(a),y,s*Math.sin(a)])
}

function bounce(r,sunMu){
 const second=[0,0,0],transfer=[0,0,0],sun=[Math.sqrt(1-sunMu*sunMu),sunMu,0]
 for(const way of spheres){
  const mu=way[1],ground=hitsGround(r,mu),far=ground?toGround(r,mu):toTop(r,mu),steps=24,through=[1,1,1]
  for(let i=0;i<steps;i++){
   const step=far/steps,t=(i+.5)*step
   const p=[way[0]*t,r+way[1]*t,way[2]*t],rr=Math.hypot(...p),at=medium(rr)
   const local=(p[0]*sun[0]+p[1]*sun[1])/rr,lit=transmit(rr,local)
   for(let c=0;c<3;c++){
    const scatter=at.scatterR[c]+at.scatterM,kept=Math.exp(-at.extinct[c]*step)
    const integral=(1-kept)/Math.max(at.extinct[c],1e-9)
    second[c]+=through[c]*scatter*lit[c]*integral/(4*Math.PI)/spheres.length
    transfer[c]+=through[c]*scatter*integral/spheres.length
    through[c]*=kept
   }
  }
  if(ground){
   const p=[way[0]*far,r+way[1]*far,way[2]*far],rr=Math.hypot(...p),local=(p[0]*sun[0]+p[1]*sun[1])/rr,lit=transmit(BOTTOM+.001,local)
   for(let c=0;c<3;c++)second[c]+=through[c]*lit[c]*Math.max(0,local)*ALBEDO/Math.PI/spheres.length
  }
 }
 return second.map((v,c)=>v/(1-transfer[c]))
}
const bounceTable=table(32,32,(u,v)=>bounce(height(v)+.001,u*2-1))

function along(mu,nu,marks){
 const out=[],light=[0,0,0],through=[1,1,1]
 const rayleigh=3/(16*Math.PI)*(1+nu*nu),shape=1+G*G-2*G*nu
 const mie=3/(8*Math.PI)*(1-G*G)*(1+nu*nu)/((2+G*G)*shape**1.5)
 let last=0
 for(const mark of marks){
  const steps=8
  for(let i=0;i<steps;i++){
   const step=(mark-last)/steps,t=last+(i+.5)*step
   const r=Math.sqrt(EYE*EYE+t*t+2*EYE*mu*t),at=medium(r)
   const local=Math.min(1,Math.max(-1,(EYE*SUN_MU+t*nu)/r)),lit=transmit(r,local),many=bounceTable((local+1)/2,heightV(r))
   for(let c=0;c<3;c++){
    const source=(at.scatterR[c]*rayleigh+at.scatterM*mie)*lit[c]+(at.scatterR[c]+at.scatterM)*many[c]
    const kept=Math.exp(-at.extinct[c]*step)
    light[c]+=through[c]*source*(1-kept)/Math.max(at.extinct[c],1e-9)
    through[c]*=kept
   }
  }
  last=mark
  out.push({light:light.map((v,c)=>v*SUN[c]),through:[...through]})
 }
 return out
}

const half=new Float32Array(1),bits=new Uint32Array(half.buffer)
function half16(value){
 half[0]=value
 const x=bits[0],sign=(x>>>16)&0x8000,exponent=((x>>>23)&255)-112,mantissa=x&0x7fffff
 if(exponent<=0){
  if(exponent<-10)return sign
  return sign|(((mantissa|0x800000)>>>(14-exponent))+1>>>1)
 }
 return sign|Math.min(0x7bff,(exponent<<10)+((mantissa+0x1000)>>>13))
}

const SKY_WIDTH=128,SKY_HEIGHT=192,AIR_WIDTH=32,AIR_DISTANCES=32,AIR_FAR=64
const texels=new Uint16Array((SKY_WIDTH*SKY_HEIGHT+AIR_WIDTH*AIR_DISTANCES*2)*4)
const put=(index,rgb)=>[...rgb,1].forEach((v,c)=>{texels[index*4+c]=half16(v)})
const flat=Math.sqrt(1-SUN_MU*SUN_MU)
const facing=(u,mu)=>{const azimuth=u*u*Math.PI;return Math.sqrt(1-mu*mu)*flat*Math.cos(azimuth)+mu*SUN_MU}

for(let j=0;j<SKY_HEIGHT;j++){
 const v=j/(SKY_HEIGHT-1),mu=Math.sin(v*v*Math.PI/2)
 for(let i=0;i<SKY_WIDTH;i++){
  const far=toTop(EYE,mu),marks=Array.from({length:16},(_,k)=>far*((k+1)/16)**2)
  put(i+SKY_WIDTH*j,along(mu,facing(i/(SKY_WIDTH-1),mu),marks).at(-1).light)
 }
}
const base=SKY_WIDTH*SKY_HEIGHT
for(let i=0;i<AIR_WIDTH;i++){
 const marks=Array.from({length:AIR_DISTANCES},(_,k)=>AIR_FAR*((k+1)/AIR_DISTANCES)**2)
 along(.006,facing(i/(AIR_WIDTH-1),.006),marks).forEach((at,k)=>{
  put(base+i+AIR_WIDTH*k,at.light)
  put(base+i+AIR_WIDTH*(AIR_DISTANCES+k),at.through)
 })
}

const bytes=Buffer.from(texels.buffer)
const name='value.'+createHash('sha256').update(bytes).digest('hex')+'.bin'
writeFileSync(new URL('../game/cdn/'+name,import.meta.url),bytes)
const chroma=transmit(EYE,SUN_MU)
console.log(JSON.stringify({name,bytes:bytes.length,skyBytes:SKY_WIDTH*SKY_HEIGHT*8,sunTransmit:chroma,zenith:along(1,SUN_MU,[toTop(EYE,1)])[0].light,towardSun:along(.01,facing(0,.01),Array.from({length:16},(_,k)=>toTop(EYE,.01)*((k+1)/16)**2)).at(-1).light,awaySun:along(.01,facing(1,.01),Array.from({length:16},(_,k)=>toTop(EYE,.01)*((k+1)/16)**2)).at(-1).light}))

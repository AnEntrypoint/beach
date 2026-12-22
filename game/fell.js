import {trees,sand,aim,ground,placeLocal,toLocal,eachTriangle,LEAF_KINDS} from './walk.js'
import {shoreTrees} from './groveData.js'
import {MATERIALS} from './materials.js'
import * as matter from './breakage.js'
import {RECS,REC,EMIT,EMITTERS,CHIP,CHIPS,CHARS,LIGHTS,GRIDS,GRID_SLOTS,GRID_SIZE,TOTAL,SHADE,SHADES,BROKEN,BROKEN_MAX,breakShader} from './breakView.js'
import {fireShader} from './fireView.js'
import {plantsAround,sway,packPlaced,placedData} from './placement.js'
import {createTimeline,keyOf,materialAt,WIND,HZ} from './world.js'
import {cursorPoint} from './cursor.js'
import {loadWorld,saveWorld,clearWorld} from './store.js'
import {strikeSound,breakSound,crashSound,crackleSound,igniteSound} from './breakSound.js'

export {WIND}
export const fellData=new Float32Array(TOTAL*4)
const words=new Uint32Array(fellData.buffer)
export const fellBuffers={fellGW:fellData}
export const fellTextures={flameView:{format:'rgba16float',size:.5},brokenView:{format:'rgba16float',size:1}}
export const fellShader=breakShader+fireShader
const STRIKE_ENERGY=60,IGNITE_REACH=9,STRIKE_REACH=3.4,DAB_SECONDS=.25,DAB_TICK=.0372,SETTLE=20,SAVE_EVERY=5,MODEL_PLANTS=27

const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const scaleOf=tree=>tree.size*1000
const millimetres=(tree,p)=>p.map(v=>Math.round(v*scaleOf(tree)))

let gridsUsed=0,clock=0,version=1,seen=1
let views=new Map()
const chips=[]
const geometries=new Map()
const STILL={px:0,py:0,pz:0,q:[0,0,0,1],tx:0,ty:0,tz:0}

function geometry(tree){
 const cache=tree.start+','+keyOf(tree)
 let wood=geometries.get(cache)
 if(wood)return wood
 const all=[],stone=materialAt(tree).shape==='lump',k=scaleOf(tree)
 wood=[]
 eachTriangle(tree.start,tree.end,null,(ax,ay,az,ux,uy,uz,vx,vy,vz,kind)=>{
  const leaf=LEAF_KINDS.has(kind)
  const t=[ax,ay,az,ax+ux,ay+uy,az+uz,ax+vx,ay+vy,az+vz].map(v=>Math.round(v*k))
  t.push(leaf?1:0)
  all.push(t)
  if(!leaf&&(stone||kind!==10))wood.push(t)
 })
 wood.all=all
 geometries.set(cache,wood)
 return wood
}

export const loaded=()=>{for(let k=0;k<MODEL_PLANTS;k++)if(!shoreTrees[k*4])return false;return true}
const land={place:(x,z)=>plantsAround(x,z,shoreTrees),geometry}

let timeline=createTimeline({land})
let tier=0,store=null,dirty=false,sinceSave=0

const localBus={
 elapsed:0,serial:0,
 time(){return this.elapsed},
 emit(type,fields){return {author:0,seq:++this.serial,time:Math.round(this.elapsed*1000),type,yaw:0,tilt:0,power:0,...fields}},
}
let bus=localBus

export function connect(next){bus=next}

export function ingest(event,fresh=true){
 if(event.type==='dig'||event.type==='reset'){sand.apply(event);return}
 if((event.type==='damage'||event.type==='ignite')&&timeline.insert(event,fresh))dirty=true
}

export function replace(events){
 sand.clear()
 for(const event of events)if(event.type==='dig'||event.type==='reset')sand.apply(event)
 timeline.replace(events.filter(event=>event.type==='damage'||event.type==='ignite'))
 dirty=true
}

export function openWorld({name='',seed=0,quality=0,fresh=false}){
 tier=quality
 store=name
 timeline=createTimeline({land,seed})
 if(fresh&&name!==null)clearWorld(name)
 const saved=name===null?null:loadWorld(name)
 if(!saved)return null
 localBus.elapsed=saved.clock
 localBus.serial=saved.events.reduce((top,event)=>event.author?top:Math.max(top,event.seq),0)
 for(const event of saved.events)ingest(event,false)
 dirty=false
 return saved
}

export function persist(){
 if(store===null)return
 const events=timeline.events()
 if(events.length)saveWorld(store,{clock:bus.time(),saved:Date.now(),events})
 dirty=false
}

function refreshTrees(view,seconds){
 const world=timeline.world
 trees.length=0
 for(const tree of plantsAround(view.x,view.z,shoreTrees)){
  const state=world.states.get(keyOf(tree))
  sway(tree,seconds)
  tree.y+=sand.height(tree.x,tree.z)
  if(state){
   const {inst}=state
   if(inst.regions.length||inst.fire)tree.y=state.tree.y
   if(inst.pieces.length>1||inst.fire?.burning){tree.bx=0;tree.bz=0}
   if(inst.pieces.length>1||inst.regions.length){
    const at=viewOf(state)
    if(at.partsAt!==state.revision){at.partsAt=state.revision;at.parts=partsOf(state)}
    tree.parts=at.parts
   }
  }
  trees.push(tree)
 }
}

function viewOf(state){
 let found=views.get(state)
 if(!found)views.set(state,found={grids:[],sent:[],fireSent:0,slot:-1,settle:SETTLE,revision:0,partsAt:0,parts:null})
 return found
}

function partsOf(state){
 const {inst,tree}=state,k=scaleOf(tree)
 return inst.pieces.map((piece,index)=>{
  const mm=p=>[p[0]*k,p[1]*k,p[2]*k]
  return {
   pose:state.motions[index],
   keep:p=>{const q=mm(p);return matter.keeps(piece,q)&&!matter.carvedAt(inst,q)},
   march:(o,d,limit)=>{
    if(!inst.regions.length)return -1
    const length=Math.hypot(...d)
    for(let s=0;s<limit*length;s+=.012/tree.size){
     const t=s/length,q=mm([o[0]+d[0]*t,o[1]+d[1]*t,o[2]+d[2]*t])
     if(matter.solidAt(inst,q)&&matter.keeps(piece,q))return t
    }
    return -1
   },
  }
 })
}

export function eyeOf(view){return [view.x,ground(view.x,view.z)+1.55,view.z]}
export function lookOf(view){return [Math.sin(view.yaw)*Math.cos(view.tilt),-Math.sin(view.tilt),-Math.cos(view.yaw)*Math.cos(view.tilt)]}

function spray(point,back,material,count){
 const floor=ground(point[0],point[2])
 for(let i=0;i<count;i++){
  const r=()=>Math.random()*2-1
  const speed=.8+Math.random()*2.2
  const v=[back[0]*speed+r()*1.1,back[1]*speed+.6+Math.random()*1.8,back[2]*speed+r()*1.1]
  const fall=Math.max(.01,point[1]-floor-.01)
  const size=(.008+Math.random()*Math.random()*.024)*(material.shape==='lump'?-.8:1.1)
  chips.push({at:point,v,born:clock,size,land:(v[1]+Math.sqrt(v[1]*v[1]+19.6*fall))/9.8,color:(i%3?material.face:material.bark).map(c=>(c/255)**2.2)})
 }
 while(chips.length>CHIPS)chips.shift()
}

function perform({kind,state,result}){
 const material=MATERIALS[state.inst.material]
 if(kind==='crash'){crashSound(material);viewOf(state).hit=clock}
 else if(kind==='ignite')igniteSound()
 else if(kind==='break')breakSound(MATERIALS[state.inst.material])
 else if(kind==='strike'){
  const index=result.split?result.split.under:result.index
  const where=result.point.map(v=>v/scaleOf(state.tree)),back=result.dir.map(v=>-v/1024)
  const at=placeLocal(state.tree,where,{pose:state.motions[index]})
  const from=placeLocal(state.tree,[where[0]+back[0],where[1]+back[1],where[2]+back[2]],{pose:state.motions[index]})
  const away=[from[0]-at[0],from[1]-at[1],from[2]-at[2]],length=Math.hypot(...away)||1
  spray(at,away.map(v=>v/length),MATERIALS[result.material],result.kind==='chip'?14:22)
  strikeSound(MATERIALS[result.material])
 }
}

export function aimStrike(origin,direction,energy=STRIKE_ENERGY){
 const hit=aim(origin,direction,STRIKE_REACH,kind=>!LEAF_KINDS.has(kind))
 if(!hit)return null
 const {tree}=hit,part={pose:hit.part?.pose??null}
 const a=toLocal(tree,origin,part),b=toLocal(tree,[origin[0]+direction[0],origin[1]+direction[1],origin[2]+direction[2]],part)
 const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=Math.hypot(...d)
 const [x,y,z]=millimetres(tree,hit.local)
 return matter.encodeStrike(keyOf(tree),{x,y,z,dx:Math.round(d[0]/l*1024),dy:Math.round(d[1]/l*1024),dz:Math.round(d[2]/l*1024),energy,tick:Math.floor(bus.time()*HZ)&65535})
}

export function aimIgnite(origin,direction){
 const hit=aim(origin,direction,IGNITE_REACH,kind=>kind!==10)
 if(!hit||!materialAt(hit.tree).flammability)return null
 const {tree,point}=hit
 return matter.encodeStrike(keyOf(tree),{x:Math.round((point[0]-tree.x)*1000),y:Math.round(point[1]*1000),z:Math.round((point[2]-tree.z)*1000),dx:0,dy:0,dz:0,energy:0,tick:Math.floor(bus.time()*HZ)&65535})
}

function send(type,view,bytes){
 if(!bytes)return false
 const event=bus.emit(type,{x:Math.round(view.x*100)/100,z:Math.round(view.z*100)/100,yaw:view.yaw,tilt:view.tilt,bytes})
 if(!event)return false
 ingest(event)
 return true
}

export const chop=view=>send('damage',view,aimStrike(eyeOf(view),lookOf(view)))
export const ignite=view=>send('ignite',view,aimIgnite(eyeOf(view),lookOf(view)))

let dug=0,sign=0,cursor=null,wasReset=false

function dig(dt,tool,reset){
 if(reset&&!wasReset){
  dug=0
  const event=bus.emit('reset',{x:0,z:0})
  if(event)ingest(event)
 }
 wasReset=Boolean(reset)
 const digging=tool.digging
 if(dug>0&&(dug>=DAB_SECONDS||Math.sign(digging)!==sign)){
  const event=bus.emit('dig',{...cursor,tilt:sign,power:Math.round(dug*100)})
  if(event)ingest(event)
  dug=0
 }
 if(digging){
  sign=Math.sign(digging)
  cursor=cursorPoint(tool,ground)
  dug=Math.min(1,dug+Math.min(dt,DAB_TICK))
 }
}

function packGrid(state,n){
 const region=state.inst.regions[n],at=viewOf(state)
 if(at.grids[n]===undefined){if(gridsUsed>=GRID_SLOTS)return null;at.grids[n]=gridsUsed++;at.sent[n]=0}
 const base=GRIDS+at.grids[n]*GRID_SIZE
 if(at.sent[n]!==region.version){
  at.sent[n]=region.version
  const {orig,carve}=region
  for(let i=0;i<matter.CELLS;i++)words[base*4+i]=(orig[i]+16000)|((carve[i]+16000)<<16)
  return {base,fresh:true}
 }
 return {base,fresh:false}
}

function damaged(state,region){
 const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]
 if(region.boundsAt!==region.version){
  const [nx,ny,nz]=region.dims,a=[1e9,1e9,1e9],b=[-1e9,-1e9,-1e9]
  for(let i=0;i<matter.CELLS;i++)if(region.carve[i]>0){const c=[i%nx,Math.floor(i/nx)%ny,Math.floor(i/(nx*ny))];for(let k=0;k<3;k++){a[k]=Math.min(a[k],c[k]);b[k]=Math.max(b[k],c[k])}}
  region.boundsAt=region.version;region.carvedLo=a;region.carvedHi=b
 }
 for(let k=0;k<3;k++){lo[k]=region.lo[k]+(region.carvedLo[k]-1)*region.cell[k];hi[k]=region.lo[k]+(region.carvedHi[k]+2)*region.cell[k]}
 const end=k=>region.lo[k]+region.cell[k]*region.dims[k]
 for(const piece of state.inst.pieces)for(const c of piece.clips){
  if(Math.abs(c.n[1])>1000){
   lo[1]=Math.min(lo[1],c.off-c.amp*2.6-8);hi[1]=Math.max(hi[1],c.off+c.amp*2.6+8);lo[0]=region.lo[0];lo[2]=region.lo[2];hi[0]=end(0);hi[2]=end(2)
  }else for(let k=0;k<3;k++){lo[k]=region.lo[k];hi[k]=end(k)}
 }
 const inside=(v,k)=>clamp(v,region.lo[k],end(k)),low=lo.map(inside),high=hi.map(inside)
 for(const k of [0,2]){const a=matter.slid(region,low[1],k/2),b=matter.slid(region,high[1],k/2);low[k]+=Math.min(a,b);high[k]+=Math.max(a,b)}
 return [low,high]
}

const colour=c=>[c[0]/255,c[1]/255,c[2]/255]

function shapeOf(state,at){
 const {inst}=state,key=inst.pieces.length+':'+inst.pieces.map(p=>p.clips.length).join()
 if(at.shapeKey===key)return at.shapes
 at.shapeKey=key
 return at.shapes=inst.pieces.map(piece=>{
  const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9],crown=[0,0,0],leaves=[]
  for(const t of inst.triangles.all){
   const mid=[(t[0]+t[3]+t[6])/3,(t[1]+t[4]+t[7])/3,(t[2]+t[5]+t[8])/3]
   const loose=inst.pieces.length===1
   if(!loose&&!matter.keeps(piece,mid))continue
   for(let n=0;n<9;n+=3)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],t[n+k]);hi[k]=Math.max(hi[k],t[n+k])}
   if(t[9]){leaves.push(mid);for(let k=0;k<3;k++)crown[k]+=mid[k]}
  }
  if(lo[0]>hi[0])return null
  const centre=crown.map(v=>v/Math.max(1,leaves.length))
  const radius=leaves.reduce((r,p)=>Math.max(r,Math.hypot(p[0]-centre[0],p[1]-centre[1],p[2]-centre[2])),1)
  return {lo,hi,leaves:leaves.length,centre,radius}
 })
}

const WOBBLE=2.5

function packBroken(list){
 const entries=[],total=[[1e9,1e9,1e9],[-1e9,-1e9,-1e9]]
 for(const {tree,state,at} of list){
  const k=scaleOf(tree)
  shapeOf(state,at).forEach((shape,index)=>{
   if(!shape||entries.length>=BROKEN_MAX)return
   const pose=state.motions[index],part={pose}
   const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]
   for(let c=0;c<8;c++){
    const corner=[0,1,2].map(n=>((c>>n)&1?shape.hi[n]+30:shape.lo[n]-30)/k)
    const p=placeLocal(tree,corner,part)
    for(let n=0;n<3;n++){lo[n]=Math.min(lo[n],p[n]);hi[n]=Math.max(hi[n],p[n])}
   }
   let bend=[0,0,0,0],crown=[0,0,0,1]
   if(pose&&shape.leaves){
    const middle=placeLocal(tree,shape.centre.map(v=>v/k),part),floor=ground(middle[0],middle[2])
    const since=at.hit===undefined?WOBBLE:clock-at.hit
    const sag=since<WOBBLE?.45*Math.exp(-2.2*since)*Math.sin(11*since):0
    const lift=Math.max(0,floor-lo[1])+.4
    const tip=clamp((2*Math.acos(Math.min(1,Math.abs(pose.q[3])))-.35)/1,0,1),droop=.62*tip
    if(lo[1]<floor+.6||sag||droop){
     bend=[floor,lift,sag,1+droop];lo[1]=Math.min(lo[1],floor-.1);crown=[...shape.centre.map(v=>v/1000),shape.radius/1000]
     hi[1]+=lift;lo[1]-=Math.abs(sag);for(const n of [0,2]){lo[n]-=.3;hi[n]+=.3}
    }
   }else if(!pose){for(const n of [0,2]){lo[n]-=.02*tree.size+.05;hi[n]+=.02*tree.size+.05}}
   for(let n=0;n<3;n++){total[0][n]=Math.min(total[0][n],lo[n]);total[1][n]=Math.max(total[1][n],hi[n])}
   entries.push([...lo,tree.j,...hi,index,...bend,...crown])
  })
 }
 fellData.set([entries.length,...total[0],...total[1],0],BROKEN*4)
 entries.forEach((entry,n)=>fellData.set(entry,(BROKEN+2+4*n)*4))
 return (2+4*entries.length)*4
}

function packRecord(state,uploads){
 const {inst,tree,record}=state,at=(RECS+record*REC)*4,m=MATERIALS[inst.material],k=scaleOf(tree)
 const set=(n,values)=>fellData.set(values,at+n*4)
 fellData.fill(0,at,at+REC*4)
 let regions=0
 inst.regions.forEach((region,n)=>{
  const grid=packGrid(state,n)
  if(!grid)return
  if(grid.fresh)uploads.push([grid.base*4,matter.CELLS])
  const [lo,hi]=damaged(state,region),r=5+7*regions++
  set(r,[...region.lo,k/1000]);set(r+1,[...region.cell,grid.base]);set(r+2,[...region.dims,0])
  set(r+3,[region.axis.a[0],region.axis.a[2],region.axis.b[0],region.axis.b[2]]);set(r+4,[region.axis.a[1],region.axis.b[1],region.shear[0]/4096,region.shear[1]/4096])
  set(r+5,[...lo,0]);set(r+6,[...hi,0])
 })
 set(0,[regions,inst.pieces.length,inst.material,inst.fire?record+1:0])
 set(22,[inst.lying,...inst.middle])
 set(1,[...colour(m.face),m.ring]);set(2,[...colour(m.late),m.rays]);set(3,[...colour(m.bark),m.bundle])
 set(4,[m.grain,m.brittle,m.fibrous,inst.regions[0]?.radius??0])
 if(inst.fire){
  const {y0,dy,axis:[ax,az],reach}=inst.fire
  set(19,[ax[0],az[0],y0,dy]);set(20,[ax[1],az[1],reach[0],reach[1]]);set(21,[ax[2],az[2],0,0])
  const sent=viewOf(state)
  if(sent.fireSent!==inst.fire.version){
   sent.fireSent=inst.fire.version
   const base=(CHARS+256*record)*4
   const {char,heat,fuel}=inst.fire,[nx,ny]=matter.FIRE,around=[1,-1,nx*ny,-nx*ny,nx*ny+1,nx*ny-1,1-nx*ny,-1-nx*ny]
   for(let i=0;i<matter.FIRE_CELLS;i++){
    let c=char[i],h=heat[i]
    if(!fuel[i]&&!c)for(const d of around){const n=i+d;if(n>=0&&n<matter.FIRE_CELLS){if(char[n]>c)c=char[n];if(heat[n]>h)h=heat[n]}}
    fellData[base+i]=c+256*h
   }
   uploads.push([base,matter.FIRE_CELLS])
  }
 }
 inst.pieces.forEach((piece,i)=>{
  const q=state.motions[i]??STILL,p=24+9*i
  set(p,[q.px,q.py,q.pz,0]);set(p+1,q.q);set(p+2,[q.tx,q.ty,q.tz,piece.clips.length])
  piece.clips.forEach((c,n)=>{set(p+3+2*n,[c.n[0]/1024,c.n[1]/1024,c.n[2]/1024,c.off]);set(p+4+2*n,[c.sgn,c.amp,c.kind,c.seed])})
 })
}

export function flickerAt(t){
 const fast=Math.sin(t*7.3)*Math.sin(t*11.9+1.7),quick=Math.sin(t*17.1+.4)*Math.sin(t*4.7+.9),swell=.5+.5*Math.sin(t*1.31)*Math.sin(t*.83+2)
 const sharp=Math.sign(fast)*Math.abs(fast)**.6*.7+quick*.3
 return clamp((.9+.34*sharp)*(.78+.36*swell),.5,1.3)
}

function packShade(lights){
 const found=[]
 for(const tree of trees){
  if(tree.j>=134||found.length>=SHADES)continue
  if(!lights.some(l=>Math.hypot(tree.x-l.x,tree.z-l.z)<6))continue
  if(timeline.world.states.get(keyOf(tree))?.inst.pieces.length>1)continue
  found.push([tree.x,tree.z,.035*tree.size,.8*tree.size])
 }
 fellData.fill(0,SHADE*4,(SHADE+SHADES)*4)
 found.forEach((c,n)=>fellData.set(c,(SHADE+n)*4))
}

let last=''
function pack(sources){
 const uploads=[]
 const slots=4*4
 fellData.fill(0,slots,RECS*4)
 let dynamic=false,settling=''
 const broken=[]
 for(const tree of trees){
  const state=timeline.world.states.get(keyOf(tree))
  if(!state||!(state.inst.regions.length||state.inst.fire))continue
  const at=viewOf(state)
  if(at.slot!==tree.j){at.slot=tree.j;at.settle=SETTLE}
  at.revision=state.revision
  const shape=state.inst.pieces.length+':'+state.inst.regions.map(r=>r.version).join()+':'+state.motions.map(p=>p?[p.tx,p.ty,p.tz,...p.q].map(v=>Math.round(v*500)).join():'').join(';')+':'+(state.inst.fire?.charred?Math.floor(state.revision/8):0)
  if(at.shadowKey!==shape){at.shadowKey=shape;at.settle=SETTLE}
  const flags=1+(state.inst.pieces.length>1?2:0)+(at.settle>0?4:0)+(state.inst.fire?.burning?8:0)+(state.inst.regions.length?16:0)+(state.inst.fire?.charred?32:0)
  fellData.set([tree.x,tree.z,state.record+1,flags],(4+tree.j)*4)
  if(at.hit!==undefined&&clock-at.hit<WOBBLE)at.settle=Math.max(at.settle,1)
  broken.push({tree,state,at})
  if(at.settle>0){at.settle--;dynamic=true;settling+=state.key+':'+Math.floor(clock*15)+';'}
  packRecord(state,uploads)
 }
 const sorted=sources.length>EMITTERS?[...sources].sort((a,b)=>b.power-a.power).slice(0,EMITTERS):sources
 sorted.forEach((e,n)=>fellData.set([e.x,e.y,e.z,e.radius,e.power,e.leaf,0,0],(EMIT+2*n)*4))
 const lights=[]
 for(const e of sorted){
  let light=lights.find(l=>Math.hypot(l.x-e.x,l.y-e.y,l.z-e.z)<1.4)
  if(!light&&lights.length<10)lights.push(light={x:e.x,y:e.y,z:e.z,power:0})
  if(light)light.power=Math.min(1.6,light.power+e.power*.35)
 }
 lights.forEach((l,n)=>fellData.set([l.x,l.y,l.z,l.power],(LIGHTS+n)*4))
 packShade(lights)
 const packed=packBroken(broken)
 while(chips.length&&clock-chips[0].born>7)chips.shift()
 chips.forEach((c,n)=>fellData.set([...c.at,c.born%600,...c.v,c.size,...c.color,c.land],(CHIP+3*n)*4))
 const now=settling+seen+':'+[...views.values()].map(at=>at.slot+'.'+at.revision).join()
 if(now!==last){last=now;version=version%1e6+1}
 fellData.set([version,sorted.length,clock%600,chips.length],0)
 fellData.set([WIND.x/1024*WIND.speed/1024*1.6,WIND.z/1024*WIND.speed/1024*1.6,lights.length,flickerAt(clock)],12)
 gpu.writeBuffer(fellData,0,(CHARS)*4)
 gpu.writeBuffer(fellData,LIGHTS*4,40)
 gpu.writeBuffer(fellData,SHADE*4,SHADES*4)
 gpu.writeBuffer(fellData,BROKEN*4,packed)
 for(const [offset,length] of uploads)gpu.writeBuffer(fellData,offset,length)
 return dynamic||sources.length>0||chips.length>0
}

export function fellActive(){return trees.some(tree=>{const state=timeline.world.states.get(keyOf(tree));return Boolean(state&&(state.inst.regions.length||state.inst.fire))})}
export function fellFrame(flags){
 if(!timeline.world.states.size)return
 if(fellData[0]>0&&fellActive())flags.add('felled')
}

const quantised=seconds=>{if(!tier)return seconds;const rate=tier===2?10:20;return Math.floor(seconds*rate)/rate}

export function placeFrame(view,seconds){
 if(!loaded())return false
 refreshTrees(view,seconds)
 packPlaced(trees,tier?quantised(seconds):null)
 gpu.writeBuffer(placedData)
 return true
}

let uploaded=false
export function tickFell(dt,{view,tool={digging:0,time:0},reset=0,chopNow=false,igniteNow=false,sim={run:true}}){
 localBus.elapsed+=dt
 clock+=dt
 const ready=loaded()
 if(ready&&!trees.length)refreshTrees(view,tool.time)
 dig(sim.run?dt:0,tool,reset)
 if(chopNow&&ready)chop(view)
 if(igniteNow&&ready)ignite(view)
 if(ready)timeline.advance(Math.floor(bus.time()*HZ))
 if(timeline.epoch!==seen){seen=timeline.epoch;views=new Map();gridsUsed=0}
 for(const effect of timeline.drain())perform(effect)
 placeFrame(view,tool.time)
 sinceSave+=dt
 if(sinceSave>SAVE_EVERY||dirty&&sinceSave>1){sinceSave=0;persist()}
 const world=timeline.world
 if(!world.states.size&&!uploaded)return false
 const sources=world.sources()
 crackleSound(Math.min(1,sources.length/14)*flickerAt(clock))
 const had=fellData[0]>0&&uploaded,live=pack(sources)
 const wanted=live||had
 uploaded=live
 return wanted
}

export const fellHash=()=>timeline.world.hash()
export const fellWorld=()=>timeline

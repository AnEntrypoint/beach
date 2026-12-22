import {trees,readTrees,slide,aim,ground,placeLocal,toLocal,eachTriangle,LEAF_KINDS} from './walk.js'
import {MATERIALS,materialOf} from './materials.js'
import * as matter from './breakage.js'
import {RECORDS,REC,RECS,EMIT,EMITTERS,CHIP,CHIPS,CHARS,LIGHTS,GRIDS,GRID_SLOTS,GRID_SIZE,TOTAL,AIR,breakShader} from './breakView.js'
import {fireShader,AIR_CELLS} from './fireView.js'
import {createBody,recentre,settle,pivot,stepBody,rotate,poseOf} from './tumble.js'
import {strikeSound,breakSound,crashSound,crackleSound} from './breakSound.js'

export const fellData=new Float32Array(TOTAL*4)
const words=new Uint32Array(fellData.buffer)
export const fellBuffers={fellGW:fellData,fireGW:new Float32Array(AIR_CELLS*4)}
export const fellTextures={flameView:{format:'rgba16float',size:.5}}
export const fellState=new Map()
export const fellShader=breakShader+fireShader
export const WIND={x:850,z:573,speed:600}
const STRIKE_ENERGY=60,FIRE_STEP=.2,SMOKE_TAIL=4

const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const keyOf=tree=>matter.hashInt(Math.round(tree.x*8),Math.round(tree.z*8))&0x7fffffff
const materialAt=tree=>MATERIALS[materialOf(tree.variant)]
const scaleOf=tree=>tree.size*1000
const millimetres=(tree,p)=>[Math.round(p[0]*scaleOf(tree)),Math.round(p[1]*scaleOf(tree)),Math.round(p[2]*scaleOf(tree))]

let gridsUsed=0,clock=0,version=1,ticks=0
const chips=[]
const STILL={px:0,py:0,pz:0,q:[0,0,0,1],tx:0,ty:0,tz:0}

function geometry(tree){
 const wood=[],all=[],stone=materialAt(tree).shape==='lump',k=scaleOf(tree)
 eachTriangle(tree.start,tree.end,null,(ax,ay,az,ux,uy,uz,vx,vy,vz,kind)=>{
  const leaf=LEAF_KINDS.has(kind)
  const t=[ax,ay,az,ax+ux,ay+uy,az+uz,ax+vx,ay+vy,az+vz].map(v=>Math.round(v*k))
  t.push(leaf?1:0)
  all.push(t)
  if(!leaf&&(stone||kind!==10))wood.push(t)
 })
 wood.all=all
 return wood
}

function entry(tree){
 const key=keyOf(tree)
 let state=fellState.get(key)
 if(state)return state
 if(fellState.size>=RECORDS)return null
 const inst=matter.createInstance(key,materialOf(tree.variant),geometry(tree))
 if(!inst.triangles.all.length)return null
 fellState.set(key,state={key,inst,record:fellState.size,motions:[null],bodies:[null],parts:null,grids:[],sent:[],fireSent:0,settle:0,tree})
 return state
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

function applyFalls(){
 for(const tree of trees){
  const state=fellState.get(keyOf(tree))
  if(!state){tree.parts=null;continue}
  state.tree=tree
  tree.parts=state.inst.pieces.length>1||state.inst.regions.length?state.parts??=partsOf(state):null
 }
}

export function eyeOf(view){return [view.x,ground(view.x,view.z)+1.55,view.z]}
export function lookOf(view){return [Math.sin(view.yaw)*Math.cos(view.tilt),-Math.sin(view.tilt),-Math.cos(view.yaw)*Math.cos(view.tilt)]}

function samplesOf(state,piece){
 const out=[]
 const push=(x,y,z)=>{if(matter.keeps(piece,[x,y,z]))out.push([x/1000,y/1000,z/1000])}
 for(const t of state.inst.triangles)for(let n=0;n<9;n+=3)push(t[n],t[n+1],t[n+2])
 for(const clip of piece.clips){
  if(Math.abs(clip.n[1])<700)continue
  for(const region of state.inst.regions){
   const h=(clip.off-region.axis.a[1])/((region.axis.b[1]-region.axis.a[1])||1),r=region.radius*.9
   const x=region.axis.a[0]+(region.axis.b[0]-region.axis.a[0])*h,z=region.axis.a[2]+(region.axis.b[2]-region.axis.a[2])*h,y=clip.off+clip.sgn*30
   push(x+r,y,z);push(x-r,y,z);push(x,y,z+r);push(x,y,z-r)
  }
 }
 return out
}

const underOf=state=>p=>{
 const size=state.tree.size,w=placeLocal(state.tree,[p[0]/size,p[1]/size,p[2]/size])
 return ground(w[0],w[2])-w[1]
}

function moveBody(state,index,body){
 const m=MATERIALS[state.inst.material]
 body.bounce=.08+m.brittle/1100
 body.grip=.55+m.fibrous/700
 body.sink=Math.min(.05,m.density/90000)
 state.bodies[index]=body
 state.motions[index]=poseOf(body,state.tree.size)
}

function launch(state,made){
 const {inst,tree}=state,size=tree.size,under_=underOf(state)
 const {under,over,clip}=made
 const parent=state.bodies[under]
 const n=clip.n.map(v=>v/1024),level=Math.hypot(n[0],n[2])
 const flat=Math.hypot(made.towards[0],made.towards[2])||1,dx=made.towards[0]/flat,dz=made.towards[2]/flat
 state.motions[over]=state.motions[over]??null
 state.parts=null
 if(parent){
  for(const [index,sign] of [[under,-1],[over,1]]){
   const points=samplesOf(state,inst.pieces[index])
   if(!points.length)continue
   const body=recentre(parent,points),away=rotate(body.q,n)
   body.v=[body.v[0]+away[0]*sign*.8,body.v[1]+Math.abs(away[1])*.4+.7,body.v[2]+away[2]*sign*.8]
   settle(body,under_)
   for(const c of body.contacts)c.give=Math.min(c.give,.03)
   moveBody(state,index,body)
  }
  return
 }
 const upright=inst.shape==='bole'&&Math.abs(clip.n[1])>700
 if(upright){
  const points=samplesOf(state,inst.pieces[over])
  if(!points.length)return
  const body=createBody(points)
  const region=inst.regions.find(r=>clip.off>=r.lo[1]&&clip.off<=r.lo[1]+r.cell[1]*r.dims[1])??inst.regions[0]
  const radius=region.radius/1000,h=(clip.off-region.axis.a[1])/((region.axis.b[1]-region.axis.a[1])||1)
  const cx=(region.axis.a[0]+(region.axis.b[0]-region.axis.a[0])*h)/1000,cz=(region.axis.a[2]+(region.axis.b[2]-region.axis.a[2])*h)/1000
  const edge=[cx+dx*radius*.85,clip.off/1000,cz+dz*radius*.85]
  settle(body,under_)
  pivot(body,edge)
  body.post={x:cx,z:cz,radius:radius*.9,top:edge[1]-.12}
  body.w=[dz*.22,0,-dx*.22]
  const arm=[body.x[0]-edge[0],body.x[1]-edge[1],body.x[2]-edge[2]]
  body.v=[body.w[1]*arm[2]-body.w[2]*arm[1],body.w[2]*arm[0]-body.w[0]*arm[2],body.w[0]*arm[1]-body.w[1]*arm[0]]
  moveBody(state,over,body)
  return
 }
 const ax=level>.2?n[0]/level:1,az=level>.2?n[2]/level:0
 for(const [index,sign] of [[under,-1],[over,1]]){
  if(index===under&&inst.pieces[index].anchored&&inst.shape==='bole')continue
  const points=samplesOf(state,inst.pieces[index])
  if(!points.length)continue
  const body=createBody(points)
  settle(body,under_)
  const kick=inst.lying?.4:1.1
  body.v=[ax*sign*kick,kick,az*sign*kick]
  body.w=[az*sign*kick,0,-ax*sign*kick]
  moveBody(state,index,body)
  body.grip=.3
 }
}

function move(state,dt){
 let moving=false
 const under_=underOf(state)
 state.bodies.forEach((body,index)=>{
  if(!body||body.asleep)return
  const before=body.hit
  body.hit=0
  stepBody(body,dt,under_)
  if(body.hit>1.6&&before<.5)crashSound(MATERIALS[state.inst.material])
  state.motions[index]=poseOf(body,state.tree.size)
  moving=true
 })
 if(moving)state.parts=null
 return moving
}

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

export function aimStrike(origin,direction,energy=STRIKE_ENERGY){
 const hit=aim(origin,direction,3.4,kind=>!LEAF_KINDS.has(kind))
 if(!hit)return null
 const {tree}=hit,part={pose:hit.part?.pose??null}
 const a=toLocal(tree,origin,part),b=toLocal(tree,[origin[0]+direction[0],origin[1]+direction[1],origin[2]+direction[2]],part)
 const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=Math.hypot(...d)
 const [x,y,z]=millimetres(tree,hit.local)
 return matter.encodeStrike(keyOf(tree),{x,y,z,dx:Math.round(d[0]/l*1024),dy:Math.round(d[1]/l*1024),dz:Math.round(d[2]/l*1024),energy,tick:ticks&65535})
}

export function applyStrike(bytes){
 const {body,event}=matter.decodeStrike(bytes)
 const tree=trees.find(t=>keyOf(t)===body)
 if(!tree)return false
 const state=entry(tree)
 if(!state)return false
 const result=matter.strike(state.inst,event,WIND)
 if(!result)return false
 const material=MATERIALS[result.material]
 state.settle=20
 state.parts=null
 const index=result.split?result.split.under:result.index
 const where=result.point.map(v=>v/scaleOf(tree)),back=result.dir.map(v=>-v/1024)
 const at=placeLocal(tree,where,{pose:state.motions[index]})
 const from=placeLocal(tree,[where[0]+back[0],where[1]+back[1],where[2]+back[2]],{pose:state.motions[index]})
 const away=[from[0]-at[0],from[1]-at[1],from[2]-at[2]],length=Math.hypot(...away)||1
 spray(at,away.map(v=>v/length),material,result.kind==='chip'?14:22)
 strikeSound(material)
 for(const made of result.splits??[])launch(state,made)
 if(result.split)breakSound(material)
 applyFalls()
 return result
}

export function strikeAt(origin,direction,energy){
 const bytes=aimStrike(origin,direction,energy)
 return bytes?applyStrike(bytes):false
}

export function chop(view){return strikeAt(eyeOf(view),lookOf(view))}

function kindle(state){
 if(state.inst.fire)return state.inst.fire
 const {inst,tree}=state,k=scaleOf(tree)
 inst.fire=matter.createFire(inst,worldOf(state))
 return inst.fire
}

function worldOf(state){
 const {inst,tree}=state,k=scaleOf(tree)
 return p=>{
  const index=Math.max(0,inst.pieces.findIndex(piece=>matter.keeps(piece,p)))
  return placeLocal(tree,[p[0]/k,p[1]/k,p[2]/k],{pose:state.motions[index]})
 }
}

export function igniteAt(origin,direction){
 const hit=aim(origin,direction,9,kind=>kind!==10)
 if(!hit||!materialAt(hit.tree).flammability)return false
 const state=entry(hit.tree)
 if(!state)return false
 kindle(state)
 matter.heatCells(state.inst,hit.point.map(v=>Math.round(v*1000)),550,1500)
 state.settle=20
 applyFalls()
 return true
}

export function ignite(view){return igniteAt(eyeOf(view),lookOf(view))}

let fireClock=0,sources=[],tail=0

function burn(){
 for(const state of fellState.values())if(state.inst.fire?.warm){
  if(state.moved){matter.placeFire(state.inst.fire,worldOf(state));state.moved=false}
  matter.stepFire(state.inst,WIND)
  state.settle=20
 }
 sources=[]
 for(const state of fellState.values()){const before=sources.length;matter.emitters(state.inst,sources);for(let i=before;i<sources.length;i++)sources[i].state=state}
 if(!sources.length)return
 const heard=new Set()
 for(const other of trees){
  if(!materialAt(other).flammability)continue
  const known=fellState.get(keyOf(other))
  for(const e of sources){
   if(known===e.state)continue
   const cx=e.x+WIND.x/1024*.9,cz=e.z+WIND.z/1024*.9
   if(Math.abs(other.x-cx)>other.reach+1.2||Math.abs(other.z-cz)>other.reach+1.2)continue
   const state=known??(fellState.size<RECORDS-6?entry(other):null)
   if(!state)continue
   kindle(state)
   matter.radiate(state.inst,[Math.round(cx*1000),Math.round((e.y+.35)*1000),Math.round(cz*1000)],1300,Math.round(13*e.power))
   heard.add(state)
  }
 }
 if(ticks%5===0)for(const state of fellState.values()){
  if(!state.inst.fire?.burning)continue
  const made=matter.support(state.inst,WIND,ticks)
  if(made){launch(state,made);breakSound(MATERIALS[state.inst.material]);applyFalls()}
 }
}

function packGrid(state,n){
 const region=state.inst.regions[n]
 if(state.grids[n]===undefined){if(gridsUsed>=GRID_SLOTS)return null;state.grids[n]=gridsUsed++;state.sent[n]=0}
 const base=GRIDS+state.grids[n]*GRID_SIZE
 if(state.sent[n]!==region.version){
  state.sent[n]=region.version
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
  if(state.fireSent!==inst.fire.version){
   state.fireSent=inst.fire.version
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

const air={lo:[0,0,0],cell:.1,was:null,on:false}

function packAir(eye){
 if(!sources.length){fellData.fill(0,4,8);fellData.set([...air.lo,tail>0?1:0],8);fellData.set([...air.lo,air.cell],4);return}
 let near=sources[0],best=1e18
 for(const e of sources){const d=(e.x-eye[0])**2+(e.z-eye[2])**2;if(d<best){best=d;near=e}}
 const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]
 for(const e of sources){
  if(Math.hypot(e.x-near.x,e.z-near.z)>4.5)continue
  const p=[e.x,e.y,e.z]
  for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]-e.radius);hi[k]=Math.max(hi[k],p[k]+e.radius)}
 }
 const gust=WIND.speed/1024
 const from=[lo[0]-.5,lo[1]-.3,lo[2]-.5],to=[hi[0]+.5+WIND.x/1024*gust*2.2,hi[1]+4.2,hi[2]+.5+WIND.z/1024*gust*2.2]
 const fits=air.on&&[0,1,2].every(k=>air.lo[k]<=lo[k]-.2&&air.lo[k]+AIR[k]*air.cell>=to[k]-.3)
 const want=Math.max(.045,...[0,1,2].map(k=>(to[k]-from[k])/AIR[k]))
 let prior=air.on?[...air.lo]:[1e6,1e6,1e6]
 if(!fits||want<air.cell*.6){
  const cell=Math.pow(1.2,Math.ceil(Math.log(want)/Math.log(1.2)))
  if(Math.abs(cell-air.cell)>1e-4)prior=[1e6,1e6,1e6]
  air.cell=cell
  air.lo=from.map(v=>Math.floor(v/cell)*cell)
  air.on=true
 }
 fellData.set([...air.lo,air.cell],4)
 fellData.set([...prior,1],8)
}

function pack(view,dt){
 const uploads=[]
 const slots=4*4
 fellData.fill(0,slots,RECS*4)
 let dynamic=false
 for(const tree of trees){
  const state=fellState.get(keyOf(tree))
  if(!state||!(state.inst.regions.length||state.inst.fire))continue
  state.tree=tree
  if(state.slot!==tree.j){state.slot=tree.j;state.settle=20}
  const flags=1+(state.inst.pieces.length>1?2:0)+(state.settle>0?4:0)+(state.inst.fire?.burning?8:0)+(state.inst.regions.length?16:0)+(state.inst.fire?.charred?32:0)
  fellData.set([tree.x,tree.z,state.record+1,flags],(4+tree.j)*4)
  if(state.settle>0){state.settle--;dynamic=true}
  packRecord(state,uploads)
 }
 const eye=eyeOf(view)
 packAir(eye)
 const sorted=sources.length>EMITTERS?[...sources].sort((a,b)=>b.power-a.power).slice(0,EMITTERS):sources
 sorted.forEach((e,n)=>fellData.set([e.x,e.y,e.z,e.radius,e.power,e.leaf,0,0],(EMIT+2*n)*4))
 const lights=[]
 for(const e of sorted){
  let light=lights.find(l=>Math.hypot(l.x-e.x,l.y-e.y,l.z-e.z)<1.4)
  if(!light&&lights.length<10)lights.push(light={x:e.x,y:e.y,z:e.z,power:0})
  if(light)light.power=Math.min(1.6,light.power+e.power*.35)
 }
 lights.forEach((l,n)=>fellData.set([l.x,l.y,l.z,l.power],(LIGHTS+n)*4))
 while(chips.length&&clock-chips[0].born>7)chips.shift()
 chips.forEach((c,n)=>fellData.set([...c.at,c.born%600,...c.v,c.size,...c.color,c.land],(CHIP+3*n)*4))
 let sum=''
 for(const state of fellState.values())if(state.settle>0)sum+=state.key+':'+Math.floor(clock*15)+';'
 const now=sum+trees.length+':'+[...fellState.values()].map(s=>s.slot).join()
 if(now!==last){last=now;version=version%1e6+1}
 fellData.set([version,sorted.length,clock%600,chips.length],0)
 fellData.set([WIND.x/1024*WIND.speed/1024*1.6,WIND.z/1024*WIND.speed/1024*1.6,lights.length,0],12)
 gpu.writeBuffer(fellData,0,(CHARS)*4)
 gpu.writeBuffer(fellData,LIGHTS*4,40)
 for(const [offset,length] of uploads)gpu.writeBuffer(fellData,offset,length)
 return dynamic||sources.length>0||chips.length>0||tail>0
}

let last='',pending=false,since=99
export function fellActive(){return trees.some(tree=>{const state=fellState.get(keyOf(tree));return Boolean(state&&(state.inst.regions.length||state.inst.fire))})}
export function fellFrame(flags){
 if(!fellState.size)return
 if(fellData[0]>0&&fellActive())flags.add('felled')
 if(air.on)flags.add('air')
}

export function refresh(read){
 if(pending)return
 pending=true
 read('treeBoxGW',584*16).then(bytes=>{readTrees(new Float32Array(bytes));applyFalls();pending=false},()=>{pending=false})
}

let uploaded=false
export function tickFell(dt,{read,chopNow,igniteNow,view}){
 if(++since>8){since=0;refresh(read)}
 if(!trees.length)return false
 clock+=dt;ticks++
 if(chopNow)chop(view)
 if(igniteNow)ignite(view)
 if(!fellState.size)return false
 for(const state of fellState.values())if(move(state,dt)){state.settle=20;state.moved=true}
 fireClock=Math.min(fireClock+dt,FIRE_STEP*3)
 while(fireClock>=FIRE_STEP){fireClock-=FIRE_STEP;burn()}
 if(sources.length)tail=SMOKE_TAIL;else{tail=Math.max(0,tail-dt);if(!tail)air.on=false}
 applyFalls()
 crackleSound(Math.min(1,sources.length/14))
 const had=fellData[0]>0&&uploaded,live=pack(view,dt)
 const wanted=live||had
 uploaded=live
 return wanted
}

export const fellHash=()=>matter.stateHash([...fellState.values()].map(s=>s.inst))

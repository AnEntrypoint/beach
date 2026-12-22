import {MATERIALS,materialOf} from './materials.js'
import * as matter from './breakage.js'
import {createBody,recentre,settle,pivot,stepBody,rotate,poseOf,capsulesOf,capsuleOf,placeCapsule,boundOf,overlap} from './tumble.js'
import {placeLocal} from './placement.js'
import {bedHeight} from './ground.js'

export const HZ=60,FIRE_TICKS=12,RECORDS=24
export const WIND={x:850,z:573,speed:600}
const IGNITE_RADIUS=550,IGNITE_HEAT=1500,SUPPORT_EVERY=5,SPREAD_ROOM=6,SPREAD_CELL=4
export const tickOf=event=>Math.floor(event.time*HZ/1000)
export const compareEvents=(a,b)=>a.time-b.time||a.author-b.author||a.seq-b.seq
export const keyOf=tree=>matter.hashInt(Math.round(tree.x*8),Math.round(tree.z*8))&0x7fffffff
export const materialAt=tree=>MATERIALS[materialOf(tree.variant)]

export function createWorld({land,seed=0,onEffect=()=>{}}){
 const states=new Map()
 const nearby=new Map()
 const standing=new Map()
 let sources=[],fireSteps=0

 const grounded=tree=>({...tree,y:bedHeight(tree.x,tree.z)-.027*tree.size,bx:0,bz:0,parts:null})
 const around=(x,z)=>{
  const key=Math.round(x/SPREAD_CELL)+','+Math.round(z/SPREAD_CELL)
  let found=nearby.get(key)
  if(!found)nearby.set(key,found=land.place(Math.round(x/SPREAD_CELL)*SPREAD_CELL,Math.round(z/SPREAD_CELL)*SPREAD_CELL))
  return found
 }

 function entry(tree){
  const key=keyOf(tree)
  let state=states.get(key)
  if(state)return state
  if(states.size>=RECORDS)return null
  const inst=matter.createInstance(seed?matter.hashInt(key,seed)&0x7fffffff:key,materialOf(tree.variant),land.geometry(tree))
  if(!inst.triangles.all.length)return null
  states.set(key,state={key,inst,record:states.size,motions:[null],bodies:[null],parts:null,moved:false,revision:1,tree:grounded(tree)})
  return state
 }

 const underOf=state=>p=>{
  const size=state.tree.size,at=placeLocal(state.tree,[p[0]/size,p[1]/size,p[2]/size])
  return bedHeight(at[0],at[2])-at[1]
 }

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

 function moveBody(state,index,body){
  const m=MATERIALS[state.inst.material]
  body.bounce=.08+m.brittle/1100
  body.grip=.55+m.fibrous/700
  body.sink=Math.min(.05,m.density/90000)
  body.frame=state.tree
  state.bodies[index]=body
  state.motions[index]=poseOf(body,state.tree.size)
  state.revision++
 }

 function launch(state,made){
  const {inst}=state,under_=underOf(state)
  const {under,over,clip}=made
  const parent=state.bodies[under]
  const n=clip.n.map(v=>v/1024),level=Math.hypot(n[0],n[2])
  const flat=Math.hypot(made.towards[0],made.towards[2])||1,dx=made.towards[0]/flat,dz=made.towards[2]/flat
  state.motions[over]=state.motions[over]??null
  state.revision++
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

 const falling=state=>state.bodies.some(body=>body&&!body.asleep)

 const inOrder=()=>[...states.keys()].sort((a,b)=>a-b).map(key=>states.get(key))
 const allBodies=()=>inOrder().flatMap(state=>state.bodies.filter(Boolean))

 function woodOf(tree,state){
  if(state?.inst.pieces.length>1)return state.inst.pieces.flatMap((piece,index)=>state.bodies[index]?[]:samplesOf(state,piece))
  const out=[]
  for(const t of state?.inst.triangles??land.geometry(tree))for(let n=0;n<9;n+=3)out.push([t[n]/1000,t[n+1]/1000,t[n+2]/1000])
  return out
 }

 function obstacleOf(tree){
  const key=keyOf(tree),state=states.get(key),stamp=state?.inst.pieces.length>1?state.inst.pieces.length+':'+state.inst.regions.length+':'+state.bodies.filter(Boolean).length:1
  let held=standing.get(key)
  if(held?.stamp===stamp)return held
  const points=woodOf(tree,state),frame=grounded(tree)
  const capsules=points.length?capsulesOf(points,materialAt(tree).shape==='lump').map(c=>placeCapsule(frame,c)):[]
  standing.set(key,held={stamp,capsules,...capsules.length?boundOf(capsules):{at:[0,0,0],reach:-1e9}})
  return held
 }

 function prepare(state,body){
  const mine=capsuleOf(body),{tree}=state
  const span=Math.hypot(body.x[0],body.x[2])+Math.hypot(...body.capsule.b.map((v,k)=>v-body.capsule.a[k]))+body.capsule.radius+Math.max(0,body.x[1])+2
  body.launched=mine
  body.near=around(tree.x,tree.z).filter(other=>keyOf(other)!==state.key&&materialAt(other).name!=='soft stalk'&&Math.hypot(other.x-tree.x,other.z-tree.z)<span+other.reach).map(other=>({tree:other,held:null,solids:null}))
  for(const other of allBodies())if(other!==body&&overlap(mine,capsuleOf(other)))body.ignore.add(other)
 }

 function sceneOf(body){
  const mine=capsuleOf(body),middle=mine.a.map((v,k)=>(v+mine.b[k])/2)
  const size=Math.hypot(...mine.b.map((v,k)=>v-mine.a[k]))/2+mine.radius+.3
  const statics=[]
  for(const near of body.near){
   if(Math.hypot(near.tree.x-middle[0],near.tree.z-middle[2])>size+near.tree.reach)continue
   const held=obstacleOf(near.tree)
   if(Math.hypot(...held.at.map((v,k)=>v-middle[k]))>size+held.reach)continue
   if(near.held!==held){near.held=held;near.solids=held.capsules.filter(solid=>!overlap(body.launched,solid))}
   statics.push(...near.solids)
  }
  const others=allBodies().filter(other=>{
   if(other===body)return false
   const theirs=capsuleOf(other)
   return Math.hypot(...theirs.a.map((v,k)=>(v+theirs.b[k])/2-middle[k]))<size+Math.hypot(...theirs.b.map((v,k)=>v-theirs.a[k]))/2+theirs.radius
  })
  return {statics,others}
 }

 function move(state){
  if(!falling(state))return
  const under_=underOf(state)
  state.bodies.forEach((body,index)=>{
   if(!body||body.asleep)return
   const before=body.hit
   body.hit=0
   if(!body.near)prepare(state,body)
   stepBody(body,1/HZ,under_,sceneOf(body))
   if(body.hit>1.6&&before<.5)onEffect({kind:'crash',state})
   state.motions[index]=poseOf(body,state.tree.size)
  })
  state.moved=true
  state.revision++
 }

 function worldOf(state){
  const {inst,tree}=state,k=tree.size*1000
  return p=>{
   const index=Math.max(0,inst.pieces.findIndex(piece=>matter.keeps(piece,p)))
   return placeLocal(tree,[p[0]/k,p[1]/k,p[2]/k],{pose:state.motions[index]})
  }
 }

 function kindle(state){
  return state.inst.fire??=matter.createFire(state.inst,worldOf(state))
 }

 function burn(){
  fireSteps=Math.floor(world.tick/FIRE_TICKS)
  for(const state of states.values())if(state.inst.fire?.warm){
   if(state.moved){matter.placeFire(state.inst.fire,worldOf(state));state.moved=false}
   matter.stepFire(state.inst,WIND)
   state.revision++
  }
  sources=[]
  for(const state of states.values()){const before=sources.length;matter.emitters(state.inst,sources);for(let i=before;i<sources.length;i++)sources[i].state=state}
  if(!sources.length)return
  const candidates=new Map()
  for(const e of sources)for(const tree of around(e.x,e.z)){
   const cx=e.x+WIND.x/1024*.9,cz=e.z+WIND.z/1024*.9
   if(Math.abs(tree.x-cx)>tree.reach+1.2||Math.abs(tree.z-cz)>tree.reach+1.2)continue
   if(materialAt(tree).flammability)candidates.set(keyOf(tree),tree)
  }
  for(const key of [...candidates.keys()].sort((a,b)=>a-b)){
   const other=candidates.get(key),known=states.get(key),hits=[]
   for(const e of sources){
    if(known===e.state)continue
    const cx=e.x+WIND.x/1024*.9,cz=e.z+WIND.z/1024*.9
    if(Math.abs(other.x-cx)>other.reach+1.2||Math.abs(other.z-cz)>other.reach+1.2)continue
    hits.push(Math.round(cx*1000),Math.round((e.y+.35)*1000),Math.round(cz*1000),Math.round(13*e.power))
   }
   if(!hits.length)continue
   const state=known??(states.size<RECORDS-SPREAD_ROOM?entry(other):null)
   if(!state)continue
   kindle(state)
   matter.radiate(state.inst,hits,1300)
  }
  if(fireSteps%SUPPORT_EVERY===0)for(const state of states.values()){
   if(!state.inst.fire?.burning)continue
   const made=matter.support(state.inst,WIND,world.tick&65535)
   if(made){launch(state,made);onEffect({kind:'break',state})}
  }
 }

 function apply(event){
  const {body,event:strike}=matter.decodeStrike(event.bytes)
  const tree=land.place(event.x,event.z).find(t=>keyOf(t)===body)
  if(!tree)return null
  if(event.type==='ignite'&&!materialAt(tree).flammability)return null
  const state=entry(tree)
  if(!state)return null
  if(event.type==='ignite'){
   kindle(state)
   matter.heatCells(state.inst,[Math.round(state.tree.x*1000)+strike.x,strike.y,Math.round(state.tree.z*1000)+strike.z],IGNITE_RADIUS,IGNITE_HEAT)
   world.warmUntil=world.tick
   state.revision++
   onEffect({kind:'ignite',state,event})
   return state
  }
  const result=matter.strike(state.inst,strike,WIND)
  if(!result)return state
  state.revision++
  onEffect({kind:'strike',state,result,event})
  for(const made of result.splits??[])launch(state,made)
  if(result.split)onEffect({kind:'break',state,event})
  return state
 }

 const world={
  tick:0,warmUntil:-1,states,apply,
  sources:()=>sources,
  busy(){
   for(const state of states.values())if(state.inst.fire?.warm||falling(state))return true
   return false
  },
  step(){
   world.tick++
   for(const state of inOrder())move(state)
   for(const state of states.values())if(state.inst.fire?.warm){world.warmUntil=world.tick;break}
   if(world.tick%FIRE_TICKS===0)burn()
  },
  catchUp(state,ticks){
   for(let i=0;i<ticks&&falling(state);i++)move(state)
  },
  hash(){
   const keys=[...states.keys()].sort((a,b)=>a-b)
   let h=matter.stateHash(keys.map(key=>states.get(key).inst))
   const mix=v=>{h=Math.imul(h^(v|0),0x01000193)>>>0}
   for(const key of keys){
    const state=states.get(key),fire=state.inst.fire
    if(fire)for(let i=0;i<fire.char.length;i++)mix(fire.char[i]|(fire.heat[i]<<8)^(fire.fuel[i]<<20))
    for(const pose of state.motions)if(pose)for(const v of [pose.tx,pose.ty,pose.tz,...pose.q])mix(Math.round(v*1000))
   }
   return h>>>0
  },
 }
 return world
}

export function createTimeline({land,seed=0}){
 let events=[],world=null,cursor=0,rebuilt=null,behind=0,epoch=1,target=0
 const known=new Set(),fresh=new Set(),effects=[]
 const idOf=event=>event.author*65536+event.seq
 const make=()=>{
  const own=createWorld({land,seed,onEffect:effect=>{if(effect.event?fresh.has(idOf(effect.event)):own===world)effects.push(effect)}})
  return own
 }
 world=make()

 function restart(){rebuilt=make();behind=0}

 function feed(into,from){
  while(from<events.length&&tickOf(events[from])<=into.tick){
   const event=events[from++]
   into.apply(event)
   fresh.delete(idOf(event))
  }
  return from
 }

 function run(into,from,to,deadline,clock){
  from=feed(into,from)
  for(let n=1;into.tick<to;n++){
   if(!into.busy())into.tick=Math.min(to,from<events.length?tickOf(events[from]):to)
   else into.step()
   from=feed(into,from)
   if(clock()>deadline)break
  }
  return from
 }

 const late=(event,at)=>{
  const body=matter.decodeStrike(event.bytes).body
  return event.type==='damage'&&world.warmUntil<tickOf(event)&&![...world.states.values()].some(state=>state.bodies.some(Boolean))&&!events.slice(at+1,cursor+1).some(other=>matter.decodeStrike(other.bytes).body===body)
 }

 return {
  insert(event,isNew=true){
   const id=idOf(event)
   if(known.has(id)||!event.bytes)return false
   known.add(id)
   let at=events.length
   while(at>0&&compareEvents(events[at-1],event)>0)at--
   events.splice(at,0,event)
   if(isNew)fresh.add(id)
   if(rebuilt&&at<behind)restart()
   if(at<cursor||tickOf(event)<world.tick){
    if(!rebuilt&&late(event,at)){
     const state=world.apply(event)
     if(state)world.catchUp(state,world.tick-tickOf(event))
     fresh.delete(id)
    }else if(!rebuilt)restart()
    cursor++
   }
   return true
  },
  replace(list){
   events=[...list].filter(event=>event.bytes).sort(compareEvents)
   known.clear()
   for(const event of events)known.add(idOf(event))
   cursor=events.length
   restart()
  },
  advance(tick,budget=6,clock=()=>performance.now()){
   target=Math.max(target,tick)
   const deadline=clock()+budget
   cursor=run(world,cursor,target,deadline,clock)
   if(!rebuilt)return
   behind=run(rebuilt,behind,world.tick,deadline,clock)
   if(rebuilt.tick>=world.tick){world=rebuilt;cursor=behind;rebuilt=null;epoch++}
  },
  drain:()=>effects.splice(0),
  events:()=>events,
  get world(){return world},
  get epoch(){return epoch},
  get settled(){return !rebuilt&&world.tick>=target},
 }
}

import assert from 'node:assert/strict'
import test from 'node:test'
import * as matter from '../game/breakage.js'
import {createTimeline,keyOf,HZ} from '../game/world.js'
import {plantsAround,placeLocal,PLANTS} from '../game/placement.js'
import {createSand} from '../game/sand.js'
import {createSession} from '../net/protocol.js'
import {loadWorld,saveWorld} from '../game/store.js'

const tube=(radius,height,around=24,rows=20)=>{
 const out=[],at=(i,y)=>[Math.round(radius*Math.cos(i/around*6.283185307)),y,Math.round(radius*Math.sin(i/around*6.283185307))]
 for(let j=0;j<rows;j++)for(let i=0;i<around;i++){const low=j*height/rows|0,high=(j+1)*height/rows|0;out.push([...at(i,low),...at(i+1,low),...at(i+1,high),0],[...at(i,low),...at(i+1,high),...at(i,high),0])}
 return Object.assign(out,{all:out.slice()})
}
const tree=(x,z)=>({j:0,x,y:1,z,size:4,c:1,s:0,bx:0,bz:0,start:28,end:40,variant:0,seed:.5,reach:2,parts:null})
const GROVE=[tree(2,12),tree(3.1,12.9),tree(20,20)]
const land={place:()=>GROVE.map(t=>({...t})),geometry:()=>tube(150,6000)}

const strikeBytes=(target,k)=>matter.encodeStrike(keyOf(target),{x:((k*7)%5-2)*8,y:1000+((k*3)%5-2)*8,z:-150,dx:0,dy:0,dz:1024,energy:60,tick:(k*30)&65535})
const fireBytes=target=>matter.encodeStrike(keyOf(target),{x:0,y:2500,z:150,dx:0,dy:0,dz:0,energy:0,tick:0})
const strike=(k,time,author=1,target=GROVE[0])=>({author,seq:k+1,time,type:'damage',x:0,z:0,bytes:strikeBytes(target,k)})
const fire=(time,author=2,target=GROVE[0])=>({author,seq:1,time,type:'ignite',x:0,z:0,bytes:fireBytes(target)})

const settle=(timeline,seconds)=>{
 for(let i=0;i<4000;i++){
  timeline.advance(Math.floor(seconds*HZ),1000)
  if(timeline.settled)return timeline
 }
 assert.fail('the timeline never caught up')
}
const script=()=>[...Array.from({length:30},(_,k)=>strike(k,500+k*700)),fire(9000),strike(40,9000,3,GROVE[2]),strike(41,9000,4,GROVE[2])]
const ordered=(events,seconds=40)=>{
 const timeline=createTimeline({land})
 for(const event of events)timeline.insert(event)
 return settle(timeline,seconds)
}

test('any arrival order gives the same cut, burn and fallen state',()=>{
 const events=script()
 const truth=ordered(events)
 const state=truth.world.states.get(keyOf(GROVE[0]))
 assert.ok(state.inst.pieces.length>1,'the palm fell')
 assert.ok(state.inst.fire.charred,'and burned')
 const late=createTimeline({land})
 const shuffled=[...events].sort((a,b)=>matter.hashInt(a.seq,a.author)-matter.hashInt(b.seq,b.author))
 let at=0
 for(let second=1;second<=40;second++){
  settle(late,second)
  while(at<shuffled.length&&at<second*2)late.insert(shuffled[at++])
 }
 settle(late,40)
 assert.equal(late.world.hash(),truth.world.hash())
 assert.deepEqual(late.world.states.get(keyOf(GROVE[0])).motions,state.motions)
})

test('strikes on the same tick apply in author order whatever arrives first',()=>{
 const pair=[strike(0,2000,7),strike(1,2000,3)]
 const forward=ordered(pair,3),backward=createTimeline({land})
 backward.insert(pair[0])
 settle(backward,3)
 backward.insert(pair[1])
 settle(backward,3)
 assert.equal(forward.world.hash(),backward.world.hash())
})

test('a late joiner sees a fire at its true age',()=>{
 const live=createTimeline({land})
 live.insert(fire(1000))
 settle(live,31)
 const joiner=createTimeline({land})
 settle(joiner,31)
 joiner.insert(fire(1000),false)
 settle(joiner,31)
 assert.equal(joiner.world.hash(),live.world.hash())
 const young=ordered([fire(30000)],31)
 assert.notEqual(young.world.hash(),live.world.hash())
})

test('a late blow with no fire applies at once and catches its fall up',()=>{
 for(const [count,rebuilds] of [[6,false],[30,true]]){
  const events=Array.from({length:count},(_,k)=>strike(k,500+k*200))
  const truth=ordered(events,20)
  const late=createTimeline({land})
  settle(late,20)
  const epoch=late.epoch
  for(const event of events)late.insert(event)
  settle(late,20)
  assert.equal(late.epoch>epoch,rebuilds)
  assert.equal(late.world.hash(),truth.world.hash())
 }
})

test('cut and burn state survives a reload',()=>{
 const memory=new Map()
 const storage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)}
 const before=ordered(script())
 assert.ok(saveWorld('cove',{clock:40,saved:1,events:before.events()},storage))
 const saved=loadWorld('cove',storage)
 const after=createTimeline({land})
 for(const event of saved.events)after.insert(event,false)
 settle(after,saved.clock)
 assert.equal(after.world.hash(),before.world.hash())
 assert.equal(after.drain().filter(effect=>effect.event).length,0,'restored events are silent')
})

test('a saved room reloads into the protocol and reaches a newcomer',()=>{
 let time=0
 const now=()=>time
 const first=createSession({id:11,now})
 first.emit('dig',{x:1,z:2,power:20,tilt:-1})
 time+=500
 first.emit('damage',{x:1,z:2,bytes:strikeBytes(GROVE[0],1)})
 const saved=first.snapshot()
 const again=createSession({id:11,now})
 again.restore(saved,60)
 assert.equal(again.hash(),first.hash())
 assert.ok(again.time()>=60)
 assert.equal(again.emit('dig',{x:0,z:0}).seq,3)
 const other=createSession({id:12,now})
 other.addPeer('a')
 again.addPeer('b')
 for(let i=0;i<200;i++){
  time+=50
  again.update((key,bytes)=>other.receive('a',bytes))
  other.update((key,bytes)=>again.receive('b',bytes))
 }
 assert.equal(other.hash(),again.hash())
 assert.equal(other.size(),3)
 assert.deepEqual(other.live().find(event=>event.type==='damage').bytes,strikeBytes(GROVE[0],1))
})

test('dug sand is the same whatever order the digs arrive in',()=>{
 const digs=Array.from({length:60},(_,k)=>({type:'dig',author:1+k%3,seq:k,time:k*10,x:(k%7)*.1,z:5+(k%5)*.1,tilt:k%4?-1:1,power:25}))
 const reset={type:'reset',author:2,seq:99,time:200}
 const a=createSand(),b=createSand()
 for(const event of [...digs,reset])a.apply(event)
 for(const event of [...digs,reset].reverse())b.apply(event)
 for(let x=-1;x<2;x+=.17)assert.equal(a.height(x,5.2),b.height(x,5.2))
 assert.ok(a.height(.3,5.2)<0)
})

test('plant placement is a pure function of the viewpoint',()=>{
 const shore=new Float32Array(4000)
 for(let k=0;k<27;k++){shore.set([28,30],k*4)}
 shore.set([-.5,0,-.5,0,.5,1,.5,0],112)
 const a=plantsAround(3,6,shore),b=plantsAround(3,6,shore),far=plantsAround(203,6,shore)
 assert.equal(a.length,PLANTS)
 assert.deepEqual(a,b)
 assert.equal(new Set(a.map(keyOf)).size,PLANTS)
 assert.notDeepEqual(a.map(t=>t.x),far.map(t=>t.x))
 for(const t of a){
  const top=placeLocal(t,[0,1,0])
  assert.ok(Math.abs(top[1]-t.y-t.size)<1e-9)
 }
})

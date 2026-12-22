import assert from 'node:assert/strict'
import test from 'node:test'
import * as matter from '../game/breakage.js'

const WIND={x:850,z:573,speed:600}
const solid=list=>Object.assign(list,{all:list.slice()})
const tube=(radius,height,around=24,rows=20)=>{
 const out=[],at=(i,y)=>[Math.round(radius*Math.cos(i/around*6.283185307)),y,Math.round(radius*Math.sin(i/around*6.283185307))]
 for(let j=0;j<rows;j++)for(let i=0;i<around;i++){const low=j*height/rows|0,high=(j+1)*height/rows|0;out.push([...at(i,low),...at(i+1,low),...at(i+1,high),0],[...at(i,low),...at(i+1,high),...at(i,high),0])}
 return solid(out)
}
const ball=(radius,n=20)=>{
 const out=[],at=(i,j)=>{const a=i/n*6.283185307,b=j/n*3.14159265;return [Math.round(radius*Math.sin(b)*Math.cos(a)),Math.round(radius+radius*Math.cos(b)*.8),Math.round(radius*Math.sin(b)*Math.sin(a))]}
 for(let j=0;j<n;j++)for(let i=0;i<n;i++)out.push([...at(i,j),...at(i+1,j),...at(i+1,j+1),0],[...at(i,j),...at(i+1,j+1),...at(i,j+1),0])
 return solid(out)
}

const CASES=[
 ['palm',0,()=>tube(150,6000),[0,1000,-150]],
 ['pine',2,()=>tube(150,6000),[0,1000,-150]],
 ['driftwood',4,()=>tube(120,4000),[0,900,-120]],
 ['granite',5,()=>ball(900),[0,900,-900]],
 ['glass',7,()=>ball(300),[0,300,-300]],
]

function session([,material,mesh,[x,y,z]],key){
 const inst=matter.createInstance(key,material,mesh())
 for(let k=0;k<40&&inst.pieces.length<2;k++){
  const wire=matter.encodeStrike(key,{x:x+((k*7)%5-2)*8,y:y+((k*3)%5-2)*8,z,dx:0,dy:0,dz:1024,energy:60,tick:k*30})
  assert.equal(wire.length,16)
  const {body,event}=matter.decodeStrike(wire)
  assert.equal(body,key)
  matter.strike(inst,event,WIND)
 }
 return inst
}

for(const [index,entry] of CASES.entries()){
 test(entry[0]+' breaks and two runs of one event list agree',()=>{
  const first=session(entry,index+1),second=session(entry,index+1)
  assert.equal(first.pieces.length,['granite','glass'].includes(entry[0])?3:2)
  assert.equal(matter.stateHash([first]),matter.stateHash([second]))
 })
}

test('fire spreads, chars and repeats exactly',()=>{
 const burn=()=>{
  const inst=matter.createInstance(9,2,tube(150,6000))
  inst.fire=matter.createFire(inst,p=>p.map(v=>v/1000))
  matter.heatCells(inst,[0,500,150],600,1500)
  let peak=0
  for(let i=0;i<400&&inst.fire.warm;i++)peak=Math.max(peak,matter.stepFire(inst,WIND))
  return {inst,peak}
 }
 const first=burn(),second=burn()
 assert.ok(first.peak>50)
 assert.ok(first.inst.fire.charred)
 assert.equal(matter.stateHash([first.inst]),matter.stateHash([second.inst]))
})

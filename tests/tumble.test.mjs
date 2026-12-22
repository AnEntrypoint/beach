import assert from 'node:assert/strict'
import test from 'node:test'
import {createBody,settle,stepBody,pivot,rotate,unrotate,capsuleOf,overlap} from '../game/tumble.js'

const log=(length,radius)=>{
 const out=[]
 for(let j=0;j<=12;j++)for(let a=0;a<8;a++)out.push([radius*Math.cos(a*.785398),1+length*j/12,radius*Math.sin(a*.785398)])
 return out
}
const flat=p=>-p[1]

test('a felled trunk turns about its hinge and comes to rest on the ground',()=>{
 const body=createBody(log(5,.18))
 settle(body,flat)
 pivot(body,[.15,1,0])
 body.w=[0,0,-.22]
 for(let i=0;i<60*16&&!body.asleep;i++){
  stepBody(body,1/60,flat)
  assert.ok(body.x.every(Number.isFinite))
  assert.ok(Math.hypot(...body.v)<12)
 }
 assert.ok(body.asleep)
 assert.equal(body.hinge,null)
 assert.ok(body.x[1]>0&&body.x[1]<.5)
})

const beam=height=>createBody(log(2,.18).map(([x,y,z])=>[y-2,x+height,z]))
const run=(body,scene,others=[])=>{
 for(let i=0;i<60*16&&!body.asleep;i++){
  stepBody(body,1/60,flat,scene)
  for(const other of others)stepBody(other,1/60,flat,{statics:[],others:[body]})
  assert.ok(body.x.every(Number.isFinite))
 }
}

test('a falling body is stopped by an obstacle and comes to rest on it',()=>{
 const body=beam(3),posts=[-.8,.8].map(x=>({a:[x,1,-1],b:[x,1,1],radius:.25}))
 settle(body,flat)
 run(body,{statics:posts,others:[]})
 assert.ok(body.asleep&&body.age<14)
 assert.ok(body.x[1]>1.2,'held up at '+body.x[1])
 for(const post of posts)assert.ok((overlap(capsuleOf(body),post)?.depth??0)<.06)
})

test('a falling body is stopped by another body and both come to rest',()=>{
 const lower=beam(.2),upper=createBody(log(2,.18).map(([x,y,z])=>[x,z+2,y-2]))
 settle(lower,flat);settle(upper,flat)
 run(upper,{statics:[],others:[lower]},[lower])
 for(let i=0;i<600&&!lower.asleep;i++)stepBody(lower,1/60,flat,{statics:[],others:[upper]})
 assert.ok(upper.asleep&&lower.asleep)
 assert.ok(upper.x[1]-lower.x[1]>.25,'resting on top: '+upper.x[1]+' over '+lower.x[1])
 assert.ok((overlap(capsuleOf(upper),capsuleOf(lower))?.depth??0)<.06)
})

test('a hard hit wakes a sleeping body',()=>{
 const lower=beam(.2),upper=beam(3)
 settle(lower,flat);settle(upper,flat)
 lower.asleep=true
 let woke=false
 for(let i=0;i<240;i++){stepBody(upper,1/60,flat,{statics:[],others:[lower]});woke||=!lower.asleep}
 assert.ok(woke)
})

test('rotate and unrotate are inverses',()=>{
 const q=[.1,.2,.3,Math.sqrt(1-.14)],v=[1,-2,3]
 unrotate(q,rotate(q,v)).forEach((value,k)=>assert.ok(Math.abs(value-v[k])<1e-9))
})

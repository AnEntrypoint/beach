import assert from 'node:assert/strict'
import test from 'node:test'
import {createBody,settle,stepBody,pivot,rotate,unrotate} from '../game/tumble.js'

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

test('rotate and unrotate are inverses',()=>{
 const q=[.1,.2,.3,Math.sqrt(1-.14)],v=[1,-2,3]
 unrotate(q,rotate(q,v)).forEach((value,k)=>assert.ok(Math.abs(value-v[k])<1e-9))
})

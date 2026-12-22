import {wrack} from './wrack.js'

import {palmTree} from './palmTree.js'
import {thicket} from './thicket.js'
import {strandPlant} from './strandPlant.js'
function* nursery(bins,first=0,end=27){
 let slice=0;const rows=new Array(28*4).fill(0)
 let s=12345
 function rand(){s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296}
 for(let k=first;k<end;k++){
  s=361771+1073*k
  const faces=[]
  function tri(a,b,c,kind,tone){
   const lo=[],hi=[],mid=[]
   for(let m=0;m<3;m++){lo.push(Math.min(a[m],b[m],c[m])-.000002);hi.push(Math.max(a[m],b[m],c[m])+.000002);mid.push((a[m]+b[m]+c[m])/3)}
   faces.push({a,b,c,lo,hi,mid,kind,tone})
  }
  function quad(a,b,c,d,kind,tone){tri(a,b,c,kind,tone);tri(a,c,d,kind,tone)}
  if(k>=15)wrack({rand,tri,quad},k-15);else [palmTree,thicket,strandPlant][Math.floor(k/5)]({rand,tri,quad},k%5)

  const normals=new Map(),ids=new Map(),packed=new Map()
  function key(p){if(ids.has(p))return ids.get(p);const id=(Math.round(p[0]*100000)*262144+Math.round(p[1]*100000))*262144+Math.round(p[2]*100000);ids.set(p,id);return id}
  if(k>=15&&k<21)for(const {a,b,c} of faces){
   if(++slice>=600){slice=0;yield 0}
   const [x,y,z]=b.map((v,i)=>v-a[i]),[u,v,w]=c.map((v,i)=>v-a[i])
   const n=[y*w-z*v,z*u-x*w,x*v-y*u]
   for(const p of [a,b,c]){const id=key(p),m=normals.get(id)||[0,0,0];normals.set(id,n.map((v,i)=>v+m[i]))}
  }
  function encode(p){if(!normals.size)return 0;const id=key(p);if(!packed.has(id)){const n=normals.get(id),l=Math.hypot(...n)||1;packed.set(id,n.reduce((t,x)=>t*256+Math.round(127*x/l+128),0))}return packed.get(id)}
  function bounds(f){const low=[10,10,10],high=[-10,-10,-10];for(const face of f)for(let d=0;d<3;d++){low[d]=Math.min(low[d],face.lo[d]);high[d]=Math.max(high[d],face.hi[d])}return {low,high}}
  function area(b){const x=b.high[0]-b.low[0],y=b.high[1]-b.low[1],z=b.high[2]-b.low[2];return x*y+y*z+x*z}
  function* branch(f){
    if((slice+=f.length)>1800){slice=0;yield 0}
    const box=bounds(f),at=rows.length
    rows.push(...box.low,0,...box.high,0)
    if(f.length<=4){
     rows[at+7]=f.length
     for(const {a,b,c,kind,tone} of f){rows.push(a[0],a[1],a[2],kind,b[0]-a[0],b[1]-a[1],b[2]-a[2],tone??1,c[0]-a[0],c[1]-a[1],c[2]-a[2],a[3]??0,b[3]??1,c[3]??.5,a[4]??0,b[4]??0,c[4]??1,encode(a),encode(b),encode(c))}
    }else{
     let best=Infinity,axis=0,cut=0
     function merge(a,b){for(let i=0;i<3;i++){a.low[i]=Math.min(a.low[i],b.low[i]);a.high[i]=Math.max(a.high[i],b.high[i])}}
     for(let d=0;d<3;d++){
      let min=Infinity,max=-Infinity;for(let p of f){min=Math.min(min,p.mid[d]);max=Math.max(max,p.mid[d])}if(max<=min)continue
      let n=Math.min(f.length,bins),scale=n/(max-min),r=Array.from({length:n},()=>({...bounds([]),count:0}))
      for(let p of f){const t=r[Math.min(n-1,Math.floor((p.mid[d]-min)*scale))];t.count++;for(let i=0;i<3;i++){t.low[i]=Math.min(t.low[i],p.lo[i]);t.high[i]=Math.max(t.high[i],p.hi[i])}}
      let x=bounds([]),y=bounds([]),l=0,h=0
      for(let i=n-1;i>0;i--){merge(y,r[i]);h+=r[i].count;r[i].cost=h*area(y)}
      for(let i=0;i<n-1;i++){merge(x,r[i]);l+=r[i].count;let c=area(x)*l+r[i+1].cost;if(c<best){best=c;axis=d;cut=min+(i+1)/scale}}
     }
     let left=[],right=[];for(let p of f)(p.mid[axis]<cut?left:right).push(p)
     if(!left.length||!right.length){left=f;right=f.splice(f.length>>1)}yield* branch(left);yield* branch(right)
    }
    rows[at+3]=rows.length/4
  }
  rows[k*4]=rows.length/4;yield* branch(faces);rows[k*4+1]=rows.length/4;yield k
 }
 return new Float32Array(rows)
}

export const shoreTrees=new Float32Array(2800000)

let ready=false,loaded=false,queue=[],seen=[],pending=null,limits=[],nextFree=28,version=0
function variantChanges(a,b,c,d){
 const group=[a,b,c,d]
 for(let k=0;k<27;k++){const maker=group[Math.min(3,Math.floor(k/5))];if(seen[k]&&seen[k]!==maker&&!queue.includes(k))queue.push(k);seen[k]=maker}
}
variantChanges(palmTree,thicket,strandPlant,wrack)
export const groveStatsGW={start:Date.now(),received:0,staged:0,bytes:0}
function publishGrove(){if(ready&&loaded)gpu.writeBuffer(shoreTrees,0,nextFree*4)}
on('gpu',()=>{ready=true;publishGrove()})
files.bytes('cdn/value.4efabd2c573b6fe54daed88c02d52da1e9ecf7202c64c9cf4823ed81ecfa6376.glb').then(bytes=>{
 groveStatsGW.received=Date.now();groveStatsGW.bytes=bytes?.byteLength||0
 if(!bytes||bytes.byteLength<8898800)throw Error('no shore model')
 const view=ArrayBuffer.isView(bytes)?bytes:new Uint8Array(bytes)
 const offset=view.byteOffset, start=28+offset+new DataView(view.buffer,offset).getUint32(12,true)
 const words=new Float32Array(view.buffer,start,2224700)
 if(words[0]!==28||words[106]!==556175)throw Error('bad shore model')
 shoreTrees.set(words);nextFree=556175;version=1
 for(let k=0;k<27;k++)limits[k]=words[k*4+2]
 loaded=true;publishGrove();groveStatsGW.staged=Date.now()
}).catch(()=>{loaded=true;for(let k=0;k<27;k++)if(!queue.includes(k))queue.push(k)})

let editIndex,editPacked
function* rebuildPlant(k){
 const words=yield* nursery(24,k,k+1), rows=words.length/4-28
 let start=shoreTrees[k*4]
 if(!start||start+rows>limits[k]){
  if((nextFree+rows)*4>shoreTrees.length){console.log('shore variant exceeds geometry reserve');return}
  start=nextFree;nextFree+=rows;limits[k]=nextFree
 }
 if(!editPacked||editPacked.length<4*rows){editIndex=new Uint32Array(rows+1);editPacked=new Float32Array(rows*4)}
 const index=editIndex,packed=editPacked.subarray(0,rows*4)
 const data=words.subarray(112)
 let at=0,work=0
 for(let j=0;j<rows;){index[j]=start+at;const count=data[4*j+7];at+=2+count*3;j+=2+count*5;if(++work>=1024){yield 0;work=0}}
 const end=start+at;index[rows]=end;let attr=at;at=0
 for(let j=0;j<rows;){
  if(++work>=256){yield 0;work=0}
  const count=data[4*j+7]
  for(let m=0;m<8;m++)packed[4*at+m]=data[4*j+m]
  packed[4*at+3]=index[data[4*j+3]-28];at+=2;j+=2
  for(let n=0;n<count;n++){
   for(let m=0;m<12;m++)packed[4*at+m]=data[4*j+m]
   for(let m=0;m<8;m++)packed[4*attr+m]=data[4*j+12+m]
   packed[4*at+3]=start+attr;packed[4*at+7]=data[4*j+3]+data[4*j+7]*.0625
   at+=3;attr+=2;j+=5
  }
 }
 shoreTrees.set(packed,start*4);shoreTrees.set([start,end,start+rows,(start+rows-end)/2],k*4)
 shoreTrees[108]=++version
 gpu.writeBuffer(shoreTrees,start*4,rows*4);gpu.writeBuffer(shoreTrees,0,112)
}
on('frame',()=>{
 if(!ready||!loaded)return
 if(!pending&&queue.length)pending=rebuildPlant(queue.shift())
 if(pending&&pending.next().done){pending=null;if(!queue.length){editIndex=null;editPacked=null}}
})

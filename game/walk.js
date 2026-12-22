import {shoreTrees} from './groveData.js'
import {duneLine,bedHeight} from './ground.js'
import {createSand} from './sand.js'
import {placeLocal,toLocal} from './placement.js'

const RADIUS=.22,KNEE=.28,EYE=1.55,STEP=.1
export const WORLD={west:-500,east:500,south:-40,north:960}
export {duneLine,placeLocal,toLocal}
export const LEAF_KINDS=new Set([1,2,3,5,7,8])
const SOLID=new Set([0,4,6,9,10,11,12])

export function ground(x,y){return bedHeight(x,y)+sand.height(x,y)}

export const sand=createSand()
export const trees=[]

export function eachTriangle(start,end,hits,visit){
 const t=shoreTrees
 for(let i=start;i<end;){
  const at=i*4,next=t[at+3],count=t[at+7]
  if(!(next>i))return
  if(hits&&!hits(t,at)){i=next;continue}
  if(!count){i+=2;continue}
  for(let n=0;n<count;n++){
   const r=(i+2+3*n)*4
   visit(t[r],t[r+1],t[r+2],t[r+4],t[r+5],t[r+6],t[r+8],t[r+9],t[r+10],Math.floor(t[r+7]),i+2+3*n)
  }
  i=next
 }
}

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const mad=(a,d,k)=>[a[0]+d[0]*k,a[1]+d[1]*k,a[2]+d[2]*k]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const clamp01=v=>v<0?0:v>1?1:v

function onTriangle(p,a,b,c){
 const ab=sub(b,a),ac=sub(c,a),ap=sub(p,a),d1=dot(ab,ap),d2=dot(ac,ap)
 if(d1<=0&&d2<=0)return a
 const bp=sub(p,b),d3=dot(ab,bp),d4=dot(ac,bp)
 if(d3>=0&&d4<=d3)return b
 const vc=d1*d4-d3*d2
 if(vc<=0&&d1>=0&&d3<=0)return mad(a,ab,d1/(d1-d3))
 const cp=sub(p,c),d5=dot(ab,cp),d6=dot(ac,cp)
 if(d6>=0&&d5<=d6)return c
 const vb=d5*d2-d1*d6
 if(vb<=0&&d2>=0&&d6<=0)return mad(a,ac,d2/(d2-d6))
 const va=d3*d6-d5*d4
 if(va<=0&&d4-d3>=0&&d5-d6>=0)return mad(b,sub(c,b),(d4-d3)/(d4-d3+d5-d6))
 const k=1/(va+vb+vc)
 return mad(mad(a,ab,vb*k),ac,vc*k)
}

function nearestOnSegments(p,q,a,b){
 const d1=sub(q,p),d2=sub(b,a),r=sub(p,a),aa=dot(d1,d1),e=dot(d2,d2),f=dot(d2,r),c=dot(d1,r),m=dot(d1,d2),den=aa*e-m*m
 let s=den>1e-12?clamp01((m*f-c*e)/den):0,u=e>1e-12?(m*s+f)/e:0
 if(u<0){u=0;s=clamp01(-c/aa)}else if(u>1){u=1;s=clamp01((m-c)/aa)}
 return [mad(p,d1,s),mad(a,d2,u)]
}

function rayTriangle(o,d,a,b,c){
 const e1=sub(b,a),e2=sub(c,a),p=cross(d,e2),det=dot(e1,p)
 if(Math.abs(det)<1e-12)return -1
 const s=sub(o,a),u=dot(s,p)/det
 if(u<0||u>1)return -1
 const q=cross(s,e1),v=dot(d,q)/det
 if(v<0||u+v>1)return -1
 return dot(e2,q)/det
}

function gap(p,q,a,b,c){
 const t=rayTriangle(p,sub(q,p),a,b,c)
 let best=null,near=Infinity
 const keep=(s,w)=>{const v=sub(s,w),d=dot(v,v);if(d<near){near=d;best=v}}
 if(t>=0&&t<=1){const s=mad(p,sub(q,p),t);keep(s,s)}
 keep(p,onTriangle(p,a,b,c));keep(q,onTriangle(q,a,b,c))
 for(const [u,v] of [[a,b],[b,c],[c,a]]){const [s,w]=nearestOnSegments(p,q,u,v);keep(s,w)}
 return [Math.sqrt(near),best,cross(sub(b,a),sub(c,a))]
}

function boxOverlap(lo,hi){return (t,at)=>t[at]<=hi[0]&&t[at+4]>=lo[0]&&t[at+1]<=hi[1]&&t[at+5]>=lo[1]&&t[at+2]<=hi[2]&&t[at+6]>=lo[2]}

function near(x,z,y0,y1,found){
 for(const tree of trees){
  const span=tree.reach+1+(tree.parts?4*tree.size:0)
  if(Math.abs(tree.x-x)>span||Math.abs(tree.z-z)>span)continue
  for(const part of tree.parts??[null]){
   const a=toLocal(tree,[x,y0,z],part),b=toLocal(tree,[x,y1,z],part),pad=(RADIUS+.12)/tree.size
   const lo=[0,1,2].map(k=>Math.min(a[k],b[k])-pad),hi=[0,1,2].map(k=>Math.max(a[k],b[k])+pad)
   eachTriangle(tree.start,tree.end,boxOverlap(lo,hi),(ax,ay,az,ux,uy,uz,vx,vy,vz,kind)=>{
    if(!SOLID.has(kind))return
    if(part&&!part.keep([ax+(ux+vx)/3,ay+(uy+vy)/3,az+(uz+vz)/3]))return
    const p=placeLocal(tree,[ax,ay,az],part),q=placeLocal(tree,[ax+ux,ay+uy,az+uz],part),r=placeLocal(tree,[ax+vx,ay+vy,az+vz],part)
    if(Math.max(p[1],q[1],r[1])<y0-RADIUS)return
    found(p,q,r)
   })
  }
 }
}

export function slide(fromX,fromZ,toX,toZ){
 toX=Math.min(WORLD.east,Math.max(WORLD.west,toX));toZ=Math.min(WORLD.north,Math.max(WORLD.south,toZ))
 const length=Math.hypot(toX-fromX,toZ-fromZ)
 if(!(length>0)||length>2||!trees.length)return [toX,toZ]
 const steps=Math.ceil(length/STEP),mx=(toX-fromX)/steps,mz=(toZ-fromZ)/steps
 const floor=ground(fromX,fromZ),y0=floor+KNEE+RADIUS,y1=floor+EYE
 const triangles=[]
 near((fromX+toX)/2,(fromZ+toZ)/2,y0,y1,(p,q,r)=>triangles.push([p,q,r]))
 let x=fromX,z=fromZ
 for(let k=0;k<steps;k++){
  x+=mx;z+=mz
  for(let pass=0;pass<4;pass++){
   let worst=0,px=0,pz=0
   for(const [a,b,c] of triangles){
    if(Math.min(a[0],b[0],c[0])>x+RADIUS||Math.max(a[0],b[0],c[0])<x-RADIUS||Math.min(a[2],b[2],c[2])>z+RADIUS||Math.max(a[2],b[2],c[2])<z-RADIUS)continue
    const [distance,away,normal]=gap([x,y0,z],[x,y1,z],a,b,c)
    const depth=RADIUS-distance
    if(depth<=worst)continue
    let ox=away[0],oz=away[2],l=Math.hypot(ox,oz)
    if(l<1e-4){ox=normal[0];oz=normal[2];if(ox*mx+oz*mz>0){ox=-ox;oz=-oz}l=Math.hypot(ox,oz)}
    if(l<1e-6)continue
    worst=depth;px=ox/l;pz=oz/l
   }
   if(!worst)break
   x+=px*(worst+.001);z+=pz*(worst+.001)
  }
 }
 return [x,z]
}

export function aim(origin,direction,reach,wanted){
 let best=null
 for(const tree of trees){
  const cx=tree.x-origin[0],cz=tree.z-origin[2],flat=Math.hypot(cx,cz)
  if(flat>reach+tree.reach+(tree.parts?4*tree.size:0))continue
  for(const part of tree.parts??[null]){
   const o=toLocal(tree,origin,part),far=toLocal(tree,mad(origin,direction,1),part),d=sub(far,o)
   const limit=best?best.t:reach
   const slab=(t,at)=>{
    let enter=0,leave=limit
    for(let k=0;k<3;k++){
     const inv=1/(Math.abs(d[k])>1e-9?d[k]:1e-9),a=(t[at+k]-o[k])*inv,b=(t[at+4+k]-o[k])*inv
     enter=Math.max(enter,Math.min(a,b));leave=Math.min(leave,Math.max(a,b))
    }
    return enter<=leave
   }
   eachTriangle(tree.start,tree.end,slab,(ax,ay,az,ux,uy,uz,vx,vy,vz,kind)=>{
    if(!wanted(kind))return
    const t=rayTriangle(o,d,[ax,ay,az],[ax+ux,ay+uy,az+uz],[ax+vx,ay+vy,az+vz])
    if(t>0&&t<(best?best.t:reach)){const local=mad(o,d,t);if(!part||part.keep(local))best={t,tree,part,kind,local,point:mad(origin,direction,t)}}
   })
   if(part){
    const t=part.march(o,d,best?best.t:reach)
    if(t>0&&t<(best?best.t:reach))best={t,tree,part,kind:0,local:mad(o,d,t),point:mad(origin,direction,t)}
   }
  }
 }
 return best
}

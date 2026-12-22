import {shoreTrees} from './groveData.js'

const RADIUS=.22,KNEE=.28,EYE=1.55,STEP=.1
export const WORLD={west:-500,east:500,south:-40,north:960}
export const LEAF_KINDS=new Set([1,2,3,5,7,8])
const SOLID=new Set([0,4,6,9,10,11,12])

const smooth=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)}
export function duneLine(x){return 23.3+2.42*Math.sin(.182*x+.73)+1.46*Math.sin(.43*x-.3)}
export function ground(x,y){
 const d=y+.98*Math.sin(.55*x)+1.1*Math.sin(.23*x+1),axis=-9.55+1.68*Math.sin(.146*x-.44)+.46*Math.sin(.31*x+.81),b=y-axis
 const bar=.205*smooth(-2.65,.16,b)*(1-smooth(.16,3.45,b))-.12*smooth(-5,-3.7,b)*(1-smooth(-3.7,-1,b))
 const beach=bar+.093*Math.min(24,Math.max(-22,d))+.21*smooth(1,6,d)*Math.sin(.95*x+.3*y)*Math.sin(y*.99)+.052*Math.sin(x*1.7+y)*Math.cos(.93*y)
 if(y<6.5)return beach
 const z=y-duneLine(x),ridge=smooth(-5.8,1.8,z)*(1-smooth(1.8,7.4,z))
 const basin=.09*Math.sin(.49*x+.47*y)+.058*Math.sin(.77*y-.79*x)+.026*Math.sin(x*1.41+.96*y)
 const sand=.8+.031*Math.min(23,Math.max(0,y-8))+basin+.085*Math.cos(1.33*y+.97*Math.sin(.54*x))
 const bank=ridge*(.92+.48*Math.sin(.31*x+.4)+.21*Math.cos(.79*x+.55*y))
 const jungle=smooth(1,16,z)*(1.7+.41*Math.sin(.27*x+.23*y)+.33*Math.cos(.53*y))
 const k=smooth(6.5,11.8,y)
 return beach+(sand+bank+jungle-beach)*k}

export const trees=[]
export function readTrees(data){
 trees.length=0
 for(let j=0;j<146;j++){
  const at=(146+j)*4,pose=(292+j)*4,kind=(438+j)*4
  const size=data[at+3],start=data[kind],end=data[kind+1]
  if(!(size>0&&end>start))continue
  trees.push({j,x:data[at],y:data[at+1],z:data[at+2],size,c:data[pose],s:data[pose+1],bx:data[pose+2],bz:data[pose+3],start,end,variant:data[kind+3],seed:data[kind+2],reach:data[j*4],fall:null})
 }
 return trees
}

export function placeLocal(tree,p,top){
 let [x,y,z]=p
 const f=top&&tree.fall
 if(f){
  const rx=x-f.px,ry=y-f.h,rz=z-f.pz,u=rx*f.dx+rz*f.dz,c=Math.cos(f.angle),s=Math.sin(f.angle)
  const turned=u*c+ry*s
  x=f.px+rx+f.dx*(turned-u+f.slip)
  y=f.h-u*s+ry*c-f.drop
  z=f.pz+rz+f.dz*(turned-u+f.slip)
 }
 const hx=x*tree.c-z*tree.s,hz=x*tree.s+z*tree.c
 return [tree.x+tree.size*(hx+tree.bx*y),tree.y+tree.size*y,tree.z+tree.size*(hz+tree.bz*y)]
}

function toLocal(tree,p,top){
 let x=(p[0]-tree.x)/tree.size,y=(p[1]-tree.y)/tree.size,z=(p[2]-tree.z)/tree.size
 const hx=x-tree.bx*y,hz=z-tree.bz*y
 x=hx*tree.c+hz*tree.s;z=-hx*tree.s+hz*tree.c
 const f=top&&tree.fall
 if(!f)return [x,y,z]
 const rx=x-f.px-f.dx*f.slip,ry=y+f.drop-f.h,rz=z-f.pz-f.dz*f.slip,u=rx*f.dx+rz*f.dz,c=Math.cos(f.angle),s=Math.sin(f.angle)
 const back=u*c-ry*s
 return [f.px+rx+f.dx*(back-u),f.h+u*s+ry*c,f.pz+rz+f.dz*(back-u)]
}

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
  const span=tree.reach+1+(tree.fall?4*tree.size:0)
  if(Math.abs(tree.x-x)>span||Math.abs(tree.z-z)>span)continue
  const parts=tree.fall?2:1
  for(let part=0;part<parts;part++){
   const top=part===1
   const a=toLocal(tree,[x,y0,z],top),b=toLocal(tree,[x,y1,z],top),pad=(RADIUS+.12)/tree.size
   const lo=[0,1,2].map(k=>Math.min(a[k],b[k])-pad),hi=[0,1,2].map(k=>Math.max(a[k],b[k])+pad)
   eachTriangle(tree.start,tree.end,boxOverlap(lo,hi),(ax,ay,az,ux,uy,uz,vx,vy,vz,kind)=>{
    if(!SOLID.has(kind))return
    if(tree.fall){const mid=ay+(uy+vy)/3;if(top?mid<tree.fall.h:mid>=tree.fall.h)return}
    const p=placeLocal(tree,[ax,ay,az],top),q=placeLocal(tree,[ax+ux,ay+uy,az+uz],top),r=placeLocal(tree,[ax+vx,ay+vy,az+vz],top)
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
  if(flat>reach+tree.reach+(tree.fall?4*tree.size:0))continue
  for(let part=0;part<(tree.fall?2:1);part++){
   const top=part===1,o=toLocal(tree,origin,top),far=toLocal(tree,mad(origin,direction,1),top),d=sub(far,o)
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
    if(tree.fall){const mid=ay+(uy+vy)/3;if(top?mid<tree.fall.h:mid>=tree.fall.h)return}
    const t=rayTriangle(o,d,[ax,ay,az],[ax+ux,ay+uy,az+uz],[ax+vx,ay+vy,az+vz])
    if(t>0&&t<(best?best.t:reach))best={t,tree,top,kind,local:mad(o,d,t),point:mad(origin,direction,t)}
   })
  }
 }
 return best
}

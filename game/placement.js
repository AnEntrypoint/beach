import {duneLine,bedHeight} from './ground.js'
import {rotate,unrotate} from './tumble.js'

export const PLANTS=146
export const placedData=new Float32Array(PLANTS*3*4)

const f=Math.fround
const fract=v=>f(v-Math.floor(v))
export function dice(px,py){
 const x=f(px),y=f(py)
 let a=fract(f(x*f(.1031))),b=fract(f(y*f(.103))),c=fract(f(x*f(.0973)))
 const k=f(33.33),dot=f(f(f(a*f(b+k))+f(b*f(c+k)))+f(c*f(a+k)))
 a=f(a+dot);b=f(b+dot);c=f(c+dot)
 return fract(f(f(a+b)*c))
}
const snap=v=>Math.floor(v*64)/64
const even=v=>{const r=Math.round(v);return r-v===.5&&r%2?r-1:r}

const FRONT=[[-3.25,9.63,8.2],[-19,14,8],[-15,16,6],[-10,12,6.7],[-8.6,13.8,8.6],[-6.3,16,4.9],[-3.9,19,7],[5,16,6.7],[7.3,12,5.3],[9,14,8.4],[15,13,6],[18,15,8.7]]
function original(j){
 const a=Math.sin(j*21),b=Math.cos(j*3.7)
 if(j<12)return FRONT[j]
 if(j<25)return [(j-18)*3.85+.61*a,19+1.5*b,3.2+.83*a]
 if(j<36)return [(j-30)*3.65+.86*b,13.7+2*a+1.6*b,1.63+.61*b]
 return [(j>40?7.6:-8)+4.4*b,10.6+1.84*a,.57+.29*b]
}
function grove(vx,vz,j){
 if(j===0)return [-17.6,17.8,9.4]
 if(j===1)return [-19.4,18.6,7.6]
 const g=original(j),tx=even((vx-g[0])/46),lineX=g[0]+46*tx,first=duneLine(lineX)+g[1]-7.7,tz=Math.max(0,even((vz-first)/21))
 const seed=dice(f(j+f(f(5.1)*tx)),tz),far=Math.min(1,Math.abs(tx)+tz)
 const rx=(dice(f(f(tx*f(9.1))+j),tz+3)-.5)*far,rz=(dice(f(f(tz*f(4.7))-j),tx+11)-.5)*far
 return [lineX+1.35*(seed-.5)+19*rx,first+21*tz+1.7*(seed-.5)+9*rz,g[2]*(.91+.38*seed)*(1+.55*rx*rz*4)]
}
const DRIFT=[-9.6,15,-24,8.7,-13.1,22]
function anchor(vx,id){
 const group=Math.floor(id/4),member=id%4,mid=group*5.7-32,tile=even((vx-mid)/68.4)
 const a=f(group+f(.57)),b=f(tile+f(.57)),pick=dice(f(a*f(3.4)),f(b*f(3.4)))
 if(id>=54){
  const driftX=DRIFT[id-54],lap=even((vx-driftX)/54),stray=(dice(id,f(lap*f(5.7)))-.5)*Math.min(1,Math.abs(lap)),dx=driftX+54*lap+22*stray
  return [dx,10.8+2.7*Math.sin(id*6.85+dx*.19)+2*stray,id<56?1.97:.73]
 }
 const x=mid+tile*68.4+2.8*(pick-.5)+1.05*(member-1.5),line=duneLine(x)
 let z=line-5.2+5.5*dice(f(a-f(1.7)),f(b-f(1.7)))+1.54*Math.sin(id*33.4+tile)
 const far=Math.min(1,Math.abs(tile)),rx=(dice(id,f(tile*f(7.3)))-.5)*far,rz=(dice(f(tile*f(3.1)),id+9)-.5)*far
 let size=(.68+.65*dice(f(a+7),f(b+7)))*(.72+.44*Math.cos(id*3+pick))
 if(id>=48){z=line-4+4*pick;size=1.6+2.4*dice(f(a+member),f(b+member))}
 z+=rz*5;size*=1+.7*rx*rz*4
 return [x+14*rx,z,size]
}
function spot(vx,vz,j){
 if(j<46)return grove(vx,vz,j)
 if(j<94)return anchor(vx,Math.min(47,j-46))
 if(j>=134)return anchor(vx,48+j-134)
 const tree=grove(vx,vz,(j-94)%24),id=snap(tree[0])
 return [tree[0]+(dice(j,id)-.5)*5.1,tree[1]+(dice(j+4,id+4)-.5)*4.6,(j>=118?.72:1.35)+1.14*dice(j-9,id-9)]
}
const scaleOf=(g,j)=>j>=134?g[2]:g[2]*(j<12?.88:j>=46&&j<94?1.39:1.22)
function variantOf(j,seed){
 if(j>=134)return 15+j-134
 if(j>=94)return j%3===0?5+j%2:9
 if(j>=46)return 10+(j%4===0?(seed>.5?4:2):[0,1,3][j%3])
 return j%5+(j>=12?5:0)
}

export function plantsAround(vx,vz,shore){
 const out=[]
 for(let j=0;j<PLANTS;j++){
  const g=spot(vx,vz,j),size=scaleOf(g,j),seed=dice(snap(g[0])+17,snap(g[1])+17),variant=variantOf(j,seed)
  const start=shore[variant*4],end=shore[variant*4+1]
  if(!(size>0&&end>start))continue
  const box=start*4
  const wide=Math.hypot(Math.max(Math.abs(shore[box]),Math.abs(shore[box+4])),Math.max(Math.abs(shore[box+2]),Math.abs(shore[box+6])))
  const reach=(wide+(j>=46&&j<94?.14:.04)*Math.max(Math.abs(shore[box+1]),Math.abs(shore[box+5])))*size
  const angle=j<12?1.72*(seed-.5):6.28*seed
  out.push({j,x:g[0],y:bedHeight(g[0],g[1])-.027*size,z:g[1],size,c:Math.cos(angle),s:Math.sin(angle),bx:0,bz:0,start,end,variant,seed,reach,parts:null})
 }
 return out
}

export function sway(tree,seconds){
 const {j,x,z,seed}=tree
 if(j>=134)return
 const phase=seconds*1.6-.35*x-.2*z,bend=j<12?.005:j>=46&&j<94?.11:.028
 tree.bx=bend*(.7*Math.sin(phase)+.39*Math.sin(phase*1.77+seed))
 tree.bz=bend*.48*Math.cos(.76*phase)
}

export function packPlaced(trees,seconds,out=placedData){
 out.fill(0)
 for(const tree of trees){
  const {j}=tree
  let {bx,bz}=tree
  if(seconds!==null&&(bx||bz)){const still={...tree};sway(still,seconds);bx=still.bx;bz=still.bz}
  out.set([tree.x,tree.y,tree.z,tree.size],j*4)
  out.set([tree.c,tree.s,bx,bz],(PLANTS+j)*4)
  out.set([tree.start,tree.end,tree.seed,tree.variant],(2*PLANTS+j)*4)
 }
 return out
}

export function placeLocal(tree,p,part){
 let [x,y,z]=p
 const q=part?.pose
 if(q){
  const r=rotate(q.q,[x-q.px,y-q.py,z-q.pz])
  x=q.px+r[0]+q.tx;y=q.py+r[1]+q.ty;z=q.pz+r[2]+q.tz
 }
 const hx=x*tree.c-z*tree.s,hz=x*tree.s+z*tree.c
 return [tree.x+tree.size*(hx+tree.bx*y),tree.y+tree.size*y,tree.z+tree.size*(hz+tree.bz*y)]
}

export function toLocal(tree,p,part){
 let x=(p[0]-tree.x)/tree.size,y=(p[1]-tree.y)/tree.size,z=(p[2]-tree.z)/tree.size
 const hx=x-tree.bx*y,hz=z-tree.bz*y
 x=hx*tree.c+hz*tree.s;z=-hx*tree.s+hz*tree.c
 const q=part?.pose
 if(!q)return [x,y,z]
 const r=unrotate(q.q,[x-q.tx-q.px,y-q.ty-q.py,z-q.tz-q.pz])
 return [q.px+r[0],q.py+r[1],q.pz+r[2]]
}

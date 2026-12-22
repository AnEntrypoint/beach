const GRAVITY=9.81,SUBSTEP=1/120,ITERATIONS=5

const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const scale=(a,s)=>[a[0]*s,a[1]*s,a[2]*s]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]

export function rotate(q,v){
 const u=[q[0],q[1],q[2]],t=scale(cross(u,v),2)
 return add(add(v,scale(t,q[3])),cross(u,t))
}
export const unrotate=(q,v)=>rotate([-q[0],-q[1],-q[2],q[3]],v)

export function createBody(points){
 const centre=[0,0,0]
 for(const p of points)for(let k=0;k<3;k++)centre[k]+=p[k]/points.length
 const second=[0,0,0]
 for(const p of points)for(let k=0;k<3;k++)second[k]+=(p[k]-centre[k])**2/points.length
 const turn=[0,1,2].map(k=>1/Math.max(.02,second[(k+1)%3]+second[(k+2)%3]))
 return {centre,x:[...centre],q:[0,0,0,1],v:[0,0,0],w:[0,0,0],turn,contacts:hull(points,centre),hinge:null,post:null,still:0,age:0,asleep:false,hit:0,bounce:.15,grip:.8,sink:0}
}

function hull(points,centre){
 const best=new Map()
 let low=1e9,high=-1e9
 for(const p of points){low=Math.min(low,p[1]);high=Math.max(high,p[1])}
 for(const p of points){
  const r=sub(p,centre),band=Math.min(7,Math.floor((p[1]-low)/((high-low)||1)*8))
  for(let a=0;a<8;a++){
   const reach=r[0]*Math.cos(a*.7853981634)+r[2]*Math.sin(a*.7853981634),key=band*8+a,held=best.get(key)
   if(!held||reach>held.reach)best.set(key,{reach,r})
  }
 }
 return [...new Set([...best.values()].map(e=>e.r))].map(r=>({r,give:0}))
}

export function settle(body,under){
 for(const c of body.contacts)c.give=Math.max(0,under(add(body.x,rotate(body.q,c.r))))
}

export function pivot(body,at){
 body.hinge={at,local:unrotate(body.q,sub(at,body.x))}
}

export function recentre(parent,points){
 const body=createBody(points),shift=rotate(parent.q,sub(body.centre,parent.centre))
 body.x=add(parent.x,shift)
 body.q=[...parent.q]
 body.v=add(parent.v,cross(parent.w,shift))
 body.w=[...parent.w]
 return body
}

const spin=(body,v)=>{const local=unrotate(body.q,v);return rotate(body.q,[local[0]*body.turn[0],local[1]*body.turn[1],local[2]*body.turn[2]])}

function impulse(body,r,j){
 body.v=add(body.v,j)
 body.w=add(body.w,spin(body,cross(r,j)))
}

const give=(body,r,n)=>1+dot(cross(spin(body,cross(r,n)),r),n)

function contact(body,r,n,depth,dt){
 let u=add(body.v,cross(body.w,r))
 const approach=dot(u,n)
 const push=Math.min(1.2,Math.max(0,depth-.004)*.2/dt)
 const target=Math.max(push,approach<-1.1?-approach*body.bounce:0)
 if(approach>=target)return 0
 const jn=(target-approach)/give(body,r,n)
 impulse(body,r,scale(n,jn))
 u=add(body.v,cross(body.w,r))
 const along=sub(u,scale(n,dot(u,n))),speed=Math.hypot(...along)
 if(speed>1e-4){
  const t=scale(along,-1/speed)
  impulse(body,r,scale(t,Math.min(speed/give(body,r,t),jn*body.grip)))
 }
 return Math.max(0,-approach)
}

function hold(body){
 const {at,local}=body.hinge,r=rotate(body.q,local),drift=sub(add(body.x,r),at)
 for(let k=0;k<3;k++){
  const n=[0,0,0];n[k]=1
  const u=add(body.v,cross(body.w,r))[k]
  impulse(body,r,scale(n,-(u+drift[k]*18)/give(body,r,n)))
 }
}

function substep(body,dt,under){
 body.v[1]-=GRAVITY*dt
 body.v=scale(body.v,1-.05*dt)
 body.w=scale(body.w,1-.25*dt)
 body.x=add(body.x,scale(body.v,dt))
 const [x,y,z,w]=body.q,[a,b,c]=body.w,h=dt/2
 const q=[x+h*(a*w+b*z-c*y),y+h*(b*w+c*x-a*z),z+h*(c*w+a*y-b*x),w-h*(a*x+b*y+c*z)],l=Math.hypot(...q)
 body.q=q.map(v=>v/l)
 const touching=[]
 for(const point of body.contacts){
  const r=rotate(body.q,point.r),p=add(body.x,r)
  const depth=under(p)-point.give+body.sink
  if(depth>0)touching.push([r,[0,1,0],depth])
  const post=body.post
  if(post&&p[1]<post.top){
   const dx=p[0]-post.x,dz=p[2]-post.z,d=Math.hypot(dx,dz)
   if(d<post.radius&&d>1e-3)touching.push([r,[dx/d,0,dz/d],Math.min(.05,post.radius-d)])
  }
 }
 for(let k=0;k<ITERATIONS;k++){
  if(body.hinge)hold(body)
  for(const [r,n,depth] of touching)body.hit=Math.max(body.hit,contact(body,r,n,k?0:depth,dt))
 }
 if(body.hinge&&2*(body.q[0]**2+body.q[2]**2)>.34)body.hinge=null
 return touching.length
}

export function stepBody(body,dt,under){
 if(body.asleep)return false
 let left=Math.min(dt,.1),touched=0
 while(left>1e-6){const h=Math.min(SUBSTEP,left);touched+=substep(body,h,under);left-=h}
 body.age+=dt
 body.still=touched&&!body.hinge&&Math.hypot(...body.v)<.12&&Math.hypot(...body.w)<.15?body.still+dt:0
 if(body.still>.5||body.age>14)body.asleep=true
 return true
}

export function poseOf(body,size){
 const [px,py,pz]=body.centre.map(v=>v/size),t=sub(body.x,body.centre).map(v=>v/size)
 return {px,py,pz,q:body.q,tx:t[0],ty:t[1],tz:t[2]}
}

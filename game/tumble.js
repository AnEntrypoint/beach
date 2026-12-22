const GRAVITY=9.81,SUBSTEP=1/120,ITERATIONS=5,HARD=1.2,BIN=.6,HOME={x:0,y:0,z:0,c:1,s:0},ALONE={statics:[],others:[]}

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

const outward=(f,v)=>[v[0]*f.c-v[2]*f.s,v[1],v[0]*f.s+v[2]*f.c]
const inward=(f,v)=>[v[0]*f.c+v[2]*f.s,v[1],v[2]*f.c-v[0]*f.s]
const outPoint=(f,p)=>add(outward(f,p),[f.x,f.y,f.z])
const inPoint=(f,p)=>inward(f,sub(p,[f.x,f.y,f.z]))
export const placeCapsule=(f,c)=>({a:outPoint(f,c.a),b:outPoint(f,c.b),radius:c.radius})
export const capsuleOf=body=>placeCapsule(body.frame,{a:add(body.x,rotate(body.q,body.capsule.a)),b:add(body.x,rotate(body.q,body.capsule.b)),radius:body.capsule.radius})

const median=list=>list.sort((a,b)=>a-b)[list.length>>1]
const meanOf=points=>{
 const out=[0,0,0]
 for(const p of points)for(let k=0;k<3;k++)out[k]+=p[k]/points.length
 return out
}

export function fit(points,widest=.8){
 const centre=meanOf(points),m=[0,0,0,0,0,0]
 for(const p of points){
  const [x,y,z]=sub(p,centre)
  m[0]+=x*x;m[1]+=y*y;m[2]+=z*z;m[3]+=x*y;m[4]+=x*z;m[5]+=y*z
 }
 let u=[.5,.7,.51]
 for(let n=0;n<24;n++){
  const v=[m[0]*u[0]+m[3]*u[1]+m[4]*u[2],m[3]*u[0]+m[1]*u[1]+m[5]*u[2],m[4]*u[0]+m[5]*u[1]+m[2]*u[2]],l=Math.sqrt(dot(v,v))
  if(!(l>1e-12))break
  u=scale(v,1/l)
 }
 u=scale(u,1/Math.sqrt(dot(u,u)))
 const off=[]
 let low=1e9,high=-1e9
 for(const p of points){
  const r=sub(p,centre),t=dot(r,u),side=sub(r,scale(u,t))
  low=Math.min(low,t);high=Math.max(high,t)
  off.push(Math.sqrt(dot(side,side)))
 }
 const radius=Math.min(widest,Math.max(.03,median(off))),middle=(low+high)/2
 return {a:add(centre,scale(u,Math.min(middle,low+radius))),b:add(centre,scale(u,Math.max(middle,high-radius))),radius}
}

export function capsulesOf(points,blob=false){
 const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]
 for(const p of points)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k])}
 if(blob||Math.max(hi[0]-lo[0],hi[2]-lo[2])>(hi[1]-lo[1])*1.5)return [fit(points,1.5)]
 const bins=[]
 for(const p of points)(bins[Math.floor((p[1]-lo[1])/BIN)]??=[]).push(p)
 const nodes=[]
 let widest=.5
 for(const bin of bins){
  if(!bin)continue
  const at=meanOf(bin),radius=Math.min(widest,Math.max(.03,median(bin.map(p=>Math.sqrt((p[0]-at[0])**2+(p[2]-at[2])**2)))))
  widest=Math.min(.5,radius*1.5)
  nodes.push({at,radius})
 }
 if(nodes.length<2)return nodes.map(n=>({a:n.at,b:n.at,radius:n.radius}))
 return nodes.slice(1).map((n,i)=>({a:i?nodes[i].at:[nodes[0].at[0],lo[1],nodes[0].at[2]],b:i===nodes.length-2?[n.at[0],hi[1],n.at[2]]:n.at,radius:(n.radius+nodes[i].radius)/2}))
}

export function boundOf(capsules){
 const at=meanOf(capsules.flatMap(c=>[c.a,c.b]))
 let reach=0
 for(const c of capsules)for(const p of [c.a,c.b])reach=Math.max(reach,Math.hypot(...sub(p,at))+c.radius)
 return {at,reach}
}

export function overlap(mine,other){
 const u=sub(mine.b,mine.a),v=sub(other.b,other.a),w=sub(mine.a,other.a)
 const a=dot(u,u),e=dot(v,v),f=dot(v,w),clamp=t=>Math.max(0,Math.min(1,t))
 let s=0,t=0
 if(a<=1e-9)t=e<=1e-9?0:clamp(f/e)
 else{
  const c=dot(u,w)
  if(e<=1e-9)s=clamp(-c/a)
  else{
   const b=dot(u,v),denom=a*e-b*b
   s=denom>1e-9*a*e?clamp((b*f-c*e)/denom):.5
   t=(b*s+f)/e
   if(t<0){t=0;s=clamp(-c/a)}else if(t>1){t=1;s=clamp((b-c)/a)}
  }
 }
 const near=add(mine.a,scale(u,s)),gap=sub(near,add(other.a,scale(v,t))),d=Math.sqrt(dot(gap,gap)),depth=mine.radius+other.radius-d
 if(depth<=0)return null
 const n=d>1e-6?scale(gap,1/d):[0,1,0]
 return {n,depth,on:sub(near,scale(n,mine.radius))}
}

export function createBody(points){
 const centre=[0,0,0]
 for(const p of points)for(let k=0;k<3;k++)centre[k]+=p[k]/points.length
 const second=[0,0,0]
 for(const p of points)for(let k=0;k<3;k++)second[k]+=(p[k]-centre[k])**2/points.length
 const turn=[0,1,2].map(k=>1/Math.max(.02,second[(k+1)%3]+second[(k+2)%3]))
 const capsule=fit(points.map(p=>sub(p,centre))),mass=capsule.radius**2*(Math.hypot(...sub(capsule.b,capsule.a))+capsule.radius*4/3)
 return {centre,capsule,mass,frame:HOME,near:null,launched:null,ignore:new Set(),x:[...centre],q:[0,0,0,1],v:[0,0,0],w:[0,0,0],turn,contacts:hull(points,centre),hinge:null,post:null,still:0,age:0,asleep:false,hit:0,bounce:.15,grip:.8,sink:0}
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

const velocity=(body,r)=>add(body.v,cross(body.w,r))
const relative=(body,r,other,s)=>sub(outward(body.frame,velocity(body,r)),outward(other.frame,velocity(other,s)))

function collide(body,other,r,s,n,depth,dt){
 const own=inward(body.frame,n),theirs=inward(other.frame,scale(n,-1))
 let u=relative(body,r,other,s)
 const approach=dot(u,n)
 const push=Math.min(1.2,Math.max(0,depth-.004)*.2/dt)
 const target=Math.max(push,approach<-1.1?-approach*body.bounce:0)
 if(approach>=target)return 0
 const jn=(target-approach)/(give(body,r,own)/body.mass+give(other,s,theirs)/other.mass)
 impulse(body,r,scale(own,jn/body.mass))
 impulse(other,s,scale(theirs,jn/other.mass))
 u=relative(body,r,other,s)
 const along=sub(u,scale(n,dot(u,n))),speed=Math.hypot(...along)
 if(speed>1e-4){
  const t=scale(along,-1/speed),mine=inward(body.frame,t),back=inward(other.frame,scale(t,-1))
  const jt=Math.min(speed/(give(body,r,mine)/body.mass+give(other,s,back)/other.mass),jn*body.grip)
  impulse(body,r,scale(mine,jt/body.mass))
  impulse(other,s,scale(back,jt/other.mass))
 }
 return Math.max(0,-approach)
}

export function wake(body){
 body.asleep=false
 body.still=0
 body.age=Math.min(body.age,9)
}

const lever=(body,at)=>sub(inPoint(body.frame,at),body.x)

function bump(body,scene,touching,pairs){
 if(!scene.statics.length&&!scene.others.length)return
 const mine=capsuleOf(body)
 for(const solid of scene.statics){
  const hit=overlap(mine,solid)
  if(hit)touching.push([lever(body,hit.on),inward(body.frame,hit.n),Math.min(.05,hit.depth)])
 }
 for(const other of scene.others){
  const hit=overlap(mine,capsuleOf(other))
  if(!hit){body.ignore.delete(other);other.ignore.delete(body);continue}
  if(body.ignore.has(other)||other.ignore.has(body))continue
  const r=lever(body,hit.on),s=lever(other,hit.on),depth=Math.min(.05,hit.depth)
  if(other.asleep&&dot(relative(body,r,other,s),hit.n)<-HARD)wake(other)
  if(other.asleep)touching.push([r,inward(body.frame,hit.n),depth])
  else pairs.push([other,r,s,hit.n,depth])
 }
}

function substep(body,dt,under,scene){
 body.v[1]-=GRAVITY*dt
 body.v=scale(body.v,1-.05*dt)
 body.w=scale(body.w,1-.25*dt)
 body.x=add(body.x,scale(body.v,dt))
 const [x,y,z,w]=body.q,[a,b,c]=body.w,h=dt/2
 const q=[x+h*(a*w+b*z-c*y),y+h*(b*w+c*x-a*z),z+h*(c*w+a*y-b*x),w-h*(a*x+b*y+c*z)],l=Math.hypot(...q)
 body.q=q.map(v=>v/l)
 const touching=[],pairs=[]
 bump(body,scene,touching,pairs)
 const braced=touching.length+pairs.length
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
  for(const [other,r,s,n,depth] of pairs)body.hit=Math.max(body.hit,collide(body,other,r,s,n,k?0:depth,dt))
 }
 if(body.hinge&&2*(body.q[0]**2+body.q[2]**2)>.34)body.hinge=null
 return {touched:touching.length+pairs.length,braced}
}

export function stepBody(body,dt,under,scene=ALONE){
 if(body.asleep)return false
 let left=Math.min(dt,.1),touched=0,braced=0
 while(left>1e-6){const h=Math.min(SUBSTEP,left),hit=substep(body,h,under,scene);touched+=hit.touched;braced+=hit.braced;left-=h}
 body.age+=dt
 body.still=touched&&(!body.hinge||braced)&&Math.hypot(...body.v)<.12&&Math.hypot(...body.w)<.15?body.still+dt:0
 if(body.still>.5||body.age>14)body.asleep=true
 return true
}

export function poseOf(body,size){
 const [px,py,pz]=body.centre.map(v=>v/size),t=sub(body.x,body.centre).map(v=>v/size)
 return {px,py,pz,q:body.q,tx:t[0],ty:t[1],tz:t[2]}
}

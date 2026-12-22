import {readFileSync,writeFileSync,unlinkSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {unpackPlants} from '../runtime/plants.js'

const root=new URL('../game/cdn/',import.meta.url).pathname
const model=root+'value.0f16a3f2cdae43d7033244b502c354f3568cc546ec29bfb9c0d7a78e6e432fb4.bin'
const COLUMNS=4,ROWS=2,VIEWS=4,WIDE=128,TALL=192,SUPER=3,LEVELS=5,EDGE=1.04,STEEP=[.447,.894]

const random=seed=>()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const scale=(a,s)=>[a[0]*s,a[1]*s,a[2]*s]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>scale(a,1/(Math.hypot(...a)||1))
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v))

function limb(out,a,b,ra,rb,tone){
 const axis=unit(sub(b,a)),side=unit(cross(axis,Math.abs(axis[1])>.9?[1,0,0]:[0,1,0])),other=cross(axis,side)
 const ring=(c,r,k)=>{const n=add(scale(side,Math.cos(k/7*6.2831853)),scale(other,Math.sin(k/7*6.2831853)));return {p:add(c,scale(n,r)),n}}
 for(let k=0;k<7;k++){
  const p=ring(a,ra,k),q=ring(a,ra,k+1),s=ring(b,rb,k),t=ring(b,rb,k+1)
  out.push({v:[p.p,q.p,s.p],n:[p.n,q.n,s.n],tone,wood:1},{v:[q.p,t.p,s.p],n:[q.n,t.n,s.n],tone,wood:1})
 }
}

function leaf(out,at,normal,along,long,wide,tone,centre){
 const side=unit(cross(normal,along)),tip=add(at,scale(along,long)),tail=sub(at,scale(along,long)),mid=add(at,scale(along,long*.15))
 const lean=unit(add(scale(unit(sub(at,centre)),.72),scale(normal,.45)))
 for(const s of [1,-1])out.push({v:[tail,add(mid,scale(side,wide*s)),tip],n:[lean,lean,lean],tone,wood:0})
}

function broadleaf(seed,form){
 const next=random(seed),between=(a,b)=>a+(b-a)*next(),out=[]
 const bole=form.bole,fork=[0,bole,0]
 limb(out,[0,-.02,0],scale(fork,.55),form.girth*1.5,form.girth,.5)
 limb(out,scale(fork,.55),fork,form.girth,form.girth*.8,.5)
 const clumps=[]
 for(let i=0;i<form.clumps;i++){
  const turn=i*2.39996+between(-.4,.4),rise=(i+.5)/form.clumps,reach=Math.sqrt(1-Math.pow(rise*1.7-.8,2)*.72)*form.spread*between(.55,1)
  const at=[fork[0]+Math.cos(turn)*reach,form.base+(.93-form.base)*rise+between(-.035,.035),fork[2]+Math.sin(turn)*reach]
  const size=between(.7,1.25)*form.clump
  clumps.push({at,size})
  const elbow=add(scale(add(fork,at),.5),[0,between(.0,.07),0])
  limb(out,fork,elbow,form.girth*.55,form.girth*.3,.45)
  limb(out,elbow,at,form.girth*.3,form.girth*.1,.45)
 }
 clumps.push({at:[fork[0],.9-form.clump*.6,fork[2]],size:form.clump*1.2})
 for(const {at,size} of clumps){
  const tint=between(.55,1.3)
  for(let k=0;k<form.leaves;k++){
   const z=between(-1,1),turn=between(0,6.2831853),ring=Math.sqrt(1-z*z),r=Math.pow(next(),.55)*size*1.25
   const offset=[Math.cos(turn)*ring*r*1.15,z*r*form.flat,Math.sin(turn)*ring*r*1.15]
   const where=add(at,offset),normal=unit([between(-.7,.7),between(.2,1),between(-.7,.7)]),along=unit(cross(normal,unit([between(-1,1),between(-.3,.3),between(-1,1)])))
   leaf(out,where,normal,along,form.long*between(.8,1.3),form.long*form.width,tint*between(.82,1.12),at)
  }
 }
 return out
}

function palms(floats,plant){
 const out=[],start=floats[plant*4],end=floats[plant*4+1]
 for(let row=start;row<end;){
  const count=floats[row*4+7];row+=2
  for(let n=0;n<count;n++,row+=3){
   const at=row*4,a=[floats[at],floats[at+1],floats[at+2]],b=add(a,[floats[at+4],floats[at+5],floats[at+6]]),c=add(a,[floats[at+8],floats[at+9],floats[at+10]])
   const kind=Math.floor(floats[at+7])
   out.push({v:[a,b,c],kind,tone:clamp(.7+(floats[at+7]-kind)*3,.6,1.2)})
  }
 }
 return out
}

function upright(triangles){
 const bins=Array.from({length:24},()=>[0,0]),of=y=>Math.max(0,Math.min(23,Math.floor(y*24)))
 for(const t of triangles)if(t.kind===0||t.kind===6)for(const p of t.v){const bin=bins[of(p[1])];bin[0]+=p[0];bin[1]++}
 const centres=bins.map(([sum,count])=>count?sum/count:null)
 for(let i=1;i<24;i++)centres[i]??=centres[i-1]
 for(let i=22;i>=0;i--)centres[i]??=centres[i+1]
 const at=y=>{const s=Math.max(0,Math.min(23,y*24-.5)),i=Math.min(22,Math.floor(s));return centres[i]+(centres[i+1]-centres[i])*(s-i)}
 return triangles.map(t=>({...t,v:t.v.map(p=>[p[0]-at(p[1]),p[1],p[2]])}))
}

function frame(triangles){
 let top=-1e9,low=1e9,half=0
 for(const t of triangles)for(const p of t.v){top=Math.max(top,p[1]);low=Math.min(low,p[1])}
 for(const t of triangles)for(const p of t.v)half=Math.max(half,Math.hypot(p[0],p[2]))
 low=Math.max(0,low)
 const tall=(top-low)/2,wide=half*EDGE
 return {top,low,half,mid:low+tall,wide,rise:Math.max(tall,tall*STEEP[0]+wide*STEEP[1])*EDGE,deep:Math.hypot(half,tall)*EDGE}
}

function viewOf(i,j){
 const ex=i/(VIEWS-1)*2-1,ey=j/(VIEWS-1)*2-1,x=(ex+ey)/2,z=(ex-ey)/2
 const way=unit([x,Math.max(0,1-Math.abs(x)-Math.abs(z)),z])
 const right=unit(cross([0,1,0],way))
 return {way,right,up:cross(way,right)}
}

function occlusion(triangles,box){
 const n=28,cells=new Float32Array(n*n*n),cell=(box.top-box.low)/n
 const index=p=>{const x=Math.floor(p[0]/cell+n/2),y=Math.floor((p[1]-box.low)/cell),z=Math.floor(p[2]/cell+n/2);return x<0||y<0||z<0||x>=n||y>=n||z>=n?-1:x+n*(y+n*z)}
 for(const t of triangles){
  if(t.wood)continue
  const i=index(scale(add(add(t.v[0],t.v[1]),t.v[2]),1/3))
  if(i>=0)cells[i]+=Math.hypot(...cross(sub(t.v[1],t.v[0]),sub(t.v[2],t.v[0])))/2/(cell*cell)
 }
 const ways=[[0,1,0],[.6,.7,0],[-.6,.7,0],[0,.7,.6],[0,.7,-.6]].map(unit)
 return p=>{
  let open=0
  for(const way of ways){let depth=0;for(let s=1;s<12;s++){const i=index(add(p,scale(way,s*cell)));if(i>=0)depth+=cells[i]}open+=Math.exp(-depth*.8)}
  return open/ways.length
 }
}

function paint(colour,deep,column,row,triangles,box,open,view,u,v){
 const height=box.top-box.low,{way,right,up}=view
 const w=WIDE*SUPER,h=TALL*SUPER
 const depth=new Float32Array(w*h).fill(-1e9),ink=new Float32Array(w*h*3)
 for(const t of triangles){
  const s=t.v.map(p=>{const q=sub(p,[0,box.mid,0]);return [(dot(q,right)/box.wide+1)*w/2,(1-dot(q,up)/box.rise)*h/2,dot(q,way)]})
  const area=(s[1][0]-s[0][0])*(s[2][1]-s[0][1])-(s[2][0]-s[0][0])*(s[1][1]-s[0][1])
  if(Math.abs(area)<1e-6)continue
  const face=unit(cross(sub(t.v[1],t.v[0]),sub(t.v[2],t.v[0])))
  const centre=scale(add(add(t.v[0],t.v[1]),t.v[2]),1/3),lit=open(centre),high=clamp((centre[1]-box.low)/height)
  const radial=unit([centre[0]/Math.max(.05,box.half),(centre[1]-box.low-height*.66)/(height*.34),centre[2]/Math.max(.05,box.half)])
  const x0=Math.max(0,Math.floor(Math.min(s[0][0],s[1][0],s[2][0]))),x1=Math.min(w-1,Math.ceil(Math.max(s[0][0],s[1][0],s[2][0])))
  const y0=Math.max(0,Math.floor(Math.min(s[0][1],s[1][1],s[2][1]))),y1=Math.min(h-1,Math.ceil(Math.max(s[0][1],s[1][1],s[2][1])))
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const b=((s[1][0]-x-.5)*(s[2][1]-y-.5)-(s[2][0]-x-.5)*(s[1][1]-y-.5))/area
   const c=((s[2][0]-x-.5)*(s[0][1]-y-.5)-(s[0][0]-x-.5)*(s[2][1]-y-.5))/area
   const a=1-b-c
   if(b<0||c<0||a<0)continue
   const z=a*s[0][2]+b*s[1][2]+c*s[2][2],at=y*w+x
   if(z<=depth[at])continue
   depth[at]=z
   const wood=t.wood??([0,4,6,9].includes(t.kind)?1:0)
   let normal
   if(t.n)normal=unit(add(add(scale(t.n[0],a),scale(t.n[1],b)),scale(t.n[2],c)))
   else normal=unit(add(scale(radial,.7),scale(face,dot(face,way)<0?-.5:.5)))
   const shade=wood?.1*t.tone*(.55+.45*high):clamp(.3+.7*t.tone*(.28+.72*lit)*(.5+.5*high),.3,1)
   ink[at*3]=shade;ink[at*3+1]=clamp(normal[0],-1,1);ink[at*3+2]=clamp(normal[2],-1,1)
  }
 }
 const across=COLUMNS*VIEWS*WIDE,left=column*VIEWS*WIDE+u*WIDE,top=row*VIEWS*TALL+v*TALL
 for(let y=0;y<TALL;y++)for(let x=0;x<WIDE;x++){
  let held=0,r=0,g=0,b=0,z=0
  for(let j=0;j<SUPER;j++)for(let i=0;i<SUPER;i++){
   const at=(y*SUPER+j)*w+x*SUPER+i
   if(depth[at]<=-1e9)continue
   held++;r+=ink[at*3];g+=ink[at*3+1];b+=ink[at*3+2];z+=depth[at]
  }
  const to=(top+y)*across+left+x
  if(!held)continue
  colour[to*4]=Math.round(r/held*255);colour[to*4+1]=Math.round((g/held*.5+.5)*255);colour[to*4+2]=Math.round((b/held*.5+.5)*255);colour[to*4+3]=Math.round(held/SUPER/SUPER*255)
  deep[to]=Math.round(clamp(z/held/box.deep*.5+.5)*255)
 }
}

function bleed(colour,deep,left,top,across){
 const w=WIDE,h=TALL,filled=new Uint8Array(w*h),to=i=>(top+(i/w|0))*across+left+i%w
 let edge=[]
 for(let i=0;i<w*h;i++)if(colour[to(i)*4+3]){filled[i]=1;edge.push(i)}
 while(edge.length){
  const found=new Map()
  for(const i of edge)for(const [j,ok] of [[i-1,i%w>0],[i+1,i%w<w-1],[i-w,i>=w],[i+w,i<w*h-w]]){
   if(!ok||filled[j])continue
   const sum=found.get(j)??[0,0,0,0,0]
   for(let k=0;k<3;k++)sum[k]+=colour[to(i)*4+k]
   sum[3]+=deep[to(i)];sum[4]++;found.set(j,sum)
  }
  for(const [j,sum] of found){filled[j]=1;for(let k=0;k<3;k++)colour[to(j)*4+k]=sum[k]/sum[4];deep[to(j)]=sum[3]/sum[4]}
  edge=[...found.keys()]
 }
}

function shrink(image,w,h,n){
 const out=new Uint8Array(w/2*h/2*n)
 for(let y=0;y<h/2;y++)for(let x=0;x<w/2;x++)for(let k=0;k<n;k++){
  let sum=0
  for(let j=0;j<2;j++)for(let i=0;i<2;i++)sum+=image[((2*y+j)*w+2*x+i)*n+k]
  out[(y*w/2+x)*n+k]=Math.round(sum/4)
 }
 return out
}

function keepCoverage(level,base,w,h,tw,th,baseW,btw,bth){
 for(let row=0;row<h/th;row++)for(let col=0;col<w/tw;col++){
  let want=0
  for(let y=0;y<bth;y++)for(let x=0;x<btw;x++)want+=base[((row*bth+y)*baseW+col*btw+x)*4+3]
  want/=255*btw*bth
  const alpha=[]
  for(let y=0;y<th;y++)for(let x=0;x<tw;x++)alpha.push(level[((row*th+y)*w+col*tw+x)*4+3])
  const sorted=alpha.slice().sort((a,b)=>b-a),count=Math.round(want*alpha.length)
  if(!count)continue
  const cut=Math.max(1,sorted[Math.min(count,alpha.length)-1]),gain=Math.min(8,128/cut)
  alpha.forEach((a,i)=>{level[((row*th+(i/tw|0))*w+col*tw+i%tw)*4+3]=Math.min(255,Math.ceil(a*gain))})
 }
}

function pyramid(image,w,h,n,cover){
 const sheet=new Uint8Array(w*(h*3/2)*n),put=(level,lw,lh,x,y)=>{for(let r=0;r<lh;r++)sheet.set(level.subarray(r*lw*n,(r+1)*lw*n),((y+r)*w+x)*n)}
 put(image,w,h,0,0)
 let raw=image,lw=w,lh=h,x=0
 for(let l=1;l<cover.levels;l++){
  raw=shrink(raw,lw,lh,n);lw/=2;lh/=2
  const kept=raw.slice()
  if(n===4)keepCoverage(kept,image,lw,lh,cover.tw>>l,cover.th>>l,w,cover.tw,cover.th)
  put(kept,lw,lh,x,h);x+=lw
 }
 return sheet
}

const floats=await unpackPlants(readFileSync(model))
const trees=[
 broadleaf(3,{bole:.3,base:.34,girth:.022,spread:.25,clumps:13,clump:.105,leaves:158,long:0.0235,width:.48,flat:.75}),
 broadleaf(11,{bole:.45,base:.5,girth:.018,spread:.27,clumps:10,clump:.1,leaves:172,long:0.0246,width:.46,flat:.6}),
 broadleaf(23,{bole:.16,base:.16,girth:.02,spread:.23,clumps:15,clump:.11,leaves:151,long:0.0224,width:.52,flat:.9}),
 broadleaf(37,{bole:.52,base:.58,girth:.016,spread:.28,clumps:9,clump:.095,leaves:165,long:0.0269,width:.42,flat:.55}),
 broadleaf(41,{bole:.22,base:.22,girth:.024,spread:.2,clumps:14,clump:.095,leaves:158,long:0.0213,width:.5,flat:1.15}),
 broadleaf(59,{bole:.07,base:.05,girth:.012,spread:.26,clumps:12,clump:.12,leaves:138,long:0.0302,width:.44,flat:.8}),
 upright(palms(floats,0)),
 upright(palms(floats,2)),
]
const across=COLUMNS*VIEWS*WIDE,down=ROWS*VIEWS*TALL
const colour=new Uint8Array(across*down*4),deep=new Uint8Array(across*down),boxes=[]
trees.forEach((tree,i)=>{
 const box=frame(tree),open=occlusion(tree,box),column=i%COLUMNS,row=i/COLUMNS|0
 boxes.push(box)
 for(let v=0;v<VIEWS;v++)for(let u=0;u<VIEWS;u++){
  paint(colour,deep,column,row,tree,box,open,viewOf(u,v),u,v)
  bleed(colour,deep,column*VIEWS*WIDE+u*WIDE,row*VIEWS*TALL+v*TALL,across)
 }
})
function save(pixels,w,h,mode,lossless){
 const raw=root+'forest.raw',out=root+'forest.webp'
 writeFileSync(raw,pixels)
 execFileSync('python3',['-I','-c','import sys\nfrom PIL import Image\nw,h=int(sys.argv[3]),int(sys.argv[4])\nim=Image.frombytes(sys.argv[5],(w,h),open(sys.argv[1],"rb").read())\nim.save(sys.argv[2],"WEBP",lossless=sys.argv[6]=="1",quality=90,alpha_quality=100,method=6,exact=True)',raw,out,String(w),String(h),mode,lossless?'1':'0'])
 const bytes=readFileSync(out),name='value.'+createHash('sha256').update(bytes).digest('hex')+'.webp'
 writeFileSync(root+name,bytes);unlinkSync(out);unlinkSync(raw)
 console.log(mode,w,h,name,bytes.length)
}
for(const divide of [1,2]){
 let c=colour,d=deep,w=across,h=down
 if(divide===2){c=shrink(c,w,h,4);d=shrink(d,w,h,1);w/=2;h/=2}
 const cover={levels:divide===1?LEVELS:LEVELS-1,tw:WIDE/divide,th:TALL/divide}
 save(pyramid(c,w,h,4,cover),w,h*3/2,'RGBA',false)
 save(pyramid(d,w,h,1,cover),w,h*3/2,'L',false)
}
console.log(JSON.stringify(boxes.map(b=>[b.mid,b.wide,b.rise,b.deep,b.top].map(x=>+x.toFixed(4)))))

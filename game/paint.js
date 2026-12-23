export function ripplePicture(){
 const size=256,waves=[],data=new Uint8Array(size*size*4),field=new Float32Array(size*size*2)
 let seed=7
 const rand=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
 while(waves.length<40){
  const kx=Math.round(rand()*24-12),ky=Math.round(rand()*24-6),len=Math.hypot(kx,ky)
  if(len<3||len>16)continue
  waves.push([kx,ky,rand()*6.283185307,(.55+.9*rand())/len**.9])
 }
 let peak=0
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  let sx=0,sy=0
  for(const [kx,ky,phase,amp] of waves){
   const angle=6.283185307*(kx*x+ky*y)/size+phase,slope=amp*Math.cos(angle)/(1-.45*Math.sin(angle))
   sx+=kx*slope;sy+=ky*slope
  }
  const i=2*(y*size+x)
  field[i]=sx;field[i+1]=sy;peak+=sx*sx+sy*sy
 }
 const scale=.22/Math.sqrt(peak/(size*size))
 for(let i=0;i<size*size;i++){
  for(let c=0;c<2;c++)data[4*i+c]=Math.max(0,Math.min(255,Math.round(127.5+127.5*field[2*i+c]*scale)))
  data[4*i+3]=255
 }
 return data
}

export function foamPicture(){
 const size=512,data=new Uint8Array(size*size*4)
 const hash=(x,y,s)=>{let h=Math.imul(x*374761393+y*668265263+s*1442695041|0,1274126177);h^=h>>>13;h=Math.imul(h,1274126177);return((h^h>>>16)>>>0)/4294967296}
 const value=(u,v,cells,s)=>{
  const x=u*cells,y=v*cells,i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j,a=fx*fx*(3-2*fx),b=fy*fy*(3-2*fy),at=(p,q)=>hash((i+p)%cells,(j+q)%cells,s)
  return (at(0,0)*(1-a)+at(1,0)*a)*(1-b)+(at(0,1)*(1-a)+at(1,1)*a)*b
 }
 const nearest=(u,v,cells,s)=>{
  const x=u*cells,y=v*cells,i=Math.floor(x),j=Math.floor(y)
  let first=9,second=9,id=0
  for(let q=-1;q<=1;q++)for(let p=-1;p<=1;p++){
   const cx=(i+p+cells)%cells,cy=(j+q+cells)%cells
   const d=Math.hypot(i+p+hash(cx,cy,s)-x,j+q+hash(cx,cy,s+1)-y)
   if(d<first){second=first;first=d;id=hash(cx,cy,s+2)}else if(d<second)second=d
  }
  return [first,second,id]
 }
 const lace=new Float32Array(size*size)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x/size,v=y/size,wu=u+.035*(value(u,v,9,3)-.5),wv=v+.035*(value(u,v,9,4)-.5)
  const big=nearest((wu+1)%1,(wv+1)%1,11,11),mid=nearest((wu+1)%1,(wv+1)%1,29,21),small=nearest(u,v,71,31)
  const web=1-Math.min(1,(big[1]-big[0])*1.8),fine=1-Math.min(1,(mid[1]-mid[0])*1.7)
  const i=y*size+x
  lace[i]=.34*web+.28*fine+.16*value(u,v,7,5)+.12*value(u,v,23,6)+.07*value(u,v,89,7)+.03*hash(x,y,8)
  const radius=.28+.3*small[2],rim=Math.max(0,1-Math.abs(small[0]-radius)*7),inside=Math.max(0,1-small[0]/radius)
  data[4*i+1]=Math.round(255*Math.min(1,.25+.75*rim+.3*inside*(small[2]>.6)))
  data[4*i+2]=Math.round(255*Math.min(1,.5*fine+.5*value(u,v,41,9)))
  data[4*i+3]=255
 }
 const order=Array.from(lace.keys()).sort((a,b)=>lace[a]-lace[b])
 order.forEach((i,rank)=>{data[4*i]=Math.round(255*rank/(size*size-1))})
 return data
}

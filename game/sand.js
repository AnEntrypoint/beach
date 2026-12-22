const CELL=.125,SIDE=32,REACH=.63,CORE=.08,RATE=2600,LOWEST=-1300,HIGHEST=1450

const smooth=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)}

export function createSand(){
 const chunks=new Map()
 let digs=[],wiped=null
 const before=(a,b)=>a.time-b.time||a.author-b.author||a.seq-b.seq
 function add(i,j,amount){
  const key=Math.floor(i/SIDE)+','+Math.floor(j/SIDE)
  let chunk=chunks.get(key)
  if(!chunk)chunks.set(key,chunk=new Int32Array(SIDE*SIDE))
  chunk[(i-Math.floor(i/SIDE)*SIDE)+SIDE*(j-Math.floor(j/SIDE)*SIDE)]+=amount
 }
 function pour({x,z,tilt,power}){
  const sign=Math.sign(tilt),seconds=power/100
  for(let j=Math.floor((z-REACH)/CELL);j<=Math.ceil((z+REACH)/CELL);j++)
   for(let i=Math.floor((x-REACH)/CELL);i<=Math.ceil((x+REACH)/CELL);i++){
    const far=Math.hypot(i*CELL-x,j*CELL-z)
    if(far<REACH)add(i,j,Math.round(sign*seconds*RATE*(1-smooth(CORE,REACH,far))))
   }
 }
 const read=(i,j)=>{
  const a=Math.floor(i/SIDE),b=Math.floor(j/SIDE),chunk=chunks.get(a+','+b)
  return chunk?Math.min(HIGHEST,Math.max(LOWEST,chunk[(i-a*SIDE)+SIDE*(j-b*SIDE)])):0
 }
 return {
  apply(event){
   if(event.type==='reset'){
    if(wiped&&before(event,wiped)<0)return
    wiped=event
    chunks.clear()
    digs=digs.filter(dig=>before(dig,event)>0)
    digs.forEach(pour)
   }else if(event.type==='dig'&&!(wiped&&before(event,wiped)<0)){
    digs.push(event)
    pour(event)
   }
  },
  clear(){chunks.clear();digs=[];wiped=null},
  height(x,z){
   if(!chunks.size)return 0
   const u=x/CELL,v=z/CELL,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j
   return ((read(i,j)*(1-a)+read(i+1,j)*a)*(1-b)+(read(i,j+1)*(1-a)+read(i+1,j+1)*a)*b)/1000
  },
 }
}

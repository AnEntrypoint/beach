const PREFIX='glasswater.world.v1:',LIMIT=4000

const toText=bytes=>btoa(String.fromCharCode(...bytes))
const toBytes=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0))
const storageOf=()=>{try{return globalThis.localStorage??null}catch{return null}}

export function loadWorld(name,storage=storageOf()){
 try{
  const saved=JSON.parse(storage?.getItem(PREFIX+name)??'null')
  if(!saved)return null
  return {clock:saved.clock,saved:saved.saved,authors:saved.authors??[],events:saved.events.map(([author,seq,time,type,x,z,yaw,tilt,power,bytes])=>({author,seq,time,type,x,z,yaw,tilt,power,...(bytes&&{bytes:toBytes(bytes)})}))}
 }catch{return null}
}

export function saveWorld(name,{clock,saved,authors=[],events},storage=storageOf()){
 try{
  storage?.setItem(PREFIX+name,JSON.stringify({clock,saved,authors,events:events.slice(-LIMIT).map(e=>[e.author,e.seq,e.time,e.type,e.x,e.z,e.yaw,e.tilt,e.power,e.bytes?toText(e.bytes):null])}))
  return true
 }catch{return false}
}

export function clearWorld(name,storage=storageOf()){
 try{storage?.removeItem(PREFIX+name)}catch{}
}

import {bedHeight} from './ground.js'
import {dice} from './placement.js'

const smooth=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)}
const TAU=6.2831853,REACH=21,STEPS=5

export function seaHeight(x,z,t,size,span){
 const deep=Math.max(0,-z-12),ramp=Math.min(1,deep/16),lag=.25*(16*ramp*ramp*ramp*(1-.5*ramp)+Math.max(0,deep-16))
 const offshore=smooth(12,26,-z)
 const shift=offshore>0?offshore*(1.3*Math.sin(.114*x+.05*z)+.72*Math.sin(.19*x-.087*z)):0
 const phase=(3.68*t-(z+14)-.37*x-.72*Math.sin(.19*x)-4-lag+shift)/34
 const wave=Math.floor(phase),set=Math.floor(wave/4),big=wave-4*set===1+Math.floor(dice(set,64)*2)
 const seed=TAU*dice(wave,31),seed2=TAU*dice(wave,57)
 const along=x+.14*(z+24),split=Math.floor(span/256)*.01*(1-.82*smooth(14,36,-z))
 const a=.394*along+seed,b=.684*along+seed2,c=.219*along+seed2-seed
 const packet=.5+.5*Math.sin(1.18*(.62*Math.cos(a)+.38*Math.cos(b)+.27*Math.sin(c)))
 const envelope=.98+(.56+.67*packet-.98)*split
 const height=(big?2.18:.92+.53*dice(wave,17))*envelope
 const raw=(phase-wave)*34,window=smooth(0,6,raw)*(1-smooth(20,32,raw))
 const behind=raw-window*split*(2.14*Math.sin(.276*along+seed)+.86*Math.sin(.478*along+seed2))
 const near=smooth(.42,4.67,behind)*(1-smooth(10.3,18.2,behind)),far=smooth(.05,7.3,behind)*(1-smooth(15.3,24.2,behind))
 const body=near+(far-near)*offshore,shoulder=body*smooth(2.5,5.9,behind)
 const tide=.25*Math.cos(t*(TAU/96))-.055,scale=Math.min(2.2,Math.max(1,size))
 const lull=(1-.77*body)*(1-.48*offshore)
 const heave=lull*(.045*Math.sin(x*.69+z*.98-3.39*t+.63*Math.sin(.27*x-.47*t))+.032*Math.sin(x*-1.12+z*.87-3.72*t+.49*Math.sin(.36*z+.39*t))+.019*Math.sin(x*1.64+z*1.23-4.48*t+.67*Math.sin(.48*x-.52*t)))
 return tide+scale*(1-.575*offshore)*(height*(.66*body+.077*shoulder)+.165*shoulder-.398)+heave
}

export function cursorPoint({u,v,aspect,x,z,yaw,tilt,time,size,span},ground){
 const eye=[x,1.55+Math.max(0,ground(x,z)),z]
 const sx=(u-.5)*aspect*1.04,sy=(v-.5)*-1.04
 const fx=Math.sin(yaw),fz=-Math.cos(yaw),rx=Math.cos(yaw),rz=Math.sin(yaw),level=Math.sin(tilt),lean=Math.cos(tilt)
 const forward=lean+sy*level,rise=sy*lean-level
 let dx=rx*sx+fx*forward,dy=rise,dz=rz*sx+fz*forward
 const length=Math.hypot(dx,dy,dz)
 dx/=length;dy/=length;dz/=length
 const reach=top=>Math.min(REACH,Math.max(0,(eye[1]-top)/Math.max(.06,-dy)))
 let far=reach(0)
 for(let k=0;k<STEPS;k++){
  const px=eye[0]+dx*far,pz=eye[2]+dz*far,sand=ground(px,pz)
  far=reach(Math.max(sand,bedHeight(px,pz)<.9?seaHeight(px,pz,time,size,span):sand))
 }
 return {x:eye[0]+dx*far,z:eye[2]+dz*far}
}

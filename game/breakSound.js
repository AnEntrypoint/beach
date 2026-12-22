import {context,output} from '../runtime/sound.js'

let noise=null,crackle=null

function buffer(){
 if(noise)return noise
 noise=context.createBuffer(1,context.sampleRate,context.sampleRate)
 const data=noise.getChannelData(0)
 for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
 return noise
}

const live=()=>context&&context.state==='running'

function burst(at,length,frequency,q,level,type='bandpass'){
 const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain()
 source.buffer=buffer()
 filter.type=type;filter.frequency.value=frequency;filter.Q.value=q
 gain.gain.setValueAtTime(level,at)
 gain.gain.exponentialRampToValueAtTime(.001,at+length)
 source.connect(filter).connect(gain).connect(output)
 source.start(at,Math.random()*.6,length+.02)
}

function ring(at,frequency,length,level,drop=1){
 const source=context.createOscillator(),gain=context.createGain()
 source.frequency.setValueAtTime(frequency,at)
 source.frequency.exponentialRampToValueAtTime(frequency*drop,at+length)
 gain.gain.setValueAtTime(level,at)
 gain.gain.exponentialRampToValueAtTime(.001,at+length)
 source.connect(gain).connect(output)
 source.start(at);source.stop(at+length+.02)
}

export function strikeSound(material){
 if(!live())return
 const at=context.currentTime,hard=Math.min(1,material.toughness/170),brittle=material.brittle/255
 burst(at,.05+.05*(1-hard),900+2600*hard,1.2,.5)
 if(material.shape==='lump')for(const ratio of [1,2.76,5.4])ring(at,(520+700*brittle)*ratio*(.95+Math.random()*.1),.12+.1*brittle,.11/ratio)
 else{ring(at,150+material.density*.12,.11,.35,.6);burst(at+.012,.09,420,3,.35)}
}

export function breakSound(material){
 if(!live())return
 const at=context.currentTime
 const count=material.shape==='lump'?14:22
 for(let i=0;i<count;i++){
  const when=at+Math.random()*Math.random()*.55
  if(material.shape==='lump')burst(when,.02+Math.random()*.05,1200+Math.random()*3800,2,.35*Math.random()+.08)
  else{burst(when,.015+Math.random()*.04,600+Math.random()*2400,4,.5*Math.random()+.1);if(i%5===0)ring(when,90+Math.random()*120,.16,.2,.7)}
 }
 burst(at+.05,.5,160,.7,.7,'lowpass')
}

export function crashSound(material){
 if(!live())return
 const at=context.currentTime
 ring(at,62,.45,.6,.55)
 burst(at,.6,240,.6,.8,'lowpass')
 burst(at+.02,.25,material.shape==='lump'?2500:900,.8,.25)
}

export function igniteSound(){
 if(!live())return
 const at=context.currentTime,source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain()
 source.buffer=buffer();source.loop=true
 filter.type='bandpass';filter.Q.value=.8
 filter.frequency.setValueAtTime(120,at)
 filter.frequency.exponentialRampToValueAtTime(1400,at+.35)
 filter.frequency.exponentialRampToValueAtTime(260,at+1.3)
 gain.gain.setValueAtTime(.001,at)
 gain.gain.exponentialRampToValueAtTime(.7,at+.22)
 gain.gain.exponentialRampToValueAtTime(.001,at+1.4)
 source.connect(filter).connect(gain).connect(output)
 source.start(at);source.stop(at+1.45)
 for(let i=0;i<12;i++)burst(at+.15+Math.random()*.9,.006+Math.random()*.02,1800+Math.random()*3800,3,.1+Math.random()*.3,'highpass')
}

export function crackleSound(level){
 if(!live())return
 if(!crackle){
  if(level<=0)return
  const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain()
  source.buffer=buffer();source.loop=true
  filter.type='lowpass';filter.frequency.value=320
  gain.gain.value=0
  source.connect(filter).connect(gain).connect(output)
  source.start()
  crackle={source,gain,next:context.currentTime}
 }
 crackle.gain.gain.setTargetAtTime(Math.min(.32,level*.3),context.currentTime,.2)
 if(level<=0){crackle.source.stop(context.currentTime+1);crackle=null;return}
 crackle.next=Math.max(crackle.next,context.currentTime)
 while(crackle.next<context.currentTime+.1){
  burst(crackle.next,.004+Math.random()*.012,1500+Math.random()*4500,3,Math.min(.5,level)*Math.random()*Math.random()*.8,'highpass')
  crackle.next+=Math.random()*.16/(.3+level)
 }
}

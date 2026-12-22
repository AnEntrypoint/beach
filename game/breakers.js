import {context,output} from '../runtime/sound.js'

const water=new Float32Array(256*8+8), enabled=new Float32Array(4)
export const buffers={beachWaterGW:water,observeGW:enabled}
export const shader=`
var<storage,read> observeGW:array<vec4f>;
var<storage,read_write> beachWaterGW:array<vec4f>;

fn observeWaterGW(i:u32){
 if observeGW[0].x==0.||beachWaterGW[i+256u].w==observeGW[0].x{return;}
 let base=vec2i(i32(i%16u),i32(i/16u))*24;var sum=vec4f(0.);var props=vec4f(0.);var bright=0.;
 for(var j=0;j<36;j++){
 let cell=base+vec2i(2+4*(j%6),2+4*(j/6));let n=idx(cell);
 let s=shore[n];if s.y<.002{continue;}let v=current[n];let gas=foamNowGW(n);
 let speed=length(v.xy);let air=smoothstep(.00005,.018,gas.y+gas.z);
 let ax=vec2i(1,0);let du=current[idx(cell-ax)].xy-current[idx(cell+ax)].xy;
 let dv=current[idx(cell-ax.yx)].xy-current[idx(cell+ax.yx)].xy;
 let turbulence=min(2.,length(du)+length(dv));let squeeze=max(0.,du.x+dv.y);
 var slam=0.;if cell.y>=36&&cell.y<252{slam=saturate(-jetReturn[jetColumn(cell)].w*12.);}
 let fall=max(0.,waterCell(cell-4*ax.yx)-waterCell(cell+4*ax.yx));
 let crash=min(3.,slam*3.+max(0.,v.z)*.67+min(2.,squeeze)*air+min(1.,fall)*speed*.35);
 let shallow=1.-smoothstep(.055,.5,s.y);

 let crest=smoothstep(.09,.42,fall)*smoothstep(.24,1.1,speed)*max(air,smoothstep(.12,.65,v.z));
 let here=gridB()-16.+(vec2f(cell)+.5)/12.-controls[2].xy;
 let distanceGW=length(here);
 var liftGW=0.;
 if crest>.001 && distanceGW<9.{
 let topGW=max(waterCell(cell),waterCell(cell-4*ax.yx));
 let troughGW=min(waterCell(cell+9*ax.yx),waterCell(cell+18*ax.yx));
 let heightGW=smoothstep(.16,1.12,topGW-troughGW);
 liftGW=heightGW*(1.-smoothstep(.65,9.,distanceGW))*sqrt(crest);}
 bright=max(bright,crest*(1.-smoothstep(3.4,32.,distanceGW))+.65*liftGW);
 let shear=min(speed,3.)*(.04+.54*shallow+.42*air)*(.23+turbulence);
 let bubbles=air*(.055+.43*min(speed,2.)+.48*turbulence)+slam;
 let drain=shallow*max(0.,-v.y)*(.18+.82*air);
 let energy=vec4f(crash,shear,bubbles,drain);sum+=energy;
 props+=vec4f(vec2f(cell)+.5,min(s.y,2.),turbulence)*dot(energy,vec4f(1.));}

 for(var row=0u;row<96u;row+=2u){
 let j=vec2i(i32(i32(i32(i/2u)+64)),i32(i32(row+i%2u)));let p=shelfPos(j);
 let d=p-controls[2].xy;let sep=dot(d,d);
 if sep>=1024.||all(abs(p-gridB())<vec2f(15.8)){continue;}
 let a=outerSurf[shelfIndex(j)];if a.x<.02{continue;}
 let front=outerSurf[shelfIndex(j+vec2i(0,1))];
 let drop=a.w+a.x-front.w-front.x;
 let crest=smoothstep(.08,.36,drop)*smoothstep(.24,1.1,a.z/a.x);
 bright=max(bright,crest*(1.-smoothstep(3.4,32.,sqrt(sep))));}
 beachWaterGW[i]=sum/36.;
 let mass=max(.00001,dot(sum,vec4f(1.)));
 let rel=gridB()-16.+props.xy/(12.*mass)-controls[2].xy;
 beachWaterGW[256u+i]=vec4f(rel,bright,observeGW[0].x);
 if i==0u{
 let cell=vec2i((controls[2].xy-gridB()+16.)*12.);let k=idx(cell);
 beachWaterGW[512]=vec4f(shore[k].yz,current[k].xy);
 beachWaterGW[513]=vec4f(controls[9].yx,1.55+max(0.,shore[k].x)-waterCell(cell),observeGW[0].x);}
}`
export const surfStats={reads:0,voices:0,steps:0,under:false,opening:0,level:0}
let seed=24391
function noise(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/2147483648-1}
const clamp=x=>Math.max(0,Math.min(1,x))
let master,filter,edge,brush,active=false,ready=false,waiting=false,next=0,serial=0,previousX,previousZ,contact=0,swiping=false
const bands=[],energy=new Float64Array(4),position=new Float64Array(4)
on('gpu',()=>{ready=true})
function smooth(param,v,t){param.setTargetAtTime(v,context.currentTime,t)}

function* bed(kind){
 const len=[68593,75913,83207,91481,39107][kind], b=context.createBuffer(2,len,24000)
 for(let ear=0;ear<2;ear++){
 const a=b.getChannelData(ear);let low=0,high=0
 const slow=[.012,.035,.18,.065,.24][kind],fast=[.082,.39,1,.72,1][kind]
 for(let i=0;i<len;i++){if(i&&i%16384===0)yield;let n=noise();low+=slow*(n-low);high+=fast*(n-high);a[i]=(high-low)*[1.6,.57,.18,.38,.31][kind]}
 if(kind===1||kind===2||kind===3){
 const count=kind===2?8400:2640
 let budget=0;for(let j=0;j<count;j++){
 let start=Math.floor((.5+.5*noise())*len),freq=[0,490,3570,1190][kind]*Math.pow(2,noise()*1.28),amp=noise()*.16
 let period=24000/freq,span=Math.floor(period*(5+2*noise()))
 budget+=span;if(budget>18000){budget=0;yield}for(let n=0;n<span;n++){let t=n/span;a[(start+n)%len]+=amp*Math.sin(6.283185*n/period*(1+.043*t))*Math.min(1,t*12)*(1-t)**3}
 }}
 for(let j=0;j<128;j++)a[j]=a[j]*j/128+a[len-1]*(1-j/128)
 }
 const src=context.createBufferSource(),gain=context.createGain(),pan=context.createStereoPanner()
 src.buffer=b;src.loop=true;gain.gain.value=0;src.connect(gain);gain.connect(pan);pan.connect(kind===4?master:filter);src.start();surfStats.voices++
 return {src,gain,pan}
}
function init(){
 master=context.createBiquadFilter();master.type='highpass';master.frequency.value=44;master.Q.value=.6;master.connect(output)
 filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=2200;filter.Q.value=-3
 edge=context.createBiquadFilter();edge.type='highshelf';edge.frequency.value=3700;filter.connect(edge);edge.connect(master)
}
function mix(){
 if(!filter||!edge||!master)init()
 energy.fill(0);position.fill(0);let opening=0
 for(let i=0;i<256;i++){
 const j=1024+i*4,x=water[j],z=water[j+1],dist2=x*x+z*z+1.6
 opening=Math.max(opening,water[j+2]);const pan=(x*water[2052]+z*water[2053])/Math.sqrt(dist2)
 for(let k=0;k<4;k++){let power=water[i*4+k]/(4+dist2);energy[k]+=power;position[k]+=power*pan}
 }
 const under=water[2054]<0;surfStats.under=under;surfStats.opening=opening
 smooth(filter.frequency,under?465:Math.min(11900,2200*Math.pow(5,opening)),.035);smooth(edge.gain,under?0:8*Math.max(0,opening-1),.04)
 for(let k=0;k<bands.length;k++){
 let v=bands[k],e=energy[k],drive=Math.sqrt(e),level=[.32,.26,.25,.21][k]*drive/(1+.55*drive)
 if(k===0)level+=.035
 smooth(v.gain.gain,level,level>v.gain.gain.value?.046:.27);smooth(v.pan.pan,.89*position[k]/(.0001+e),.085)
 smooth(v.src.playbackRate,.89+.17*clamp(drive)+.047*opening,.19)
 }
 surfStats.level=energy[0]+energy[1]+energy[2]+energy[3]
}
function stepSound(side,vx,vz){
 let d=water[2048];if(d>=.56||surfStats.under)return
 const wet=clamp((d-.001)/.046),push=clamp(Math.hypot(water[2050]-.76*vx,water[2051]-.76*vz)/4),size=6700
 const b=context.createBuffer(1,size,24000),a=b.getChannelData(0);let grit=0,roll=0,rub=0,swirl=0
 for(let i=0;i<size;i++){
 let t=i/size,n=noise();grit+=.045*(noise()-grit);roll+=.08*(n-roll);rub+=.41*(n-rub);swirl+=.11*(noise()-swirl)
 const env=Math.min(1,t*6)*(1-t)**2*(.76+.24*Math.sin(t*13))
 a[i]=env*((1-wet)*(.08*rub+.04*n)*(.36+6*Math.abs(grit))*(1-.39*clamp(water[2049]))+wet*(.026*roll+.009*swirl)*(.55+push))
 }
 if(wet>0)for(let j=0;j<15;j++){
 const start=Math.floor(600+(noise()+1)*1600),span=Math.floor(1200+700*noise());let l=0
 for(let i=0;i<span;i++){l+=.24*(noise()-l);a[start+i]+=wet*.006*(.6+push)*Math.sin(Math.PI*i/span)*l}}
 let s=context.createBufferSource(),p=context.createStereoPanner(),g=context.createGain();s.buffer=b;p.pan.value=side*.24;g.gain.value=clamp((.56-d)/.32);s.connect(p);p.connect(g);g.connect(master);s.onended=()=>{s.disconnect();p.disconnect();g.disconnect()};s.start();surfStats.steps++
}
let building,brushJob
export function hearSurf(start,step,dig,x,z,dt){
 if(start)active=true
 let vx=(x-(previousX??x))/Math.max(.001,dt),vz=(z-(previousZ??z))/Math.max(.001,dt);previousX=x;previousZ=z
 if(!active||!ready||context.state==='suspended'||context.state==='closed')return
 if(!master||!filter||!edge)init()
 if(bands.length<4){if(!building)building=bed(bands.length);let part=building.next();if(part.done){bands.push(part.value);building=null;if(bands.length===1)smooth(bands[0].gain.gain,.035,.18)}}
 if(step&&surfStats.reads)stepSound(step,vx,vz)
 let drag=!!dig&&!surfStats.under
 if(drag&&!brush){if(!brushJob)brushJob=bed(4);let part=brushJob.next();if(part.done)brush=part.value}
 if(brush&&drag!==swiping){swiping=drag;smooth(brush.gain.gain,drag?.089:0,.028)}
 if(waiting||context.currentTime<next)return
 if(!enabled[0]){enabled[0]=++serial;gpu.writeBuffer(enabled);return}
 waiting=true
 gpu.readBuffer(water).then(()=>{
 waiting=false;if(water[2055]!==serial){next=context.currentTime+.035;return}
 enabled[0]=0;gpu.writeBuffer(enabled);next=context.currentTime+.06;surfStats.reads++;mix()
 },()=>{waiting=false;next=context.currentTime+.18})
}

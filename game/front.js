on("gpu",()=>{if(pointer.touch){import('./phoneFrame.js')}else{import('./wideFrame.js')}})
import {panel,panTouch} from './toolsB.js'
import {slide} from './walk.js'
import './eye.js'
import './tide.js'
import './arrival.js'
import {hearSurf} from './breakers.js'
const hand=new Float32Array(112)
let roomTime=-1,netWipe=0,userReset=0
export function setRoom(time,wipe,brushes){roomTime=time%14400;if(wipe)netWipe=3;hand.fill(0,48);hand[48]=brushes.length;brushes.forEach((brush,k)=>hand.set(brush,52+4*k))}
export function netState(){return {digging:hand[2],reset:userReset}}
export function shiftSpawn(dx){x+=dx}

let route=0
export function replayBreak(id){route=id}
export function setTier(tier,windowed){hand[44]=tier;hand[47]=Number(windowed)}
export function setBank(bank){hand[46]=bank}
export function urgent(){return hand[12]!==0||hand[15]!==0}
export function setSimDt(value){hand[45]=value}
export function pose(){return {x,z,yaw,tilt}}
export function tool(){return {u:hand[0],v:hand[1],digging:hand[2],aspect:hand[3],time:hand[4],x:hand[8],z:hand[9],yaw:hand[10],tilt:hand[11],size:hand[27],span:hand[29]}}
export const buffers={

pathChangeGW:()=>9072*4,dryBlocksGW:()=>29952*4,liveColsGW:()=>145152*4,

drawnSeaGW:()=>147456*16,

swell7:()=>147456*16,

skinFlowGW:()=>20736*16,

centroidNowB:()=>580608*12,
flux3B:()=>580608*16,

centroidPastB:()=>435456*16,
sheetFluxGW:()=>580608*16,

boilNow:()=>147456*16,

foamDrive:()=>147456*16,
strandSmooth:()=>147456*16,

headWet:()=>20736*16,
filmPush:()=>147456*16,

coastView:()=>(1352892+196608+2304)*16,

outerSurf:()=>24577*16,

keepGW:()=>147456*4,opticsArgsGW:()=>16,opticsListGW:()=>2304*4,opticsSeenGW:()=>2306*4,

alignedshore:()=>147459*16,

alignedfizz:()=>442368*16,

handLiveGW:hand,controls:()=>28*16,capillary:()=>589824*16,
optics:()=>589824*12,
breakerMix:()=>147456*16,
jetWater:()=>580608*16,

jetReturn:()=>20736*16,
sediment:()=>147456*16,
current:()=>147456*16,
shore:()=>147459*16}
let pulseB=0,wadeB=0;let stride=0,foot=1,stamp=0;let age=0,x=0,z=6,yaw=-1.54,tilt=.117,mode=0,pressed=false,music
export function step(dt){age=roomTime<0?age+Math.min(dt,.0372):roomTime;pulseB=Math.max(0,pulseB-dt);stamp=0;let dig=0,reset=0,centerBrush=false;let pick=panel(mode===-1?0:mode===1?1:2);if(pick>=0&&pick<3)mode=[-1,1,0][pick]
for(const o of having('navigatorB','player'))if(o.player===me){let a=o.navigatorB;if(a.digMode.pressed)mode=-1;if(a.buildMode.pressed)mode=1;if(a.lookMode.pressed)mode=0;if(a.tool.pressed)mode=mode===-1?1:mode===1?0:-1
a.look.locked=mode===0&&!pointer.touch
if(mode===0&&age>dt){yaw=-a.look.turn;tilt=-a.look.tilt}
yaw+=dt*1.8*(Number(a.right.held)-Number(a.left.held));tilt+=dt*1.35*(Number(a.down.held)-Number(a.up.held));tilt=Math.min(1.558,Math.max(-1.558,tilt));
wadeB=Math.min(1,Math.hypot(a.move.forward,a.move.right));stride+=dt*3*wadeB;if(stride>.62){stride=0;foot=-foot;stamp=foot;pulseB=.115}
let s=Math.sin(yaw),c=Math.cos(yaw);[x,z]=slide(x,z,x+dt*3*(c*a.move.right+s*a.move.forward),z+dt*3*(s*a.move.right-c*a.move.forward));reset=+(a.reset.pressed||pick===3)
if(typeof music!=="undefined"&&music){music.stop(.25);music=null}const pan=mode!==0&&pointer.down?panTouch():null;if(pan){yaw+=pan.dx*.004;tilt=Math.min(1.558,Math.max(-1.558,tilt+pan.dy*.004))}else if(pointer.down){if(pointer.buttons===2||mode===0){if(pressed&&mode!==0){yaw+=pointer.dx*.004;tilt=Math.min(1.558,Math.max(-1.558,tilt+pointer.dy*.004))}}else dig=a.raise.held?1:mode}if(a.brush.held&&mode!==0&&!pointer.down){centerBrush=true;dig=a.raise.held?1:mode}hearSurf(centerBrush||pointer.down||pick>=0||wadeB>0||a.tool.pressed||reset||a.left.held||a.right.held,stamp,dig,x,z,dt);pressed=pointer.down;a.look.turn=-yaw;a.look.tilt=-tilt}
userReset=reset;if(netWipe>0){netWipe--;reset=1}
hand[31]=380032;hand[30]=hand[45]||dt;hand[29]=.18;hand[28]=2.6;hand[27]=2;hand[26]=.14;hand[24]=2.8;hand[25]=.86;hand[23]=1;for(const s of having("surfBreak")){hand[31]=Math.round(s.surfBreak.highlight.value*1000)*1000+Math.round(s.surfBreak.shimmer.value*100);hand[27]=s.surfBreak.waveSize.value;hand[23]=s.surfBreak.curl.value;hand[25]=s.surfBreak.smoothness.value;}hand[20]=1;for(const s of having("beachGrip"))hand[20]=s.beachGrip.grip.value;hand[19]=1;hand[18]=1;hand[21]=1.125;hand[22]=0;hand[35]=.85;hand[34]=.000030517578125;hand[33]=.5;hand[32]=.96;for(const s of having("foamRush")){hand[32]=s.foamRush.patchiness.value;hand[33]=s.foamRush.thinPace.value;hand[34]=s.foamRush.broadPace.value;hand[35]=s.foamRush.patchSmooth.value;hand[18]=s.foamRush.speed.value;hand[21]=s.foamRush.morph.value;hand[22]=s.foamRush.warp.value;hand[24]=s.foamRush.crashFizz.value;hand[26]=s.foamRush.shoreRoll.value;hand[28]=s.foamRush.linger.value;hand[29]=s.foamRush.motionResponse.value+Math.round(s.foamRush.slowWater.value*100)*2;}for(const tune of having("surfBreak"))hand[29]+=256*Math.round(100*tune.surfBreak.independence.value);hand[17]=1;hand[16]=4;for(const t of having("popSpeed"))hand[16]=t.popSpeed.rate.value;hand.set([centerBrush?.5:pointer.x/canvas.width,centerBrush?.5:pointer.y/canvas.height,dig,canvas.width/canvas.height,age,mode,canvas.width,canvas.height,x,z,yaw,tilt,stamp,pulseB*foot,wadeB,reset]);hand[36]=Math.fround(Math.sin(hand[10]));hand[37]=Math.fround(Math.cos(hand[10]));hand[38]=Math.fround(Math.sin(hand[11]));hand[39]=Math.fround(Math.cos(hand[11]));hand[40]=route;hand[41]=pointer.down?pointer.buttons||1:0;hand[42]=+pointer.touch;gpu.writeBuffer(hand)}
import './beach.js'
import './look.js'
import './pocket.js'
import './bough.js'

export const passes=[
{shader:'matchClockGW',target:'controls'},

{sim:true,shader:'slotprepareShelf',count:24577},
{sim:true,shader:'slothalfShelfB',count:24577},
{sim:true,shader:'advanceShelf',target:'outerSurf',inPlace:true},
{sim:true,shader:'scrollshore',target:'alignedshore',inPlace:true},

{sim:true,shader:'primeWaveGW',target:'swell7',inPlace:true},
{sim:true,shader:'dryIndexGW',count:2304},
{sim:true,shader:'expandDryGW',count:2304},
{sim:true,shader:'waveTile0',count:147456},

{sim:true,shader:'drawFaceGW',target:'drawnSeaGW',inPlace:true},
{sim:true,shader:'waveTile1',count:147456},
{sim:true,shader:'waveTile2',count:147456},
{sim:true,shader:'waveTile3',count:147456},
{sim:true,shader:'waveTile4',count:147456,tiers:[0,1]},
{sim:true,shader:'waveTile5',count:147456,tiers:[0,1]},
{sim:true,shader:'waveTile6',count:147456},
{sim:true,shader:'waveTile7',count:147456},

{sim:true,shader:'scrollfizz',count:147456},
{sim:true,shader:'tideStep',target:'shore',inPlace:true},
{sim:true,shader:'curStepGW',target:'current'},
{sim:true,shader:'fpStepGW',target:'filmPush',count:147456},
{sim:true,shader:'fdStepGW',target:'foamDrive',count:147456},
{sim:true,shader:'newAirGW',count:147456},
{sim:true,shader:'layStrand',target:'drawnSeaGW',inPlace:true},
{sim:true,shader:'indexShoreGW',count:2304},
{sim:true,shader:'openStrand',count:147456},
{sim:true,shader:'boundStrand',count:147456},
{sim:true,shader:'settleGW',count:147456},
{sim:true,shader:'sumTopGW',count:20736},
{sim:true,shader:'slotliftHeadB',count:20736},
{sim:true,shader:'spreadHeadB',target:'headWet',inPlace:true},
{sim:true,shader:'slotevolveSkinGW',count:20736},
{sim:true,shader:'coupleSkinGW',target:'skinFlowGW',inPlace:true},
{sim:true,shader:'slotfeedB',count:20736},
{sim:true,shader:'slotshareHeadB',count:20736},
{sim:true,shader:'slotskinReactionGW',count:20736},
{sim:true,shader:'pressureColumnsGW',count:20736},
{sim:true,shader:'flowColumnsGW',count:20736},
{sim:true,shader:'slotwetIndexGW',count:20736},

{sim:true,shader:'flightsGW',count:20736},
{sim:true,shader:'indexLiquidGW',count:20736},
{sim:true,shader:'smoothJetB',count:20736},
{sim:true,shader:'stemB',count:20736},
{sim:true,shader:'linkAGW',count:145152},
{sim:true,shader:'linkBGW',count:4536},
{sim:true,shader:'linkCGW',count:4536},
{sim:true,shader:'linkDGW',count:4536},
{sim:true,shader:'linkEGW',count:4536},
{sim:true,shader:'linkFGW',count:4536},
{sim:true,shader:'linkGGW',count:4536},

{sim:true,shader:'joinB',count:20736},
{sim:true,shader:'landB',target:'jetReturn',inPlace:true},
{sim:true,shader:'bmStepGW',target:'breakerMix',count:147456},
{sim:true,shader:'gatherBoilGW',count:147456},
{sim:true,shader:'firstBoilB',target:'boilNow',inPlace:true},
{sim:true,shader:'closeStrand',count:147456},
{sim:true,shader:'rippleBatchGW',count:294912},

{sim:true,shader:'capStepGW',target:'capillary',count:589824,every:[1,2,1]},

{sim:true,shader:'resetOpticsGW',count:1,every:[1,2,2]},
{sim:true,shader:'listOpticsGW',count:2304,every:[1,2,2]},
{sim:true,shader:'markOpticsGW',target:'opticsSeenGW',count:2306,every:[1,2,2]},
{sim:true,shader:'wetOpticsGW',count:589824,indirect:['opticsArgsGW',0],every:[1,2,2]},

{sim:true,shader:'packCoast',count:295018},

{shader:'classifyWashGW',count:2304},
{shader:'prepareViewGW',count:1},
{shader:'boundSeaGW',count:1024},
{shader:'wideBoundsGW',count:64},
{shader:'bayBoundsGW',count:16},
{shader:'plantBoxGW',target:'treeBoxGW'},
{shader:'plantRoots',target:'rootStock'},
{shader:'plantTrisBuildGW',count:27},
{shader:'sunStampGW',count:1},
{shader:'plantDrawsGW',count:1},
{shader:'plantSunVertGW',raster:{depth:'plantSunGW',args:'plantArgsGW',offset:432,draws:27}},
{shader:'cacheWoodGW',count:393216,indirect:['plantArgsGW',864]},

{shader:'cacheBrokenGW',count:393216,when:'felled',late:true},
{shader:'traceBrokenGW',target:'brokenView',when:'felled',late:true},
{shader:'plantSeenVertGW',raster:{fragment:'plantSeenFragGW',color:'plantSeenGW',depth:'plantDepthGW',args:'plantArgsGW',offset:0,draws:27}},
{shader:'traceGrove',target:'groveView'},
{shader:'traceFlameGW',target:'flameView',when:'fire'},
{shader:'rememberBedGW',count:6144},
{shader:'bedStampGW',count:1},
{shader:'phoneBakeGW',target:'phoneTopGW'},

{shader:'observeWaterGW',when:'audio',count:256},
]

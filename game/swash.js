export const shader=`
fn foamFlowB(i:u32,speed:f32)->vec2f{
 let depthB=shore[i].y; if depthB<=.002{return vec2f(0.);}
 let v=curGW(i);
 let rush=smoothstep(.42,1.85,speed)*smoothstep(.002,.038,shore[i].y);
 let gain=controls[4].z*rush*smoothstep(.0,.58,v.y)*(.39+.34*saturate(v.z+breakerOldGW(i)));
 let carry=v.xy*(.98+min(gain,1.95/max(.01,speed)));

 let j=vec2i(i32(i%N),i32(i/N));let d=vec2i(0,5);
 let upstream=waterCell(j-d);let downstream=waterCell(j+2*d);
 let drop=upstream-downstream;
 let shoulder=smoothstep(.02,.26,waterCell(j)-downstream)*smoothstep(.08,.43,drop);
 let activeFoam=max(v.z,max(curGW(idx(j+d)).z,breakerOldGW(i)));
 let roller=shoulder*smoothstep(.08,.58,activeFoam)*smoothstep(.065,.32,shore[i].y)*smoothstep(.03,.49,v.y);

 let boreSpeed=clamp(.52*max(v.y,0.)+.86*sqrt(9.81*max(.0,shore[i].y)),1.45,3.68);
 let back=vec2f(.55*v.x,boreSpeed);

 let fallB=upstream-waterCell(j);
 let toeB=smoothstep(.018,.19,fallB)*smoothstep(.05,.28,drop)*smoothstep(.08,.56,curGW(idx(j-d)).y)*smoothstep(.018,.13,shore[i].y);
 let plungeB=vec2f(carry.x,max(carry.y,controls[4].z*clamp(1.65*sqrt(9.81*max(.0,drop)),.8,3.85)));
 let breakingB=mix(mix(carry,back,roller*(1.-toeB)*smoothstep(.44,.88,shore[i].y)),plungeB,toeB);

 let washB=(1.-smoothstep(.23,.7,shore[i].y))*smoothstep(.003,.046,shore[i].y);

 let surgeB=smoothstep(.035,.64,v.y)*smoothstep(.004,.045,shore[i].y);
 let slipB=controls[4].z*surgeB*min(1.8,.94*length(v.xy)+.36*sqrt(9.81*max(0.,drop)));
 let pullB=vec2f(1.13*v.x,min(0.,v.y)*1.22+max(0.,v.y))+v.xy*(slipB/max(.08,length(v.xy)));
 let baseTravel=mix(breakingB,pullB,.84*washB*(1.-toeB));

 var surfTravel=baseTravel;
 if depthB>.09 && speed+activeFoam>.06{
 let sideB=vec2i(2,0);
 let acrossB=waterCell(j-sideB)-waterCell(j+sideB);
 let deltaSide=curGW(idx(j+sideB)).xy-curGW(idx(j-sideB)).xy;
 let deltaLong=curGW(idx(j+d)).xy-curGW(idx(j-d)).xy;
 let shearB=clamp(deltaSide.y-deltaLong.x,-1.,1.);
 let slopePull=vec2f(acrossB,drop);
 let energetic=smoothstep(.015,.155,length(slopePull)+.045*abs(shearB))*smoothstep(.09,.36,shore[i].y)*smoothstep(.06,.48,length(v.xy)+activeFoam);
 let tangentB=slopePull/max(.085,length(slopePull));
 let vortexB=vec2f(-tangentB.y,tangentB.x)*shearB;
 let drawB=1.12*tangentB+.79*vortexB+.48*v.xy/max(.52,length(v.xy));
 surfTravel=baseTravel+controls[4].z*energetic*(1.-.76*roller)*drawB*.72;}

 let swash=smoothstep(.035,.23,v.y);
 let flowing=mix(v.xy,surfTravel,max(swash,smoothstep(.15,.41,shore[i].y)));
 let faceLock=max(max(roller,toeB)*smoothstep(.035,.14,drop),smoothstep(.07,.46,v.y)*smoothstep(.025,.23,activeFoam)*smoothstep(.04,.21,shore[i].y));
 return mix(flowing,vec2f(carry.x,boreSpeed),faceLock)*smoothstep(.002,.022,shore[i].y);}

fn pushedGW(j:vec2i,shift:vec2i)->vec4f{if all(shift==vec2i(0)){return fpGW(idx(j));}let q=clamp(j,vec2i(0),vec2i(383))+shift;if any(q<vec2i(0))||any(q>=vec2i(384)){return vec4f(0.);}return fpGW(idx(q));}
fn stepPush(unused:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 if controls[3].w>0.{return vec4f(0.);}
 let j=vec2i(i32(i%N),i32(i/N));let e=vec2i(5,0);let h=min(dt,.0372);
 let shiftGW=vec2i(round((gridB()-shore[147458u].xy)*12.));let prev=pushedGW(j,shiftGW);
 let around=.25*(pushedGW(j-e,shiftGW)+pushedGW(j+e,shiftGW)+pushedGW(j-e.yx,shiftGW)+pushedGW(j+e.yx,shiftGW));
 let leadingV=curGW(idx(j-e.yx)).xy;let stream=.25*(curGW(idx(j-e)).xy+curGW(idx(j+e)).xy+leadingV+curGW(idx(j+e.yx)).xy);
 let mean=mix(stream,curGW(i).xy,.28);
 let wetBefore=alignedfizz[294912u+i].w;
 var returning=vec2f(0.);if shore[i].y>.003{returning=returnFlowB(i);}
 let speedGW=length(curGW(i).xy);
 alignedfizz[294912u+i]=vec4f(alignedfizz[294912u+i].x,returning,speedGW);
 var flow=vec2f(0.);if shore[i].y>.002{flow=foamFlowB(i,speedGW);}

 let behindB=j-2*e.yx;
 let crestSpeedB=max(curGW(idx(behindB)).y,leadingV.y);
 var advancingB=0.;var runB=0.;
 if crestSpeedB>.045 && shore[i].y>.003{
 advancingB=smoothstep(.045,.34,crestSpeedB)*smoothstep(.012,.105,waterCell(behindB)-waterCell(j+e.yx))*smoothstep(.003,.033,shore[i].y);
 runB=clamp(.78*max(0.,crestSpeedB)+sqrt(9.81*max(.01,shore[idx(behindB)].y)),1.6,4.25);}
 let incoming=max(max(mean.y,flow.y),advancingB*runB);
 let outflow=smoothstep(.018,.14,-mean.y)*(1.-smoothstep(.015,.22,incoming));
 let elapsed=clamp(prev.z+h*mix(-4.,1.,outflow),0.,1.);
 let reverse=smoothstep(.34,.89,elapsed)*outflow;
 let coast=max(0.,prev.y)*exp(-h*2.25);
 let forward=max(coast,max(0.,mix(incoming,flow.y,.63)));
 let motion=mix(forward,clamp(.76*mean.y,-1.05,0.),reverse);
 let targetB=vec2f(mix(flow.x,mean.x,.48+.43*reverse),motion);
 let velocityB=mix(prev.xy,targetB,1.-exp(-h*select(9.,24.,incoming>.18)));
 let blendedPush=mix(velocityB,around.xy,1.-exp(-h*(4.+9.*reverse)));
 let frontSpeedB=runB*mix(.96,1.31,saturate(controls[4].z*.7));
 let sharedPush=vec2f(mix(blendedPush.x,mean.x,.74*(1.-advancingB)),mix(blendedPush.y,max(blendedPush.y,frontSpeedB),advancingB));

 if shore[i].y>=.265{return vec4f(sharedPush.x,select(max(0.,sharedPush.y),sharedPush.y,reverse>.001),elapsed,reverse);}
 let crossEdge=vec2i(2,0);
 let depthSlope=3.*vec2f(shore[idx(j-crossEdge)].y-shore[idx(j+crossEdge)].y,shore[idx(j-crossEdge.yx)].y-shore[idx(j+crossEdge.yx)].y);
 let upBeach=depthSlope/max(.015,length(depthSlope));
 let gainDepth=max(0.,shore[i].y-wetBefore)/max(.001,h);
 let edgeRate=min(2.85,gainDepth/max(.035,length(depthSlope)));
 let wetRun=(1.-smoothstep(.075,.22,shore[i].y))*smoothstep(.001,.012,shore[i].y)*smoothstep(.04,.36,upBeach.y)*smoothstep(.01,.095,max(mean.y,crestSpeedB));
 let rideEdge=sharedPush+upBeach*wetRun*max(0.,edgeRate-dot(sharedPush,upBeach));

 let nearSandB=1.-smoothstep(.075,.265,shore[i].y);
 let onEdgeB=nearSandB*smoothstep(.019,.084,length(depthSlope))*smoothstep(.12,.68,upBeach.y);
 let aheadB=max(0.,dot(rideEdge,upBeach));
 let trackB=rideEdge-upBeach*onEdgeB*max(0.,aheadB-edgeRate);
 return vec4f(trackB.x,select(max(0.,trackB.y),trackB.y,reverse>.001),elapsed,reverse);
}

fn returnFlowB(i:u32)->vec2f{

 let j=vec2i(i32(i%N),i32(i/N));var flow=vec2f(0.);var sum=0.;
 for(var k=-1;k<=1;k++){for(var m=-1;m<=1;m++){
 let id=idx(j+vec2i(k,m));
 let w=smoothstep(.002,.012,shore[id].y)*f32((3-2*abs(k))*(3-2*abs(m)));
 flow+=curGW(id).xy*w;sum+=w;}}
 let v=flow/max(.00001,sum);
 return v*min(1.,4.8/max(.0001,length(v)))*smoothstep(.003,.0045,shore[i].y);}
fn incomingFlowB(v:vec2f,i:u32)->vec2f{

 let flowLen=length(v);

 let beachB=1.-smoothstep(.07,.255,shore[i].y);
 let push=fpGW(i).xy;
 let coastLimit=min(flowLen*1.28,max(flowLen,dot(push,v)/max(.00001,flowLen)));
 let available=mix(max(flowLen,length(push)),coastLimit,beachB);
 let surge=mix(flowLen,available,smoothstep(.015,.18,v.y));
 let localFlow=v*(surge/max(.00001,flowLen))*mix(1.,.75,smoothstep(0.,.06,v.y));

 if shore[i].y<=.09 || (push.y<=localFlow.y+.17 && push.y>=0.){return localFlow;}
 let j=vec2i(i32(i%N),i32(i/N));let axis=vec2i(0,1);
 let high=j-8*axis;let head=max(waterCell(high),waterCell(j-4*axis))-waterCell(j);
 let following=max(curGW(idx(high)).y,curGW(idx(j-4*axis)).y);
 let bore=smoothstep(.026,.17,head)*smoothstep(.11,.63,following)*smoothstep(.09,.31,shore[i].y);
 let run=push*min(1.,5.3/max(.001,length(push)));
 return mix(localFlow,run,bore*smoothstep(.17,.86,run.y-localFlow.y));}

var<storage,read> foamDrive:array<vec4f>;
fn fdGW(i:u32)->vec4f{return foamDrive[i];}
fn fdStepGW(old:vec4f,i:u32,dt:f32)->vec4f{return driveFoam(old,i,dt);}

fn ebbSlotGW(j:vec2i,delta:vec2i)->vec4f{
 let q=clamp(j,vec2i(0),vec2i(383))+delta;
 if any(q<vec2i(0))||any(q>=vec2i(384)){return vec4f(0.);}
 return fdGW(idx(q));}
fn priorEbbB(p:vec2f,delta:vec2i)->vec4f{
 let j=vec2i(floor(p));let f=fract(p);let x=vec2i(1,0);
 return mix(mix(ebbSlotGW(j,delta),ebbSlotGW(j+x,delta),f.x),mix(ebbSlotGW(j+x.yx,delta),ebbSlotGW(j+1,delta),f.x),f.y);}
fn driveFoam(old:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 if controls[3].w>0.||shore[i].y<=.003{return vec4f(0.);}
 let tick=min(.0372,dt);let j=vec2f(f32(i%N),f32(i/N));
 let deltaGW=vec2i(round((gridB()-shore[147458u].xy)*12.));let water=alignedfizz[294912u+i].yz;
 var fresh=incomingFlowB(water,i);

 let toeDepth=smoothstep(.11,.33,shore[i].y);
 if toeDepth>.001{
  let axis=normalize(vec2f(fresh.x,max(.95,fresh.y)));
  let up=j-axis*clamp(12.*tick*4.7,.85,2.65);
  let frontGas=earlierGW(idx(vec2i(round(up)))).y;
  if frontGas>.00023{
  let entrant=priorEbbB(up,deltaGW).xy;
  let impulse=toeDepth*smoothstep(.00023,.0032,frontGas)*smoothstep(.74,2.8,entrant.y);
  let rolling=entrant*exp(-tick*(1.65+1.8*max(0.,-water.y)));
  fresh=mix(fresh,rolling,impulse*smoothstep(.0,.5,rolling.y-fresh.y));}}

 let prev=priorEbbB(j-12.*tick*ebbSlotGW(vec2i(j),deltaGW).zw,deltaGW).zw;
 let slip=vec2f(water.x,min(water.y,0.));
 let contact=smoothstep(.015,.48,water.y)*smoothstep(.004,.06,shore[i].y);
 let friction=mix(12.,4.5,smoothstep(.005,.054,shore[i].y));
 let drag=mix(friction,19.,smoothstep(.005,.32,length(slip)));
 let momentum=mix(prev,slip,1.-exp(-tick*drag));
 let ebb=vec2f(momentum.x,min(0.,momentum.y)*exp(-tick*contact*13.));

 if fresh.y>0. && shore[i].y<.065{
  let limitGW=max(0.,water.y);
  let travelGW=mix(min(fresh.y,limitGW),fresh.y,smoothstep(.012,.065,shore[i].y));
  fresh*=travelGW/fresh.y;}
 return vec4f(fresh,ebb);}

fn splitFoamGW(old:vec4f,n:u32,factor:f32)->f32{
 if old.y<=.003{return 0.;}
 return old.y*smoothstep(.003,.027,old.y)*smoothstep(.017,.16,shore[n].y)*factor;}

fn liveTapGW(n:u32,factor:f32,f:vec4f)->vec3f{
 return vec3f(f.y,f.w,f.y-splitFoamGW(f,n,factor));}

fn readLabelGW(n:vec2i,slot:i32,shift:vec2i,sparse:bool)->vec4f{
 if sparse{return oldPatchGW(idx(n),shift);}return carryPatchGW[slot];}
fn sampleKeepGW(n:u32,slot:i32,shiftGW:vec2i,sparse:bool)->f32{
 let baseGW=vec2i(i32(n%384u),i32(n/384u));
 let a=readLabelGW(baseGW,slot,shiftGW,sparse);let j=vec2f(f32(n%384u),f32(n/384u));
 var uv=gridB()-16.+(j+.5)/12.;
 if all(abs(a.xy-j)<vec2f(.51)){uv=a.zw+(j-a.xy)/12.;}

 let strength=controls[8].x;
 let scaleGW=mix(.21,.148,smoothstep(.76,1.,strength));
 var field=raftBandsGW(uv*scaleGW,strength);

 var lastUvGW=uv;var lastValueGW=field;
 var massGW=0.;var spatialGW=0.;
 for(var k=0;k<9;k++){
 if k==4{if all(abs(a.xy-j)<=vec2f(.51)){let w=raftSupportGW(vec2f(0.));massGW+=w;spatialGW+=w*field;}continue;}
 let d=vec2i(k%3-1,k/3-1);let b=readLabelGW(baseGW+d,slot+d.x+10*d.y,shiftGW,sparse);
 if any(abs(b.xy-j-vec2f(d))>vec2f(.51)){continue;}
 let w=raftSupportGW(vec2f(d));massGW+=w;
 let xyGW=b.zw+(j-b.xy)/12.;
 if any(xyGW!=lastUvGW){lastUvGW=xyGW;if all(xyGW==uv){lastValueGW=field;}else{lastValueGW=raftBandsGW(xyGW*scaleGW,strength);}}
 spatialGW+=w*lastValueGW;}
 if massGW>.001{field=islandJumpGW(field,spatialGW/massGW,controls[8].w);}
 let gapsGW=smoothstep(.76,1.,strength);
 return smoothstep(.356+.266*strength+.077*gapsGW,.634+.126*strength+.048*gapsGW,field);}
fn survivesGW(n:u32)->f32{return alignedfizz[294912u+n].x;}
fn capTapGW(n:u32,factor:f32)->f32{
 let f=earlierGW(n);let split=splitFoamGW(f,n,factor);if split<=0.{return f.z;}return f.z+split*survivesGW(n);}
fn stirPotentialGW(p:vec2f,t:f32)->f32{
 let turned=mat2x2f(.8,.6,-.6,.8)*p;
 return .62*foamNoise(turned*.85+vec2f(.11,-.07)*t)+.24*foamNoise(mat2x2f(.28,.96,-.96,.28)*p*2.3+vec2f(-.19,.23)*t);}
fn stirGW(p:vec2f,t:f32)->vec2f{let e=vec2f(.09,0.);
 return vec2f(stirPotentialGW(p+e.yx,t)-stirPotentialGW(p-e.yx,t),stirPotentialGW(p-e,t)-stirPotentialGW(p+e,t))/(2.*e.x);}
fn patchyDepositGW(p:vec2f,t:f32)->f32{
 let turned=mat2x2f(.6,.8,-.8,.6)*p;
 let coarse=foamNoise(turned*1.15+vec2f(.31,.17)*t);let fine=foamNoise(mat2x2f(.96,.28,-.28,.96)*p*3.1-vec2f(.23,-.41)*t);
 return .04+2.6*smoothstep(.38,.72,.66*coarse+.34*fine);}
fn aerate(unused:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 if controls[3].w>0.{return vec4f(0.);}
 let j=vec2i(i32(i%N),i32(i/N));let v=curGW(i);let depthF=shore[i].y;let tick=min(.0372,dt);

 let lingerB=clamp(controls[7].x,1.,5.);

 if depthF<=.003{
  let last=earlierGW(i);
  var leftB=last.z;if last.y>0.{leftB+=last.y*survivesGW(i);}
  let dryingB=mix(4.6,.64,smoothstep(.0035,.009,leftB))*mix(3.,1.,smoothstep(.36,.8,shore[i].z));
  let coreB=leftB*exp(-tick*dryingB/mix(1.,lingerB,smoothstep(.001,.006,leftB)));
  return vec4f(0.,0.,select(0.,coreB,coreB>.00009),-min(5.,dryingB));}
 let wet=smoothstep(.003,.022,depthF);
 let intake=wet*max(smoothstep(.13,.36,depthF),smoothstep(.06,.41,v.y));
 let flowHere=fdGW(i);
 let a=vec2f(j)-12.*tick*flowHere.xy;let c=vec2i(floor(a));let w=fract(a);
 let factor=1.-exp(-tick*1.14);
 let ex=vec2i(1,0);let ez=ex.yx;
 let dx=6.*(curGW(idx(j+ex)).xy-curGW(idx(j-ex)).xy);
 let dz=6.*(curGW(idx(j+ez)).xy-curGW(idx(j-ez)).xy);
 let divergence=clamp(dx.x+dz.y,-3.,4.);

 let t00=idx(c);let t10=idx(c+ex);let t01=idx(c+ez);let t11=idx(c+1);
 var liveSample=vec3f(0.);

 let old00=earlierGW(t00);let old10=earlierGW(t10);let old01=earlierGW(t01);let old11=earlierGW(t11);
 if max(max(old00.y,old10.y),max(old01.y,old11.y))>0.{liveSample=mix(mix(liveTapGW(t00,factor,old00),liveTapGW(t10,factor,old10),w.x),mix(liveTapGW(t01,factor,old01),liveTapGW(t11,factor,old11),w.x),w.y);}else{liveSample.y=mix(mix(old00.w,old10.w,w.x),mix(old01.w,old11.w,w.x),w.y);}

 if depthF<.055 && flowHere.y>0. && liveSample.x<.0012 && earlierGW(i).y<.00012{
  let heldGW=smoothstep(.00036,.0012,liveSample.x);
  liveSample.x*=heldGW;liveSample.z*=heldGW;}
 let prev=vec4f(0.,liveSample.x,0.,liveSample.y);
 let place=(vec2f(j)+.5)/12.-16.+gridB();let now=controls[1].x;
 let eddy=stirGW(place,now)*smoothstep(.012,.11,depthF)*(.22+.5*smoothstep(.08,.9,length(v.xy)));
 let trailP=vec2f(j)-12.*tick*(flowHere.zw+eddy);let tr=vec2i(floor(trailP));let tw=fract(trailP);
 let residue=mix(mix(capTapGW(idx(tr),factor),capTapGW(idx(tr+ex),factor),tw.x),mix(capTapGW(idx(tr+ez),factor),capTapGW(idx(tr+1),factor),tw.x),tw.y);

 let posAir=vec2f(j)-12.*tick*v.xy;let ia=vec2i(floor(posAir));let fa=fract(posAir);let offAir=vec2i(1,0);
 let under=mix(mix(earlierGW(idx(ia)).x,earlierGW(idx(ia+offAir)).x,fa.x),mix(earlierGW(idx(ia+offAir.yx)).x,earlierGW(idx(ia+1)).x,fa.x),fa.y);

 var crownB=0.;var aeration=0.;var breakB=1.;var belowPeakB=0.;
 let ridingB=smoothstep(.04,.53,flowHere.y)*smoothstep(.014,.09,depthF);

 if depthF>.045 || (ridingB>0. && prev.y>.001){
 let topH=waterCell(j);

 let axisB=normalize(vec2f(waterCell(j-6*ex)-waterCell(j+6*ex),max(.065,waterCell(j-6*ez)-waterCell(j+6*ez))));
 let normalB=normalize(vec2f(clamp(axisB.x,-.72,.72),max(.69,axisB.y)));
 let spanB=vec2i(round(9.*normalB));let halfB=vec2i(round(4.*normalB));
 let backH=waterCell(j-spanB);let downB=waterCell(j+spanB);
 let nearBackB=waterCell(j-halfB);let nearFrontB=waterCell(j+halfB);
 belowPeakB=max(nearBackB,backH)-topH;
 let faceDropB=topH-downB;
 let bendB=topH*2.-backH-downB;
 let offshoreB=smoothstep(.14,.42,depthF);
 let frontV=dot(curGW(idx(j+spanB)).xy,normalB);
 let incomingB=max(dot(v.xy,normalB),dot(curGW(idx(j-halfB)).xy,normalB));
 let closingB=incomingB-frontV;
 let summitB=(1.-smoothstep(.009,.069,belowPeakB))*smoothstep(.028,.16,faceDropB)*smoothstep(.018,.105,bendB);
 let closingFlowB=smoothstep(.055,.49,closingB)*smoothstep(.075,.5,incomingB);
 let collisionB=select(0.,smoothstep(.36,2.45,-divergence),summitB>0.);
 let pinchingB=smoothstep(.038,.24,nearBackB-nearFrontB)*max(closingFlowB,collisionB);
 let crestWorkB=summitB*max(closingFlowB,pinchingB)*smoothstep(.045,.18,depthF);
 crownB=crestWorkB;

 if depthF>.15 && jettisonB(i){
 let impactFlux=priorJetGW(u32(jetColumn(j)),vec2i(round((gridB()-shore[147458u].xy)*6.)));
 let takeoff=smoothstep(.0006,.028,max(0.,-impactFlux.x));
 let returnForce=smoothstep(.0009,.069,max(0.,-impactFlux.w));
 aeration=max(.82*takeoff,returnForce)*smoothstep(.15,.43,depthF);}

 let liveFaceB=smoothstep(.035,.16,max(backH,topH)-downB)*smoothstep(.045,.32,incomingB);
 breakB=mix(1.,max(liveFaceB,aeration),offshoreB);}

 if depthF>=.18 && max(crownB,aeration)==0. && under==0. && prev.y==0. && residue==0.{
 return vec4f(0.,0.,0.,mix(prev.w,0.,1.-exp(-tick*19.)));}
 let churn=.102*v.z+v.z*v.z*.161+.014*v.z+.021*wet*smoothstep(.14,.81,length(v.xy))*(1.-smoothstep(.04,.19,depthF));

 var trapped=0.;if j.y>=36&&j.y<252{let incoming=priorJetGW(u32(jetColumn(j)),vec2i(round((gridB()-shore[147458u].xy)*6.)));trapped=min(.013,max(0.,-incoming.w)*.11)*wet;}
 let rear=j-vec2i(0,3);
 let compressionF=smoothstep(.055,.34,waterCell(rear)-waterCell(j+vec2i(0,2)));
 let backF=j-vec2i(0,7);
 let fallF=smoothstep(.025,.23,waterCell(backF)-waterCell(j));
 let foamFront=max(compressionF,fallF*.79)*smoothstep(.095,.67,max(curGW(idx(rear)).y,curGW(idx(backF)).y))*smoothstep(.021,.13,depthF)*max(.64*fallF,max(v.z,curGW(idx(rear)).z));
 let turnover=mix(1.,max(1.,controls[5].y),smoothstep(.32,1.53,alignedfizz[294912u+i].w+.69*v.z));

 let shear=min(6.,length(vec2f(dx.x-dz.y,dx.y+dz.x)));

 let collision=smoothstep(.36,2.45,-divergence);
 let tumble=smoothstep(.9,4.8,shear)*smoothstep(.13,.58,length(v.xy));
 let impact=max(smoothstep(.055,.44,v.z),smoothstep(.025,.29,foamFront));
 let busy=max(impact,max(collision*.82,.65*tumble))*smoothstep(.012,.085,depthF);

 let faceRunB=smoothstep(.012,.105,waterCell(j-4*ez)-waterCell(j+7*ez));
 let rollRunB=max(crownB,faceRunB*(1.-smoothstep(.03,.26,belowPeakB)));

 let toeRushB=fallF*smoothstep(.08,.56,curGW(idx(backF)).y)*smoothstep(.12,.38,depthF)*ridingB;

 let forwardRaftB=smoothstep(.18,.35,depthF)*smoothstep(1.14,2.65,flowHere.y-v.y);
 let runningB=ridingB*smoothstep(.001,.01,prev.y)*max(max(rollRunB,max(toeRushB,forwardRaftB)),.72*(1.-smoothstep(.055,.15,depthF))*smoothstep(.018,.2,v.y));
 let bornB=mix(1.,max(crownB,aeration),smoothstep(.06,.18,depthF));
 let air=min(.048,under+1.30*(intake*(tick*churn*mix(.002,.79,busy*busy)+trapped*busy+.16*tick*foamFront)*sqrt(turnover)*bornB+tick*.125*crownB));
 let rise=air*(1.-exp(-tick*turnover*(.31/clamp(depthF*.28,.013,.125)+17.*foamFront)));
 let slack=1.-smoothstep(.04,.20,depthF);
 let packing=exp(-tick*mix(divergence*.75+mix(1.25,.28,slack)*(1.-busy),.21+.23*max(0.,divergence),runningB));

 let spillingGW=toeRushB*smoothstep(.0006,.006,prev.y)*smoothstep(.04,.34,v.y);
 let frothB=tick*(.26*crownB+.47*aeration+.19*spillingGW);

 let landRunB=smoothstep(.025,.25,v.y)*smoothstep(.00045,.004,prev.y);

 let slideGW=faceRunB*smoothstep(.04,.62,max(flowHere.y,v.y))*smoothstep(.00024,.003,prev.y);
 let carryGW=max(max(breakB,spillingGW),slideGW);
 let releaseB=exp(-tick*32.*(1.-carryGW));

 let packedLiveB=min(.064,liveSample.z*packing);
 let survivorB=packedLiveB*(1.-releaseB)*.32*smoothstep(.005,.025,packedLiveB);
 let raft=min(.064,prev.y*packing*releaseB+(rise*breakB+frothB)*max(landRunB,smoothstep(.052,.15,depthF)));

 let deepLoss=mix(turnover*(3.45-1.87*wet+.34*shear+.48*max(0.,divergence)),.28+.08*shear,max(runningB,slideGW));
 let drain=raft*(1.-exp(-tick*mix(deepLoss,.41+.103*shear,slack)));

 let thinB=1.-smoothstep(.052,.145,depthF);
 let returningB=1.-smoothstep(-.08,.34,v.y);

 let captureB=max(1.-wet,1.-exp(-tick*thinB*returningB*returningB*16.));
 let shedB=(raft-drain)*captureB;
 let liveB=(raft-drain)-shedB;

 let savedDrainB=drain*.22*smoothstep(.008,.031,raft)*(1.-runningB);
 let residueLossB=.074+.047*max(0.,divergence)+.58*smoothstep(.18,.46,depthF);
 var deposited=shedB+survivorB+savedDrainB;
 if deposited>0.{deposited*=survivesGW(i)*patchyDepositGW(place,now);}
 let caps=min(.064,residue*exp(-tick*residueLossB/lingerB)+deposited);
 var burst=0.;
 if caps>0.{
 let oldFilm=residue/max(.0001,prev.y+residue);
 let nearby=earlierGW(idx(tr+ex))+earlierGW(idx(tr-ex))+earlierGW(idx(tr+ez))+earlierGW(idx(tr-ez));
 let retreat=smoothstep(.14,2.4,-nearby.w*.25);
 let exposed=1.-smoothstep(.002,.022,.25*(nearby.y+nearby.z));
 let stress=.51*shear+.88*max(0.,divergence);

 let packedCoreB=smoothstep(.002,.009,caps);
 burst=caps*(1.-exp(-tick/mix(1.,lingerB,packedCoreB)*(mix(3.,.57,packedCoreB)*(1.-wet)+mix(.72,.33,returningB)*(1.-.37*thinB)*(.17+oldFilm*(.08+.09*stress+.06*retreat+.09*exposed)))));
 }
 let remaining=liveB+caps-burst;
 let change=remaining-(prev.y+residue);
 let rate=clamp(change/max(.0001,tick)/(.012+remaining),-5.,5.);
 return vec4f(wet*(air-rise)*releaseB,liveB+softStirFoamGW((vec2f(j)+.5)/12.-16.+gridB())*tick*.45,caps-burst,mix(prev.w,rate,1.-exp(-tick*19.)));}

fn scrollStrand(old:vec4f,i:u32,dt:f32)->vec4f{
 return oldPatchGW(i,vec2i(round((gridB()-shore[147458u].xy)*12.)));}
fn oldPatchGW(i:u32,shift:vec2i)->vec4f{
 let j=vec2i(i32(i%N),i32(i/N))+shift;
 if controls[3].w>0.||any(j<vec2i(0))||any(j>=vec2i(384)){return vec4f(-20.);}
 let a=strandSmooth[idx(j)];return vec4f(a.xy-vec2f(shift),a.zw);}
fn patchVelocityB(i:u32)->vec2f{
 let j=vec2i(i32(i%N),i32(i/N));let live=foamNowGW(i).y;let cap=foamNowGW(i).z;
 let incoming=fdGW(i).xy;let outgoing=fdGW(i).zw;
 if live<=.0001 || incoming.y<=.006{return mix(incoming,outgoing,cap/max(.000001,cap+live));}
 let right=vec2i(1,0);let forward=right.yx;
 let across=6.*(curGW(idx(j+right)).xy-curGW(idx(j-right)).xy);
 let along=6.*(curGW(idx(j+forward)).xy-curGW(idx(j-forward)).xy);
 let spin=clamp(across.y-along.x,-4.,4.);
 let compression=smoothstep(.03,2.7,-across.x-along.y);
 let fast=smoothstep(.035,1.68,length(incoming));

 let beachB=1.-smoothstep(.09,.32,shore[i].y);
 let progressB=min(max(0.,curGW(i).y),max(0.,incoming.y));
 let advancingB=smoothstep(.12,1.38,progressB)*progressB/max(.001,length(incoming));
 let shoreGainB=controls[6].z*advancingB;
 let crestGainB=smoothstep(.006,.19,incoming.y)*(.16+.26*fast+.14*compression);
 let plungeGainGW=advancingB*smoothstep(.025,.21,waterCell(j-forward*3)-waterCell(j+forward*3))*smoothstep(.002,.012,live);
 let speedGain=mix(crestGainB+.32*plungeGainGW,shoreGainB,beachB)*smoothstep(.0001,.002,live);
 let lateral=vec2f(-incoming.y,incoming.x)*(.048*spin*speedGain/max(.16,.16+.26*fast+.14*compression));
 let frontVelocity=incoming*(1.+speedGain)+lateral*min(1.,.56/max(.001,speedGain));
 let mass=cap+live;
 return mix(frontVelocity,outgoing,cap/max(.000001,mass));}
fn layStrand(old:vec4f,i:u32,realDt:f32)->vec4f{let dt=select(realDt,1./30.,controls[10].x>0.);
 if foamNowGW(i).y+foamNowGW(i).z<.00004&&all(fdGW(i)==vec4f(0.)){return vec4f(-20.);}
 let a=scrollStrand(vec4f(0.),i,dt);let j=vec2i(i32(i%N),i32(i/N));

 if any(abs(a.xy-vec2f(j))>vec2f(.501)){return vec4f(-20.);}
 let tick=min(.0372,dt);
 let speed=patchVelocityB(i);
 let v=speed*min(1.,6.68/max(.01,length(speed)));
 return vec4f(a.xy+12.*tick*v,a.zw);}

fn movePatchB(i:u32,stageB:i32)->vec4f{
 let j=vec2i(i32(i%N),i32(i/N));var best=vec4f(-20.);var score=1e5;
 if stageB==2&&foamNowGW(i).y+foamNowGW(i).z<.00004{return best;}
  let n=vec2f(j);
 for(var y=-1;y<=1;y++){
 let row=u32(clamp(j.y+y,0,383))*N;
 for(var x=-1;x<=1;x++){
 let q=row+u32(clamp(j.x+x,0,383));var a=vec4f(-20.);
 if stageB==0{a=drawnSeaGW[q];}else if stageB==1{a=alignedfizz[294912u+q];}else{a=drawnSeaGW[q];}
 if a.x< -.5||a.y< -.5{continue;}

 let offset=floor(a.xy+.5)-n;
 let side=vec2f(f32(x),f32(y));
 if any(select(offset!=vec2f(0.),offset*side>vec2f(0.),side!=vec2f(0.))){continue;}
 let d=a.xy-vec2f(j);let cost=dot(d,d);
 if cost<score{score=cost;best=a;}}}
 if stageB==2&&score>1e4{

 let jitter=.36*(sprayRand(vec3u(bitcast<vec2u>(j+vec2i(round(gridB()*12.))),157u)).xy-.5);
 let centre=n+jitter;var label=gridB()-16.+(centre+.5)/12.;
 for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
 let a=drawnSeaGW[idx(j+vec2i(x,y))];let d=centre-a.xy;
 let cost=dot(d,d);if cost<score&&cost<4.8{score=cost;label=a.zw+d/12.;}}}
 best=vec4f(centre,label);}
 return best;}
fn transportPatchGW(i:u32,stageB:i32)->vec4f{let j=vec2i(i32(i%N),i32(i/N));let best=vec4f(-20.);if stageB<2{let tile=j/8;let reach=stageB+1;let lo=max(vec2i(0),j-reach)/8;let hi=min(vec2i(383),j+reach)/8;
 if (dryBlocksGW[4608+lo.x+48*lo.y]|dryBlocksGW[4608+lo.x+48*hi.y]|dryBlocksGW[4608+hi.x+48*lo.y]|dryBlocksGW[4608+hi.x+48*hi.y])==0u{return best;}}
return movePatchB(i,stageB);}
fn openStrand(i:u32){if i<147456u{alignedfizz[294912u+i]=openStrandValue(vec4f(0.),i,0.);}}
fn openStrandValue(old:vec4f,i:u32,dt:f32)->vec4f{return transportPatchGW(i,0);}
fn boundStrand(i:u32){if i<147456u{drawnSeaGW[i]=boundStrandValue(vec4f(0.),i,0.);}}
fn boundStrandValue(old:vec4f,i:u32,dt:f32)->vec4f{return transportPatchGW(i,1);}
fn closeStrand(i:u32){if i<147456u{strandSmooth[i]=movePatchB(i,2);coastView[cvBoilGW+i]=boilNow[i];}}

`

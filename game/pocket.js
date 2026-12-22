export const textures={phoneDistanceGW:{format:"r16float",size:.5,scale:[1,1,.707]},phoneTopGW:{format:'r16float',size:[833,833]}}
export const shader=`
fn phoneRangeGW(a:vec2f)->vec2f{
 return a*.0625+max(a-256.,vec2f(0.))*.1875+max(a-320.,vec2f(0.))*.75+max(a-352.,vec2f(0.))*1.5;
}
fn phoneBakeGW(p:Pixel)->vec4f{
 let xy=vec2f(p.px.xy)-416.;let v=sign(xy)*phoneRangeGW(abs(xy));
 let world=gridB()+v;
 let delta=world-eyeB().xz;
 let ax=controls[9].xy;
 let edge=max(abs(v.x),abs(v.y));let pad=select(1.,6.,edge>=30.);
 let alongGW=dot(delta,ax*vec2f(1.,-1.));
 let acrossGW=abs(dot(delta,ax.yx));let tilt=controls[9].zw;
 let low=tilt.y-.52*abs(tilt.x);
 if low>.01 && (alongGW< -pad||acrossGW*low>(alongGW+pad)*.52*controls[0].w+pad){return vec4f(0.);}
 return vec4f(highB(world),0.,0.,1.);
}
fn phoneLevelGW(v:vec2f)->f32{
 let a=abs(v);let h=min(a*16.,min(192.+a*4.,min(288.+a,326.4+.4*a)));
 return textureSampleLevel(phoneTopGW,linearSampler,(416.5+sign(v)*h)/833.,0.).x;
}
fn pocketRayGW(p:Pixel)->vec4f{
 let e=eyeB();let r=viewRay(p.uv);let under=coastView[cvEyeGW].w<0.;let s=select(1.,-1.,under);
 let origin=e.xz-gridB();let plant=textureSampleLevel(groveView,nearestSampler,p.uv,0.).w;
 let limit=select(210.,plant+.01,plant>.01&&plant<160.);
 var lo=0.;var hi=0.;var d=.035;var aboveGap=0.;var belowGap=0.;
 let stepsGW=select(156,112,tierGW()>1u);let farStepGW=select(.004,.006,tierGW()>1u);
 for(var n=0;n<stepsGW;n++){
 let at=alongGW(e,r,d);let y=at.y;
 if d>limit||(!under&&r.y>0.&&y>skyClearGW(at)){break;}
 let gap=s*(y-phoneLevelGW(origin+d*r.xz));
 if gap<0.{hi=d;belowGap=gap;}else{lo=d;aboveGap=gap;}
 if hi>0.{if hi-lo<.001{break;}let frac=clamp(aboveGap/max(.000001,aboveGap-belowGap),.18,.82);d=mix(lo,hi,frac);}else{
 d+=clamp(.58*gap,.034+farStepGW*d*(1.+.0007*f32(n*n)),.24+.035*d);}
 }
 if hi<=0.&&!under&&d>limit&&limit>=210.&&e.z+r.z*limit>34.{let far=farLandGW(e,r,limit);if far>0.{hi=far;}}
 return vec4f(select(-1.,hi,hi>0.),f32(under),0.,0.);}
fn pocketFlameGW(p:Pixel)->vec4f{
 let c=pocketLightGW(p);let flame=textureSampleLevel(flameView,linearSampler,p.uv,0.);
 return vec4f(c.rgb*(1.-flame.a)+flame.rgb,c.a);}
fn pocketLightGW(p:Pixel)->vec4f{return softOverGW(softPocketGW(p),p.px,p.uv,select(1e5,textureSampleLevel(phoneDistanceGW,linearSampler,p.uv,0.).x,textureSampleLevel(phoneDistanceGW,linearSampler,p.uv,0.).x>0.));}
fn softPocketGW(p:Pixel)->vec4f{
 let dim=vec2f(textureDimensions(phoneDistanceGW));let tc=p.uv*dim-.5;
 let taps=textureGather(0,phoneDistanceGW,linearSampler,p.uv);
 let low=min(min(taps.x,taps.y),min(taps.z,taps.w));let high=max(max(taps.x,taps.y),max(taps.z,taps.w));
 let f=fract(tc);var d=mix(mix(taps.w,taps.z,f.x),mix(taps.x,taps.y,f.x),f.y);
 if high-low>max(.018,.035*low){d=pocketRayGW(p).x;}
 let r=viewRay(p.uv);let sun=normalize(vec3f(.187,.068,-1.));
 let tree=textureSampleLevel(groveView,nearestSampler,p.uv,0.);
 let vignette=1.-.24*dot(p.uv-.5,p.uv-.5);let wood=coastView[cvEyeGW].w>=0.;
 if tree.w>.01&&tree.w<min(179.,select(d,160.,d<0.)){
  var near=plantAirGW(tree.rgb,r,tree.w)*vignette;if wood&&tree.w>19.{near=canopyOverGW(near,p.uv,tree.w);}
  return vec4f(near,1.);}
 var sky=vec3f(0.);if d<=0.{sky=openViewGW(eyeB(),r);}var rgb=sky;
 if d<=0.&&wood{return vec4f(canopyOverGW(sky*vignette,p.uv,360.),1.);}
 if d>0.{
 let q=alongGW(eyeB(),r,d);let u=q.xz;let b=terrainB(u);let g=.04+.002*d;
 var norm=vec3f(0.);
 let local=u-gridB();
 let x=vec2f(g,0.);if d>210.{norm=vec3f(bed(u-x)-bed(u+x),0.,bed(u-x.yx)-bed(u+x.yx));}else{norm=vec3f(phoneLevelGW(local-x)-phoneLevelGW(local+x),0.,phoneLevelGW(local-x.yx)-phoneLevelGW(local+x.yx));}
 let wave=smoothstep(.002,.09,b.y);var rip=vec3f(0.);if wave>0.&&distance(u,controls[2].xy)<15.9{rip=lensB(u,wave);}
 let normal=normalize(vec3f(norm.x,2.*g,norm.z)+wave*g*vec3f(rip.x,0.,rip.y));
 let wet=max(b.z,wave);let glow=max(0.,dot(normal,normalize(vec3f(.27,.46,-.93))));let light=.51+.76*glow;
 var shade=1.;if d<30.{shade=mix(shadeB(u,controls[1].x),1.,smoothstep(22.,30.,d));}
 let sand=groundGW(drySandGW(q,d,glow,bed(u)-b.x,cloudB(u*vec2f(.8,3.)+.48*sin(u*2.)),.5,shade,b.z,b.y),q,normal,d,controls[1].x);
 let ray=reflect(r,normal);let fres=.045+.8*pow(1.-saturate(dot(-r,normal)),4.);
 let deep=mix(sand,vec3f(.014,.23,.246)*light,1.-exp(-max(0.,b.y)*vec3f(4.,1.6,1.2)));
 rgb=deep;if wet>0.{rgb=mix(deep,skyB(ray),fres*wet)+wet*vec3f(1.,.74,.39)*pow(saturate(dot(ray,sun)),380.);}
 if d<40. &&coastBlendB(u)<1.{let gas=gasSmoothGW(u,coastBlendB(u));if gas.y>.00001{
 let film=sheetSampleB(u);var lace=0.;let angle=vec2f(cos(film.motion.z),sin(film.motion.z));
 for(var i=0;i<film.countGW;i++){let loc=u-film.slots[i].xy;lace+=film.slots[i].z*finePoreGW(vec3f(loc,q.y)*62.,angle);}
 if !(abs(lace)<20.){lace=0.;}let mask=smoothstep(.12,.34,gas.y*2.4+lace*.45)*smoothstep(0.,.014,gas.y);
 rgb=mix(rgb,vec3f(.94,.925,.89)*light*(.86+.22*lace),.88*mask);}}
 rgb=airGW(rgb,r,d);if d>31.{rgb=farBlendGW(rgb,eyeB(),r,d);}}
 if coastView[cvEyeGW].w<0.{rgb=mix(vec3f(.005,.15,.18),rgb,exp(-max(0.,select(d,20.,d<0.))*.81));}
 if !all(rgb>=vec3f(0.))||!all(rgb<vec3f(100.)){rgb=mix(vec3f(.025,.19,.21),skyB(r),.36);}
 rgb*=vignette;if wood&&d>19.{rgb=canopyOverGW(rgb,p.uv,d);}
 return vec4f(rgb,1.);}`

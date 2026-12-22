export const textures={eveningGW:{source:"cdn/value.033c68e6668817674057d6d740d0852fec6d7fad04b954b34ea52fa07d398727.jpg",small:'cdn/value.ce933e46982b6f53f57bc3a1e78c889b07856b44a64287a7928e348ec9ad2035.webp',compressed:{source:'cdn/value.f3da21274f2cf49847ed6045e53ae6deaa97463b51a7286ba77cde770bb80374.ktx2'},later:[66,52,74,255]},poreBasisGW:{source:"cdn/value.7f9b9e5399948c6880fae9c36250d82282f1ecefa8d06792063c18ab09d8eaad.webp",format:"rg8unorm",volume:{edge:120,pitch:121,columns:12},later:[128,128,0,255]},sandPic:{source:"cdn/value.8f6da5b6f03975226ee501f6ac91e08f24fad2c5da0e25078adf346695c6d6b6.webp",small:'cdn/value.9ce784d7cf1def7d71597fee23777af56402fdce1dc0a6f66a1f2340719725ae.webp',compressed:{source:'cdn/value.765bf32c7393bd53e2bfaa87329681f0793eee996f583dc394af744d5cf4919d.ktx2'},later:[147,89,38,255]}}
export const shader=`

fn coastBlendB(p:vec2f)->f32{let d=abs(p-gridB());return smoothstep(11.7,15.75,max(d.x,d.y));}
fn extensionB(p:vec2f)->vec4f{
 let land=bed(p);
 let wash=viewShelfB(p,land).x;

 return vec4f(land,wash,max(1.-smoothstep(.08,.51,land),smoothstep(.0,.065,wash)),0.);}
fn terrainB(p:vec2f)->vec4f{
 if p.y< -29.65&&coastBlendB(p)>=1.{let floorY=.093*p.y;return vec4f(floorY,sea(p,controls[1].x)-floorY,0.,0.);}
 let k=coastBlendB(p);if k>=1.{return extensionB(p);}
 let uv=(p-gridB()+16.)*12.-.5;let q=vec2i(floor(uv));let f=fract(uv);let b=mix(mix(coastView[idx(q)],coastView[idx(q+vec2i(1,0))],f.x),mix(coastView[idx(q+vec2i(0,1))],coastView[idx(q+vec2i(1))],f.x),f.y);
 if k<=0.{return b;}let outer=extensionB(p);return mix(b,outer,k);}
fn joinedB(p:vec2f)->f32{
 let uv=(p-gridB()+vec2f(16.,13.))*6.;
 if any(uv<vec2f(0.))||any(uv>=vec2f(191.,107.)){return 0.;}
 let j=vec2u(floor(uv));let i=j.x+j.y*192u;let f=fract(uv);

 let ax=.5*(1.-f)*(1.-f);let bx=.5+f-f*f;let cx=.5*f*f;
 let wx=vec3f(ax.x,bx.x,cx.x);
 var head=0.;
 for(var k=0;k<3+opaqueZeroGW();k++){
 let row=u32(clamp(i32(j.y)+k-1,0,107))*192u;
 let mid=row+j.x;
 let h=vec3f(shGetGW(max(mid,row+1u)-1u).x,shGetGW(mid).x,shGetGW(mid+1u).x);
 head+=dot(h,wx)*vec3f(ax.y,bx.y,cx.y)[k];}

 return head*smoothstep(0.,2.,min(min(uv.x,191.-uv.x),min(uv.y,107.-uv.y)));}

fn highB(p:vec2f)->f32{
 let k=coastBlendB(p);if p.y< -29.65&&k>=1.{return sea(p,controls[1].x);}
 var seaTopB=0.;
 if k>0.{let outer=extensionB(p);seaTopB=outer.x+outer.y+outer.w;if k>=1.{return seaTopB;}}
 let uv=(p-gridB()+16.)*12.;let j=vec2i(floor(uv));let f=fract(uv);
 let a=.5*(1.-f)*(1.-f);let c=.5*f*f;let m=1.-a-c;
 let ix=cvSurfGW+idx(clamp(j,vec2i(1),vec2i(382)));
 let wx=vec3f(a.x,m.x,c.x);
 let level=dot(vec3f(a.y,m.y,c.y),vec3f(coastRowGW(ix-384u,wx),coastRowGW(ix,wx),coastRowGW(ix+384u,wx)));
 return mix(level,seaTopB,k);}

fn heightDiffGW(p:vec2f,offset:vec2f)->f32{
 let plus=p+offset;let minus=p-offset;let u=(minus-gridB()+16.)*12.;let v=(plus-gridB()+16.)*12.;
 if max(abs(offset.x),abs(offset.y))>.042||any(floor(u)!=floor(v))||coastBlendB(minus)>0.||coastBlendB(plus)>0.{
  var endsGW=vec2f(0.);let bothGW=2u+u32(opaqueZeroGW());
  for(var k=0u;k<bothGW;k++){endsGW[k]=highB(select(minus,plus,k==1u));}
  return endsGW.x-endsGW.y;}
 let f=fract(u);let g=fract(v);let a=.5*(1.-f)*(1.-f);let b=.5*f*f;let c=.5*(1.-g)*(1.-g);let d=.5*g*g;
 let k=cvSurfGW+idx(clamp(vec2i(floor(u)),vec2i(1),vec2i(382)));
 let x=vec3f(a.x,1.-a.x-b.x,b.x);let y=vec3f(c.x,1.-c.x-d.x,d.x);
 let l=vec3f(coastView[k-385u].x,coastView[k-384u].x,coastView[k-383u].x);
 let m=vec3f(coastView[k-1u].x,coastView[k].x,coastView[k+1u].x);
 let h=vec3f(coastView[k+383u].x,coastView[k+384u].x,coastView[k+385u].x);
 return dot(vec3f(a.y,1.-a.y-b.y,b.y),vec3f(dot(l,x),dot(m,x),dot(h,x)))-dot(vec3f(c.y,1.-c.y-d.y,d.y),vec3f(dot(l,y),dot(m,y),dot(h,y)));}
fn opaqueZeroGW()->i32{return i32(max(0.,-controls[1].x));}
fn coastRowGW(i:u32,w:vec3f)->f32{return dot(w,vec3f(coastView[i-1u].x,coastView[i].x,coastView[i+1u].x));}
fn bedStampGW(i:u32){if i==0u{coastView[cvStampGW]=vec4f(gridB(),0.,18.);}}

fn rememberBedGW(i:u32){let prior=coastView[cvStampGW];
 if prior.w==18.&&all(prior.xy==gridB()){return;}
 let row=i32(i/16u);let lane=i32(i%16u);
 let shift=vec2i(round((gridB()-prior.xy)*12.));
 let full=prior.w!=18.||row+shift.y<0||row+shift.y>=384||abs(shift.x)>=384;
 let start=select(384-shift.x,0,full||shift.x<=0);
 let width=select(abs(shift.x),384,full);
 for(var k=lane;k<width;k+=16){cacheBedCellGW(vec2i(start+k,row));}}
fn cacheBedCellGW(j:vec2i){let p=(vec2f(j)+.5)/12.-16.+gridB();let k=cvBedGW+u32(((j.x+i32(round(gridB().x*12.)))%384+384)%384+384*(((j.y+i32(round(gridB().y*12.)))%384+384)%384));let old=coastView[k];
 if old.w>=1.&&all(abs(old.xy-p)<vec2f(.001)){return;}let ridge=cloudB(p*vec2f(.8,3.)+.48*sin(p*2.));
 coastView[k]=vec4f(p,bed(p),1.+ridge);}
fn cachedBedGW(j:vec2i)->vec2f{let t=j+vec2i(round(gridB()*12.));let a=((t%384)+384)%384;return coastView[cvBedGW+u32(a.x+384*a.y)].zw;}

fn skyB(r:vec3f)->vec3f{
 let sunDir=normalize(vec3f(.187,.068,-1.));let mu=saturate(dot(r,sunDir));
 let altitude=asin(saturate(liftGW(r.y)))*.63661977;
 let az=atan2(r.x+.187*r.z,.187*r.x-r.z+1e-7)*.159154943;
 let uv=vec2f(.5+az,1.-altitude*(1.+.52*(1.-altitude)));
 let cloud=textureSampleLevel(eveningGW,linearSampler,uv,0.).rgb;
 let mist=mix(vec3f(.52,.43,.47),vec3f(1.,.52,.24),pow(mu,6.));
 let haze=1.-smoothstep(0.,.032,altitude);
 let sky=mix(cloud*vec3f(1.14,1.13,1.12),mist,haze*.81);
 let aureole=vec3f(1.,.56,.19)*(.13*pow(mu,23.)+.58*pow(mu,355.)+1.25*pow(mu,4500.));
 let disk=vec3f(5.,4.6,3.)*smoothstep(.999965,.999983,mu);
 return sky+aureole+disk;}

fn groveB(j:i32)->vec3f{
 if j==0{return vec3f(-17.6,17.8,9.4);}
 if j==1{return vec3f(-19.4,18.6,7.6);}
 let g=originalB(j);let tx=round((controls[2].x-g.x)/46.);
 let lineX=g.x+46.*tx;let line=duneLineB(lineX);
 let first=line+g.y-7.7;let tz=max(0.,round((controls[2].y-first)/21.));
 let seed=diceLL(vec2f(f32(j)+5.1*tx,tz));let far=min(1.,abs(tx)+tz);
 let roam=vec2f(diceLL(vec2f(tx*9.1+f32(j),tz+3.))-.5,diceLL(vec2f(tz*4.7-f32(j),tx+11.))-.5)*far;
 return vec3f(lineX+1.35*(seed-.5)+19.*roam.x,first+21.*tz+1.7*(seed-.5)+9.*roam.y,g.z*(.91+.38*seed)*(1.+.55*roam.x*roam.y*4.));}
fn originalB(j:i32)->vec3f{
 let f=f32(j);let a=sin(f*21.);let b=cos(f*3.7);
 if j<12{return array<vec3f,12>(vec3f(-3.25,9.63,8.2),vec3f(-19.,14.,8.),vec3f(-15.,16.,6.),vec3f(-10.,12.,6.7),vec3f(-8.6,13.8,8.6),vec3f(-6.3,16.,4.9),vec3f(-3.9,19.,7.),vec3f(5.,16.,6.7),vec3f(7.3,12.,5.3),vec3f(9.,14.,8.4),vec3f(15.,13.,6.),vec3f(18.,15.,8.7))[j];}
 if j<25{return vec3f((f-18.)*3.85+.61*a,19.+1.5*b,3.2+.83*a);}
 if j<36{return vec3f((f-30.)*3.65+.86*b,13.7+2.*a+1.6*b,1.63+.61*b);}
 let base=select(-8.,7.6,j>40);return vec3f(base+4.4*b,10.6+1.84*a,.57+.29*b);}
fn shadeB(p:vec2f,t:f32)->f32{
 var shade=0.;
 if p.y>10.{
 let canopy=groveShade(vec3f(p.x,bed(p),p.y));
 shade=.71*canopy;
 for(var i=0u;i<46u;i++){
 let g=coastView[cvGroveGW+i];let d=p-g.xy;
 let size=select(g.z*.42,g.z*.039,i<12u);
 shade=max(shade,.84*exp(-dot(d,d)/(size*size)));}}
 if p.y>6.&&p.y<32.{
 for(var k=48u;k<60u;k++){
 let item=coastView[cvAnchorGW+k];let offset=(p-item.xy)/item.z;
 if k<54u{shade=max(shade,.79*(1.-smoothstep(.25,.51,length(offset))));}
 let wide=select(.36,.5,k>=54u);let span=select(.69,.23,k>=54u);
 let shadow=vec2f((offset.x+.17*offset.y)/wide,(offset.y-span*.45)/span);
 shade=max(shade,.72*max(exp(-dot(shadow,shadow)*2.),exp(-dot(offset,offset)*13.)));}}
 let shadeEdge=smoothstep(-1.5,8.,p.y-duneLineB(p.x)+4.*cloudB(p*.48+t*.013));return (1.-min(.88,shade))*(1.-.48*shadeEdge);}

fn fallenGW(under:vec3f,e:vec3f,r:vec3f,l:f32)->vec3f{
 let hit=e+r*l;if hit.z<9.3||l>17.||r.y>-.06{return under;}
 var result=under;var nearL=l;
 for(var j=0;j<2;j++){
 let id=floor((hit.xz-r.xz*f32(j)*.15)*1.64);let seed=diceLL(id+23.);
 let center=(id+.26+.48*vec2f(diceLL(id),diceLL(id-9.)))/1.64;
 let size=(.48+.72*diceLL(id+59.))/1.64;
 if seed<.61||center.y+1.7*sin(.8*center.x)<11.+10.*diceLL(id+75.)||distance(center,hit.xz)>.34{continue;}
 let axis=vec2f(cos(seed*58.),sin(seed*58.));let side=vec2f(-axis.y,axis.x);
 let halfL=.164*size;let width=(.025+.036*diceLL(id+52.))*size;
 let rest=hit.xz-center+vec2f(-.019,.098)*size*.4;let soft=vec2f(dot(rest,axis)/(halfL*1.2),dot(rest,side)/(width*1.7));
 result*=1.-.3*exp(-2.2*dot(soft,soft));
 let base=terrainB(center).x+.006;
 let slope=(terrainB(center+axis*halfL).x-terrainB(center-axis*halfL).x)/2.;
 for(var k=0;k<2;k++){
 let normalXZ=axis*slope/halfL+side*select(-.42,.42,k==1);
 let t=(base-e.y+dot(normalXZ,e.xz-center))/(r.y-dot(normalXZ,r.xz));
 if t<=0.||t>=nearL{continue;}
 let delta=e.xz+r.xz*t-center;let x=dot(delta,axis)/halfL;let y=dot(delta,side)/width*select(-1.,1.,k==1);
 if y<0.||y>1.-abs(x)*.66-x*x*.34{continue;}
 nearL=t;let n=normalize(vec3f(-normalXZ.x,1.,-normalXZ.y));
 result=mix(vec3f(.127,.046,.01),vec3f(.54,.267,.059),diceLL(id-41.))*(.38+.69*max(0.,dot(n,normalize(treeLight)))+.24*exp(-y*12.)+.12*sin(48.*x-11.*y));}}
 return result;}
fn gritB(p:vec2f,l:f32)->vec3f{let a=textureSampleLevel(sandPic,repeatSampler,p*.42,clamp(log2(l*.27),0.,4.)).rgb;return mix(a,textureSampleLevel(sandPic,repeatSampler,p.yx*.14,1.).rgb,.31)*vec3f(1.21,1.19,1.33);}
fn lensB(p:vec2f,amount:f32)->vec3f{
 let uv=(p-gridB()+16.)*24.-.5;let j=vec2i(floor(uv));let f=fract(uv);let base=i32(rippleSlotB(j));let dx=select(1,-767,base%768==767);let dz=select(768,-589056,base>=589056);
 let o=mix(mix(opGetGW(u32(base)),opGetGW(u32(base+dx)),f.x),mix(opGetGW(u32(base+dz)),opGetGW(u32(base+dx+dz)),f.x),f.y);
 let energy=mix(1.,o.z,smoothstep(.8,1.,o.w));
 var resultLens=vec3f(o.xy,energy);
 if amount>.001{
 let lensAt=i32(cvLensGW)+base;let slow=mix(mix(coastView[lensAt],coastView[lensAt+dx],f.x),mix(coastView[lensAt+dz],coastView[lensAt+dx+dz],f.x),f.y);
 resultLens=mix(resultLens,slow.xyz,amount*smoothstep(.8,1.,o.w)*(1.-smoothstep(.04,.11,abs(controls[1].x-slow.w))));}
 return mix(resultLens,vec3f(0.,0.,1.),smoothstep(14.,15.9,distance(vec2f(p.x,p.y),controls[2].xy)));}

fn seabedLux(j:vec2i)->f32{
 let a=clamp(j,vec2i(0),vec2i(767));return coastView[cvShadeGW+idx(a/2)][u32((a.x%2)+2*(a.y%2))];}
fn sandSun(p:vec2f)->f32{
 let uv=(p-gridB()+16.)*24.-.5;let j=vec2i(floor(uv));let f=fract(uv);let x=vec2i(1,0);
 let v=mix(mix(seabedLux(j),seabedLux(j+x),f.x),mix(seabedLux(j+x.yx),seabedLux(j+1),f.x),f.y);
 return mix(1.,v,1.-smoothstep(11.,14.,distance(p,controls[2].xy)));}
fn washClassGW(c:vec2i)->vec4f{let k=vec2u(clamp(c,vec2i(0),vec2i(383)))/8u;return coastView[cvWashGW+k.x+48u*k.y];}
fn raggedGW(p:vec2f)->vec2f{return p+.03*vec2f(sin(p.y*2.3+1.6*sin(p.x*1.1))+.4*sin(p.x*3.9+p.y*2.7),sin(p.x*2.0+1.7*sin(p.y*1.3))+.4*sin(p.y*3.5-p.x*2.6));}
fn strataB(q:vec3f,cut:f32)->vec3f{
 if cut<=.015{return vec3f(1.);}
 let warp=cut+.045*(foamNoise(q.xz*2.3)-.5)+.016*(foamNoise(q.xz*11.)-.5);
 var layer=mix(vec3f(1.),vec3f(.84,.8,.76),smoothstep(.015,.04,warp));
 let grain=foamNoise(q.xz*47.+q.y*53.);
 let lamina=warp+.011*sin(warp*71.)+.007*sin(warp*163.+2.);
 let dark=smoothstep(.45,.95,.5+.3*sin(lamina*137.)+.2*sin(lamina*89.+1.7))*smoothstep(.3,.7,foamNoise(q.xz*5.3+warp*19.)+.25*(grain-.5));
 layer*=mix(vec3f(1.),vec3f(.68,.64,.63),dark*(1.-smoothstep(.28,.34,warp))*smoothstep(.04,.06,warp));
 layer*=.94+.12*grain;
 let shells=smoothstep(.13,.15,warp)*(1.-smoothstep(.21,.23,warp));
 if shells>0.{let fleck=smoothstep(.66,.8,foamNoise(q.xz*61.+q.y*37.));layer*=1.+shells*(fleck*vec3f(.72,.68,.6)-.04);}
 let packed=smoothstep(.29,.35,warp);
 if packed>0.{layer=mix(layer,vec3f(.66,.47,.32)*(.82+.36*foamNoise(q.xz*14.+q.y*9.)),packed);}
 return layer;}
fn gasSmoothGW(p:vec2f,edge:f32)->vec4f{
 let u=(raggedGW(p)-gridB()+16.)*12.-.5;let c=vec2i(floor(u+.5));let d=u-vec2f(c);
 let lo=.5*(.5-d)*(.5-d);let hi=.5*(.5+d)*(.5+d);let mid=1.-lo-hi;var sum=vec4f(0.);
 for(var y=-1;y<=1;y++){let across=select(select(mid.y,hi.y,y==1),lo.y,y==-1);
  sum+=across*(lo.x*foamNowGW(idx(c+vec2i(-1,y)))+mid.x*foamNowGW(idx(c+vec2i(0,y)))+hi.x*foamNowGW(idx(c+vec2i(1,y))));}
 return sum*(1.-edge);}
fn poreFieldB(m:vec3f,turn:vec2f)->f32{
 let v=m-2.*dot(m,vec3f(.36,.48,.8))*vec3f(.36,.48,.8);
 var sum=0.;var variance=.012;
 for(var side=0;side<2;side++){
 let off=.5*f32(side);let base=floor(v-off);
 for(var k=0;k<8;k++){
 let cell=base+vec3f(f32(k&1),f32((k>>1)&1),f32(k>>2));

 let extent=abs(v-(cell+off));let farAxis=max(extent.x,max(extent.y,extent.z));
 let closestGW=max(extent-.225,vec3f(0.));
 if farAxis>=1.||dot(closestGW,closestGW)>=.93458{continue;}
 let key=bitcast<vec3u>(vec3i(cell)*2+vec3i(side));
 let n=sprayRand(key+vec3u(371u,827u,3321u));
 let delta=v-(cell+off+.45*(n-.5));
 let rrGW=dot(delta,delta);if rrGW>=.93458{continue;}
 let weight=sprayRand(key+vec3u(411u,29u,9173u));
 let w=max(0.,1.-rrGW*(1.07+.45*weight.z));

 let lobe=w*w*w*(1.-smoothstep(.82,1.,farAxis));
 let signal=dot(weight.xy-.5,turn);
 sum+=lobe*signal;variance+=lobe*lobe;}}
 return sum*inverseSqrt(variance);}

fn poreVolumeGW(m:vec3f)->vec2f{return textureSampleLevel(poreBasisGW,repeatSampler,m/15.+.5/120.,0.).rg;}
fn finePoreGW(m:vec3f,turn:vec2f)->f32{
 return poreAtGW(poreProjectGW(m),turn);}
fn poreProjectGW(m:vec3f)->vec3f{return m-2.*dot(m,vec3f(.36,.48,.8))*vec3f(.36,.48,.8);}

fn poreAtGW(v:vec3f,turn:vec2f)->f32{return dot(poreVolumeGW(v)-128./255.,turn)*1.69;}
fn raftSupportGW(d:vec2f)->f32{
 let x=abs(d);let v=max(vec2f(0.),1.5-x);
 let k=select(.5*v*v,.75-x*x,x<vec2f(.5));return k.x*k.y;}

fn islandJumpGW(raw:f32,base:f32,strength:f32)->f32{
 let d=raw-base;
 let rare=smoothstep(.055,.21,abs(d));
 let jump=rare*d*(.095/(.095+abs(d)));
 return mix(raw,base+jump,strength);}
fn raftBandsGW(q:vec2f,strength:f32)->f32{
 let a=vec2f(.941*q.x+.337*q.y,.941*q.y-.337*q.x);
 let b=vec2f(.492*q.x-.871*q.y,.492*q.y+.871*q.x);
 let wide=poreFieldB(vec3f(a*2.17,14.29),vec2f(.6,.8));
 let close=poreFieldB(vec3f(b*5.91,-4.31),vec2f(.8,-.6));
 return .5+mix(.44,.83,strength)*wide+mix(.79,.42,strength)*close;}

struct SheetSampleB{motion:vec3f,broad:f32,boil:f32,slots:array<vec3f,9>,gain:f32, countGW:i32}
fn boilAtB(p:vec2f)->vec3f{
 if any(p<vec2f(0.))||any(p>vec2f(383.)){return vec3f(0.);}
 let c=vec2i(floor(p));let f=fract(p);let e=vec2i(1,0);
 return mix(mix(coastView[cvBoilGW+idx(c)].xyw,coastView[cvBoilGW+idx(c+e)].xyw,f.x),mix(coastView[cvBoilGW+idx(c+e.yx)].xyw,coastView[cvBoilGW+idx(c+1)].xyw,f.x),f.y);}
fn sheetSampleB(point:vec2f)->SheetSampleB{
 let p=(point-gridB()+16.)*12.-.5;let c=vec2i(floor(p+.5));
 var s:SheetSampleB;
 let classGW=washClassGW(c);
 if classGW.z==0.{let stateGW=boilAtB(p);s.countGW=1;s.slots[0].z=1.;s.slots[0]=vec3f(vec2f(0.),s.slots[0].z);s.motion=vec3f(0.,0.,controls[1].x*1.8*controls[5].y+stateGW.x);s.broad=stateGW.z;s.boil=stateGW.y*saturate((controls[6].x-1.)*.65);s.gain=1.;return s;}
 var total=0.;var power=0.;var mean=vec2f(0.);

 for(var k=0;k<9;k++){
 let j=c+vec2i(k%3-1,k/3-1);let a=coastView[cvSurfGW+idx(j)];if a.w<=.5{continue;}
 let code=u32(max(0.,a.w-1.));
 let sub=vec2f(f32(code&1023u),f32(code>>10u))/1023.-.5;
 let d=p-vec2f(j)-sub;let r2=dot(d,d);
 let kernel=max(0.,1.-r2);
 let w=kernel*kernel*(1.+.46*r2);
 if w>0.{s.slots[s.countGW]=vec3f(a.yz,s.slots[s.countGW].z);s.slots[s.countGW].z=w;s.countGW++;total+=w;}}

 var tol=.0014+.006*clamp(controls[5].z,0.,1.);var singleRadiusGW=.16*tol;

 if classGW.z==1.&&total>.00001{s.countGW=1;s.slots[0]=vec3f(classGW.xy,s.slots[0].z);s.slots[0].z=1.;total=1.;}
 if s.countGW>1{let axis=vec2i(1,0);let flow=curGW(idx(c)).xy;let delta=curGW(idx(c+axis)).xy-curGW(idx(c-axis)).xy;let crossFlow=curGW(idx(c+axis.yx)).xy-curGW(idx(c-axis.yx)).xy;
 let coherence=1.-smoothstep(.0001,.026,dot(delta,delta)+dot(crossFlow,crossFlow));let settled=1.-smoothstep(.001,.04,dot(flow,flow));tol+=coherence*mix(.00085,.00165,settled);singleRadiusGW=.16*tol+coherence*mix(.00065,.0012,settled);}
 let boiling=boilAtB(p);
 let clockB=controls[1].x*1.8*controls[5].y+boiling.x;
 if s.countGW==1&&total>.00001{s.slots[0].z=1.;s.motion=vec3f(s.slots[0].xy,clockB);s.boil=boiling.y*saturate((controls[6].x-1.)*.65);s.broad=boiling.z;s.gain=1.;return s;}
 if total>.00001&&s.countGW>1{var center=vec2f(0.);var spread=0.;
 for(var k=0;k<s.countGW;k++){let d=s.slots[k].xy-s.slots[0].xy;spread=max(spread,dot(d,d));center+=s.slots[k].xy*s.slots[k].z;}
 if spread<singleRadiusGW*singleRadiusGW{s.slots[0]=vec3f(center/total,s.slots[0].z);s.slots[0].z=1.;s.countGW=1;s.motion=vec3f(s.slots[0].xy,clockB);s.broad=boiling.z;s.boil=boiling.y*saturate((controls[6].x-1.)*.65);s.gain=1.;return s;}}

 for(var i=0;i<s.countGW;i++){
  if s.slots[i].z<=0.{continue;}
  for(var j=i+1;j<s.countGW;j++){
   if s.slots[j].z<=0.{continue;}
   let offset=s.slots[i].xy-s.slots[j].xy;let norm=dot(offset,offset);
   if norm<tol*tol{let dist=sqrt(norm);
    let q=s.slots[j].z*(1.-smoothstep(max(singleRadiusGW,.33*tol),tol,dist));
    s.slots[i]=vec3f(mix(s.slots[i].xy,s.slots[j].xy,q/(q+s.slots[i].z)),s.slots[i].z);s.slots[i].z+=q;s.slots[j].z-=q;}}

  power+=s.slots[i].z*s.slots[i].z;}
 if total<.00001{s.countGW=1;s.slots[0]=vec3f(vec2f(0.),s.slots[0].z);s.slots[0].z=1.;total=1.;power=1.;}
 var used=0;for(var i=0;i<s.countGW;i++){let amount=s.slots[i].z/total;if amount<=0.{continue;}s.slots[used]=vec3f(s.slots[i].xy,s.slots[used].z);s.slots[used].z=amount;used++;}s.countGW=used;
 s.motion=vec3f(0.,0.,clockB);s.broad=boiling.z;s.boil=boiling.y*saturate((controls[6].x-1.)*.65);
 s.gain=min(1.58,total*inverseSqrt(max(.00000001,power)));return s;}

fn sprayBits(v:vec3u)->vec3u{
 var h=v*1664525u+1013904223u;
 h.x+=h.y*h.z;h.y+=h.z*h.x;h.z+=h.x*h.y;
 h=h^(h>>vec3u(16u));
 h.x+=h.y*h.z;h.y+=h.z*h.x;h.z+=h.x*h.y;return h;}
fn sprayRand(v:vec3u)->vec3f{return vec3f(sprayBits(v)>>vec3u(8u))/16777216.;}

fn jetColumnGW(v:vec3f)->vec4f{
 let u=(v.xz-gridB()+vec2f(16.,13.))*6.-.5;
 if any(u<vec2f(0.))||any(u>=vec2f(191.,107.)){return vec4f(0.,-2.,0.,0.);}
 let i=vec2u(u);let id=i.x+192u*i.y;let f=fract(u);
 let a=shGetGW(id);let b=shGetGW(id+1u);let c=shGetGW(id+192u);let d=shGetGW(id+193u);
 let blend=mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
 return blend;}

fn waterGapB(v:vec3f)->f32{return v.y-highB(v.xz);}

fn farLandGW(e:vec3f,r:vec3f,start:f32)->f32{
 var s=start;var before=start;
 for(var i=0;i<34+opaqueZeroGW();i++){
  let v=alongGW(e,r,s);
  if (v.y>18.&&r.y>0.)||v.z>WORLD_FAR_GW{break;}
  let gap=v.y-bed(v.xz);
  if gap<0.{
   for(var k=0;k<6+opaqueZeroGW();k++){let m=.5*(before+s);let q=alongGW(e,r,m);if q.y<bed(q.xz){s=m;}else{before=m;}}
   return s;}
  before=s;s+=max(gap,s*.03+2.);}
 return -1.;}
const WORLD_FAR_GW:f32=1100.;
fn drySandGW(q:vec3f,l:f32,light:f32,cut:f32,ridge:f32,grain:f32,shade:f32,soak:f32,depth:f32)->vec3f{
var sand=gritB(q.xz,l)*(.39+1.04*light)*(1.-.2*smoothstep(.006,.04,cut))*strataB(q,cut)*(.76+.4*ridge+.17*(grain-.5)/(1.+l*.3))*mix(vec3f(.07,.045,.02),vec3f(1.),shade)*softShadeGW(q)*(1.-.46*smoothstep(1.,12.,q.z-duneLineB(q.x)+cloudB(q.xz)*3.))*mix(vec3f(1.),vec3f(.66,.59,.51),soak);if q.z>3.9&&l<17.&&depth<.005{
 let dryB=smoothstep(6.5,13.,q.z)*(1.-soak);let sandP=q.xz;
 var rippleB=0.;var rippleAreaB=0.;if l<14.{rippleB=sin(35.*sandP.y+11.*sandP.x+5.*cloudB(sandP*.94)+1.7*sin(sandP.x*2.9+sandP.y*1.4));
 rippleAreaB=smoothstep(.36,.72,cloudB(sandP*.41))*(1.-smoothstep(5.,14.,l));}
 sand*=mix(vec3f(1.),vec3f(1.23,1.31,1.38)*(1.+rippleAreaB*(.082*rippleB-.048*rippleB*rippleB)),dryB);
 }return shellSandGW(sand,q,l,depth);}
fn shellSandGW(tone:vec3f,q:vec3f,l:f32,depth:f32)->vec3f{
 var sand=tone;
let shellReachGW=select(10.,8.,tierGW()>1u);if l<shellReachGW&&q.y>.22&&depth<.008{
let cell=floor(q.xz*6.);let seed=diceLL(cell);let density=.065+.32*exp(-64.*(q.y-.52)*(q.y-.52));
if seed<density{
let spin=6.28*diceLL(cell+32.);let rot=vec2f(cos(spin),sin(spin));let sv=fract(q.xz*6.)-.5+.29*(vec2f(diceLL(cell-3.),diceLL(cell+6.))-.5);
let shellP=vec2f(dot(sv,rot),dot(sv,vec2f(-rot.y,rot.x))*1.53)/(.05+.14*diceLL(cell+5.));
let radius=length(shellP);let lip=smoothstep(.65,1.,radius);
let nacre=mix(vec3f(.24,.106,.061),vec3f(.97,.79,.56),diceLL(cell+10.));
let rib=.9+.13*cos(16.*atan2(shellP.y,1.+shellP.x));
sand*=1.-.54*(1.-smoothstep(.6,1.34,length(shellP-vec2f(-rot.y,rot.x)*.42)));
sand=mix(sand,nacre*rib*(1.-.43*lip)*(.9-.38*dot(shellP,vec2f(rot.y,rot.x))), (1.-smoothstep(.75,1.1,radius))*(1.-select(smoothstep(6.,10.,l),smoothstep(5.,8.,l),tierGW()>1u)));}}
return sand;}
fn cascadeGW(col:vec3f,q:vec3f,depth:f32,light:f32,t:f32,foot:f32)->vec3f{
 let drop=vec2f(terrainB(q.xz-vec2f(.16,0.)).x-terrainB(q.xz+vec2f(.16,0.)).x,terrainB(q.xz-vec2f(0.,.16)).x-terrainB(q.xz+vec2f(0.,.16)).x)/.32;
 let steep=length(drop);if steep<.3{return col;}
 let down=drop/steep;
 let site=(q.xz-gridB()+16.)*12.-.5;let j=vec2i(floor(site));let f=fract(site);
 let flow=mix(mix(curGW(idx(j)).xy,curGW(idx(j+vec2i(1,0))).xy,f.x),mix(curGW(idx(j+vec2i(0,1))).xy,curGW(idx(j+1)).xy,f.x),f.y);
 let pour=smoothstep(.3,.8,steep)*smoothstep(.005,.035,depth)*smoothstep(.04,.35,dot(flow,down))*(1.-smoothstep(.45,.9,depth));
 if pour<=0.{return col;}
 let across=dot(q.xz,vec2f(-down.y,down.x));let along=dot(q.xz,down)*1.3+(1.-q.y)*2.2;
 let fall=along-t*2.6;
 let cords=foamNoise(vec2f(across*9.+1.3*foamNoise(vec2f(across*2.3,fall*.7)),fall*1.15));
 let fine=foamNoise(vec2f(across*27.+foamNoise(vec2f(across*6.,fall*2.)),fall*3.4+7.));
 let keep=1.-smoothstep(.01,.05,foot);
 let white=smoothstep(.42,.75,cords*.68+mix(.5,fine,keep)*.32+.12*pour);
 let glassy=mix(col,vec3f(.12,.36,.36)*(.55+.75*light),.45*pour);
 let spray=vec3f(.78,.86,.9)*(.55+.55*light)*(.86+.3*fine*keep);
 return mix(glassy,spray,white*pour*.92);}
`

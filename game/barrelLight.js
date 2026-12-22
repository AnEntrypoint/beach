export const shader = `

fn tubeLightGW(base:vec3f,hit:vec3f,ray:vec3f,norm:vec3f,px:f32,shade:f32)->vec3f{
 let facing=select(norm,-norm,dot(ray,norm)>0.);
 let beam=refract(ray,facing,.751);
 let mu=saturate(dot(-ray,facing));
 let first=.043+min(.024,px);
 var exitDepth=2.6;var previous=0.;var inside=0.;
 for(var k=0;k<10+opaqueZeroGW();k++){
  let f=f32(k);let d=first+.061*f+.016*f*f;
  let test=hit+beam*d;
  let gap=waterGapB(test);if gap< -.32{break;}
  if gap>.0{
   exitDepth=mix(previous,d,saturate(inside/max(.00001,inside+gap)));
   break;}
  inside=-gap;previous=d;
 }
 let pass_=exp(-vec3f(5.22,1.72,1.29)*max(.055,exitDepth));
 let skyward=smoothstep(-.52,.29,beam.y);
 let horizon=mix(vec3f(.026,.235,.26),vec3f(.37,.64,.74),skyward);
 let solar=smoothstep(-.33,.93,dot(beam,normalize(vec3f(.187,.068,-1.))));
 let window=horizon*(.57+.43*solar)*(1.-.65*shade);
 let fresnel=.021+.88*pow(1.-mu,5.);

 return base+(window-min(base,vec3f(.3,.46,.52)))*pass_*(1.-fresnel);
}

fn foldShadowGW(pos:vec3f)->vec2f{
 let local=pos.xz-gridB();
 if abs(local.x)>15.7||local.y< -12.9||local.y>6.4||pos.y>3.8{return vec2f(0.);}
 var veil=0.;var sky=0.;
 for(var k=0;k<6+opaqueZeroGW();k++){
  let d=.17+.47*f32(k);let at=pos+vec3f(.187,.23,-.982)*d;
  let occupied=jetColumnGW(at).x;if occupied<.001{continue;}
  let shadow=smoothstep(-.16,.08,-waterGapB(at));
  veil+=shadow*occupied;sky+=shadow*occupied/(1.+d*d);}
 return vec2f(1.)-exp(-vec2f(veil*3.2,sky*2.));}
`

const SHARPEN = `
struct Cover{@builtin(position) at:vec4f,@location(0) uv:vec2f}
@vertex fn vertex(@builtin(vertex_index) v:u32)->Cover{let p=vec2f(f32((v<<1u)&2u),f32(v&2u))*2.-1.;return Cover(vec4f(p,0.,1.),p*vec2f(.5,-.5)+.5);}
@group(0) @binding(0) var s:sampler;
@group(0) @binding(1) var t:texture_2d<f32>;
const spots=array<vec2i,12>(vec2i(0,-1),vec2i(1,-1),vec2i(-1,0),vec2i(0,0),vec2i(1,0),vec2i(2,0),vec2i(-1,1),vec2i(0,1),vec2i(1,1),vec2i(2,1),vec2i(0,2),vec2i(1,2));
fn edgeAt(up:f32,left:f32,mid:f32,right:f32,down:f32)->vec3f{
 let slope=vec2f(right-left,down-up);
 let spread=vec2f(max(abs(right-mid),abs(mid-left)),max(abs(down-mid),abs(mid-up)));
 let firm=clamp(abs(slope)/max(spread,vec2f(1e-5)),vec2f(0.),vec2f(1.));
 return vec3f(slope,dot(firm,firm));
}
@fragment fn fragment(x:Cover)->@location(0) vec4f{
 let size=vec2i(textureDimensions(t));
 let step=1./vec2f(size);
 let at=x.uv*vec2f(size)-.5;
 let base=vec2i(floor(at));
 let part=at-floor(at);
 let last=size-1;
 var colour:array<vec3f,12>;
 var luma:array<f32,12>;
 for(var k=0;k<12;k++){
  let texel=textureLoad(t,clamp(base+spots[k],vec2i(0),last),0).rgb;
  colour[k]=texel;luma[k]=texel.g+.5*(texel.r+texel.b);
 }
 var edge=edgeAt(luma[0],luma[2],luma[3],luma[4],luma[7])*(1.-part.x)*(1.-part.y)
  +edgeAt(luma[1],luma[3],luma[4],luma[5],luma[8])*part.x*(1.-part.y)
  +edgeAt(luma[3],luma[6],luma[7],luma[8],luma[10])*(1.-part.x)*part.y
  +edgeAt(luma[4],luma[7],luma[8],luma[9],luma[11])*part.x*part.y;
 var dir=edge.xy;
 let strength=dot(dir,dir);
 if strength<1./32768.{dir=vec2f(1.,0.);}else{dir*=inverseSqrt(strength);}
 let shape=pow(edge.z*.5,2.);
 let stretch=dot(dir,dir)/max(abs(dir.x),abs(dir.y));
 let axes=vec2f(1.+(stretch-1.)*shape,1.-.5*shape);
 let lobe=.5-.29*shape;
 var sum=vec3f(0.);var total=0.;
 for(var k=0;k<12;k++){
  let off=vec2f(spots[k])-part;
  let turned=vec2f(off.x*dir.x+off.y*dir.y,off.y*dir.x-off.x*dir.y)*axes;
  let far=min(dot(turned,turned),1./lobe);
  var near=.4*far-1.;var tail=lobe*far-1.;
  near=1.5625*near*near-.5625;tail*=tail;
  let weight=near*tail;
  sum+=colour[k]*weight;total+=weight;
 }
 let floor4=min(colour[3],min(colour[4],min(colour[7],colour[8])));
 let ceil4=max(colour[3],max(colour[4],max(colour[7],colour[8])));
 let c=clamp(sum/total,floor4,ceil4);
 let n=textureSampleLevel(t,s,x.uv-vec2f(0.,step.y),0.).rgb;
 let d=textureSampleLevel(t,s,x.uv+vec2f(0.,step.y),0.).rgb;
 let w=textureSampleLevel(t,s,x.uv-vec2f(step.x,0.),0.).rgb;
 let e=textureSampleLevel(t,s,x.uv+vec2f(step.x,0.),0.).rgb;
 let low=min(c,min(min(n,d),min(w,e)));
 let high=max(c,max(max(n,d),max(w,e)));
 let amount=sqrt(clamp(min(low,1.-high)/max(high,vec3f(1e-4)),vec3f(0.),vec3f(1.)))*-.16;
 return vec4f(clamp((c+(n+d+w+e)*amount)/(1.+4.*amount),low,high),1.);
}`;

export function createPresenter(device, format) {
  const module = device.createShaderModule({ code: SHARPEN });
  const pipeline = device.createRenderPipeline({ layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format }] } });
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  let texture = null, view = null, group = null;
  return {
    target(width, height) {
      if (texture?.width !== width || texture?.height !== height) {
        texture?.destroy();
        texture = device.createTexture({ size: [width, height], format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT });
        view = texture.createView();
        group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: view }] });
      }
      return view;
    },
    draw(encoder, output, timestampWrites) {
      const pass = encoder.beginRenderPass({ colorAttachments: [{ view: output, loadOp: 'clear', storeOp: 'store' }], timestampWrites });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.draw(3);
      pass.end();
    },
  };
}

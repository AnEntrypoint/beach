const SHARPEN = `
struct Cover{@builtin(position) at:vec4f,@location(0) uv:vec2f}
@vertex fn vertex(@builtin(vertex_index) v:u32)->Cover{let p=vec2f(f32((v<<1u)&2u),f32(v&2u))*2.-1.;return Cover(vec4f(p,0.,1.),p*vec2f(.5,-.5)+.5);}
@group(0) @binding(0) var s:sampler;
@group(0) @binding(1) var t:texture_2d<f32>;
@fragment fn fragment(x:Cover)->@location(0) vec4f{
 let step=1./vec2f(textureDimensions(t));
 let c=textureSample(t,s,x.uv).rgb;
 let n=textureSample(t,s,x.uv-vec2f(0.,step.y)).rgb;
 let d=textureSample(t,s,x.uv+vec2f(0.,step.y)).rgb;
 let w=textureSample(t,s,x.uv-vec2f(step.x,0.)).rgb;
 let e=textureSample(t,s,x.uv+vec2f(step.x,0.)).rgb;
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

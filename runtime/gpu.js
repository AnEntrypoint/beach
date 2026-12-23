import { library, closure } from './link.js';
import { createTimer } from './timer.js';
import { createPresenter } from './present.js';
import { bakeTextures, bakedNames } from './bake.js';
import { compressedFeatures, supportsCompressed, loadCompressed } from './basis.js';

const FEATURE_ENABLES = { 'shader-f16': 'f16', subgroups: 'subgroups' };
const SLOT = 256;

const SAMPLERS = {
  linearSampler: { magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 4 },
  repeatSampler: { magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 4, addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat' },
  nearestSampler: {},
};

const FULLSCREEN = 'struct Cover_{@builtin(position) at:vec4f,@location(0) uv:vec2f}\n'
  + '@vertex fn vertex_(@builtin(vertex_index) v:u32)->Cover_{let p=vec2f(f32((v<<1u)&2u),f32(v&2u))*2.-1.;return Cover_(vec4f(p,0.,1.),p*vec2f(.5,-.5)+.5);}\n';

const FINITE = 'fn finite_(c:vec4f)->vec4f{return select(clamp(c,vec4f(-65504.),vec4f(65504.)),vec4f(),(bitcast<vec4u>(c)&vec4u(0x7fffffffu))>vec4u(0x7f800000u));}\n';

const ENCODE = 'fn encode_(c:vec4f)->vec4f{let l=clamp(c.rgb,vec3f(0.),vec3f(1.));return vec4f(select(1.055*pow(l,vec3f(1./2.4))-.055,l*12.92,l<=vec3f(.0031308)),1.);}\n';

export async function createDevice({ timed }) {
  if (!navigator.gpu) throw new Error('This browser has no WebGPU. Try a current Chrome, Edge or Safari.');
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw new Error('WebGPU is present but no graphics adapter is available.');
  const wanted = ['maxStorageBuffersPerShaderStage', 'maxStorageBufferBindingSize', 'maxBufferSize', 'maxComputeWorkgroupStorageSize', 'maxComputeInvocationsPerWorkgroup', 'maxComputeWorkgroupSizeX'];
  const wishes = [...Object.keys(FEATURE_ENABLES), ...compressedFeatures, ...(timed ? ['timestamp-query'] : [])];
  const requiredFeatures = wishes.filter(feature => adapter.features.has(feature));
  return adapter.requestDevice({ requiredFeatures, requiredLimits: Object.fromEntries(wanted.map(k => [k, adapter.limits[k]])) });
}

function mipmapper(device) {
  const module = device.createShaderModule({ code: FULLSCREEN + '@group(0) @binding(0) var s:sampler;@group(0) @binding(1) var t:texture_2d<f32>;@fragment fn fragment_(x:Cover_)->@location(0) vec4f{return textureSample(t,s,x.uv);}' });
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const pipelines = new Map();
  return texture => {
    if (!pipelines.has(texture.format)) pipelines.set(texture.format, device.createRenderPipeline({ layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format: texture.format }] } }));
    const pipeline = pipelines.get(texture.format);
    const encoder = device.createCommandEncoder();
    for (let level = 1; level < texture.mipLevelCount; level++) {
      const pass = encoder.beginRenderPass({ colorAttachments: [{ view: texture.createView({ baseMipLevel: level, mipLevelCount: 1 }), loadOp: 'clear', storeOp: 'store' }] });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: texture.createView({ baseMipLevel: level - 1, mipLevelCount: 1 }) }] }));
      pass.draw(3);
      pass.end();
    }
    device.queue.submit([encoder.finish()]);
  };
}

const SAMPLED = { r32uint: { type: 'texture_2d<u32>', sampleType: 'uint' }, rgba32float: { type: 'texture_2d<f32>', sampleType: 'unfilterable-float' }, depth32float: { type: 'texture_depth_2d', sampleType: 'depth' } };
const FLOATS = { type: 'texture_2d<f32>', sampleType: 'float' };

const STRIKE_FLAGS = ['fire', 'felled'];

export async function createMachine(device, { modules, passes, canvasFormat, asset, progress, timed, tier, small, eager, generated, looks = [], later = [] }) {
  const timer = timed ? createTimer(device) : null;
  const presenter = createPresenter(device, canvasFormat);
  const sources = modules.map(m => m.shader).filter(Boolean);
  const bufferSpecs = Object.assign({}, ...modules.map(m => m.buffers));
  const parts = modules.flatMap(m => looks.map(look => m.options?.[look]).filter(Boolean));
  const textureSpecs = Object.assign({}, ...modules.map(m => m.textures), ...parts.map(p => p.textures));
  const decls = library(sources);
  for (const part of parts) for (const [name, decl] of library([part.shader])) decls.set(name, decl);
  for (const module of modules) {
    for (const variant of Object.values(module.variants ?? {})) {
      if (variant.needs && !device.features.has(variant.needs)) continue;
      if (variant.tiers && !variant.tiers.includes(tier)) continue;
      if (variant.storage > device.limits.maxStorageBuffersPerShaderStage) continue;
      for (const [name, decl] of library([variant.shader])) decls.set(name, { ...decl, needs: variant.needs });
    }
  }
  decls.set('tierGW', library(['fn tierGW()->u32{return ' + tier + 'u;}']).get('tierGW'));
  const chosen = passes.filter(p => p.target !== 'display' && (!p.tiers || p.tiers.includes(tier)) && (!p.look || looks.includes(p.look)));
  const targets = new Set(chosen.filter(p => !p.inPlace).map(p => p.target).filter(t => t in bufferSpecs));
  const buffers = new Map(), images = new Map(), screens = new Map();
  const samplers = Object.fromEntries(Object.entries(SAMPLERS).map(([k, v]) => [k, device.createSampler(v)]));
  const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC | GPUBufferUsage.INDIRECT | GPUBufferUsage.INDEX;

  function bufferNamed(name) {
    let entry = buffers.get(name);
    if (entry) return entry;
    const spec = bufferSpecs[name];
    if (!spec) throw new Error('no buffer for ' + name);
    const array = typeof spec === 'function' ? null : spec;
    const size = Math.ceil((array ? array.byteLength : spec(1, { tier, small })) / 16) * 16;
    const make = () => device.createBuffer({ label: name, size, usage });
    entry = { copies: targets.has(name) ? [make(), make()] : [make()], current: 0, count: size / 16, size, staging: null };
    if (array) for (const copy of entry.copies) device.queue.writeBuffer(copy, 0, array.buffer, array.byteOffset, array.byteLength);
    buffers.set(name, entry);
    return entry;
  }

  const mips = mipmapper(device);
  const loadedTextures = [];
  const externals = new Set([...Object.keys(textureSpecs), ...Object.keys(SAMPLERS), 'camera']);

  function reached(pass) {
    const { raster } = pass;
    const target = pass.target && pass.target !== 'surface' && !(pass.target in textureSpecs) ? pass.target : null;
    const visible = new Set(externals);
    visible.delete(pass.target);
    visible.delete(raster?.color);
    visible.delete(raster?.depth);
    const roots = target ? [pass.shader, target] : raster?.fragment ? [pass.shader, raster.fragment] : [pass.shader];
    return closure(decls, roots, visible);
  }
  const used = new Set(chosen.flatMap(pass => [...reached(pass).outside, pass.target, pass.raster?.color, pass.raster?.depth]));
  const uploadCompressed = async (name, spec) => {
    if (tier === 0 || !spec.compressed || !supportsCompressed(device)) return false;
    const path = small ? spec.compressed.small : spec.compressed.source;
    if (!path) return false;
    const texture = await loadCompressed(device, new URL('../game/' + path, import.meta.url)).catch(error => console.error(error));
    if (texture) {
      images.set(name, texture.createView());
      loadedTextures.push(texture);
    }
    return Boolean(texture);
  };
  const uploadVolume = async (name, spec) => {
    const { edge, pitch, columns } = spec.volume;
    const bitmap = await createImageBitmap(await (await asset(spec.source)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const atlas = device.createTexture({ size: [bitmap.width, bitmap.height], format: spec.format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT });
    device.queue.copyExternalImageToTexture({ source: bitmap }, { texture: atlas }, [bitmap.width, bitmap.height]);
    const texture = device.createTexture({ label: name, size: [edge, edge, edge], dimension: '3d', format: spec.format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    const encoder = device.createCommandEncoder();
    for (let layer = 0; layer < edge; layer++) encoder.copyTextureToTexture({ texture: atlas, origin: [layer % columns * pitch, Math.floor(layer / columns) * pitch] }, { texture, origin: [0, 0, layer] }, [edge, edge, 1]);
    device.queue.submit([encoder.finish()]);
    atlas.destroy();
    images.set(name, texture.createView());
    loadedTextures.push(texture);
  };
  const upload = async (name, spec) => {
    if (await uploadCompressed(name, spec)) return;
    if (spec.paint) {
      const [width, height] = spec.extent;
      const texture = device.createTexture({ label: name, size: spec.extent, format: spec.format, mipLevelCount: 1 + Math.floor(Math.log2(Math.max(width, height))), usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
      device.queue.writeTexture({ texture }, spec.paint(), { bytesPerRow: width * 4 }, spec.extent);
      mips(texture);
      images.set(name, texture.createView());
      loadedTextures.push(texture);
      return;
    }
    if (spec.volume) return uploadVolume(name, spec);
    if (spec.raw) {
      const { size: [width, height], offset } = spec.raw;
      const texture = device.createTexture({ label: name, size: [width, height], format: spec.format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
      device.queue.writeTexture({ texture }, await (await asset(spec.source)).arrayBuffer(), { offset, bytesPerRow: width * 8 }, [width, height]);
      images.set(name, texture.createView());
      loadedTextures.push(texture);
      return;
    }
    const source = small && spec.small ? spec.small : spec.source;
    const bitmap = await createImageBitmap(await (await asset(source)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const packed = spec.levels && spec.levels - (source === spec.small ? 1 : 0);
    const size = [bitmap.width, packed ? bitmap.height * 2 / 3 : bitmap.height];
    const texture = device.createTexture({
      label: name, size, format: spec.format ?? 'rgba8unorm-srgb',
      mipLevelCount: packed || 1 + Math.floor(Math.log2(Math.max(...size))),
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
    });
    let left = 0;
    for (let level = 0; level < (packed || 1); level++) {
      const extent = size.map(v => v >> level);
      device.queue.copyExternalImageToTexture({ source: bitmap, origin: [level && left, level && size[1]] }, { texture, mipLevel: level }, extent);
      if (level) left += extent[0];
    }
    if (!packed) mips(texture);
    images.set(name, texture.createView());
    loadedTextures.push(texture);
  };
  const baking = generated ? bakeTextures(device, { small }) : {};
  const pictures = Object.entries(textureSpecs).filter(([name, s]) => used.has(name) && (s.source || s.paint) && !(generated && bakedNames.includes(name)));
  const streamed = pictures.filter(([, spec]) => spec.later && !eager);
  const uploading = Promise.all(pictures.filter(([, spec]) => !spec.later || eager).map(([name, spec]) => upload(name, spec)));
  for (const [name, spec] of streamed) {
    const stand = device.createTexture({ size: [1, 1, 1], dimension: spec.volume ? '3d' : '2d', format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    device.queue.writeTexture({ texture: stand }, new Uint8Array(spec.later), { bytesPerRow: 4 }, [1, 1]);
    images.set(name, stand.createView());
  }

  const screenSpecs = Object.fromEntries(Object.entries(textureSpecs).filter(([name, s]) => used.has(name) && !s.source && !s.paint));
  const formatOf = name => name === 'surface' ? canvasFormat : screenSpecs[name].format;
  const camera = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const uniforms = device.createBuffer({ size: SLOT * chosen.length, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const uniformData = new ArrayBuffer(SLOT * chosen.length);
  let stale = true;
  const asCount = new Uint32Array(uniformData), asTime = new Float32Array(uniformData);

  async function build(pass, slot) {
    const name = pass.shader, entry = decls.get(name);
    if (!entry) throw new Error('no shader function ' + name);
    const raster = pass.raster;
    const render = pass.target === 'surface' || pass.target in screenSpecs;
    const target = !render && pass.target ? pass.target : null;
    const indices = raster?.indices ? bufferNamed(raster.indices).copies[0] : null;
    const { body, outside } = reached(pass);
    const stage = raster ? GPUShaderStage.VERTEX : render ? GPUShaderStage.FRAGMENT : GPUShaderStage.COMPUTE;
    const layout = [], resources = [], swapping = [];
    const enables = new Set(body.filter(d => d.needs).map(d => FEATURE_ENABLES[d.needs]));
    let code = [...enables].map(e => 'enable ' + e + ';\n').join('') + 'diagnostic(off,derivative_uniformity);\n';
    const bind = (declaration, shape, resource) => {
      const binding = layout.length;
      layout.push({ binding, visibility: stage, ...shape });
      resources.push(resource);
      code += '@group(0) @binding(' + binding + ') ' + declaration + ';\n';
    };
    const storage = (variable, access, type, buffer, offset) => {
      if (buffer.copies.length > 1) swapping.push(buffer);
      bind('var<storage,' + access + '> ' + variable + ':' + type,
        { buffer: { type: access === 'read' ? 'read-only-storage' : 'storage' } },
        () => ({ buffer: buffer.copies[(buffer.current + offset) % buffer.copies.length] }));
    };

    for (const decl of body) {
      if (decl.storage) storage(decl.name, raster ? 'read' : pass.inPlace && decl.name === target ? 'read_write' : decl.storage.access, decl.storage.type, bufferNamed(decl.name), 0);
      else code += decl.text + '\n';
    }
    for (const used of outside) {
      if (used === 'camera') {
        code += 'struct Camera_{resolution:vec2f}\n';
        bind('var<uniform> camera:Camera_', { buffer: {} }, () => ({ buffer: camera }));
      } else if (used in samplers) {
        bind('var ' + used + ':sampler', { sampler: {} }, () => samplers[used]);
      } else {
        const spec = textureSpecs[used];
        const { type, sampleType } = SAMPLED[spec.format] ?? FLOATS;
        const viewDimension = spec.volume ? '3d' : '2d';
        bind('var ' + used + ':' + (spec.volume ? 'texture_3d<f32>' : type), { texture: { viewDimension, sampleType } }, () => images.get(used) ?? screens.get(used).view);
      }
    }

    let count = 0, uniformed = false;
    const group = entry.compute || 64;
    if (raster) {
    } else if (render) {
      const surface = pass.target === 'surface';
      code += 'struct Pixel{px:vec2u,uv:vec2f,layer:u32,level:u32}\n' + FULLSCREEN + (surface ? ENCODE : FINITE)
        + '@fragment fn fragment_(x:Cover_)->@location(0) vec4f{let c=' + name + '(Pixel(vec2u(x.at.xy),x.uv,0u,0u));return ' + (pass.blend ? 'vec4f(encode_(c).rgb,c.a)' : (surface ? 'encode_' : 'finite_') + '(c)') + ';}\n';
    } else if (!entry.compute) {
      uniformed = true;
      code += 'struct Pass_{count:u32,dt:f32}\n';
      bind('var<uniform> pass_:Pass_', { buffer: {} }, () => ({ buffer: uniforms, offset: slot * SLOT, size: 16 }));
      if (target) {
        const buffer = bufferNamed(target);
        count = pass.count ?? buffer.count;
        const element = decls.get(target).storage.type.match(/^array<(.*)>$/)[1];
        if (!pass.inPlace) storage('next_', 'read_write', 'array<' + element + '>', buffer, 1);
        code += '@compute @workgroup_size(64) fn main_(@builtin(global_invocation_id) g:vec3u){let i=g.x;if i>=pass_.count{return;}' + (pass.inPlace ? target : 'next_') + '[i]=' + name + '(' + target + '[i],i,pass_.dt);}\n';
      } else {
        count = pass.count;
        code += '@compute @workgroup_size(64) fn main_(@builtin(global_invocation_id) g:vec3u){if g.x>=pass_.count{return;}' + name + '(g.x);}\n';
      }
      asCount[slot * SLOT / 4] = count;
      stale = true;
    } else count = pass.count;

    const bindLayout = device.createBindGroupLayout({ entries: layout });
    const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [bindLayout] });
    const module = device.createShaderModule({ label: name, code });
    let pipeline;
    try {
      pipeline = raster
        ? await device.createRenderPipelineAsync({ label: name, layout: pipelineLayout, vertex: { module, entryPoint: name }, ...(raster.fragment ? { fragment: { module, entryPoint: raster.fragment, targets: [{ format: formatOf(raster.color) }] } } : {}), depthStencil: { format: formatOf(raster.depth), depthWriteEnabled: true, depthCompare: 'greater' } })
        : render
        ? await device.createRenderPipelineAsync({ label: name, layout: pipelineLayout, vertex: { module, entryPoint: 'vertex_' }, fragment: { module, entryPoint: 'fragment_', targets: [{ format: formatOf(pass.target), ...(pass.blend ? { blend: { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } } : {}) }] } })
        : await device.createComputePipelineAsync({ label: name, layout: pipelineLayout, compute: { module, entryPoint: entry.compute ? name : 'main_' } });
    } catch (error) {
      const info = await module.getCompilationInfo();
      const lines = code.split('\n');
      throw new Error(name + ': ' + (info.messages.filter(m => m.type === 'error').map(m => m.message.split('\n')[0] + ' @' + m.linePos + ' [[' + lines[m.lineNum - 1] + ']]').join('; ') || error.message));
    }

    const cache = new Map();
    const bindGroup = () => {
      let key = 0;
      for (const buffer of swapping) key = key * 2 + buffer.current;
      let found = cache.get(key);
      if (!found) cache.set(key, found = device.createBindGroup({ layout: bindLayout, entries: resources.map((make, binding) => ({ binding, resource: make() })) }));
      return found;
    };
    const every = pass.every?.[tier] ?? 1;
    return { indices, name, render, raster, target, targetName: pass.target, pipeline, bindGroup, cache, slot, uniformed, groups: Math.ceil(count / group), every, blend: pass.blend === true, sim: pass.sim === true, inPlace: pass.inPlace === true, when: pass.when, replaces: pass.replaces, indirect: pass.indirect };
  }

  let built = 0;
  const awaited = new Set(later);
  const steps = new Array(chosen.length);
  const forget = () => { for (const step of steps) step?.cache.clear(); };
  async function compile(late) {
    const due = pass => Boolean(pass.late) === late && !awaited.has(pass.when);
    const total = chosen.filter(due).length;
    await assemble(due, () => { if (!late) progress(++built, total); });
  }
  async function assemble(due, done) {
    const results = await Promise.allSettled(chosen.map(async (pass, slot) => {
      if (!due(pass)) return;
      steps[slot] = await build(pass, slot);
      done?.();
    }));
    const failed = results.filter(r => r.status === 'rejected').map(r => r.reason.message);
    if (failed.length) throw new Error(failed.join('\n'));
  }
  function summon(flag) {
    if (!awaited.delete(flag)) return;
    assemble(pass => pass.when === flag).catch(error => console.error(error));
  }
  const [baked] = await Promise.all([baking, compile(false), uploading]);
  for (const [name, texture] of Object.entries(baked)) {
    images.set(name, texture.createView());
    loadedTextures.push(texture);
  }
  compile(true).catch(error => console.error(error));
  for (const [name, spec] of streamed) upload(name, spec).then(forget).catch(error => console.error(error));

  let size = [0, 0];
  function resize(width, height) {
    if (width === size[0] && height === size[1]) return;
    size = [width, height];
    for (const screen of screens.values()) screen.texture.destroy();
    for (const [name, spec] of Object.entries(screenSpecs)) {
      const factor = spec.scale?.[tier] ?? 1;
      const extent = Array.isArray(spec.size) ? spec.size : [width, height].map(v => Math.max(1, Math.round(v * spec.size * factor)));
      const texture = device.createTexture({ label: name, size: extent, format: spec.format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT });
      screens.set(name, { texture, view: texture.createView() });
    }
    forget();
    device.queue.writeBuffer(camera, 0, new Float32Array([width, height, 0, 0]));
  }

  let frames = 0, ticks = 0;
  const replaced = new Set();
  function frame({ output, outputSize, flags, skip, sim }) {
    const scaled = outputSize[0] !== size[0] || outputSize[1] !== size[1];
    const surface = scaled ? presenter.target(size[0], size[1]) : output;
    replaced.clear();
    for (const step of steps) if (step?.replaces && flags.has(step.when)) replaced.add(step.replaces);
    const due = step => !skip.has(step.name) && !replaced.has(step.name)      && (!step.when || flags.has(step.when))
      && (!step.sim || sim.run)
      && (step.sim ? ticks : frames) % step.every === 0;
    for (const flag of flags) summon(flag);
    const running = steps.filter(step => step && due(step));
    for (const step of running) {
      if (!step.uniformed) continue;
      const at = step.slot * SLOT / 4 + 1, elapsed = Math.fround((step.sim ? sim.dt : sim.frame) * step.every);
      if (asTime[at] !== elapsed) { asTime[at] = elapsed; stale = true; }
    }
    if (stale) device.queue.writeBuffer(uniforms, 0, uniformData);
    stale = false;

    const encoder = device.createCommandEncoder();
    let compute = null;
    const close = () => { compute?.end(); compute = null; };
    for (const step of running) {
      if (step.raster) {
        close();
        const { color, depth, args, offset, draws } = step.raster;
        const pass = encoder.beginRenderPass({
          colorAttachments: color ? [{ view: screens.get(color).view, loadOp: 'clear', storeOp: 'store' }] : [],
          depthStencilAttachment: { view: screens.get(depth).view, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' },
          timestampWrites: timer?.writes(step.name),
        });
        pass.setPipeline(step.pipeline);
        pass.setBindGroup(0, step.bindGroup());
        if (step.indices) pass.setIndexBuffer(step.indices, 'uint32');
        for (let k = 0; k < draws; k++) {
          if (step.indices) pass.drawIndexedIndirect(bufferNamed(args).copies[0], offset + 20 * k);
          else pass.drawIndirect(bufferNamed(args).copies[0], offset + 16 * k);
        }
        pass.end();
        continue;
      }
      if (step.render) {
        close();
        const view = step.targetName === 'surface' ? surface : screens.get(step.targetName).view;
        const pass = encoder.beginRenderPass({ colorAttachments: [{ view, loadOp: step.blend ? 'load' : 'clear', storeOp: 'store' }], timestampWrites: timer?.writes(step.name) });
        pass.setPipeline(step.pipeline);
        pass.setBindGroup(0, step.bindGroup());
        pass.draw(3);
        pass.end();
        continue;
      }
      if (timer) close();
      compute ??= encoder.beginComputePass({ timestampWrites: timer?.writes(step.name) });
      compute.setPipeline(step.pipeline);
      compute.setBindGroup(0, step.bindGroup());
      if (step.indirect) compute.dispatchWorkgroupsIndirect(bufferNamed(step.indirect[0]).copies[0], step.indirect[1]);
      else compute.dispatchWorkgroups(step.groups);
      if (step.target && !step.inPlace) buffers.get(step.target).current ^= 1;
    }
    close();
    if (scaled) presenter.draw(encoder, output, timer?.writes('upscale'));
    const collect = timer?.resolve(encoder);
    device.queue.submit([encoder.finish()]);
    collect?.();
    frames++;
    if (sim.run) ticks++;
  }

  function write(name, byteOffset, bytes) {
    for (const copy of bufferNamed(name).copies) device.queue.writeBuffer(copy, byteOffset, bytes);
  }

  async function read(name, byteLength) {
    const entry = bufferNamed(name);
    const length = Math.ceil(byteLength / 4) * 4;
    let staging = entry.staging;
    entry.staging = null;
    if (!staging || staging.size < length) {
      staging?.destroy();
      staging = device.createBuffer({ size: length, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    }
    const encoder = device.createCommandEncoder();
    encoder.copyBufferToBuffer(entry.copies[entry.current], 0, staging, 0, length);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ, 0, length);
    const bytes = staging.getMappedRange(0, length).slice(0, byteLength);
    staging.unmap();
    entry.staging = staging;
    return bytes;
  }

  const bytesPerTexel = { rgba32float: 16, r16float: 2, rg16float: 4, rgba16float: 8, rg8unorm: 2, rgba8unorm: 4, 'rgba8unorm-srgb': 4, r32uint: 4, depth32float: 4, r8unorm: 1 };
  function memory() {
    let bytes = 0;
    for (const entry of buffers.values()) bytes += entry.size * entry.copies.length;
    for (const [name, spec] of Object.entries(screenSpecs)) {
      const screen = screens.get(name);
      if (screen) bytes += screen.texture.width * screen.texture.height * bytesPerTexel[spec.format];
    }
    for (const texture of loadedTextures) {
      const astc = texture.format.match(/^astc-(\d+)x(\d+)/);
      const block = astc ? 16 / (astc[1] * astc[2]) : texture.format.startsWith('bc') ? 1 : bytesPerTexel[texture.format];
      bytes += texture.width * texture.height * texture.depthOrArrayLayers * block * (texture.mipLevelCount > 1 ? 4 / 3 : 1);
    }
    return Math.round(bytes);
  }

  const armed = () => chosen.every((pass, slot) => !STRIKE_FLAGS.includes(pass.when) || Boolean(steps[slot]));
  return { frame, resize, write, read, memory, armed, features: [...device.features], timings: () => timer?.timings() ?? new Map() };
}

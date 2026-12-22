import { createDevice, createMachine } from './gpu.js';
import { cachedFetch } from './cache.js';

export const asset = async path => {
  const response = await cachedFetch(new URL('../game/' + path, import.meta.url));
  if (!response.ok) throw new Error(path + ' answered ' + response.status);
  return response;
};

export async function createRenderer({ canvas, modules, passes, timed, tier, small, eager, generated, progress, lost, looks }) {
  const device = await createDevice({ timed });
  device.lost.then(info => lost(info.message));
  const format = navigator.gpu.getPreferredCanvasFormat();
  const context = canvas.getContext('webgpu');
  context.configure({ device, format, alphaMode: 'opaque' });
  const machine = await createMachine(device, { modules, passes, canvasFormat: format, asset, timed, tier, small, eager, generated, progress, looks });
  return {
    ...machine,
    busy: () => false,
    settled: () => device.queue.onSubmittedWorkDone(),
    render({ size, outputSize, flags, skip, sim }) {
      if (canvas.width !== outputSize[0] || canvas.height !== outputSize[1]) [canvas.width, canvas.height] = outputSize;
      machine.resize(...size);
      machine.frame({ output: context.getCurrentTexture().createView(), outputSize, flags, skip, sim });
    },
  };
}

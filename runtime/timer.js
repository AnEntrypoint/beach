const CAPACITY = 256, FORGET_AFTER = 30;

export function createTimer(device) {
  const smoothed = new Map(), seen = new Map();
  if (!device.features.has('timestamp-query')) return { writes: () => undefined, resolve: () => () => {}, timings: () => smoothed };
  const queries = device.createQuerySet({ type: 'timestamp', count: CAPACITY * 2 });
  const resolved = device.createBuffer({ size: CAPACITY * 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
  const staging = device.createBuffer({ size: CAPACITY * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  let names = [], busy = false, round = 0;
  return {
    writes(name) {
      if (busy || names.length === CAPACITY) return undefined;
      const index = names.push(name) - 1;
      return { querySet: queries, beginningOfPassWriteIndex: index * 2, endOfPassWriteIndex: index * 2 + 1 };
    },
    resolve(encoder) {
      if (busy || !names.length) return () => {};
      const measured = names;
      names = [];
      busy = true;
      encoder.resolveQuerySet(queries, 0, measured.length * 2, resolved, 0);
      encoder.copyBufferToBuffer(resolved, 0, staging, 0, measured.length * 16);
      return () => staging.mapAsync(GPUMapMode.READ).then(() => {
        const ticks = new BigInt64Array(staging.getMappedRange());
        measured.forEach((name, i) => {
          const ms = Number(ticks[i * 2 + 1] - ticks[i * 2]) / 1e6;
          smoothed.set(name, (smoothed.get(name) ?? ms) * 0.8 + ms * 0.2);
        });
        round++;
        measured.forEach(name => seen.set(name, round));
        for (const [name, last] of seen) {
          if (round - last > FORGET_AFTER) {
            seen.delete(name);
            smoothed.delete(name);
          }
        }
        staging.unmap();
        busy = false;
      });
    },
    timings: () => smoothed,
  };
}

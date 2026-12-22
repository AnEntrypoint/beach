const IN_FLIGHT = 2;

export async function connectWorker(canvas) {
  if (!canvas.transferControlToOffscreen) return null;
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const capable = await new Promise(resolve => {
    worker.onmessage = ({ data }) => resolve(data.capable);
    worker.onerror = () => resolve(false);
  });
  if (!capable) {
    worker.terminate();
    return null;
  }
  return ({ canvas: _, modules, progress, lost, ...config }) => new Promise((resolve, reject) => {
    const reads = new Map();
    let pending = 0, lastRead = 0, timings = new Map(), memory = 0, armed = false, settle = () => {};
    const machine = {
      busy: () => pending >= IN_FLIGHT,
      render(frame) {
        pending++;
        worker.postMessage({ type: 'render', frame });
      },
      write: (name, offset, bytes) => worker.postMessage({ type: 'write', name, offset, bytes }, [bytes]),
      read: (name, length) => new Promise(done => {
        reads.set(++lastRead, done);
        worker.postMessage({ type: 'read', id: lastRead, name, length });
      }),
      settled: () => new Promise(done => {
        settle = done;
        worker.postMessage({ type: 'settle' });
      }),
      timings: () => timings,
      armed: () => armed,
      memory: () => memory,
    };
    const events = {
      progress: data => progress(data.done, data.total),
      lost: data => lost(data.message),
      ready: data => resolve({ ...machine, features: data.features }),
      drawn: data => {
        pending--;
        timings = data.timings ?? timings;
        armed = data.armed;
      },
      read: data => {
        reads.get(data.id)(data.bytes);
        reads.delete(data.id);
      },
      settled: data => {
        timings = data.timings;
        memory = data.memory;
        settle();
      },
      failed: data => {
        reject(new Error(data.message));
        console.error(data.message);
      },
    };
    worker.onmessage = ({ data }) => events[data.type](data);
    const offscreen = canvas.transferControlToOffscreen();
    worker.postMessage({ type: 'create', ...config, canvas: offscreen }, [offscreen]);
  });
}

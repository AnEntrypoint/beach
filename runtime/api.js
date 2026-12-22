export function gpuApi(modules, machine) {
  const specs = Object.assign({}, ...modules.map(m => m.buffers));
  const names = new Map(Object.entries(specs).filter(([, spec]) => typeof spec !== 'function').map(([name, array]) => [array, name]));
  const find = array => {
    const name = names.get(array);
    if (!name) throw new Error('array is not one of the buffers');
    return name;
  };
  return {
    writeBuffer(array, offset = 0, length = array.length - offset) {
      const start = array.byteOffset + offset * array.BYTES_PER_ELEMENT;
      machine.write(find(array), offset * array.BYTES_PER_ELEMENT, array.buffer.slice(start, start + length * array.BYTES_PER_ELEMENT));
    },
    async readBuffer(array) {
      new Uint8Array(array.buffer, array.byteOffset, array.byteLength).set(new Uint8Array(await machine.read(find(array), array.byteLength)));
      return array;
    },
    features: new Set(machine.features),
  };
}

export const context = globalThis.AudioContext ? new AudioContext() : null;
export const output = context?.destination;

const wake = () => { if (context.state === 'suspended') context.resume(); };
if (context) for (const type of ['pointerdown', 'keydown', 'touchend']) addEventListener(type, wake, { capture: true });

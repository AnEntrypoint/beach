export const context = new AudioContext();
export const output = context.destination;

const wake = () => { if (context.state === 'suspended') context.resume(); };
for (const type of ['pointerdown', 'keydown', 'touchend']) addEventListener(type, wake, { capture: true });

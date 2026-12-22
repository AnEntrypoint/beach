const BACKGROUND_FPS = 30;

export function createPacer(cap) {
  let drawn = 0;
  return now => {
    const limit = document.hasFocus() ? cap : Math.min(cap || BACKGROUND_FPS, BACKGROUND_FPS);
    if (limit && now - drawn < 1000 / limit - 2) return false;
    drawn = now;
    return true;
  };
}

export function createSimClock(rate) {
  let pending = 0;
  return (dt, urgent) => {
    pending = Math.min(0.1, pending + dt);
    const run = urgent || pending >= 1 / rate - 0.001;
    const tick = { run, dt: pending, frame: dt };
    if (run) pending = 0;
    return tick;
  };
}

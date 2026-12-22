const SENSITIVITY = 0.0025;

export const pointer = { x: 0, y: 0, dx: 0, dy: 0, down: false, buttons: 0, touch: matchMedia('(pointer: coarse)').matches };
export const pointers = [pointer];
export const view = { width: 1, height: 1 };

const held = new Set(), fresh = new Set(), gone = new Set(), boxes = new Set();
const fingers = new Map();
let look = null, stickFinger = null;
const thumb = { right: 0, forward: 0 };

export function createControls(schema, starts) {
  const controls = {};
  for (const [name, kind] of Object.entries(schema)) {
    if (kind === 'button') controls[name] = { held: false, pressed: false, released: false, time: 0 };
    if (kind === 'stick') controls[name] = { right: 0, forward: 0 };
    if (kind === 'aim') controls[name] = look = { turn: 0, tilt: 0, locked: false };
  }
  const bound = Object.entries(starts).map(([name, keys]) => [name, schema[name], [keys].flat()]);
  const captured = new Set(bound.flatMap(([, , keys]) => keys));

  addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || !captured.has(event.code)) return;
    event.preventDefault();
    if (!held.has(event.code)) fresh.add(event.code);
    held.add(event.code);
  });
  addEventListener('keyup', event => { if (held.delete(event.code)) gone.add(event.code); });
  addEventListener('blur', () => { held.clear(); thumb.right = thumb.forward = 0; });

  return {
    controls,
    update(dt) {
      const pad = [...navigator.getGamepads()].find(Boolean);
      for (const [name, kind, keys] of bound) {
        const control = controls[name];
        if (kind === 'button') {
          control.pressed = keys.some(k => fresh.has(k));
          control.released = keys.some(k => gone.has(k));
          control.held = control.pressed || keys.some(k => held.has(k));
          control.time = control.held ? control.time + dt : 0;
        } else if (kind === 'stick') {
          const [left, right, back, forward] = keys.map(k => held.has(k) || fresh.has(k) ? 1 : 0);
          const axis = i => pad && Math.abs(pad.axes[i]) > 0.15 ? pad.axes[i] : 0;
          control.right = Math.max(-1, Math.min(1, right - left + thumb.right + axis(0)));
          control.forward = Math.max(-1, Math.min(1, forward - back + thumb.forward - axis(1)));
        }
      }
      if (pad && look) {
        const axis = i => Math.abs(pad.axes[i] ?? 0) > 0.15 ? pad.axes[i] : 0;
        look.turn -= axis(2) * dt * 2.4;
        look.tilt -= axis(3) * dt * 1.8;
      }
    },
    settle() {
      fresh.clear();
      gone.clear();
      pointer.dx = pointer.dy = 0;
      for (const p of pointers) if (p) p.dx = p.dy = 0;
      for (const box of boxes) box.press.pressed = box.press.released = false;
    },
  };
}

function aim(dx, dy) {
  if (!look) return;
  look.turn -= dx * SENSITIVITY;
  look.tilt = Math.max(-1.558, Math.min(1.558, look.tilt - dy * SENSITIVITY));
}

export function watchPointer(surface) {
  const place = (p, event) => {
    const rect = surface.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    p.dx += x - p.x;
    p.dy += y - p.y;
    p.x = x;
    p.y = y;
  };
  surface.addEventListener('contextmenu', event => event.preventDefault());
  surface.addEventListener('pointerdown', event => {
    if (document.pointerLockElement !== surface) surface.setPointerCapture(event.pointerId);
    const touch = event.pointerType === 'touch';
    if (touch) pointer.touch = true;
    if (!touch && look?.locked && document.pointerLockElement !== surface) surface.requestPointerLock()?.catch?.(() => {});
    let slot = 0;
    const taken = new Set(fingers.values());
    while (taken.has(slot)) slot++;
    fingers.set(event.pointerId, slot);
    const p = pointers[slot] ??= { x: 0, y: 0, dx: 0, dy: 0 };
    place(p, event);
    p.dx = p.dy = 0;
    p.down = true;
    p.buttons = event.buttons;
  });
  surface.addEventListener('pointermove', event => {
    if (document.pointerLockElement === surface) {
      aim(event.movementX, event.movementY);
      return;
    }
    const slot = fingers.get(event.pointerId);
    const p = slot === undefined ? pointer : pointers[slot];
    place(p, event);
    if (slot !== undefined) {
      p.buttons = event.buttons;
      if (look && slot === 0 && (pointer.touch || (look.locked && event.buttons))) aim(event.movementX, event.movementY);
    }
  });
  const lift = event => {
    const slot = fingers.get(event.pointerId);
    if (slot === undefined) return;
    fingers.delete(event.pointerId);
    pointers[slot].down = false;
    pointers[slot].buttons = 0;
  };
  surface.addEventListener('pointerup', lift);
  surface.addEventListener('pointercancel', lift);
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === surface) {
      pointer.x = view.width / 2;
      pointer.y = view.height / 2;
    }
  });
}

export function releaseLockWhenFree() {
  if (look && !look.locked && document.pointerLockElement) document.exitPointerLock();
}

export function thumbStick(element) {
  const knob = element.firstElementChild;
  const steer = event => {
    const rect = element.getBoundingClientRect();
    const radius = rect.width / 2;
    let x = (event.clientX - rect.left - radius) / radius, y = (event.clientY - rect.top - radius) / radius;
    const length = Math.max(1, Math.hypot(x, y));
    x /= length;
    y /= length;
    thumb.right = x;
    thumb.forward = -y;
    knob.style.transform = 'translate(' + x * radius * 0.6 + 'px,' + y * radius * 0.6 + 'px)';
  };
  const rest = event => {
    if (event.pointerId !== stickFinger) return;
    stickFinger = null;
    thumb.right = thumb.forward = 0;
    knob.style.transform = '';
  };
  element.addEventListener('pointerdown', event => {
    stickFinger = event.pointerId;
    element.setPointerCapture(event.pointerId);
    steer(event);
  });
  element.addEventListener('pointermove', event => { if (event.pointerId === stickFinger) steer(event); });
  element.addEventListener('pointerup', rest);
  element.addEventListener('pointercancel', rest);
}

export function createBoxes(layer) {
  const sheet = document.head.appendChild(document.createElement('style'));
  let serial = 0;
  return {
    spawn(spec) {
      if (!spec.press && !spec.style) return { ...spec };
      const element = document.createElement('button');
      const id = 'box' + ++serial;
      element.id = id;
      element.type = 'button';
      element.textContent = spec.text ?? '';
      const rule = sheet.sheet.cssRules.length;
      sheet.sheet.insertRule('#' + id + '{}', rule);
      let style = '';
      const box = {
        element,
        press: { pressed: false, held: false, released: false },
        get style() { return style; },
        set style(value) {
          if (value === style) return;
          style = value;
          const index = [...sheet.sheet.cssRules].findIndex(r => r.selectorText === '#' + id);
          sheet.sheet.deleteRule(index);
          sheet.sheet.insertRule('#' + id + '{' + value + '}', index);
        },
      };
      box.style = spec.style ?? '';
      const down = () => { box.press.pressed = box.press.held = true; };
      const up = () => { if (box.press.held) box.press.released = true; box.press.held = false; };
      element.addEventListener('pointerdown', event => { event.preventDefault(); down(); });
      element.addEventListener('pointerup', up);
      element.addEventListener('pointercancel', up);
      element.addEventListener('pointerleave', up);
      element.addEventListener('click', event => { if (event.detail === 0) box.press.pressed = true; });
      boxes.add(box);
      layer.appendChild(element);
      return box;
    },
    destroy(box) {
      boxes.delete(box);
      box.element?.remove();
    },
  };
}

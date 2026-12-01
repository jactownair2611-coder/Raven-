export class Input {
  constructor(domElement) {
    this.dom = domElement;
    this.keys = Object.create(null);
    this.pressed = Object.create(null);
    this.mouse = { left: false, right: false, dx: 0, dy: 0, wheel: 0 };
    this.locked = false;
    this.enabled = true;
    this.listeners = { key: [], mouse: [], lock: [] };

    window.addEventListener('keydown', (e) => {
      if (e.repeat) { e.preventDefault(); return; }
      this.keys[e.code] = true;
      this.pressed[e.code] = true;
      for (const fn of this.listeners.key) fn(e.code, e);
      if (['Tab', 'Space', 'KeyQ', 'KeyE'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = Object.create(null); this.mouse.left = this.mouse.right = false; });

    window.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      if (e.button === 0) this.mouse.left = true;
      if (e.button === 2) this.mouse.right = true;
      for (const fn of this.listeners.mouse) fn('down', e.button);
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 2) this.mouse.right = false;
      for (const fn of this.listeners.mouse) fn('up', e.button);
    });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouse.dx += e.movementX || 0;
      this.mouse.dy += e.movementY || 0;
    });
    window.addEventListener('wheel', (e) => {
      if (!this.locked) return;
      this.mouse.wheel += Math.sign(e.deltaY);
    }, { passive: true });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.dom;
      for (const fn of this.listeners.lock) fn(this.locked);
    });
  }

  on(type, fn) { this.listeners[type].push(fn); }
  lock() {
    if (this.locked) return;
    try {
      const r = this.dom.requestPointerLock?.();
      if (r && typeof r.catch === 'function') r.catch(() => {});
    } catch (e) { /* pointer lock unavailable (e.g. headless) */ }
  }
  unlock() { if (this.locked) document.exitPointerLock?.(); }
  down(code) { return !!this.keys[code]; }
  wasPressed(code) { return !!this.pressed[code]; }
  endFrame() {
    this.pressed = Object.create(null);
    this.mouse.dx = 0;
    this.mouse.dy = 0;
    this.mouse.wheel = 0;
  }
  consumeWheel() { const w = this.mouse.wheel; this.mouse.wheel = 0; return w; }
}

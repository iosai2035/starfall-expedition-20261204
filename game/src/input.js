// Keyboard and mouse for the expedition. The game reads a plain input snapshot
// each step: a thrust direction, brake, scan, and the edge-triggered keys the
// state machine consumes (Enter, pause, chart, mute).

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  Space: 'brake',
  KeyE: 'scan',
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let click = null;

  const onKeyDown = (event) => {
    if (event.repeat) return;
    pressed.add(event.code);
    held.add(event.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  };
  const onKeyUp = (event) => held.delete(event.code);
  const onBlur = () => held.clear();
  const onMouseDown = (event) => {
    const rect = canvas.getBoundingClientRect();
    click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const onTouchStart = (event) => {
    const rect = canvas.getBoundingClientRect();
    const touch = event.touches[0];
    if (touch) click = { x: touch.clientX - rect.left, y: touch.clientY - rect.top };
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('touchstart', onTouchStart, { passive: true });

  return {
    /** The thrust direction and held actions for this step. */
    snapshot() {
      let tx = 0;
      let ty = 0;
      if (held.has('KeyA') || held.has('ArrowLeft')) tx -= 1;
      if (held.has('KeyD') || held.has('ArrowRight')) tx += 1;
      if (held.has('KeyW') || held.has('ArrowUp')) ty -= 1;
      if (held.has('KeyS') || held.has('ArrowDown')) ty += 1;
      const len = Math.hypot(tx, ty);
      if (len > 0) {
        tx /= len;
        ty /= len;
      }
      return {
        tx, ty,
        brake: held.has('Space'),
        scan: held.has('KeyE'),
      };
    },
    /** True once for a key pressed since the last call, then cleared. */
    wasPressed(code) {
      const hit = pressed.has(code);
      pressed.delete(code);
      return hit;
    },
    /** The last mouse click in canvas pixels, or null; consumed on read. */
    takeClick() {
      const c = click;
      click = null;
      return c;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('mousedown', onMouseDown);
      canvas.removeEventListener('touchstart', onTouchStart);
    },
  };
}

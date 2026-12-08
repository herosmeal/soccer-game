// Keyboard and mouse input. The game reads a snapshot each step: a move vector,
// whether the pass / shoot / sprint buttons are held, and one-shot actions
// (confirm, pause, mute) that the loop consumes.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const MOVE_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, inside: false };
  let actions = 0;
  let passQueued = false;
  let shootQueued = false;

  function press(code) {
    if (code === 'Space' || code === 'Enter') {
      actions |= ACTION_CONFIRM;
      if (code === 'Space') passQueued = true;
    }
    if (code === 'KeyP' || code === 'Escape') actions |= ACTION_PAUSE;
    if (code === 'KeyM') actions |= ACTION_MUTE;
    if (code === 'KeyK' || code === 'KeyX') shootQueued = true;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    press(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    mouse.inside = true;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) passQueued = true;
    if (event.button === 2) shootQueued = true;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('click', () => { actions |= ACTION_CONFIRM; });

  /** The held movement vector, normalised, plus held sprint. */
  function move() {
    let x = 0;
    let y = 0;
    for (const code of keys) {
      const dir = MOVE_KEYS[code];
      if (dir) {
        x += dir[0];
        y += dir[1];
      }
    }
    const len = Math.hypot(x, y);
    if (len > 0) {
      x /= len;
      y /= len;
    }
    return { x, y, sprint: keys.has('ShiftLeft') || keys.has('ShiftRight') };
  }

  return {
    mouse,
    move,
    /** One-shot actions since the last call; cleared by reading. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Whether pass / shoot was pressed since the last call; cleared by reading. */
    takeTriggers() {
      const taken = { pass: passQueued, shoot: shootQueued };
      passQueued = false;
      shootQueued = false;
      return taken;
    },
  };
}

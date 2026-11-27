// Keyboard and mouse, one shape: the loop reads held keys and the pointer
// every frame, and one-shot presses (start, pause) are queued as flags so a
// press between two frames is never lost and never counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const PITCH_UP = new Set(['ArrowUp', 'KeyI']);
const PITCH_DOWN = new Set(['ArrowDown', 'KeyK']);
const BANK_LEFT = new Set(['ArrowLeft', 'KeyA', 'KeyJ']);
const BANK_RIGHT = new Set(['ArrowRight', 'KeyD', 'KeyL']);
const THROTTLE_UP = new Set(['KeyW']);
const THROTTLE_DOWN = new Set(['KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let wheelDelta = 0;
  // Pointer steering: null until the mouse moves over the canvas.
  let pointer = null;
  let pointerDown = false;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (MUTE.has(event.code)) actions |= ACTION_MUTE;
    if (
      PITCH_UP.has(event.code) || PITCH_DOWN.has(event.code) ||
      BANK_LEFT.has(event.code) || BANK_RIGHT.has(event.code) ||
      THROTTLE_UP.has(event.code) || THROTTLE_DOWN.has(event.code) ||
      CONFIRM.has(event.code) || PAUSE.has(event.code) || MUTE.has(event.code)
    ) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer = {
      x: (event.clientX - rect.left) / rect.width - 0.5, // -0.5 .. 0.5
      y: (event.clientY - rect.top) / rect.height - 0.5,
    };
  });
  canvas.addEventListener('pointerdown', (event) => {
    pointerDown = true;
    if (event.button === 0) actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointerup', () => {
    pointerDown = false;
  });
  canvas.addEventListener('wheel', (event) => {
    wheelDelta += event.deltaY < 0 ? 1 : -1;
    event.preventDefault();
  }, { passive: false });

  function has(set) {
    for (const code of set) if (keys.has(code)) return true;
    return false;
  }

  return {
    /**
     * The stick this frame: pitch and bank in -1..1, throttleDelta in -1..1,
     * brake while Space is held in flight. Mouse steering blends in when the
     * pointer has moved and no arrow key is steering that axis.
     */
    controls() {
      let pitch = (has(PITCH_UP) ? 1 : 0) - (has(PITCH_DOWN) ? 1 : 0);
      let bank = (has(BANK_RIGHT) ? 1 : 0) - (has(BANK_LEFT) ? 1 : 0);
      if (pointer !== null) {
        if (bank === 0) bank = Math.max(-1, Math.min(1, pointer.x * 2.4));
        if (pitch === 0) pitch = Math.max(-1, Math.min(1, -pointer.y * 2.2));
      }
      const throttleDelta = (has(THROTTLE_UP) ? 1 : 0) - (has(THROTTLE_DOWN) ? 1 : 0) + wheelDelta;
      wheelDelta = 0;
      return { pitch, bank, throttleDelta, brake: pointerDown && keys.has('Space') };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

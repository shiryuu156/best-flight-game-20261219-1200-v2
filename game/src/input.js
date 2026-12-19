// Keyboard and mouse input. Keys are read every frame; dragging the mouse
// steers the jet the same way the arrow keys do.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';
export const ACTION_MUTE = 'mute';

const KEYMAP = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ShiftLeft: 'throttleUp',
  ShiftRight: 'throttleUp',
  KeyE: 'throttleUp',
  ControlLeft: 'throttleDown',
  KeyQ: 'throttleDown',
};

export function createInput(canvas) {
  const held = {
    left: false,
    right: false,
    up: false,
    down: false,
    throttleUp: false,
    throttleDown: false,
  };
  const pressed = new Set();
  let mouseSteer = { x: 0, y: 0 };
  let dragging = false;
  let lastMouse = null;

  function onKeyDown(event) {
    const action = KEYMAP[event.code];
    if (action) {
      held[action] = true;
      event.preventDefault();
    }
    if (event.code === 'Enter' || event.code === 'Space') {
      pressed.add(ACTION_CONFIRM);
      event.preventDefault();
    }
    if (event.code === 'KeyP' || event.code === 'Escape') pressed.add(ACTION_PAUSE);
    if (event.code === 'KeyR') pressed.add(ACTION_RESTART);
    if (event.code === 'KeyM') pressed.add(ACTION_MUTE);
  }

  function onKeyUp(event) {
    const action = KEYMAP[event.code];
    if (action) held[action] = false;
  }

  function onMouseDown(event) {
    dragging = true;
    lastMouse = { x: event.clientX, y: event.clientY };
  }

  function onMouseMove(event) {
    if (!dragging || !lastMouse) return;
    const dx = event.clientX - lastMouse.x;
    const dy = event.clientY - lastMouse.y;
    lastMouse = { x: event.clientX, y: event.clientY };
    mouseSteer.x = Math.max(-1, Math.min(1, mouseSteer.x + dx * 0.012));
    mouseSteer.y = Math.max(-1, Math.min(1, mouseSteer.y + dy * 0.012));
  }

  function onMouseUp() {
    dragging = false;
    mouseSteer = { x: 0, y: 0 };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);

  return {
    /** Held-key state, merged with the current mouse drag. */
    read() {
      return {
        left: held.left || mouseSteer.x < -0.25,
        right: held.right || mouseSteer.x > 0.25,
        up: held.up || mouseSteer.y < -0.25,
        down: held.down || mouseSteer.y > 0.25,
        throttleUp: held.throttleUp,
        throttleDown: held.throttleDown,
      };
    },
    /** True once for each key press since the last call. */
    takePressed(action) {
      if (pressed.has(action)) {
        pressed.delete(action);
        return true;
      }
      return false;
    },
  };
}

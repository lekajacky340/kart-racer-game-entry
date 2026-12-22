// EMBERFALL GP — KART EDITION: keyboard and mouse state. The race reads
// this, never the DOM directly, so the same inputs drive a real player, an
// autopilot and a headless test.
export const ACTION_BOOST = 'boost';
export const ACTION_ITEM = 'item';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';
export const ACTION_MUTE = 'mute';
export const ACTION_CONFIRM = 'confirm';

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: ACTION_BOOST, ShiftRight: ACTION_BOOST,
  Space: ACTION_ITEM, KeyX: ACTION_ITEM,
  KeyP: ACTION_PAUSE, Escape: ACTION_PAUSE,
  KeyR: ACTION_RESTART,
  KeyM: ACTION_MUTE,
  Enter: ACTION_CONFIRM,
};

// Fresh input state: held keys plus one-frame edge presses.
export function createInput() {
  return {
    up: false, down: false, left: false, right: false,
    boost: false, item: false, pause: false, restart: false, mute: false, confirm: false,
    _pressed: new Set(),
  };
}

// Steering/throttle read: -1..1 steer, 0..1 throttle, 0..1 brake.
export function readDrive(input) {
  const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const throttle = input.up ? 1 : 0;
  const brake = input.down ? 1 : 0;
  return { steer, throttle, brake, boost: input.boost };
}

// True once for the frame the key went down; call after the frame is read.
export function pressed(input, action) {
  return input._pressed.has(action);
}

export function clearPressed(input) {
  input._pressed.clear();
}

// Wire a canvas/window to the state. Returns a detach function.
export function attachInput(target, input, onEvent) {
  function down(e) {
    const action = KEYMAP[e.code];
    if (!action) return;
    if (action === 'up' || action === 'down' || action === 'left' || action === 'right') {
      if (!input[action]) input._pressed.add(action);
      input[action] = true;
    } else {
      if (!input[action]) input._pressed.add(action);
      input[action] = true;
    }
    if (onEvent) onEvent(action, true);
    if (action === ACTION_ITEM || e.code === 'Space') e.preventDefault();
  }
  function up(e) {
    const action = KEYMAP[e.code];
    if (!action) return;
    input[action] = false;
    if (onEvent) onEvent(action, false);
  }
  target.addEventListener('keydown', down);
  target.addEventListener('keyup', up);
  return () => {
    target.removeEventListener('keydown', down);
    target.removeEventListener('keyup', up);
  };
}

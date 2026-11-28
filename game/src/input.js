// Keyboard and pointer input. Held keys give a steering state each frame; one-shot presses
// (jump, start, pause, mute) are queued as bit flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice. Pointer down means jump on the
// title and play screens, and confirm on the panels; a pointer held on the lower half of the
// screen ducks, on the upper half it jumps.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_JUMP = 4;
export const ACTION_MUTE = 8;

const JUMP = new Set(['Space', 'ArrowUp', 'KeyW']);
const DUCK = new Set(['ArrowDown', 'KeyS']);
const SPRINT = new Set(['ArrowRight', 'KeyD']);
const SLOW = new Set(['ArrowLeft', 'KeyA']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(target) {
  let duck = false;
  let sprint = false;
  let slow = false;
  let jumpHeld = false;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (JUMP.has(event.code)) {
      jumpHeld = true;
      if (!event.repeat) actions |= ACTION_JUMP | ACTION_CONFIRM;
    } else if (DUCK.has(event.code)) duck = true;
    else if (SPRINT.has(event.code)) sprint = true;
    else if (SLOW.has(event.code)) slow = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (JUMP.has(event.code)) jumpHeld = false;
    else if (DUCK.has(event.code)) duck = false;
    else if (SPRINT.has(event.code)) sprint = false;
    else if (SLOW.has(event.code)) slow = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    duck = false;
    sprint = false;
    slow = false;
    jumpHeld = false;
  });

  // Mouse / touch: tap to jump or confirm; hold low on the screen to duck.
  let pointerDuck = false;
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    const low = event.clientY - rect.top > rect.height * 0.62;
    if (low) {
      pointerDuck = true;
    } else {
      actions |= ACTION_JUMP | ACTION_CONFIRM;
    }
  });
  window.addEventListener('pointerup', () => {
    pointerDuck = false;
  });
  window.addEventListener('pointercancel', () => {
    pointerDuck = false;
  });

  return {
    /** Whether the duck/hide key (or a low pointer hold) is down right now. */
    ducking() {
      return duck || pointerDuck;
    },
    /** Whether the sprint key is down right now. */
    sprinting() {
      return sprint;
    },
    /** Whether the slow-down key is down right now. */
    slowing() {
      return slow;
    },
    /** Whether the jump key is still held (for variable jump height). */
    jumpHeld() {
      return jumpHeld;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

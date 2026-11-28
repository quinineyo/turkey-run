// The screenshot scenes behind ?shot=start|play|kitchen|end. Each one plays the real rules
// forward from a fresh world (or from the kitchen, for the kitchen scene) for a fixed number
// of steps, steered by a simple autopilot — jump the obstacle ahead, duck into a haystack
// when the farmer is close, sprint when he is gaining — so the frame is what a real game
// looks like and the same seed always gives the same frame. The end scene's pilot is lazy:
// it never jumps, so the farmer catches Pip, as a hurried player is caught.
import { KIND_KNIFE, STEP } from './config.js';
import { EVENT_OVER, FARMER_CHASE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 26;
const KITCHEN_SECONDS = 14;
const END_LIMIT_SECONDS = 600;

/** How far ahead, in seconds of travel, the pilot starts its jump: the turkey should be
 * near the top of its arc while crossing the obstacle, so the distance scales with speed. */
const JUMP_LEAD_SECONDS = 0.45;

function nearestObstacleAhead(state) {
  const turkey = state.turkey;
  let nearest = null;
  for (let index = 0; index < state.obstacles.length; index += 1) {
    const item = state.obstacles[index];
    if (!item.active) continue;
    const ahead = item.x + item.width - turkey.x;
    if (ahead <= 0) continue;
    if (nearest === null || item.x < nearest.x) nearest = item;
  }
  return nearest;
}

function hideAhead(state) {
  const turkey = state.turkey;
  for (let index = 0; index < state.hides.length; index += 1) {
    const hide = state.hides[index];
    if (!hide.active) continue;
    if (hide.x < turkey.x + turkey.width && hide.x + hide.width > turkey.x) return hide;
  }
  return null;
}

/**
 * Steer one step. `skill` is how far ahead the pilot looks: the play and kitchen pilots
 * look well ahead and keep Pip alive; the end pilot looks nowhere and never jumps. A jump,
 * once started, is held until Pip lands: a half jump does not clear the oven.
 */
function createPilot() {
  let jumping = false;
  return function autopilot(state, skill) {
    const turkey = state.turkey;
    const farmer = state.farmer;
    const controls = { jumpPressed: false, jumpHeld: false, duck: false, sprint: false, slow: false };
    if (turkey.onGround) jumping = false;
    if (skill <= 0) return controls;

    // Hide when a haystack is under Pip and the farmer is breathing down his neck.
    const hide = hideAhead(state);
    if (hide && farmer.state === FARMER_CHASE && farmer.gap < 150 && turkey.onGround) {
      controls.duck = true;
      return controls;
    }
    if (turkey.hidden) {
      controls.duck = true;
      return controls;
    }

    // Jump the trouble ahead: start about half a second of travel before it, so Pip is
    // near the top of the arc while crossing — and keep holding the jump while airborne
    // over a tall obstacle like the oven, which needs the full jump to clear.
    const obstacle = nearestObstacleAhead(state);
    if (jumping) {
      controls.jumpHeld = true;
    } else if (obstacle) {
      const distance = obstacle.x - (turkey.x + turkey.width);
      if (distance < state.speed * JUMP_LEAD_SECONDS + 20 && turkey.onGround) {
        controls.jumpPressed = true;
        controls.jumpHeld = true;
        jumping = true;
      }
    }
    // A knife dropping from the sky lands ahead of Pip: be in the air when it sticks.
    for (let index = 0; index < state.obstacles.length; index += 1) {
      const item = state.obstacles[index];
      if (!item.active || item.kind !== KIND_KNIFE || item.stuck) continue;
      const distance = item.x - (turkey.x + turkey.width);
      if (distance > 0 && distance < 170 * skill && turkey.onGround) {
        controls.jumpPressed = true;
        controls.jumpHeld = true;
        jumping = true;
      }
    }
    // Sprint while the farmer is gaining and the way ahead is clear.
    if (farmer.gap < 190 && !obstacle) controls.sprint = true;
    return controls;
  };
}

/**
 * Set `world` to the named scene (start, play, kitchen or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  if (name !== 'play' && name !== 'kitchen' && name !== 'end') {
    world.reset();
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { jumpPressed: false, jumpHeld: false, duck: false, sprint: false, slow: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'kitchen') world.jumpToDistance(1050);
  else world.reset();
  const seconds = name === 'kitchen' ? KITCHEN_SECONDS : name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const skill = name === 'end' ? 0 : 1;
  const autopilot = createPilot();
  let over = false;
  let steps = 0;
  const maxSteps = (name === 'play' ? PLAY_SECONDS + 14 : seconds) / STEP;
  for (; steps < maxSteps; steps += 1) {
    const controls = autopilot(world.state, skill);
    if (world.step(STEP, controls, false) & EVENT_OVER) {
      over = true;
      break;
    }
    if (world.state.escaped) break;
    // The play scene ends on a lively frame: Pip properly mid-jump over something, the
    // farmer right behind him — but only after the minimum run, so the HUD has real numbers.
    // The check runs on the state that will be drawn, after the step.
    if (name === 'play' && steps > PLAY_SECONDS / STEP) {
      const turkey = world.state.turkey;
      if (!turkey.onGround && turkey.airTime > 0.25) {
        let near = false;
        for (let index = 0; index < world.state.obstacles.length; index += 1) {
          const item = world.state.obstacles[index];
          if (!item.active) continue;
          const distance = item.x - (turkey.x + turkey.width);
          if (distance > -40 && distance < 260) {
            near = true;
            break;
          }
        }
        if (near) break;
      }
    }
  }
  // Stage the farmer close behind Pip for the frame: the chase is the game.
  if (!over && (name === 'play' || name === 'kitchen')) world.state.farmer.gap = 120;
  const best = world.state.score + 40;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best };
}

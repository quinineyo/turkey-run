// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title, play, paused and game over (caught or escaped).
// Sound is synthesised WebAudio; the music starts on the first user gesture.
//
// ?seed=N fixes the run's random pattern. ?shot=start|play|kitchen|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. window.__turkeyRun exposes the live phase and state for play-testing.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_ESCAPED,
  EVENT_GAVEUP,
  EVENT_HIDDEN,
  EVENT_HIT,
  EVENT_OVER,
  EVENT_PICKUP,
  EVENT_SPOTTED,
  EVENT_SPLASH,
  EVENT_STAGE,
  createWorld,
} from './world.js';
import { ACTION_CONFIRM, ACTION_JUMP, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world.state.elapsed);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let newBest = false;
  let accumulator = 0;
  let last = performance.now();

  // For play-testing and debugging: the live phase, screen and world state.
  window.__turkeyRun = {
    get phase() {
      return screen;
    },
    get state() {
      return world.state;
    },
    get best() {
      return best;
    },
    get newBest() {
      return newBest;
    },
  };

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    newBest = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Run for the woods — 1500 metres. Three lives.');
  }

  function endGame(escaped) {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      newBest = true;
      saveBest(best);
    }
    if (escaped) {
      audio.escape();
      announce(`Escaped! Score ${world.state.score}. Best ${best}.`);
    } else {
      audio.caught();
      announce(`Caught for dinner. Score ${world.state.score}. Best ${best}.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      // The same press that started the game must not also make Pip jump.
      return actions & ~ACTION_JUMP;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return actions;
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { jumpPressed: false, jumpHeld: false, duck: false, sprint: false, slow: false }, true);
      return;
    }
    const controls = {
      jumpPressed: Boolean(actions & ACTION_JUMP),
      jumpHeld: input.jumpHeld(),
      duck: input.ducking(),
      sprint: input.sprinting(),
      slow: input.slowing(),
    };
    const events = world.step(STEP, controls, false);
    if (events & EVENT_PICKUP) audio.pickup(world.state.lastPickupKind);
    if (events & EVENT_HIT) {
      audio.stumble();
      announce(world.state.lives === 1 ? 'Stumble! 1 life left.' : `Stumble! ${world.state.lives} lives left.`);
    }
    if (events & EVENT_SPOTTED) audio.spotted();
    if (events & EVENT_SPLASH) announce('Splash! The farmer gained on you.');
    if (events & EVENT_HIDDEN) {
      audio.hide();
      announce('Hiding in the hay…');
    }
    if (events & EVENT_GAVEUP) announce('He gave up looking. Run!');
    if (events & EVENT_STAGE) {
      audio.stage();
      announce(`Now in the ${['farmyard', 'barn', 'kitchen'][world.state.stage]}. The farmer is cutting across!`);
    }
    if (events & EVENT_ESCAPED) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    audio.update(dt, screen === SCREEN_PLAY);
    renderer.draw(world.state, screen, best, world.state.elapsed);
  }

  // Leaving the tab pauses a running game rather than letting the farmer catch Pip unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Turkey Run. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

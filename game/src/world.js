// The game's rules and state, with no drawing and no browser in it: Pip the turkey, the
// farmer chasing from behind, the obstacles, pickups and hiding spots of three stages
// (Farmyard, Barn, Kitchen), the distance goal, score, lives and the escape. step() advances
// one fixed step and returns what happened as bit flags, so the caller can react without the
// world knowing about screens or sound. Nothing here allocates after createWorld returns.
import {
  ESCAPE_DISTANCE,
  FARMER,
  FIELD,
  HIDE,
  KIND_CORN,
  KIND_FENCE,
  KIND_FEATHER,
  KIND_HAYBALE,
  KIND_KNIFE,
  KIND_OVEN,
  KIND_PAN,
  KIND_PIN,
  KIND_PUDDLE,
  KIND_PUMPKIN,
  LIVES,
  MIN_OBSTACLE_GAP,
  OBSTACLE,
  PICKUP,
  POOL_SIZE,
  STAGES,
  TURKEY,
} from './config.js';

export const EVENT_HIT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_OVER = 4;
export const EVENT_ESCAPED = 8;
export const EVENT_SPOTTED = 16;
export const EVENT_STAGE = 32;
export const EVENT_SPLASH = 64;
export const EVENT_HIDDEN = 128;
export const EVENT_GAVEUP = 256;

export const FARMER_CHASE = 'chase';
export const FARMER_SEARCH = 'search';

const DUCK_HEIGHT = 30;

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function stageIndexFor(distance) {
  for (let index = STAGES.length - 1; index >= 0; index -= 1) {
    if (distance >= STAGES[index].from) return index;
  }
  return 0;
}

export function createWorld(random) {
  const turkey = {
    x: TURKEY.x,
    y: FIELD.groundY - TURKEY.height,
    width: TURKEY.width,
    height: TURKEY.height,
    vy: 0,
    onGround: true,
    ducking: false,
    hidden: false,
    invulnerable: 0,
    coyote: 0,
    jumpBuffer: 0,
    runPhase: 0,
    airTime: 0,
  };
  const farmer = {
    gap: FARMER.startGap,
    state: FARMER_CHASE,
    searchTimer: 0,
    alarmTimer: 0,
    walkPhase: 0,
  };
  const obstacles = [];
  const pickups = [];
  const hides = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    obstacles.push({ active: false, kind: KIND_FENCE, x: 0, y: 0, width: 0, height: 0, scored: false, stuck: false, stickTimer: 0, swing: 0, anchorX: 0 });
    pickups.push({ active: false, kind: KIND_CORN, x: 0, y: 0, width: 28, height: 28, bob: 0 });
  }
  for (let index = 0; index < 8; index += 1) {
    hides.push({ active: false, x: 0, y: FIELD.groundY - HIDE.height, width: HIDE.width, height: HIDE.height });
  }
  const state = {
    turkey,
    farmer,
    obstacles,
    pickups,
    hides,
    score: 0,
    lives: LIVES,
    distance: 0,
    elapsed: 0,
    stage: 0,
    stageBanner: 0,
    scrollX: 0,
    speed: 0,
    escaped: false,
    caught: false,
    obstacleTimer: OBSTACLE.interval[0],
    pickupTimer: PICKUP.interval,
    hideTimer: HIDE.interval,
    lastSpawned: null,
    cleared: 0,
    eaten: 0,
    stumbles: 0,
    hidesUsed: 0,
    lastPickupKind: KIND_CORN,
  };

  function reset() {
    turkey.x = TURKEY.x;
    turkey.y = FIELD.groundY - TURKEY.height;
    turkey.vy = 0;
    turkey.onGround = true;
    turkey.ducking = false;
    turkey.hidden = false;
    turkey.invulnerable = 0;
    turkey.coyote = 0;
    turkey.jumpBuffer = 0;
    turkey.runPhase = 0;
    turkey.airTime = 0;
    farmer.gap = FARMER.startGap;
    farmer.state = FARMER_CHASE;
    farmer.searchTimer = 0;
    farmer.alarmTimer = 0;
    farmer.walkPhase = 0;
    for (const item of obstacles) item.active = false;
    for (const item of pickups) item.active = false;
    for (const item of hides) item.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.distance = 0;
    state.elapsed = 0;
    state.stage = 0;
    state.stageBanner = 0;
    state.scrollX = 0;
    state.speed = 0;
    state.escaped = false;
    state.caught = false;
    state.obstacleTimer = OBSTACLE.interval[0];
    state.pickupTimer = PICKUP.interval;
    state.hideTimer = HIDE.interval;
    state.lastSpawned = null;
    state.cleared = 0;
    state.eaten = 0;
    state.stumbles = 0;
    state.hidesUsed = 0;
    state.lastPickupKind = KIND_CORN;
  }

  /** Put the run at a distance (for the screenshot scenes): stage, farmer and pools follow. */
  function jumpToDistance(metres) {
    reset();
    state.distance = metres;
    state.stage = stageIndexFor(metres);
    state.elapsed = metres / (TURKEY.baseSpeed * TURKEY.metresPerPixel);
    farmer.gap = 120;
  }

  function freeObstacle() {
    for (let index = 0; index < obstacles.length; index += 1) {
      if (!obstacles[index].active) return obstacles[index];
    }
    return null;
  }

  function freePickup() {
    for (let index = 0; index < pickups.length; index += 1) {
      if (!pickups[index].active) return pickups[index];
    }
    return null;
  }

  function freeHide() {
    for (let index = 0; index < hides.length; index += 1) {
      if (!hides[index].active) return hides[index];
    }
    return null;
  }

  function pickObstacleKind() {
    const roll = random();
    if (state.stage === 0) return roll < 0.45 ? KIND_FENCE : roll < 0.75 ? KIND_HAYBALE : KIND_PUDDLE;
    if (state.stage === 1) {
      if (roll < 0.25) return KIND_FENCE;
      if (roll < 0.5) return KIND_HAYBALE;
      if (roll < 0.75) return KIND_PAN;
      return KIND_PUDDLE;
    }
    if (roll < 0.3) return KIND_OVEN;
    if (roll < 0.55) return KIND_KNIFE;
    if (roll < 0.8) return KIND_PIN;
    return KIND_PUDDLE;
  }

  function spawnObstacle(x, paired) {
    const item = freeObstacle();
    if (item === null) return;
    let kind = pickObstacleKind();
    // The second of a pair appears far behind the first: a knife there would drop on
    // Pip instead, so a paired knife becomes a fence.
    if (paired && kind === KIND_KNIFE) kind = KIND_FENCE;
    const size = OBSTACLE.sizes[kind];
    if (kind === KIND_KNIFE) {
      // A knife drops out of the sky just ahead of Pip: it starts above the field.
      // Never drop it on top of another obstacle — that would be an unfair pair.
      // It lands far enough ahead that Pip can finish his current jump first.
      const landingX = turkey.x + 380 + random() * 220;
      for (let index = 0; index < obstacles.length; index += 1) {
        const other = obstacles[index];
        if (other.active && Math.abs(other.x - landingX) < 420) return;
      }
      item.active = true;
      item.kind = kind;
      item.width = size.width;
      item.height = size.height;
      item.scored = false;
      item.stuck = false;
      item.stickTimer = 0;
      item.swing = random() * Math.PI * 2;
      item.x = landingX;
      item.y = -item.height;
      item.anchorX = item.x;
      state.lastSpawned = item;
      return;
    }
    item.active = true;
    item.kind = kind;
    item.width = size.width;
    item.height = size.height;
    item.scored = false;
    item.stuck = false;
    item.stickTimer = 0;
    item.swing = random() * Math.PI * 2;
    if (kind === KIND_PAN) {
      item.anchorX = x;
      item.x = x;
      item.y = FIELD.groundY - item.height;
    } else if (kind === KIND_PUDDLE) {
      item.x = x;
      item.y = FIELD.groundY - item.height;
    } else {
      item.x = x;
      item.y = FIELD.groundY - item.height;
    }
    state.lastSpawned = item;
  }

  function spawnPickup() {
    const item = freePickup();
    if (item === null) return;
    const roll = random();
    const kind = roll < 0.7 ? KIND_CORN : roll < 0.9 ? KIND_PUMPKIN : KIND_FEATHER;
    item.active = true;
    item.kind = kind;
    item.width = kind === KIND_FEATHER ? 30 : 28;
    item.height = item.width;
    item.x = FIELD.width + 60 + random() * 120;
    item.y = FIELD.groundY - item.height - PICKUP.heights[kind] - random() * 20;
    item.bob = random() * Math.PI * 2;
  }

  function spawnHide() {
    const item = freeHide();
    if (item === null) return;
    item.active = true;
    item.x = FIELD.width + 80;
  }

  function stumble(events) {
    state.lives -= 1;
    state.stumbles += 1;
    turkey.invulnerable = TURKEY.invulnerable;
    farmer.gap = Math.max(FARMER.catchGap, farmer.gap - FARMER.stumbleCost);
    events |= EVENT_HIT;
    // A stumble close to the farmer gives Pip away: the alarm sounds and he closes in more.
    if (farmer.gap < 160) {
      farmer.gap = Math.max(FARMER.catchGap, farmer.gap - FARMER.spottedCost);
      farmer.alarmTimer = FARMER.alarmTime;
      events |= EVENT_SPOTTED;
    }
    if (state.lives === 0) {
      state.caught = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  /**
   * One fixed step. `controls` carries the frame's input: jumpPressed (edge), jumpHeld,
   * duck, sprint and slow. With `harmless` set (the title screen's backdrop) the world
   * scrolls and things spawn, but nothing touches Pip and nothing scores.
   */
  function step(dt, controls, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.stageBanner > 0) state.stageBanner = Math.max(0, state.stageBanner - dt);
    if (farmer.alarmTimer > 0) farmer.alarmTimer = Math.max(0, farmer.alarmTimer - dt);
    if (turkey.invulnerable > 0) turkey.invulnerable = Math.max(0, turkey.invulnerable - dt);

    // --- Speed: sprint to pull away, slow to time a jump, duck to creep. Hidden means stopped.
    let speed = TURKEY.baseSpeed;
    if (controls.sprint && !controls.duck) speed = TURKEY.sprintSpeed;
    else if (controls.slow || controls.duck) speed = TURKEY.slowSpeed;
    if (turkey.hidden) speed = 0;
    if (harmless) speed = TURKEY.baseSpeed * 0.7;
    state.speed = speed;
    state.scrollX += speed * dt;
    if (!harmless && !turkey.hidden) state.distance += speed * dt * TURKEY.metresPerPixel;

    // --- Stage: crossing a boundary is a cornered moment — the farmer cuts across and closes in.
    const nextStage = stageIndexFor(state.distance);
    if (nextStage !== state.stage) {
      state.stage = nextStage;
      state.stageBanner = 2.4;
      if (!harmless) {
        farmer.gap = Math.min(farmer.gap, 130);
        farmer.alarmTimer = FARMER.alarmTime;
        events |= EVENT_STAGE;
      }
    }

    // --- The farmer: he recovers ground when Pip dawdles, falls back when Pip runs clean,
    // walks up to a haystack while Pip hides inside it, and catches Pip when the gap closes.
    farmer.walkPhase += dt * (farmer.state === FARMER_SEARCH ? 2 : 10);
    if (farmer.state === FARMER_SEARCH) {
      farmer.gap = Math.max(96, farmer.gap - 60 * dt);
      farmer.searchTimer -= dt;
      if (farmer.searchTimer <= 0 && !turkey.hidden) {
        farmer.state = FARMER_CHASE;
      } else if (farmer.searchTimer <= 0) {
        // He gives up the search and trudges back: Pip bought some room. The haystack
        // is spent — he will not be fooled by the same one twice in a row.
        turkey.hidden = false;
        for (let index = 0; index < hides.length; index += 1) {
          if (hides[index].active && overlaps(turkey, hides[index])) hides[index].active = false;
        }
        farmer.state = FARMER_CHASE;
        farmer.gap = Math.min(FARMER.maxGap, farmer.gap + 140);
        state.hidesUsed += 1;
        events |= EVENT_GAVEUP;
      }
    } else if (!harmless) {
      let recovery = FARMER.recoverRate;
      if (controls.sprint) recovery += 8;
      if (controls.slow) recovery -= 6;
      farmer.gap = Math.min(FARMER.maxGap, farmer.gap + recovery * dt);
      if (farmer.gap <= FARMER.catchGap) {
        state.caught = true;
        return events | EVENT_OVER;
      }
    }

    // --- Turkey vertical motion: jump with a buffer and coyote time, higher while held.
    if (controls.jumpPressed) turkey.jumpBuffer = 0.12;
    else if (turkey.jumpBuffer > 0) turkey.jumpBuffer -= dt;
    if (turkey.onGround) turkey.coyote = TURKEY.coyoteTime;
    else if (turkey.coyote > 0) turkey.coyote -= dt;
    if (turkey.jumpBuffer > 0 && (turkey.onGround || turkey.coyote > 0) && !turkey.hidden) {
      turkey.vy = -TURKEY.jumpSpeed;
      turkey.onGround = false;
      turkey.coyote = 0;
      turkey.jumpBuffer = 0;
      turkey.airTime = 0;
    }
    if (!turkey.onGround) {
      turkey.airTime += dt;
      // Releasing jump early cuts the jump short — but only once Pip is properly
      // airborne, so a quick tap still clears a fence and a held jump clears an oven.
      const cutting = turkey.vy < 0 && !controls.jumpHeld && turkey.airTime > 0.12;
      const gravity = cutting ? TURKEY.gravity * TURKEY.jumpCut : TURKEY.gravity;
      turkey.vy += gravity * dt;
      turkey.y += turkey.vy * dt;
      if (turkey.y + turkey.height >= FIELD.groundY) {
        turkey.y = FIELD.groundY - turkey.height;
        turkey.vy = 0;
        turkey.onGround = true;
      }
    }

    // --- Ducking and hiding: ducking lowers Pip's box; inside a haystack it hides him.
    const wasHidden = turkey.hidden;
    turkey.ducking = controls.duck && turkey.onGround && !wasHidden;
    if (turkey.ducking) {
      turkey.height = DUCK_HEIGHT;
      turkey.y = FIELD.groundY - DUCK_HEIGHT;
    } else if (!wasHidden) {
      turkey.height = TURKEY.height;
      if (turkey.onGround) turkey.y = FIELD.groundY - TURKEY.height;
    }
    if (turkey.onGround) turkey.runPhase += (speed / TURKEY.baseSpeed) * dt * 11;

    let hidingNow = false;
    if (!harmless && controls.duck && turkey.onGround) {
      for (let index = 0; index < hides.length; index += 1) {
        const hide = hides[index];
        if (!hide.active) continue;
        if (overlaps(turkey, hide)) {
          hidingNow = true;
          turkey.hidden = true;
          turkey.x = hide.x + (hide.width - turkey.width) / 2;
          turkey.y = FIELD.groundY - DUCK_HEIGHT;
          turkey.height = DUCK_HEIGHT;
          if (!wasHidden) {
            farmer.state = FARMER_SEARCH;
            farmer.searchTimer = FARMER.searchTime;
            events |= EVENT_HIDDEN;
          }
          break;
        }
      }
    }
    if (wasHidden && !hidingNow) {
      // Pip slipped out of the haystack early: the farmer spots him at once.
      turkey.hidden = false;
      turkey.height = TURKEY.height;
      turkey.y = FIELD.groundY - TURKEY.height;
      farmer.state = FARMER_CHASE;
      farmer.gap = Math.max(FARMER.catchGap, farmer.gap - FARMER.spottedCost);
      farmer.alarmTimer = FARMER.alarmTime;
      events |= EVENT_SPOTTED;
    }

    // --- Spawning. A new obstacle waits until the last one has travelled far enough
    // away that Pip can land from one jump and jump again before the next arrives.
    state.obstacleTimer -= dt;
    if (state.obstacleTimer <= 0) {
      const last = state.lastSpawned;
      const room = last === null || !last.active || last.x <= FIELD.width + 60 - MIN_OBSTACLE_GAP;
      if (room) {
        spawnObstacle(FIELD.width + 60);
        if (state.stage >= 1 && random() < 0.25) spawnObstacle(FIELD.width + 540, true);
        state.obstacleTimer += OBSTACLE.interval[state.stage] + random() * OBSTACLE.intervalJitter;
      } else {
        state.obstacleTimer = 0.15;
      }
    }
    state.pickupTimer -= dt;
    if (state.pickupTimer <= 0) {
      spawnPickup();
      state.pickupTimer += PICKUP.interval + random() * PICKUP.intervalJitter;
    }
    state.hideTimer -= dt;
    if (state.hideTimer <= 0) {
      spawnHide();
      state.hideTimer += HIDE.interval + random() * HIDE.intervalJitter;
    }

    // --- Move and collide with obstacles.
    for (let index = 0; index < obstacles.length; index += 1) {
      const item = obstacles[index];
      if (!item.active) continue;
      if (item.kind === KIND_KNIFE) {
        if (!item.stuck) {
          item.y += 950 * dt;
          if (item.y + item.height >= FIELD.groundY) {
            item.y = FIELD.groundY - 46;
            item.height = 46;
            item.stuck = true;
            item.stickTimer = 1.3;
          }
        } else {
          item.stickTimer -= dt;
          if (item.stickTimer <= 0) item.active = false;
        }
      } else if (item.kind === KIND_PAN) {
        item.anchorX -= speed * dt;
        item.swing += dt * 3.2;
        item.x = item.anchorX + Math.sin(item.swing) * 20 - item.width / 2;
      } else {
        item.x -= speed * dt;
      }
      // A rolling pin spins as it rolls along the floor.
      if (item.kind === KIND_PIN) item.swing += dt * 9;
      if (item.x + item.width < -80) {
        item.active = false;
        continue;
      }
      if (harmless || turkey.hidden) continue;
      if (!item.scored && item.x + item.width < turkey.x) {
        item.scored = true;
        if (item.kind !== KIND_PUDDLE) {
          state.score += OBSTACLE.clearPoints;
          state.cleared += 1;
        }
      }
      if (item.kind === KIND_PUDDLE) {
        if (overlaps(turkey, item)) {
          // A puddle only splashes: it slows Pip down and lets the farmer gain.
          item.active = false;
          farmer.gap = Math.max(FARMER.catchGap, farmer.gap - 14);
          events |= EVENT_SPLASH;
        }
        continue;
      }
      if (turkey.invulnerable === 0 && overlaps(turkey, item)) {
        item.active = false;
        events = stumble(events);
        if (events & EVENT_OVER) return events;
      }
    }

    // --- Move and collect pickups.
    for (let index = 0; index < pickups.length; index += 1) {
      const item = pickups[index];
      if (!item.active) continue;
      item.x -= speed * dt;
      item.bob += dt * 4;
      if (item.x + item.width < -40) {
        item.active = false;
        continue;
      }
      if (harmless || turkey.hidden) continue;
      if (overlaps(turkey, item)) {
        item.active = false;
        state.score += PICKUP.points[item.kind];
        state.eaten += 1;
        state.lastPickupKind = item.kind;
        farmer.gap = Math.min(FARMER.maxGap, farmer.gap + FARMER.cornReward);
        events |= EVENT_PICKUP;
      }
    }

    // --- Hiding spots scroll with the world (unless Pip is inside one, holding it still).
    for (let index = 0; index < hides.length; index += 1) {
      const hide = hides[index];
      if (!hide.active) continue;
      if (!turkey.hidden) hide.x -= speed * dt;
      if (hide.x + hide.width < -40) hide.active = false;
    }

    // --- The escape: reaching the woods ends the run a winner.
    if (!harmless && state.distance >= ESCAPE_DISTANCE) {
      state.escaped = true;
      return events | EVENT_ESCAPED;
    }
    return events;
  }

  reset();
  return { state, reset, step, jumpToDistance };
}

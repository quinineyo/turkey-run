// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Flat autumn shapes — Pip the turkey, Farmer Hank, the farmyard, the barn and the
// kitchen, ovens, knives, corn and haystacks — plus canvas text for the HUD and the panels.
// A deterministic hash of an index places the repeating scenery, so the same scroll always
// paints the same field.
import {
  ESCAPE_DISTANCE,
  FARMER,
  FIELD,
  FONT,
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
  PALETTE,
  STAGES,
  TURKEY,
} from './config.js';
import { FARMER_SEARCH } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };
const HEART_SIZE = 24;
const HEART_GAP = 8;

/** A stable pseudo-random value in [0, 1) for a scenery index. */
function hash(index) {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const bestLabel = cachedLabel('BEST ');
  const distanceLabel = cachedLabel('');
  const finalLabel = cachedLabel('Score ');
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight = '') {
    const key = `${weight}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, width, height, radius) {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + width, y, x + width, y + height, radius);
    context.arcTo(x + width, y + height, x, y + height, radius);
    context.arcTo(x, y + height, x, y, radius);
    context.arcTo(x, y, x + width, y, radius);
    context.closePath();
  }

  // ---------- Scenery ----------

  function drawSky(scroll) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.horizonY);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(0.55, PALETTE.skyMid);
    gradient.addColorStop(1, PALETTE.skyLow);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.horizonY);
    // Low autumn sun.
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(1050, 130, 52, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255, 217, 122, 0.35)';
    context.beginPath();
    context.arc(1050, 130, 74, 0, Math.PI * 2);
    context.fill();
    // Drifting clouds, slow parallax.
    context.fillStyle = PALETTE.cloud;
    for (let index = 0; index < 6; index += 1) {
      const span = FIELD.width + 320;
      let x = ((index * 271 + 80 - scroll * 0.12) % span + span) % span - 160;
      const y = 60 + hash(index) * 130;
      const size = 46 + hash(index + 40) * 30;
      context.beginPath();
      context.ellipse(x, y, size, size * 0.42, 0, 0, Math.PI * 2);
      context.ellipse(x + size * 0.7, y + 8, size * 0.7, size * 0.36, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawHills(scroll) {
    // Far ridge, then a nearer one with trees.
    context.fillStyle = PALETTE.hillsFar;
    context.beginPath();
    context.moveTo(0, FIELD.horizonY);
    for (let x = 0; x <= FIELD.width; x += 80) {
      const worldX = x + scroll * 0.25;
      context.lineTo(x, FIELD.horizonY - 46 - hash(Math.floor(worldX / 80)) * 60);
    }
    context.lineTo(FIELD.width, FIELD.horizonY);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.hillsNear;
    context.beginPath();
    context.moveTo(0, FIELD.horizonY);
    for (let x = 0; x <= FIELD.width; x += 64) {
      const worldX = x + scroll * 0.45;
      context.lineTo(x, FIELD.horizonY - 14 - hash(Math.floor(worldX / 64) + 90) * 34);
    }
    context.lineTo(FIELD.width, FIELD.horizonY);
    context.closePath();
    context.fill();
    // Round autumn trees on the near ridge.
    for (let index = 0; index < 9; index += 1) {
      const span = FIELD.width + 200;
      let x = ((index * 173 + 60 - scroll * 0.45) % span + span) % span - 100;
      const top = FIELD.horizonY - 22 - hash(index + 7) * 26;
      context.fillStyle = PALETTE.fence;
      context.fillRect(x - 3, top + 18, 6, 26);
      context.fillStyle = PALETTE.leaves[index % 3];
      context.beginPath();
      context.arc(x, top, 26 + hash(index + 21) * 12, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawField(scroll) {
    // The open field between the horizon and the playfield ground: warm ploughed earth
    // with pumpkins waiting to be picked, so the mid-ground is never bare backdrop.
    const gradient = context.createLinearGradient(0, FIELD.horizonY, 0, FIELD.groundY);
    gradient.addColorStop(0, '#b0703a');
    gradient.addColorStop(1, '#8a5a2b');
    context.fillStyle = gradient;
    context.fillRect(0, FIELD.horizonY, FIELD.width, FIELD.groundY - FIELD.horizonY);
    context.fillStyle = 'rgba(0, 0, 0, 0.12)';
    for (let y = FIELD.horizonY + 34; y < FIELD.groundY - 10; y += 42) {
      context.fillRect(0, y, FIELD.width, 3);
    }
    for (let index = 0; index < 10; index += 1) {
      const span = FIELD.width + 120;
      let x = ((index * 211 + 90 - scroll * 0.7) % span + span) % span - 60;
      const y = FIELD.horizonY + 52 + hash(index + 55) * 130;
      context.fillStyle = PALETTE.pumpkin;
      context.beginPath();
      context.ellipse(x, y, 16, 13, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#3e6b2a';
      context.fillRect(x - 2, y - 18, 4, 8);
    }
  }

  function drawFarmhouse(scroll) {
    // The farmhouse Pip is running away from, sliding past in the mid-ground.
    const span = 2600;
    let x = ((420 - scroll * 0.6) % span + span) % span - 700;
    const base = FIELD.horizonY + 6;
    context.fillStyle = '#f3e3c2';
    context.fillRect(x, base - 120, 210, 120);
    context.fillStyle = PALETTE.barnRoof;
    context.beginPath();
    context.moveTo(x - 14, base - 118);
    context.lineTo(x + 105, base - 178);
    context.lineTo(x + 224, base - 118);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.barnRed;
    context.fillRect(x + 88, base - 62, 34, 62);
    context.fillStyle = '#ffd97a';
    context.fillRect(x + 24, base - 96, 34, 30);
    context.fillRect(x + 152, base - 96, 34, 30);
    // A little windmill turning far behind the house.
    const wx = x + 300;
    context.fillStyle = PALETTE.fence;
    context.beginPath();
    context.moveTo(wx - 12, base);
    context.lineTo(wx + 12, base);
    context.lineTo(wx + 4, base - 150);
    context.lineTo(wx - 4, base - 150);
    context.closePath();
    context.fill();
    const angle = scroll * 0.0012;
    context.strokeStyle = PALETTE.fence;
    context.lineWidth = 9;
    for (let blade = 0; blade < 4; blade += 1) {
      const a = angle + (blade * Math.PI) / 2;
      context.beginPath();
      context.moveTo(wx, base - 152);
      context.lineTo(wx + Math.cos(a) * 58, base - 152 + Math.sin(a) * 58);
      context.stroke();
    }
  }

  function drawBarnBackdrop() {
    // Inside the barn: red plank walls down to the floor, a big door, hanging lanterns.
    context.fillStyle = PALETTE.barnRed;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY);
    context.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let x = 0; x < FIELD.width; x += 64) context.fillRect(x, 0, 3, FIELD.groundY);
    context.fillStyle = PALETTE.barnRoof;
    context.fillRect(0, FIELD.horizonY - 26, FIELD.width, 26);
    // Big sliding door, half open on darkness.
    context.fillStyle = '#6e2115';
    context.fillRect(180, 90, 260, FIELD.groundY - 90);
    context.fillStyle = '#1c0d08';
    context.fillRect(310, 90, 130, FIELD.groundY - 90);
    context.fillStyle = PALETTE.barnRoof;
    context.fillRect(160, 70, 300, 22);
    // Lanterns with a warm glow.
    for (let index = 0; index < 3; index += 1) {
      const x = 620 + index * 240;
      context.strokeStyle = '#3a2415';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, 74);
      context.stroke();
      context.fillStyle = 'rgba(255, 190, 90, 0.25)';
      context.beginPath();
      context.arc(x, 104, 44, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ffb85a';
      context.beginPath();
      context.arc(x, 104, 20, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawKitchenBackdrop() {
    // The kitchen: warm tiled wall down to the floor, a window on the yard, shelves, a table.
    context.fillStyle = PALETTE.kitchenWall;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY);
    context.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for (let y = 0; y < FIELD.groundY; y += 46) {
      for (let x = (y / 46) % 2 === 0 ? 0 : 23; x < FIELD.width; x += 46) {
        context.fillRect(x, y, 42, 42);
      }
    }
    // Window: the farmyard and the woods beyond, so close now.
    context.fillStyle = '#7a4a26';
    context.fillRect(150, 70, 250, 190);
    context.fillStyle = '#ffe8c2';
    context.fillRect(164, 84, 222, 162);
    context.fillStyle = '#9ed66b';
    context.beginPath();
    context.arc(220, 210, 34, 0, Math.PI * 2);
    context.arc(330, 205, 40, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#2e5d2a';
    context.fillRect(164, 216, 222, 30);
    context.fillStyle = '#7a4a26';
    context.fillRect(268, 84, 14, 162);
    context.fillRect(164, 156, 222, 14);
    // Shelves with jars and a pumpkin.
    context.fillStyle = '#5e3a1a';
    context.fillRect(560, 130, 420, 14);
    context.fillRect(560, 250, 420, 14);
    for (let index = 0; index < 4; index += 1) {
      const x = 590 + index * 100;
      context.fillStyle = ['#e8c9a0', '#c98f4e', '#8f2d1e', '#3e6b8e'][index];
      context.fillRect(x, 92, 40, 38);
      context.fillRect(x + 8, 84, 24, 10);
    }
    context.fillStyle = PALETTE.pumpkin;
    context.beginPath();
    context.arc(920, 228, 24, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#3e6b2a';
    context.fillRect(916, 196, 8, 14);
    // The long kitchen table at the back.
    context.fillStyle = '#5e3a1a';
    context.fillRect(0, FIELD.horizonY - 78, FIELD.width, 18);
    context.fillRect(60, FIELD.horizonY - 60, 26, 60);
    context.fillRect(1194, FIELD.horizonY - 60, 26, 60);
  }

  function drawGround(state) {
    if (state.stage === 2) {
      // Kitchen floor: warm boards.
      context.fillStyle = PALETTE.kitchenFloor;
      context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
      context.fillStyle = 'rgba(0, 0, 0, 0.18)';
      for (let x = 0; x < FIELD.width; x += 96) {
        const offset = -((state.scrollX % 96) + 96) % 96;
        context.fillRect(x + offset, FIELD.groundY, 3, FIELD.height - FIELD.groundY);
      }
      return;
    }
    context.fillStyle = PALETTE.ground;
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    // Grass strip at the top of the ground.
    context.fillStyle = state.stage === 1 ? '#8a6a2a' : PALETTE.grass;
    context.fillRect(0, FIELD.groundY, FIELD.width, 12);
    // Scattered autumn leaves, fixed to the scrolling world.
    for (let index = 0; index < 26; index += 1) {
      const span = FIELD.width + 60;
      let x = ((index * 97 + 30 - state.scrollX) % span + span) % span - 30;
      const y = FIELD.groundY + 22 + hash(index + 3) * 66;
      context.fillStyle = PALETTE.leaves[index % 3];
      context.beginPath();
      context.ellipse(x, y, 7, 4, hash(index) * 2, 0, Math.PI * 2);
      context.fill();
    }
    // Fence posts running along the back of the farmyard.
    if (state.stage === 0) {
      context.fillStyle = PALETTE.fence;
      for (let index = 0; index < 12; index += 1) {
        const span = FIELD.width + 140;
        let x = ((index * 140 + 40 - state.scrollX * 0.85) % span + span) % span - 70;
        context.fillRect(x, FIELD.groundY - 44, 10, 44);
      }
      context.fillRect(0, FIELD.groundY - 40, FIELD.width, 6);
      context.fillRect(0, FIELD.groundY - 22, FIELD.width, 6);
    }
  }

  // ---------- Characters ----------

  /** Pip the turkey, facing right: tail fan, body, head, wattle, running legs. */
  function drawTurkey(turkey) {
    const cx = turkey.x + turkey.width / 2;
    const bottom = turkey.y + turkey.height;
    const ducking = turkey.height < TURKEY.height;
    const legSwing = Math.sin(turkey.runPhase) * (turkey.onGround ? 10 : 0);
    // Blink while invulnerable after a stumble: hidden on every other tenth of a second.
    if (turkey.invulnerable > 0 && Math.floor(turkey.invulnerable * 10) % 2 === 0) return;
    // Tail fan.
    const fan = ducking ? 0.5 : 1;
    for (let index = 0; index < 4; index += 1) {
      const angle = Math.PI + (index / 3) * Math.PI * 0.62 - Math.PI * 0.31;
      context.fillStyle = PALETTE.turkeyTail[index];
      context.beginPath();
      context.ellipse(
        cx - 18 + Math.cos(angle) * 22,
        bottom - 26 * fan + Math.sin(angle) * 22 * fan,
        13, 20 * fan, angle - Math.PI / 2, 0, Math.PI * 2,
      );
      context.fill();
    }
    // Legs.
    context.strokeStyle = PALETTE.turkeyLeg;
    context.lineWidth = 5;
    context.lineCap = 'round';
    if (turkey.onGround && !ducking) {
      context.beginPath();
      context.moveTo(cx - 6, bottom - 8);
      context.lineTo(cx - 6 + legSwing, bottom + 2);
      context.moveTo(cx + 8, bottom - 8);
      context.lineTo(cx + 8 - legSwing, bottom + 2);
      context.stroke();
    }
    // Body.
    context.fillStyle = PALETTE.turkeyBody;
    context.beginPath();
    context.ellipse(cx, bottom - (ducking ? 14 : 22), 30, ducking ? 13 : 21, 0, 0, Math.PI * 2);
    context.fill();
    // Wing.
    context.fillStyle = '#6e3f22';
    context.beginPath();
    context.ellipse(cx - 4, bottom - (ducking ? 13 : 20), 16, 9, -0.3, 0, Math.PI * 2);
    context.fill();
    // Neck, head, beak, wattle.
    const headY = bottom - (ducking ? 30 : 52);
    context.fillStyle = PALETTE.turkeyBody;
    context.fillRect(cx + 12, headY + 6, 10, 18);
    context.fillStyle = PALETTE.turkeyHead;
    context.beginPath();
    context.arc(cx + 18, headY, 13, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#2b1a0c';
    context.beginPath();
    context.arc(cx + 22, headY - 3, 2.4, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.turkeyLeg;
    context.beginPath();
    context.moveTo(cx + 30, headY + 1);
    context.lineTo(cx + 42, headY + 4);
    context.lineTo(cx + 30, headY + 7);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.turkeyWattle;
    context.beginPath();
    context.ellipse(cx + 24, headY + 9, 4, 7, 0, 0, Math.PI * 2);
    context.fill();
    // A worried little sweat drop when the farmer is close.
    if (turkey.invulnerable === 0 && !ducking) {
      context.fillStyle = '#bfe3ff';
      context.beginPath();
      context.arc(cx + 30, headY - 18, 3, 0, Math.PI * 2);
      context.fill();
    }
  }

  /** Farmer Hank, chasing from behind: straw hat, blue shirt, overalls, big boots. */
  function drawFarmer(state) {
    const farmer = state.farmer;
    const turkey = state.turkey;
    const x = turkey.x - farmer.gap;
    if (x + 70 < -40) return;
    const bottom = FIELD.groundY;
    const step = Math.sin(farmer.walkPhase) * 9;
    const searching = farmer.state === FARMER_SEARCH;
    // Legs, mid-stride.
    context.strokeStyle = '#2b2b33';
    context.lineWidth = 9;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(x + 26, bottom - 52);
    context.lineTo(x + 26 + step, bottom);
    context.moveTo(x + 44, bottom - 52);
    context.lineTo(x + 44 - step, bottom);
    context.stroke();
    // Overalls and shirt.
    context.fillStyle = PALETTE.farmerOveralls;
    context.fillRect(x + 18, bottom - 96, 36, 48);
    context.fillStyle = PALETTE.farmerShirt;
    context.fillRect(x + 14, bottom - 128, 44, 36);
    // Arms: pumping while he runs, on his hips while he searches.
    context.strokeStyle = PALETTE.farmerShirt;
    context.lineWidth = 8;
    context.beginPath();
    if (searching) {
      context.moveTo(x + 16, bottom - 122);
      context.lineTo(x + 6, bottom - 92);
      context.moveTo(x + 56, bottom - 122);
      context.lineTo(x + 66, bottom - 92);
    } else {
      context.moveTo(x + 16, bottom - 122);
      context.lineTo(x + 2, bottom - 96 - step);
      context.moveTo(x + 56, bottom - 122);
      context.lineTo(x + 70, bottom - 96 + step);
    }
    context.stroke();
    // Head and straw hat.
    context.fillStyle = PALETTE.farmerSkin;
    context.beginPath();
    context.arc(x + 36, bottom - 142, 15, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.farmerHat;
    context.beginPath();
    context.ellipse(x + 36, bottom - 152, 26, 7, 0, 0, Math.PI * 2);
    context.fill();
    context.fillRect(x + 22, bottom - 168, 28, 16);
    // Moustache, because every farmer has one.
    context.fillStyle = '#8a6a3a';
    context.fillRect(x + 30, bottom - 138, 14, 4);
    // A thought bubble: "?" while searching, "!" while the alarm is up.
    const bubble = searching ? '?' : farmer.alarmTimer > 0 ? '!' : null;
    if (bubble) {
      context.fillStyle = '#fff3dd';
      context.beginPath();
      context.arc(x + 66, bottom - 190, 15, 0, Math.PI * 2);
      context.fill();
      text(bubble, x + 66, bottom - 182, 22, PALETTE.danger, 'center', 'bold ');
    }
  }

  // ---------- Things in the world ----------

  function drawObstacle(item) {
    if (item.kind === KIND_FENCE) {
      context.fillStyle = PALETTE.fence;
      context.fillRect(item.x, item.y, 8, item.height);
      context.fillRect(item.x + item.width - 8, item.y, 8, item.height);
      context.fillRect(item.x, item.y + 8, item.width, 8);
      context.fillRect(item.x, item.y + 34, item.width, 8);
    } else if (item.kind === KIND_HAYBALE) {
      context.fillStyle = PALETTE.hay;
      roundRect(item.x, item.y, item.width, item.height, 12);
      context.fill();
      context.strokeStyle = '#b8933a';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(item.x + 8, item.y + 12);
      context.lineTo(item.x + item.width - 8, item.y + 12);
      context.moveTo(item.x + 8, item.y + item.height - 12);
      context.lineTo(item.x + item.width - 8, item.y + item.height - 12);
      context.stroke();
    } else if (item.kind === KIND_PUDDLE) {
      context.fillStyle = '#5a8fc2';
      context.beginPath();
      context.ellipse(item.x + item.width / 2, item.y + item.height / 2, item.width / 2, item.height / 2, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(255, 255, 255, 0.5)';
      context.beginPath();
      context.ellipse(item.x + item.width * 0.35, item.y + item.height * 0.4, 18, 3, 0, 0, Math.PI * 2);
      context.fill();
    } else if (item.kind === KIND_OVEN) {
      // The oven, door open, flames licking out: jump it, do not linger.
      context.fillStyle = PALETTE.ovenBody;
      roundRect(item.x, item.y, item.width, item.height, 8);
      context.fill();
      context.fillStyle = PALETTE.ovenDoor;
      context.fillRect(item.x + 12, item.y + 34, item.width - 24, item.height - 46);
      context.fillStyle = PALETTE.ovenFire;
      context.beginPath();
      context.moveTo(item.x + 20, item.y + item.height - 14);
      context.quadraticCurveTo(item.x + item.width * 0.3, item.y + 52, item.x + item.width * 0.5, item.y + item.height - 14);
      context.quadraticCurveTo(item.x + item.width * 0.7, item.y + 62, item.x + item.width - 20, item.y + item.height - 14);
      context.closePath();
      context.fill();
      context.fillStyle = '#d7dce3';
      context.fillRect(item.x + item.width / 2 - 18, item.y + 12, 36, 8);
      // Danger stripes on the oven's feet.
      context.fillStyle = PALETTE.danger;
      context.fillRect(item.x + 8, item.y + item.height - 8, 16, 8);
      context.fillRect(item.x + item.width - 24, item.y + item.height - 8, 16, 8);
    } else if (item.kind === KIND_KNIFE) {
      // The carving knife: blade down, handle up.
      context.fillStyle = PALETTE.knifeHandle;
      context.fillRect(item.x + item.width * 0.38, item.y, item.width * 0.24, item.height * 0.3);
      context.fillStyle = PALETTE.knifeBlade;
      context.beginPath();
      context.moveTo(item.x, item.y + item.height * 0.3);
      context.lineTo(item.x + item.width, item.y + item.height * 0.3);
      context.lineTo(item.x + item.width / 2, item.y + item.height);
      context.closePath();
      context.fill();
      context.fillStyle = 'rgba(255, 255, 255, 0.7)';
      context.beginPath();
      context.moveTo(item.x + item.width * 0.3, item.y + item.height * 0.38);
      context.lineTo(item.x + item.width * 0.42, item.y + item.height * 0.38);
      context.lineTo(item.x + item.width * 0.3, item.y + item.height * 0.8);
      context.closePath();
      context.fill();
    } else if (item.kind === KIND_PIN) {
      // A rolling pin, rolling at Pip: a band travels along it to show the spin.
      context.fillStyle = PALETTE.pinWood;
      roundRect(item.x, item.y, item.width, item.height, 10);
      context.fill();
      context.fillStyle = '#8a5a2b';
      context.fillRect(item.x, item.y + 4, 10, item.height - 8);
      context.fillRect(item.x + item.width - 10, item.y + 4, 10, item.height - 8);
      context.fillStyle = '#e8b878';
      const roll = ((Math.sin(item.swing) + 1) / 2) * (item.width - 24);
      context.fillRect(item.x + 12 + roll, item.y + 4, 5, item.height - 8);
    } else if (item.kind === KIND_PAN) {
      // A cast-iron pan swinging from a beam.
      context.strokeStyle = '#3a2415';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(item.anchorX, FIELD.groundY - 190);
      context.lineTo(item.x + item.width / 2, item.y + 6);
      context.stroke();
      context.fillStyle = PALETTE.panMetal;
      context.beginPath();
      context.arc(item.x + item.width / 2, item.y + item.height / 2, item.width / 2, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#3a3a44';
      context.beginPath();
      context.arc(item.x + item.width / 2, item.y + item.height / 2, item.width / 2 - 8, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPickup(item, time) {
    const bob = Math.sin(item.bob) * 4;
    const cx = item.x + item.width / 2;
    const cy = item.y + item.height / 2 + bob;
    if (item.kind === KIND_CORN) {
      context.fillStyle = PALETTE.corn;
      context.beginPath();
      context.ellipse(cx, cy, 12, 17, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#d9a521';
      for (let row = -1; row <= 1; row += 1) {
        context.fillRect(cx - 8, cy + row * 9, 16, 2);
      }
      context.fillStyle = '#7a9e3a';
      context.beginPath();
      context.moveTo(cx, cy + 16);
      context.lineTo(cx - 8, cy + 26);
      context.lineTo(cx + 8, cy + 26);
      context.closePath();
      context.fill();
    } else if (item.kind === KIND_PUMPKIN) {
      context.fillStyle = PALETTE.pumpkin;
      context.beginPath();
      context.ellipse(cx, cy, 16, 14, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#c85a1a';
      context.beginPath();
      context.ellipse(cx, cy, 5, 13, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#3e6b2a';
      context.fillRect(cx - 2, cy - 18, 5, 8);
    } else if (item.kind === KIND_FEATHER) {
      // The golden feather sparkles: a rare prize, high up, worth a jump.
      const sparkle = 0.6 + Math.sin(time * 6 + item.bob) * 0.4;
      context.fillStyle = `rgba(255, 217, 77, ${sparkle})`;
      context.beginPath();
      context.arc(cx, cy, 24, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.feather;
      context.beginPath();
      context.ellipse(cx, cy, 7, 15, 0.5, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#b8933a';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(cx - 4, cy + 12);
      context.lineTo(cx + 4, cy - 12);
      context.stroke();
    }
  }

  function drawHide(hide, stage) {
    if (stage === 2) {
      // A flour sack in the kitchen.
      context.fillStyle = '#e8dcc2';
      roundRect(hide.x, hide.y + 18, hide.width, hide.height - 18, 10);
      context.fill();
      context.fillStyle = '#c9b48a';
      context.beginPath();
      context.moveTo(hide.x + 24, hide.y + 20);
      context.lineTo(hide.x + 40, hide.y);
      context.lineTo(hide.x + 56, hide.y + 20);
      context.closePath();
      context.fill();
      text('FLOUR', hide.x + hide.width / 2, hide.y + 62, 16, '#8a7a5a', 'center', 'bold ');
    } else {
      // A haystack: duck inside it and the farmer walks right past.
      context.fillStyle = PALETTE.hay;
      context.beginPath();
      context.moveTo(hide.x, hide.y + hide.height);
      context.quadraticCurveTo(hide.x + hide.width / 2, hide.y - 18, hide.x + hide.width, hide.y + hide.height);
      context.closePath();
      context.fill();
      context.strokeStyle = '#b8933a';
      context.lineWidth = 3;
      for (let index = 0; index < 4; index += 1) {
        context.beginPath();
        context.moveTo(hide.x + 18 + index * 20, hide.y + hide.height - 8);
        context.quadraticCurveTo(hide.x + 22 + index * 20, hide.y + 34, hide.x + 18 + index * 20, hide.y + 6);
        context.stroke();
      }
    }
  }

  // ---------- HUD and panels ----------

  function drawHeart(x, y, filled) {
    context.fillStyle = filled ? '#ff5a3c' : 'rgba(255, 255, 255, 0.25)';
    context.beginPath();
    context.moveTo(x + HEART_SIZE / 2, y + HEART_SIZE * 0.32);
    context.bezierCurveTo(x, y - 2, x - 4, y + HEART_SIZE * 0.55, x + HEART_SIZE / 2, y + HEART_SIZE);
    context.bezierCurveTo(x + HEART_SIZE + 4, y + HEART_SIZE * 0.55, x + HEART_SIZE, y - 2, x + HEART_SIZE / 2, y + HEART_SIZE * 0.32);
    context.fill();
  }

  function drawHud(state, best) {
    const distance = Math.floor(state.distance);
    const goal = Math.min(1, state.distance / ESCAPE_DISTANCE);
    context.fillStyle = PALETTE.hudBack;
    roundRect(12, 12, FIELD.width - 24, 58, 12);
    context.fill();
    context.textBaseline = 'top';
    text(scoreLabel(state.score), 30, 22, 28, PALETTE.text, 'left', 'bold ');
    text(bestLabel(best), 30, 50, 14, PALETTE.muted, 'left');
    // Distance progress: a little road from the farm to the woods.
    const barX = 300;
    const barWidth = 560;
    text('FARM', barX - 8, 24, 14, PALETTE.muted, 'right');
    text('WOODS', barX + barWidth + 8, 24, 14, PALETTE.muted, 'left');
    context.fillStyle = 'rgba(255, 255, 255, 0.2)';
    roundRect(barX, 26, barWidth, 12, 6);
    context.fill();
    context.fillStyle = PALETTE.good;
    roundRect(barX, 26, Math.max(12, barWidth * goal), 12, 6);
    context.fill();
    context.fillStyle = PALETTE.turkeyBody;
    context.beginPath();
    context.arc(barX + barWidth * goal, 32, 9, 0, Math.PI * 2);
    context.fill();
    text(distanceLabel(distance) + ' m', barX + barWidth / 2, 44, 15, PALETTE.text, 'center');
    // Stage chip and hearts.
    text(STAGES[state.stage].name.toUpperCase(), FIELD.width - 30, 22, 18, PALETTE.corn, 'right', 'bold ');
    for (let life = 0; life < LIVES; life += 1) {
      drawHeart(FIELD.width - 30 - LIVES * (HEART_SIZE + HEART_GAP) + life * (HEART_SIZE + HEART_GAP), 46, life < state.lives);
    }
    // The farmer meter: how close Hank is, under the score.
    const closeness = 1 - state.farmer.gap / FARMER.maxGap;
    const meterX = 30;
    const meterWidth = 190;
    const meterY = 84;
    context.fillStyle = PALETTE.hudBack;
    roundRect(meterX - 8, meterY - 6, meterWidth + 76, 30, 10);
    context.fill();
    text('FARMER', meterX, meterY, 14, PALETTE.muted, 'left', 'bold ');
    context.fillStyle = 'rgba(255, 255, 255, 0.2)';
    roundRect(meterX + 62, meterY + 2, meterWidth, 10, 5);
    context.fill();
    const urgent = state.farmer.gap < 110;
    context.fillStyle = urgent && Math.floor(state.elapsed * 6) % 2 === 0 ? '#ff5a3c' : '#e5534b';
    roundRect(meterX + 62, meterY + 2, Math.max(10, meterWidth * closeness), 10, 5);
    context.fill();
    if (urgent) text("HE'S CLOSE!", meterX + 62 + meterWidth + 8, meterY, 14, PALETTE.danger, 'left', 'bold ');
  }

  function drawStageBanner(state) {
    if (state.stageBanner <= 0) return;
    const alpha = Math.min(1, state.stageBanner);
    context.globalAlpha = alpha;
    text(STAGES[state.stage].name.toUpperCase(), FIELD.width / 2, 150, 54, PALETTE.text, 'center', 'bold ');
    text('The farmer cuts across — run!', FIELD.width / 2, 196, 24, PALETTE.danger, 'center', 'bold ');
    context.globalAlpha = 1;
  }

  function drawSpotted(state) {
    if (state.farmer.alarmTimer <= 0) return;
    const flash = Math.floor(state.elapsed * 8) % 2 === 0;
    if (flash) {
      text('SPOTTED!', FIELD.width / 2, 250, 64, PALETTE.danger, 'center', 'bold ');
      text('Run! He saw you!', FIELD.width / 2, 300, 26, PALETTE.text, 'center');
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, PANEL.width, height, 18);
    context.fill();
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 4;
    roundRect(x, y, PANEL.width, height, 18);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 82, 46, PALETTE.text, 'center', 'bold ');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.corn, 'center', 'bold ');
  }

  // ---------- One frame ----------

  /** Paint one frame: the world, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, time) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    // A small shake while the stumble is fresh.
    const shake = state.turkey.invulnerable > TURKEY.invulnerable - 0.22 && state.turkey.invulnerable > 0
      ? (Math.random() - 0.5) * 10
      : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shake, view.y);

    if (state.stage === 1) drawBarnBackdrop();
    else if (state.stage === 2) drawKitchenBackdrop();
    else {
      drawSky(state.scrollX);
      drawHills(state.scrollX);
      drawField(state.scrollX);
      drawFarmhouse(state.scrollX);
    }
    drawGround(state);

    for (let index = 0; index < state.hides.length; index += 1) {
      const hide = state.hides[index];
      if (hide.active) drawHide(hide, state.stage);
    }
    for (let index = 0; index < state.pickups.length; index += 1) {
      const item = state.pickups[index];
      if (item.active) drawPickup(item, time);
    }
    for (let index = 0; index < state.obstacles.length; index += 1) {
      const item = state.obstacles[index];
      if (item.active) drawObstacle(item);
    }

    // The farmer draws behind Pip; Pip draws over a haystack he is hiding in.
    drawFarmer(state);
    if (!state.turkey.hidden) drawTurkey(state.turkey);
    if (state.turkey.hidden) {
      text('Shhh… hiding!', state.turkey.x + state.turkey.width / 2, state.turkey.y - 16, 18, PALETTE.text, 'center', 'bold ');
    }

    if (screen === SCREEN_TITLE) {
      drawPanel(
        'TURKEY RUN',
        [
          'Thanksgiving morning. The oven is hot, the knife is out —',
          'and Pip the turkey is NOT going to be dinner.',
          'Run 1500 m through the farmyard, the barn and the kitchen',
          'to reach the woods. Dodge fences, ovens and carving knives.',
          'Eat corn. Hide in the hay when Hank comes looking.',
          '',
          'Jump: Space / ↑ / click    Duck & hide: ↓    Sprint: →    Slow: ←',
          'Pause: P      Mute: M',
          best > 0 ? `Best score: ${best}` : 'No best score yet — make Pip proud.',
        ],
        'Press Space or click to run',
      );
      return;
    }
    drawHud(state, best);
    drawStageBanner(state);
    drawSpotted(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The oven can wait. Pip cannot — well, actually, he can.', 'Take a breath. Hank is catching his too.'], 'Press P to keep running');
    } else if (screen === SCREEN_OVER) {
      if (state.escaped) {
        drawPanel(
          'ESCAPED TO THE WOODS!',
          [
            `Pip made it — ${Math.floor(state.distance)} m, score ${state.score}.`,
            `Dodged ${state.cleared} obstacles, ate ${state.eaten} treats, hid ${state.hidesUsed} times.`,
            state.score >= best && best > 0 ? 'A new best score!' : `Best score: ${best}`,
            'Thanksgiving is saved. This year, Hank eats tofu.',
          ],
          'Press Space or click to run again',
          PALETTE.good,
        );
      } else {
        drawPanel(
          'CAUGHT FOR DINNER!',
          [
            `Hank got Pip at ${Math.floor(state.distance)} m, score ${state.score}.`,
            `Dodged ${state.cleared} obstacles, ate ${state.eaten} treats, hid ${state.hidesUsed} times.`,
            state.score >= best && best > 0 ? 'A new best score!' : `Best score: ${best}`,
            'The oven was already warm. Next time, jump sooner.',
          ],
          'Press Space or click to try again',
          PALETTE.danger,
        );
      }
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}

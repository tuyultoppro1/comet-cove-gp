// Comet Cove GP - game state machine and main loop. Title -> countdown ->
// 3-lap race against 7 AI karts -> finish results -> race again.
import { RACERS, TOTAL_LAPS, VIEW_W, VIEW_H, makeRng, clamp, ordinal } from './config.js';
import { TRACK, buildItemBoxes, buildBoostPads, gridSlot, pointAtDistance } from './track.js';
import { createKart, stepKart, collideKarts } from './kart.js';
import { aiControl } from './ai.js';
import { updateItemBoxes, useItem, updateOils, updateShells, itemLabel } from './items.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { drawWorld } from './render.js';
import { drawRaceHud, drawCountdown, drawTitleScreen, drawPauseOverlay, drawFinishScreen } from './hud.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 42;
const audio = createAudio();

const game = {
  mode: 'title',
  karts: [],
  player: null,
  boxes: buildItemBoxes(),
  pads: buildBoostPads(),
  oils: [],
  shells: [],
  particles: [],
  skids: [],
  results: [],
  raceTime: 0,
  countdownT: 0,
  countdownStep: 4,
  banner: '',
  bannerColor: '#ffcf3f',
  bannerT: 0,
  now: 0,
  muted: false,
  shotMode: false,
  rng: makeRng(seed),
  cam: { x: 900, y: 1900, zoom: 0.92, viewW: VIEW_W, viewH: VIEW_H, halfW: 700, halfH: 400 },
};

const GRID_ORDER = [5, 0, 1, 2, 3, 4, 6, 7]; // player starts 6th, must fight up

function resetRace() {
  game.rng = makeRng(seed + Math.floor(game.now * 10));
  game.karts = RACERS.map((racer, i) => {
    const kart = createKart(racer, gridSlot(GRID_ORDER[i]), i === 0);
    kart.rank = GRID_ORDER[i] + 1;
    kart.ai.lane = (game.rng() - 0.5) * 80;
    kart.ai.laneTarget = kart.ai.lane;
    kart.padCooldownT = 0;
    return kart;
  });
  game.player = game.karts[0];
  game.boxes = buildItemBoxes();
  game.oils = [];
  game.shells = [];
  game.particles = [];
  game.skids = [];
  game.results = [];
  game.raceTime = 0;
  game.banner = '';
  game.bannerT = 0;
  snapCameraToPlayer();
}

function snapCameraToPlayer() {
  game.cam.x = game.player.x;
  game.cam.y = game.player.y;
}

function setBanner(textValue, color = '#ffcf3f', seconds = 2) {
  game.banner = textValue;
  game.bannerColor = color;
  game.bannerT = seconds;
}

function startRace() {
  resetRace();
  game.mode = 'countdown';
  game.countdownT = 3.45;
  game.countdownStep = 4;
  audio.unlock();
  audio.click();
}

function burstParticles(x, y, color, count, speed = 220, size = 5) {
  for (let i = 0; i < count; i++) {
    const a = game.rng() * Math.PI * 2;
    const v = speed * (0.3 + game.rng() * 0.7);
    game.particles.push({
      x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.55 + game.rng() * 0.4, maxLife: 0.95,
      color, size: size * (0.6 + game.rng() * 0.8),
    });
  }
}

function onItemPickup(kart, box) {
  burstParticles(box.x, box.y, '#ffe45e', 16, 200, 5);
  if (kart.isPlayer) audio.pickup();
}

function onItemHit(kart, kind, result) {
  burstParticles(kart.x, kart.y, result === 'shielded' ? '#4cc9f0' : '#ef476f', 26, 300, 6);
  if (kart.isPlayer) {
    if (result === 'shielded') { setBanner('SHIELD SAVED YOU!', '#4cc9f0'); audio.shieldPop(); }
    else if (result === 'spun') { setBanner(kind === 'oil' ? 'OIL SLICK!' : 'SEEKER HIT!', '#ef476f'); audio.hit(); }
  } else if (result === 'spun') {
    setBanner(`${kart.name} SPUN OUT!`, '#ffffff', 1.4);
  }
}

function fireItem(kart) {
  const kind = useItem(game, kart);
  if (!kind) return;
  if (kart.isPlayer) {
    setBanner(itemLabel(kind).toUpperCase() + '!', '#ffffff', 1.3);
    if (kind === 'boost' || kind === 'nova') audio.boost();
    else if (kind === 'shield') audio.shieldPop();
    else audio.click();
  }
  if (kind === 'boost' || kind === 'nova') {
    burstParticles(kart.x, kart.y, '#4cc9f0', 18, 260, 5);
  }
}

function updateRanks() {
  const sorted = [...game.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((kart, i) => { kart.rank = i + 1; });
  return sorted;
}

function checkLapAndFinish(kart) {
  const lap = clamp(Math.floor(kart.progress / TRACK.length) + 1, 1, TOTAL_LAPS);
  if (lap > kart.lap && !kart.finished) {
    const lapTime = game.raceTime - kart.lapStartT;
    kart.lapStartT = game.raceTime;
    kart.lastLap = lapTime;
    kart.lapTimes.push(lapTime);
    if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
    kart.lap = lap;
    if (kart.isPlayer) {
      audio.lap();
      setBanner(lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${lap}/${TOTAL_LAPS}`, '#ffcf3f', 2.2);
    }
  }
  if (!kart.finished && kart.progress >= TRACK.length * TOTAL_LAPS) {
    kart.finished = true;
    kart.finishTime = game.raceTime;
    if (!kart.bestLap) kart.bestLap = game.raceTime / TOTAL_LAPS;
    game.results.push(kart);
    burstParticles(kart.x, kart.y, kart.color, 40, 340, 6);
    if (kart.isPlayer) finishRace();
    else if (game.results.length === 1) setBanner(`${kart.name} FINISHED FIRST`, '#ffffff', 2);
  }
}

function finishRace() {
  const rest = game.karts
    .filter((k) => !game.results.includes(k))
    .sort((a, b) => b.progress - a.progress);
  game.results = [...game.results, ...rest];
  game.results.forEach((kart, i) => { kart.rank = i + 1; });
  game.mode = 'finish';
  audio.finish();
  const colors = ['#ef476f', '#ffcf3f', '#06d6a0', '#4cc9f0', '#9b5de5'];
  for (let i = 0; i < 90; i++) {
    game.particles.push({
      x: game.player.x + (game.rng() - 0.5) * 900,
      y: game.player.y - 320 + game.rng() * 200,
      vx: (game.rng() - 0.5) * 90, vy: 120 + game.rng() * 160,
      life: 2.2, maxLife: 2.2,
      color: colors[i % colors.length], size: 4 + game.rng() * 4,
    });
  }
}

function stepRace(dt, playerControl) {
  game.raceTime += dt;
  for (const kart of game.karts) {
    if (kart.padCooldownT > 0) kart.padCooldownT -= dt;
    let control;
    if (kart.isPlayer) {
      control = playerControl;
      if (control.useItem) fireItem(kart);
    } else if (kart.finished) {
      control = aiControl(kart, game, dt); // victory lap cruise
      control.gas = kart.speedF < 300;
    } else {
      control = aiControl(kart, game, dt);
      if (control.useItem) fireItem(kart);
    }
    const wasItem = kart.item;
    const events = stepKart(kart, control, dt);
    if (!wasItem && kart.item && kart.isPlayer) audio.itemReady();
    for (const event of events) {
      if (event === 'driftBoost') {
        burstParticles(kart.x, kart.y, '#4cc9f0', 14, 240, 5);
        if (kart.isPlayer) audio.driftBoost();
      } else if (event === 'fenceHit' && kart.isPlayer) {
        audio.bump();
      }
    }
    // Boost pads.
    if (kart.padCooldownT <= 0) {
      for (const pad of game.pads) {
        if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 64) {
          kart.boostT = Math.max(kart.boostT, 0.95);
          kart.padCooldownT = 1.2;
          burstParticles(kart.x, kart.y, '#4cc9f0', 12, 220, 5);
          if (kart.isPlayer) audio.boost();
          break;
        }
      }
    }
    // Drift sparks, skid marks, offroad dust, boost trail.
    if (kart.driftActive && kart.speedF > 180) {
      const sparkColor = kart.driftCharge > 0.45 ? '#4cc9f0' : '#ff9f1c';
      const rx = kart.x - Math.cos(kart.angle) * 30;
      const ry = kart.y - Math.sin(kart.angle) * 30;
      game.particles.push({
        x: rx + (game.rng() - 0.5) * 30, y: ry + (game.rng() - 0.5) * 30,
        vx: -kart.vx * 0.25, vy: -kart.vy * 0.25,
        life: 0.4, maxLife: 0.4, color: sparkColor, size: 4.5,
      });
      game.skids.push({
        x1: rx - Math.sin(kart.angle) * -22, y1: ry + Math.cos(kart.angle) * -22,
        x2: rx - kart.vx * dt - Math.sin(kart.angle) * -22,
        y2: ry - kart.vy * dt + Math.cos(kart.angle) * -22,
      });
      if (game.skids.length > 900) game.skids.splice(0, game.skids.length - 900);
    }
    if (kart.offroad && Math.abs(kart.speedF) > 120 && game.rng() < 0.55) {
      game.particles.push({
        x: kart.x - Math.cos(kart.angle) * 28, y: kart.y - Math.sin(kart.angle) * 28,
        vx: (game.rng() - 0.5) * 80, vy: (game.rng() - 0.5) * 80,
        life: 0.7, maxLife: 0.7, color: 'rgba(160,130,80,0.8)', size: 7, grow: true,
      });
    }
    if (kart.novaT > 0 && game.rng() < 0.8) {
      const hues = ['#ef476f', '#ffcf3f', '#06d6a0', '#4cc9f0'];
      game.particles.push({
        x: kart.x - Math.cos(kart.angle) * 36, y: kart.y - Math.sin(kart.angle) * 36,
        vx: 0, vy: 0, life: 0.5, maxLife: 0.5,
        color: hues[(game.now * 10 | 0) % hues.length], size: 7,
      });
    }
    checkLapAndFinish(kart);
    if (game.mode === 'finish') return;
  }
  for (const event of collideKarts(game.karts)) {
    if (event.strength > 130 && (event.a.isPlayer || event.b.isPlayer)) audio.bump();
  }
  updateItemBoxes(game, dt, onItemPickup);
  updateOils(game, dt, onItemHit);
  updateShells(game, dt, onItemHit);
  updateRanks();
}

function stepCountdown(dt) {
  game.countdownT -= dt;
  const step = Math.ceil(game.countdownT - 0.25);
  if (step < game.countdownStep && step >= 0) {
    game.countdownStep = step;
    audio.countdownBeep(step === 0);
    if (step === 0) {
      game.mode = 'race';
      setBanner('GO!', '#06d6a0', 1.1);
      for (const kart of game.karts) kart.lapStartT = 0;
    }
  }
}

function updateParticles(dt) {
  for (const p of game.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-2.2 * dt);
    p.vy *= Math.exp(-2.2 * dt);
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

function updateCamera(dt) {
  const cam = game.cam;
  if (game.camOverride) {
    cam.x = game.camOverride.x;
    cam.y = game.camOverride.y;
    cam.zoom = game.camOverride.zoom;
  } else if (game.mode === 'title') {
    // Slow orbit over the grid and start straight behind the title.
    const t = game.now * 0.05;
    cam.x = 1050 + Math.cos(t) * 260;
    cam.y = 1780 + Math.sin(t * 1.3) * 130;
    cam.zoom += (0.78 - cam.zoom) * Math.min(1, dt * 2);
  } else {
    const p = game.player;
    const lookX = p.x + p.vx * 0.34;
    const lookY = p.y + p.vy * 0.34;
    const follow = game.shotMode ? 1 : Math.min(1, dt * 5.2);
    cam.x += (lookX - cam.x) * follow;
    cam.y += (lookY - cam.y) * follow;
    const targetZoom = p.boostT > 0 ? 0.94 : 1.0;
    cam.zoom += (targetZoom - cam.zoom) * Math.min(1, dt * 2.4);
  }
  cam.halfW = VIEW_W / 2 / cam.zoom;
  cam.halfH = VIEW_H / 2 / cam.zoom;
}

const input = createInput({
  onPause() {
    if (game.mode === 'race' || game.mode === 'countdown') {
      game.pausedFrom = game.mode;
      game.mode = 'paused';
    } else if (game.mode === 'paused') {
      game.mode = game.pausedFrom || 'race';
    }
  },
  onMute() {
    game.muted = audio.toggleMute();
  },
  onConfirm() {
    if (game.mode === 'title' || game.mode === 'finish') startRace();
    else if (game.mode === 'paused') startRace();
  },
  onAnyKey() {
    audio.unlock();
  },
});

canvas.addEventListener('pointerdown', () => {
  audio.unlock();
  if (game.mode === 'title' || game.mode === 'finish') startRace();
});

resetRace();
game.mode = 'title';
const shot = params.get('shot');
if (shot) {
  stageShot(game, shot);
  snapCameraToPlayer();
  if (shot === 'title') { game.cam.x = 1050; game.cam.y = 1780; game.cam.zoom = 0.78; }
  updateCamera(10);
}

let lastTimestamp = performance.now();
let accumulator = 0;
function frame(timestamp) {
  requestAnimationFrame(frame);
  const dt = clamp((timestamp - lastTimestamp) / 1000, 0, 0.1);
  lastTimestamp = timestamp;
  game.now += dt;
  if (game.bannerT > 0) game.bannerT -= dt;

  if (!game.shotMode) {
    if (game.mode === 'race') {
      accumulator += dt;
      const step = 1 / 60;
      let guard = 0;
      while (accumulator >= step && guard++ < 6 && game.mode === 'race') {
        stepRace(step, input.readControl());
        accumulator -= step;
      }
      if (guard >= 6) accumulator = 0;
    } else if (game.mode === 'countdown') {
      stepCountdown(dt);
      input.readControl(); // drain queued presses
    } else {
      input.readControl();
    }
    updateParticles(dt);
  }
  updateCamera(game.shotMode ? 10 : dt);
  audio.updateEngine(game.player.speedF / 468, game.mode === 'race', dt);

  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawWorld(ctx, game, game.cam, game.now);
  if (game.mode === 'title') drawTitleScreen(ctx, game, VIEW_W, VIEW_H, game.now);
  else if (game.mode === 'countdown') drawCountdown(ctx, game, VIEW_W, VIEW_H);
  else if (game.mode === 'finish') drawFinishScreen(ctx, game, VIEW_W, VIEW_H, game.now);
  else {
    drawRaceHud(ctx, game, VIEW_W, VIEW_H, game.now);
    if (game.mode === 'paused') drawPauseOverlay(ctx, VIEW_W, VIEW_H);
  }
}
requestAnimationFrame(frame);

// Debug/playtest hook: lets automated checks drive the real game state.
window.__game = {
  game,
  startRace,
  ordinal,
  teleportPlayer(progress, lane = 0) {
    const p = game.player;
    const spot = pointAtDistance(progress, lane);
    p.x = spot.x; p.y = spot.y; p.angle = spot.angle;
    p.vx = spot.tx * 420; p.vy = spot.ty * 420;
    p.progress = progress;
    p.lap = Math.min(TOTAL_LAPS, Math.floor(progress / TRACK.length) + 1);
    return p;
  },
  trackLength: TRACK.length,
};

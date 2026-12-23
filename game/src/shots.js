// Deterministic screenshot staging (?shot=race|grid|item|finish|title).
// Each scene arranges the real game state - karts, items, HUD values - so a
// plain browser render shows the game at its most complete. Normal play
// never takes this path.
import { TRACK, pointAtDistance, gridSlot } from './track.js';

function placeKart(kart, progress, lane, speedF = 430) {
  const p = pointAtDistance(progress, lane);
  kart.x = p.x;
  kart.y = p.y;
  kart.angle = p.angle;
  kart.vx = p.tx * speedF;
  kart.vy = p.ty * speedF;
  kart.speedF = speedF;
  kart.progress = progress;
  kart.lap = Math.min(3, Math.floor(progress / TRACK.length) + 1);
}

function rankByProgress(game) {
  [...game.karts]
    .sort((a, b) => b.progress - a.progress)
    .forEach((kart, i) => { kart.rank = i + 1; });
}

function sparkTrail(game, kart, color, count = 26) {
  for (let i = 0; i < count; i++) {
    const back = i * 7;
    game.particles.push({
      x: kart.x - Math.cos(kart.angle) * (30 + back) + (i % 5 - 2) * 7,
      y: kart.y - Math.sin(kart.angle) * (30 + back) + (i % 3 - 1) * 9,
      vx: 0, vy: 0, life: 0.9 - i * 0.02, maxLife: 0.9,
      color: i % 3 ? color : '#ffffff', size: 5 - i * 0.08,
    });
  }
  for (let i = 0; i < 9; i++) {
    const d = i * 26;
    game.skids.push({
      x1: kart.x - Math.cos(kart.angle) * d - Math.sin(kart.angle) * -22,
      y1: kart.y - Math.sin(kart.angle) * d + Math.cos(kart.angle) * -22,
      x2: kart.x - Math.cos(kart.angle) * (d + 24) - Math.sin(kart.angle) * -22,
      y2: kart.y - Math.sin(kart.angle) * (d + 24) + Math.cos(kart.angle) * -22,
    });
  }
}

export function stageShot(game, name) {
  const L = TRACK.length;
  game.shotMode = true;
  if (name === 'title') {
    game.mode = 'title';
    game.karts.forEach((kart, i) => {
      const slot = gridSlot(i);
      kart.x = slot.x; kart.y = slot.y; kart.angle = slot.angle;
      kart.progress = slot.progress; kart.rank = i + 1;
    });
    return;
  }
  if (name === 'grid') {
    game.mode = 'countdown';
    game.countdownT = 1.32;
    game.raceTime = 0;
    const order = [5, 0, 1, 2, 3, 4, 6, 7]; // player starts 6th on the grid
    game.karts.forEach((kart, i) => {
      const slot = gridSlot(order[i]);
      kart.x = slot.x; kart.y = slot.y; kart.angle = slot.angle;
      kart.progress = slot.progress;
      kart.speedF = 0; kart.vx = 0; kart.vy = 0;
    });
    rankByProgress(game);
    // Frame the whole grid and the gantry ahead of it.
    const front = pointAtDistance(-40, 0);
    game.camOverride = { x: front.x - 10, y: front.y - 70, zoom: 0.9 };
    return;
  }
  if (name === 'item') {
    // Mid-race drift through an item row, Seeker Shell in hand.
    game.mode = 'race';
    game.raceTime = 83.4;
    const base = L * 1.505;
    const lanes = [8, -58, 55, -20, 72, -80, 30, -44];
    const gaps = [0, 150, -120, 300, -260, -420, 470, -600];
    game.karts.forEach((kart, i) => placeKart(kart, base + gaps[i], lanes[i], 455 - i * 6));
    const player = game.player;
    player.item = 'seeker';
    player.driftActive = true;
    player.driftCharge = 1.05;
    player.angle += 0.38;
    player.bestLap = 41.2;
    game.karts[1].shieldT = 6;
    game.karts[3].item = 'boost';
    const ahead = pointAtDistance(base + 330, -30);
    game.shells.push({
      x: ahead.x, y: ahead.y,
      vx: ahead.tx * 700, vy: ahead.ty * 700,
      owner: game.karts[2], target: game.karts[3], age: 1, life: 7,
    });
    const oilSpot = pointAtDistance(base - 210, 34);
    game.oils.push({ x: oilSpot.x, y: oilSpot.y, owner: game.karts[4], age: 3, life: 26 });
    sparkTrail(game, player, '#4cc9f0', 30);
    game.banner = 'DRIFT BOOST READY!';
    game.bannerColor = '#4cc9f0';
    game.bannerT = 2;
    rankByProgress(game);
    return;
  }
  if (name === 'finish') {
    game.mode = 'finish';
    game.raceTime = 126.8;
    const base = L * 3;
    const gaps = [60, -40, -170, -320, -480, -650, -830, -1020];
    const lanes = [0, -56, 52, -24, 70, -74, 30, -40];
    game.karts.forEach((kart, i) => {
      placeKart(kart, base + gaps[i], lanes[i], 300);
      kart.finished = i < 5;
      kart.finishTime = i < 5 ? 124.6 + i * 2.7 : null;
      kart.bestLap = 40.1 + i * 0.8;
    });
    game.player.finishTime = 124.6;
    game.player.bestLap = 40.1;
    rankByProgress(game);
    game.results = [...game.karts].sort((a, b) => a.rank - b.rank);
    // Confetti over the line.
    const colors = ['#ef476f', '#ffcf3f', '#06d6a0', '#4cc9f0', '#9b5de5'];
    for (let i = 0; i < 130; i++) {
      game.particles.push({
        x: game.player.x - 420 + (i * 37) % 900,
        y: game.player.y - 300 + (i * 53) % 520,
        vx: 0, vy: 0, life: 1, maxLife: 1,
        color: colors[i % colors.length], size: 4 + (i % 3),
      });
    }
    return;
  }
  // Default 'race': the cover - final lap, boosting through the pack toward
  // an item row with the start gantry and grandstand in frame.
  game.mode = 'race';
  game.raceTime = 112.7;
  const base = L * 2.052;
  const lanes = [-6, 58, -64, 26, -34, 76, -82, 44];
  const gaps = [0, 165, 320, -150, -310, -470, -640, -820];
  game.karts.forEach((kart, i) => placeKart(kart, base + gaps[i], lanes[i], 500 - Math.abs(gaps[i]) * 0.04));
  const player = game.player;
  player.item = 'boost';
  player.boostT = 1.2;
  player.speedF = 585;
  player.bestLap = 40.8;
  game.karts[1].shieldT = 7;
  game.karts[2].item = 'nova';
  game.karts[4].driftActive = true;
  game.karts[4].driftCharge = 0.8;
  game.karts[4].angle += 0.3;
  const shellSpot = pointAtDistance(base + 430, 20);
  game.shells.push({
    x: shellSpot.x, y: shellSpot.y,
    vx: shellSpot.tx * 720, vy: shellSpot.ty * 720,
    owner: game.karts[1], target: game.karts[2], age: 1, life: 7,
  });
  const oilSpot = pointAtDistance(base - 260, -40);
  game.oils.push({ x: oilSpot.x, y: oilSpot.y, owner: game.karts[5], age: 2, life: 26 });
  sparkTrail(game, game.karts[4], '#ff9f1c', 22);
  sparkTrail(game, player, '#4cc9f0', 18);
  game.banner = 'FINAL LAP!';
  game.bannerColor = '#ffcf3f';
  game.bannerT = 2;
  rankByProgress(game);
}

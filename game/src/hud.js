// Heads-up display and screens: position/lap/time plates, item slot,
// speedometer, standings tower, minimap, countdown, title, pause and the
// finish results table. Drawn in screen space over the world.
import { GAME_TITLE, GAME_SUBTITLE, TOTAL_LAPS, ITEMS, ITEM_KINDS, clamp, formatRaceTime, ordinal } from './config.js';
import { TRACK, WORLD } from './track.js';

const FONT = 'system-ui, sans-serif';

function plate(ctx, x, y, w, h, radius = 14) {
  ctx.fillStyle = 'rgba(18,26,38,0.82)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, radius); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx, value, x, y, size, color = '#ffffff', align = 'left', weight = 800) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

export function drawStandingsTower(ctx, game) {
  const sorted = [...game.karts].sort((a, b) => a.rank - b.rank);
  plate(ctx, 18, 18, 196, 34 + sorted.length * 30);
  text(ctx, 'STANDINGS', 34, 38, 15, '#ffcf3f');
  sorted.forEach((kart, i) => {
    const y = 72 + i * 30;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,207,63,0.25)';
      ctx.beginPath(); ctx.roundRect(26, y - 13, 180, 26, 8); ctx.fill();
    }
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.roundRect(34, y - 9, 18, 18, 5); ctx.fill();
    text(ctx, `${kart.rank}. ${kart.name}`, 60, y + 1, 16, kart.isPlayer ? '#ffcf3f' : '#ffffff');
    if (kart.finished) text(ctx, '🏁', 196, y + 1, 15, '#ffffff', 'right');
  });
}

export function drawMinimap(ctx, game, viewW) {
  const w = 248, h = 178;
  const x = viewW - w - 18, y = 18;
  plate(ctx, x, y, w, h);
  const sx = (wx) => x + 14 + (wx / WORLD.maxX) * (w - 28);
  const sy = (wy) => y + 12 + (wy / WORLD.maxY) * (h - 24);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  TRACK.samples.forEach((s, i) => {
    if (i % 6) return;
    if (i === 0) ctx.moveTo(sx(s.x), sy(s.y)); else ctx.lineTo(sx(s.x), sy(s.y));
  });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = '#454b57';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Start tick.
  const start = TRACK.samples[0];
  ctx.fillStyle = '#ffcf3f';
  ctx.fillRect(sx(start.x) - 3, sy(start.y) - 8, 6, 16);
  for (const kart of game.karts) {
    if (kart.isPlayer) continue;
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(sx(kart.x), sy(kart.y), 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  const p = game.player;
  ctx.fillStyle = '#ffcf3f';
  ctx.strokeStyle = '#17202b';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

export function drawItemSlot(ctx, game, viewW, viewH, now) {
  const size = 104;
  const x = viewW - size - 22, y = viewH - size - 22;
  const player = game.player;
  ctx.save();
  plate(ctx, x, y, size, size, 18);
  text(ctx, 'ITEM', x + size / 2, y + 17, 14, '#9fb3c8', 'center');
  if (player.itemSpinT > 0) {
    // Roulette: cycle icons fast until the item lands.
    const kind = ITEM_KINDS[Math.floor(now * 14) % ITEM_KINDS.length];
    text(ctx, ITEMS[kind].icon, x + size / 2, y + 56, 44, ITEMS[kind].color, 'center', 900);
    text(ctx, '···', x + size / 2, y + 88, 16, '#ffffff', 'center');
  } else if (player.item) {
    const item = ITEMS[player.item];
    const pulse = 1 + Math.sin(now * 6) * 0.06;
    ctx.translate(x + size / 2, y + 54);
    ctx.scale(pulse, pulse);
    text(ctx, item.icon, 0, 0, 46, item.color, 'center', 900);
    ctx.restore();
    ctx.save();
    text(ctx, item.label, x + size / 2, y + 88, 14.5, '#ffffff', 'center');
    text(ctx, 'SPACE', x + size / 2, y - 14, 13, '#ffcf3f', 'center');
  } else {
    text(ctx, '?', x + size / 2, y + 58, 40, 'rgba(255,255,255,0.35)', 'center', 900);
    text(ctx, 'grab a box', x + size / 2, y + 88, 13, '#9fb3c8', 'center');
  }
  ctx.restore();
}

export function drawSpeedometer(ctx, game, viewH) {
  const cx = 104, cy = viewH - 96, r = 76;
  ctx.save();
  ctx.fillStyle = 'rgba(18,26,38,0.82)';
  ctx.beginPath(); ctx.arc(cx, cy, r + 12, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const kmh = Math.abs(game.player.speedF) * 0.36;
  const ratio = clamp(kmh / 240, 0, 1);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, r - 12, Math.PI * 0.78, Math.PI * 2.22); ctx.stroke();
  ctx.strokeStyle = game.player.boostT > 0 ? '#4cc9f0' : '#ff9f1c';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 12, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * ratio));
  ctx.stroke();
  text(ctx, String(Math.round(kmh)), cx, cy - 8, 44, '#ffffff', 'center', 900);
  text(ctx, 'km/h', cx, cy + 26, 16, '#9fb3c8', 'center');
  if (game.player.driftActive) {
    const charge = clamp(game.player.driftCharge / 1.1, 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath(); ctx.roundRect(cx - 52, cy + 44, 104, 10, 5); ctx.fill();
    ctx.fillStyle = charge >= 0.45 / 1.1 ? '#4cc9f0' : '#ffcf3f';
    ctx.beginPath(); ctx.roundRect(cx - 52, cy + 44, 104 * charge, 10, 5); ctx.fill();
    text(ctx, 'DRIFT', cx, cy + 66, 12, '#ffcf3f', 'center');
  }
  ctx.restore();
}

export function drawRaceHud(ctx, game, viewW, viewH, now) {
  const player = game.player;
  // Big position + lap plate, top center.
  plate(ctx, viewW / 2 - 190, 16, 380, 84, 18);
  text(ctx, ordinal(player.rank), viewW / 2 - 96, 50, 52, '#ffcf3f', 'center', 900);
  text(ctx, 'of 8', viewW / 2 - 96, 84, 16, '#9fb3c8', 'center');
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(viewW / 2 - 34, 30, 2, 56);
  text(ctx, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, viewW / 2 + 74, 44, 32, '#ffffff', 'center', 900);
  text(ctx, formatRaceTime(game.raceTime), viewW / 2 + 74, 80, 20, '#9fb3c8', 'center');
  if (player.bestLap) {
    text(ctx, `BEST ${formatRaceTime(player.bestLap)}`, viewW / 2, 122, 16, '#06d6a0', 'center');
  }
  drawStandingsTower(ctx, game);
  drawMinimap(ctx, game, viewW);
  drawItemSlot(ctx, game, viewW, viewH, now);
  drawSpeedometer(ctx, game, viewH);
  if (game.muted) text(ctx, 'MUTED (M)', viewW - 26, viewH - 150, 15, '#ef476f', 'right');
  // Transient center banner (FINAL LAP!, item hits, position changes).
  if (game.banner && game.bannerT > 0) {
    const alpha = clamp(game.bannerT / 0.4, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.save();
    ctx.translate(viewW / 2, viewH * 0.30);
    const scale = 1 + Math.max(0, game.bannerT - 1.7) * 0.5;
    ctx.scale(scale, scale);
    ctx.font = `900 54px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(18,26,38,0.9)';
    ctx.strokeText(game.banner, 0, 0);
    ctx.fillStyle = game.bannerColor || '#ffcf3f';
    ctx.fillText(game.banner, 0, 0);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

export function drawCountdown(ctx, game, viewW, viewH) {
  drawRaceHud(ctx, game, viewW, viewH, game.now);
  const t = game.countdownT;
  const label = t > 0.25 ? String(Math.ceil(t - 0.25)) : 'GO!';
  const frac = 1 - ((t - 0.25) % 1);
  ctx.save();
  ctx.translate(viewW / 2, viewH * 0.40);
  const scale = label === 'GO!' ? 1.15 : 0.8 + frac * 0.45;
  ctx.scale(scale, scale);
  ctx.font = `900 118px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 18;
  ctx.strokeStyle = 'rgba(18,26,38,0.92)';
  ctx.strokeText(label, 0, 0);
  ctx.fillStyle = label === 'GO!' ? '#06d6a0' : '#ffcf3f';
  ctx.fillText(label, 0, 0);
  ctx.restore();
  // Start lights.
  for (let i = 0; i < 3; i++) {
    const lit = label === 'GO!' || Math.ceil(t - 0.25) <= 3 - i;
    ctx.fillStyle = 'rgba(18,26,38,0.9)';
    ctx.beginPath(); ctx.arc(viewW / 2 - 70 + i * 70, viewH * 0.40 - 128, 27, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = lit ? (label === 'GO!' ? '#06d6a0' : '#e63946') : 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(viewW / 2 - 70 + i * 70, viewH * 0.40 - 128, 20, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawTitleScreen(ctx, game, viewW, viewH, now) {
  const grad = ctx.createLinearGradient(0, 0, 0, viewH);
  grad.addColorStop(0, 'rgba(10,24,48,0.25)');
  grad.addColorStop(0.65, 'rgba(10,24,48,0.55)');
  grad.addColorStop(1, 'rgba(10,24,48,0.88)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.save();
  ctx.translate(viewW / 2, 148);
  ctx.rotate(-0.02);
  ctx.font = `900 104px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#17202b';
  ctx.strokeText(GAME_TITLE, 0, 0);
  const titleGrad = ctx.createLinearGradient(-380, 0, 380, 0);
  titleGrad.addColorStop(0, '#ffcf3f');
  titleGrad.addColorStop(0.5, '#ff9f1c');
  titleGrad.addColorStop(1, '#ef476f');
  ctx.fillStyle = titleGrad;
  ctx.fillText(GAME_TITLE, 0, 0);
  ctx.restore();
  text(ctx, GAME_SUBTITLE + '  ·  3 laps  ·  8 karts  ·  items, drifts and one sneaky shortcut', viewW / 2, 222, 21, '#ffffff', 'center');

  // Racer roster chips.
  game.karts.forEach((kart, i) => {
    const x = viewW / 2 - 4 * 118 + i * 118 + 8;
    const y = 262;
    plate(ctx, x, y, 104, 58, 12);
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.roundRect(x + 10, y + 10, 26, 26, 7); ctx.fill();
    text(ctx, kart.name, x + 66, y + 24, 15, kart.isPlayer ? '#ffcf3f' : '#ffffff', 'center');
    text(ctx, kart.isPlayer ? 'that is you' : kart.pilot, x + 52, y + 46, 12.5, '#9fb3c8', 'center');
  });

  // Controls card.
  plate(ctx, viewW / 2 - 330, 356, 660, 168, 18);
  const rows = [
    ['W A S D / ← ↑ ↓ →', 'drive and steer'],
    ['SHIFT (hold in a bend)', 'drift — release for a boost'],
    ['SPACE / E', 'fire your item (grab a ? box first)'],
    ['P pause · M mute', 'grass is slow, sand shortcut is risky'],
  ];
  rows.forEach(([keys, what], i) => {
    const y = 392 + i * 36;
    text(ctx, keys, viewW / 2 - 300, y, 19, '#ffcf3f', 'left');
    text(ctx, what, viewW / 2 + 30, y, 19, '#ffffff', 'left');
  });

  // Start button (also Enter / click anywhere).
  const pulse = 1 + Math.sin(now * 4) * 0.03;
  ctx.save();
  ctx.translate(viewW / 2, 606);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#06d6a0';
  ctx.beginPath(); ctx.roundRect(-190, -42, 380, 84, 22); ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.stroke();
  text(ctx, '▶  START RACE', 0, 2, 38, '#0b2e24', 'center', 900);
  ctx.restore();
  text(ctx, 'or press Enter', viewW / 2, 672, 16, '#9fb3c8', 'center');
}

export function drawPauseOverlay(ctx, viewW, viewH) {
  ctx.fillStyle = 'rgba(10,18,32,0.62)';
  ctx.fillRect(0, 0, viewW, viewH);
  plate(ctx, viewW / 2 - 240, viewH / 2 - 150, 480, 300, 22);
  text(ctx, 'PAUSED', viewW / 2, viewH / 2 - 96, 54, '#ffcf3f', 'center', 900);
  text(ctx, 'P / Esc — resume', viewW / 2, viewH / 2 - 24, 22, '#ffffff', 'center');
  text(ctx, 'Enter — restart race', viewW / 2, viewH / 2 + 22, 22, '#ffffff', 'center');
  text(ctx, 'WASD drive · Shift drift · Space item · M mute', viewW / 2, viewH / 2 + 84, 17, '#9fb3c8', 'center');
}

export function drawFinishScreen(ctx, game, viewW, viewH, now) {
  ctx.fillStyle = 'rgba(10,18,32,0.55)';
  ctx.fillRect(0, 0, viewW, viewH);
  const player = game.player;
  const headline = player.rank === 1 ? '🏆 YOU WIN!' : `FINISH — ${ordinal(player.rank)}`;
  ctx.save();
  ctx.translate(viewW / 2, 96);
  ctx.font = `900 76px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#17202b';
  ctx.strokeText(headline, 0, 0);
  ctx.fillStyle = player.rank === 1 ? '#ffe45e' : '#ffffff';
  ctx.fillText(headline, 0, 0);
  ctx.restore();
  text(ctx, `Your time ${formatRaceTime(player.finishTime)} · best lap ${formatRaceTime(player.bestLap)}`, viewW / 2, 152, 22, '#ffcf3f', 'center');

  plate(ctx, viewW / 2 - 320, 188, 640, 58 + game.results.length * 44, 20);
  text(ctx, 'RESULTS — COMET COVE GP', viewW / 2, 222, 20, '#9fb3c8', 'center');
  game.results.forEach((kart, i) => {
    const y = 268 + i * 44;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,207,63,0.28)';
      ctx.beginPath(); ctx.roundRect(viewW / 2 - 300, y - 19, 600, 38, 10); ctx.fill();
    }
    text(ctx, ordinal(i + 1), viewW / 2 - 268, y, 24, i === 0 ? '#ffe45e' : '#ffffff', 'left', 900);
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.roundRect(viewW / 2 - 196, y - 13, 26, 26, 7); ctx.fill();
    text(ctx, kart.name, viewW / 2 - 156, y, 24, kart.isPlayer ? '#ffcf3f' : '#ffffff', 'left');
    const detail = kart.finishTime != null
      ? formatRaceTime(kart.finishTime)
      : `+${Math.max(0, Math.round((game.results[0].progress - kart.progress) / 46))} m`;
    text(ctx, detail, viewW / 2 + 268, y, 22, '#9fb3c8', 'right');
    if (i === 0) text(ctx, '🏆', viewW / 2 + 150, y, 24, '#ffe45e', 'center');
  });

  const pulse = 1 + Math.sin(now * 4) * 0.03;
  ctx.save();
  ctx.translate(viewW / 2, viewH - 78);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#06d6a0';
  ctx.beginPath(); ctx.roundRect(-200, -38, 400, 76, 20); ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.stroke();
  text(ctx, '↻  RACE AGAIN (Enter)', 0, 2, 30, '#0b2e24', 'center', 900);
  ctx.restore();
}

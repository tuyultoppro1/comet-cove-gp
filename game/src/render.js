// Canvas rendering: the cove circuit (grass, pond, kerbs, asphalt, shortcut,
// fences, trees, lighthouse, grandstand), karts with drivers, item boxes,
// oil, shells and particles. Everything is drawn with paths - no images.
import { PALETTE, ITEMS, makeRng, clamp } from './config.js';
import { TRACK, TRACK_HALF_WIDTH, SHORTCUT_POINTS, SHORTCUT_HALF_WIDTH, nearestOnTrack, distanceToShortcut, pointAtDistance } from './track.js';

// --- deterministic scenery, kept clear of the racing surface ---------------
function scatterScenery() {
  const rng = makeRng(20261222);
  const trees = [];
  let guard = 0;
  while (trees.length < 240 && guard++ < 4000) {
    const x = 60 + rng() * 3180;
    const y = 60 + rng() * 2230;
    if (nearestOnTrack(x, y).dist < TRACK_HALF_WIDTH + 95) continue;
    if (distanceToShortcut(x, y) < SHORTCUT_HALF_WIDTH + 70) continue;
    if (Math.hypot((x - 1620) / 430, (y - 1180) / 300) < 1.15) continue; // pond
    trees.push({ x, y, r: 20 + rng() * 26, pine: rng() < 0.45, hue: rng() });
  }
  const flowers = [];
  guard = 0;
  while (flowers.length < 260 && guard++ < 3000) {
    const x = 40 + rng() * 3220;
    const y = 40 + rng() * 2270;
    if (nearestOnTrack(x, y).dist < TRACK_HALF_WIDTH + 26) continue;
    flowers.push({ x, y, c: ['#ffd166', '#ef476f', '#ffffff', '#c77dff'][flowers.length % 4] });
  }
  return { trees, flowers };
}
const SCENERY = scatterScenery();

function inView(cam, x, y, pad = 90) {
  return Math.abs(x - cam.x) < cam.halfW + pad && Math.abs(y - cam.y) < cam.halfH + pad;
}

function traceCenterline(ctx, sideOffset = 0) {
  const { samples } = TRACK;
  ctx.beginPath();
  for (let i = 0; i < samples.length; i += 2) {
    const s = samples[i];
    const x = s.x + s.nx * sideOffset;
    const y = s.y + s.ny * sideOffset;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawGround(ctx, cam) {
  ctx.fillStyle = PALETTE.grassA;
  ctx.fillRect(cam.x - cam.halfW - 40, cam.y - cam.halfH - 40, cam.halfW * 2 + 80, cam.halfH * 2 + 80);
  // Mowed checker stripes.
  const tile = 170;
  ctx.fillStyle = PALETTE.grassB;
  const x0 = Math.floor((cam.x - cam.halfW) / tile) * tile;
  const y0 = Math.floor((cam.y - cam.halfH) / tile) * tile;
  for (let x = x0; x < cam.x + cam.halfW + tile; x += tile) {
    for (let y = y0; y < cam.y + cam.halfH + tile; y += tile) {
      if (((x / tile) + (y / tile)) % 2 === 0) ctx.fillRect(x, y, tile, tile);
    }
  }
  // The cove pond with a sandy beach rim.
  ctx.save();
  ctx.translate(1620, 1180);
  ctx.fillStyle = PALETTE.sand;
  ctx.beginPath(); ctx.ellipse(0, 0, 452, 322, -0.18, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.water;
  ctx.beginPath(); ctx.ellipse(0, 0, 424, 296, -0.18, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.waterDeep;
  ctx.beginPath(); ctx.ellipse(-60, 30, 300, 190, -0.18, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(-140 + i * 70, -90 + (i % 3) * 80, 44, 13, -0.18, 0.3, Math.PI - 0.3);
    ctx.stroke();
  }
  ctx.restore();
  for (const f of SCENERY.flowers) {
    if (!inView(cam, f.x, f.y, 20)) continue;
    ctx.fillStyle = f.c;
    ctx.beginPath(); ctx.arc(f.x, f.y, 4, 0, Math.PI * 2); ctx.fill();
  }
}

function drawShortcut(ctx) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const trace = () => {
    ctx.beginPath();
    SHORTCUT_POINTS.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  };
  trace();
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = SHORTCUT_HALF_WIDTH * 2 + 22;
  ctx.stroke();
  trace();
  ctx.strokeStyle = PALETTE.sand;
  ctx.lineWidth = SHORTCUT_HALF_WIDTH * 2;
  ctx.stroke();
  // Tire tracks worn into the sand.
  ctx.strokeStyle = 'rgba(150,116,64,0.5)';
  ctx.lineWidth = 7;
  ctx.setLineDash([26, 30]);
  trace(); ctx.stroke();
  ctx.setLineDash([]);
  // Cones marking the entrance.
  for (const [x, y] of [[2506, 884], [2614, 956], [1936, 384], [1830, 486]]) {
    ctx.fillStyle = '#f15a29';
    ctx.beginPath(); ctx.moveTo(x, y - 16); ctx.lineTo(x + 12, y + 12); ctx.lineTo(x - 12, y + 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 7, y - 2, 14, 6);
  }
}

function drawAsphalt(ctx) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Red/white kerbs peek out from under the asphalt ribbon.
  traceCenterline(ctx);
  ctx.strokeStyle = PALETTE.kerbWhite;
  ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 30;
  ctx.stroke();
  traceCenterline(ctx);
  ctx.strokeStyle = PALETTE.kerbRed;
  ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 30;
  ctx.setLineDash([42, 42]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Asphalt with a subtle darker racing groove.
  traceCenterline(ctx);
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = TRACK_HALF_WIDTH * 2;
  ctx.stroke();
  traceCenterline(ctx);
  ctx.strokeStyle = 'rgba(0,0,0,0.13)';
  ctx.lineWidth = TRACK_HALF_WIDTH * 1.25;
  ctx.stroke();
  // Edge lines and center dashes.
  for (const side of [-TRACK_HALF_WIDTH + 9, TRACK_HALF_WIDTH - 9]) {
    traceCenterline(ctx, side);
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  traceCenterline(ctx);
  ctx.strokeStyle = 'rgba(255,230,150,0.75)';
  ctx.lineWidth = 5;
  ctx.setLineDash([34, 44]);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawStartLine(ctx) {
  const p = pointAtDistance(0, 0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const cols = 8, cell = (TRACK_HALF_WIDTH * 2) / cols;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#14181f' : '#f8f9fa';
      ctx.fillRect(-cell / 2 + r * cell, -TRACK_HALF_WIDTH + c * cell, cell, cell);
    }
  }
  // Gantry banner over the line.
  ctx.fillStyle = '#5b3a8e';
  ctx.fillRect(-16, -TRACK_HALF_WIDTH - 66, 32, 34);
  ctx.fillRect(-16, TRACK_HALF_WIDTH + 32, 32, 34);
  ctx.fillStyle = '#17202b';
  ctx.fillRect(-30, -TRACK_HALF_WIDTH - 40, 60, TRACK_HALF_WIDTH * 2 + 80);
  ctx.fillStyle = '#ffcf3f';
  ctx.fillRect(-30, -TRACK_HALF_WIDTH - 40, 60, 10);
  ctx.fillRect(-30, TRACK_HALF_WIDTH + 30, 60, 10);
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ COMET COVE GP ★', 0, 2);
  ctx.restore();
  ctx.restore();
}

function drawBoostPads(ctx, game, now) {
  for (const pad of game.pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const pulse = 0.75 + Math.sin(now * 6) * 0.25;
    ctx.fillStyle = 'rgba(20,40,60,0.85)';
    ctx.beginPath(); ctx.roundRect(-52, -62, 104, 124, 14); ctx.fill();
    ctx.strokeStyle = `rgba(76,201,240,${pulse})`;
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const x = -30 + i * 30;
      ctx.beginPath();
      ctx.moveTo(x, -38); ctx.lineTo(x + 22, 0); ctx.lineTo(x, 38);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawFence(ctx, cam) {
  const { samples } = TRACK;
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    const off = side * (TRACK_HALF_WIDTH + 148);
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i <= samples.length; i += 4) {
      const s = samples[i % samples.length];
      const x = s.x + s.nx * off;
      const y = s.y + s.ny * off;
      if (distanceToShortcut(x, y) < SHORTCUT_HALF_WIDTH + 90 || !inView(cam, x, y, 160)) {
        pen = false;
        continue;
      }
      if (!pen) { ctx.moveTo(x, y); pen = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke();
    for (let i = 0; i < samples.length; i += 12) {
      const s = samples[i];
      const x = s.x + s.nx * off;
      const y = s.y + s.ny * off;
      if (distanceToShortcut(x, y) < SHORTCUT_HALF_WIDTH + 90 || !inView(cam, x, y)) continue;
      ctx.fillStyle = i % 24 === 0 ? '#e63946' : '#f8f9fa';
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

function drawTree(ctx, tree) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(tree.x + 8, tree.y + 10, tree.r, tree.r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
  if (tree.pine) {
    ctx.fillStyle = tree.hue < 0.5 ? '#1e6b3c' : '#27824a';
    for (let i = 0; i < 3; i++) {
      const r = tree.r * (1 - i * 0.26);
      const y = tree.y - i * tree.r * 0.55;
      ctx.beginPath();
      ctx.moveTo(tree.x, y - r);
      ctx.lineTo(tree.x + r * 0.82, y + r * 0.6);
      ctx.lineTo(tree.x - r * 0.82, y + r * 0.6);
      ctx.closePath(); ctx.fill();
    }
  } else {
    const greens = ['#2f8f4e', '#3aa655', '#57b25e'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = greens[i % 3];
      const a = i * 1.7 + tree.hue * 4;
      ctx.beginPath();
      ctx.arc(tree.x + Math.cos(a) * tree.r * 0.42, tree.y + Math.sin(a) * tree.r * 0.36, tree.r * 0.66, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#6abe30';
    ctx.beginPath(); ctx.arc(tree.x, tree.y - tree.r * 0.2, tree.r * 0.55, 0, Math.PI * 2); ctx.fill();
  }
}

function drawLandmarks(ctx, cam) {
  // Lighthouse inside the hairpin.
  if (inView(cam, 2620, 640, 260)) {
    ctx.save();
    ctx.translate(2620, 700);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(10, 6, 62, 20, 0, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#e63946' : '#f8f9fa';
      const w = 46 - i * 4;
      ctx.fillRect(-w / 2, -i * 44 - 44, w, 44);
    }
    ctx.fillStyle = '#17202b';
    ctx.fillRect(-24, -252, 48, 34);
    ctx.fillStyle = '#ffe45e';
    ctx.beginPath(); ctx.arc(0, -235, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5b3a8e';
    ctx.beginPath(); ctx.moveTo(-30, -252); ctx.lineTo(0, -292); ctx.lineTo(30, -252); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // Grandstand above the start straight, crowd as colored dots.
  if (inView(cam, 1180, 1720, 420)) {
    ctx.save();
    ctx.translate(1180, 1745);
    ctx.fillStyle = '#8d99ae';
    ctx.beginPath(); ctx.roundRect(-330, -86, 660, 150, 16); ctx.fill();
    ctx.fillStyle = '#5b3a8e';
    ctx.beginPath(); ctx.roundRect(-346, -118, 692, 44, 12); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COMET COVE SPEEDWAY', 0, -86);
    const rng = makeRng(99);
    const crowd = ['#ef476f', '#ffd166', '#06d6a0', '#4cc9f0', '#f8f9fa', '#9b5de5'];
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 44; i++) {
        ctx.fillStyle = crowd[(rng() * crowd.length) | 0];
        ctx.beginPath();
        ctx.arc(-312 + i * 14.5 + rng() * 5, -46 + row * 30 + rng() * 6, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  // Billboards that teach the game at a glance.
  const boards = [
    { x: 1560, y: 1660, text: 'DRIFT = BOOST!', bg: '#118ab2' },
    { x: 2320, y: 760, text: 'SHORTCUT →', bg: '#b5651d' },
    { x: 900, y: 1080, text: 'GRAB A ? BOX', bg: '#6a35ad' },
  ];
  for (const b of boards) {
    if (!inView(cam, b.x, b.y, 260)) continue;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = '#5a4632';
    ctx.fillRect(-8, 26, 16, 54);
    ctx.fillStyle = b.bg;
    ctx.beginPath(); ctx.roundRect(-138, -42, 276, 74, 12); ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.text, 0, -4);
    ctx.restore();
  }
}

function drawItemBox(ctx, box, now) {
  const bob = Math.sin(now * 3.2 + box.spin) * 6;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  ctx.fillStyle = 'rgba(255,220,90,0.35)';
  ctx.beginPath(); ctx.arc(0, 0, 40 + Math.sin(now * 5 + box.spin) * 5, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(Math.sin(now * 2 + box.spin) * 0.22);
  const grad = ctx.createLinearGradient(-24, -24, 24, 24);
  grad.addColorStop(0, '#ffe45e');
  grad.addColorStop(0.55, '#ff9f1c');
  grad.addColorStop(1, '#ef476f');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.roundRect(-25, -25, 50, 50, 11); ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 3);
  ctx.restore();
}

function drawOilAndShells(ctx, game, now) {
  for (const oil of game.oils) {
    ctx.save();
    ctx.translate(oil.x, oil.y);
    ctx.fillStyle = 'rgba(18,18,28,0.88)';
    ctx.beginPath(); ctx.ellipse(0, 0, 36, 27, oil.x * 0.01, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(120,90,200,0.5)';
    ctx.beginPath(); ctx.ellipse(-9, -7, 15, 8, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(76,201,240,0.45)';
    ctx.beginPath(); ctx.ellipse(11, 8, 11, 6, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const shell of game.shells) {
    ctx.save();
    ctx.translate(shell.x, shell.y);
    ctx.rotate(Math.atan2(shell.vy, shell.vx));
    ctx.fillStyle = 'rgba(239,71,111,0.35)';
    ctx.beginPath(); ctx.arc(-16, 0, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ef476f';
    ctx.beginPath(); ctx.ellipse(0, 0, 21, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(3, 0, 12, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#17202b';
    ctx.font = '900 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✦', 3, 1);
    ctx.restore();
  }
}

// One kart, top-down: wheels, bodywork, spoiler, driver helmet, effects.
export function drawKart(ctx, kart, now) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(4, 7, 40, 26, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(kart.angle);

  // Boost flames.
  if (kart.boostT > 0) {
    const flick = 26 + Math.sin(now * 42 + kart.x) * 10;
    for (const side of [-13, 13]) {
      const grad = ctx.createLinearGradient(-34, side, -34 - flick - 26, side);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.35, '#4cc9f0');
      grad.addColorStop(0.75, '#ff9f1c');
      grad.addColorStop(1, 'rgba(239,71,111,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-32, side - 7);
      ctx.lineTo(-34 - flick - 30, side);
      ctx.lineTo(-32, side + 7);
      ctx.closePath(); ctx.fill();
    }
  }

  // Wheels (front pair steers).
  ctx.fillStyle = '#14181f';
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    ctx.beginPath(); ctx.roundRect(-11, -7, 22, 14, 5); ctx.fill();
    ctx.fillStyle = '#9aa5b1';
    ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#14181f';
    ctx.restore();
  };
  wheel(24, -24, kart.steerVis * 0.5);
  wheel(24, 24, kart.steerVis * 0.5);
  wheel(-24, -25, 0);
  wheel(-24, 25, 0);

  // Body: nose cone, side pods, main shell in the racer's color.
  ctx.fillStyle = kart.dark;
  ctx.beginPath(); ctx.roundRect(-34, -27, 68, 54, 16); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.beginPath();
  ctx.moveTo(44, 0);
  ctx.quadraticCurveTo(40, -17, 18, -20);
  ctx.lineTo(-26, -24);
  ctx.quadraticCurveTo(-38, -24, -38, -10);
  ctx.lineTo(-38, 10);
  ctx.quadraticCurveTo(-38, 24, -26, 24);
  ctx.lineTo(18, 20);
  ctx.quadraticCurveTo(40, 17, 44, 0);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Racing stripe and nose number roundel.
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(-30, -6, 62, 12);
  ctx.beginPath(); ctx.arc(27, 0, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.dark;
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.rank || ''), 27, 1);
  // Seat and driver: suit shoulders, helmet, visor.
  ctx.fillStyle = '#232a35';
  ctx.beginPath(); ctx.roundRect(-24, -15, 30, 30, 9); ctx.fill();
  ctx.fillStyle = kart.dark;
  ctx.beginPath(); ctx.ellipse(-8, 0, 13, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.beginPath(); ctx.arc(-6, 0, 12.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-18, -3.5, 24, 7);
  ctx.fillStyle = '#17202b';
  ctx.beginPath(); ctx.ellipse(3, 0, 6, 9, 0, -Math.PI / 2, Math.PI / 2); ctx.fill();
  // Rear spoiler.
  ctx.fillStyle = kart.dark;
  ctx.beginPath(); ctx.roundRect(-46, -30, 12, 60, 5); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-44, -30, 4, 60);
  // Steering wheel.
  ctx.strokeStyle = '#14181f';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(10, 0, 8, 0, Math.PI * 2); ctx.stroke();

  if (kart.hitFlashT > 0) {
    ctx.fillStyle = `rgba(255,255,255,${clamp(kart.hitFlashT * 1.6, 0, 0.65)})`;
    ctx.beginPath(); ctx.ellipse(0, 0, 44, 30, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // Upright overlays: shield bubble, nova ring, held-item icon, spin stars.
  ctx.save();
  ctx.translate(kart.x, kart.y);
  if (kart.shieldT > 0) {
    ctx.fillStyle = 'rgba(76,201,240,0.20)';
    ctx.strokeStyle = 'rgba(160,230,255,0.9)';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(0, 0, 50 + Math.sin(now * 5) * 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(0, 0, 42, now * 2, now * 2 + 1.6); ctx.stroke();
  }
  if (kart.novaT > 0) {
    const hues = ['#ef476f', '#ff9f1c', '#ffe45e', '#06d6a0', '#4cc9f0', '#9b5de5'];
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = hues[i];
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 54, now * 4 + i * (Math.PI / 3), now * 4 + i * (Math.PI / 3) + 0.8);
      ctx.stroke();
    }
  }
  if (kart.item) {
    const bobY = -58 + Math.sin(now * 4 + kart.x * 0.05) * 4;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = ITEMS[kart.item].color;
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(0, bobY, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ITEMS[kart.item].color;
    ctx.font = '900 19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ITEMS[kart.item].icon, 0, bobY + 1);
  }
  if (kart.spinT > 0) {
    ctx.fillStyle = '#ffe45e';
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = now * 7 + i * (Math.PI * 2 / 3);
      ctx.fillText('★', Math.cos(a) * 34, -34 + Math.sin(a) * 10);
    }
  }
  if (kart.isPlayer) {
    const bounce = Math.sin(now * 5) * 5;
    ctx.fillStyle = '#ffcf3f';
    ctx.strokeStyle = '#17202b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -66 + bounce);
    ctx.lineTo(-13, -88 + bounce);
    ctx.lineTo(13, -88 + bounce);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx, game) {
  for (const p of game.particles) {
    const alpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.grow ? 1.6 - alpha * 0.6 : 1), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSkidMarks(ctx, game) {
  ctx.strokeStyle = 'rgba(20,22,28,0.4)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (const skid of game.skids) {
    ctx.beginPath();
    ctx.moveTo(skid.x1, skid.y1);
    ctx.lineTo(skid.x2, skid.y2);
    ctx.stroke();
  }
}

// Full world render under the camera transform.
export function drawWorld(ctx, game, cam, now) {
  ctx.save();
  ctx.translate(cam.viewW / 2, cam.viewH / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  drawGround(ctx, cam);
  drawShortcut(ctx);
  drawAsphalt(ctx);
  drawBoostPads(ctx, game, now);
  drawStartLine(ctx);
  drawSkidMarks(ctx, game);
  drawFence(ctx, cam);
  drawLandmarks(ctx, cam);
  for (const tree of SCENERY.trees) {
    if (inView(cam, tree.x, tree.y, 120)) drawTree(ctx, tree);
  }
  drawOilAndShells(ctx, game, now);
  for (const box of game.boxes) {
    if (box.active && inView(cam, box.x, box.y, 90)) drawItemBox(ctx, box, now);
  }
  const sorted = [...game.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, now);
  drawParticles(ctx, game);
  ctx.restore();
}

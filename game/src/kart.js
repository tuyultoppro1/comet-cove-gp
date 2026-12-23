// Kart state and arcade physics: engine, grip, drifting with a charge that
// pays out as a boost on release, surface caps, fence bounce and kart bumps.
import { PHYSICS, clamp, wrapAngle } from './config.js';
import { surfaceAt, TRACK_HALF_WIDTH, RUNOFF, WORLD, distanceToShortcut, SHORTCUT_HALF_WIDTH } from './track.js';

export function createKart(racer, slot, isPlayer) {
  return {
    name: racer.name, pilot: racer.pilot, color: racer.color, dark: racer.dark,
    skill: racer.skill, isPlayer,
    x: slot.x, y: slot.y, angle: slot.angle, vx: 0, vy: 0,
    speedF: 0, progress: slot.progress, lap: 1, rank: 8,
    item: null, itemSpinT: 0, itemSpinKind: null,
    boostT: 0, shieldT: 0, novaT: 0, spinT: 0, spinDir: 1,
    driftActive: false, driftCharge: 0, driftDir: 0,
    offroad: false, surface: 'road', steerVis: 0, wheelSpin: 0,
    finished: false, finishTime: null, lapStartT: 0,
    lastLap: null, bestLap: null, lapTimes: [],
    ai: { lane: 0, laneTarget: 0, thinkT: 0, itemT: 0, wobble: Math.random() * 9 },
    hitFlashT: 0,
  };
}

function surfaceTopSpeed(kart) {
  if (kart.boostT > 0 || kart.novaT > 0) return PHYSICS.boostTopSpeed;
  if (kart.surface === 'grass') return PHYSICS.grassTopSpeed;
  if (kart.surface === 'sand') return PHYSICS.sandTopSpeed;
  return PHYSICS.topSpeed;
}

// One physics step. `control` is {steer:-1..1, gas, brake, drift} from the
// player input or the AI driver. Returns events for sound/particles.
export function stepKart(kart, control, dt) {
  const events = [];
  const surf = surfaceAt(kart.x, kart.y);
  kart.surface = surf.kind;
  kart.offroad = surf.kind === 'grass';

  if (kart.spinT > 0) {
    kart.spinT -= dt;
    kart.angle += kart.spinDir * 11 * dt;
    kart.vx *= Math.exp(-2.6 * dt);
    kart.vy *= Math.exp(-2.6 * dt);
    control = { steer: 0, gas: false, brake: false, drift: false };
  }

  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let fwd = kart.vx * fx + kart.vy * fy;
  let lat = -kart.vx * fy + kart.vy * fx;

  // Steering only bites while rolling; drifting turns much harder.
  const wantDrift = control.drift && Math.abs(control.steer) > 0.15 && fwd > 190;
  if (wantDrift && !kart.driftActive) {
    kart.driftActive = true;
    kart.driftDir = Math.sign(control.steer);
    kart.driftCharge = 0;
  }
  if (kart.driftActive) {
    const stillDrifting = control.drift && fwd > 150 && kart.spinT <= 0;
    if (stillDrifting) {
      kart.driftCharge = Math.min(1.6, kart.driftCharge + dt);
    } else {
      kart.driftActive = false;
      if (kart.driftCharge > 0.45) {
        kart.boostT = Math.max(kart.boostT, 0.55 + kart.driftCharge * 0.55);
        events.push('driftBoost');
      }
      kart.driftCharge = 0;
    }
  }
  const speedFactor = clamp(Math.abs(fwd) / 240, 0, 1) * (fwd < 0 ? -1 : 1);
  const turnRate = kart.driftActive ? PHYSICS.driftTurnRate : PHYSICS.turnRate;
  kart.angle += control.steer * turnRate * speedFactor * dt;
  kart.steerVis += (control.steer - kart.steerVis) * Math.min(1, dt * 10);

  // Engine / brake / reverse against the surface cap.
  const top = surfaceTopSpeed(kart);
  if (control.gas && fwd < top) {
    // Engine force fades out near the surface cap so top speed means top speed.
    const fade = clamp(1 - fwd / (top + 110), 0.15, 1);
    fwd += PHYSICS.engine * (kart.boostT > 0 ? 1.5 : 1) * fade * dt;
  }
  if (control.brake) {
    if (fwd > 30) fwd -= PHYSICS.brake * dt;
    else fwd = Math.max(-PHYSICS.reverseMax, fwd - PHYSICS.engine * 0.7 * dt);
  }
  if (!control.gas && !control.brake) fwd -= fwd * 0.55 * dt; // coast down
  if (fwd > top) fwd += (top - fwd) * Math.min(1, 2.6 * dt);
  if (kart.boostT > 0) kart.boostT -= dt;
  if (kart.shieldT > 0) kart.shieldT -= dt;
  if (kart.novaT > 0) kart.novaT -= dt;
  if (kart.hitFlashT > 0) kart.hitFlashT -= dt;

  // Lateral grip: low while drifting, so the kart slides sideways.
  const grip = kart.driftActive ? PHYSICS.gripDrift
    : kart.surface === 'grass' ? PHYSICS.gripGrass : PHYSICS.gripRoad;
  lat *= Math.exp(-grip * dt);

  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * fwd - nfy * lat;
  kart.vy = nfy * fwd + nfx * lat;
  kart.speedF = fwd;
  kart.wheelSpin += fwd * dt * 0.09;

  const prevX = kart.x, prevY = kart.y;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;

  // Progress along the racing line (shortcut gains count, grass detours do
  // not lose the lap because the tangent projection is what accumulates).
  const t = surf.near.sample;
  kart.progress += (kart.x - prevX) * t.tx + (kart.y - prevY) * t.ty;
  kart.trackIndex = surf.near.index;
  kart.trackSide = surf.near.side;

  // Fence: beyond the runoff (and not on the shortcut) push back in with a
  // bounce, so a kart can never leave the circuit grounds.
  const onShortcut = distanceToShortcut(kart.x, kart.y) <= SHORTCUT_HALF_WIDTH + RUNOFF;
  if (surf.near.dist > TRACK_HALF_WIDTH + RUNOFF && !onShortcut) {
    const s = surf.near.sample;
    const dirx = (kart.x - s.x) / (surf.near.dist || 1);
    const diry = (kart.y - s.y) / (surf.near.dist || 1);
    const limit = TRACK_HALF_WIDTH + RUNOFF;
    kart.x = s.x + dirx * limit;
    kart.y = s.y + diry * limit;
    const outward = kart.vx * dirx + kart.vy * diry;
    if (outward > 0) {
      kart.vx -= dirx * outward * 1.45;
      kart.vy -= diry * outward * 1.45;
      if (outward > 120) events.push('fenceHit');
    }
  }
  kart.x = clamp(kart.x, WORLD.minX + 30, WORLD.maxX - 30);
  kart.y = clamp(kart.y, WORLD.minY + 30, WORLD.maxY - 30);
  return events;
}

// Soft circle bumps between karts; a Nova Surge kart shoves rivals aside.
export function collideKarts(karts) {
  const events = [];
  const minDist = PHYSICS.kartRadius * 2;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d === 0 || d >= minDist) continue;
      const nx = dx / d, ny = dy / d;
      const push = (minDist - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        a.vx += nx * rel * 0.55; a.vy += ny * rel * 0.55;
        b.vx -= nx * rel * 0.55; b.vy -= ny * rel * 0.55;
        events.push({ type: 'bump', a, b, strength: -rel });
      }
      if (a.novaT > 0 && b.novaT <= 0 && b.spinT <= 0) spinKart(b, a);
      if (b.novaT > 0 && a.novaT <= 0 && a.spinT <= 0) spinKart(a, b);
    }
  }
  return events;
}

// A hit spins the kart exactly once (about 1.1 s) unless a shield eats it.
export function spinKart(kart, source) {
  if (kart.shieldT > 0) {
    kart.shieldT = 0;
    kart.hitFlashT = 0.35;
    return 'shielded';
  }
  if (kart.novaT > 0 || kart.spinT > 0) return 'immune';
  kart.spinT = 1.1;
  kart.spinDir = source && kart.x < source.x ? -1 : 1;
  kart.driftActive = false;
  kart.driftCharge = 0;
  kart.hitFlashT = 0.35;
  return 'spun';
}

export function headingTo(kart, x, y) {
  return wrapAngle(Math.atan2(y - kart.y, x - kart.x) - kart.angle);
}

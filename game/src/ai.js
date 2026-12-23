// AI drivers: chase a look-ahead point on the racing line with a personal
// lane offset, brake for curvature, drift the hairpins, dodge oil, use items
// and rubber-band gently so the pack stays in sight of the player.
import { clamp, wrapAngle } from './config.js';
import { pointAtDistance, TRACK } from './track.js';
import { headingTo } from './kart.js';

export function aiControl(kart, game, dt) {
  const ai = kart.ai;
  ai.thinkT -= dt;
  if (ai.thinkT <= 0) {
    ai.thinkT = 0.35 + game.rng() * 0.4;
    // Wander between lanes, preferring the inside of the next bend.
    const ahead = pointAtDistance(kart.progress + 420, 0);
    const inside = -Math.sign(wrapAngle(ahead.angle - kart.angle) || 1) * 34;
    ai.laneTarget = clamp(inside + (game.rng() - 0.5) * 90, -68, 68);
    // Sidestep a visible oil slick just ahead.
    for (const oil of game.oils) {
      const d = Math.hypot(oil.x - kart.x, oil.y - kart.y);
      if (d < 190 && headingTo(kart, oil.x, oil.y) > -0.5 && headingTo(kart, oil.x, oil.y) < 0.5) {
        ai.laneTarget = clamp(ai.laneTarget + (oil.x > kart.x ? -70 : 70), -72, 72);
      }
    }
    // Occasionally dive for the shortcut when it is coming up.
    const frac = ((kart.progress % TRACK.length) + TRACK.length) % TRACK.length / TRACK.length;
    ai.wantShortcut = frac > 0.335 && frac < 0.40 && game.rng() < 0.4;
  }
  ai.lane += (ai.laneTarget - ai.lane) * Math.min(1, dt * 1.6);

  let target;
  if (ai.wantShortcut) {
    target = { x: 2260, y: 520 };
    if (Math.hypot(target.x - kart.x, target.y - kart.y) < 130) ai.wantShortcut = false;
  } else {
    const lookAhead = 150 + Math.abs(kart.speedF) * 0.55;
    target = pointAtDistance(kart.progress + lookAhead, ai.lane);
  }
  const steerError = headingTo(kart, target.x, target.y);
  const steer = clamp(steerError * 2.4, -1, 1);

  // Target speed from curvature ahead, skill, and mild rubber-banding.
  const curveAhead = pointAtDistance(kart.progress + 300, 0).curve;
  let targetSpeed = 468 * kart.skill * (1 - clamp(curveAhead - 0.28, 0, 1.1) * 0.42);
  const gap = game.player.progress - kart.progress;
  targetSpeed *= 1 + clamp(gap / 9000, -0.045, 0.075); // catch up / ease off
  if (kart.offroad) targetSpeed = Math.min(targetSpeed, 300);

  const gas = kart.speedF < targetSpeed;
  const brake = kart.speedF > targetSpeed + 95 && Math.abs(steerError) > 0.35;
  const drift = Math.abs(steerError) > 0.62 && kart.speedF > 300 && curveAhead > 0.55;

  // Item use: hold a beat, then fire it when it makes sense.
  ai.itemT -= dt;
  let useItem = false;
  if (kart.item && kart.itemSpinT <= 0 && ai.itemT <= 0) {
    if (kart.item === 'boost' || kart.item === 'nova' || kart.item === 'shield') useItem = Math.abs(steerError) < 0.4;
    else if (kart.item === 'seeker') useItem = kart.rank > 1;
    else if (kart.item === 'oil') useItem = kart.rank < 8;
    if (useItem) ai.itemT = 2.5 + game.rng() * 3;
  }
  return { steer, gas, brake, drift, useItem };
}

// Item boxes and power-ups: Comet Boost, Oil Slick, Bubble Shield, homing
// Seeker Shell and Nova Surge. Comeback weighting gives trailing karts the
// stronger items so races stay alive to the last lap.
import { ITEMS } from './config.js';
import { spinKart } from './kart.js';

export function rollItem(rank, rng) {
  // rank 1 (leading) .. 8 (last). Weights shift toward comebacks at the back.
  const back = (rank - 1) / 7;
  const table = [
    ['oil', 26 - back * 14],
    ['shield', 24 - back * 6],
    ['boost', 22 + back * 16],
    ['seeker', 20 + back * 10],
    ['nova', 8 + back * 22],
  ];
  let total = 0;
  for (const [, w] of table) total += w;
  let roll = rng() * total;
  for (const [kind, w] of table) {
    roll -= w;
    if (roll <= 0) return kind;
  }
  return 'boost';
}

// Drive through a glowing box to start the item roulette.
export function updateItemBoxes(game, dt, onPickup) {
  for (const box of game.boxes) {
    if (!box.active) {
      box.respawnT -= dt;
      if (box.respawnT <= 0) box.active = true;
      continue;
    }
    for (const kart of game.karts) {
      if (kart.item || kart.itemSpinT > 0 || kart.finished) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 40) {
        box.active = false;
        box.respawnT = 6;
        kart.itemSpinT = 0.85;
        kart.itemSpinKind = rollItem(kart.rank, game.rng);
        onPickup(kart, box);
        break;
      }
    }
  }
  for (const kart of game.karts) {
    if (kart.itemSpinT > 0) {
      kart.itemSpinT -= dt;
      if (kart.itemSpinT <= 0) kart.item = kart.itemSpinKind;
    }
  }
}

// Fire the held item. Returns a short event name for sound and banners.
export function useItem(game, kart) {
  if (!kart.item || kart.spinT > 0) return null;
  const kind = kart.item;
  kart.item = null;
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  if (kind === 'boost') {
    kart.boostT = Math.max(kart.boostT, 1.5);
  } else if (kind === 'nova') {
    kart.novaT = 4.2;
    kart.boostT = Math.max(kart.boostT, 4.2);
  } else if (kind === 'shield') {
    kart.shieldT = 9;
  } else if (kind === 'oil') {
    game.oils.push({ x: kart.x - fx * 46, y: kart.y - fy * 46, owner: kart, age: 0, life: 26 });
  } else if (kind === 'seeker') {
    // Target the kart directly ahead in the standings.
    let target = null;
    for (const other of game.karts) {
      if (other === kart || other.finished) continue;
      if (other.progress > kart.progress && (!target || other.progress < target.progress)) target = other;
    }
    game.shells.push({
      x: kart.x + fx * 44, y: kart.y + fy * 44,
      vx: fx * 560 + kart.vx * 0.4, vy: fy * 560 + kart.vy * 0.4,
      owner: kart, target, age: 0, life: 7,
    });
  }
  return kind;
}

export function updateOils(game, dt, onHit) {
  for (const oil of game.oils) {
    oil.age += dt;
    for (const kart of game.karts) {
      if (kart === oil.owner && oil.age < 1.2) continue;
      if (kart.spinT > 0 || kart.finished) continue;
      if (Math.hypot(kart.x - oil.x, kart.y - oil.y) < 34) {
        const result = spinKart(kart, oil.owner);
        oil.life = 0;
        onHit(kart, 'oil', result);
        break;
      }
    }
  }
  game.oils = game.oils.filter((o) => o.age < o.life);
}

export function updateShells(game, dt, onHit) {
  for (const shell of game.shells) {
    shell.age += dt;
    if (shell.target && !shell.target.finished) {
      const want = Math.atan2(shell.target.y - shell.y, shell.target.x - shell.x);
      const now = Math.atan2(shell.vy, shell.vx);
      let turn = want - now;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      const speed = Math.min(760, Math.hypot(shell.vx, shell.vy) + 420 * dt);
      const angle = now + Math.max(-2.9 * dt, Math.min(2.9 * dt, turn));
      shell.vx = Math.cos(angle) * speed;
      shell.vy = Math.sin(angle) * speed;
    }
    shell.x += shell.vx * dt;
    shell.y += shell.vy * dt;
    for (const kart of game.karts) {
      if (kart === shell.owner && shell.age < 0.6) continue;
      if (kart.finished) continue;
      if (Math.hypot(kart.x - shell.x, kart.y - shell.y) < 36) {
        const result = spinKart(kart, shell.owner);
        shell.life = 0;
        onHit(kart, 'seeker', result);
        break;
      }
    }
  }
  game.shells = game.shells.filter((s) => s.age < s.life);
}

export function itemLabel(kind) {
  return kind ? ITEMS[kind].label : '';
}

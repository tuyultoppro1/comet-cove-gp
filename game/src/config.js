// Comet Cove GP - shared constants: racers, items, physics tuning, palette.
export const GAME_TITLE = 'COMET COVE GP';
export const GAME_SUBTITLE = 'Kart racing around the lighthouse bay';
export const TOTAL_LAPS = 3;
export const VIEW_W = 1280;
export const VIEW_H = 720;

export const RACERS = [
  { name: 'YOU',    pilot: 'Nova',  color: '#ffcf3f', dark: '#c78f00', skill: 1.0 },
  { name: 'PEPPER', pilot: 'Pepper', color: '#ef476f', dark: '#b01e46', skill: 0.985 },
  { name: 'BRUNO',  pilot: 'Bruno', color: '#118ab2', dark: '#0a5a75', skill: 0.975 },
  { name: 'MINTY',  pilot: 'Minty', color: '#06d6a0', dark: '#04906c', skill: 0.965 },
  { name: 'VIOLET', pilot: 'Violet', color: '#9b5de5', dark: '#6a35ad', skill: 0.955 },
  { name: 'RUSTY',  pilot: 'Rusty', color: '#f15a29', dark: '#ad3a12', skill: 0.945 },
  { name: 'SKY',    pilot: 'Sky',   color: '#4cc9f0', dark: '#2386ab', skill: 0.935 },
  { name: 'OLIVE',  pilot: 'Olive', color: '#8ac926', dark: '#5c8a12', skill: 0.925 },
];

// Item kinds. `icon` is drawn on the HUD slot and above karts that hold one.
export const ITEMS = {
  boost:  { label: 'Comet Boost',  icon: '»',  color: '#ff9f1c' },
  oil:    { label: 'Oil Slick',    icon: '●',  color: '#3a3a4a' },
  shield: { label: 'Bubble Shield', icon: '◎', color: '#4cc9f0' },
  seeker: { label: 'Seeker Shell', icon: '✦',  color: '#ef476f' },
  nova:   { label: 'Nova Surge',   icon: '★',  color: '#ffe45e' },
};
export const ITEM_KINDS = Object.keys(ITEMS);

export const PHYSICS = {
  engine: 430,          // forward acceleration, px/s^2
  brake: 620,
  reverseMax: 150,
  topSpeed: 468,        // px/s on asphalt
  boostTopSpeed: 640,
  grassTopSpeed: 238,
  sandTopSpeed: 330,
  drag: 0.32,           // 1/s velocity damping toward the surface cap
  gripRoad: 9.5,        // lateral friction rate on asphalt
  gripDrift: 2.1,       // lateral friction while drifting (kart slides)
  gripGrass: 5.0,
  turnRate: 2.55,       // rad/s at full speed
  driftTurnRate: 3.6,
  kartRadius: 21,
};

export const PALETTE = {
  grassA: '#57a64b', grassB: '#4c9841',
  sand: '#e8cf9a', water: '#2e9cca', waterDeep: '#1d7fb3',
  asphalt: '#454b57', asphaltEdge: '#f4f6f8',
  kerbRed: '#e63946', kerbWhite: '#f8f9fa',
  ink: '#17202b', paper: '#fff8e7',
};

// Deterministic RNG so staged screenshots and AI lanes are reproducible.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function nextRandom() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

export function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

export function formatRaceTime(seconds) {
  if (!isFinite(seconds) || seconds == null) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

export function ordinal(place) {
  return place + (place === 1 ? 'st' : place === 2 ? 'nd' : place === 3 ? 'rd' : 'th');
}

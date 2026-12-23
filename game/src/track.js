// Comet Cove circuit: a closed Catmull-Rom centerline sampled into segments,
// plus a sandy shortcut chord, item-box rows and boost pads. Surface queries
// answer "asphalt, sand or grass, and how far from the racing line".
import { clamp } from './config.js';

// Control points of the main loop, clockwise from the start straight.
const CONTROL_POINTS = [
  [760, 1960], [1560, 2000], [2280, 1920], [2760, 1660], [2880, 1220],
  [2560, 920], [2780, 560], [2420, 300], [1880, 430], [1520, 250],
  [1060, 390], [720, 660], [980, 980], [680, 1280], [440, 1640],
];
export const TRACK_HALF_WIDTH = 104;   // asphalt half width in px
export const RUNOFF = 150;             // grass before the fence pushes back
export const WORLD = { minX: 0, minY: 0, maxX: 3300, maxY: 2350 };

// The shortcut: a sandy chord cutting the lighthouse hairpin (points 5..8).
const SHORTCUT_POINTS = [[2560, 920], [2480, 700], [2260, 520], [1990, 450], [1880, 430]];
export const SHORTCUT_HALF_WIDTH = 62;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed spline; each sample carries position, tangent, normal,
// cumulative arc length and a curvature estimate for AI braking.
export function buildTrackSamples() {
  const samples = [];
  const n = CONTROL_POINTS.length;
  const perSegment = 48;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i + n - 1) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let j = 0; j < perSegment; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / perSegment);
      samples.push({ x, y });
    }
  }
  let length = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    const dx = b.x - a.x, dy = b.y - a.y;
    const seg = Math.hypot(dx, dy) || 1;
    a.tx = dx / seg; a.ty = dy / seg;      // tangent
    a.nx = -a.ty; a.ny = a.tx;             // left normal
    a.segLen = seg;
    a.dist = length;
    length += seg;
  }
  for (let i = 0; i < samples.length; i++) {
    const ahead = samples[(i + 14) % samples.length];
    const a = samples[i];
    const dot = clamp(a.tx * ahead.tx + a.ty * ahead.ty, -1, 1);
    a.curve = Math.acos(dot);              // heading change over ~14 samples
  }
  return { samples, length };
}

export const TRACK = buildTrackSamples();

// Point at a given arc distance along the centerline (wraps), with a
// sideways offset in px (positive = left of travel).
export function pointAtDistance(distance, sideOffset = 0) {
  const { samples, length } = TRACK;
  let d = ((distance % length) + length) % length;
  // Binary search for the sample whose dist <= d.
  let lo = 0, hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].dist <= d) lo = mid; else hi = mid - 1;
  }
  const a = samples[lo];
  const b = samples[(lo + 1) % samples.length];
  const t = a.segLen > 0 ? (d - a.dist) / a.segLen : 0;
  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t;
  return {
    x: x + a.nx * sideOffset,
    y: y + a.ny * sideOffset,
    tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny,
    angle: Math.atan2(a.ty, a.tx),
    curve: a.curve,
    index: lo,
  };
}

// Nearest centerline sample to a world point (the loop is small enough for a
// full scan every physics step: 720 samples x 8 karts).
export function nearestOnTrack(x, y) {
  const { samples } = TRACK;
  let best = 0, bestD2 = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const dx = x - samples[i].x, dy = y - samples[i].y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = i; }
  }
  const s = samples[best];
  const side = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, sample: s, dist: Math.sqrt(bestD2), side };
}

function distanceToPolyline(x, y, points) {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    const abx = bx - ax, aby = by - ay;
    const t = clamp(((x - ax) * abx + (y - ay) * aby) / (abx * abx + aby * aby || 1), 0, 1);
    const dx = x - (ax + abx * t), dy = y - (ay + aby * t);
    best = Math.min(best, Math.hypot(dx, dy));
  }
  return best;
}

export function distanceToShortcut(x, y) {
  return distanceToPolyline(x, y, SHORTCUT_POINTS);
}

// Surface under a point: 'road' | 'sand' (shortcut) | 'grass', plus the
// nearest-track info used for progress and the fence.
export function surfaceAt(x, y) {
  const near = nearestOnTrack(x, y);
  if (near.dist <= TRACK_HALF_WIDTH) return { kind: 'road', near };
  if (distanceToShortcut(x, y) <= SHORTCUT_HALF_WIDTH) return { kind: 'sand', near };
  return { kind: 'grass', near };
}

// Start grid: two columns behind the start line (distance 0), staggered.
export function gridSlot(place) {
  const row = Math.floor(place / 2);
  const col = place % 2 === 0 ? -46 : 46;
  const back = 70 + row * 92 + (place % 2) * 20;
  const p = pointAtDistance(-back, col);
  return { x: p.x, y: p.y, angle: p.angle, progress: -back };
}

// Item-box rows across the track at these lap fractions.
const ITEM_ROW_FRACTIONS = [0.10, 0.30, 0.52, 0.72, 0.90];
export function buildItemBoxes() {
  const boxes = [];
  for (const frac of ITEM_ROW_FRACTIONS) {
    for (const side of [-62, 0, 62]) {
      const p = pointAtDistance(TRACK.length * frac, side);
      boxes.push({ x: p.x, y: p.y, active: true, respawnT: 0, spin: frac * 9 + side });
    }
  }
  // Two boxes reward taking the shortcut.
  boxes.push({ x: 2380, y: 600, active: true, respawnT: 0, spin: 1.7 });
  boxes.push({ x: 2140, y: 492, active: true, respawnT: 0, spin: 4.2 });
  return boxes;
}

// Boost pads: chevron strips on the asphalt and one on the shortcut.
export function buildBoostPads() {
  const pads = [];
  for (const frac of [0.045, 0.40, 0.63, 0.83]) {
    const p = pointAtDistance(TRACK.length * frac, 0);
    pads.push({ x: p.x, y: p.y, angle: p.angle });
  }
  pads.push({ x: 2260, y: 520, angle: Math.atan2(450 - 520, 1990 - 2260) });
  return pads;
}

export { SHORTCUT_POINTS };

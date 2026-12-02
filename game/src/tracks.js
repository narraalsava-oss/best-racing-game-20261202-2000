// Track geometry: each track is a closed Catmull-Rom spline through its control points,
// sampled into a dense centreline polyline. Everything the race needs — where the road is,
// how far along it a car is, which checkpoint comes next — is answered from that polyline.
import { mulberry32, range } from './rng.js';

export const CHECKPOINT_COUNT = 12;
const SAMPLES_PER_SEGMENT = 28;

/** Control points for the three tracks: closed loops, listed in driving order. */
const CONTROL_POINTS = {
  'ember-dusk': [
    [420, 1920], [1150, 1980], [1980, 1880], [2620, 1620], [2920, 1180],
    [2720, 760], [2180, 660], [1880, 900], [2080, 1280], [1720, 1520],
    [1180, 1340], [880, 920], [560, 720], [280, 1060], [240, 1560],
  ],
  'old-town': [
    [480, 620], [1420, 580], [2280, 620], [2620, 900], [2640, 1560],
    [2340, 1920], [1560, 1960], [1240, 1540], [900, 1520], [720, 1180],
    [480, 1020],
  ],
  'dust-bowl': [
    [560, 1420], [1300, 880], [2280, 780], [2960, 1180], [2920, 1820],
    [2160, 2140], [1160, 2120], [480, 1800],
  ],
};

/** One Catmull-Rom point between p1 and p2, with p0 and p3 as neighbours. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Sample a closed control-point loop into a dense polyline of [x, y] points. */
function sampleLoop(control) {
  const points = [];
  const n = control.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = control[(i - 1 + n) % n];
    const p1 = control[i];
    const p2 = control[(i + 1) % n];
    const p3 = control[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k += 1) {
      points.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  return points;
}

/**
 * Build a track from its definition: dense centreline, cumulative arc lengths, checkpoint
 * distances, start pose, bounds and seeded decorations (trees, stands, tyre stacks) placed
 * off the road so the world has something to look at besides grass.
 */
export function buildTrack(def, seed) {
  const points = sampleLoop(CONTROL_POINTS[def.id]);
  const cum = [0];
  for (let i = 1; i <= points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i % points.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[points.length];
  const checkpoints = [];
  for (let i = 0; i < CHECKPOINT_COUNT; i += 1) checkpoints.push((length * i) / CHECKPOINT_COUNT);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p[0]);
    minY = Math.min(minY, p[1]);
    maxX = Math.max(maxX, p[0]);
    maxY = Math.max(maxY, p[1]);
  }

  const random = mulberry32(seed);
  const decorations = [];
  const kinds = def.surface === 'street'
    ? ['building', 'building', 'lamp', 'barrier']
    : def.surface === 'dirt'
      ? ['tree', 'rock', 'cactus', 'tyre']
      : ['tree', 'tree', 'stand', 'tyre', 'lamp'];
  for (let i = 0; i < 90; i += 1) {
    const x = range(random, minX - 260, maxX + 260);
    const y = range(random, minY - 260, maxY + 260);
    const near = nearestOnTrackPoints(points, cum, length, x, y);
    if (near.distance < def.width * 0.95) continue;
    decorations.push({ x, y, kind: kinds[Math.floor(random() * kinds.length)], size: range(random, 0.8, 1.5), rot: random() * Math.PI * 2 });
  }

  const start = pointAtS(points, cum, length, 0);
  return {
    ...def,
    points,
    cum,
    length,
    checkpoints,
    bounds: { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY },
    decorations,
    startX: start.x,
    startY: start.y,
    startAngle: start.angle,
  };
}

/** Centreline point and tangent angle at arc distance `s` (wraps around the loop). */
export function pointAtS(points, cum, length, s) {
  let wrapped = ((s % length) + length) % length;
  let lo = 0;
  let hi = cum.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= wrapped) lo = mid;
    else hi = mid;
  }
  const segLen = cum[lo + 1] - cum[lo];
  const t = segLen === 0 ? 0 : (wrapped - cum[lo]) / segLen;
  const a = points[lo % points.length];
  const b = points[(lo + 1) % points.length];
  const x = a[0] + (b[0] - a[0]) * t;
  const y = a[1] + (b[1] - a[1]) * t;
  return { x, y, angle: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}

/** Nearest centreline sample to (x, y): arc distance, signed lateral offset and distance. */
function nearestOnTrackPoints(points, cum, length, x, y) {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < points.length; i += 1) {
    const dx = points[i][0] - x;
    const dy = points[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  // The point may lie on either segment touching the nearest sample; project onto both
  // and keep the closer one, so a point on the road reports (near) zero lateral offset.
  let result = null;
  for (const start of [(best - 1 + points.length) % points.length, best]) {
    const a = points[start];
    const b = points[(start + 1) % points.length];
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const segLen = Math.hypot(abx, aby) || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * abx + (y - a[1]) * aby) / (segLen * segLen)));
    const px = a[0] + abx * t;
    const py = a[1] + aby * t;
    const dist = Math.hypot(x - px, y - py);
    if (result === null || dist < result.distance) {
      const cross = abx * (y - py) - aby * (x - px);
      const lat = (cross >= 0 ? 1 : -1) * dist;
      const s = cum[start] + segLen * t;
      result = { s: s >= length ? s - length : s, lat, distance: dist, px, py, angle: Math.atan2(aby, abx) };
    }
  }
  return result;
}

/** Nearest centreline point to (x, y) on a built track. */
export function nearestOnTrack(track, x, y) {
  return nearestOnTrackPoints(track.points, track.cum, track.length, x, y);
}

/** Centreline point and tangent at arc distance `s` on a built track. */
export function pointAt(track, s) {
  return pointAtS(track.points, track.cum, track.length, s);
}

/** How sharply the track turns ahead of arc distance `s`: 0 on a straight, up to ~1 in a hairpin. */
export function curvatureAhead(track, s, ahead) {
  const a0 = pointAt(track, s).angle;
  const a1 = pointAt(track, s + ahead * 0.5).angle;
  const a2 = pointAt(track, s + ahead).angle;
  const turn = Math.abs(angleDiff(a1, a0)) + Math.abs(angleDiff(a2, a1));
  return Math.min(1, turn / 1.9);
}

/** Smallest signed difference between two angles, in (-PI, PI]. */
export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

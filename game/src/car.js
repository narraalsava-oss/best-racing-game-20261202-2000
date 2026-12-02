// Car physics: an arcade model on purpose. The velocity is split into a forward and a lateral
// component; grip bleeds the lateral slide away, so the car feels planted on the racing line
// and loose when the handbrake is held. Steering bites harder at low speed, the brake is its
// own tuned key, and a drift charges a boost that fires when the slide ends.
import { PHYSICS } from './config.js';
import { angleDiff, nearestOnTrack, pointAt } from './tracks.js';

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 22;

/** A car placed on the track at arc distance `s`, ready to race. */
export function createCar(def, track, s, lateral, angleOffset = 0) {
  const at = trackPoint(track, s, lateral);
  return {
    def,
    x: at.x,
    y: at.y,
    angle: at.angle + angleOffset,
    vx: 0,
    vy: 0,
    s,
    lat: lateral,
    offTrack: false,
    scraping: false,
    drifting: false,
    driftCharge: 0,
    boostTime: 0,
    speedKmh: 0,
    distance: s,
  };
}

function trackPoint(track, s, lateral) {
  const p = pointAt(track, s);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  return { x: p.x + nx * lateral, y: p.y + ny * lateral, angle: p.angle };
}

/**
 * One physics step. `input` is { throttle, brake, steer, drift } with steer in [-1, 1].
 * Returns an event bag the race loop turns into sparks, smoke, sound and shake.
 */
export function stepCar(car, input, track, dt) {
  const events = { scraped: false, driftSmoke: false, boosted: false };
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const rx = -fy;
  const ry = fx;

  let vf = car.vx * fx + car.vy * fy;
  let vl = car.vx * rx + car.vy * ry;

  const onGrass = Math.abs(car.lat) > track.width / 2;
  car.offTrack = onGrass;
  const topSpeed = car.def.topSpeed * (onGrass ? PHYSICS.offTrackTopSpeedFactor : 1)
    * (car.boostTime > 0 ? PHYSICS.boostTopSpeedFactor : 1);

  // Engine and brake along the forward axis. Full pull until near the top speed, then it
  // tapers off, so the car actually reaches the speed its card promises.
  if (input.throttle && vf < topSpeed) {
    const accel = car.def.accel * (car.boostTime > 0 ? PHYSICS.boostAccelFactor : 1);
    const taper = vf < topSpeed * 0.85 ? 1 : 1 - (vf - topSpeed * 0.85) / (topSpeed * 0.15);
    vf += accel * Math.max(0, taper) * dt;
  }
  if (input.brake) {
    vf -= PHYSICS.brakeForce * dt;
    if (vf < -PHYSICS.reverseTopSpeed) vf = -PHYSICS.reverseTopSpeed;
  }
  // Rolling drag, much stronger off the road.
  vf -= vf * (onGrass ? PHYSICS.offTrackDrag : PHYSICS.drag) * dt;
  if (!input.throttle && !input.brake) vf -= vf * 0.25 * dt;

  // Steering: agile at low speed, stable at high speed; the handbrake sharpens it.
  const speedFactor = 1 / (1 + Math.max(0, vf) * 0.0045);
  const steerGain = car.def.steerRate * speedFactor * (input.drift ? PHYSICS.driftSteerBoost : 1);
  car.angle += input.steer * steerGain * dt * (vf >= 0 ? 1 : -1) * Math.min(1, Math.abs(vf) / 60 + 0.25);

  // Grip bleeds the lateral slide; drifting keeps it alive and charges the boost.
  const grip = input.drift ? car.def.driftGrip : car.def.grip;
  vl *= Math.exp(-grip * dt);
  const sliding = Math.abs(vl) > 55;
  car.drifting = Boolean(input.drift && Math.abs(vf) > 120 && sliding);
  if (car.drifting) {
    car.driftCharge = Math.min(1, car.driftCharge + PHYSICS.driftChargeRate * dt);
    events.driftSmoke = true;
  } else if (car.driftCharge > 0 && !input.drift) {
    if (car.driftCharge >= PHYSICS.driftMinCharge) {
      car.boostTime = car.driftCharge * 1.4;
      events.boosted = true;
    }
    car.driftCharge = 0;
  }
  if (car.boostTime > 0) car.boostTime -= dt;

  car.vx = fx * vf + rx * vl;
  car.vy = fy * vf + ry * vl;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Where the car is on the track, and whether it has left the road.
  const near = nearestOnTrack(track, car.x, car.y);
  const prevS = car.s;
  car.s = near.s;
  car.lat = near.lat;
  // Unwrap the arc distance so progress never jumps backwards across the start line.
  let ds = car.s - prevS;
  if (ds < -track.length / 2) ds += track.length;
  if (ds > track.length / 2) ds -= track.length;
  car.distance += Math.max(0, ds);

  // Walls: the road's edge pushes the car back in, scrapes speed off and throws sparks.
  const halfRoad = track.width / 2 - CAR_WIDTH * 0.55;
  car.scraping = false;
  if (Math.abs(car.lat) > halfRoad) {
    const over = Math.abs(car.lat) - halfRoad;
    const sign = car.lat > 0 ? 1 : -1;
    const nx = -Math.sin(near.angle);
    const ny = Math.cos(near.angle);
    car.x -= nx * sign * over;
    car.y -= ny * sign * over;
    const vn = car.vx * nx * sign + car.vy * ny * sign;
    if (vn > 0) {
      car.vx -= nx * sign * vn;
      car.vy -= ny * sign * vn;
    }
    car.vx *= PHYSICS.wallScrapeSlowdown;
    car.vy *= PHYSICS.wallScrapeSlowdown;
    car.scraping = Math.abs(vf) > 80;
    events.scraped = car.scraping;
    const after = nearestOnTrack(track, car.x, car.y);
    car.lat = after.lat;
  }

  car.speedKmh = Math.round(Math.abs(vf) * 0.5);
  return events;
}

/** Angle from the car to a point, for the AI and the autopilot. */
export function angleTo(car, x, y) {
  return angleDiff(Math.atan2(y - car.y, x - car.x), car.angle);
}

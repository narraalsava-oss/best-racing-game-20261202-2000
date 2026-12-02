// AI opponents: each one chases a lookahead point on its own racing line, brakes for the
// corner it can see coming, and runs a touch faster when it falls behind the player and a
// touch slower when it pulls ahead — the field stays close for a whole race instead of
// spreading out into a procession.
import { PHYSICS } from './config.js';
import { angleDiff, curvatureAhead, pointAt } from './tracks.js';
import { angleTo, createCar } from './car.js';

const AI_NAMES = ['MIRA', 'JAX', 'KITO', 'SABLE', 'NOVA', 'RUE', 'OTTO'];

/** One AI driver: its car, its preferred line across the road, and its skill. */
export function createAI(index, carDef, track, random) {
  const skill = 0.82 + random() * 0.16;
  const lateral = (random() * 2 - 1) * track.width * 0.22;
  const startS = track.length - 60 - Math.floor(index / 2) * 55;
  const startLat = (index % 2 === 0 ? -1 : 1) * track.width * 0.22;
  const car = createCar(carDef, track, startS, startLat);
  return {
    car,
    name: AI_NAMES[index % AI_NAMES.length],
    skill,
    lineOffset: lateral,
    isPlayer: false,
  };
}

/**
 * The AI's inputs for this step. `playerProgress` is the player's total race distance, so
 * the rubber band can keep the field close: behind the player it pushes, ahead it eases.
 */
export function aiInput(driver, track, playerProgress, dt) {
  const car = driver.car;
  const speed = Math.hypot(car.vx, car.vy);
  const lookahead = 130 + speed * 0.55;
  const target = pointAt(track, car.s + lookahead);
  // Its own line: offset from the centreline, easing back toward the middle on straights.
  const corner = curvatureAhead(track, car.s, lookahead);
  const offset = driver.lineOffset * (0.35 + 0.65 * corner);
  const tx = target.x + -Math.sin(target.angle) * offset;
  const ty = target.y + Math.cos(target.angle) * offset;

  const steerAngle = angleTo(car, tx, ty);
  const steer = Math.max(-1, Math.min(1, steerAngle * 2.4));

  // Brake for the corner ahead: the sharper the turn, the earlier and harder.
  const cornerSpeed = 470 - corner * 330;
  const rubber = 1 + Math.max(-PHYSICS.aiRubberBand, Math.min(PHYSICS.aiRubberBand, (playerProgress - car.distance) * 0.00004));
  const targetSpeed = cornerSpeed * driver.skill * rubber;
  const throttle = speed < targetSpeed;
  const brake = speed > targetSpeed * 1.12 || (corner > 0.75 && speed > 300);

  // Drift through the tightest corners, like a driver who knows the fast line.
  const drift = corner > 0.8 && speed > 260 && Math.abs(steer) > 0.45;
  return { throttle, brake, steer, drift };
}

/** Total race distance, used to rank cars and to rubber-band the AI. */
export function driverProgress(driver) {
  return driver.car.distance;
}

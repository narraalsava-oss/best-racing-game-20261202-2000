// Race state: the countdown, the laps, the clock and the standings. Pure logic — no canvas,
// no input, no sound — so the same code can be driven by a player, by the AI autopilot for
// screenshots, or by a headless test that proves a whole race completes.
import { CHECKPOINT_COUNT } from './tracks.js';
import { COUNTDOWN_SECONDS, OPPONENT_COUNT, RACE_LAPS, STEP } from './config.js';
import { mulberry32 } from './rng.js';
import { createCar, stepCar } from './car.js';
import { aiInput, createAI } from './opponents.js';

// Rival liveries, so every car on the grid is told apart at a glance.
const RIVAL_COLORS = ['#2f7fe0', '#3fae5a', '#ff8c1a', '#b45ae0', '#e8e4d8', '#19b8a6', '#e05a8a'];
const RIVAL_SHAPES = ['formula', 'boxy', 'wide', 'coupe', 'formula', 'wide', 'boxy'];

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/** A fresh race: the player on pole, seven rivals gridded behind, three laps ahead. */
export function createRace(track, carDef, seed) {
  const random = mulberry32(seed);
  const player = {
    car: createCar(carDef, track, track.length - 30, 0),
    name: 'YOU',
    isPlayer: true,
  };
  const drivers = [player];
  for (let i = 0; i < OPPONENT_COUNT; i += 1) {
    const rivalDef = {
      ...carDef,
      color: RIVAL_COLORS[i % RIVAL_COLORS.length],
      shape: RIVAL_SHAPES[i % RIVAL_SHAPES.length],
      // Each rival runs its own tuning within a band, so the field is not a clone army.
      topSpeed: carDef.topSpeed * (0.94 + random() * 0.1),
      accel: carDef.accel * (0.94 + random() * 0.1),
    };
    drivers.push(createAI(i, rivalDef, track, random));
  }
  // Race distance starts at zero for everyone: progress is measured from the start line.
  for (const driver of drivers) driver.car.distance = 0;
  return {
    track,
    carDef,
    seed,
    phase: PHASE_COUNTDOWN,
    countdown: COUNTDOWN_SECONDS,
    time: 0,
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    bestLap: Infinity,
    lastLap: null,
    drivers,
    player,
    checkpoint: 0,
    position: 8,
    finishedAt: null,
    results: null,
    wrongWay: false,
    skidMarks: [],
    particles: [],
    shake: 0,
    events: [],
  };
}

/** Rank the field by total distance covered; the player's place is 1-based. */
export function standings(race) {
  return [...race.drivers].sort((a, b) => b.car.distance - a.car.distance);
}

export function playerPosition(race) {
  return standings(race).indexOf(race.player) + 1;
}

/** Advance the race one fixed step. `playerInput` is ignored during the countdown. */
export function stepRace(race, playerInput, dt = STEP) {
  race.events = [];
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.phase = PHASE_RACING;
      race.countdown = 0;
    }
    return;
  }
  if (race.phase === PHASE_FINISHED) {
    updateParticles(race, dt);
    return;
  }

  race.time += dt;
  const playerCar = race.player.car;
  const prevDistance = playerCar.distance;

  // The player, then each rival on its own line.
  const playerEvents = stepCar(playerCar, playerInput, race.track, dt);
  collectEvents(race, race.player, playerEvents);
  for (let i = 1; i < race.drivers.length; i += 1) {
    const driver = race.drivers[i];
    const input = aiInput(driver, race.track, playerCar.distance, dt);
    const events = stepCar(driver.car, input, race.track, dt);
    collectEvents(race, driver, events);
  }

  // Wrong way: the player is losing distance instead of gaining it.
  race.wrongWay = playerCar.distance < prevDistance - 0.5;

  // Checkpoints in order: a lap only counts when every one was crossed in turn.
  const track = race.track;
  const checkpointS = track.checkpoints[race.checkpoint];
  const crossed = crossedCheckpoint(playerCar, checkpointS, track.length);
  if (crossed) {
    race.checkpoint = (race.checkpoint + 1) % CHECKPOINT_COUNT;
    if (race.checkpoint === 0) {
      const lapTime = race.time - race.lapStart;
      race.lapTimes.push(lapTime);
      race.lastLap = lapTime;
      if (lapTime < race.bestLap) race.bestLap = lapTime;
      race.lap += 1;
      race.lapStart = race.time;
      race.events.push({ type: 'lap', lap: race.lap - 1, time: lapTime });
      if (race.lap > RACE_LAPS) finishRace(race);
    }
  }

  race.position = playerPosition(race);
  if (race.shake > 0) race.shake = Math.max(0, race.shake - dt * 30);
  updateParticles(race, dt);
}

function crossedCheckpoint(car, checkpointS, length) {
  // The car's arc distance wraps at the start line; a checkpoint counts when the car
  // passes within one step's travel of it, on the forward side.
  const prev = car.prevS ?? car.s;
  const now = car.s;
  car.prevS = now;
  let d = now - prev;
  if (d < -length / 2) d += length;
  if (d > length / 2) d -= length;
  if (d <= 0) return false;
  let rel = checkpointS - prev;
  if (rel < -length / 2) rel += length;
  if (rel > length / 2) rel -= length;
  return rel >= 0 && rel <= d + 1;
}

function finishRace(race) {
  race.phase = PHASE_FINISHED;
  race.finishedAt = race.time;
  const order = standings(race);
  race.results = order.map((driver, index) => ({
    position: index + 1,
    name: driver.name,
    isPlayer: driver.isPlayer,
    color: driver.car.def.color,
    totalTime: race.time,
    bestLap: driver.isPlayer ? race.bestLap : null,
  }));
  race.events.push({ type: 'finish', position: race.position });
}

function collectEvents(race, driver, carEvents) {
  const car = driver.car;
  if (carEvents.scraped) {
    race.shake = Math.min(10, race.shake + 5);
    spawnSparks(race, car);
    if (driver.isPlayer) race.events.push({ type: 'scrape' });
  }
  if (carEvents.driftSmoke) {
    spawnSmoke(race, car);
    addSkidMark(race, car);
    if (driver.isPlayer) race.events.push({ type: 'drift' });
  }
  if (carEvents.boosted) {
    spawnBoost(race, car);
    if (driver.isPlayer) race.events.push({ type: 'boost' });
  }
  if (car.offTrack && driver.isPlayer && Math.random() < 0.3) {
    spawnDust(race, car);
  }
}

function addSkidMark(race, car) {
  const marks = race.skidMarks;
  const rearX = car.x - Math.cos(car.angle) * 16;
  const rearY = car.y - Math.sin(car.angle) * 16;
  const last = marks[marks.length - 1];
  if (last && last.driver === car && Math.hypot(rearX - last.x2, rearY - last.y2) < 4) {
    last.x2 = rearX;
    last.y2 = rearY;
    return;
  }
  marks.push({ driver: car, x1: rearX, y1: rearY, x2: rearX, y2: rearY, alpha: 0.55 });
  if (marks.length > 500) marks.splice(0, marks.length - 500);
}

function spawnSparks(race, car) {
  for (let i = 0; i < 4; i += 1) {
    race.particles.push({
      kind: 'spark',
      x: car.x, y: car.y,
      vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300,
      life: 0.35, maxLife: 0.35, size: 2.5,
    });
  }
  if (race.particles.length > 400) race.particles.splice(0, race.particles.length - 400);
}

function spawnSmoke(race, car) {
  race.particles.push({
    kind: 'smoke',
    x: car.x - Math.cos(car.angle) * 18, y: car.y - Math.sin(car.angle) * 18,
    vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
    life: 0.9, maxLife: 0.9, size: 9 + Math.random() * 8,
  });
  if (race.particles.length > 400) race.particles.splice(0, race.particles.length - 400);
}

function spawnBoost(race, car) {
  for (let i = 0; i < 10; i += 1) {
    race.particles.push({
      kind: 'flame',
      x: car.x - Math.cos(car.angle) * 24, y: car.y - Math.sin(car.angle) * 24,
      vx: -Math.cos(car.angle) * 120 + (Math.random() - 0.5) * 60,
      vy: -Math.sin(car.angle) * 120 + (Math.random() - 0.5) * 60,
      life: 0.3, maxLife: 0.3, size: 4,
    });
  }
}

function spawnDust(race, car) {
  race.particles.push({
    kind: 'dust',
    x: car.x, y: car.y,
    vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60,
    life: 0.7, maxLife: 0.7, size: 8,
  });
}

function updateParticles(race, dt) {
  const parts = race.particles;
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const p = parts[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'smoke' || p.kind === 'dust') p.size += dt * 22;
    if (p.life <= 0) parts.splice(i, 1);
  }
  for (let i = race.skidMarks.length - 1; i >= 0; i -= 1) {
    race.skidMarks[i].alpha -= dt * 0.02;
    if (race.skidMarks[i].alpha <= 0.05) race.skidMarks.splice(i, 1);
  }
}

export { formatTime };

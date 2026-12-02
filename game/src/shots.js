// Screenshot scenes: each one plays the real race forward from a fresh start for a fixed
// time, steered by the same autopilot that drives the AI, so every screenshot is a frame a
// real game really shows — never staged by hand, never edited — and the same seed always
// gives the same frame.
import { STEP } from './config.js';
import { curvatureAhead } from './tracks.js';
import { PHASE_FINISHED, PHASE_RACING, stepRace } from './race.js';
import { aiInput } from './opponents.js';

const COVER_SECONDS = 48;
const FINISH_LIMIT_SECONDS = 300;

/** The autopilot that drives the player in a screenshot scene. */
function autopilotInput(race, skill, forceDrift) {
  const driver = { car: race.player.car, skill, lineOffset: 0 };
  const input = aiInput(driver, race.track, race.player.car.distance, STEP);
  if (forceDrift) {
    const corner = curvatureAhead(race.track, race.player.car.s, 260);
    if (corner > 0.55 && race.player.car.speedKmh > 90) {
      input.drift = true;
      input.throttle = true;
    }
  }
  return input;
}

/** Run the race forward `seconds` of game time under the autopilot. */
function simulate(race, seconds, skill, forceDrift = false) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (race.phase === PHASE_FINISHED) break;
    stepRace(race, autopilotInput(race, skill, forceDrift), STEP);
  }
}

/** Where the track turns hardest: the hairpin the drift scene is shot on. */
function hairpinS(track) {
  let bestS = 0;
  let bestCurve = -1;
  for (let s = 0; s < track.length; s += 20) {
    const curve = curvatureAhead(track, s, 300);
    if (curve > bestCurve) {
      bestCurve = curve;
      bestS = s;
    }
  }
  return bestS;
}

/**
 * Set the race to the named scene and return what the HUD should announce over it.
 * Scenes: cover (mid-race, lap 2, rivals in view), start (countdown lights), drift
 * (sliding through the hairpin with fresh skid marks), finish (the results screen).
 */
export function stageShot(name, buildRace) {
  if (name === 'start') {
    const race = buildRace(0, 0, 7);
    simulate(race, 1.05, 0.95);
    return { race, message: null };
  }
  if (name === 'drift') {
    const race = buildRace(0, 3, 11);
    const hairpin = hairpinS(race.track);
    // Drive until the player is about to enter the hairpin, then slide through it.
    let guard = 0;
    while (race.phase !== PHASE_FINISHED && guard < 60 * 120) {
      const distToHairpin = (hairpin - race.player.car.s + race.track.length) % race.track.length;
      if (distToHairpin < 420 && race.lap === 1) break;
      stepRace(race, autopilotInput(race, 0.95, false), STEP);
      guard += 1;
    }
    simulate(race, 1.4, 0.95, true);
    return { race, message: { text: 'DRIFT!', until: 0 } };
  }
  if (name === 'finish') {
    const race = buildRace(0, 0, 7);
    simulate(race, FINISH_LIMIT_SECONDS, 0.97);
    return { race, message: null };
  }
  // cover: mid-race on lap 2, the field still close.
  const race = buildRace(0, 0, 7);
  simulate(race, COVER_SECONDS, 0.95);
  return { race, message: null };
}

export { PHASE_FINISHED, PHASE_RACING };

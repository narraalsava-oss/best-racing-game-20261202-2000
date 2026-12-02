// EMBER CIRCUIT — the game loop and the wiring between the menu, the race, the camera,
// the sound and the screen. The race itself lives in race.js, the world in render.js and
// the interface in hud.js; this file only starts them, steps them and draws them.
import { CAMERA_BASE_ZOOM, CAMERA_SPEED_ZOOM, CARS, COUNTDOWN_SECONDS, RACE_LAPS, STEP, TRACKS } from './config.js';
import { buildTrack } from './tracks.js';
import { createRace, formatTime, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING, stepRace } from './race.js';
import { aiInput } from './opponents.js';
import { drawSpeedLines, drawWorld } from './render.js';
import { drawCountdown, drawHUD, drawMenu, drawPause, drawResults, menuZones } from './hud.js';
import { beep, createAudio, fanfare, scrapeNoise, startAudio, toggleMute, updateAudio } from './audio.js';
import { clickedIn, createInput, endFrameInput, pressed, readDriveInput } from './input.js';
import { stageShot } from './shots.js';

const TRACK_SEEDS = [101, 202, 303];
const BEST_KEY = 'ember-circuit-best-times-v1';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');

const builtTracks = TRACKS.map((def, i) => buildTrack(def, TRACK_SEEDS[i]));
const input = createInput(canvas);
const audio = createAudio();
const selection = { track: 0, car: 0 };
const bestTimes = loadBestTimes();

let screen = 'menu'; // menu | race
let race = null;
let paused = false;
let message = null;
let messageUntil = 0;
let lastCountdownSecond = COUNTDOWN_SECONDS + 1;
let raceSeed = 1;
let autoplay = null;

const cam = { x: 0, y: 0, zoom: CAMERA_BASE_ZOOM };

function loadBestTimes() {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveBestTimes() {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(bestTimes));
  } catch {
    // Best times are a nicety; a browser that refuses storage still races.
  }
}

/** A fresh race on the selected track with the selected car. */
function startRace(trackIndex, carIndex) {
  raceSeed = (Date.now() % 2147483647) || 1;
  race = createRace(builtTracks[trackIndex], CARS[carIndex], raceSeed);
  screen = 'race';
  paused = false;
  message = null;
  lastCountdownSecond = COUNTDOWN_SECONDS + 1;
  cam.x = race.player.car.x;
  cam.y = race.player.car.y;
  cam.zoom = CAMERA_BASE_ZOOM;
  statusEl.textContent = `Racing ${TRACKS[trackIndex].name} in the ${CARS[carIndex].name}.`;
}

function showMessage(text, seconds = 1.6) {
  message = { text };
  messageUntil = performance.now() / 1000 + seconds;
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function viewSize() {
  return { width: window.innerWidth, height: window.innerHeight };
}

function updateCamera(dt) {
  const car = race.player.car;
  const speedFactor = Math.min(1, car.speedKmh / 220);
  const targetZoom = (CAMERA_BASE_ZOOM - (CAMERA_BASE_ZOOM - CAMERA_SPEED_ZOOM) * speedFactor)
    * Math.min(viewSize().width / 1280, viewSize().height / 720 + 0.25);
  cam.zoom += (targetZoom - cam.zoom) * Math.min(1, dt * 2.5);
  const leadX = car.x + car.vx * 0.22;
  const leadY = car.y + car.vy * 0.22;
  cam.x += (leadX - cam.x) * Math.min(1, dt * 4);
  cam.y += (leadY - cam.y) * Math.min(1, dt * 4);
}

function handleRaceEvents() {
  for (const event of race.events) {
    if (event.type === 'lap') {
      if (event.lap === RACE_LAPS) showMessage('FINAL LAP!');
      else showMessage(`LAP ${event.lap + 1}`);
      beep(audio, 1047, 0.15);
    } else if (event.type === 'finish') {
      showMessage(event.position === 1 ? 'YOU WIN!' : `P${event.position} — FINISH!`, 3);
      fanfare(audio);
      const key = race.track.id;
      if (!bestTimes[key] || race.time < bestTimes[key]) {
        bestTimes[key] = race.time;
        saveBestTimes();
      }
      statusEl.textContent = `Finished P${event.position} in ${formatTime(race.time)}.`;
    } else if (event.type === 'scrape') {
      scrapeNoise(audio);
    }
  }
  // Countdown beeps: one per light, a higher one for GO.
  if (race.phase === PHASE_COUNTDOWN) {
    const second = Math.ceil(race.countdown);
    if (second !== lastCountdownSecond && second >= 1) {
      beep(audio, 440, 0.12);
      lastCountdownSecond = second;
    }
  } else if (race.phase === PHASE_RACING && lastCountdownSecond !== 0) {
    beep(audio, 880, 0.3);
    lastCountdownSecond = 0;
  }
}

function handleMenuInput() {
  for (const zone of menuZones.tracks) {
    if (clickedIn(input, zone)) {
      selection.track = zone.index;
      startAudio(audio);
      return;
    }
  }
  for (const zone of menuZones.cars) {
    if (clickedIn(input, zone)) {
      selection.car = zone.index;
      startAudio(audio);
      return;
    }
  }
  if (menuZones.start && clickedIn(input, menuZones.start)) {
    startAudio(audio);
    startRace(selection.track, selection.car);
    return;
  }
  if (pressed(input, 'Enter')) {
    startAudio(audio);
    startRace(selection.track, selection.car);
  }
}

function handleRaceInput() {
  if (pressed(input, 'KeyP', 'Escape')) {
    paused = !paused;
    return;
  }
  if (pressed(input, 'KeyM')) {
    if (race.phase === PHASE_FINISHED) screen = 'menu';
    else toggleMute(audio);
    return;
  }
  if (pressed(input, 'KeyR')) {
    startRace(selection.track, selection.car);
    return;
  }
  if (race.phase === PHASE_FINISHED && pressed(input, 'Enter')) {
    startRace(selection.track, selection.car);
  }
}

function step(dt) {
  if (screen === 'menu') {
    handleMenuInput();
    return;
  }
  handleRaceInput();
  if (paused) return;
  const driveInput = autoplay
    ? aiInput({ car: race.player.car, skill: 0.96, lineOffset: 0 }, race.track, race.player.car.distance, dt)
    : readDriveInput(input);
  stepRace(race, driveInput, dt);
  handleRaceEvents();
  updateCamera(dt);
  if (autoplay && (race.phase === PHASE_FINISHED || race.time >= autoplay.seconds)) {
    const report = {
      mode: 'autoplay',
      track: race.track.id,
      phase: race.phase,
      time: Number(race.time.toFixed(2)),
      lap: race.lap,
      lapsDone: race.lapTimes.length,
      position: race.position,
      lapTimes: race.lapTimes.map((t) => Number(t.toFixed(2))),
      maxSpeedKmh: race.player.car.speedKmh,
    };
    document.title = `AUTOPLAY ${JSON.stringify(report)}`;
    statusEl.textContent = `AUTOPLAY ${JSON.stringify(report)}`;
    autoplay.done = true;
  }
}

function render() {
  const { width, height } = viewSize();
  ctx.clearRect(0, 0, width, height);
  if (screen === 'menu') {
    drawMenu(ctx, selection, bestTimes, width, height, input.mouse, builtTracks);
    return;
  }
  drawWorld(ctx, race, cam, width, height);
  if (race.phase === PHASE_COUNTDOWN) drawCountdown(ctx, race, width, height);
  else if (race.phase === PHASE_RACING) drawSpeedLines(ctx, race.player.car.speedKmh, width, height);
  const now = performance.now() / 1000;
  drawHUD(ctx, race, width, height, message && now < messageUntil ? message : null);
  if (race.phase === PHASE_FINISHED) drawResults(ctx, race, width, height);
  if (paused) drawPause(ctx, width, height);
  updateAudio(audio, race.player.car.speedKmh, race.player.car.drifting, race.phase === PHASE_RACING);
}

// ---- Screenshot and autoplay modes, driven by the URL (?shot=cover, ?autoplay=1) ----
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
if (shotName) {
  const staged = stageShot(shotName, (trackIndex, carIndex, seed) => createRace(builtTracks[trackIndex], CARS[carIndex], seed));
  race = staged.race;
  screen = 'race';
  cam.x = race.player.car.x;
  cam.y = race.player.car.y;
  cam.zoom = shotName === 'cover' ? 0.62 : 0.8;
  document.title = `SHOT ${shotName} phase=${race.phase} lap=${race.lap} pos=${race.position} time=${race.time.toFixed(1)}`;
  render();
  if (staged.message) {
    // Announce the staged moment over the frame, the way the live game would.
    const { width, height } = viewSize();
    drawHUD(ctx, race, width, height, staged.message);
  }
} else {
  const autoplaySeconds = Number(params.get('autoplay') || 0);
  if (autoplaySeconds > 0) {
    const trackIndex = Number(params.get('track') || 0);
    autoplay = { seconds: autoplaySeconds, done: false };
    startRace(trackIndex, 0);
  }
  let last = performance.now();
  let accumulator = 0;
  function loop(now) {
    const frameDt = Math.min(0.1, (now - last) / 1000);
    last = now;
    accumulator += frameDt;
    while (accumulator >= STEP) {
      step(STEP);
      accumulator -= STEP;
      if (autoplay && autoplay.done) break;
    }
    render();
    endFrameInput(input);
    if (!autoplay || !autoplay.done) requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

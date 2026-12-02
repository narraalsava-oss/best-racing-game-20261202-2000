// The interface drawn over the world: speed, lap, position, times, minimap, standings,
// countdown lights, menus and results. Screen space only, kept off the road, big enough to
// read when the screenshot is shrunk to a contact sheet.
import { CARS, COUNTDOWN_SECONDS, RACE_LAPS, TRACKS } from './config.js';
import { formatTime, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING, standings } from './race.js';

export const menuZones = { tracks: [], cars: [], start: null, hoverTrack: -1, hoverCar: -1 };

const TITLE_FONT = "'Arial Black', 'Segoe UI', sans-serif";
const BODY_FONT = "'Segoe UI', Arial, sans-serif";
const MONO_FONT = "'Consolas', 'SF Mono', monospace";

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.save();
  ctx.fillStyle = `rgba(12,14,20,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, font, color, align = 'left') {
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
  ctx.restore();
}

/** The racing HUD: speed, lap, position, times, minimap and standings. */
export function drawHUD(ctx, race, width, height, message) {
  const player = race.player.car;
  const pos = race.position;

  // Top-left: speed, big enough to read at a glance.
  panel(ctx, 16, 14, 190, 108);
  text(ctx, String(player.speedKmh), 28, 76, `64px ${TITLE_FONT}`, '#ffffff');
  text(ctx, 'km/h', 158, 76, `15px ${BODY_FONT}`, '#c8ccd4');
  if (player.boostTime > 0) {
    text(ctx, 'BOOST!', 28, 102, `bold 15px ${BODY_FONT}`, '#ff8c1a');
  } else if (player.driftCharge > 0.05) {
    ctx.fillStyle = '#2a2e38';
    ctx.fillRect(28, 104, 150, 8);
    ctx.fillStyle = '#ff8c1a';
    ctx.fillRect(28, 104, 150 * player.driftCharge, 8);
    text(ctx, 'DRIFT BOOST', 28, 98, `bold 11px ${BODY_FONT}`, '#ffb066');
  }

  // Top-centre: lap and position.
  panel(ctx, width / 2 - 130, 14, 260, 62);
  text(ctx, `LAP ${Math.min(race.lap, RACE_LAPS)}/${RACE_LAPS}`, width / 2 - 112, 42, `bold 24px ${BODY_FONT}`, '#ffffff');
  text(ctx, `P${pos}/8`, width / 2 + 112, 52, `44px ${TITLE_FONT}`, pos === 1 ? '#ffd23e' : '#ffffff', 'right');
  if (race.wrongWay) {
    text(ctx, 'WRONG WAY!', width / 2, 108, `bold 26px ${BODY_FONT}`, '#ff5346', 'center');
  }

  // Top-right: race clock and lap times.
  panel(ctx, width - 236, 14, 220, 92);
  text(ctx, formatTime(race.time), width - 28, 48, `26px ${MONO_FONT}`, '#ffffff', 'right');
  text(ctx, `LAST  ${formatTime(race.lastLap)}`, width - 28, 72, `14px ${MONO_FONT}`, '#c8ccd4', 'right');
  text(ctx, `BEST  ${formatTime(race.bestLap)}`, width - 28, 94, `14px ${MONO_FONT}`, '#ffd23e', 'right');

  // Bottom-right: minimap with every car as a dot.
  drawMinimap(ctx, race, width - 216, height - 156, 200, 140);

  // Bottom-left: live standings, top four plus the player.
  drawStandings(ctx, race, 16, height - 166);

  if (message) {
    text(ctx, message.text, width / 2, height * 0.42, `bold 44px ${TITLE_FONT}`, '#ffd23e', 'center');
  }
}

function drawMinimap(ctx, race, x, y, w, h) {
  const track = race.track;
  const b = track.bounds;
  const scale = Math.min(w / (b.width + 80), h / (b.height + 80));
  const ox = x + (w - b.width * scale) / 2 - b.minX * scale;
  const oy = y + (h - b.height * scale) / 2 - b.minY * scale;
  panel(ctx, x - 8, y - 8, w + 16, h + 16, 0.6);
  ctx.save();
  ctx.strokeStyle = '#8b93a3';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const pts = track.points;
  ctx.moveTo(ox + pts[0][0] * scale, oy + pts[0][1] * scale);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(ox + pts[i][0] * scale, oy + pts[i][1] * scale);
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  for (const driver of race.drivers) {
    const car = driver.car;
    ctx.fillStyle = driver.isPlayer ? '#ffffff' : car.def.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, driver.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (driver.isPlayer) {
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ox + car.x * scale, oy + car.y * scale, 7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawStandings(ctx, race, x, y) {
  const order = standings(race);
  const rows = [];
  for (const driver of order.slice(0, 4)) rows.push(driver);
  if (!rows.includes(race.player)) rows.push(race.player);
  panel(ctx, x, y, 190, 32 + rows.length * 24);
  text(ctx, 'STANDINGS', x + 12, y + 21, `bold 12px ${BODY_FONT}`, '#c8ccd4');
  rows.forEach((driver, i) => {
    const rowY = y + 34 + i * 24;
    const place = order.indexOf(driver) + 1;
    ctx.fillStyle = driver.car.def.color;
    ctx.fillRect(x + 12, rowY - 11, 12, 12);
    text(ctx, `P${place}`, x + 30, rowY + 1, `bold 13px ${BODY_FONT}`, driver.isPlayer ? '#ffd23e' : '#ffffff');
    text(ctx, driver.name, x + 66, rowY + 1, `bold 13px ${BODY_FONT}`, driver.isPlayer ? '#ffd23e' : '#ffffff');
  });
}

/** The 3-2-1-GO start lights, big and centred. */
export function drawCountdown(ctx, race, width, height) {
  const remaining = race.countdown;
  const lights = Math.ceil(remaining);
  const go = race.phase === PHASE_RACING && race.time < 0.6;
  const label = go || remaining <= 0 ? 'GO!' : String(Math.max(1, lights));
  ctx.save();
  ctx.translate(width / 2, height * 0.3);
  for (let i = 0; i < 3; i += 1) {
    const lit = COUNTDOWN_SECONDS - remaining > i;
    ctx.fillStyle = lit ? '#ff2e1f' : '#3a2020';
    ctx.beginPath();
    ctx.arc(-70 + i * 70, 0, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  text(ctx, label, 0, 130, `90px ${TITLE_FONT}`, go ? '#3fae5a' : '#ffffff', 'center');
  ctx.restore();
}

/** The menu: title, track cards with their shapes, car cards, controls, best times. */
export function drawMenu(ctx, selection, bestTimes, width, height, mouse, builtTracks) {
  const track = TRACKS[selection.track];
  ctx.save();
  ctx.fillStyle = '#14101d';
  ctx.fillRect(0, 0, width, height);
  // Dusk gradient band behind the title.
  const grad = ctx.createLinearGradient(0, 0, 0, 240);
  grad.addColorStop(0, '#ff8c1a');
  grad.addColorStop(0.55, '#c23a4e');
  grad.addColorStop(1, '#14101d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, 240);

  text(ctx, 'EMBER CIRCUIT', width / 2, 108, `72px ${TITLE_FONT}`, '#ffffff', 'center');
  text(ctx, 'A TOP-DOWN ARCADE RACER  ·  3 TRACKS  ·  4 CARS  ·  8 DRIVERS  ·  3 LAPS', width / 2, 148, `bold 16px ${BODY_FONT}`, '#ffe9c8', 'center');
  text(ctx, 'Brake early. Drift the hairpins. Beat the field.', width / 2, 176, `15px ${BODY_FONT}`, '#ffe9c8', 'center');

  // Track cards.
  text(ctx, 'CHOOSE YOUR TRACK', 80, 258, `bold 18px ${BODY_FONT}`, '#ffffff');
  menuZones.tracks = [];
  TRACKS.forEach((t, i) => {
    const x = 80 + i * 400;
    const y = 272;
    const w = 370;
    const h = 150;
    const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    const selected = i === selection.track;
    panel(ctx, x, y, w, h, selected ? 0.95 : 0.65);
    if (selected) {
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.stroke();
    } else if (hover) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.stroke();
    }
    drawTrackPreview(ctx, builtTracks[i], x + 16, y + 12, 150, 90);
    text(ctx, t.name, x + 182, y + 44, `bold 20px ${BODY_FONT}`, '#ffffff');
    text(ctx, t.blurb, x + 182, y + 70, `14px ${BODY_FONT}`, '#c8ccd4');
    const best = bestTimes[`${t.id}`];
    text(ctx, best ? `BEST  ${formatTime(best)}` : 'NO TIME YET', x + 182, y + 96, `13px ${MONO_FONT}`, '#ffd23e');
    text(ctx, '3 LAPS · 8 CARS', x + 182, y + 120, `13px ${BODY_FONT}`, '#9aa0ac');
    menuZones.tracks.push({ x, y, w, h, index: i });
  });

  // Car cards.
  text(ctx, 'CHOOSE YOUR CAR', 80, 462, `bold 18px ${BODY_FONT}`, '#ffffff');
  menuZones.cars = [];
  CARS.forEach((car, i) => {
    const x = 80 + i * 290;
    const y = 476;
    const w = 270;
    const h = 96;
    const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    const selected = i === selection.car;
    panel(ctx, x, y, w, h, selected ? 0.95 : 0.65);
    if (selected) {
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.stroke();
    } else if (hover) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.stroke();
    }
    drawCarPreview(ctx, car, x + 62, y + 48);
    text(ctx, car.name, x + 118, y + 38, `bold 17px ${BODY_FONT}`, '#ffffff');
    text(ctx, car.blurb, x + 118, y + 60, `13px ${BODY_FONT}`, '#c8ccd4');
    text(ctx, `TOP ${Math.round(car.topSpeed * 0.5)} km/h`, x + 118, y + 82, `12px ${MONO_FONT}`, '#9aa0ac');
    menuZones.cars.push({ x, y, w, h, index: i });
  });

  // Start button and controls.
  const bx = width / 2 - 150;
  const by = 596;
  panel(ctx, bx, by, 300, 56, 0.95);
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.roundRect(bx, by, 300, 56, 10);
  ctx.fill();
  text(ctx, 'START RACE  ▶', width / 2, by + 38, `bold 24px ${BODY_FONT}`, '#14101d', 'center');
  menuZones.start = { x: bx, y: by, w: 300, h: 56 };
  text(ctx, 'ARROWS / WASD drive  ·  SPACE drift  ·  S brake  ·  R restart  ·  P pause  ·  M mute', width / 2, 680, `14px ${BODY_FONT}`, '#9aa0ac', 'center');
  ctx.restore();
}

function drawTrackPreview(ctx, trackDef, x, y, w, h) {
  // A small silhouette of the track's shape, drawn from its real control points.
  ctx.save();
  ctx.strokeStyle = '#e8e4d8';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  // Reuse the built track's points when available; fall back to a rounded rect.
  const pts = trackDef.points;
  if (pts && pts.length > 0) {
    const b = trackDef.bounds;
    const scale = Math.min(w / b.width, h / b.height);
    const ox = x + (w - b.width * scale) / 2 - b.minX * scale;
    const oy = y + (h - b.height * scale) / 2 - b.minY * scale;
    ctx.moveTo(ox + pts[0][0] * scale, oy + pts[0][1] * scale);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(ox + pts[i][0] * scale, oy + pts[i][1] * scale);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

function drawCarPreview(ctx, car, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.35);
  ctx.fillStyle = '#14161c';
  ctx.fillRect(-24, -14, 12, 7);
  ctx.fillRect(-24, 7, 12, 7);
  ctx.fillRect(12, -14, 12, 7);
  ctx.fillRect(12, 7, 12, 7);
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.moveTo(-24, -9);
  ctx.lineTo(-14, -12);
  ctx.lineTo(14, -12);
  ctx.lineTo(24, -4);
  ctx.lineTo(24, 4);
  ctx.lineTo(14, 12);
  ctx.lineTo(-14, 12);
  ctx.lineTo(-24, 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = car.accent;
  ctx.fillRect(-20, -3, 40, 6);
  ctx.fillStyle = '#1b2a3a';
  ctx.beginPath();
  ctx.ellipse(-2, 0, 9, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The results screen: final standings, lap times, and what to do next. */
export function drawResults(ctx, race, width, height) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,10,16,0.72)';
  ctx.fillRect(0, 0, width, height);
  const pos = race.position;
  text(ctx, pos === 1 ? 'YOU WIN!' : `P${pos} — RACE OVER`, width / 2, 130, `64px ${TITLE_FONT}`, pos === 1 ? '#ffd23e' : '#ffffff', 'center');
  text(ctx, `${race.track.name}  ·  ${formatTime(race.time)}  ·  BEST LAP ${formatTime(race.bestLap)}`, width / 2, 168, `bold 18px ${BODY_FONT}`, '#c8ccd4', 'center');

  const x = width / 2 - 320;
  const y = 200;
  panel(ctx, x, y, 640, 66 + race.results.length * 36, 0.9);
  text(ctx, 'POS', x + 24, y + 40, `bold 14px ${BODY_FONT}`, '#9aa0ac');
  text(ctx, 'DRIVER', x + 110, y + 40, `bold 14px ${BODY_FONT}`, '#9aa0ac');
  text(ctx, 'BEST LAP', x + 470, y + 40, `bold 14px ${BODY_FONT}`, '#9aa0ac', 'right');
  race.results.forEach((row, i) => {
    const rowY = y + 40 + (i + 1) * 36;
    if (row.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,62,0.14)';
      ctx.fillRect(x + 8, rowY - 26, 624, 32);
    }
    ctx.fillStyle = row.color;
    ctx.fillRect(x + 24, rowY - 24, 16, 16);
    text(ctx, `P${row.position}`, x + 52, rowY - 8, `bold 18px ${BODY_FONT}`, row.isPlayer ? '#ffd23e' : '#ffffff');
    text(ctx, row.name, x + 110, rowY - 8, `bold 18px ${BODY_FONT}`, row.isPlayer ? '#ffd23e' : '#ffffff');
    text(ctx, row.isPlayer ? formatTime(race.bestLap) : '—', x + 470, rowY - 8, `16px ${MONO_FONT}`, '#c8ccd4', 'right');
  });
  text(ctx, 'R — race again    ·    M — back to menu', width / 2, y + 66 + race.results.length * 36 + 40, `16px ${BODY_FONT}`, '#9aa0ac', 'center');
  ctx.restore();
}

/** The pause overlay. */
export function drawPause(ctx, width, height) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,10,16,0.6)';
  ctx.fillRect(0, 0, width, height);
  text(ctx, 'PAUSED', width / 2, height / 2 - 10, `64px ${TITLE_FONT}`, '#ffffff', 'center');
  text(ctx, 'P — resume    ·    R — restart    ·    M — menu', width / 2, height / 2 + 40, `17px ${BODY_FONT}`, '#c8ccd4', 'center');
  ctx.restore();
}

export { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING };

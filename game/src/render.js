// World rendering: the track, its decorations, the cars, skid marks, smoke and sparks.
// Everything is drawn procedurally on one canvas — no images, no network — in world space
// under the camera transform, so the road, the cars and the effects all share one view.
import { CAR_LENGTH, CAR_WIDTH } from './car.js';
import { pointAt } from './tracks.js';

/** Draw the whole world for one frame. `cam` is { x, y, zoom, shake }. */
export function drawWorld(ctx, race, cam, width, height) {
  const track = race.track;
  ctx.save();
  ctx.fillStyle = track.grass;
  ctx.fillRect(0, 0, width, height);
  const shakeX = (Math.random() - 0.5) * race.shake;
  const shakeY = (Math.random() - 0.5) * race.shake;
  ctx.translate(width / 2, height / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x + shakeX, -cam.y + shakeY);

  drawGroundPattern(ctx, race);
  drawDecorations(ctx, race, cam);
  drawTrack(ctx, track);
  drawStartLine(ctx, track);
  drawSkidMarks(ctx, race);
  drawCars(ctx, race);
  drawParticles(ctx, race);
  ctx.restore();
}

/** Mown-grass stripes across the whole world, so the off-road reads as grass, not void. */
function drawGroundPattern(ctx, race) {
  const track = race.track;
  const b = track.bounds;
  ctx.save();
  ctx.fillStyle = track.grassDark;
  ctx.globalAlpha = 0.45;
  const stripe = 260;
  for (let y = Math.floor((b.minY - 400) / stripe) * stripe; y < b.maxY + 400; y += stripe * 2) {
    ctx.fillRect(b.minX - 400, y, b.width + 800, stripe);
  }
  ctx.restore();
}

function trackPath(ctx, track) {
  ctx.beginPath();
  const pts = track.points;
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function drawTrack(ctx, track) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Outer edge, then the asphalt, then a lighter inner band for depth.
  trackPath(ctx, track);
  ctx.strokeStyle = track.edge;
  ctx.lineWidth = track.width + 12;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = track.asphalt;
  ctx.lineWidth = track.width;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = track.asphaltLight;
  ctx.lineWidth = track.width - 26;
  ctx.stroke();
  // Centre dashes, faint so they never fight the cars.
  trackPath(ctx, track);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4;
  ctx.setLineDash([34, 44]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/** The checkered start/finish line across the road at s = 0. */
function drawStartLine(ctx, track) {
  const at = pointAt(track, 0);
  const half = track.width / 2;
  const cols = 8;
  const rows = 2;
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(at.angle);
  const cellW = (half * 2) / cols;
  const cellH = 16;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f2e8';
      ctx.fillRect(-half + c * cellW, -cellH + r * cellH, cellW + 0.5, cellH + 0.5);
    }
  }
  ctx.restore();
}

function drawDecorations(ctx, race, cam) {
  const track = race.track;
  const viewHalfW = (1280 / cam.zoom) * 0.5 + 200;
  const viewHalfH = (720 / cam.zoom) * 0.5 + 200;
  for (const d of track.decorations) {
    if (Math.abs(d.x - cam.x) > viewHalfW || Math.abs(d.y - cam.y) > viewHalfH) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rot);
    const s = d.size;
    if (d.kind === 'tree') {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(6 * s, 8 * s, 26 * s, 20 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2c5a26';
      ctx.beginPath();
      ctx.arc(0, 0, 24 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3f7d33';
      ctx.beginPath();
      ctx.arc(-6 * s, -6 * s, 15 * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'stand') {
      ctx.fillStyle = '#20242e';
      ctx.fillRect(-52 * s, -30 * s, 104 * s, 60 * s);
      ctx.fillStyle = '#e8443a';
      ctx.fillRect(-52 * s, -30 * s, 104 * s, 12 * s);
      ctx.fillStyle = '#f2ede0';
      for (let i = 0; i < 5; i += 1) ctx.fillRect(-44 * s + i * 19 * s, -12 * s, 10 * s, 22 * s);
    } else if (d.kind === 'building') {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(-38 * s + 6, -30 * s + 8, 84 * s, 68 * s);
      ctx.fillStyle = '#6b6f7a';
      ctx.fillRect(-38 * s, -30 * s, 84 * s, 68 * s);
      ctx.fillStyle = '#ffd23e';
      for (let i = 0; i < 3; i += 1) {
        for (let j = 0; j < 2; j += 1) ctx.fillRect(-28 * s + i * 26 * s, -20 * s + j * 26 * s, 14 * s, 12 * s);
      }
    } else if (d.kind === 'lamp') {
      ctx.strokeStyle = '#2a2e38';
      ctx.lineWidth = 4 * s;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -34 * s);
      ctx.stroke();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(0, -36 * s, 6 * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'rock') {
      ctx.fillStyle = '#7a7d84';
      ctx.beginPath();
      ctx.moveTo(-18 * s, 10 * s);
      ctx.lineTo(-8 * s, -14 * s);
      ctx.lineTo(14 * s, -8 * s);
      ctx.lineTo(18 * s, 12 * s);
      ctx.closePath();
      ctx.fill();
    } else if (d.kind === 'cactus') {
      ctx.strokeStyle = '#3f7d33';
      ctx.lineWidth = 7 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 14 * s);
      ctx.lineTo(0, -18 * s);
      ctx.moveTo(0, -2 * s);
      ctx.lineTo(-12 * s, -2 * s);
      ctx.lineTo(-12 * s, -12 * s);
      ctx.moveTo(0, -8 * s);
      ctx.lineTo(12 * s, -8 * s);
      ctx.lineTo(12 * s, -18 * s);
      ctx.stroke();
    } else {
      // Tyre stack.
      ctx.fillStyle = '#1c1e24';
      ctx.beginPath();
      ctx.arc(0, 0, 16 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a3d46';
      ctx.beginPath();
      ctx.arc(0, 0, 9 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1c1e24';
      ctx.beginPath();
      ctx.arc(0, 0, 4 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawSkidMarks(ctx, race) {
  ctx.save();
  ctx.strokeStyle = '#151312';
  ctx.lineCap = 'round';
  for (const mark of race.skidMarks) {
    ctx.globalAlpha = Math.min(0.75, mark.alpha + 0.2);
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(mark.x1, mark.y1);
    ctx.lineTo(mark.x2, mark.y2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCars(ctx, race) {
  // Back of the field first, so the leader draws on top where cars overlap.
  const order = [...race.drivers].sort((a, b) => a.car.distance - b.car.distance);
  for (const driver of order) drawCar(ctx, driver);
}

function drawCar(ctx, driver) {
  const car = driver.car;
  const def = car.def;
  ctx.save();
  ctx.translate(car.x, car.y);
  // Soft shadow, offset down-right.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(3, 5, CAR_LENGTH * 0.52, CAR_WIDTH * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  drawCarBody(ctx, def);
  ctx.restore();

  if (driver.isPlayer) {
    // The player's marker: a gold chevron floating above the car, visible at a glance.
    ctx.save();
    ctx.translate(car.x, car.y - 34);
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(-9, -6);
    ctx.lineTo(9, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

/** One car's body, by silhouette: formula, coupe, boxy or wide — told apart at a glance. */
function drawCarBody(ctx, def) {
  const L = CAR_LENGTH;
  const W = CAR_WIDTH;
  const shape = def.shape || 'coupe';
  ctx.fillStyle = '#14161c';
  if (shape === 'formula') {
    // Open wheels at the corners, long nose, big rear wing.
    for (const [wx, wy] of [[-L / 2 + 7, -W / 2 - 2], [-L / 2 + 7, W / 2 + 2], [L / 2 - 9, -W / 2 - 2], [L / 2 - 9, W / 2 + 2]]) {
      ctx.fillRect(wx - 6, wy - 5, 12, 10);
    }
  } else {
    ctx.fillRect(-L / 2 + 2, -W / 2 - 3, 12, 7);
    ctx.fillRect(-L / 2 + 2, W / 2 - 4, 12, 7);
    ctx.fillRect(L / 2 - 14, -W / 2 - 3, 12, 7);
    ctx.fillRect(L / 2 - 14, W / 2 - 4, 12, 7);
  }

  ctx.fillStyle = def.color;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (shape === 'formula') {
    ctx.moveTo(-L / 2 - 2, -7);
    ctx.lineTo(L / 2 - 14, -8);
    ctx.lineTo(L / 2, -5);
    ctx.lineTo(L / 2, 5);
    ctx.lineTo(L / 2 - 14, 8);
    ctx.lineTo(-L / 2 - 2, 7);
    ctx.closePath();
  } else if (shape === 'boxy') {
    ctx.rect(-L / 2, -W / 2, L, W);
  } else if (shape === 'wide') {
    ctx.moveTo(-L / 2, -W / 2 + 2);
    ctx.lineTo(-L / 2 + 8, -W / 2 - 2);
    ctx.lineTo(L / 2 - 10, -W / 2 - 2);
    ctx.lineTo(L / 2, -W / 2 + 6);
    ctx.lineTo(L / 2, W / 2 - 6);
    ctx.lineTo(L / 2 - 10, W / 2 + 2);
    ctx.lineTo(-L / 2 + 8, W / 2 + 2);
    ctx.lineTo(-L / 2, W / 2 - 2);
    ctx.closePath();
  } else {
    ctx.moveTo(-L / 2, -W / 2 + 4);
    ctx.lineTo(-L / 2 + 10, -W / 2);
    ctx.lineTo(L / 2 - 8, -W / 2 + 2);
    ctx.lineTo(L / 2, -3);
    ctx.lineTo(L / 2, 3);
    ctx.lineTo(L / 2 - 8, W / 2 - 2);
    ctx.lineTo(-L / 2 + 10, W / 2);
    ctx.lineTo(-L / 2, W / 2 - 4);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();

  // Racing stripe down the middle.
  ctx.fillStyle = def.accent || '#ffffff';
  ctx.globalAlpha = 0.9;
  ctx.fillRect(-L / 2 + 4, -3, L - 10, 6);
  ctx.globalAlpha = 1;

  // Cockpit and rear wing, by shape.
  ctx.fillStyle = '#1b2a3a';
  if (shape === 'formula') {
    ctx.beginPath();
    ctx.ellipse(2, 0, 9, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = def.color;
    ctx.fillRect(-L / 2 - 5, -W / 2 - 5, 5, W + 10);
  } else {
    ctx.beginPath();
    ctx.ellipse(-2, 0, 10, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-L / 2 - 1, -W / 2 - 2, 4, W + 4);
  }

  // Headlights.
  ctx.fillStyle = '#fff6c8';
  ctx.fillRect(L / 2 - 2, -W / 2 + 4, 2.5, 4);
  ctx.fillRect(L / 2 - 2, W / 2 - 8, 2.5, 4);
}

function drawParticles(ctx, race) {
  for (const p of race.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'smoke' || p.kind === 'dust') {
      ctx.fillStyle = p.kind === 'smoke' ? `rgba(220,220,220,${0.35 * a})` : `rgba(190,160,110,${0.4 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.strokeStyle = `rgba(255,210,62,${a})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      ctx.stroke();
    } else {
      ctx.fillStyle = `rgba(255,140,26,${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Speed lines at the screen edges: the faster the player, the more the world streaks. */
export function drawSpeedLines(ctx, speedKmh, width, height) {
  if (speedKmh < 120) return;
  const strength = Math.min(1, (speedKmh - 120) / 110);
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${0.28 * strength})`;
  ctx.lineWidth = 2;
  const cx = width / 2;
  const cy = height / 2;
  for (let i = 0; i < 14; i += 1) {
    const angle = (i / 14) * Math.PI * 2 + 0.35;
    const r0 = Math.max(width, height) * 0.42;
    const r1 = r0 + 60 + strength * 70;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
    ctx.lineTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
    ctx.stroke();
  }
  ctx.restore();
}

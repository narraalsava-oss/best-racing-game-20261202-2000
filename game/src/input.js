// Keyboard and mouse input, read fresh every frame. Keys are tracked by code so WASD and
// the arrows are the same control, and clicks are queued with their canvas coordinates so
// the menu can be driven with the mouse.
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    justPressed: new Set(),
    clicks: [],
    mouse: { x: 0, y: 0 },
  };
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat) input.justPressed.add(event.code);
    input.keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => input.keys.delete(event.code));
  window.addEventListener('blur', () => input.keys.clear());
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.clicks.push({ x: event.clientX - rect.left, y: event.clientY - rect.top });
  });
  return input;
}

/** Clear the per-frame edge state after the game has read it. */
export function endFrameInput(input) {
  input.justPressed.clear();
  input.clicks.length = 0;
}

function keyDown(input, ...codes) {
  return codes.some((code) => input.keys.has(code));
}

/** The player's driving inputs for this frame, from keyboard state. */
export function readDriveInput(input) {
  return {
    throttle: keyDown(input, 'ArrowUp', 'KeyW'),
    brake: keyDown(input, 'ArrowDown', 'KeyS'),
    steer: (keyDown(input, 'ArrowLeft', 'KeyA') ? -1 : 0) + (keyDown(input, 'ArrowRight', 'KeyD') ? 1 : 0),
    drift: keyDown(input, 'Space', 'ShiftLeft', 'ShiftRight'),
  };
}

/** True when the key was pressed since the last frame. */
export function pressed(input, ...codes) {
  return codes.some((code) => input.justPressed.has(code));
}

/** The first click this frame inside `rect` ({x, y, w, h}), or null. */
export function clickedIn(input, rect) {
  for (const click of input.clicks) {
    if (click.x >= rect.x && click.x <= rect.x + rect.w && click.y >= rect.y && click.y <= rect.y + rect.h) return click;
  }
  return null;
}

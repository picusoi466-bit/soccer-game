// Stadium Sparks — input: keyboard and mouse, kept in one place so the
// game loop reads a single `InputState` instead of DOM events.

export function createInput(canvas) {
  const keys = new Set();
  // Edge-triggered queue: every keydown lands here exactly once, so a
  // quick tap is never lost when keydown and keyup fall between frames.
  const pressedQueue = [];
  const state = {
    keys,
    pressedQueue,
    moveX: 0, // -1..1, from WASD / arrow keys
    moveY: 0,
    sprint: false,
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    mouseClicked: false, // consumed by the game loop each frame
    mouseClickedRight: false,
  };

  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
  };

  function refreshMove() {
    state.moveX = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
    state.moveY = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    pressedQueue.push(event.code);
    const mapped = KEYMAP[event.code];
    if (mapped) {
      keys.add(mapped);
      refreshMove();
      event.preventDefault();
      return;
    }
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      state.sprint = true;
      event.preventDefault();
      return;
    }
    keys.add(event.code);
    if (event.code === 'Space') event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    const mapped = KEYMAP[event.code];
    if (mapped) {
      keys.delete(mapped);
      refreshMove();
      return;
    }
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') state.sprint = false;
    keys.delete(event.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
    state.sprint = false;
    refreshMove();
  });

  function trackMouse(event) {
    const rect = canvas.getBoundingClientRect();
    state.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    state.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  }

  canvas.addEventListener('mousemove', trackMouse);
  canvas.addEventListener('mousedown', (event) => {
    trackMouse(event);
    state.mouseDown = true;
    if (event.button === 0) state.mouseClicked = true;
    if (event.button === 2) state.mouseClickedRight = true;
  });
  window.addEventListener('mouseup', () => { state.mouseDown = false; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return state;
}

// Edge-triggered key presses: every keydown, exactly once, in order.
export function createKeyPresses(input) {
  return function pollKeyPresses() {
    return input.pressedQueue.splice(0);
  };
}

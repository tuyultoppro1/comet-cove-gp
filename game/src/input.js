// Keyboard and on-screen touch controls merged into one control state.
// Arrows/WASD drive, Shift drifts, Space/E fires the item, P/Esc pauses,
// M mutes, Enter confirms menus.
export function createInput(handlers) {
  const keys = new Set();
  const touch = { left: false, right: false, gas: false, brake: false, drift: false, item: false };
  let itemQueued = false;

  const DRIVE_KEYS = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '];
  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (DRIVE_KEYS.includes(key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    if (key === ' ' || key === 'e') itemQueued = true;
    if (key === 'p' || key === 'escape') handlers.onPause();
    if (key === 'm') handlers.onMute();
    if (key === 'enter') handlers.onConfirm();
    handlers.onAnyKey();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  // Touch buttons are plain divs in index.html with data-touch attributes.
  for (const el of document.querySelectorAll('[data-touch]')) {
    const name = el.getAttribute('data-touch');
    const press = (event) => {
      event.preventDefault();
      touch[name] = true;
      if (name === 'item') itemQueued = true;
      handlers.onAnyKey();
    };
    const release = (event) => { event.preventDefault(); touch[name] = false; };
    el.addEventListener('pointerdown', press);
    el.addEventListener('pointerup', release);
    el.addEventListener('pointerleave', release);
    el.addEventListener('pointercancel', release);
  }

  return {
    // Snapshot for one physics step; consumes the queued item press.
    readControl() {
      const left = keys.has('arrowleft') || keys.has('a') || touch.left;
      const right = keys.has('arrowright') || keys.has('d') || touch.right;
      const control = {
        steer: (right ? 1 : 0) - (left ? 1 : 0),
        gas: keys.has('arrowup') || keys.has('w') || touch.gas,
        brake: keys.has('arrowdown') || keys.has('s') || touch.brake,
        drift: keys.has('shift') || touch.drift,
        useItem: itemQueued,
      };
      itemQueued = false;
      return control;
    },
    queueItem() { itemQueued = true; },
  };
}

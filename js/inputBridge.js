/**
 * InputBridge handles standard HID Keyboard input (Bluetooth / USB keyboard sending A–Z)
 * plus Arrow keys for smooth desk-rolling simulation and Space for contextual actions.
 *
 * Uses CalibrationStore to translate physical keys -> 3D sphere slots.
 * Also supports a capture handler for the interactive Calibration screen.
 */
export class InputBridge {
  constructor(engine, calibration, callbacks = {}) {
    this.engine = engine;
    this.calibration = calibration;
    this.callbacks = callbacks;

    this.arrowState = { up: false, down: false, left: false, right: false };
    this.captureHandler = null;

    this._bindKeyboard();
  }

  setCaptureHandler(fn) {
    this.captureHandler = fn;
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (e.code === 'Escape' && this.captureHandler) {
        if (this.callbacks.onCancelCapture) this.callbacks.onCancelCapture();
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat && this.callbacks.onTogglePen) {
          this.callbacks.onTogglePen();
        }
        return;
      }

      if (e.key === 'ArrowUp') { e.preventDefault(); this.arrowState.up = true; return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); this.arrowState.down = true; return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); this.arrowState.left = true; return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); this.arrowState.right = true; return; }

      const upper = e.key.toUpperCase();
      if (upper.length === 1 && upper >= 'A' && upper <= 'Z' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (this.captureHandler && !e.repeat) {
          if (this.captureHandler(upper)) return;
        }
        if (this.engine.demoActive && this.callbacks.onStopDemo) {
          this.callbacks.onStopDemo();
        }
        const slotId = this.calibration.getSlotForLetter(upper);
        if (slotId !== undefined) {
          this.engine.pressHardwareKey(slotId);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.key === 'ArrowUp') { this.arrowState.up = false; return; }
      if (e.key === 'ArrowDown') { this.arrowState.down = false; return; }
      if (e.key === 'ArrowLeft') { this.arrowState.left = false; return; }
      if (e.key === 'ArrowRight') { this.arrowState.right = false; return; }

      const upper = e.key.toUpperCase();
      if (upper.length === 1 && upper >= 'A' && upper <= 'Z') {
        const slotId = this.calibration.getSlotForLetter(upper);
        if (slotId !== undefined) {
          this.engine.releaseHardwareKey(slotId);
        }
      }
    });

    window.addEventListener('blur', () => {
      this.arrowState = { up: false, down: false, left: false, right: false };
      this.engine.setHardwareKeys([]);
    });
  }

  getContinuousVector() {
    let x = 0;
    let z = 0;
    if (this.arrowState.right) x += 1;
    if (this.arrowState.left) x -= 1;
    if (this.arrowState.down) z += 1;
    if (this.arrowState.up) z -= 1;
    return { x, z };
  }
}

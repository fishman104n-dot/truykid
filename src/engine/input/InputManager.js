import { createEmptyInputState } from './InputState.js';
import { KeyboardMouseProvider } from './KeyboardMouseProvider.js';
import { GamepadProvider } from './GamepadProvider.js';
import { TouchVirtualProvider } from './TouchVirtualProvider.js';

/**
 * Unified Cross-Platform InputManager (Adapter Pattern).
 * Seamlessly blends PC Keyboard+Mouse, Xbox/PS Gamepad, and Mobile/Tablet Virtual Controller.
 */
export class InputManager {
  constructor(canvasEl, eventBus) {
    this.bus = eventBus;
    this.activeDevice = this._detectInitialDevice();
    const onAct = (dev) => {
      if (this.activeDevice !== dev) {
        this.activeDevice = dev;
        this.bus?.emit('input:deviceChanged', { device: dev });
      }
    };
    this.kbm = new KeyboardMouseProvider(canvasEl, onAct);
    this.gamepad = new GamepadProvider(onAct);
    this.touch = new TouchVirtualProvider(onAct);
  }

  _detectInitialDevice() {
    if (typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0)) {
      return 'touch';
    }
    return 'kbm';
  }

  rumble(durationMs = 80, weak = 0.3, strong = 0.2) {
    if (this.activeDevice === 'gamepad') {
      this.gamepad.rumble(durationMs, weak, strong);
    } else if (this.activeDevice === 'touch' && navigator.vibrate) {
      try { navigator.vibrate(Math.min(45, durationMs)); } catch {}
    }
  }

  sample(dt, sensitivity = 1.0) {
    const state = createEmptyInputState();
    state.device = this.activeDevice;
    this.kbm.sample(state, sensitivity);
    this.gamepad.sample(state, dt, sensitivity);
    this.touch.sample(state, sensitivity);
    return state;
  }

  dispose() {
    this.kbm.dispose();
  }
}

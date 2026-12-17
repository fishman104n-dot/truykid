/**
 * Console Gamepad Provider (Web Gamepad API: Xbox / PlayStation / Generic).
 * Features deadzone filtering, exponential right-stick aim curve, and Haptic Rumble!
 */
export class GamepadProvider {
  constructor(onActivity) {
    this.onActivity = onActivity;
    this.deadzone = 0.14;
    this._prevButtons = [];
    this._activeSlot = 0;
  }

  _applyDeadzone(val) {
    if (Math.abs(val) < this.deadzone) return 0;
    const sign = Math.sign(val);
    const norm = (Math.abs(val) - this.deadzone) / (1 - this.deadzone);
    return sign * norm;
  }

  _pressed(pad, idx) {
    return Boolean(pad.buttons[idx]?.pressed);
  }

  _justPressed(pad, idx) {
    const cur = this._pressed(pad, idx);
    const prev = Boolean(this._prevButtons[idx]);
    return cur && !prev;
  }

  rumble(durationMs = 90, weak = 0.35, strong = 0.25) {
    const pads = navigator.getGamepads?.() || [];
    for (const pad of pads) {
      if (pad?.vibrationActuator?.playEffect) {
        pad.vibrationActuator.playEffect('dual-rumble', {
          duration: durationMs,
          weakMagnitude: weak,
          strongMagnitude: strong,
        }).catch(() => {});
        break;
      }
    }
  }

  sample(out, dt, sensitivity = 1.0) {
    const pads = navigator.getGamepads?.() || [];
    const pad = Array.from(pads).find((p) => p && p.connected);
    if (!pad) return;

    const lx = this._applyDeadzone(pad.axes[0] || 0);
    const ly = -this._applyDeadzone(pad.axes[1] || 0);
    const rx = this._applyDeadzone(pad.axes[2] || 0);
    const ry = this._applyDeadzone(pad.axes[3] || 0);

    if (Math.abs(lx) > 0 || Math.abs(ly) > 0 || Math.abs(rx) > 0 || Math.abs(ry) > 0 || pad.buttons.some((b) => b.pressed)) {
      this.onActivity?.('gamepad');
    }

    if (Math.hypot(lx, ly) > 0) {
      out.moveX = lx;
      out.moveY = ly;
    }

    // Exponential aim curve for precision aiming + fast turn at full deflection
    const aimSpeed = 2.65 * sensitivity * dt;
    out.lookDeltaX += Math.sign(rx) * Math.pow(Math.abs(rx), 1.65) * aimSpeed;
    out.lookDeltaY += Math.sign(ry) * Math.pow(Math.abs(ry), 1.65) * aimSpeed * 0.8;

    // Standard Gamepad Mapping: RT(7) Fire, LT(6) ADS, A(0) Jump, B(1) Crouch/Slide, X(2) Reload/Interact, Y(3) Next Weapon, LB(4) Ping, RB(5) Ult, R3(11) Cam
    if (this._pressed(pad, 7)) out.fire = true;
    if (this._pressed(pad, 6)) out.ads = true;
    if (this._pressed(pad, 0)) out.jumpHeld = true;
    if (this._justPressed(pad, 0)) out.jumpPressed = true;
    if (this._pressed(pad, 1)) out.crouchHeld = true;
    if (this._justPressed(pad, 1)) out.slidePressed = true;
    if (this._justPressed(pad, 2)) out.reloadPressed = true;
    if (this._pressed(pad, 2)) out.interactHeld = true;
    if (this._justPressed(pad, 3)) {
      this._activeSlot = (this._activeSlot + 1) % 4;
      out.slotPressed = this._activeSlot;
    }
    if (this._justPressed(pad, 4)) out.pingPressed = true;
    if (this._justPressed(pad, 5)) out.ultPressed = true;
    if (this._justPressed(pad, 11)) out.cameraTogglePressed = true;
    if (this._justPressed(pad, 12)) out.flashlightPressed = true;
    if (this._justPressed(pad, 9)) out.pausePressed = true;

    this._prevButtons = pad.buttons.map((b) => Boolean(b.pressed));
  }
}

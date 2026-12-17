/**
 * PC Keyboard + Mouse Input Provider (Pointer Lock + ADS sensitivity).
 */
export class KeyboardMouseProvider {
  constructor(canvasEl, onActivity) {
    this.canvasEl = canvasEl;
    this.onActivity = onActivity;
    this.keys = {};
    this.mouseLeft = false;
    this.mouseRight = false;
    this.lookX = 0;
    this.lookY = 0;
    this.edges = {
      jump: false,
      slide: false,
      reload: false,
      interact: false,
      ping: false,
      flashlight: false,
      ult: false,
      cameraToggle: false,
      pause: false,
      slot: -1,
    };
    this._bind();
  }

  _bind() {
    this._onKeyDown = (e) => {
      if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
      this.keys[e.code] = true;
      this.onActivity?.('kbm');
      if (e.repeat) return;
      if (e.code === 'Space') this.edges.jump = true;
      else if (e.code === 'KeyC' || e.code === 'ControlLeft') this.edges.slide = true;
      else if (e.code === 'KeyR') this.edges.reload = true;
      else if (e.code === 'KeyE') this.edges.interact = true;
      else if (e.code === 'KeyZ') this.edges.ping = true;
      else if (e.code === 'KeyL') this.edges.flashlight = true;
      else if (e.code === 'KeyU') this.edges.ult = true;
      else if (e.code === 'KeyT') this.edges.cameraToggle = true;
      else if (e.code === 'Escape' || e.code === 'KeyP') this.edges.pause = true;
      else if (e.code.startsWith('Digit')) {
        const n = Number(e.code.replace('Digit', ''));
        if (n >= 1 && n <= 6) this.edges.slot = n - 1;
      }
    };
    this._onKeyUp = (e) => { this.keys[e.code] = false; };
    this._onMouseDown = (e) => {
      if (e.target !== this.canvasEl) return;
      this.onActivity?.('kbm');
      if (e.button === 0) this.mouseLeft = true;
      if (e.button === 2) this.mouseRight = true;
    };
    this._onMouseUp = (e) => {
      if (e.button === 0) this.mouseLeft = false;
      if (e.button === 2) this.mouseRight = false;
    };
    this._onMouseMove = (e) => {
      if (document.pointerLockElement !== this.canvasEl) return;
      this.lookX += e.movementX;
      this.lookY += e.movementY;
    };
    this._onBlur = () => {
      this.keys = {};
      this.mouseLeft = false;
      this.mouseRight = false;
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('blur', this._onBlur);
  }

  sample(out, sensitivity = 1.0) {
    let mx = 0;
    let my = 0;
    if (this.keys.KeyW || this.keys.ArrowUp) my += 1;
    if (this.keys.KeyS || this.keys.ArrowDown) my -= 1;
    if (this.keys.KeyD || this.keys.ArrowRight) mx += 1;
    if (this.keys.KeyA || this.keys.ArrowLeft) mx -= 1;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }

    if (len > 0) { out.moveX = mx; out.moveY = my; }
    out.lookDeltaX += this.lookX * 0.0021 * sensitivity;
    out.lookDeltaY += this.lookY * 0.0021 * sensitivity;
    this.lookX = 0;
    this.lookY = 0;

    if (this.mouseLeft) out.fire = true;
    if (this.mouseRight) out.ads = true;
    if (this.keys.Space) out.jumpHeld = true;
    if (this.keys.ControlLeft || this.keys.KeyC) out.crouchHeld = true;
    if (this.keys.ShiftLeft) out.walkHeld = true;
    if (this.keys.KeyE) out.interactHeld = true;
    if (this.keys.Tab) out.scoreboardHeld = true;

    if (this.edges.jump) out.jumpPressed = true;
    if (this.edges.slide) out.slidePressed = true;
    if (this.edges.reload) out.reloadPressed = true;
    if (this.edges.interact) out.interactPressed = true;
    if (this.edges.ping) out.pingPressed = true;
    if (this.edges.flashlight) out.flashlightPressed = true;
    if (this.edges.ult) out.ultPressed = true;
    if (this.edges.cameraToggle) out.cameraTogglePressed = true;
    if (this.edges.pause) out.pausePressed = true;
    if (this.edges.slot >= 0) out.slotPressed = this.edges.slot;

    // Reset single-frame edges
    this.edges.jump = this.edges.slide = this.edges.reload = this.edges.interact = false;
    this.edges.ping = this.edges.flashlight = this.edges.ult = this.edges.cameraToggle = this.edges.pause = false;
    this.edges.slot = -1;
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('blur', this._onBlur);
  }
}

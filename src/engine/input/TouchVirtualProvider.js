/**
 * Mobile & Tablet Multi-Touch Virtual Controller Provider (PUBG Mobile / Truy Kich Mobile style).
 * Receives normalized joystick vectors, touch-drag aim deltas, and virtual button states from TouchControlsOverlay!
 */
export class TouchVirtualProvider {
  constructor(onActivity) {
    this.onActivity = onActivity;
    this.moveX = 0;
    this.moveY = 0;
    this.lookX = 0;
    this.lookY = 0;
    this.held = {
      fire: false,
      ads: false,
      jump: false,
      crouch: false,
      interact: false,
    };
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
  }

  setJoystick(x, y) {
    this.moveX = Math.max(-1, Math.min(1, x));
    this.moveY = Math.max(-1, Math.min(1, y));
    if (Math.hypot(x, y) > 0.05) this.onActivity?.('touch');
  }

  addLookDelta(dx, dy) {
    this.lookX += dx;
    this.lookY += dy;
    this.onActivity?.('touch');
  }

  setHeld(action, isDown) {
    this.onActivity?.('touch');
    if (action in this.held) this.held[action] = Boolean(isDown);
    if (isDown && action === 'jump') this.edges.jump = true;
    if (isDown && action === 'crouch') this.edges.slide = true;
    if (isDown && action === 'interact') this.edges.interact = true;
  }

  triggerAction(action, value = -1) {
    this.onActivity?.('touch');
    if (action === 'slot') this.edges.slot = value;
    else if (action in this.edges) this.edges[action] = true;
  }

  sample(out, sensitivity = 1.0) {
    if (Math.hypot(this.moveX, this.moveY) > 0.04) {
      out.moveX = this.moveX;
      out.moveY = this.moveY;
    }
    out.lookDeltaX += this.lookX * 0.0042 * sensitivity;
    out.lookDeltaY += this.lookY * 0.0042 * sensitivity;
    this.lookX = 0;
    this.lookY = 0;

    if (this.held.fire) out.fire = true;
    if (this.held.ads) out.ads = true;
    if (this.held.jump) out.jumpHeld = true;
    if (this.held.crouch) out.crouchHeld = true;
    if (this.held.interact) out.interactHeld = true;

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

    this.edges.jump = this.edges.slide = this.edges.reload = this.edges.interact = false;
    this.edges.ping = this.edges.flashlight = this.edges.ult = this.edges.cameraToggle = this.edges.pause = false;
    this.edges.slot = -1;
  }
}

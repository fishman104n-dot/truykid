/**
 * Normalized Cross-Platform Input Contract (DIP / Adapter Pattern).
 * PlayerController & WeaponSystem read ONLY InputState — agnostic of PC, Gamepad, or Touch!
 */
export function createEmptyInputState() {
  return {
    moveX: 0,          // -1 (left) to +1 (right)
    moveY: 0,          // -1 (back) to +1 (forward)
    lookDeltaX: 0,     // radians delta yaw
    lookDeltaY: 0,     // radians delta pitch
    fire: false,
    ads: false,
    jumpPressed: false,
    jumpHeld: false,
    crouchHeld: false,
    walkHeld: false,
    slidePressed: false,
    reloadPressed: false,
    interactHeld: false,
    interactPressed: false,
    pingPressed: false,
    flashlightPressed: false,
    ultPressed: false,
    cameraTogglePressed: false,
    scoreboardHeld: false,
    pausePressed: false,
    slotPressed: -1,   // 0..5 or -1
    device: 'kbm',     // 'kbm' | 'gamepad' | 'touch'
  };
}

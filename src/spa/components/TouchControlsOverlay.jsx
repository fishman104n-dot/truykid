import React, { useRef, useState } from 'react';

/**
 * Multi-Touch Virtual Controller Overlay (PUBG Mobile / Truy Kich Mobile style).
 * - Left half: Floating Virtual Joystick (move + auto-sprint at full push)
 * - Right half: Smooth Touch-Drag 360° Aim Zone
 * - Right Fire button supports simultaneous Hold-to-Fire + Drag-to-Aim!
 */
export function TouchControlsOverlay({ facadeRef, slots = [], activeSlot = 0, ultCharge = 0, contextHint = '', opacity = 0.85, scale = 1.0 }) {
  const [joy, setJoy] = useState({ active: false, cx: 110, cy: 0, dx: 0, dy: 0 });
  const joyTouchId = useRef(null);
  const aimTouchId = useRef(null);
  const aimLast = useRef({ x: 0, y: 0 });
  const fireDragTouchId = useRef(null);
  const fireLast = useRef({ x: 0, y: 0 });

  const touch = () => facadeRef.current?.input?.touch;

  const onMoveStart = (e) => {
    if (joyTouchId.current !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    joyTouchId.current = t.identifier;
    setJoy({ active: true, cx: t.clientX, cy: t.clientY, dx: 0, dy: 0 });
  };

  const onMoveMove = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier !== joyTouchId.current) continue;
      setJoy((prev) => {
        const maxR = 46;
        let dx = t.clientX - prev.cx;
        let dy = t.clientY - prev.cy;
        const len = Math.hypot(dx, dy);
        if (len > maxR) {
          dx = (dx / len) * maxR;
          dy = (dy / len) * maxR;
        }
        touch()?.setJoystick(dx / maxR, -dy / maxR);
        return { ...prev, dx, dy };
      });
    }
  };

  const onMoveEnd = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId.current) {
        joyTouchId.current = null;
        touch()?.setJoystick(0, 0);
        setJoy((prev) => ({ ...prev, active: false, dx: 0, dy: 0 }));
      }
    }
  };

  const onAimStart = (e) => {
    if (aimTouchId.current !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    aimTouchId.current = t.identifier;
    aimLast.current = { x: t.clientX, y: t.clientY };
  };

  const onAimMove = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier !== aimTouchId.current) continue;
      const dx = t.clientX - aimLast.current.x;
      const dy = t.clientY - aimLast.current.y;
      aimLast.current = { x: t.clientX, y: t.clientY };
      touch()?.addLookDelta(dx, dy);
    }
  };

  const onAimEnd = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === aimTouchId.current) aimTouchId.current = null;
    }
  };

  const onRightFireStart = (e) => {
    e.stopPropagation();
    const t = e.changedTouches[0];
    if (t) {
      fireDragTouchId.current = t.identifier;
      fireLast.current = { x: t.clientX, y: t.clientY };
    }
    touch()?.setHeld('fire', true);
  };

  const onRightFireMove = (e) => {
    e.stopPropagation();
    for (const t of e.changedTouches) {
      if (t.identifier !== fireDragTouchId.current) continue;
      const dx = t.clientX - fireLast.current.x;
      const dy = t.clientY - fireLast.current.y;
      fireLast.current = { x: t.clientX, y: t.clientY };
      touch()?.addLookDelta(dx, dy);
    }
  };

  const onRightFireEnd = (e) => {
    e.stopPropagation();
    fireDragTouchId.current = null;
    touch()?.setHeld('fire', false);
  };

  const btnStyle = { opacity, transform: `scale(${scale})` };

  return (
    <div className="touch-layer">
      {/* Left Half: Floating Virtual Joystick */}
      <div className="touch-move-zone" onTouchStart={onMoveStart} onTouchMove={onMoveMove} onTouchEnd={onMoveEnd} onTouchCancel={onMoveEnd} />
      {joy.active && (
        <div className="vjoy-base" style={{ left: joy.cx, top: joy.cy, opacity }}>
          <div className="vjoy-knob" style={{ left: `calc(50% + ${joy.dx}px)`, top: `calc(50% + ${joy.dy}px)` }} />
        </div>
      )}

      {/* Right Half: Smooth Touch-Drag 360° Aim */}
      <div className="touch-aim-zone" onTouchStart={onAimStart} onTouchMove={onAimMove} onTouchEnd={onAimEnd} onTouchCancel={onAimEnd} />

      {/* Dual Fire Buttons (Right Fire supports simultaneous drag-to-aim!) */}
      <button className="tbtn tbtn-fire-r" style={btnStyle} onTouchStart={onRightFireStart} onTouchMove={onRightFireMove} onTouchEnd={onRightFireEnd} onTouchCancel={onRightFireEnd} onMouseDown={() => touch()?.setHeld('fire', true)} onMouseUp={() => touch()?.setHeld('fire', false)}>
        🔥 BẮN
      </button>
      <button className="tbtn tbtn-fire-l" style={btnStyle} onTouchStart={() => touch()?.setHeld('fire', true)} onTouchEnd={() => touch()?.setHeld('fire', false)} onMouseDown={() => touch()?.setHeld('fire', true)} onMouseUp={() => touch()?.setHeld('fire', false)}>
        BẮN
      </button>

      {/* Action Buttons */}
      <button className="tbtn tbtn-ads" style={btnStyle} onTouchStart={() => touch()?.setHeld('ads', true)} onTouchEnd={() => touch()?.setHeld('ads', false)} onClick={() => touch()?.setHeld('ads', !touch()?.held?.ads)}>
        🎯 ADS
      </button>
      <button className="tbtn tbtn-jump" style={btnStyle} onTouchStart={() => touch()?.setHeld('jump', true)} onTouchEnd={() => touch()?.setHeld('jump', false)} onClick={() => touch()?.triggerAction('jump')}>
        ⬆️
      </button>
      <button className="tbtn tbtn-crouch" style={btnStyle} onTouchStart={() => touch()?.setHeld('crouch', true)} onTouchEnd={() => touch()?.setHeld('crouch', false)} onClick={() => touch()?.triggerAction('slide')}>
        ⬇️
      </button>
      <button className="tbtn tbtn-reload" style={btnStyle} onTouchStart={() => touch()?.triggerAction('reload')} onClick={() => touch()?.triggerAction('reload')}>
        🔄 R
      </button>
      <button className="tbtn tbtn-ping" style={btnStyle} onClick={() => touch()?.triggerAction('ping')}>📍</button>
      <button className="tbtn tbtn-cam" style={btnStyle} onClick={() => touch()?.triggerAction('cameraToggle')}>👁️</button>
      <button className="tbtn tbtn-light" style={btnStyle} onClick={() => touch()?.triggerAction('flashlight')}>🔦</button>
      <button
        className={`tbtn tbtn-ult ${ultCharge >= 100 ? 'ult-ready' : ''}`}
        style={btnStyle}
        onClick={() => touch()?.triggerAction('ult')}
      >
        ⚡{ultCharge >= 100 ? 'ULT' : `${ultCharge}%`}
      </button>
      {contextHint && (
        <button
          className="tbtn-context"
          style={{ opacity }}
          onTouchStart={() => touch()?.setHeld('interact', true)}
          onTouchEnd={() => touch()?.setHeld('interact', false)}
          onMouseDown={() => touch()?.setHeld('interact', true)}
          onMouseUp={() => touch()?.setHeld('interact', false)}
        >
          {contextHint}
        </button>
      )}

      {/* Tap-to-Switch Weapon Slots */}
      <div className="touch-slots-bar" style={{ opacity }}>
        {slots.slice(0, 4).map((name, idx) => (
          <button
            key={idx}
            className={`touch-slot-btn ${activeSlot === idx ? 'active' : ''}`}
            onClick={() => touch()?.triggerAction('slot', idx)}
          >
            {idx + 1}. {name}
          </button>
        ))}
      </div>
    </div>
  );
}

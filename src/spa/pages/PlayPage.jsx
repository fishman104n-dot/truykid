import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GameFacade } from '../../engine/GameFacade.js';
import { useApp } from '../context/AppContext.jsx';
import { TouchControlsOverlay } from '../components/TouchControlsOverlay.jsx';

export function PlayPage() {
  const { user, loadout, settings, activeBattleRoom, setActiveBattleRoom } = useApp();
  const nav = useNavigate();
  const hostRef = useRef(null);
  const facadeRef = useRef(null);

  const [preload, setPreload] = useState({ done: false, pct: 0, label: 'Đang chuẩn bị tài nguyên PBR...' });
  const [hud, setHud] = useState({
    hp: 100, armor: 100, alive: true, weaponName: 'AK-47 PBR', mag: 30, reserve: 120,
    activeSlot: 0, slots: ['AK-47', 'DEAGLE', 'KATANA', 'HE'], reloading: false,
    blueScore: 0, redScore: 0, matchTime: 300, matchGoal: 40, fps: 60, ultCharge: 35, ultName: 'EMP DISRUPTOR',
    c4Planted: false, c4Timer: 0, c4Site: '', c4ActionLabel: '', c4ActionProgress: 0, contextHint: '',
    yaw: 0, radarBlips: [], device: 'kbm',
  });
  const [killfeed, setKillfeed] = useState([]);
  const [banner, setBanner] = useState('');
  const [hitFlash, setHitFlash] = useState(null);
  const [dmgFlash, setDmgFlash] = useState(false);
  const [deadInfo, setDeadInfo] = useState(null);
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const facade = new GameFacade();
    facadeRef.current = facade;

    const unsubs = [
      facade.bus.on('preload:progress', (p) => {
        setPreload({ done: p.phase === 'match' && p.pct >= 100, pct: p.pct, label: p.label });
      }),
      facade.bus.on('hud:update', (snap) => setHud(snap)),
      facade.bus.on('hud:killfeed', (k) => {
        setKillfeed((prev) => [{ ...k, id: Date.now() + Math.random() }, ...prev].slice(0, 5));
      }),
      facade.bus.on('hud:banner', ({ text }) => {
        setBanner(text);
        setTimeout(() => setBanner(''), 2600);
      }),
      facade.bus.on('hud:hitmarker', (hm) => {
        setHitFlash(hm.headshot || hm.kill ? 'crit' : 'norm');
        setTimeout(() => setHitFlash(null), 150);
      }),
      facade.bus.on('hud:damage', () => {
        setDmgFlash(true);
        setTimeout(() => setDmgFlash(false), 220);
      }),
      facade.bus.on('hud:dead', (info) => setDeadInfo(info)),
      facade.bus.on('hud:respawned', () => setDeadInfo(null)),
      facade.bus.on('hud:pauseToggle', () => setPaused((p) => !p)),
      facade.bus.on('match:end', (res) => setResult(res)),
    ];

    const myOnline = activeBattleRoom?.state?.players?.get(activeBattleRoom.sessionId);
    facade.mount(hostRef.current, {
      mode: activeBattleRoom?.state?.mode || loadout.mode,
      mapId: activeBattleRoom?.state?.mapId || loadout.mapId,
      weather: activeBattleRoom?.state?.weather || loadout.weather,
      charId: loadout.charId,
      primaryWeapon: loadout.primaryWeapon,
      playerName: user?.displayName || 'ĐẶC NHIỆM',
      playerTeam: myOnline?.team || 'blue',
      fillBots: activeBattleRoom ? activeBattleRoom.state.fillBots : true,
      battleRoom: activeBattleRoom,
      difficulty: loadout.difficulty,
      settings,
    });

    return () => {
      unsubs.forEach((u) => u());
      facade.dispose();
    };
  }, []);

  const showTouch =
    settings.touchMode === 'always' ||
    (settings.touchMode === 'auto' && (hud.device === 'touch' || 'ontouchstart' in window || navigator.maxTouchPoints > 0));

  const fmtTime = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="play-root">
      <div className="play-canvas-host" ref={hostRef} onClick={() => !paused && !deadInfo && !result && facadeRef.current?.requestPointerLock()} />

      {/* STRICT 2-TIER PRE-LOADING BARRIER */}
      {!preload.done && (
        <div className="preload-screen">
          <h2 style={{ margin: 0, fontSize: 22 }}>⚡ ĐANG NẠP TÀI NGUYÊN REALISTIC PBR</h2>
          <div className="muted">{preload.label}</div>
          <div className="preload-track"><div className="preload-fill" style={{ width: `${preload.pct}%` }} /></div>
          <div style={{ fontWeight: 900, color: '#f59e0b' }}>{preload.pct}%</div>
        </div>
      )}

      {/* TACTICAL HUD */}
      {preload.done && (
        <div className="hud-layer">
          {dmgFlash && <div className="hud-dmg-vignette" />}
          <div className="hud-fps">
            FPS: {hud.fps} • {hud.device === 'touch' ? '📱 TOUCH' : hud.device === 'gamepad' ? '🎮 GAMEPAD' : '🖱️ PC'}
          </div>
          {/* Live Tactical Minimap Radar */}
          <div className="hud-radar">
            <div className="radar-self" />
            {(hud.radarBlips || []).map((b, i) => {
              const cos = Math.cos(hud.yaw || 0);
              const sin = Math.sin(hud.yaw || 0);
              const rx = (b.dx * cos - b.dz * sin) * 1.45;
              const ry = (b.dx * sin + b.dz * cos) * 1.45;
              const cx = Math.max(-46, Math.min(46, rx));
              const cy = Math.max(-46, Math.min(46, ry));
              return (
                <div
                  key={i}
                  className={`radar-dot ${b.ally ? 'ally' : 'enemy'}`}
                  style={{ left: `calc(50% + ${cx}px)`, top: `calc(50% + ${cy}px)` }}
                />
              );
            })}
          </div>
          <div className="hud-top">
            <span className="hud-score-b">{hud.blueScore}</span>
            <span className="hud-timer">{fmtTime(hud.matchTime)}</span>
            <span className="hud-score-r">{hud.redScore}</span>
          </div>
          {hud.c4Planted && (
            <div className="hud-c4-alert">💣 C4 SITE {hud.c4Site} — NỔ SAU {hud.c4Timer}s</div>
          )}
          {hud.c4ActionLabel && (
            <div className="hud-c4-progress">
              <div>{hud.c4ActionLabel}</div>
              <div className="preload-track" style={{ width: 220, height: 6, marginTop: 4 }}>
                <div className="preload-fill" style={{ width: `${Math.round(hud.c4ActionProgress * 100)}%` }} />
              </div>
            </div>
          )}
          <div className="hud-killfeed">
            {killfeed.map((k) => (
              <div key={k.id} className="kf-row">
                {k.killerName} [{k.weaponShort}{k.isHeadshot ? ' 🎯' : ''}] {k.victimName}
              </div>
            ))}
          </div>
          {banner && <div className="hud-banner">{banner}</div>}
          <div className={`hud-crosshair ${hitFlash ? `hit-${hitFlash}` : ''}`} />

          <div className="hud-vitals">
            <div style={{ fontWeight: 900, color: '#22c55e', fontSize: 18 }}>+ {hud.hp} HP</div>
            <div style={{ fontWeight: 800, color: '#38bdf8', fontSize: 14 }}>🛡️ {hud.armor} GIÁP</div>
            <div className="muted" style={{ marginTop: 4, color: hud.ultCharge >= 100 ? '#fde047' : undefined }}>
              ⚡ {hud.ultName} [U]: {hud.ultCharge}%
            </div>
          </div>

          <div className="hud-ammo">
            <div className="muted" style={{ fontWeight: 800 }}>{hud.weaponName}</div>
            <div style={{ fontSize: 24, fontWeight: 900 }}>
              {hud.reloading ? 'NẠP ĐẠN...' : `${hud.mag} / ${hud.reserve}`}
            </div>
          </div>
        </div>
      )}

      {/* MOBILE / TABLET VIRTUAL TOUCH CONTROLLER */}
      {preload.done && showTouch && !paused && !deadInfo && !result && (
        <TouchControlsOverlay
          facadeRef={facadeRef}
          slots={hud.slots}
          activeSlot={hud.activeSlot}
          ultCharge={hud.ultCharge}
          contextHint={hud.contextHint}
          opacity={settings.touchOpacity}
          scale={settings.touchScale}
        />
      )}

      {/* RESPAWN MODAL */}
      {deadInfo && !result && (
        <div className="hud-modal">
          <div className="card" style={{ textAlign: 'center', width: 340 }}>
            <h2 style={{ color: '#ef4444' }}>BẠN ĐÃ BỊ HẠ GỤC</h2>
            <p className="muted">Hạ bởi: {deadInfo.killer}</p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
              <button className="btn btn-primary" onClick={() => facadeRef.current?.respawn()}>⚡ HỒI SINH NGAY</button>
              <button className="btn" onClick={() => { setActiveBattleRoom(null); nav('/lobby'); }}>Về Sảnh</button>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {paused && !result && (
        <div className="hud-modal">
          <div className="card" style={{ textAlign: 'center', width: 320 }}>
            <h2>TẠM DỪNG</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button className="btn btn-primary" onClick={() => { setPaused(false); facadeRef.current?.requestPointerLock(); }}>TIẾP TỤC</button>
              <button className="btn btn-danger" onClick={() => { setActiveBattleRoom(null); nav('/lobby'); }}>RỜI TRẬN VỀ SẢNH</button>
            </div>
          </div>
        </div>
      )}

      {/* MATCH RESULT MODAL */}
      {result && (
        <div className="hud-modal">
          <div className="card" style={{ textAlign: 'center', width: 380 }}>
            <h2 style={{ fontSize: 24, color: result.victory ? '#22c55e' : '#ef4444' }}>
              {result.victory ? 'CHIẾN THẮNG!' : 'THẤT BẠI!'}
            </h2>
            <p className="muted">{result.subtitle} • 🏆 MVP: {result.mvpName}</p>
            <div className="grid-2" style={{ margin: '12px 0' }}>
              <div className="opt-card">Hạ gục: <b>{result.kills}</b></div>
              <div className="opt-card">Headshot: <b>{result.headshots}</b></div>
              <div className="opt-card">GP: <b>+{result.earnedGP}</b></div>
              <div className="opt-card">EXP: <b>+{result.earnedEXP}</b></div>
            </div>
            <button className="btn btn-primary" style={{ width: '100%' }} onClick={() => { setActiveBattleRoom(null); nav('/lobby'); }}>
              VỀ SẢNH CHÍNH
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

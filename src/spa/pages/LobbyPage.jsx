import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { GAME_MODES, MAP_CATALOG, OPERATORS } from '../../../shared/constants/gameConfig.js';

export function LobbyPage() {
  const { loadout, updateLoadout, setActiveBattleRoom } = useApp();
  const nav = useNavigate();

  const startOffline = () => {
    setActiveBattleRoom(null);
    nav('/play');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="grid-2">
        <div className="card">
          <h2>1. CHỌN CHẾ ĐỘ CHIẾN ĐẤU</h2>
          <div className="grid-2">
            {GAME_MODES.map((m) => (
              <button key={m.id} className={`opt-card ${loadout.mode === m.id ? 'active' : ''}`} onClick={() => updateLoadout({ mode: m.id })}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900 }}>
                  <span>{m.name}</span>
                  <span className="pill pill-gold">{m.tag}</span>
                </div>
                <div className="muted" style={{ marginTop: 4 }}>{m.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="card">
          <h2>2. CHỌN BẢN ĐỒ PBR &amp; THỜI TIẾT</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {MAP_CATALOG.map((mp) => (
              <button key={mp.id} className={`opt-card ${loadout.mapId === mp.id ? 'active' : ''}`} onClick={() => updateLoadout({ mapId: mp.id })}>
                <div style={{ fontWeight: 800 }}>{mp.name}</div>
                <div className="muted">{mp.desc}</div>
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            {[
              { id: 'day', label: '☀️ Trưa Nắng' },
              { id: 'sunset', label: '🌅 Hoàng Hôn' },
              { id: 'night_rain', label: '🌧️ Đêm Mưa' },
            ].map((w) => (
              <button key={w.id} className={`btn ${loadout.weather === w.id ? 'btn-primary' : ''}`} style={{ flex: 1 }} onClick={() => updateLoadout({ weather: w.id })}>
                {w.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <h2>3. CHỌN ĐẶC NHIỆM QUÂN SỰ (100% REALISTIC CC0)</h2>
        <div className="grid-4">
          {OPERATORS.map((op) => (
            <button key={op.id} className={`opt-card ${loadout.charId === op.id ? 'active' : ''}`} onClick={() => updateLoadout({ charId: op.id })}>
              <div style={{ fontWeight: 900 }}>{op.name}</div>
              <div className="muted">{op.role}</div>
              <div style={{ fontSize: 11, color: '#38bdf8', marginTop: 6 }}>⚡ {op.abilityName}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="card" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontWeight: 900, fontSize: 15 }}>SẴN SÀNG TÁC CHIẾN (HỖ TRỢ PC • GAMEPAD • MOBILE TOUCH)</div>
          <div className="muted">Tự động Pre-Load 100% model PBR + biên dịch Shader trước khi spawn!</div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-primary" style={{ padding: '12px 22px', fontSize: 14 }} onClick={startOffline}>
            ⚡ VÀO TRẬN NGAY (BOT AI)
          </button>
          <button className="btn btn-blue" style={{ padding: '12px 22px', fontSize: 14 }} onClick={() => nav('/rooms')}>
            🌐 PHÒNG ONLINE (COLYSEUS)
          </button>
        </div>
      </div>
    </div>
  );
}

import React from 'react';
import { useApp } from '../context/AppContext.jsx';

export function SettingsPage() {
  const { settings, updateSettings } = useApp();

  return (
    <div className="grid-2">
      <div className="card">
        <h2>⚙️ CÀI ĐẶT CHUỘT &amp; GÓC NHÌN</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label>
            Độ nhạy ngắm: <b>{settings.sensitivity.toFixed(2)}</b>
            <input type="range" min="0.25" max="2.5" step="0.05" value={settings.sensitivity} onChange={(e) => updateSettings({ sensitivity: Number(e.target.value) })} style={{ width: '100%' }} />
          </label>
          <label>
            Góc nhìn FOV: <b>{settings.fov}°</b>
            <input type="range" min="65" max="100" step="1" value={settings.fov} onChange={(e) => updateSettings({ fov: Number(e.target.value) })} style={{ width: '100%' }} />
          </label>
        </div>
      </div>

      <div className="card">
        <h2>🎮 ĐIỀU KHIỂN ĐA THIẾT BỊ (PC • GAMEPAD • MOBILE TOUCH)</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <div className="muted" style={{ marginBottom: 6 }}>Virtual Touch Controller (PUBG Mobile / Truy Kích Mobile):</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {[
                { id: 'auto', label: 'Tự động (Mobile/Tablet)' },
                { id: 'always', label: 'Luôn bật (Test trên PC)' },
                { id: 'off', label: 'Tắt' },
              ].map((o) => (
                <button key={o.id} className={`btn ${settings.touchMode === o.id ? 'btn-primary' : ''}`} style={{ flex: 1, fontSize: 12 }} onClick={() => updateSettings({ touchMode: o.id })}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <label>
            Độ rõ nút cảm ứng: <b>{Math.round(settings.touchOpacity * 100)}%</b>
            <input type="range" min="0.35" max="1.0" step="0.05" value={settings.touchOpacity} onChange={(e) => updateSettings({ touchOpacity: Number(e.target.value) })} style={{ width: '100%' }} />
          </label>
          <label>
            Kích thước nút cảm ứng: <b>{Math.round(settings.touchScale * 100)}%</b>
            <input type="range" min="0.8" max="1.3" step="0.05" value={settings.touchScale} onChange={(e) => updateSettings({ touchScale: Number(e.target.value) })} style={{ width: '100%' }} />
          </label>
          <div className="muted" style={{ background: 'rgba(15,23,42,0.7)', padding: 10, borderRadius: 8 }}>
            <b>Tay cầm Xbox / PS (Web Gamepad API):</b> Cắm hoặc kết nối Bluetooth là tự nhận! Left Stick Di chuyển • Right Stick Ngắm • RT Bắn • LT ADS • A Nhảy • B Ngồi/Trượt • X Nạp đạn • Y Đổi súng • LB Ping • R3 FPS/TPS (hỗ trợ Rung Haptic!).
          </div>
        </div>
      </div>
    </div>
  );
}

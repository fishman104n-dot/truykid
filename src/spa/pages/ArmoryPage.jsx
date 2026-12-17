import React, { useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { SHOP_ITEMS } from '../../../shared/constants/gameConfig.js';
import { apiClient } from '../../engine/net/ApiClient.js';

const WEAPONS = [
  { id: 'ak47', name: 'AK-47 PBR Tactical', img: '/images/wpn_ak47.jpg', tag: 'GLB PBR', desc: 'Sát thương cao • 1-Tap Headshot' },
  { id: 'ar15', name: 'Colt AR-15 SP1', img: '/images/wpn_ar15.jpg', tag: 'GLB PBR', desc: 'Ổn định cao • Tốc bắn nhanh' },
  { id: 'm4a1', name: 'M4A1-S Tactical', img: '/images/wpn_m4a1.jpg', tag: 'GIẢM THANH', desc: 'Độ giật thấp • Bắn êm chính xác' },
  { id: 'awm', name: 'AWM Sniper', img: '/images/wpn_awm.jpg', tag: 'SNIPER', desc: '1 phát hạ gục • Scope 2.5x / 5x' },
];

export function ArmoryPage() {
  const { user, setUser, loadout, updateLoadout } = useApp();
  const [msg, setMsg] = useState('');

  const buy = async (itemId) => {
    setMsg('');
    try {
      const updated = await apiClient.buyItem(itemId);
      setUser(updated);
      setMsg('✅ Mua thành công! Đã lưu vào SQLite.');
    } catch (err) {
      setMsg(`❌ ${err.message}`);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="card">
        <h2>🔫 CHỌN SÚNG CHÍNH (REALISTIC PBR)</h2>
        <div className="grid-4">
          {WEAPONS.map((w) => (
            <button key={w.id} className={`opt-card ${loadout.primaryWeapon === w.id ? 'active' : ''}`} onClick={() => updateLoadout({ primaryWeapon: w.id })}>
              <img src={w.img} alt={w.name} style={{ width: '100%', height: 96, objectFit: 'cover', borderRadius: 7, marginBottom: 8 }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900 }}>
                <span>{w.name}</span>
                <span className="pill pill-blue">{w.tag}</span>
              </div>
              <div className="muted" style={{ marginTop: 4 }}>{w.desc}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>🛒 KHO ĐỒ NÂNG CẤP GP (PURE SQLITE)</h2>
          <span className="pill pill-gold">Số dư: {(user?.gp || 0).toLocaleString()} GP</span>
        </div>
        {msg && <div style={{ marginBottom: 10, fontSize: 13, fontWeight: 700 }}>{msg}</div>}
        <div className="grid-2">
          {SHOP_ITEMS.map((item) => {
            const owned = user?.unlocked?.includes(item.id);
            const canBuy = !owned && (user?.gp || 0) >= item.price && !user?.isGuest;
            return (
              <div key={item.id} className="opt-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div>
                  <div style={{ fontWeight: 900 }}>{item.icon} {item.name}</div>
                  <div className="muted">{item.desc}</div>
                </div>
                <button className={`btn ${owned ? '' : 'btn-primary'}`} disabled={!canBuy} onClick={() => buy(item.id)}>
                  {owned ? '✅ ĐÃ SỞ HỮU' : `${item.price.toLocaleString()} GP`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

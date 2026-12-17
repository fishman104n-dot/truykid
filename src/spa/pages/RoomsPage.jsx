import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { colyseusClient } from '../../engine/net/ColyseusClient.js';
import { useApp } from '../context/AppContext.jsx';
import { GAME_MODES, MAP_CATALOG } from '../../../shared/constants/gameConfig.js';

export function RoomsPage() {
  const { loadout, setActiveBattleRoom } = useApp();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [rooms, setRooms] = useState([]);
  const [chat, setChat] = useState([]);
  const [chatText, setChatText] = useState('');
  const [joinCode, setJoinCode] = useState((params.get('room') || '').toUpperCase());
  const [joinPin, setJoinPin] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: 'Phòng Đặc Nhiệm',
    mode: loadout.mode || 'tdm',
    mapId: loadout.mapId || 'warehouse',
    weather: loadout.weather || 'day',
    maxPlayers: 10,
    isPrivate: false,
    pinCode: '',
    fillBots: true,
  });

  useEffect(() => {
    let active = true;
    colyseusClient
      .joinLobby({
        onRoomsList: (list) => active && setRooms(list),
        onChatHistory: (hist) => active && setChat(hist),
        onChat: (msg) => active && setChat((prev) => [...prev.slice(-39), msg]),
      })
      .catch((err) => active && setError(`Lỗi kết nối Colyseus: ${err.message}`));
    return () => {
      active = false;
      colyseusClient.leaveLobby();
    };
  }, []);

  const handleCreate = async () => {
    setError('');
    setBusy(true);
    try {
      const room = await colyseusClient.createBattleRoom({
        ...form,
        charId: loadout.charId,
        weaponId: loadout.primaryWeapon,
      });
      // Wait briefly for initial Colyseus binary state patch so URL shows clean TKxxxx code
      await new Promise((resolve) => {
        if (room.state?.code) return resolve();
        const t = setTimeout(resolve, 600);
        room.onStateChange.once(() => { clearTimeout(t); resolve(); });
      });
      setActiveBattleRoom(room);
      nav(`/room/${room.state?.code || room.roomId}`);
    } catch (err) {
      setError(err.message || 'Không thể tạo phòng');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinByCode = async (overrideCode = null) => {
    let raw = String(overrideCode ?? joinCode).trim();
    const m = raw.match(/[?&]room=([A-Za-z0-9]+)/i);
    if (m) raw = m[1];
    const code = raw.toUpperCase();
    if (!code) return setError('Vui lòng nhập ID phòng (VD: TK4829)');
    setError('');
    setBusy(true);
    try {
      const room = await colyseusClient.joinBattleByCode(code, joinPin, {
        charId: loadout.charId,
        weaponId: loadout.primaryWeapon,
      });
      setActiveBattleRoom(room);
      nav(`/room/${code}`);
    } catch (err) {
      setError(err.message || 'Không thể vào phòng');
    } finally {
      setBusy(false);
    }
  };

  const sendChat = () => {
    if (!chatText.trim()) return;
    colyseusClient.sendLobbyChat(chatText.trim());
    setChatText('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="card">
        <h2>🌐 SẢNH PHÒNG ONLINE (COLYSEUS AUTHORITATIVE SERVER)</h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <input className="input" style={{ flex: 2, minWidth: 200 }} placeholder="Nhập ID Phòng (VD: TK4829) hoặc dán link mời..." value={joinCode} onChange={(e) => setJoinCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleJoinByCode()} />
          <input className="input" style={{ width: 120 }} type="password" placeholder="PIN (nếu có)" value={joinPin} onChange={(e) => setJoinPin(e.target.value)} />
          <button className="btn btn-primary" disabled={busy} onClick={() => handleJoinByCode()}>🚀 VÀO BẰNG ID</button>
          <button className="btn btn-blue" onClick={() => setShowCreate((s) => !s)}>➕ TẠO PHÒNG</button>
          <button className="btn" onClick={() => colyseusClient.requestRoomsRefresh()}>🔄</button>
        </div>
        {error && <div className="err-box" style={{ marginBottom: 10 }}>{error}</div>}

        {showCreate && (
          <div style={{ padding: 12, borderRadius: 10, background: 'rgba(15,23,42,0.85)', border: '1px solid rgba(56,189,248,0.4)', marginBottom: 10 }}>
            <div className="grid-3">
              <input className="input" placeholder="Tên phòng" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <select className="select" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
                {GAME_MODES.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              <select className="select" value={form.mapId} onChange={(e) => setForm({ ...form, mapId: e.target.value })}>
                {MAP_CATALOG.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              <select className="select" value={form.weather} onChange={(e) => setForm({ ...form, weather: e.target.value })}>
                <option value="day">☀️ Trưa Nắng</option>
                <option value="sunset">🌅 Hoàng Hôn</option>
                <option value="night_rain">🌧️ Đêm Mưa</option>
              </select>
              <select className="select" value={form.maxPlayers} onChange={(e) => setForm({ ...form, maxPlayers: Number(e.target.value) })}>
                <option value={10}>5v5 (10 người)</option>
                <option value={6}>3v3 (6 người)</option>
                <option value={4}>2v2 (4 người)</option>
                <option value={2}>Solo 1v1 (2 người)</option>
              </select>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
                <label><input type="checkbox" checked={form.isPrivate} onChange={(e) => setForm({ ...form, isPrivate: e.target.checked })} /> Riêng tư</label>
                {form.isPrivate && <input className="input" style={{ width: 90 }} placeholder="PIN" value={form.pinCode} onChange={(e) => setForm({ ...form, pinCode: e.target.value })} />}
                <label><input type="checkbox" checked={form.fillBots} onChange={(e) => setForm({ ...form, fillBots: e.target.checked })} /> 🤖 Bot</label>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
              <button className="btn" onClick={() => setShowCreate(false)}>Hủy</button>
              <button className="btn btn-primary" disabled={busy} onClick={handleCreate}>✅ TẠO PHÒNG &amp; LẤY ID</button>
            </div>
          </div>
        )}
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>DANH SÁCH PHÒNG CÔNG KHAI ({rooms.length})</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {rooms.length === 0 ? (
              <div className="muted">Chưa có phòng công khai nào. Hãy bấm <b>➕ TẠO PHÒNG</b> để tạo phòng mới!</div>
            ) : (
              rooms.map((r) => (
                <div key={r.roomId} className="opt-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <b>[{r.code}] {r.name}</b>
                    <div className="muted">👑 {r.hostName} • {r.mode.toUpperCase()} • {r.mapId} • {r.players}/{r.maxPlayers} người</div>
                  </div>
                  <button className="btn btn-blue" onClick={() => handleJoinByCode(r.code)}>Vào phòng</button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h3>💬 CHAT SẢNH REAL-TIME</h3>
          <div style={{ height: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12 }}>
            {chat.map((m, i) => (
              <div key={m.id || i}><b style={{ color: '#38bdf8' }}>[{m.rankShort}] {m.sender}:</b> {m.message}</div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input className="input" placeholder="Nhắn tin rủ bạn bè..." value={chatText} onChange={(e) => setChatText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sendChat()} />
            <button className="btn btn-blue" onClick={sendChat}>Gửi</button>
          </div>
        </div>
      </div>
    </div>
  );
}

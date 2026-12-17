import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { colyseusClient } from '../../engine/net/ColyseusClient.js';
import { GAME_MODES, MAP_CATALOG } from '../../../shared/constants/gameConfig.js';

export function RoomLobbyPage() {
  const { code } = useParams();
  const nav = useNavigate();
  const { activeBattleRoom, setActiveBattleRoom, updateLoadout } = useApp();
  const [snap, setSnap] = useState(null);
  const [chat, setChat] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [copied, setCopied] = useState('');

  useEffect(() => {
    const room = activeBattleRoom || colyseusClient.battleRoom;
    if (!room) {
      nav(`/rooms?room=${encodeURIComponent(code || '')}`);
      return;
    }

    const sync = () => {
      const st = room.state;
      if (!st || !st.code) return;
      const players = [];
      st.players?.forEach((p, sid) => {
        players.push({
          sessionId: sid,
          name: p.name || 'Đặc Nhiệm',
          rankShort: p.rankShort || 'BN',
          team: p.team || 'blue',
          charId: p.charId || 'devgru_blue',
          weaponId: p.weaponId || 'ak47',
          ready: Boolean(p.ready),
          isHost: Boolean(p.isHost),
        });
      });
      setSnap({
        code: st.code,
        name: st.name || 'Phòng Tác Chiến',
        mode: st.mode || 'tdm',
        mapId: st.mapId || 'warehouse',
        weather: st.weather || 'day',
        isPrivate: Boolean(st.isPrivate),
        hasPin: Boolean(st.hasPin),
        fillBots: Boolean(st.fillBots),
        maxPlayers: Number(st.maxPlayers || 10),
        lockedBlue: Number(st.lockedBlue || 0),
        lockedRed: Number(st.lockedRed || 0),
        phase: st.phase || 'waiting',
        countdown: Number(st.countdown || 0),
        players,
        mySessionId: room.sessionId,
      });
    };

    sync();
    room.onStateChange(sync);
    room.onMessage('room_chat', (msg) => setChat((prev) => [...prev.slice(-30), msg]));
    room.onMessage('kicked', () => {
      setActiveBattleRoom(null);
      nav('/rooms');
    });
    room.onMessage('match_start', (cfg) => {
      updateLoadout({ mode: cfg.mode, mapId: cfg.mapId, weather: cfg.weather });
      nav('/play');
    });
  }, [activeBattleRoom, code, nav, setActiveBattleRoom, updateLoadout]);

  if (!snap) return <div className="card">Đang đồng bộ phòng Colyseus...</div>;

  const room = activeBattleRoom || colyseusClient.battleRoom;
  const me = snap.players.find((p) => p.sessionId === snap.mySessionId);
  const isHost = Boolean(me?.isHost);

  const copy = (txt, label) => {
    navigator.clipboard?.writeText(txt).catch(() => {});
    setCopied(label);
    setTimeout(() => setCopied(''), 1500);
  };

  const renderTeam = (team, locked) => {
    const teamPlayers = snap.players.filter((p) => p.team === team);
    const openCap = 5 - (locked || 0);
    return Array.from({ length: 5 }).map((_, i) => {
      if (i < teamPlayers.length) {
        const p = teamPlayers[i];
        const isMe = p.sessionId === snap.mySessionId;
        return (
          <div key={p.sessionId} className={`opt-card ${isMe ? 'active' : ''}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 9 }}>
            <div>
              <b>{p.isHost ? '👑 ' : ''}[{p.rankShort}] {p.name} {isMe ? '(BẠN)' : ''}</b>
              <div className="muted">{p.charId} • {p.weaponId.toUpperCase()}</div>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span className="pill pill-blue">{p.isHost ? 'CHỦ PHÒNG' : p.ready ? '✅ SẴN SÀNG' : '⏳ CHỜ'}</span>
              {isHost && !isMe && <button className="btn btn-danger" style={{ padding: '4px 7px', fontSize: 11 }} onClick={() => room.send('host_kick', { sessionId: p.sessionId })}>👢</button>}
            </div>
          </div>
        );
      }
      if (i < openCap) {
        return (
          <div key={`open_${i}`} className="opt-card" style={{ opacity: 0.65, borderStyle: 'dashed', padding: 9 }}>
            <span className="muted">{snap.fillBots ? '🤖 Bot AI (tự điền khi vào trận)' : '⭕ Ô trống — Chờ bạn bè vào'}</span>
          </div>
        );
      }
      return (
        <div key={`lock_${i}`} className="opt-card" style={{ opacity: 0.35, padding: 9 }}>
          <span className="muted">🔒 Slot đã khóa</span>
        </div>
      );
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0 }}>{snap.name}</h2>
            <span className="pill pill-gold" style={{ fontSize: 13 }}>ID: {snap.code}</span>
            <span className="pill pill-blue">{snap.isPrivate ? '🔒 RIÊNG TƯ' : '🌐 CÔNG KHAI'}</span>
          </div>
          <div className="muted" style={{ marginTop: 4 }}>
            {snap.mode.toUpperCase()} • {snap.mapId} • Bot: {snap.fillBots ? 'BẬT' : 'TẮT'} • {snap.players.length}/{snap.maxPlayers} người
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => copy(snap.code, 'ID')}>{copied === 'ID' ? '✅ Đã copy ID' : '📋 Copy ID'}</button>
          <button className="btn btn-blue" onClick={() => copy(`${window.location.origin}/rooms?room=${snap.code}`, 'LINK')}>{copied === 'LINK' ? '✅ Đã copy Link' : '🔗 Copy Link Mời'}</button>
          <button className="btn btn-danger" onClick={async () => { await colyseusClient.leaveBattleRoom(); setActiveBattleRoom(null); nav('/rooms'); }}>🚪 Rời phòng</button>
        </div>
      </div>

      {isHost && (
        <div className="card" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select className="select" style={{ width: 'auto' }} value={snap.mode} onChange={(e) => room.send('host_settings', { mode: e.target.value })}>
            {GAME_MODES.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <select className="select" style={{ width: 'auto' }} value={snap.mapId} onChange={(e) => room.send('host_settings', { mapId: e.target.value })}>
            {MAP_CATALOG.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <select className="select" style={{ width: 'auto' }} value={snap.weather} onChange={(e) => room.send('host_settings', { weather: e.target.value })}>
            <option value="day">☀️ Trưa</option>
            <option value="sunset">🌅 Chiều</option>
            <option value="night_rain">🌧️ Đêm Mưa</option>
          </select>
          <label style={{ fontSize: 12 }}><input type="checkbox" checked={snap.fillBots} onChange={(e) => room.send('host_settings', { fillBots: e.target.checked })} /> 🤖 Bot lấp chỗ</label>
          <button className="btn" onClick={() => room.send('host_balance')}>⚖️ Chia đội đều</button>
        </div>
      )}

      <div className="grid-2">
        <div className="card" style={{ borderColor: 'rgba(56,189,248,0.45)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <b style={{ color: '#7dd3fc' }}>🔵 PHE VANGUARD (XANH)</b>
            {isHost && <button className="btn" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => room.send('host_toggle_lock', { team: 'blue' })}>🔒 Khóa/Mở Slot</button>}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{renderTeam('blue', snap.lockedBlue)}</div>
        </div>

        <div className="card" style={{ borderColor: 'rgba(248,113,113,0.45)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <b style={{ color: '#fca5a5' }}>🔴 PHE PHANTOM (ĐỎ)</b>
            {isHost && <button className="btn" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => room.send('host_toggle_lock', { team: 'red' })}>🔒 Khóa/Mở Slot</button>}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{renderTeam('red', snap.lockedRed)}</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div style={{ height: 110, overflowY: 'auto', fontSize: 12, display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>
            {chat.map((m, i) => (
              <div key={i}><b style={{ color: m.team === 'red' ? '#f87171' : '#38bdf8' }}>[{m.rankShort}] {m.sender}:</b> {m.message}</div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input className="input" placeholder="Chat với cả phòng..." value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && chatInput.trim()) { room.send('room_chat', { message: chatInput }); setChatInput(''); } }} />
            <button className="btn btn-blue" onClick={() => { if (chatInput.trim()) { room.send('room_chat', { message: chatInput }); setChatInput(''); } }}>Gửi</button>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
          {snap.phase === 'countdown' && (
            <div className="pill pill-gold" style={{ textAlign: 'center', fontSize: 15, padding: 8 }}>
              🚀 BẮT ĐẦU TRẬN ĐẤU SAU {snap.countdown}...
            </div>
          )}
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn" style={{ flex: 1 }} onClick={() => room.send('switch_team')}>⇄ ĐỔI PHE</button>
            <button className="btn btn-primary" style={{ flex: 1.5 }} onClick={() => (isHost ? room.send('host_start') : room.send('toggle_ready'))}>
              {isHost ? '⚡ BẮT ĐẦU TRẬN ĐẤU' : me?.ready ? '⏳ HỦY SẴN SÀNG' : '✅ SẴN SÀNG'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

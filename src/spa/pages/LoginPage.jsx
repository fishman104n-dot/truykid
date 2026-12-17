import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../engine/net/ApiClient.js';
import { useApp } from '../context/AppContext.jsx';

export function LoginPage() {
  const { setUser } = useApp();
  const nav = useNavigate();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const u = mode === 'register'
        ? await apiClient.register({ username, password, displayName })
        : await apiClient.login({ username, password });
      setUser(u);
      nav('/lobby');
    } catch (err) {
      setError(err.message || 'Đăng nhập thất bại');
    } finally {
      setBusy(false);
    }
  };

  const guestPlay = async () => {
    setError('');
    setBusy(true);
    try {
      const u = await apiClient.loginGuest();
      setUser(u);
      nav('/lobby');
    } catch (err) {
      setError(err.message || 'Không thể vào chế độ Khách');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div className="card" style={{ width: 'min(430px, 95vw)' }}>
        <h2 style={{ fontSize: 22, textAlign: 'center', marginBottom: 4 }}>
          TRUY KÍCH <span style={{ color: '#f59e0b' }}>VANGUARD V2</span>
        </h2>
        <p className="muted" style={{ textAlign: 'center', marginBottom: 14 }}>
          Military Realistic FPS • Colyseus Server • Pure SQLite • PC / Gamepad / Mobile
        </p>

        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <button className={`btn ${mode === 'login' ? 'btn-blue' : ''}`} style={{ flex: 1 }} onClick={() => setMode('login')}>
            Đăng nhập
          </button>
          <button className={`btn ${mode === 'register' ? 'btn-blue' : ''}`} style={{ flex: 1 }} onClick={() => setMode('register')}>
            Đăng ký mới
          </button>
        </div>

        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input className="input" placeholder="Tên đăng nhập (a-z, 0-9, _)" value={username} onChange={(e) => setUsername(e.target.value)} required />
          {mode === 'register' && (
            <input className="input" placeholder="Tên hiển thị trong trận" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          )}
          <input className="input" type="password" placeholder="Mật khẩu (tối thiểu 4 ký tự)" value={password} onChange={(e) => setPassword(e.target.value)} required />
          {error && <div className="err-box">{error}</div>}
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? 'Đang xác thực...' : mode === 'register' ? 'TẠO TÀI KHOẢN & VÀO SẢNH' : 'ĐĂNG NHẬP'}
          </button>
        </form>

        <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid rgba(148,163,184,0.2)', textAlign: 'center' }}>
          <button className="btn" style={{ width: '100%' }} onClick={guestPlay} disabled={busy}>
            ⚡ CHƠI KHÁCH NGAY (KHÔNG CẦN ĐĂNG KÝ)
          </button>
        </div>
      </div>
    </div>
  );
}

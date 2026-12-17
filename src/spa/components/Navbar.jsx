import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { getRankInfo } from '../../../shared/constants/gameConfig.js';

export function Navbar() {
  const { user, logout } = useApp();
  const loc = useLocation();
  const nav = useNavigate();
  const rk = getRankInfo(user?.exp || 0);

  const linkCls = (path) => `nav-link ${loc.pathname.startsWith(path) ? 'active' : ''}`;

  return (
    <header className="spa-nav">
      <Link to="/lobby" className="nav-brand">
        TRUY KÍCH <span>VANGUARD V2</span>
      </Link>
      <nav className="nav-links">
        <Link to="/lobby" className={linkCls('/lobby')}>🏠 Sảnh</Link>
        <Link to="/rooms" className={linkCls('/room')}>🌐 Phòng Online</Link>
        <Link to="/armory" className={linkCls('/armory')}>🔫 Kho Vũ Khí</Link>
        <Link to="/leaderboard" className={linkCls('/leaderboard')}>🏆 BXH</Link>
        <Link to="/settings" className={linkCls('/settings')}>⚙️ Điều Khiển &amp; Cài Đặt</Link>
      </nav>
      <div className="nav-user">
        {user ? (
          <>
            <span className="pill pill-blue">{rk.current.emblem} {user.displayName}</span>
            <span className="pill pill-gold">{(user.gp || 0).toLocaleString()} GP</span>
            <button className="btn" style={{ padding: '5px 10px', fontSize: 11 }} onClick={async () => { await logout(); nav('/login'); }}>
              Đăng xuất
            </button>
          </>
        ) : (
          <Link to="/login" className="btn btn-primary" style={{ textDecoration: 'none', padding: '6px 12px', fontSize: 12 }}>
            Đăng nhập
          </Link>
        )}
      </div>
    </header>
  );
}

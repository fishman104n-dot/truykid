import React, { useEffect, useState } from 'react';
import { apiClient } from '../../engine/net/ApiClient.js';
import { getRankInfo } from '../../../shared/constants/gameConfig.js';

export function LeaderboardPage() {
  const [sort, setSort] = useState('kills');
  const [data, setData] = useState({ players: [], recentMatches: [] });

  useEffect(() => {
    apiClient.getLeaderboard(sort).then(setData).catch(() => {});
  }, [sort]);

  return (
    <div className="grid-2">
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
          <h2 style={{ margin: 0 }}>🏆 BẢNG XẾP HẠNG TOÀN SERVER</h2>
          <div style={{ display: 'flex', gap: 6 }}>
            {[
              { k: 'kills', l: 'Hạ gục' },
              { k: 'exp', l: 'Quân hàm' },
              { k: 'headshots', l: 'Headshot' },
              { k: 'wins', l: 'Thắng' },
            ].map((s) => (
              <button key={s.k} className={`btn ${sort === s.k ? 'btn-blue' : ''}`} style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => setSort(s.k)}>
                {s.l}
              </button>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {data.players.length === 0 ? (
            <div className="muted">Chưa có chiến binh nào trên Bảng Xếp Hạng.</div>
          ) : (
            data.players.map((p, idx) => {
              const rk = getRankInfo(p.exp);
              return (
                <div key={p.id} className="opt-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <b>#{idx + 1} {p.displayName}</b>
                    <div className="muted">{rk.current.name} • {p.matches} trận • {p.gp.toLocaleString()} GP</div>
                  </div>
                  <span className="pill pill-blue">
                    {sort === 'exp' ? `${p.exp} EXP` : sort === 'wins' ? `${p.wins} Thắng` : sort === 'headshots' ? `${p.headshots} HS` : `${p.kills} Kills`}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="card">
        <h2>📜 LỊCH SỬ TRẬN ĐẤU GẦN ĐÂY</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {data.recentMatches.length === 0 ? (
            <div className="muted">Chưa có trận đấu nào được ghi nhận.</div>
          ) : (
            data.recentMatches.map((m) => (
              <div key={m.id} className="opt-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <b>[{m.roomCode}] {m.mode.toUpperCase()} • {m.mapId}</b>
                  <div className="muted">🏆 MVP: {m.mvpName}</div>
                </div>
                <span className="pill pill-gold">{m.winnerTeam}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

import { ensureSchema, sendJson } from './_db.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed' });
    const db = await ensureSchema();
    const urlObj = new URL(req.url, 'http://localhost');
    const sortKey = urlObj.searchParams.get('sort') || 'kills';
    const orderCol =
      sortKey === 'exp'
        ? 'exp'
        : sortKey === 'wins'
          ? 'wins'
          : sortKey === 'headshots'
            ? 'headshots'
            : 'kills';

    const topRes = await db.execute(
      `SELECT id, username, display_name, exp, gp, kills, deaths, headshots, wins, matches
       FROM users
       ORDER BY ${orderCol} DESC, exp DESC
       LIMIT 25`
    );

    const histRes = await db.execute(
      `SELECT id, room_code, mode, map_id, winner, mvp_name, played_at
       FROM match_history
       ORDER BY played_at DESC
       LIMIT 10`
    );

    return sendJson(res, 200, {
      players: topRes.rows.map((r) => ({
        id: Number(r.id),
        username: r.username,
        displayName: r.display_name,
        exp: Number(r.exp || 0),
        gp: Number(r.gp || 0),
        kills: Number(r.kills || 0),
        deaths: Number(r.deaths || 0),
        headshots: Number(r.headshots || 0),
        wins: Number(r.wins || 0),
        matches: Number(r.matches || 0),
      })),
      recentMatches: histRes.rows.map((m) => ({
        id: Number(m.id),
        roomCode: m.room_code,
        mode: m.mode,
        mapId: m.map_id,
        winner: m.winner,
        mvpName: m.mvp_name,
        playedAt: Number(m.played_at || 0),
      })),
    });
  } catch (err) {
    console.error('api/leaderboard error:', err);
    return sendJson(res, 500, { error: 'Không thể tải bảng xếp hạng' });
  }
}

import { ensureSchema, getAuthUserFromReq, readJsonBody, sanitizeUser, sendJson } from './_db.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed' });
    const db = await ensureSchema();
    const body = await readJsonBody(req);

    const roomCode = body.roomCode ? String(body.roomCode).slice(0, 12) : 'OFFLINE';
    const mode = String(body.mode || 'tdm').slice(0, 16);
    const mapId = String(body.mapId || 'warehouse').slice(0, 24);
    const winner = String(body.winner || 'VANGUARD').slice(0, 32);
    const mvpName = String(body.mvpName || 'CHIẾN BINH').slice(0, 32);
    const victory = Boolean(body.victory);

    // Anti-cheat sanity caps per single match
    const kills = Math.min(80, Math.max(0, Math.round(Number(body.kills) || 0)));
    const deaths = Math.min(80, Math.max(0, Math.round(Number(body.deaths) || 0)));
    const headshots = Math.min(kills, Math.max(0, Math.round(Number(body.headshots) || 0)));
    const earnedGP = Math.min(3500, Math.max(0, Math.round(Number(body.earnedGP) || 0)));
    const earnedEXP = Math.min(3500, Math.max(0, Math.round(Number(body.earnedEXP) || 0)));

    await db.execute({
      sql: `INSERT INTO match_history (room_code, mode, map_id, winner, mvp_name, summary_json, played_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [
        roomCode,
        mode,
        mapId,
        winner,
        mvpName,
        JSON.stringify({ kills, deaths, headshots, victory }),
        Date.now(),
      ],
    });

    const auth = getAuthUserFromReq(req);
    let updatedUser = null;
    if (auth && auth.uid) {
      await db.execute({
        sql: `UPDATE users
              SET gp = gp + ?, exp = exp + ?, kills = kills + ?, deaths = deaths + ?,
                  headshots = headshots + ?, wins = wins + ?, matches = matches + 1
              WHERE id = ?`,
        args: [earnedGP, earnedEXP, kills, deaths, headshots, victory ? 1 : 0, auth.uid],
      });
      const uRes = await db.execute({ sql: 'SELECT * FROM users WHERE id = ?', args: [auth.uid] });
      const invRes = await db.execute({ sql: 'SELECT item_id FROM user_inventory WHERE user_id = ?', args: [auth.uid] });
      if (uRes.rows.length) {
        updatedUser = sanitizeUser(uRes.rows[0], invRes.rows.map((r) => String(r.item_id)));
      }
    }

    return sendJson(res, 200, { ok: true, user: updatedUser });
  } catch (err) {
    console.error('api/match error:', err);
    return sendJson(res, 500, { error: 'Lỗi lưu kết quả trận đấu' });
  }
}

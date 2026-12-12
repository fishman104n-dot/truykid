import { ensureSchema, readJsonBody, sendJson } from './_db.js';

function genRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = 'TK';
  for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

function mapRoom(r) {
  return {
    code: String(r.code),
    name: String(r.name),
    hostUserId: r.host_user_id ? Number(r.host_user_id) : null,
    hostName: String(r.host_name),
    hostPeerId: String(r.host_peer_id),
    isPrivate: Boolean(r.is_private),
    hasPin: Boolean(r.pin_code && String(r.pin_code).length > 0),
    mode: String(r.mode),
    mapId: String(r.map_id),
    weather: String(r.weather),
    maxPlayers: Number(r.max_players || 10),
    fillBots: Boolean(r.fill_bots),
    playerCount: Number(r.player_count || 1),
    status: String(r.status || 'waiting'),
    updatedAt: Number(r.updated_at || 0),
  };
}

export default async function handler(req, res) {
  try {
    const db = await ensureSchema();
    const now = Date.now();
    // Prune stale rooms inactive for > 95 seconds
    await db.execute({ sql: 'DELETE FROM rooms WHERE updated_at < ?', args: [now - 95000] });

    const urlObj = new URL(req.url, 'http://localhost');

    if (req.method === 'GET') {
      const code = (urlObj.searchParams.get('code') || '').trim().toUpperCase();
      const pin = (urlObj.searchParams.get('pin') || '').trim();
      if (code) {
        const resRoom = await db.execute({ sql: 'SELECT * FROM rooms WHERE code = ?', args: [code] });
        if (!resRoom.rows.length) {
          return sendJson(res, 404, { error: `Không tìm thấy phòng có ID "${code}" (hoặc phòng đã đóng).` });
        }
        const row = resRoom.rows[0];
        if (row.pin_code && String(row.pin_code).length > 0 && String(row.pin_code) !== pin) {
          return sendJson(res, 403, { error: 'Phòng riêng tư yêu cầu đúng mã PIN!', needPin: true, roomName: row.name });
        }
        return sendJson(res, 200, { room: mapRoom(row) });
      }

      const listRes = await db.execute(
        'SELECT * FROM rooms WHERE is_private = 0 ORDER BY updated_at DESC LIMIT 30'
      );
      return sendJson(res, 200, { rooms: listRes.rows.map(mapRoom) });
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const hostPeerId = String(body.hostPeerId || '').trim();
      if (!hostPeerId) return sendJson(res, 400, { error: 'Thiếu hostPeerId' });

      let code = String(body.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      if (!code || code.length < 4) {
        for (let tries = 0; tries < 6; tries++) {
          const cand = genRoomCode();
          const chk = await db.execute({ sql: 'SELECT code FROM rooms WHERE code = ?', args: [cand] });
          if (!chk.rows.length) {
            code = cand;
            break;
          }
        }
      }

      const name = String(body.name || `Phòng ${code}`).trim().slice(0, 32);
      const hostName = String(body.hostName || 'Chiến Binh').trim().slice(0, 24);
      const hostUserId = body.hostUserId ? Number(body.hostUserId) : null;
      const isPrivate = body.isPrivate ? 1 : 0;
      const pinCode = isPrivate ? String(body.pinCode || '').trim().slice(0, 8) : '';
      const mode = String(body.mode || 'tdm');
      const mapId = String(body.mapId || 'warehouse');
      const weather = String(body.weather || 'auto');
      const maxPlayers = Math.min(10, Math.max(2, Number(body.maxPlayers) || 10));
      const fillBots = body.fillBots === false ? 0 : 1;

      await db.execute({
        sql: `INSERT OR REPLACE INTO rooms
              (code, name, host_user_id, host_name, host_peer_id, is_private, pin_code, mode, map_id, weather, max_players, fill_bots, player_count, status, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'waiting', ?)`,
        args: [code, name, hostUserId, hostName, hostPeerId, isPrivate, pinCode, mode, mapId, weather, maxPlayers, fillBots, now],
      });

      const created = await db.execute({ sql: 'SELECT * FROM rooms WHERE code = ?', args: [code] });
      return sendJson(res, 201, { room: mapRoom(created.rows[0]) });
    }

    if (req.method === 'PATCH') {
      const body = await readJsonBody(req);
      const code = String(body.code || '').trim().toUpperCase();
      if (!code) return sendJson(res, 400, { error: 'Thiếu mã phòng' });

      const cur = await db.execute({ sql: 'SELECT * FROM rooms WHERE code = ?', args: [code] });
      if (!cur.rows.length) return sendJson(res, 404, { error: 'Phòng không tồn tại' });
      const r = cur.rows[0];

      const mode = body.mode !== undefined ? String(body.mode) : String(r.mode);
      const mapId = body.mapId !== undefined ? String(body.mapId) : String(r.map_id);
      const weather = body.weather !== undefined ? String(body.weather) : String(r.weather);
      const maxPlayers = body.maxPlayers !== undefined ? Math.min(10, Math.max(2, Number(body.maxPlayers))) : Number(r.max_players);
      const fillBots = body.fillBots !== undefined ? (body.fillBots ? 1 : 0) : Number(r.fill_bots);
      const playerCount = body.playerCount !== undefined ? Math.max(1, Number(body.playerCount)) : Number(r.player_count);
      const status = body.status !== undefined ? String(body.status) : String(r.status);

      await db.execute({
        sql: `UPDATE rooms SET mode = ?, map_id = ?, weather = ?, max_players = ?, fill_bots = ?, player_count = ?, status = ?, updated_at = ?
              WHERE code = ?`,
        args: [mode, mapId, weather, maxPlayers, fillBots, playerCount, status, now, code],
      });
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'DELETE') {
      const code = (urlObj.searchParams.get('code') || '').trim().toUpperCase();
      if (code) {
        await db.execute({ sql: 'DELETE FROM rooms WHERE code = ?', args: [code] });
      }
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    console.error('api/rooms error:', err);
    return sendJson(res, 500, { error: 'Lỗi quản lý phòng online' });
  }
}

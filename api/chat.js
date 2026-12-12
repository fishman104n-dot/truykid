import { ensureSchema, readJsonBody, sendJson } from './_db.js';

export default async function handler(req, res) {
  try {
    const db = await ensureSchema();
    const urlObj = new URL(req.url, 'http://localhost');

    if (req.method === 'GET') {
      const room = (urlObj.searchParams.get('room') || 'GLOBAL').trim().toUpperCase().slice(0, 12);
      const rows = await db.execute({
        sql: `SELECT id, room_code, sender_name, rank_short, message, created_at
              FROM lobby_chat
              WHERE room_code = ?
              ORDER BY id DESC
              LIMIT 35`,
        args: [room],
      });
      const messages = rows.rows
        .reverse()
        .map((r) => ({
          id: Number(r.id),
          roomCode: String(r.room_code),
          sender: String(r.sender_name),
          rankShort: String(r.rank_short || 'BN'),
          message: String(r.message),
          createdAt: Number(r.created_at || 0),
        }));
      return sendJson(res, 200, { messages });
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const room = String(body.roomCode || 'GLOBAL').trim().toUpperCase().slice(0, 12);
      const sender = String(body.sender || 'Chiến Binh').trim().slice(0, 22);
      const rankShort = String(body.rankShort || 'BN').trim().slice(0, 6);
      const message = String(body.message || '').trim().slice(0, 160);
      if (!message) return sendJson(res, 400, { error: 'Tin nhắn trống' });

      const now = Date.now();
      await db.execute({
        sql: `INSERT INTO lobby_chat (room_code, sender_name, rank_short, message, created_at)
              VALUES (?, ?, ?, ?, ?)`,
        args: [room, sender, rankShort, message, now],
      });
      // Keep chat table lean (max 250 messages per room)
      await db.execute({
        sql: `DELETE FROM lobby_chat WHERE room_code = ? AND id NOT IN (
                SELECT id FROM lobby_chat WHERE room_code = ? ORDER BY id DESC LIMIT 120
              )`,
        args: [room, room],
      });
      return sendJson(res, 201, { ok: true });
    }

    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    console.error('api/chat error:', err);
    return sendJson(res, 500, { error: 'Lỗi hệ thống chat' });
  }
}

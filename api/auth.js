import {
  ensureSchema,
  getAuthUserFromReq,
  hashPassword,
  readJsonBody,
  sanitizeUser,
  sendJson,
  signToken,
  verifyPassword,
} from './_db.js';

export default async function handler(req, res) {
  try {
    const db = await ensureSchema();

    if (req.method === 'GET') {
      const auth = getAuthUserFromReq(req);
      if (!auth || !auth.uid) return sendJson(res, 401, { error: 'Chưa đăng nhập' });
      const uRes = await db.execute({ sql: 'SELECT * FROM users WHERE id = ?', args: [auth.uid] });
      if (!uRes.rows.length) return sendJson(res, 404, { error: 'Tài khoản không tồn tại' });
      const invRes = await db.execute({ sql: 'SELECT item_id FROM user_inventory WHERE user_id = ?', args: [auth.uid] });
      return sendJson(res, 200, {
        user: sanitizeUser(uRes.rows[0], invRes.rows.map((r) => String(r.item_id))),
      });
    }

    if (req.method !== 'POST') {
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    const body = await readJsonBody(req);
    const action = String(body.action || 'login');
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (action === 'register') {
      if (!/^[a-z0-9_]{3,20}$/.test(username)) {
        return sendJson(res, 400, { error: 'Tên tài khoản dài 3–20 ký tự (chữ thường, số hoặc _)' });
      }
      if (password.length < 4) {
        return sendJson(res, 400, { error: 'Mật khẩu tối thiểu 4 ký tự' });
      }
      const displayName = String(body.displayName || username).trim().slice(0, 22) || username;
      const existing = await db.execute({ sql: 'SELECT id FROM users WHERE username = ?', args: [username] });
      if (existing.rows.length > 0) {
        return sendJson(res, 409, { error: 'Tên tài khoản đã được sử dụng!' });
      }

      const pwHash = hashPassword(password);
      const now = Date.now();
      const startGp = Math.min(25000, Math.max(1200, Number(body.localGp) || 1200));
      const startExp = Math.min(50000, Math.max(0, Number(body.localExp) || 0));

      const ins = await db.execute({
        sql: `INSERT INTO users (username, password_hash, display_name, exp, gp, created_at)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [username, pwHash, displayName, startExp, startGp, now],
      });
      const uid = Number(ins.lastInsertRowid);
      const uRes = await db.execute({ sql: 'SELECT * FROM users WHERE id = ?', args: [uid] });
      const token = signToken({ uid, username });
      return sendJson(res, 201, { token, user: sanitizeUser(uRes.rows[0], []) });
    }

    if (action === 'login') {
      const uRes = await db.execute({ sql: 'SELECT * FROM users WHERE username = ?', args: [username] });
      if (!uRes.rows.length) {
        return sendJson(res, 401, { error: 'Sai tên tài khoản hoặc mật khẩu' });
      }
      const row = uRes.rows[0];
      if (!verifyPassword(password, row.password_hash)) {
        return sendJson(res, 401, { error: 'Sai tên tài khoản hoặc mật khẩu' });
      }
      const invRes = await db.execute({ sql: 'SELECT item_id FROM user_inventory WHERE user_id = ?', args: [row.id] });
      const token = signToken({ uid: Number(row.id), username: row.username });
      return sendJson(res, 200, {
        token,
        user: sanitizeUser(row, invRes.rows.map((r) => String(r.item_id))),
      });
    }

    return sendJson(res, 400, { error: 'Hành động không hợp lệ' });
  } catch (err) {
    console.error('api/auth error:', err);
    return sendJson(res, 500, { error: 'Lỗi máy chủ xác thực' });
  }
}

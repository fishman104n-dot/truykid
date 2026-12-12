import { ensureSchema, getAuthUserFromReq, readJsonBody, sanitizeUser, sendJson } from './_db.js';

const SHOP_PRICES = {
  kevlar_pro: 1500,
  ext_mag: 1800,
  tactical_pack: 1200,
  vip_gold: 3500,
};

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed' });
    const auth = getAuthUserFromReq(req);
    if (!auth || !auth.uid) return sendJson(res, 401, { error: 'Chưa đăng nhập' });

    const db = await ensureSchema();
    const body = await readJsonBody(req);
    const action = String(body.action || 'loadout');

    if (action === 'buy') {
      const itemId = String(body.itemId || '');
      const price = SHOP_PRICES[itemId];
      if (!price) return sendJson(res, 400, { error: 'Vật phẩm không tồn tại' });

      const uRes = await db.execute({ sql: 'SELECT * FROM users WHERE id = ?', args: [auth.uid] });
      if (!uRes.rows.length) return sendJson(res, 404, { error: 'Không tìm thấy tài khoản' });
      const user = uRes.rows[0];

      const invRes = await db.execute({ sql: 'SELECT item_id FROM user_inventory WHERE user_id = ?', args: [auth.uid] });
      const unlocked = invRes.rows.map((r) => String(r.item_id));
      if (unlocked.includes(itemId)) {
        return sendJson(res, 200, { user: sanitizeUser(user, unlocked) });
      }
      if (Number(user.gp) < price) {
        return sendJson(res, 400, { error: 'Không đủ GP để mua vật phẩm này!' });
      }

      await db.execute({ sql: 'UPDATE users SET gp = gp - ? WHERE id = ?', args: [price, auth.uid] });
      await db.execute({
        sql: 'INSERT OR IGNORE INTO user_inventory (user_id, item_id, unlocked_at) VALUES (?, ?, ?)',
        args: [auth.uid, itemId, Date.now()],
      });

      const fresh = await db.execute({ sql: 'SELECT * FROM users WHERE id = ?', args: [auth.uid] });
      unlocked.push(itemId);
      return sendJson(res, 200, { user: sanitizeUser(fresh.rows[0], unlocked) });
    }

    if (action === 'loadout') {
      const charId = String(body.selectedChar || 'skar_king').slice(0, 30);
      const wpnId = String(body.selectedWeapon || 'ak47').slice(0, 30);
      await db.execute({
        sql: 'UPDATE users SET selected_char = ?, selected_weapon = ? WHERE id = ?',
        args: [charId, wpnId, auth.uid],
      });
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 400, { error: 'Hành động không hợp lệ' });
  } catch (err) {
    console.error('api/profile error:', err);
    return sendJson(res, 500, { error: 'Lỗi đồng bộ hồ sơ' });
  }
}

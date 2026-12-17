import { getDatabase } from './sqlite.js';

export class UserRepository {
  constructor(db = getDatabase()) {
    this.db = db;
  }

  findByUsername(username) {
    return this.db.prepare('SELECT * FROM users WHERE username = ?').get(username) || null;
  }

  findFullProfile(userId) {
    const row = this.db
      .prepare(`
        SELECT u.id, u.username, u.display_name, u.avatar_char, u.created_at,
               s.exp, s.gp, s.kills, s.deaths, s.headshots, s.wins, s.matches,
               l.char_id, l.primary_weapon, l.secondary_weapon, l.melee_weapon
        FROM users u
        JOIN user_stats s ON s.user_id = u.id
        LEFT JOIN user_loadouts l ON l.user_id = u.id AND l.bag_slot = 0
        WHERE u.id = ?
      `)
      .get(userId);
    if (!row) return null;
    const inv = this.db.prepare('SELECT item_id FROM user_inventory WHERE user_id = ?').all(userId);
    return {
      id: Number(row.id),
      username: row.username,
      displayName: row.display_name,
      exp: Number(row.exp || 0),
      gp: Number(row.gp || 0),
      kills: Number(row.kills || 0),
      deaths: Number(row.deaths || 0),
      headshots: Number(row.headshots || 0),
      wins: Number(row.wins || 0),
      matches: Number(row.matches || 0),
      selectedChar: row.char_id || row.avatar_char || 'devgru_blue',
      selectedWeapon: row.primary_weapon || 'ak47',
      unlocked: inv.map((r) => String(r.item_id)),
      isGuest: false,
    };
  }

  createUser({ username, passwordHash, displayName, startGp = 1500, startExp = 0 }) {
    const now = Date.now();
    const res = this.db
      .prepare('INSERT INTO users (username, password_hash, display_name, avatar_char, created_at, last_login_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(username, passwordHash, displayName, 'devgru_blue', now, now);
    const uid = Number(res.lastInsertRowid);
    this.db
      .prepare('INSERT INTO user_stats (user_id, exp, gp) VALUES (?, ?, ?)')
      .run(uid, startExp, startGp);
    this.db
      .prepare('INSERT INTO user_loadouts (user_id, bag_slot, char_id, primary_weapon) VALUES (?, 0, ?, ?)')
      .run(uid, 'devgru_blue', 'ak47');
    return this.findFullProfile(uid);
  }

  touchLastLogin(userId) {
    this.db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(Date.now(), userId);
  }

  saveLoadout(userId, { charId, primaryWeapon }) {
    this.db
      .prepare(`
        INSERT INTO user_loadouts (user_id, bag_slot, char_id, primary_weapon)
        VALUES (?, 0, ?, ?)
        ON CONFLICT(user_id, bag_slot) DO UPDATE SET char_id = excluded.char_id, primary_weapon = excluded.primary_weapon
      `)
      .run(userId, charId || 'devgru_blue', primaryWeapon || 'ak47');
    this.db.prepare('UPDATE users SET avatar_char = ? WHERE id = ?').run(charId || 'devgru_blue', userId);
  }

  getLeaderboard(sort = 'kills', limit = 25) {
    const col = sort === 'exp' ? 's.exp' : sort === 'wins' ? 's.wins' : sort === 'headshots' ? 's.headshots' : 's.kills';
    return this.db
      .prepare(`
        SELECT u.id, u.username, u.display_name, s.exp, s.gp, s.kills, s.deaths, s.headshots, s.wins, s.matches
        FROM users u
        JOIN user_stats s ON s.user_id = u.id
        ORDER BY ${col} DESC, s.exp DESC
        LIMIT ?
      `)
      .all(limit)
      .map((r) => ({
        id: Number(r.id),
        username: r.username,
        displayName: r.display_name,
        exp: Number(r.exp),
        gp: Number(r.gp),
        kills: Number(r.kills),
        deaths: Number(r.deaths),
        headshots: Number(r.headshots),
        wins: Number(r.wins),
        matches: Number(r.matches),
      }));
  }
}

export class SessionRepository {
  constructor(db = getDatabase()) {
    this.db = db;
  }

  create(tokenHash, userId, expiresAt) {
    this.db
      .prepare('INSERT OR REPLACE INTO user_sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
      .run(tokenHash, userId, expiresAt, Date.now());
  }

  findValid(tokenHash) {
    const row = this.db.prepare('SELECT * FROM user_sessions WHERE token_hash = ?').get(tokenHash);
    if (!row || Number(row.expires_at) < Date.now()) {
      if (row) this.revoke(tokenHash);
      return null;
    }
    return { tokenHash: row.token_hash, userId: Number(row.user_id), expiresAt: Number(row.expires_at) };
  }

  revoke(tokenHash) {
    this.db.prepare('DELETE FROM user_sessions WHERE token_hash = ?').run(tokenHash);
  }

  pruneExpired() {
    this.db.prepare('DELETE FROM user_sessions WHERE expires_at < ?').run(Date.now());
  }
}

export class InventoryRepository {
  constructor(db = getDatabase()) {
    this.db = db;
  }

  purchaseItem(userId, itemId) {
    const item = this.db.prepare('SELECT * FROM items_catalog WHERE id = ?').get(itemId);
    if (!item) throw new Error('Vật phẩm không tồn tại');
    const owned = this.db.prepare('SELECT 1 FROM user_inventory WHERE user_id = ? AND item_id = ?').get(userId, itemId);
    if (owned) return { alreadyOwned: true };
    const stats = this.db.prepare('SELECT gp FROM user_stats WHERE user_id = ?').get(userId);
    if (!stats || Number(stats.gp) < Number(item.price_gp)) {
      throw new Error('Không đủ GP để mua vật phẩm này');
    }
    this.db.prepare('UPDATE user_stats SET gp = gp - ? WHERE user_id = ?').run(Number(item.price_gp), userId);
    this.db.prepare('INSERT INTO user_inventory (user_id, item_id, unlocked_at) VALUES (?, ?, ?)').run(userId, itemId, Date.now());
    return { purchased: true };
  }
}

export class MatchRepository {
  constructor(db = getDatabase()) {
    this.db = db;
  }

  recordMatch({ roomCode, mode, mapId, weather, winnerTeam, mvpName, durationSec, players = [] }) {
    const res = this.db
      .prepare(`
        INSERT INTO matches (room_code, mode, map_id, weather, winner_team, mvp_name, duration_sec, ended_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(roomCode || 'OFFLINE', mode || 'tdm', mapId || 'warehouse', weather || 'day', winnerTeam || 'VANGUARD', mvpName || 'CHIẾN BINH', Math.max(0, Math.round(durationSec || 0)), Date.now());
    const matchId = Number(res.lastInsertRowid);

    const insPlayer = this.db.prepare(`
      INSERT OR REPLACE INTO match_players
      (match_id, user_id, team, kills, deaths, headshots, gp_earned, exp_earned, is_winner)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const updStats = this.db.prepare(`
      UPDATE user_stats
      SET gp = gp + ?, exp = exp + ?, kills = kills + ?, deaths = deaths + ?,
          headshots = headshots + ?, wins = wins + ?, matches = matches + 1
      WHERE user_id = ?
    `);

    for (const p of players) {
      if (!p.userId || p.isGuest) continue;
      const kills = Math.min(80, Math.max(0, Math.round(p.kills || 0)));
      const deaths = Math.min(80, Math.max(0, Math.round(p.deaths || 0)));
      const headshots = Math.min(kills, Math.max(0, Math.round(p.headshots || 0)));
      const gp = Math.min(3500, Math.max(0, Math.round(p.gpEarned || 0)));
      const exp = Math.min(3500, Math.max(0, Math.round(p.expEarned || 0)));
      const win = p.isWinner ? 1 : 0;
      insPlayer.run(matchId, p.userId, p.team || 'blue', kills, deaths, headshots, gp, exp, win);
      updStats.run(gp, exp, kills, deaths, headshots, win, p.userId);
    }
    return matchId;
  }

  recentMatches(limit = 12) {
    return this.db
      .prepare('SELECT id, room_code, mode, map_id, winner_team, mvp_name, duration_sec, ended_at FROM matches ORDER BY ended_at DESC LIMIT ?')
      .all(limit)
      .map((m) => ({
        id: Number(m.id),
        roomCode: m.room_code,
        mode: m.mode,
        mapId: m.map_id,
        winnerTeam: m.winner_team,
        mvpName: m.mvp_name,
        durationSec: Number(m.duration_sec),
        endedAt: Number(m.ended_at),
      }));
  }
}

export class ChatRepository {
  constructor(db = getDatabase()) {
    this.db = db;
  }

  list(channel = 'GLOBAL', limit = 40) {
    return this.db
      .prepare('SELECT id, channel, sender_name, rank_short, message, created_at FROM chat_messages WHERE channel = ? ORDER BY id DESC LIMIT ?')
      .all(channel, limit)
      .reverse()
      .map((r) => ({
        id: Number(r.id),
        channel: r.channel,
        sender: r.sender_name,
        rankShort: r.rank_short,
        message: r.message,
        createdAt: Number(r.created_at),
      }));
  }

  add({ channel = 'GLOBAL', userId = null, senderName, rankShort = 'BN', message }) {
    const clean = String(message || '').trim().slice(0, 160);
    if (!clean) return null;
    const res = this.db
      .prepare('INSERT INTO chat_messages (channel, user_id, sender_name, rank_short, message, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(channel, userId, String(senderName || 'Chiến Binh').slice(0, 22), String(rankShort || 'BN').slice(0, 6), clean, Date.now());
    return {
      id: Number(res.lastInsertRowid),
      channel,
      sender: senderName,
      rankShort,
      message: clean,
      createdAt: Date.now(),
    };
  }
}

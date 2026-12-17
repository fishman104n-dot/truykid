import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ENV } from '../config/env.js';
import { SHOP_ITEMS } from '../../shared/constants/gameConfig.js';

let _db = null;

/**
 * Pure built-in Node.js SQLite (node:sqlite) with WAL mode & Foreign Keys.
 * Zero external DB service (no Turso), zero heavy ORM overhead!
 */
export function getDatabase() {
  if (_db) return _db;
  const dir = path.dirname(ENV.SQLITE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(ENV.SQLITE_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA synchronous = NORMAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      avatar_char TEXT NOT NULL DEFAULT 'devgru_blue',
      created_at INTEGER NOT NULL,
      last_login_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_stats (
      user_id INTEGER PRIMARY KEY,
      exp INTEGER NOT NULL DEFAULT 0,
      gp INTEGER NOT NULL DEFAULT 1500,
      kills INTEGER NOT NULL DEFAULT 0,
      deaths INTEGER NOT NULL DEFAULT 0,
      headshots INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      matches INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS items_catalog (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      name TEXT NOT NULL,
      price_gp INTEGER NOT NULL,
      meta_json TEXT NOT NULL DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS user_inventory (
      user_id INTEGER NOT NULL,
      item_id TEXT NOT NULL,
      unlocked_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, item_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (item_id) REFERENCES items_catalog(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_loadouts (
      user_id INTEGER NOT NULL,
      bag_slot INTEGER NOT NULL DEFAULT 0,
      char_id TEXT NOT NULL DEFAULT 'devgru_blue',
      primary_weapon TEXT NOT NULL DEFAULT 'ak47',
      secondary_weapon TEXT NOT NULL DEFAULT 'deagle',
      melee_weapon TEXT NOT NULL DEFAULT 'katana',
      PRIMARY KEY (user_id, bag_slot),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_code TEXT NOT NULL,
      mode TEXT NOT NULL,
      map_id TEXT NOT NULL,
      weather TEXT NOT NULL DEFAULT 'day',
      winner_team TEXT NOT NULL,
      mvp_name TEXT NOT NULL,
      duration_sec INTEGER NOT NULL DEFAULT 0,
      ended_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS match_players (
      match_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      team TEXT NOT NULL,
      kills INTEGER NOT NULL DEFAULT 0,
      deaths INTEGER NOT NULL DEFAULT 0,
      headshots INTEGER NOT NULL DEFAULT 0,
      gp_earned INTEGER NOT NULL DEFAULT 0,
      exp_earned INTEGER NOT NULL DEFAULT 0,
      is_winner INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (match_id, user_id),
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel TEXT NOT NULL DEFAULT 'GLOBAL',
      user_id INTEGER,
      sender_name TEXT NOT NULL,
      rank_short TEXT NOT NULL DEFAULT 'BN',
      message TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_stats_kills ON user_stats(kills DESC);
    CREATE INDEX IF NOT EXISTS idx_stats_exp ON user_stats(exp DESC);
    CREATE INDEX IF NOT EXISTS idx_chat_channel ON chat_messages(channel, id DESC);
  `);

  // Seed normalized shop items catalog
  const upsertItem = db.prepare(`
    INSERT INTO items_catalog (id, category, name, price_gp, meta_json)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET name = excluded.name, price_gp = excluded.price_gp, meta_json = excluded.meta_json
  `);
  for (const item of SHOP_ITEMS) {
    upsertItem.run(item.id, item.category, item.name, item.price, JSON.stringify({ desc: item.desc, icon: item.icon }));
  }

  _db = db;
  return db;
}

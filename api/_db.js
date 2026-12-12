import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@libsql/client';

let _client = null;
let _schemaReady = false;

export function getDb() {
  if (_client) return _client;
  const tursoUrl = process.env.TURSO_DATABASE_URL;
  if (tursoUrl) {
    _client = createClient({
      url: tursoUrl,
      authToken: process.env.TURSO_AUTH_TOKEN || undefined,
    });
  } else {
    const dataDir = path.resolve(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const dbFile = path.join(dataDir, 'truykich.db').replace(/\\/g, '/');
    _client = createClient({ url: `file:${dbFile}` });
  }
  return _client;
}

export async function ensureSchema() {
  const db = getDb();
  if (_schemaReady) return db;

  const statements = [
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      exp INTEGER NOT NULL DEFAULT 0,
      gp INTEGER NOT NULL DEFAULT 1200,
      kills INTEGER NOT NULL DEFAULT 0,
      deaths INTEGER NOT NULL DEFAULT 0,
      headshots INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      matches INTEGER NOT NULL DEFAULT 0,
      selected_char TEXT NOT NULL DEFAULT 'skar_king',
      selected_weapon TEXT NOT NULL DEFAULT 'ak47',
      created_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS user_inventory (
      user_id INTEGER NOT NULL,
      item_id TEXT NOT NULL,
      unlocked_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, item_id)
    )`,
    `CREATE TABLE IF NOT EXISTS rooms (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      host_user_id INTEGER,
      host_name TEXT NOT NULL,
      host_peer_id TEXT NOT NULL,
      is_private INTEGER NOT NULL DEFAULT 0,
      pin_code TEXT NOT NULL DEFAULT '',
      mode TEXT NOT NULL DEFAULT 'tdm',
      map_id TEXT NOT NULL DEFAULT 'warehouse',
      weather TEXT NOT NULL DEFAULT 'auto',
      max_players INTEGER NOT NULL DEFAULT 10,
      fill_bots INTEGER NOT NULL DEFAULT 1,
      player_count INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'waiting',
      updated_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS match_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_code TEXT,
      mode TEXT NOT NULL,
      map_id TEXT NOT NULL,
      winner TEXT NOT NULL,
      mvp_name TEXT NOT NULL,
      summary_json TEXT NOT NULL DEFAULT '{}',
      played_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS lobby_chat (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_code TEXT NOT NULL DEFAULT 'GLOBAL',
      sender_name TEXT NOT NULL,
      rank_short TEXT NOT NULL DEFAULT 'BN',
      message TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )`,
  ];

  for (const sql of statements) {
    await db.execute(sql);
  }
  _schemaReady = true;
  return db;
}

const AUTH_SECRET = process.env.AUTH_SECRET || 'truy-kich-vanguard-dev-secret-2026';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, stored) {
  const [salt, keyHex] = String(stored || '').split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(keyHex, 'hex'), Buffer.from(derived, 'hex'));
}

export function signToken(payload) {
  const body = Buffer.from(JSON.stringify({ ...payload, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', AUTH_SECRET).update(body).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export function getAuthUserFromReq(req) {
  const hdr = req.headers?.authorization || req.headers?.Authorization || '';
  const m = String(hdr).match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  return verifyToken(m[1].trim());
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 128) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

export function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

export function sanitizeUser(row, inventory = []) {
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
    selectedChar: row.selected_char || 'skar_king',
    selectedWeapon: row.selected_weapon || 'ak47',
    unlocked: inventory,
  };
}

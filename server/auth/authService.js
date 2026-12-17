import crypto from 'node:crypto';
import { ENV } from '../config/env.js';
import { SessionRepository, UserRepository } from '../db/repositories.js';

export class PasswordHasher {
  static hash(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(String(password), salt, 32).toString('hex');
    return `${salt}:${derived}`;
  }

  static verify(password, stored) {
    const [salt, keyHex] = String(stored || '').split(':');
    if (!salt || !keyHex) return false;
    const derived = crypto.scryptSync(String(password), salt, 32).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(keyHex, 'hex'), Buffer.from(derived, 'hex'));
  }
}

export class JwtService {
  static sign(payload, ttlSec = ENV.ACCESS_TTL_SEC) {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const nowSec = Math.floor(Date.now() / 1000);
    const body = Buffer.from(JSON.stringify({ ...payload, iat: nowSec, exp: nowSec + ttlSec })).toString('base64url');
    const sig = crypto.createHmac('sha256', ENV.JWT_SECRET).update(`${header}.${body}`).digest('base64url');
    return `${header}.${body}.${sig}`;
  }

  static verify(token) {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = crypto.createHmac('sha256', ENV.JWT_SECRET).update(`${header}.${body}`).digest('base64url');
    if (sig.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    try {
      const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
      if (parsed.exp && Math.floor(Date.now() / 1000) > parsed.exp) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  static hashRefreshToken(rawToken) {
    return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
  }
}

export class RateLimiter {
  constructor(maxRequests = 20, windowMs = 60_000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.buckets = new Map();
  }

  check(key) {
    const now = Date.now();
    const list = (this.buckets.get(key) || []).filter((t) => now - t < this.windowMs);
    if (list.length >= this.maxRequests) return false;
    list.push(now);
    this.buckets.set(key, list);
    return true;
  }
}

export class AuthService {
  constructor(userRepo = new UserRepository(), sessionRepo = new SessionRepository()) {
    this.users = userRepo;
    this.sessions = sessionRepo;
  }

  issueTokensForUser(user) {
    const accessToken = JwtService.sign(
      { uid: user.id, username: user.username, displayName: user.displayName, isGuest: false },
      ENV.ACCESS_TTL_SEC
    );
    const refreshToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = JwtService.hashRefreshToken(refreshToken);
    this.sessions.create(tokenHash, user.id, Date.now() + ENV.REFRESH_TTL_SEC * 1000);
    return { accessToken, refreshToken };
  }

  register({ username, password, displayName, localGp = 1500, localExp = 0 }) {
    const cleanUser = String(username || '').trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(cleanUser)) {
      throw Object.assign(new Error('Tên tài khoản 3–20 ký tự (chữ thường, số hoặc _)'), { status: 400 });
    }
    if (String(password || '').length < 4) {
      throw Object.assign(new Error('Mật khẩu tối thiểu 4 ký tự'), { status: 400 });
    }
    if (this.users.findByUsername(cleanUser)) {
      throw Object.assign(new Error('Tên tài khoản đã tồn tại!'), { status: 409 });
    }
    const cleanDisplay = String(displayName || cleanUser).trim().slice(0, 22) || cleanUser;
    const user = this.users.createUser({
      username: cleanUser,
      passwordHash: PasswordHasher.hash(password),
      displayName: cleanDisplay,
      startGp: Math.min(20000, Math.max(1500, Number(localGp) || 1500)),
      startExp: Math.min(30000, Math.max(0, Number(localExp) || 0)),
    });
    const tokens = this.issueTokensForUser(user);
    return { user, ...tokens };
  }

  login({ username, password }) {
    const cleanUser = String(username || '').trim().toLowerCase();
    const row = this.users.findByUsername(cleanUser);
    if (!row || !PasswordHasher.verify(password, row.password_hash)) {
      throw Object.assign(new Error('Sai tên đăng nhập hoặc mật khẩu'), { status: 401 });
    }
    this.users.touchLastLogin(row.id);
    const user = this.users.findFullProfile(row.id);
    const tokens = this.issueTokensForUser(user);
    return { user, ...tokens };
  }

  loginGuest(customName = '') {
    const guestNum = Math.floor(1000 + Math.random() * 8999);
    const displayName = String(customName || `ĐặcNhiệm_${guestNum}`).trim().slice(0, 20);
    const guestId = `guest_${crypto.randomBytes(6).toString('hex')}`;
    const accessToken = JwtService.sign(
      { uid: guestId, username: guestId, displayName, isGuest: true },
      60 * 60 * 12 // 12h guest token
    );
    return {
      accessToken,
      user: {
        id: guestId,
        username: guestId,
        displayName,
        exp: 0,
        gp: 1500,
        kills: 0,
        deaths: 0,
        headshots: 0,
        wins: 0,
        matches: 0,
        selectedChar: 'devgru_blue',
        selectedWeapon: 'ak47',
        unlocked: [],
        isGuest: true,
      },
    };
  }

  refresh(rawRefreshToken) {
    if (!rawRefreshToken) throw Object.assign(new Error('Thiếu phiên đăng nhập'), { status: 401 });
    const hash = JwtService.hashRefreshToken(rawRefreshToken);
    const sess = this.sessions.findValid(hash);
    if (!sess) throw Object.assign(new Error('Phiên đăng nhập đã hết hạn'), { status: 401 });
    const user = this.users.findFullProfile(sess.userId);
    if (!user) throw Object.assign(new Error('Tài khoản không tồn tại'), { status: 401 });
    // Rotate refresh token
    this.sessions.revoke(hash);
    const tokens = this.issueTokensForUser(user);
    return { user, ...tokens };
  }

  logout(rawRefreshToken) {
    if (rawRefreshToken) {
      this.sessions.revoke(JwtService.hashRefreshToken(rawRefreshToken));
    }
  }

  verifyAccessToken(token) {
    const payload = JwtService.verify(token);
    if (!payload) return null;
    if (payload.isGuest) {
      return {
        uid: payload.uid,
        username: payload.username,
        displayName: payload.displayName,
        isGuest: true,
        rankShort: 'KH',
      };
    }
    const profile = this.users.findFullProfile(payload.uid);
    if (!profile) return null;
    return { ...profile, uid: profile.id, isGuest: false };
  }
}

export function setRefreshCookie(res, refreshToken) {
  res.cookie('tk_refresh', refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: ENV.IS_PROD,
    maxAge: ENV.REFRESH_TTL_SEC * 1000,
    path: '/api/auth',
  });
}

export function clearRefreshCookie(res) {
  res.clearCookie('tk_refresh', { path: '/api/auth' });
}

export function authRequired(authService) {
  return (req, res, next) => {
    const hdr = req.headers.authorization || '';
    const m = hdr.match(/^Bearer\s+(.+)$/i);
    if (!m) return res.status(401).json({ error: 'Yêu cầu đăng nhập' });
    const user = authService.verifyAccessToken(m[1].trim());
    if (!user) return res.status(401).json({ error: 'Token hết hạn hoặc không hợp lệ' });
    req.authUser = user;
    next();
  };
}

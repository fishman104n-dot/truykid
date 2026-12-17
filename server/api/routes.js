import express from 'express';
import {
  AuthService,
  RateLimiter,
  authRequired,
  clearRefreshCookie,
  setRefreshCookie,
} from '../auth/authService.js';
import {
  ChatRepository,
  InventoryRepository,
  MatchRepository,
  UserRepository,
} from '../db/repositories.js';
import { getRankInfo } from '../../shared/constants/gameConfig.js';

export function createApiRouter() {
  const router = express.Router();
  const userRepo = new UserRepository();
  const invRepo = new InventoryRepository();
  const matchRepo = new MatchRepository();
  const chatRepo = new ChatRepository();
  const authService = new AuthService(userRepo);
  const authLimiter = new RateLimiter(25, 60_000);

  // ===== AUTH ROUTES =====
  router.post('/auth/register', (req, res) => {
    if (!authLimiter.check(req.ip || 'local')) {
      return res.status(429).json({ error: 'Thao tác quá nhanh, vui lòng thử lại sau 1 phút.' });
    }
    try {
      const { user, accessToken, refreshToken } = authService.register(req.body || {});
      setRefreshCookie(res, refreshToken);
      return res.status(201).json({ accessToken, user });
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }
  });

  router.post('/auth/login', (req, res) => {
    if (!authLimiter.check(req.ip || 'local')) {
      return res.status(429).json({ error: 'Thao tác quá nhanh, vui lòng thử lại sau 1 phút.' });
    }
    try {
      const { user, accessToken, refreshToken } = authService.login(req.body || {});
      setRefreshCookie(res, refreshToken);
      return res.status(200).json({ accessToken, user });
    } catch (err) {
      return res.status(err.status || 401).json({ error: err.message });
    }
  });

  router.post('/auth/guest', (req, res) => {
    const result = authService.loginGuest(req.body?.displayName || '');
    return res.status(200).json(result);
  });

  router.post('/auth/refresh', (req, res) => {
    try {
      const rawCookie = req.cookies?.tk_refresh;
      const { user, accessToken, refreshToken } = authService.refresh(rawCookie);
      setRefreshCookie(res, refreshToken);
      return res.status(200).json({ accessToken, user });
    } catch (err) {
      clearRefreshCookie(res);
      return res.status(err.status || 401).json({ error: err.message });
    }
  });

  router.post('/auth/logout', (req, res) => {
    authService.logout(req.cookies?.tk_refresh);
    clearRefreshCookie(res);
    return res.status(200).json({ ok: true });
  });

  router.get('/auth/me', authRequired(authService), (req, res) => {
    return res.status(200).json({ user: req.authUser });
  });

  // ===== PROFILE & INVENTORY =====
  router.post('/profile/buy', authRequired(authService), (req, res) => {
    if (req.authUser.isGuest) {
      return res.status(403).json({ error: 'Hãy đăng ký tài khoản để mua & lưu Kho Đồ GP!' });
    }
    try {
      invRepo.purchaseItem(req.authUser.uid, String(req.body?.itemId || ''));
      const fresh = userRepo.findFullProfile(req.authUser.uid);
      return res.status(200).json({ user: fresh });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  });

  router.post('/profile/loadout', authRequired(authService), (req, res) => {
    if (req.authUser.isGuest) return res.status(200).json({ ok: true });
    userRepo.saveLoadout(req.authUser.uid, {
      charId: req.body?.charId,
      primaryWeapon: req.body?.primaryWeapon,
    });
    return res.status(200).json({ ok: true });
  });

  // ===== LEADERBOARD & MATCH HISTORY =====
  router.get('/leaderboard', (req, res) => {
    const sort = String(req.query.sort || 'kills');
    return res.status(200).json({
      players: userRepo.getLeaderboard(sort, 25),
      recentMatches: matchRepo.recentMatches(12),
    });
  });

  // Offline match report (only authenticated non-guest users; capped anti-cheat)
  router.post('/match/offline', authRequired(authService), (req, res) => {
    if (req.authUser.isGuest) return res.status(200).json({ ok: true });
    const b = req.body || {};
    matchRepo.recordMatch({
      roomCode: 'OFFLINE',
      mode: b.mode || 'tdm',
      mapId: b.mapId || 'warehouse',
      weather: b.weather || 'day',
      winnerTeam: b.victory ? 'VANGUARD' : 'PHANTOM',
      mvpName: b.mvpName || req.authUser.displayName,
      durationSec: b.durationSec || 60,
      players: [
        {
          userId: req.authUser.uid,
          team: 'blue',
          kills: b.kills || 0,
          deaths: b.deaths || 0,
          headshots: b.headshots || 0,
          gpEarned: b.earnedGP || 0,
          expEarned: b.earnedEXP || 0,
          isWinner: Boolean(b.victory),
        },
      ],
    });
    const fresh = userRepo.findFullProfile(req.authUser.uid);
    return res.status(200).json({ ok: true, user: fresh });
  });

  // ===== CHAT HISTORY =====
  router.get('/chat', (req, res) => {
    const channel = String(req.query.channel || 'GLOBAL').toUpperCase().slice(0, 12);
    return res.status(200).json({ messages: chatRepo.list(channel, 40) });
  });

  router.post('/chat', authRequired(authService), (req, res) => {
    const channel = String(req.body?.channel || 'GLOBAL').toUpperCase().slice(0, 12);
    const rk = getRankInfo(req.authUser.exp || 0);
    const msg = chatRepo.add({
      channel,
      userId: req.authUser.isGuest ? null : req.authUser.uid,
      senderName: req.authUser.displayName,
      rankShort: rk.current.short,
      message: req.body?.message || '',
    });
    if (!msg) return res.status(400).json({ error: 'Tin nhắn trống' });
    return res.status(201).json({ message: msg });
  });

  return { router, authService };
}

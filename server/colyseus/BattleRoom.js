import { Room } from 'colyseus';
import { AuthService } from '../auth/authService.js';
import { MatchRepository, ChatRepository } from '../db/repositories.js';
import { GAME_MODES, getRankInfo } from '../../shared/constants/gameConfig.js';
import { BattleRoomState, PlayerState } from './schemas.js';

function genRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = 'TK';
  for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

/**
 * Authoritative Colyseus BattleRoom:
 * - Room ID (TKxxxx), Optional Private PIN, 2-Team Selection (Vanguard vs Phantom)
 * - Slot Locking (1v1 - 5v5), Auto-Balance, Bot Fill toggle, Ready Check 3-2-1
 * - Authoritative HP / Damage / Kills / Score / Match End -> Direct SQLite persistence!
 * - Automatic Host migration if Host disconnects!
 */
export class BattleRoom extends Room {
  onCreate(options = {}) {
    this.authService = new AuthService();
    this.matchRepo = new MatchRepository();
    this.chatRepo = new ChatRepository();
    this.pinCode = options.isPrivate ? String(options.pinCode || '').trim().slice(0, 8) : '';
    this.matchStartAt = 0;

    const state = new BattleRoomState();
    state.code = String(options.code || genRoomCode()).toUpperCase().slice(0, 8);
    state.name = String(options.name || `Phòng ${state.code}`).trim().slice(0, 32);
    state.mode = ['tdm', 'c4', 'gungame', 'ffa'].includes(options.mode) ? options.mode : 'tdm';
    state.mapId = ['warehouse', 'desert', 'biolab'].includes(options.mapId) ? options.mapId : 'warehouse';
    state.weather = ['day', 'sunset', 'night_rain'].includes(options.weather) ? options.weather : 'day';
    state.isPrivate = Boolean(options.isPrivate);
    state.hasPin = this.pinCode.length > 0;
    state.fillBots = options.fillBots !== false;
    state.maxPlayers = Math.min(10, Math.max(2, Number(options.maxPlayers) || 10));
    const half = Math.max(1, Math.floor(state.maxPlayers / 2));
    state.lockedBlue = Math.max(0, 5 - half);
    state.lockedRed = Math.max(0, 5 - half);

    const modeDef = GAME_MODES.find((m) => m.id === state.mode) || GAME_MODES[0];
    state.matchGoal = modeDef.goal;
    state.matchTime = modeDef.duration;

    this.maxClients = state.maxPlayers;
    this.setState(state);
    this._syncMetadata('Đặc Nhiệm');
    this._registerMessages();

    // 1Hz authoritative match timer
    this.setSimulationInterval((dtMs) => {
      if (this.state.phase === 'playing') {
        this.state.matchTime = Math.max(0, this.state.matchTime - dtMs / 1000);
        if (this.state.matchTime <= 0) {
          this._finishMatch(this.state.blueScore >= this.state.redScore ? 'blue' : 'red', 'Hết giờ thi đấu!');
        }
      }
    }, 1000);
  }

  onAuth(_client, options = {}) {
    if (this.pinCode && String(options.pin || '').trim() !== this.pinCode) {
      throw new Error('Sai mã PIN phòng riêng tư!');
    }
    const user = this.authService.verifyAccessToken(options.accessToken);
    if (!user) {
      throw new Error('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại!');
    }
    return user;
  }

  onJoin(client, options = {}) {
    const auth = client.auth;
    const p = new PlayerState();
    p.sessionId = client.sessionId;
    p.userId = String(auth.uid || '');
    p.name = String(auth.displayName || 'Đặc Nhiệm').slice(0, 22);
    p.rankShort = getRankInfo(auth.exp || 0).current.short;
    p.isGuest = Boolean(auth.isGuest);
    p.charId = String(options.charId || auth.selectedChar || 'devgru_blue');
    p.weaponId = String(options.weaponId || auth.selectedWeapon || 'ak47');
    p.isHost = this.state.players.size === 0;
    p.ready = p.isHost;
    p.team = this._pickBalancedTeam();
    this.state.players.set(client.sessionId, p);

    if (p.isHost) this._syncMetadata(p.name);
    else this._syncMetadata();
  }

  onLeave(client) {
    const leaving = this.state.players.get(client.sessionId);
    this.state.players.delete(client.sessionId);
    // Automatic Host Migration if Host leaves!
    if (leaving?.isHost && this.state.players.size > 0) {
      const nextHost = Array.from(this.state.players.values())[0];
      nextHost.isHost = true;
      nextHost.ready = true;
      this.broadcast('room_notice', { text: `👑 ${nextHost.name} trở thành Chủ phòng mới!` });
      this._syncMetadata(nextHost.name);
    }
  }

  _registerMessages() {
    this.onMessage('switch_team', (client, payload) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || this.state.phase !== 'waiting') return;
      const target = payload?.team === 'red' ? 'red' : payload?.team === 'blue' ? 'blue' : p.team === 'blue' ? 'red' : 'blue';
      const cap = target === 'blue' ? 5 - this.state.lockedBlue : 5 - this.state.lockedRed;
      const count = Array.from(this.state.players.values()).filter((x) => x.team === target).length;
      if (count < cap) p.team = target;
    });

    this.onMessage('toggle_ready', (client) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || p.isHost || this.state.phase !== 'waiting') return;
      p.ready = !p.ready;
    });

    this.onMessage('loadout', (client, payload) => {
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      if (payload?.charId) p.charId = String(payload.charId).slice(0, 28);
      if (payload?.weaponId) p.weaponId = String(payload.weaponId).slice(0, 24);
    });

    this.onMessage('host_settings', (client, payload) => {
      const p = this.state.players.get(client.sessionId);
      if (!p?.isHost || this.state.phase !== 'waiting') return;
      if (payload?.mode && ['tdm', 'c4', 'gungame', 'ffa'].includes(payload.mode)) {
        this.state.mode = payload.mode;
        const mDef = GAME_MODES.find((m) => m.id === payload.mode);
        if (mDef) {
          this.state.matchGoal = mDef.goal;
          this.state.matchTime = mDef.duration;
        }
      }
      if (payload?.mapId && ['warehouse', 'desert', 'biolab'].includes(payload.mapId)) this.state.mapId = payload.mapId;
      if (payload?.weather && ['day', 'sunset', 'night_rain'].includes(payload.weather)) this.state.weather = payload.weather;
      if (typeof payload?.fillBots === 'boolean') this.state.fillBots = payload.fillBots;
      this._syncMetadata();
    });

    this.onMessage('host_toggle_lock', (client, payload) => {
      const p = this.state.players.get(client.sessionId);
      if (!p?.isHost || this.state.phase !== 'waiting') return;
      const team = payload?.team === 'red' ? 'red' : 'blue';
      const curTeamPlayers = Array.from(this.state.players.values()).filter((x) => x.team === team).length;
      const maxLock = Math.max(0, 5 - Math.max(1, curTeamPlayers));
      if (team === 'blue') this.state.lockedBlue = this.state.lockedBlue >= maxLock ? 0 : this.state.lockedBlue + 1;
      else this.state.lockedRed = this.state.lockedRed >= maxLock ? 0 : this.state.lockedRed + 1;
      this.state.maxPlayers = (5 - this.state.lockedBlue) + (5 - this.state.lockedRed);
      this.maxClients = this.state.maxPlayers;
      this._syncMetadata();
    });

    this.onMessage('host_balance', (client) => {
      const p = this.state.players.get(client.sessionId);
      if (!p?.isHost || this.state.phase !== 'waiting') return;
      const list = Array.from(this.state.players.values()).sort(() => Math.random() - 0.5);
      list.forEach((pl, idx) => { pl.team = idx % 2 === 0 ? 'blue' : 'red'; });
    });

    this.onMessage('host_kick', (client, payload) => {
      const p = this.state.players.get(client.sessionId);
      if (!p?.isHost || !payload?.sessionId || payload.sessionId === client.sessionId) return;
      const targetClient = this.clients.find((c) => c.sessionId === payload.sessionId);
      if (targetClient) {
        targetClient.send('kicked', { reason: 'Bạn đã bị Chủ phòng mời ra khỏi phòng.' });
        targetClient.leave();
      }
    });

    this.onMessage('host_start', (client) => {
      const p = this.state.players.get(client.sessionId);
      if (!p?.isHost || this.state.phase !== 'waiting') return;
      this.state.phase = 'countdown';
      this.state.countdown = 3;
      this._syncMetadata();
      const iv = this.clock.setInterval(() => {
        this.state.countdown--;
        if (this.state.countdown <= 0) {
          iv.clear();
          this.state.phase = 'playing';
          this.state.blueScore = 0;
          this.state.redScore = 0;
          this.matchStartAt = Date.now();
          for (const pl of this.state.players.values()) {
            pl.hp = 100;
            pl.armor = 100;
            pl.alive = true;
            pl.kills = 0;
            pl.deaths = 0;
            pl.headshots = 0;
          }
          this._syncMetadata();
          this.broadcast('match_start', {
            mode: this.state.mode,
            mapId: this.state.mapId,
            weather: this.state.weather,
            fillBots: this.state.fillBots,
          });
        }
      }, 900);
    });

    this.onMessage('room_chat', (client, payload) => {
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      const text = String(payload?.message || '').trim().slice(0, 140);
      if (!text) return;
      this.broadcast('room_chat', { sender: p.name, rankShort: p.rankShort, team: p.team, message: text });
      this.chatRepo.add({
        channel: this.state.code,
        userId: !p.isGuest ? Number(p.userId) : null,
        senderName: p.name,
        rankShort: p.rankShort,
        message: text,
      });
    });

    // ===== 25Hz REAL-TIME COMBAT SYNC =====
    this.onMessage('move', (client, d) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || this.state.phase !== 'playing') return;
      if (typeof d.x === 'number') p.x = d.x;
      if (typeof d.y === 'number') p.y = d.y;
      if (typeof d.z === 'number') p.z = d.z;
      if (typeof d.yaw === 'number') p.yaw = d.yaw;
      if (typeof d.pitch === 'number') p.pitch = d.pitch;
      if (typeof d.crouch === 'boolean') p.crouch = d.crouch;
      if (typeof d.onGround === 'boolean') p.onGround = d.onGround;
      if (d.weaponId) p.weaponId = String(d.weaponId);
    });

    this.onMessage('shoot', (client, d) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || !p.alive || this.state.phase !== 'playing') return;
      this.broadcast('shoot', { from: client.sessionId, team: p.team, ...d }, { except: client });
    });

    // Authoritative damage & kill processing!
    this.onMessage('hit_claim', (client, d) => {
      const attacker = this.state.players.get(client.sessionId);
      const victim = this.state.players.get(String(d?.targetSessionId || ''));
      if (!attacker || !victim || !attacker.alive || !victim.alive || this.state.phase !== 'playing') return;
      if (this.state.mode !== 'ffa' && this.state.mode !== 'gungame' && attacker.team === victim.team) return;

      // Clamp damage per hit server-side (anti-cheat)
      const dmg = Math.min(180, Math.max(5, Math.round(Number(d.dmg) || 24)));
      const absorbed = Math.min(victim.armor, Math.round(dmg * 0.35));
      victim.armor = Math.max(0, victim.armor - absorbed);
      victim.hp = Math.max(0, victim.hp - (dmg - absorbed));

      const victimClient = this.clients.find((c) => c.sessionId === victim.sessionId);
      if (victimClient) {
        victimClient.send('damaged', {
          dmg: dmg - absorbed,
          hp: victim.hp,
          armor: victim.armor,
          ax: attacker.x,
          ay: attacker.y,
          az: attacker.z,
        });
      }

      if (victim.hp <= 0) {
        victim.alive = false;
        victim.deaths++;
        attacker.kills++;
        if (d.isHeadshot) attacker.headshots++;

        if (this.state.mode === 'tdm') {
          if (attacker.team === 'blue') this.state.blueScore++;
          else this.state.redScore++;
        }

        this.broadcast('kill_event', {
          killerId: attacker.sessionId,
          killerName: attacker.name,
          killerTeam: attacker.team,
          victimId: victim.sessionId,
          victimName: victim.name,
          victimTeam: victim.team,
          weaponShort: String(d.weaponShort || 'AR').slice(0, 12),
          isHeadshot: Boolean(d.isHeadshot),
        });

        if (this.state.mode === 'tdm' && (this.state.blueScore >= this.state.matchGoal || this.state.redScore >= this.state.matchGoal)) {
          this._finishMatch(this.state.blueScore >= this.state.matchGoal ? 'blue' : 'red', `Vanguard ${this.state.blueScore} — ${this.state.redScore} Phantom`);
        } else if ((this.state.mode === 'ffa' || this.state.mode === 'gungame') && attacker.kills >= this.state.matchGoal) {
          this._finishMatch(attacker.team, `${attacker.name} giành chiến thắng với ${attacker.kills} mạng!`);
        }
      }
    });

    this.onMessage('respawn', (client) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || this.state.phase !== 'playing') return;
      p.hp = 100;
      p.armor = 100;
      p.alive = true;
    });

    this.onMessage('ping_pos', (client, d) => {
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      this.broadcast('ping_pos', { team: p.team, x: d.x, y: d.y, z: d.z, sender: p.name }, { except: client });
    });
  }

  _finishMatch(winnerTeam, subtitle) {
    if (this.state.phase === 'ended') return;
    this.state.phase = 'ended';
    const playersArr = Array.from(this.state.players.values());
    playersArr.sort((a, b) => b.kills - a.kills);
    const mvp = playersArr[0];

    const durationSec = this.matchStartAt ? Math.round((Date.now() - this.matchStartAt) / 1000) : 0;
    this.matchRepo.recordMatch({
      roomCode: this.state.code,
      mode: this.state.mode,
      mapId: this.state.mapId,
      weather: this.state.weather,
      winnerTeam: winnerTeam === 'red' ? 'PHANTOM' : 'VANGUARD',
      mvpName: mvp ? mvp.name : 'CHIẾN BINH',
      durationSec,
      players: playersArr.map((p) => {
        const isWin = p.team === winnerTeam;
        return {
          userId: p.isGuest ? null : Number(p.userId),
          isGuest: p.isGuest,
          team: p.team,
          kills: p.kills,
          deaths: p.deaths,
          headshots: p.headshots,
          gpEarned: (isWin ? 480 : 220) + p.kills * 35 + p.headshots * 20,
          expEarned: (isWin ? 320 : 140) + p.kills * 45 + p.headshots * 20,
          isWinner: isWin,
        };
      }),
    });

    this.broadcast('match_end', {
      winnerTeam,
      subtitle,
      mvpName: mvp ? mvp.name : 'CHIẾN BINH',
      mvpKills: mvp ? mvp.kills : 0,
    });
    this._syncMetadata();
  }

  _pickBalancedTeam() {
    const blue = Array.from(this.state.players.values()).filter((p) => p.team === 'blue').length;
    const red = Array.from(this.state.players.values()).filter((p) => p.team === 'red').length;
    const blueCap = 5 - this.state.lockedBlue;
    const redCap = 5 - this.state.lockedRed;
    if (blue < blueCap && (blue <= red || red >= redCap)) return 'blue';
    return 'red';
  }

  _syncMetadata(hostNameOverride = null) {
    const host = Array.from(this.state.players.values()).find((p) => p.isHost);
    this.setMetadata({
      code: this.state.code,
      name: this.state.name,
      hostName: hostNameOverride || host?.name || 'Đặc Nhiệm',
      mode: this.state.mode,
      mapId: this.state.mapId,
      weather: this.state.weather,
      isPrivate: this.state.isPrivate,
      hasPin: this.state.hasPin,
      fillBots: this.state.fillBots,
      phase: this.state.phase,
    });
  }
}

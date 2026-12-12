import { Peer } from 'peerjs';
import { apiClient } from './apiClient.js';

/**
 * Host-Authoritative WebRTC Multiplayer Manager (PeerJS + Vercel/SQLite Room Registry).
 * Supports Public/Private PIN Rooms, Room ID Joining, 2-Team Pre-Match Lobby,
 * 1-Click Team Switch, Slot Lock/Bot Controls, Ready Check 3-2-1, and 25Hz Combat Sync!
 */
export class OnlineRoomManager {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.peer = null;
    this.myPeerId = '';
    this.isHost = false;
    this.inRoom = false;
    this.roomState = null;
    this.conns = new Map(); // host: peerId -> DataConnection; client: hostPeerId -> DataConnection
    this.hostConn = null;
    this.heartbeatTimer = null;
    this.pingTimer = null;
    this.countdownTimer = null;
    this.pingMs = 0;
    this.localProfile = null;
  }

  _initPeer() {
    return new Promise((resolve, reject) => {
      this._destroyPeerOnly();
      const randId = `tk-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-3)}`;
      const peer = new Peer(randId, {
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
          ],
        },
      });
      const timeout = setTimeout(() => {
        reject(new Error('Không thể kết nối máy chủ WebRTC Signaling. Vui lòng thử lại!'));
      }, 10000);

      peer.on('open', (id) => {
        clearTimeout(timeout);
        this.peer = peer;
        this.myPeerId = id;
        resolve(id);
      });
      peer.on('error', (err) => {
        clearTimeout(timeout);
        if (!this.inRoom) reject(err);
        else this.cb.onError?.(err.message || 'Lỗi kết nối P2P');
      });
    });
  }

  _destroyPeerOnly() {
    for (const c of this.conns.values()) {
      try { c.close(); } catch {}
    }
    this.conns.clear();
    if (this.hostConn) {
      try { this.hostConn.close(); } catch {}
      this.hostConn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
    this.myPeerId = '';
  }

  async createRoom(opts, profile) {
    await this.leaveRoom();
    this.localProfile = { ...profile };
    const peerId = await this._initPeer();

    const { room } = await apiClient.createRoom({
      name: opts.name || `Phòng của ${profile.name}`,
      hostUserId: profile.userId || null,
      hostName: profile.name,
      hostPeerId: peerId,
      isPrivate: Boolean(opts.isPrivate),
      pinCode: opts.pinCode || '',
      mode: opts.mode || 'tdm',
      mapId: opts.mapId || 'warehouse',
      weather: opts.weather || 'auto',
      maxPlayers: opts.maxPlayers || 10,
      fillBots: opts.fillBots !== false,
    });

    this.isHost = true;
    this.inRoom = true;
    const half = Math.max(1, Math.floor((room.maxPlayers || 10) / 2));
    this.roomState = {
      ...room,
      lockedSlots: { blue: Math.max(0, 5 - half), red: Math.max(0, 5 - half) },
      players: [
        {
          peerId,
          name: profile.name,
          rankShort: profile.rankShort || 'BN',
          team: 'blue',
          charId: profile.charId || 'skar_king',
          weaponId: profile.weaponId || 'ak47',
          ready: true,
          isHost: true,
          kills: 0,
          deaths: 0,
        },
      ],
    };

    this.peer.on('connection', (conn) => this._onHostAcceptConn(conn));
    this.heartbeatTimer = setInterval(() => {
      if (this.isHost && this.roomState) {
        apiClient.updateRoom({
          code: this.roomState.code,
          mode: this.roomState.mode,
          mapId: this.roomState.mapId,
          weather: this.roomState.weather,
          maxPlayers: this.roomState.maxPlayers,
          fillBots: this.roomState.fillBots,
          playerCount: this.roomState.players.length,
          status: this.roomState.status,
        });
      }
    }, 22000);

    this.cb.onRoomUpdate?.(this.roomState);
    return this.roomState;
  }

  async joinRoomByCode(code, pin, profile) {
    const cleanCode = String(code || '').trim().toUpperCase();
    if (!cleanCode) throw new Error('Vui lòng nhập ID phòng!');
    const { room } = await apiClient.lookupRoom(cleanCode, pin);

    await this.leaveRoom();
    this.localProfile = { ...profile };
    const myId = await this._initPeer();

    return new Promise((resolve, reject) => {
      const conn = this.peer.connect(room.hostPeerId, { reliable: true });
      const timeout = setTimeout(() => {
        this.leaveRoom();
        reject(new Error('Chủ phòng không phản hồi hoặc mạng chặn P2P.'));
      }, 9000);

      conn.on('open', () => {
        this.isHost = false;
        this.inRoom = true;
        this.hostConn = conn;
        this.conns.set(room.hostPeerId, conn);
        conn.send({
          type: 'join',
          player: {
            peerId: myId,
            name: profile.name,
            rankShort: profile.rankShort || 'BN',
            charId: profile.charId || 'skar_king',
            weaponId: profile.weaponId || 'ak47',
          },
        });
        this.pingTimer = setInterval(() => {
          if (this.hostConn?.open) {
            this.hostConn.send({ type: 'rtt_ping', t: performance.now() });
          }
        }, 2500);
      });

      let resolved = false;
      conn.on('data', (msg) => {
        if (!resolved && msg?.type === 'room_state') {
          resolved = true;
          clearTimeout(timeout);
          this.roomState = msg.state;
          this.cb.onRoomUpdate?.(this.roomState);
          resolve(this.roomState);
          return;
        }
        if (!resolved && msg?.type === 'join_rejected') {
          resolved = true;
          clearTimeout(timeout);
          this.leaveRoom();
          reject(new Error(msg.reason || 'Không thể vào phòng'));
          return;
        }
        this._handleClientMessage(msg);
      });

      conn.on('close', () => {
        if (this.inRoom) {
          this.leaveRoom();
          this.cb.onRoomClosed?.('Chủ phòng đã đóng phòng hoặc mất kết nối.');
        }
      });

      conn.on('error', (err) => {
        if (!resolved) {
          clearTimeout(timeout);
          this.leaveRoom();
          reject(err);
        }
      });
    });
  }

  _onHostAcceptConn(conn) {
    conn.on('data', (msg) => this._handleHostMessage(conn, msg));
    conn.on('close', () => {
      if (!this.isHost || !this.roomState) return;
      const pid = conn.peer;
      this.conns.delete(pid);
      const before = this.roomState.players.length;
      this.roomState.players = this.roomState.players.filter((p) => p.peerId !== pid);
      if (this.roomState.players.length !== before) {
        this._broadcast({ type: 'player_left', peerId: pid });
        this._broadcastRoomState();
        this.cb.onPlayerLeft?.(pid);
      }
    });
  }

  _getTeamCap(team) {
    const locked = this.roomState?.lockedSlots?.[team] || 0;
    return Math.max(1, 5 - locked);
  }

  _pickBalancedTeam() {
    const blueCnt = this.roomState.players.filter((p) => p.team === 'blue').length;
    const redCnt = this.roomState.players.filter((p) => p.team === 'red').length;
    const blueCap = this._getTeamCap('blue');
    const redCap = this._getTeamCap('red');
    if (blueCnt < blueCap && (blueCnt <= redCnt || redCnt >= redCap)) return 'blue';
    if (redCnt < redCap) return 'red';
    return null;
  }

  _handleHostMessage(conn, msg) {
    if (!msg || !this.roomState) return;
    const fromId = conn.peer;

    if (msg.type === 'rtt_ping') {
      conn.send({ type: 'rtt_pong', t: msg.t });
      return;
    }

    if (msg.type === 'join') {
      const team = this._pickBalancedTeam();
      if (!team || this.roomState.players.length >= this.roomState.maxPlayers) {
        conn.send({ type: 'join_rejected', reason: 'Phòng đã đầy chỗ!' });
        setTimeout(() => conn.close(), 120);
        return;
      }
      this.conns.set(fromId, conn);
      const p = {
        peerId: fromId,
        name: String(msg.player?.name || 'Chiến Binh').slice(0, 22),
        rankShort: String(msg.player?.rankShort || 'BN').slice(0, 6),
        team,
        charId: msg.player?.charId || 'skar_king',
        weaponId: msg.player?.weaponId || 'ak47',
        ready: false,
        isHost: false,
        kills: 0,
        deaths: 0,
      };
      this.roomState.players = this.roomState.players.filter((x) => x.peerId !== fromId);
      this.roomState.players.push(p);
      this._broadcastRoomState();
      if (this.roomState.status === 'playing') {
        conn.send({ type: 'start_match', state: this.roomState });
      }
      return;
    }

    const player = this.roomState.players.find((p) => p.peerId === fromId);
    if (!player) return;

    if (msg.type === 'switch_team') {
      const target = msg.team === 'red' ? 'red' : msg.team === 'blue' ? 'blue' : player.team === 'blue' ? 'red' : 'blue';
      const cnt = this.roomState.players.filter((p) => p.team === target).length;
      if (cnt < this._getTeamCap(target)) {
        player.team = target;
        this._broadcastRoomState();
      }
    } else if (msg.type === 'set_ready') {
      player.ready = Boolean(msg.ready);
      this._broadcastRoomState();
    } else if (msg.type === 'update_loadout') {
      if (msg.charId) player.charId = msg.charId;
      if (msg.weaponId) player.weaponId = msg.weaponId;
      this._broadcastRoomState();
    } else if (msg.type === 'room_chat') {
      const chatPayload = {
        type: 'room_chat',
        sender: player.name,
        rankShort: player.rankShort,
        team: player.team,
        message: String(msg.message || '').slice(0, 140),
      };
      this._broadcast(chatPayload);
      this.cb.onRoomChat?.(chatPayload);
    } else {
      // Combat packet relay (state, shoot, hit, kill, ping_pos, ult, c4_event)
      const relayed = { ...msg, from: fromId };
      this._broadcast(relayed, fromId);
      this.cb.onCombatPacket?.(relayed);
    }
  }

  _handleClientMessage(msg) {
    if (!msg) return;
    if (msg.type === 'rtt_pong') {
      this.pingMs = Math.max(1, Math.round(performance.now() - msg.t));
      this.cb.onPingUpdate?.(this.pingMs);
      return;
    }
    if (msg.type === 'room_state') {
      this.roomState = msg.state;
      this.cb.onRoomUpdate?.(this.roomState);
    } else if (msg.type === 'kicked') {
      this.leaveRoom();
      this.cb.onRoomClosed?.('Bạn đã bị Chủ phòng mời ra khỏi phòng.');
    } else if (msg.type === 'room_closed') {
      this.leaveRoom();
      this.cb.onRoomClosed?.('Chủ phòng đã đóng phòng.');
    } else if (msg.type === 'countdown') {
      this.cb.onCountdown?.(msg.seconds);
    } else if (msg.type === 'start_match') {
      this.roomState = msg.state;
      this.cb.onStartMatch?.(this.roomState);
    } else if (msg.type === 'room_chat') {
      this.cb.onRoomChat?.(msg);
    } else if (msg.type === 'player_left') {
      this.cb.onPlayerLeft?.(msg.peerId);
    } else {
      this.cb.onCombatPacket?.(msg);
    }
  }

  _broadcast(payload, exceptPeerId = null) {
    for (const [pid, conn] of this.conns.entries()) {
      if (pid === exceptPeerId) continue;
      if (conn.open) {
        try { conn.send(payload); } catch {}
      }
    }
  }

  _broadcastRoomState() {
    if (!this.isHost || !this.roomState) return;
    this._broadcast({ type: 'room_state', state: this.roomState });
    this.cb.onRoomUpdate?.(this.roomState);
    apiClient.updateRoom({
      code: this.roomState.code,
      mode: this.roomState.mode,
      mapId: this.roomState.mapId,
      weather: this.roomState.weather,
      maxPlayers: this.roomState.maxPlayers,
      fillBots: this.roomState.fillBots,
      playerCount: this.roomState.players.length,
      status: this.roomState.status,
    });
  }

  // ===== PUBLIC ROOM ACTIONS =====
  getMyPlayer() {
    return this.roomState?.players?.find((p) => p.peerId === this.myPeerId) || null;
  }

  switchTeam(targetTeam = null) {
    if (!this.inRoom || !this.roomState) return;
    if (this.isHost) {
      const me = this.getMyPlayer();
      if (!me) return;
      const target = targetTeam || (me.team === 'blue' ? 'red' : 'blue');
      const cnt = this.roomState.players.filter((p) => p.team === target).length;
      if (cnt < this._getTeamCap(target)) {
        me.team = target;
        this._broadcastRoomState();
      }
    } else if (this.hostConn?.open) {
      this.hostConn.send({ type: 'switch_team', team: targetTeam });
    }
  }

  toggleReady() {
    if (!this.inRoom || !this.roomState || this.isHost) return;
    const me = this.getMyPlayer();
    if (!me || !this.hostConn?.open) return;
    this.hostConn.send({ type: 'set_ready', ready: !me.ready });
  }

  updateLoadout(charId, weaponId) {
    if (!this.inRoom || !this.roomState) return;
    if (this.isHost) {
      const me = this.getMyPlayer();
      if (me) {
        if (charId) me.charId = charId;
        if (weaponId) me.weaponId = weaponId;
        this._broadcastRoomState();
      }
    } else if (this.hostConn?.open) {
      this.hostConn.send({ type: 'update_loadout', charId, weaponId });
    }
  }

  hostUpdateSettings(patch) {
    if (!this.isHost || !this.roomState) return;
    Object.assign(this.roomState, patch);
    this._broadcastRoomState();
  }

  hostToggleLockSlot(team) {
    if (!this.isHost || !this.roomState) return;
    const curLocked = this.roomState.lockedSlots[team] || 0;
    const teamPlayers = this.roomState.players.filter((p) => p.team === team).length;
    const maxLock = Math.max(0, 5 - Math.max(1, teamPlayers));
    this.roomState.lockedSlots[team] = curLocked >= maxLock ? 0 : curLocked + 1;
    this.roomState.maxPlayers = (5 - this.roomState.lockedSlots.blue) + (5 - this.roomState.lockedSlots.red);
    this._broadcastRoomState();
  }

  hostAutoBalance() {
    if (!this.isHost || !this.roomState) return;
    const shuffled = [...this.roomState.players].sort(() => Math.random() - 0.5);
    shuffled.forEach((p, idx) => {
      p.team = idx % 2 === 0 ? 'blue' : 'red';
    });
    this._broadcastRoomState();
  }

  hostKickPlayer(peerId) {
    if (!this.isHost || !this.roomState || peerId === this.myPeerId) return;
    const conn = this.conns.get(peerId);
    if (conn?.open) {
      conn.send({ type: 'kicked' });
      setTimeout(() => conn.close(), 120);
    }
    this.conns.delete(peerId);
    this.roomState.players = this.roomState.players.filter((p) => p.peerId !== peerId);
    this._broadcastRoomState();
  }

  hostStartMatch() {
    if (!this.isHost || !this.roomState || this.roomState.status === 'countdown') return;
    this.roomState.status = 'countdown';
    this._broadcastRoomState();
    let sec = 3;
    const tick = () => {
      if (!this.inRoom || !this.isHost || !this.roomState) return;
      if (sec > 0) {
        this._broadcast({ type: 'countdown', seconds: sec });
        this.cb.onCountdown?.(sec);
        sec--;
        this.countdownTimer = setTimeout(tick, 900);
      } else {
        this.roomState.status = 'playing';
        this._broadcastRoomState();
        this._broadcast({ type: 'start_match', state: this.roomState });
        this.cb.onStartMatch?.(this.roomState);
      }
    };
    tick();
  }

  sendRoomChat(message) {
    const clean = String(message || '').trim().slice(0, 140);
    if (!clean || !this.inRoom || !this.roomState) return;
    const me = this.getMyPlayer();
    if (this.isHost) {
      const payload = {
        type: 'room_chat',
        sender: me?.name || 'Host',
        rankShort: me?.rankShort || 'BN',
        team: me?.team || 'blue',
        message: clean,
      };
      this._broadcast(payload);
      this.cb.onRoomChat?.(payload);
    } else if (this.hostConn?.open) {
      this.hostConn.send({ type: 'room_chat', message: clean });
    }
    apiClient.sendChat({
      roomCode: this.roomState.code,
      sender: me?.name || 'Chiến Binh',
      rankShort: me?.rankShort || 'BN',
      message: clean,
    }).catch(() => {});
  }

  sendCombatPacket(packet) {
    if (!this.inRoom) return;
    const msg = { ...packet, from: this.myPeerId };
    if (this.isHost) {
      this._broadcast(msg);
    } else if (this.hostConn?.open) {
      try { this.hostConn.send(msg); } catch {}
    }
  }

  async leaveRoom() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.countdownTimer) {
      clearTimeout(this.countdownTimer);
      this.countdownTimer = null;
    }
    if (this.isHost && this.roomState?.code) {
      this._broadcast({ type: 'room_closed' });
      await apiClient.deleteRoom(this.roomState.code);
    }
    this._destroyPeerOnly();
    this.isHost = false;
    this.inRoom = false;
    this.roomState = null;
    this.pingMs = 0;
  }
}

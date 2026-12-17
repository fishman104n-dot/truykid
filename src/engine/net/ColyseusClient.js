import { Client } from 'colyseus.js';
import { apiClient } from './ApiClient.js';

function getColyseusWsUrl() {
  const isHttps = window.location.protocol === 'https:';
  const proto = isHttps ? 'wss' : 'ws';
  // In Vite dev (port 5173), connect directly to Node Colyseus server on port 3000
  if (window.location.port === '5173') {
    return `${proto}://${window.location.hostname}:3000`;
  }
  return `${proto}://${window.location.host}`;
}

/**
 * Colyseus Authoritative Multiplayer Client (replaces PeerJS completely).
 * Manages real-time LobbyRoom (public room list + chat) & BattleRoom (Room ID, 2-Team, 25Hz Combat).
 */
export class ColyseusClientService {
  constructor() {
    this.client = new Client(getColyseusWsUrl());
    this.lobbyRoom = null;
    this.battleRoom = null;
  }

  async joinLobby({ onRoomsList, onChatHistory, onChat }) {
    await this.leaveLobby();
    const room = await this.client.joinOrCreate('lobby', { accessToken: apiClient.accessToken });
    this.lobbyRoom = room;
    room.onMessage('rooms_list', (list) => onRoomsList?.(list || []));
    room.onMessage('chat_history', (list) => onChatHistory?.(list || []));
    room.onMessage('chat', (msg) => onChat?.(msg));
    return room;
  }

  sendLobbyChat(message) {
    this.lobbyRoom?.send('chat', { message });
  }

  requestRoomsRefresh() {
    this.lobbyRoom?.send('list_rooms');
  }

  lookupRoomByCode(code) {
    return new Promise((resolve, reject) => {
      if (!this.lobbyRoom) return reject(new Error('Chưa kết nối sảnh Colyseus'));
      const timer = setTimeout(() => reject(new Error('Hết thời gian tìm phòng')), 6000);
      this.lobbyRoom.onMessage('lookup_result', (res) => {
        clearTimeout(timer);
        if (res.error) reject(new Error(res.error));
        else resolve(res);
      });
      this.lobbyRoom.send('lookup_room', { code });
    });
  }

  async leaveLobby() {
    if (this.lobbyRoom) {
      try { await this.lobbyRoom.leave(); } catch {}
      this.lobbyRoom = null;
    }
  }

  async createBattleRoom(opts) {
    await this.leaveBattleRoom();
    const room = await this.client.create('battle', {
      ...opts,
      accessToken: apiClient.accessToken,
    });
    this.battleRoom = room;
    return room;
  }

  async joinBattleById(roomId, opts = {}) {
    await this.leaveBattleRoom();
    const room = await this.client.joinById(roomId, {
      ...opts,
      accessToken: apiClient.accessToken,
    });
    this.battleRoom = room;
    return room;
  }

  async joinBattleByCode(code, pin = '', loadout = {}) {
    const info = await this.lookupRoomByCode(code);
    return this.joinBattleById(info.roomId, { pin, ...loadout });
  }

  async leaveBattleRoom() {
    if (this.battleRoom) {
      try { await this.battleRoom.leave(); } catch {}
      this.battleRoom = null;
    }
  }
}

export const colyseusClient = new ColyseusClientService();

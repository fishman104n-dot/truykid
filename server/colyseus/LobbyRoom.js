import { Room, matchMaker } from 'colyseus';
import { AuthService } from '../auth/authService.js';
import { ChatRepository } from '../db/repositories.js';
import { getRankInfo } from '../../shared/constants/gameConfig.js';

/**
 * Real-time Colyseus LobbyRoom:
 * Broadcasts live list of open public BattleRooms & real-time global chat!
 */
export class LobbyRoom extends Room {
  onCreate() {
    this.authService = new AuthService();
    this.chatRepo = new ChatRepository();
    this.maxClients = 100;

    this.onMessage('list_rooms', async (client) => {
      client.send('rooms_list', await this._fetchPublicRooms());
    });

    this.onMessage('lookup_room', async (client, payload) => {
      const code = String(payload?.code || '').trim().toUpperCase();
      const rooms = await matchMaker.query({ name: 'battle' });
      const found = rooms.find((r) => String(r.metadata?.code || '').toUpperCase() === code);
      if (!found) {
        client.send('lookup_result', { error: `Không tìm thấy phòng có ID "${code}"` });
        return;
      }
      client.send('lookup_result', {
        roomId: found.roomId,
        code: found.metadata.code,
        name: found.metadata.name,
        hasPin: Boolean(found.metadata.hasPin),
      });
    });

    this.onMessage('chat', (client, payload) => {
      const u = client.auth;
      const rk = getRankInfo(u?.exp || 0);
      const saved = this.chatRepo.add({
        channel: 'GLOBAL',
        userId: u && !u.isGuest ? u.uid : null,
        senderName: u?.displayName || 'Đặc Nhiệm',
        rankShort: rk.current.short,
        message: payload?.message || '',
      });
      if (saved) this.broadcast('chat', saved);
    });

    this.setSimulationInterval(async () => {
      if (this.clients.length > 0) {
        this.broadcast('rooms_list', await this._fetchPublicRooms());
      }
    }, 4000);
  }

  onAuth(_client, options) {
    const user = this.authService.verifyAccessToken(options?.accessToken);
    if (!user) return { uid: 'guest', displayName: 'Khách', isGuest: true, exp: 0 };
    return user;
  }

  async onJoin(client) {
    client.send('rooms_list', await this._fetchPublicRooms());
    client.send('chat_history', this.chatRepo.list('GLOBAL', 35));
  }

  async _fetchPublicRooms() {
    const rooms = await matchMaker.query({ name: 'battle' });
    return rooms
      .filter((r) => !r.metadata?.isPrivate)
      .map((r) => ({
        roomId: r.roomId,
        code: r.metadata?.code || 'TK0000',
        name: r.metadata?.name || 'Phòng Tác Chiến',
        hostName: r.metadata?.hostName || 'Đặc Nhiệm',
        mode: r.metadata?.mode || 'tdm',
        mapId: r.metadata?.mapId || 'warehouse',
        weather: r.metadata?.weather || 'day',
        fillBots: Boolean(r.metadata?.fillBots),
        players: r.clients,
        maxPlayers: r.maxClients,
        phase: r.metadata?.phase || 'waiting',
      }));
  }
}

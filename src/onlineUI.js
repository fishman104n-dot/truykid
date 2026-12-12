import { apiClient } from './apiClient.js';
import { getRankInfo } from './progression.js';

const MODE_LABELS = {
  tdm: 'Đấu Đội 5v5',
  c4: 'Đặt Bom C4',
  gungame: 'Đua Súng 7 Cấp',
  zombie: 'Zombie Sinh Tử',
  ffa: 'Đấu Đơn Tự Do',
};
const MAP_LABELS = {
  warehouse: 'Kho Hàng Cũ',
  industrial: 'Khu Công Nghiệp 3D',
  biolab: 'Phòng Thí Nghiệm',
  desert: 'Bão Sa Mạc',
};

/**
 * Controls Cloud SQLite Auth Modal, Global Leaderboard Tab,
 * Online Room Browser (Create Public/Private PIN + Join by Room ID),
 * and Pre-Match 2-Team Room Lobby (Vanguard vs Phantom).
 */
export class OnlineUIController {
  constructor(game) {
    this.game = game;
    this.authMode = 'login';
    this.lbSort = 'kills';
    this.chatPollTimer = null;
    this._bindEvents();
    this._checkUrlInvite();
  }

  _bindEvents() {
    // Auth modal
    const authModal = document.getElementById('auth-modal');
    document.getElementById('btn-open-auth')?.addEventListener('click', () => {
      this._syncAuthModalUI();
      authModal?.classList.remove('hidden');
    });
    document.getElementById('btn-close-auth')?.addEventListener('click', () => authModal?.classList.add('hidden'));
    document.getElementById('auth-tab-login')?.addEventListener('click', () => this._setAuthTab('login'));
    document.getElementById('auth-tab-register')?.addEventListener('click', () => this._setAuthTab('register'));
    document.getElementById('btn-auth-submit')?.addEventListener('click', () => this._submitAuth());
    document.getElementById('btn-auth-logout')?.addEventListener('click', () => {
      apiClient.logout();
      this.game.cloudUser = null;
      this.syncAccountBadge();
      authModal?.classList.add('hidden');
    });

    // Leaderboard tab controls
    document.querySelectorAll('#lb-sort-btns button').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#lb-sort-btns button').forEach((b) => b.classList.toggle('active', b === btn));
        this.lbSort = btn.getAttribute('data-sort') || 'kills';
        this.refreshLeaderboard();
      });
    });
    document.getElementById('btn-refresh-lb')?.addEventListener('click', () => this.refreshLeaderboard());
    document.querySelector('#lobby-right-tabs [data-tab="leaderboard"]')?.addEventListener('click', () => {
      this.refreshLeaderboard();
    });

    // Online Room Browser modal
    const browserModal = document.getElementById('online-browser-modal');
    document.getElementById('btn-open-online')?.addEventListener('click', () => this.openBrowser());
    document.getElementById('btn-close-browser')?.addEventListener('click', () => {
      browserModal?.classList.add('hidden');
      this._stopChatPoll();
    });
    document.getElementById('btn-refresh-rooms')?.addEventListener('click', () => this.refreshRooms());
    document.getElementById('btn-toggle-create')?.addEventListener('click', () => {
      document.getElementById('create-room-panel')?.classList.toggle('hidden');
    });
    document.getElementById('btn-cancel-create-room')?.addEventListener('click', () => {
      document.getElementById('create-room-panel')?.classList.add('hidden');
    });
    document.getElementById('cr-private')?.addEventListener('change', (e) => {
      document.getElementById('cr-pin')?.classList.toggle('hidden', !e.target.checked);
    });
    document.getElementById('btn-confirm-create-room')?.addEventListener('click', () => this._handleCreateRoom());
    document.getElementById('btn-join-by-id')?.addEventListener('click', () => this._handleJoinById());
    document.getElementById('join-room-id')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this._handleJoinById();
    });

    // Global chat
    document.getElementById('btn-send-global-chat')?.addEventListener('click', () => this._sendGlobalChat());
    document.getElementById('global-chat-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this._sendGlobalChat();
    });

    // Pre-Match 2-Team Room controls
    document.getElementById('btn-copy-room-id')?.addEventListener('click', () => {
      const code = this.game.net.roomState?.code;
      if (code) {
        navigator.clipboard?.writeText(code).catch(() => {});
        this._flashBtn('btn-copy-room-id', `✅ Đã copy: ${code}`);
      }
    });
    document.getElementById('btn-copy-room-link')?.addEventListener('click', () => {
      const code = this.game.net.roomState?.code;
      if (code) {
        const link = `${window.location.origin}${window.location.pathname}?room=${code}`;
        navigator.clipboard?.writeText(link).catch(() => {});
        this._flashBtn('btn-copy-room-link', '✅ Đã copy Link!');
      }
    });
    document.getElementById('btn-leave-room')?.addEventListener('click', async () => {
      await this.game.net.leaveRoom();
      document.getElementById('online-room-modal')?.classList.add('hidden');
      this.openBrowser();
    });
    document.getElementById('btn-room-switch-team')?.addEventListener('click', () => this.game.net.switchTeam());
    document.getElementById('btn-room-balance')?.addEventListener('click', () => this.game.net.hostAutoBalance());
    document.getElementById('btn-lock-blue')?.addEventListener('click', () => this.game.net.hostToggleLockSlot('blue'));
    document.getElementById('btn-lock-red')?.addEventListener('click', () => this.game.net.hostToggleLockSlot('red'));
    document.getElementById('btn-room-start-ready')?.addEventListener('click', () => {
      if (this.game.net.isHost) this.game.net.hostStartMatch();
      else this.game.net.toggleReady();
    });

    // Host room setting selects
    const syncHostSetting = () => {
      if (!this.game.net.isHost) return;
      this.game.net.hostUpdateSettings({
        mode: document.getElementById('rm-mode')?.value || 'tdm',
        mapId: document.getElementById('rm-map')?.value || 'warehouse',
        weather: document.getElementById('rm-weather')?.value || 'auto',
        fillBots: Boolean(document.getElementById('rm-fill-bots')?.checked),
      });
    };
    ['rm-mode', 'rm-map', 'rm-weather', 'rm-fill-bots'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', syncHostSetting);
    });

    // In-room quick character/weapon switch
    document.getElementById('rm-my-char')?.addEventListener('change', (e) => {
      this.game.selectedCharacter = e.target.value;
      this.game.net.updateLoadout(this.game.selectedCharacter, this.game.selectedPrimary);
    });
    document.getElementById('rm-my-weapon')?.addEventListener('change', (e) => {
      this.game.selectedPrimary = e.target.value;
      this.game.net.updateLoadout(this.game.selectedCharacter, this.game.selectedPrimary);
    });

    // Room chat
    document.getElementById('btn-send-room-chat')?.addEventListener('click', () => this._sendRoomChat());
    document.getElementById('room-chat-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this._sendRoomChat();
    });
  }

  _flashBtn(id, tempText) {
    const el = document.getElementById(id);
    if (!el) return;
    const orig = el.textContent;
    el.textContent = tempText;
    setTimeout(() => { el.textContent = orig; }, 1600);
  }

  _checkUrlInvite() {
    try {
      const params = new URLSearchParams(window.location.search);
      const roomCode = params.get('room');
      if (roomCode) {
        const input = document.getElementById('join-room-id');
        if (input) input.value = roomCode.trim().toUpperCase();
        setTimeout(() => this.openBrowser(), 500);
      }
    } catch {}
  }

  _setAuthTab(mode) {
    this.authMode = mode;
    document.getElementById('auth-tab-login')?.classList.toggle('active', mode === 'login');
    document.getElementById('auth-tab-register')?.classList.toggle('active', mode === 'register');
    document.getElementById('auth-displayname')?.classList.toggle('hidden', mode !== 'register');
    const btn = document.getElementById('btn-auth-submit');
    if (btn) btn.textContent = mode === 'register' ? 'TẠO TÀI KHOẢN & ĐỒNG BỘ' : 'ĐĂNG NHẬP';
    document.getElementById('auth-error')?.classList.add('hidden');
  }

  _syncAuthModalUI() {
    const loggedIn = Boolean(this.game.cloudUser);
    document.getElementById('btn-auth-logout')?.classList.toggle('hidden', !loggedIn);
    document.getElementById('auth-error')?.classList.add('hidden');
  }

  syncAccountBadge() {
    const btn = document.getElementById('btn-open-auth');
    if (!btn) return;
    if (this.game.cloudUser) {
      btn.textContent = `🟢 ${this.game.cloudUser.displayName}`;
      btn.classList.add('active');
    } else {
      btn.textContent = '👤 Tài khoản: Khách';
      btn.classList.remove('active');
    }
  }

  async _submitAuth() {
    const errEl = document.getElementById('auth-error');
    const username = document.getElementById('auth-username')?.value || '';
    const password = document.getElementById('auth-password')?.value || '';
    const displayName = document.getElementById('auth-displayname')?.value || '';
    errEl?.classList.add('hidden');
    try {
      let user;
      if (this.authMode === 'register') {
        user = await apiClient.register({
          username,
          password,
          displayName,
          localGp: this.game.career.gp,
          localExp: this.game.career.exp,
        });
      } else {
        user = await apiClient.login({ username, password });
      }
      this.game.applyCloudUser(user);
      this.syncAccountBadge();
      document.getElementById('auth-modal')?.classList.add('hidden');
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || 'Đăng nhập thất bại';
        errEl.classList.remove('hidden');
      }
    }
  }

  async refreshLeaderboard() {
    const listEl = document.getElementById('lb-list');
    if (!listEl) return;
    listEl.textContent = 'Đang tải từ SQLite...';
    try {
      const { players } = await apiClient.getLeaderboard(this.lbSort);
      if (!players || !players.length) {
        listEl.innerHTML = '<div style="padding:12px;color:#94a3b8;">Chưa có chiến binh nào đăng ký. Hãy đăng nhập để ghi danh đầu tiên!</div>';
        return;
      }
      listEl.innerHTML = players
        .map((p, idx) => {
          const rk = getRankInfo(p.exp || 0);
          const statVal =
            this.lbSort === 'exp'
              ? `${p.exp} EXP`
              : this.lbSort === 'wins'
                ? `${p.wins} Thắng`
                : this.lbSort === 'headshots'
                  ? `${p.headshots} HS`
                  : `${p.kills} Hạ gục`;
          return `
            <div class="lb-row">
              <div class="lb-rank">#${idx + 1}</div>
              <div>
                <div class="lb-name">${this._esc(p.displayName)}</div>
                <div class="lb-sub">${rk.current.name} • ${p.matches} trận • ${p.gp.toLocaleString()} GP</div>
              </div>
              <div class="lb-val">${statVal}</div>
            </div>`;
        })
        .join('');
    } catch {
      listEl.textContent = 'Không thể kết nối máy chủ SQLite.';
    }
  }

  openBrowser() {
    document.getElementById('online-browser-modal')?.classList.remove('hidden');
    document.getElementById('browser-status-msg')?.classList.add('hidden');
    this.refreshRooms();
    this._refreshGlobalChat();
    this._stopChatPoll();
    this.chatPollTimer = setInterval(() => {
      if (!document.getElementById('online-browser-modal')?.classList.contains('hidden')) {
        this._refreshGlobalChat();
      }
    }, 5000);
  }

  _stopChatPoll() {
    if (this.chatPollTimer) {
      clearInterval(this.chatPollTimer);
      this.chatPollTimer = null;
    }
  }

  _showBrowserError(msg) {
    const el = document.getElementById('browser-status-msg');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  async refreshRooms() {
    const listEl = document.getElementById('online-room-list');
    if (!listEl) return;
    try {
      const { rooms } = await apiClient.listRooms();
      if (!rooms || !rooms.length) {
        listEl.innerHTML = '<div style="padding:14px;">Chưa có phòng công khai nào đang mở. Bấm <b>➕ TẠO PHÒNG</b> để tạo phòng mới & lấy ID mời bạn bè!</div>';
        return;
      }
      listEl.innerHTML = rooms
        .map(
          (r) => `
          <div class="room-row">
            <div>
              <div class="room-row-title">[${this._esc(r.code)}] ${this._esc(r.name)}</div>
              <div class="room-row-meta">👑 ${this._esc(r.hostName)} • ${MODE_LABELS[r.mode] || r.mode} • ${MAP_LABELS[r.mapId] || r.mapId} • ${r.playerCount}/${r.maxPlayers} người • ${r.status === 'playing' ? '🔥 Đang đấu' : '⏳ Chờ'}</div>
            </div>
            <button class="btn-online-hero btn-compact" data-join-code="${this._esc(r.code)}">Vào phòng</button>
          </div>`
        )
        .join('');
      listEl.querySelectorAll('[data-join-code]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const input = document.getElementById('join-room-id');
          if (input) input.value = btn.getAttribute('data-join-code');
          this._handleJoinById();
        });
      });
    } catch {
      listEl.textContent = 'Không thể tải danh sách phòng.';
    }
  }

  _getLocalProfile() {
    const rk = getRankInfo(this.game.career.exp || 0);
    return {
      userId: this.game.cloudUser?.id || null,
      name: this.game.cloudUser?.displayName || `Khách_${Math.floor(100 + Math.random() * 899)}`,
      rankShort: rk.current.short,
      charId: this.game.selectedCharacter,
      weaponId: this.game.selectedPrimary,
    };
  }

  async _handleCreateRoom() {
    const btn = document.getElementById('btn-confirm-create-room');
    if (btn) btn.disabled = true;
    document.getElementById('browser-status-msg')?.classList.add('hidden');
    try {
      const opts = {
        name: document.getElementById('cr-name')?.value?.trim() || 'Phòng Truy Kích Online',
        mode: document.getElementById('cr-mode')?.value || 'tdm',
        mapId: document.getElementById('cr-map')?.value || 'warehouse',
        weather: document.getElementById('cr-weather')?.value || 'auto',
        maxPlayers: Number(document.getElementById('cr-size')?.value || 10),
        isPrivate: Boolean(document.getElementById('cr-private')?.checked),
        pinCode: document.getElementById('cr-pin')?.value?.trim() || '',
        fillBots: Boolean(document.getElementById('cr-fill-bots')?.checked),
      };
      await this.game.net.createRoom(opts, this._getLocalProfile());
      document.getElementById('online-browser-modal')?.classList.add('hidden');
      document.getElementById('create-room-panel')?.classList.add('hidden');
      document.getElementById('online-room-modal')?.classList.remove('hidden');
      document.getElementById('room-chat-log').innerHTML = '';
      this._stopChatPoll();
    } catch (err) {
      this._showBrowserError(err.message || 'Không thể tạo phòng');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async _handleJoinById() {
    let raw = (document.getElementById('join-room-id')?.value || '').trim();
    const urlMatch = raw.match(/[?&]room=([A-Za-z0-9]+)/i);
    if (urlMatch) raw = urlMatch[1];
    const code = raw.toUpperCase();
    const pin = (document.getElementById('join-room-pin')?.value || '').trim();
    if (!code) {
      this._showBrowserError('Vui lòng nhập ID phòng (VD: TK4829)!');
      return;
    }
    const btn = document.getElementById('btn-join-by-id');
    if (btn) btn.disabled = true;
    document.getElementById('browser-status-msg')?.classList.add('hidden');
    try {
      await this.game.net.joinRoomByCode(code, pin, this._getLocalProfile());
      document.getElementById('online-browser-modal')?.classList.add('hidden');
      document.getElementById('online-room-modal')?.classList.remove('hidden');
      document.getElementById('room-chat-log').innerHTML = '';
      this._stopChatPoll();
    } catch (err) {
      this._showBrowserError(err.message || 'Không thể vào phòng');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  renderRoomState(state) {
    if (!state) return;
    const isHost = this.game.net.isHost;
    const myPeerId = this.game.net.myPeerId;

    document.getElementById('room-display-name').textContent = state.name || 'PHÒNG ĐẤU ONLINE';
    document.getElementById('room-code-badge').textContent = `ID: ${state.code}`;
    document.getElementById('room-privacy-badge').textContent = state.isPrivate
      ? (state.hasPin ? '🔒 RIÊNG TƯ (PIN)' : '🔒 RIÊNG TƯ')
      : '🌐 CÔNG KHAI';
    document.getElementById('room-meta-line').textContent =
      `${MODE_LABELS[state.mode] || state.mode} • ${MAP_LABELS[state.mapId] || state.mapId} • Bot lấp chỗ: ${state.fillBots ? 'BẬT' : 'TẮT'} • ${state.players.length}/${state.maxPlayers} người`;

    // Host controls visibility & sync
    const hostBar = document.getElementById('room-host-controls');
    if (hostBar) {
      hostBar.querySelectorAll('select, input, button').forEach((el) => {
        el.disabled = !isHost;
      });
    }
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
    setVal('rm-mode', state.mode);
    setVal('rm-map', state.mapId);
    setVal('rm-weather', state.weather);
    const fbEl = document.getElementById('rm-fill-bots');
    if (fbEl) fbEl.checked = Boolean(state.fillBots);
    setVal('rm-my-char', this.game.selectedCharacter);
    setVal('rm-my-weapon', this.game.selectedPrimary);

    document.getElementById('btn-lock-blue')?.classList.toggle('hidden', !isHost);
    document.getElementById('btn-lock-red')?.classList.toggle('hidden', !isHost);

    // Render 5 slots for Blue (Vanguard) & 5 slots for Red (Phantom)
    const renderTeam = (team, elId) => {
      const container = document.getElementById(elId);
      if (!container) return;
      const teamPlayers = state.players.filter((p) => p.team === team);
      const locked = state.lockedSlots?.[team] || 0;
      const openCap = 5 - locked;
      let html = '';
      for (let i = 0; i < 5; i++) {
        if (i < teamPlayers.length) {
          const p = teamPlayers[i];
          const isMe = p.peerId === myPeerId;
          html += `
            <div class="team-slot ${isMe ? 'slot-me' : ''}">
              <div>
                <div class="slot-player-name">${p.isHost ? '👑 ' : ''}[${this._esc(p.rankShort)}] ${this._esc(p.name)} ${isMe ? '(BẠN)' : ''}</div>
                <div class="slot-player-sub">Nhân vật: ${this._esc(p.charId)} • Súng: ${this._esc(p.weaponId.toUpperCase())}</div>
              </div>
              <div class="slot-badges">
                <span class="${p.ready || p.isHost ? 'ready-tag' : 'wait-tag'}">${p.isHost ? 'CHỦ PHÒNG' : p.ready ? '✅ SẴN SÀNG' : '⏳ CHỜ'}</span>
                ${isHost && !isMe ? `<button class="slot-lock-btn" data-kick="${this._esc(p.peerId)}">👢</button>` : ''}
              </div>
            </div>`;
        } else if (i < openCap) {
          html += `
            <div class="team-slot slot-bot">
              <div class="slot-player-sub">${state.fillBots ? '🤖 Bot AI (tự điền khi vào trận)' : '⭕ Ô trống — Chờ bạn bè vào'}</div>
              <span class="wait-tag">MỞ</span>
            </div>`;
        } else {
          html += `
            <div class="team-slot slot-locked">
              <div class="slot-player-sub">🔒 Slot đã khóa</div>
              <span class="wait-tag">KHÓA</span>
            </div>`;
        }
      }
      container.innerHTML = html;
      container.querySelectorAll('[data-kick]').forEach((btn) => {
        btn.addEventListener('click', () => this.game.net.hostKickPlayer(btn.getAttribute('data-kick')));
      });
    };

    renderTeam('blue', 'room-blue-slots');
    renderTeam('red', 'room-red-slots');

    const startBtn = document.getElementById('btn-room-start-ready');
    if (startBtn) {
      if (isHost) {
        startBtn.textContent = '⚡ BẮT ĐẦU TRẬN ĐẤU';
      } else {
        const me = state.players.find((p) => p.peerId === myPeerId);
        startBtn.textContent = me?.ready ? '⏳ HỦY SẴN SÀNG' : '✅ SẴN SÀNG';
      }
    }
  }

  showCountdown(seconds) {
    const el = document.getElementById('room-countdown-banner');
    if (!el) return;
    if (seconds > 0) {
      el.textContent = `🚀 TRẬN ĐẤU BẮT ĐẦU SAU ${seconds}...`;
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  }

  appendRoomChat(msg) {
    const log = document.getElementById('room-chat-log');
    if (!log) return;
    const div = document.createElement('div');
    div.className = `chat-msg ${msg.team === 'red' ? 'team-red' : ''}`;
    div.innerHTML = `<b>[${this._esc(msg.rankShort || 'BN')}] ${this._esc(msg.sender)}:</b> ${this._esc(msg.message)}`;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
  }

  async _refreshGlobalChat() {
    const log = document.getElementById('global-chat-log');
    if (!log) return;
    try {
      const { messages } = await apiClient.getChat('GLOBAL');
      log.innerHTML = (messages || [])
        .map((m) => `<div class="chat-msg"><b>[${this._esc(m.rankShort)}] ${this._esc(m.sender)}:</b> ${this._esc(m.message)}</div>`)
        .join('');
      log.scrollTop = log.scrollHeight;
    } catch {}
  }

  async _sendGlobalChat() {
    const input = document.getElementById('global-chat-input');
    const text = input?.value?.trim();
    if (!text) return;
    input.value = '';
    const p = this._getLocalProfile();
    await apiClient.sendChat({ roomCode: 'GLOBAL', sender: p.name, rankShort: p.rankShort, message: text }).catch(() => {});
    this._refreshGlobalChat();
  }

  _sendRoomChat() {
    const input = document.getElementById('room-chat-input');
    const text = input?.value?.trim();
    if (!text) return;
    input.value = '';
    this.game.net.sendRoomChat(text);
  }

  _esc(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
}

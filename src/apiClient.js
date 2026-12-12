const TOKEN_KEY = 'truykich_auth_token_v1';

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage quota errors
  }
}

async function apiFetch(url, opts = {}) {
  const token = getStoredToken();
  const headers = { ...(opts.headers || {}) };
  if (opts.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const resp = await fetch(url, { ...opts, headers });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(data.error || `HTTP ${resp.status}`);
    err.status = resp.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const apiClient = {
  async me() {
    if (!getStoredToken()) return null;
    try {
      const res = await apiFetch('/api/auth', { method: 'GET' });
      return res.user || null;
    } catch {
      setStoredToken('');
      return null;
    }
  },

  async register({ username, password, displayName, localGp, localExp }) {
    const res = await apiFetch('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ action: 'register', username, password, displayName, localGp, localExp }),
    });
    if (res.token) setStoredToken(res.token);
    return res.user;
  },

  async login({ username, password }) {
    const res = await apiFetch('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ action: 'login', username, password }),
    });
    if (res.token) setStoredToken(res.token);
    return res.user;
  },

  logout() {
    setStoredToken('');
  },

  async buyItem(itemId) {
    const res = await apiFetch('/api/profile', {
      method: 'POST',
      body: JSON.stringify({ action: 'buy', itemId }),
    });
    return res.user;
  },

  async saveLoadout(selectedChar, selectedWeapon) {
    if (!getStoredToken()) return;
    await apiFetch('/api/profile', {
      method: 'POST',
      body: JSON.stringify({ action: 'loadout', selectedChar, selectedWeapon }),
    }).catch(() => {});
  },

  async getLeaderboard(sort = 'kills') {
    return apiFetch(`/api/leaderboard?sort=${encodeURIComponent(sort)}`);
  },

  async listRooms() {
    return apiFetch('/api/rooms');
  },

  async lookupRoom(code, pin = '') {
    const q = new URLSearchParams({ code: String(code || '').trim().toUpperCase() });
    if (pin) q.set('pin', pin);
    return apiFetch(`/api/rooms?${q.toString()}`);
  },

  async createRoom(payload) {
    return apiFetch('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateRoom(payload) {
    return apiFetch('/api/rooms', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }).catch(() => {});
  },

  async deleteRoom(code) {
    if (!code) return;
    await apiFetch(`/api/rooms?code=${encodeURIComponent(code)}`, { method: 'DELETE' }).catch(() => {});
  },

  async getChat(roomCode = 'GLOBAL') {
    return apiFetch(`/api/chat?room=${encodeURIComponent(roomCode)}`);
  },

  async sendChat({ roomCode = 'GLOBAL', sender, rankShort, message }) {
    return apiFetch('/api/chat', {
      method: 'POST',
      body: JSON.stringify({ roomCode, sender, rankShort, message }),
    });
  },

  async reportMatch(payload) {
    return apiFetch('/api/match', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).catch(() => null);
  },
};

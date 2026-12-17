const ACCESS_KEY = 'tk_v2_access_token';

class ApiClientService {
  constructor() {
    this.accessToken = this._loadToken();
  }

  _loadToken() {
    try { return sessionStorage.getItem(ACCESS_KEY) || localStorage.getItem(ACCESS_KEY) || ''; } catch { return ''; }
  }

  setAccessToken(token) {
    this.accessToken = token || '';
    try {
      if (token) {
        sessionStorage.setItem(ACCESS_KEY, token);
        localStorage.setItem(ACCESS_KEY, token);
      } else {
        sessionStorage.removeItem(ACCESS_KEY);
        localStorage.removeItem(ACCESS_KEY);
      }
    } catch {}
  }

  async _fetch(url, opts = {}, retryRefresh = true) {
    const headers = { ...(opts.headers || {}) };
    if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    if (this.accessToken) headers.Authorization = `Bearer ${this.accessToken}`;

    const resp = await fetch(url, { ...opts, headers, credentials: 'include' });
    if (resp.status === 401 && retryRefresh && !url.includes('/api/auth/')) {
      const ok = await this.tryRefresh();
      if (ok) return this._fetch(url, opts, false);
    }
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const err = new Error(data.error || `HTTP ${resp.status}`);
      err.status = resp.status;
      throw err;
    }
    return data;
  }

  async tryRefresh() {
    try {
      const resp = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
      if (!resp.ok) return false;
      const data = await resp.json();
      if (data.accessToken) {
        this.setAccessToken(data.accessToken);
        return data.user || true;
      }
      return false;
    } catch {
      return false;
    }
  }

  async bootstrapSession() {
    if (this.accessToken) {
      try {
        const res = await this._fetch('/api/auth/me', { method: 'GET' }, false);
        if (res.user) return res.user;
      } catch {
        // Fallback to HttpOnly refresh cookie
      }
    }
    const refreshed = await this.tryRefresh();
    if (refreshed && typeof refreshed === 'object') return refreshed;
    this.setAccessToken('');
    return null;
  }

  async register({ username, password, displayName }) {
    const res = await this._fetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password, displayName }),
    }, false);
    this.setAccessToken(res.accessToken);
    return res.user;
  }

  async login({ username, password }) {
    const res = await this._fetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }, false);
    this.setAccessToken(res.accessToken);
    return res.user;
  }

  async loginGuest(displayName = '') {
    const res = await this._fetch('/api/auth/guest', {
      method: 'POST',
      body: JSON.stringify({ displayName }),
    }, false);
    this.setAccessToken(res.accessToken);
    return res.user;
  }

  async logout() {
    await this._fetch('/api/auth/logout', { method: 'POST' }, false).catch(() => {});
    this.setAccessToken('');
  }

  async buyItem(itemId) {
    const res = await this._fetch('/api/profile/buy', { method: 'POST', body: JSON.stringify({ itemId }) });
    return res.user;
  }

  async saveLoadout(charId, primaryWeapon) {
    await this._fetch('/api/profile/loadout', { method: 'POST', body: JSON.stringify({ charId, primaryWeapon }) }).catch(() => {});
  }

  async getLeaderboard(sort = 'kills') {
    return this._fetch(`/api/leaderboard?sort=${encodeURIComponent(sort)}`);
  }

  async reportOfflineMatch(payload) {
    return this._fetch('/api/match/offline', { method: 'POST', body: JSON.stringify(payload) }).catch(() => null);
  }
}

export const apiClient = new ApiClientService();

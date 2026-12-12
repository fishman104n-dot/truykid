// Realistic Sample-Based + Procedural Web Audio Engine for Truy Kich FPS
const REAL_SFX_URLS = {
  ak47: '/audio/sfx/ak47_shot.ogg',
  ar15: '/audio/sfx/mp5_shot.ogg',
  m4a1: '/audio/sfx/ak47_silenced.ogg',
  awm: '/audio/sfx/awp_shot.ogg',
  gatling: '/audio/sfx/tommy_shot.ogg',
  deagle: '/audio/sfx/deagle_shot.ogg',
  explosion: '/audio/sfx/explosion.ogg',
  flashbang: '/audio/sfx/flashbang_boom.ogg',
  smoke: '/audio/sfx/smoke_hiss.ogg',
  grenade_throw: '/audio/sfx/grenade_throw.ogg',
  reload_rifle: '/audio/sfx/ak47_reload.ogg',
  reload_sniper: '/audio/sfx/awp_reload.ogg',
  reload_pistol: '/audio/sfx/deagle_reload.ogg',
  empty: '/audio/sfx/ak47_click.ogg',
  step_concrete: '/audio/sfx/step_concrete.wav',
  step_wood: '/audio/sfx/step_wood.wav',
  impact_metal: '/audio/sfx/impact_metal.wav',
  impact_wood: '/audio/sfx/impact_wood.ogg',
  shell_clink: '/audio/sfx/shell_clink.ogg',
};

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.volume = 0.78;
    this.sfxVolume = 1.0;
    this.bgmVolume = 0.65;
    this.radioEnabled = true;
    this.noiseBuffer = null;
    this.sfxBuffers = new Map();
    this._sfxLoadingStarted = false;

    // Lobby Background Music (HTML5 Audio looping MP3)
    this.lobbyBgm = null;
    this.lobbyBgmEnabled = this._loadBgmEnabled();
    this.lobbyBgmShouldPlay = false;
    this.lobbyBgmAwaitingUnlock = false;
    this._bgmStateListeners = [];

    // Player Eliminated / Death Custom Sound Effect (MP3)
    this.deathAudio = null;
    this._preferredVoice = null;
    this._initVoices();
  }

  _initVoices() {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const pick = () => {
      try {
        const voices = window.speechSynthesis.getVoices() || [];
        this._preferredVoice =
          voices.find((v) => /en[-_]US/i.test(v.lang) && /Google|David|Guy|Mark|Aria|Zira/i.test(v.name)) ||
          voices.find((v) => /^en/i.test(v.lang)) ||
          voices[0] ||
          null;
      } catch {
        // ignore speechSynthesis errors
      }
    };
    pick();
    try {
      window.speechSynthesis.onvoiceschanged = pick;
    } catch {
      // ignore
    }
  }

  _announceVoice(text, pitch = 0.92, rate = 1.18) {
    if (!this.radioEnabled || typeof window === 'undefined' || !window.speechSynthesis || this.volume <= 0.02) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      if (this._preferredVoice) u.voice = this._preferredVoice;
      u.lang = 'en-US';
      u.pitch = pitch;
      u.rate = rate;
      u.volume = Math.max(0.15, Math.min(1, this.volume * this.sfxVolume));
      window.speechSynthesis.speak(u);
    } catch {
      // ignore if speech synthesis is unavailable
    }
  }

  playRadio(key) {
    if (!this.radioEnabled) return;
    const phrases = {
      fire_in_hole: ['Fire in the hole!', 0.96, 1.2],
      bomb_planted: ['The bomb has been planted!', 0.88, 1.08],
      bomb_defused: ['The bomb has been defused!', 0.95, 1.1],
      ct_win: ['Vanguard wins!', 0.94, 1.08],
      t_win: ['Phantom wins!', 0.86, 1.08],
      round_start: ['Go! Go! Go!', 1.02, 1.24],
      wallbang: ['Wallbang!', 1.04, 1.18],
      switch_sides: ['Switching sides!', 0.92, 1.06],
    };
    const p = phrases[key];
    if (p) {
      // Short tactical radio squelch beep before voice!
      if (this.ctx) {
        this._tone('square', 1480, 1480, 0.035, 0.07);
        this._noise(0.04, 'bandpass', 2400, 3.0, 0.06);
      }
      this._announceVoice(p[0], p[1], p[2]);
    }
  }

  onBgmStateChange(cb) {
    this._bgmStateListeners.push(cb);
  }

  _emitBgmState() {
    const state = this.getLobbyMusicState();
    for (const cb of this._bgmStateListeners) cb(state);
  }

  getLobbyMusicState() {
    if (!this.lobbyBgmEnabled) return 'off';
    const a = this.lobbyBgm;
    if (a && !a.paused && !a.muted) return 'playing';
    if (this.lobbyBgmAwaitingUnlock) return 'blocked';
    return 'on';
  }

  _ensureDeathAudio() {
    if (!this.deathAudio) {
      const a = new Audio('/audio/death_sfx.mp3');
      a.preload = 'auto';
      a.volume = Math.max(0, Math.min(1, this.volume * 0.95));
      this.deathAudio = a;
    }
    return this.deathAudio;
  }

  stopDeathSound() {
    if (this.deathAudio && !this.deathAudio.paused) {
      this.deathAudio.pause();
      this.deathAudio.currentTime = 0;
    }
  }

  _loadBgmEnabled() {
    try {
      return localStorage.getItem('truykich_lobby_bgm_v1') !== 'off';
    } catch {
      return true;
    }
  }

  _ensureLobbyBgm() {
    if (!this.lobbyBgm) {
      const domEl = typeof document !== 'undefined' ? document.getElementById('lobby-bgm-audio') : null;
      const a = domEl || new Audio('/audio/lobby_bgm.mp3');
      a.loop = true;
      a.preload = 'auto';
      a.volume = Math.max(0, Math.min(1, this.volume * 0.62));
      a.addEventListener('playing', () => {
        if (!a.muted) {
          this.lobbyBgmAwaitingUnlock = false;
          this._emitBgmState();
        }
      });
      a.addEventListener('pause', () => {
        this._emitBgmState();
      });
      a.addEventListener('canplaythrough', () => {
        if (this.lobbyBgmShouldPlay && this.lobbyBgmEnabled && (a.paused || a.muted)) {
          this.playLobbyMusic();
        }
      });
      this.lobbyBgm = a;
    }
    return this.lobbyBgm;
  }

  playLobbyMusic() {
    this.lobbyBgmShouldPlay = true;
    if (!this.lobbyBgmEnabled) {
      this._emitBgmState();
      return;
    }
    const a = this._ensureLobbyBgm();
    a.volume = Math.max(0, Math.min(1, this.volume * 0.62));
    a.muted = false;

    if (!a.paused) {
      this.lobbyBgmAwaitingUnlock = false;
      this._emitBgmState();
      return;
    }

    const p = a.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        this.lobbyBgmAwaitingUnlock = false;
        this._emitBgmState();
      }).catch(() => {
        // Browser autoplay policy blocked unmuted playback before first interaction:
        // keep muted stream warm so it unmutes instantaneously on the very first click/key!
        this.lobbyBgmAwaitingUnlock = true;
        a.muted = true;
        const pm = a.play();
        if (pm && typeof pm.catch === 'function') pm.catch(() => {});
        this._emitBgmState();
      });
    } else {
      this.lobbyBgmAwaitingUnlock = false;
      this._emitBgmState();
    }
  }

  tryResumeLobbyMusicOnGesture() {
    if (!this.lobbyBgmShouldPlay || !this.lobbyBgmEnabled) return;
    const a = this._ensureLobbyBgm();
    if (a.paused || a.muted || this.lobbyBgmAwaitingUnlock) {
      this.playLobbyMusic();
    }
  }

  stopLobbyMusic() {
    this.lobbyBgmShouldPlay = false;
    this.lobbyBgmAwaitingUnlock = false;
    if (this.lobbyBgm && !this.lobbyBgm.paused) {
      this.lobbyBgm.pause();
    }
    this._emitBgmState();
  }

  toggleLobbyMusic() {
    const a = this._ensureLobbyBgm();
    // If music is enabled but waiting for browser autoplay unlock, clicking the button UNLOCKS & PLAYS it!
    if (this.lobbyBgmEnabled && (this.lobbyBgmAwaitingUnlock || a.paused || a.muted) && this.lobbyBgmShouldPlay) {
      this.playLobbyMusic();
      return true;
    }

    this.lobbyBgmEnabled = !this.lobbyBgmEnabled;
    try {
      localStorage.setItem('truykich_lobby_bgm_v1', this.lobbyBgmEnabled ? 'on' : 'off');
    } catch {
      // ignore storage errors
    }
    if (this.lobbyBgmEnabled && this.lobbyBgmShouldPlay) {
      this.playLobbyMusic();
    } else {
      this.lobbyBgmAwaitingUnlock = false;
      if (a && !a.paused) a.pause();
      this._emitBgmState();
    }
    return this.lobbyBgmEnabled;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume * this.sfxVolume;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this._createNoiseBuffer(1.5);
      // Synthesized impulse response reverb for realistic warehouse / indoor echo!
      this.reverbGain = this.ctx.createGain();
      this.reverbGain.gain.value = 0.2;
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this._createReverbImpulse(0.95, 2.8);
      this.reverbNode.connect(this.reverbGain);
      this.reverbGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this._sfxLoadingStarted) {
      this._sfxLoadingStarted = true;
      this._preloadRealSfx();
    }
  }

  _preloadRealSfx() {
    if (!this.ctx || typeof fetch === 'undefined') return;
    for (const [key, url] of Object.entries(REAL_SFX_URLS)) {
      fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((arr) => (arr && this.ctx ? this.ctx.decodeAudioData(arr) : null))
        .then((buf) => {
          if (buf) this.sfxBuffers.set(key, buf);
        })
        .catch(() => {
          // Graceful fallback to procedural synth if decode fails
        });
    }
  }

  _createReverbImpulse(duration = 0.9, decay = 2.6) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  updateListener(pos, yaw) {
    if (!this.ctx || !pos) return;
    const l = this.ctx.listener;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(pos.x, t, 0.02);
      l.positionY.setTargetAtTime(pos.y + 1.5, t, 0.02);
      l.positionZ.setTargetAtTime(pos.z, t, 0.02);
      l.forwardX.setTargetAtTime(fx, t, 0.02);
      l.forwardY.setTargetAtTime(0, t, 0.02);
      l.forwardZ.setTargetAtTime(fz, t, 0.02);
      l.upX.setValueAtTime(0, t);
      l.upY.setValueAtTime(1, t);
      l.upZ.setValueAtTime(0, t);
    }
  }

  _playSample(key, gainVal = 0.9, baseRate = 1.0, rateJitter = 0.04, distanceFactor = 1.0, worldPos = null) {
    if (!this.ctx) return false;
    const buf = this.sfxBuffers.get(key);
    if (!buf) return false;

    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.5, baseRate * (1 + (Math.random() - 0.5) * 2 * rateJitter));

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.01, gainVal), t);

    let head = src;
    // Realistic distance lowpass muffling for far-away gunshots & explosions!
    if (distanceFactor < 0.78) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900 + distanceFactor * 4800, t);
      head.connect(lp);
      head = lp;
    }
    // 3D HRTF Spatial Panning when world position is supplied (hear left/right/behind!)
    if (worldPos && this.ctx.createPanner) {
      const panner = this.ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 5;
      panner.maxDistance = 80;
      panner.rolloffFactor = 0.9;
      panner.positionX.setValueAtTime(worldPos.x, t);
      panner.positionY.setValueAtTime(worldPos.y, t);
      panner.positionZ.setValueAtTime(worldPos.z, t);
      head.connect(panner);
      head = panner;
    }
    head.connect(gain);
    gain.connect(this.masterGain);
    if (this.reverbNode && (key === 'ak47' || key === 'ar15' || key === 'awm' || key === 'deagle' || key === 'explosion')) {
      gain.connect(this.reverbNode);
    }
    src.start(t);
    return true;
  }

  playShellDrop() {
    this.init();
    if (this._playSample('shell_clink', 0.14, 1.85, 0.14, 1.0)) return;
    this._tone('triangle', 3400 + Math.random() * 500, 2900, 0.045, 0.06);
    this._tone('sine', 5100 + Math.random() * 700, 4600, 0.035, 0.04, 0.04);
  }

  playSurfaceImpact(surfaceType = 'concrete', worldPos = null) {
    this.init();
    if (surfaceType === 'metal') {
      this._playSample('impact_metal', 0.22, 1.35, 0.12, 0.85, worldPos);
    } else if (surfaceType === 'wood') {
      this._playSample('impact_wood', 0.26, 1.1, 0.12, 0.85, worldPos);
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    this._syncGains();
  }

  applyAudioSettings({ masterVolume, sfxVolume, bgmVolume, radioVoice } = {}) {
    if (typeof masterVolume === 'number') this.volume = Math.max(0, Math.min(1, masterVolume));
    if (typeof sfxVolume === 'number') this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    if (typeof bgmVolume === 'number') this.bgmVolume = Math.max(0, Math.min(1, bgmVolume));
    if (typeof radioVoice === 'boolean') this.radioEnabled = radioVoice;
    this._syncGains();
  }

  _syncGains() {
    if (this.masterGain) {
      this.masterGain.gain.value = this.volume * this.sfxVolume;
    }
    if (this.lobbyBgm) {
      this.lobbyBgm.volume = Math.max(0, Math.min(1, this.volume * this.bgmVolume));
    }
    if (this.deathAudio) {
      this.deathAudio.volume = Math.max(0, Math.min(1, this.volume * this.sfxVolume * 0.95));
    }
  }

  _createNoiseBuffer(seconds) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  _noise(duration, filterType, freq, q, gainStart, gainEnd = 0.001, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, t);
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainStart, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, gainEnd), t + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start(t);
    src.stop(t + duration + 0.02);
  }

  _tone(type, fStart, fEnd, duration, gainStart, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(fStart, t);
    if (fEnd !== fStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), t + duration);
    }
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainStart, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  playShot(weaponId, distanceFactor = 1.0, worldPos = null) {
    this.init();
    const vol = Math.min(1, Math.max(0.05, distanceFactor));
    switch (weaponId) {
      case 'ak47':
        if (this._playSample('ak47', 0.95 * vol, 1.0, 0.045, vol, worldPos)) {
          if (vol > 0.75 && !worldPos) this._tone('sine', 125, 38, 0.09, 0.24 * vol);
          break;
        }
        this._noise(0.14, 'bandpass', 950, 0.9, 0.52 * vol);
        this._noise(0.06, 'highpass', 2400, 0.7, 0.32 * vol);
        this._tone('sawtooth', 165, 42, 0.11, 0.45 * vol);
        break;
      case 'ar15': // Crisp high-velocity 5.56mm Colt AR-15 SP1 crack
        if (this._playSample('ar15', 0.92 * vol, 1.08, 0.04, vol)) {
          if (vol > 0.75) this._tone('sine', 155, 48, 0.07, 0.18 * vol);
          break;
        }
        this._noise(0.11, 'bandpass', 1450, 1.1, 0.48 * vol);
        this._noise(0.055, 'highpass', 3100, 0.85, 0.34 * vol);
        this._tone('sawtooth', 235, 58, 0.085, 0.38 * vol);
        break;
      case 'm4a1': // Real suppressed M4A1-S tactical snap
        if (this._playSample('m4a1', 0.86 * vol, 1.04, 0.035, vol)) break;
        this._noise(0.085, 'bandpass', 1800, 1.4, 0.34 * vol);
        this._tone('triangle', 260, 75, 0.06, 0.25 * vol);
        break;
      case 'awm': // Heavy thunderous real AWP/AWM sniper boom + bolt cycle
        if (this._playSample('awm', 1.05 * vol, 0.96, 0.025, vol)) {
          if (vol > 0.7) {
            this._tone('sine', 105, 28, 0.24, 0.34 * vol);
            this._tone('square', 920, 620, 0.04, 0.09, 0.36);
            this._tone('square', 1140, 820, 0.045, 0.1, 0.50);
          }
          break;
        }
        this._noise(0.36, 'lowpass', 1400, 0.7, 0.78 * vol);
        this._tone('sawtooth', 130, 28, 0.28, 0.65 * vol);
        break;
      case 'gatling': // Heavy rapid rotary cannon fire
        if (this._playSample('gatling', 0.85 * vol, 1.12, 0.055, vol)) {
          if (vol > 0.75) this._tone('sawtooth', 110, 44, 0.055, 0.18 * vol);
          break;
        }
        this._noise(0.08, 'bandpass', 1150, 1.0, 0.36 * vol);
        this._tone('sawtooth', 140, 52, 0.07, 0.32 * vol);
        break;
      case 'deagle': // Heavy real .50 cal Desert Eagle bang!
        if (this._playSample('deagle', 0.98 * vol, 1.0, 0.035, vol)) {
          if (vol > 0.75) this._tone('sine', 140, 40, 0.11, 0.24 * vol);
          break;
        }
        this._noise(0.19, 'bandpass', 1100, 0.8, 0.58 * vol);
        this._tone('triangle', 220, 48, 0.15, 0.5 * vol);
        break;
      case 'katana':
      case 'heroblade':
        this._noise(0.16, 'bandpass', 2600, 2.2, 0.32 * vol);
        this._tone('sine', 780, 240, 0.14, 0.16 * vol);
        break;
      default:
        if (!this._playSample('ak47', 0.75 * vol, 1.04, 0.05, vol)) {
          this._noise(0.12, 'bandpass', 1100, 1.0, 0.4 * vol);
          this._tone('sawtooth', 150, 50, 0.1, 0.3 * vol);
        }
    }
  }

  playHit(isHeadshot = false) {
    this.init();
    if (isHeadshot) {
      // Crisp metallic helmet KENG!
      this._tone('triangle', 1650, 1280, 0.11, 0.36);
      this._tone('sine', 2480, 2100, 0.16, 0.28, 0.01);
      this._noise(0.05, 'highpass', 3200, 1.2, 0.22);
    } else {
      this._tone('triangle', 920, 480, 0.045, 0.22);
    }
  }

  playKill(streak = 1, isHeadshot = false, opts = {}) {
    this.init();
    const {
      isFirstBlood = false,
      isKnife = false,
      isGrenade = false,
      isHero = false,
      isInfect = false,
      isHeroKill = false,
    } = opts;
    const s = Math.min(Math.max(1, streak), 7);

    // 1. Iconic Free Fire Kill Confirm: Punchy sub-bass thump + crystalline metallic "TING-CHING!"
    this._tone('sine', 180, 44, 0.16, 0.44);
    this._tone('triangle', 1560, 2340, 0.09, 0.28);
    this._tone('sine', 3120, 3160, 0.22, 0.22, 0.02);
    this._noise(0.05, 'highpass', 3200, 1.3, 0.24);

    if (isInfect) {
      this._tone('sawtooth', 260, 110, 0.28, 0.28);
      this._tone('triangle', 520, 290, 0.22, 0.2, 0.05);
      this._noise(0.24, 'bandpass', 720, 1.8, 0.24, 0.001, 0.03);
      this._announceVoice('Infected!', 0.78, 1.1);
      return;
    }

    if (isHeadshot) {
      // Iconic Free Fire Red-Skull Headshot "CRACK-KENG-PING!"
      this._tone('triangle', 1980, 1520, 0.14, 0.44);
      this._tone('sine', 2980, 2650, 0.28, 0.36, 0.012);
      this._tone('sine', 4180, 3850, 0.26, 0.22, 0.028);
      this._noise(0.08, 'highpass', 3900, 1.5, 0.32);
    }

    if (isKnife || isHero) {
      this._tone('sine', 1320, 2120, 0.18, 0.24);
      this._tone('triangle', 2640, 2100, 0.26, 0.18, 0.04);
      this._noise(0.11, 'bandpass', 3200, 2.5, 0.22);
    }

    if (isGrenade) {
      this._tone('sawtooth', 120, 36, 0.28, 0.36);
    }

    // 2. Escalating Free Fire Killstreak Musical Stabs (First Blood -> Double -> Triple -> Quadra -> Rampage!)
    const base = 523.25 * Math.pow(1.06, s - 1); // C5 root rising each streak
    let notes;
    if (isHeroKill || s >= 5) {
      // Rampage / Unbelievable epic power drop!
      notes = [base, base * 1.25, base * 1.5, base * 2.0, base * 2.5];
      this._tone('sine', 140, 38, 0.42, 0.48, 0.18);
      this._noise(0.32, 'highpass', 3600, 0.9, 0.18, 0.001, 0.18);
    } else if (s === 4) {
      // Quadra Kill 4-note fanfare!
      notes = [base, base * 1.25, base * 1.5, base * 2.0];
      this._tone('sine', 130, 42, 0.3, 0.4, 0.14);
    } else if (s === 3) {
      // Triple Kill 3-note rising triad!
      notes = [base, base * 1.25, base * 1.5];
    } else if (s === 2) {
      // Double Kill crisp 2-note chime!
      notes = [base, base * 1.335];
    } else if (isFirstBlood) {
      // First Blood heavy impact + power fifth!
      notes = [440, 659.25, 880];
      this._tone('sawtooth', 145, 42, 0.28, 0.36, 0.02);
    } else {
      notes = [base, base * 1.5];
    }

    notes.forEach((freq, idx) => {
      const delay = idx * 0.055;
      this._tone('triangle', freq, freq * 1.02, 0.24, 0.26, delay);
      this._tone('sawtooth', freq * 0.5, freq * 0.505, 0.2, 0.09, delay);
      this._tone('sine', freq * 2, freq * 2.01, 0.28, 0.14, delay + 0.015);
    });

    // 3. Free Fire Style Voice Announcer!
    if (isHeroKill) {
      this._announceVoice('Hero Slain!', 0.88, 1.15);
    } else if (s >= 6) {
      this._announceVoice('Unbelievable!', 1.0, 1.14);
    } else if (s === 5) {
      this._announceVoice('Rampage!', 0.94, 1.15);
    } else if (s === 4) {
      this._announceVoice('Quadra Kill!', 0.96, 1.18);
    } else if (s === 3) {
      this._announceVoice('Triple Kill!', 0.98, 1.18);
    } else if (s === 2) {
      this._announceVoice('Double Kill!', 1.0, 1.18);
    } else if (isFirstBlood) {
      this._announceVoice('First Blood!', 0.9, 1.14);
    } else if (isHeadshot) {
      this._announceVoice('Headshot!', 1.02, 1.2);
    }
  }

  playDeath() {
    // Death sound disabled per user request
  }

  playMatchEnd(victory = true) {
    this.init();
    if (victory) {
      // Triumphant Victory Fanfare (Heroic Brass Chord Progression + Timpani + Shimmer!)
      const fanfare = [
        { t: 0.0, dur: 0.22, freqs: [261.63, 329.63, 392.0] },      // C major
        { t: 0.2, dur: 0.22, freqs: [329.63, 392.0, 523.25] },      // C major inv
        { t: 0.4, dur: 0.26, freqs: [349.23, 440.0, 523.25] },      // F major
        { t: 0.65, dur: 0.28, freqs: [392.0, 493.88, 587.33] },     // G major
        { t: 0.92, dur: 1.15, freqs: [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5] }, // Grand C major!
      ];
      // Timpani drum hits
      this._tone('sine', 130, 52, 0.26, 0.48, 0.0);
      this._tone('sine', 130, 52, 0.22, 0.42, 0.4);
      this._tone('sine', 150, 48, 0.55, 0.55, 0.92);
      // Cymbal shimmer on final chord
      this._noise(0.95, 'highpass', 3800, 0.7, 0.22, 0.001, 0.92);

      for (const step of fanfare) {
        for (const f of step.freqs) {
          this._tone('sawtooth', f, f * 1.004, step.dur, 0.085, step.t);
          this._tone('triangle', f, f, step.dur * 1.05, 0.1, step.t);
        }
      }
      this._announceVoice('Victory!', 0.96, 1.05);
    } else {
      // Dramatic Defeat Horn Progression (Descending Minor + Deep Doom Drop!)
      const defeat = [
        { t: 0.0, dur: 0.36, freqs: [293.66, 349.23, 440.0] },   // Dm
        { t: 0.36, dur: 0.36, freqs: [261.63, 311.13, 392.0] },  // Cm
        { t: 0.72, dur: 0.4, freqs: [233.08, 293.66, 349.23] },  // Bb
        { t: 1.12, dur: 1.2, freqs: [110.0, 220.0, 261.63, 329.63] }, // Deep Am
      ];
      this._tone('sawtooth', 92, 32, 0.7, 0.4, 0.0);
      this._tone('sawtooth', 80, 26, 1.1, 0.46, 1.12);
      this._noise(0.8, 'lowpass', 420, 0.8, 0.26, 0.001, 1.12);

      for (const step of defeat) {
        for (const f of step.freqs) {
          this._tone('sawtooth', f, f * 0.985, step.dur, 0.08, step.t);
          this._tone('triangle', f * 0.5, f * 0.495, step.dur, 0.09, step.t);
        }
      }
      this._announceVoice('Defeat!', 0.82, 0.98);
    }
  }

  playReload() {
    this.init();
    this.playReloadStage('magOut');
  }

  playReloadStage(stage, weaponId = 'ak47') {
    this.init();
    if (stage === 'magOut') {
      const sampleKey = weaponId === 'awm' ? 'reload_sniper' : weaponId === 'deagle' ? 'reload_pistol' : 'reload_rifle';
      if (this._playSample(sampleKey, 0.68, 1.0, 0.02, 1.0)) return;
      this._tone('square', 460, 240, 0.055, 0.14);
      this._noise(0.07, 'bandpass', 1400, 1.4, 0.12, 0.001, 0.03);
    } else if (stage === 'magIn') {
      this._tone('triangle', 220, 95, 0.07, 0.18);
      this._tone('square', 720, 960, 0.05, 0.12, 0.04);
    } else if (stage === 'boltRack') {
      this._noise(0.06, 'highpass', 2200, 1.5, 0.12);
      this._tone('square', 1240, 820, 0.055, 0.14, 0.1);
    }
  }

  playEmpty() {
    this.init();
    if (!this._playSample('empty', 0.72, 1.0, 0.03, 1.0)) {
      this._tone('square', 1100, 800, 0.03, 0.12);
    }
  }

  playGrenadeThrow() {
    this.init();
    if (!this._playSample('grenade_throw', 0.78, 1.0, 0.04, 1.0)) {
      this.playSwitch();
    }
  }

  playSwitch() {
    this.init();
    this._noise(0.05, 'bandpass', 2400, 1.5, 0.1);
    this._tone('triangle', 520, 720, 0.045, 0.08);
  }

  playFootstep(volume = 0.14, surface = 'concrete') {
    this.init();
    const key = surface === 'wood' ? 'step_wood' : 'step_concrete';
    if (this._playSample(key, volume * 1.4, 1.0, 0.09, 1.0)) return;
    this._noise(0.05, 'lowpass', 380, 1.0, volume);
  }

  playHurt() {
    this.init();
    this._tone('sawtooth', 140, 62, 0.14, 0.26);
    this._noise(0.09, 'lowpass', 700, 0.8, 0.22);
  }

  playExplosion(distanceFactor = 1.0) {
    this.init();
    const vol = Math.min(1, Math.max(0.15, distanceFactor));
    if (this._playSample('explosion', 1.05 * vol, 0.96, 0.05, vol)) {
      this._tone('sine', 75, 22, 0.45, 0.42 * vol);
      return;
    }
    this._noise(0.75, 'lowpass', 620, 0.6, 0.88 * vol);
    this._noise(0.35, 'bandpass', 1400, 0.8, 0.45 * vol);
    this._tone('sawtooth', 95, 22, 0.55, 0.72 * vol);
  }

  playZombieOutbreak() {
    this.init();
    // Bio-hazard alarm + roar
    this._tone('sawtooth', 520, 380, 0.35, 0.22, 0);
    this._tone('sawtooth', 520, 380, 0.35, 0.22, 0.4);
    this._tone('sawtooth', 115, 58, 0.65, 0.35, 0.2);
    this._noise(0.55, 'bandpass', 480, 1.5, 0.28, 0.001, 0.2);
  }

  playHeroTransform() {
    this.init();
    const notes = [330, 440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      this._tone('triangle', n, n * 1.02, 0.35, 0.22, idx * 0.07);
    });
  }

  playPickup() {
    this.init();
    this._tone('sine', 660, 880, 0.1, 0.2);
    this._tone('sine', 880, 1320, 0.15, 0.2, 0.09);
  }

  playZombieHit() {
    this.init();
    this._tone('sawtooth', 180, 70, 0.16, 0.25);
    this._noise(0.12, 'bandpass', 600, 1.2, 0.24);
  }

  playZombieGroan(distanceFactor = 0.5) {
    this.init();
    const vol = Math.min(0.6, Math.max(0.06, distanceFactor * 0.42));
    const pitch = 68 + Math.random() * 38;
    this._tone('sawtooth', pitch, pitch * 0.62, 0.55, vol * 0.55);
    this._tone('triangle', pitch * 1.45, pitch * 0.9, 0.48, vol * 0.32, 0.04);
    this._noise(0.45, 'bandpass', 420 + Math.random() * 240, 2.2, vol * 0.45);
  }

  playAds(entering = true) {
    this.init();
    this._noise(0.045, 'bandpass', entering ? 1900 : 1300, 1.8, 0.08);
    this._tone('triangle', entering ? 340 : 480, entering ? 520 : 300, 0.05, 0.06);
  }

  playBunnyHop(chain = 1) {
    this.init();
    const base = 240 + Math.min(chain, 5) * 65;
    this._tone('sine', base, base * 1.45, 0.09, 0.14);
    this._noise(0.04, 'highpass', 1800, 1.0, 0.06);
  }

  playFlashbang(intensity = 1.0) {
    this.init();
    const k = Math.max(0.15, Math.min(1, intensity));
    if (!this._playSample('flashbang', 0.98 * k, 1.0, 0.03, k)) {
      this._noise(0.28, 'highpass', 1600, 0.8, 0.72 * k);
      this._tone('sawtooth', 180, 45, 0.22, 0.45 * k);
    }
    if (k > 0.35) {
      this._tone('sine', 4250, 4120, 2.3 * k, 0.18 * k, 0.05);
      this._tone('sine', 6400, 6250, 1.7 * k, 0.08 * k, 0.08);
    }
  }

  playSmokePop() {
    this.init();
    if (!this._playSample('smoke', 0.78, 1.0, 0.04, 1.0)) {
      this._tone('triangle', 320, 120, 0.12, 0.26);
      this._noise(1.35, 'bandpass', 1100, 0.9, 0.34, 0.002, 0.04);
    }
  }

  playC4Beep(urgency = 0) {
    this.init();
    const freq = 2650 + urgency * 750;
    this._tone('square', freq, freq, 0.075, 0.22 + urgency * 0.1);
  }

  playC4Tick() {
    this.init();
    this._tone('square', 1180, 920, 0.04, 0.14);
  }

  playWeaponDrop() {
    this.init();
    this._noise(0.08, 'bandpass', 900, 1.4, 0.18);
    this._tone('triangle', 260, 140, 0.09, 0.16);
  }

  playUpgradeBuy() {
    this.init();
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this._tone('triangle', f, f * 1.01, 0.18, 0.2, idx * 0.055);
    });
  }

  playSlide() {
    this.init();
    this._noise(0.42, 'bandpass', 620, 1.1, 0.24, 0.002);
    this._tone('sine', 160, 75, 0.22, 0.14);
  }

  playPing() {
    this.init();
    this._tone('sine', 1320, 1760, 0.09, 0.2);
    this._tone('sine', 1760, 2093, 0.14, 0.18, 0.06);
  }

  playFlashlightClick() {
    this.init();
    this._tone('square', 1800, 1100, 0.025, 0.14);
  }

  playGungameLevelUp() {
    this.init();
    [440, 554.37, 659.25, 880].forEach((f, idx) => {
      this._tone('triangle', f, f * 1.02, 0.16, 0.22, idx * 0.045);
    });
  }

  playUltimate(charId = 'skar_king') {
    this.init();
    if (charId === 'godzilla2024' || charId === 'godzilla2021') {
      // Atomic Pulse charge & thunderous Titan beam roar!
      this._tone('sawtooth', 95, 290, 0.35, 0.34);
      this._tone('sawtooth', 260, 52, 0.72, 0.45, 0.22);
      this._noise(0.65, 'bandpass', 900, 1.2, 0.36, 0.002, 0.2);
      this._announceVoice('Atomic Pulse!', 0.78, 1.06);
    } else if (charId === 'shimo') {
      // Frost Nova crystalline shatter!
      this._tone('sine', 2400, 920, 0.48, 0.28);
      this._tone('triangle', 1650, 320, 0.55, 0.26, 0.05);
      this._noise(0.55, 'highpass', 2600, 1.4, 0.34);
      this._announceVoice('Frost Nova!', 0.9, 1.08);
    } else if (charId === 'wukong') {
      // Golden Decoy Clone shimmer!
      this._tone('sine', 660, 1320, 0.26, 0.24);
      this._tone('triangle', 990, 1980, 0.32, 0.2, 0.06);
      this._announceVoice('Decoy Deployed!', 1.02, 1.15);
    } else if (charId === 'vanguard') {
      // EMP Disruptor pulse!
      this._tone('sawtooth', 420, 55, 0.52, 0.38);
      this._noise(0.35, 'bandpass', 1800, 2.5, 0.26);
      this._announceVoice('E M P Activated!', 0.92, 1.12);
    } else {
      // Skar King Rage Dash!
      this._tone('sawtooth', 140, 68, 0.52, 0.38);
      this._noise(0.35, 'bandpass', 580, 1.3, 0.32);
      this._announceVoice('Rage Unleashed!', 0.84, 1.12);
    }
  }
}

export const sound = new SoundEngine();

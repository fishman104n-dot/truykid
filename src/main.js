import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { sound } from './audio.js';
import { MapWorld, MAP_CONFIGS } from './maps.js';
import { WEAPON_DEFS, WeaponViewModel, EffectsManager, DroppedWeapon } from './weapons.js';
import { BotEntity, SupplyDrop, ExplosiveBarrel, HoloDecoy, TacticalPing, pickBotName } from './entities.js';
import { preloadBotModels, isBotModelCached } from './botModels.js';
import { CHARACTER_DEFS, PlayerCharacterAvatar } from './characters.js';
import { GameHUD } from './hud.js';
import {
  GP_UPGRADES,
  getRankInfo,
  loadCareer,
  saveCareer,
  loadSettings,
  saveSettings,
} from './progression.js';
import { Lobby3DStage } from './lobbyStage.js';
import { apiClient } from './apiClient.js';
import { OnlineRoomManager } from './network.js';
import { OnlineUIController } from './onlineUI.js';
import { RemotePlayerEntity } from './remotePlayer.js';

class TruyKichGame {
  constructor() {
    this.container = document.getElementById('game-container');
    this.hud = new GameHUD();

    // Renderer & Scene (alpha: true so Lobby 3D Stage blends seamlessly over Armory backdrop!)
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.autoClear = false;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.08, 380);
    this.scene.add(this.camera);

    // HD Post-Processing Pipeline (Bloom for neon/muzzle/Katana + SMAA anti-aliasing + ACES Output)
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.26, // subtle crisp glow
      0.38,
      0.94  // threshold high so sky & walls stay razor sharp
    );
    this.composer.addPass(this.bloomPass);
    this.smaaPass = new SMAAPass(window.innerWidth, window.innerHeight);
    this.composer.addPass(this.smaaPass);
    this.composer.addPass(new OutputPass());
    this._useComposer = true;

    // Separate depth-cleared ViewModel scene (steady 72 FOV so ADS never blows gun up into camera!)
    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.02, 20);
    this.vmScene.add(this.vmCamera);
    this.vmScene.add(new THREE.HemisphereLight(0xe4f1ff, 0x3b4452, 0.95));
    const vmKey = new THREE.DirectionalLight(0xfff4e0, 1.35);
    vmKey.position.set(2, 4, 3);
    this.vmScene.add(vmKey);
    const vmRim = new THREE.DirectionalLight(0x8bc6ff, 0.45);
    vmRim.position.set(-3, 2, -2);
    this.vmScene.add(vmRim);

    this.viewModel = new WeaponViewModel(this.vmCamera);
    this.playerAvatar = new PlayerCharacterAvatar(this.scene);
    this.lobbyStage = new Lobby3DStage();
    this.effects = new EffectsManager(this.scene);

    // Settings, Career & Progression
    this.settings = loadSettings();
    this.career = loadCareer();
    this.sensitivity = this.settings.sensitivity;
    this.cameraMode = this.settings.cameraMode; // 'fps' | 'tps'

    // Selected lobby options (Default to 3D GLB Industrial Zone map & Skar King!)
    this.selectedMode = 'tdm';
    this.selectedMap = 'industrial';
    this.selectedCharacter = 'skar_king';
    this.selectedPrimary = 'ak47';
    this.selectedDiff = 'normal';
    this.selectedWeather = 'day'; // 'day' | 'sunset' | 'night_rain'
    this.tpsCurrentDist = 4.2;
    this.playerEyePos = new THREE.Vector3();

    // Tactical Flashlight (SpotLight) & Laser Dot Sight (Key L)
    this.flashlightOn = false;
    this.flashlight = new THREE.SpotLight(0xfff4e0, 0, 42, Math.PI / 6.2, 0.48, 1.0);
    this.flashlight.position.set(0.18, -0.1, -0.2);
    this.flashlightTarget = new THREE.Object3D();
    this.flashlightTarget.position.set(0, 0, -12);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;
    this.laserDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.014, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2a44, transparent: true, opacity: 0.94 })
    );
    this.laserDot.visible = false;
    this.scene.add(this.laserDot);

    this._botRaycaster = new THREE.Raycaster();
    this._autoReloadTimer = null;
    this._mapLoadSeq = 0;
    this._startingMatch = false;
    this._loadingOverlay = document.getElementById('loading-overlay');
    this._loadingText = document.getElementById('loading-text');
    this._lobbyBgLayer = document.getElementById('lobby-bg-layer');
    this._fpsFrames = 0;
    this._fpsAccum = 0;
    this._fpsValue = 60;

    // Game State: 'lobby' | 'playing' | 'paused' | 'ended'
    this.state = 'lobby';
    this.mapWorld = null;
    this.bots = [];
    this.supplyDrops = [];
    this.droppedWeapons = [];
    this.barrels = [];
    this.decoys = [];
    this.activePing = null;
    this.gungameLadder = ['ak47', 'ar15', 'm4a1', 'awm', 'gatling', 'deagle', 'katana'];
    this.gungameTier = 0;
    this.slowMoTimer = 0;
    this._pendingMatchEnd = null;
    this.clock = new THREE.Clock();
    this.elapsed = 0;

    // Match variables
    this.blueScore = 0;
    this.redScore = 0;
    this.matchTime = 300;
    this.matchGoal = 40;
    this.zombiePhase = 'prep'; // 'prep' | 'active'
    this.zombiePrepTimer = 10;
    this.supplyTimer = 16;
    this.heroAvailable = false;
    this.firstBloodTaken = false;
    this.quickBagOpen = false;
    this.nearPickup = null;

    // Search & Destroy C4 Mode runtime state
    this.c4 = {
      active: false,
      round: 1,
      maxWins: 5,
      attackerTeam: 'red',
      planted: false,
      site: null,
      pos: null,
      timer: 38,
      beepAccum: 0,
      mesh: null,
      ledMat: null,
      plantProgress: 0,
      defuseProgress: 0,
      activePlanterId: null,
      activeDefuserId: null,
      roundEndTimer: 0,
      swappedSides: false,
    };
    this._c4EndTimer = null;

    // Player state
    this.player = {
      id: 'player',
      name: 'BẠN (CHIẾN BINH)',
      team: 'blue',
      pos: new THREE.Vector3(0, 0, -30),
      spawnPos: new THREE.Vector3(0, 0, -30),
      vel: new THREE.Vector3(),
      yaw: 0,
      pitch: 0,
      eyeHeight: 1.62,
      onGround: true,
      crouching: false,
      walking: false,
      hp: 100,
      maxHp: 100,
      armor: 100,
      alive: true,
      respawnTimer: 0,
      awaitingRespawnConfirm: false,
      spawnShieldTimer: 0,
      baseBagTimer: 0,
      slideTimer: 0,
      slideCooldown: 0,
      slideDir: new THREE.Vector3(),
      ultCharge: 0,
      ultActiveTimer: 0,
      empRevealTimer: 0,
      isHero: false,
      isZombie: false,
      zombieRageTimer: 0,
      zombieRageCooldown: 0,
      kills: 0,
      deaths: 0,
      headshots: 0,
      streak: 0,
      streakTimer: 0,
      stepDist: 0,
      cameraShake: 0,
      // Bunny Hop ("Nhảy ếch") state
      bhopChain: 0,
      bhopGraceTimer: 0,
      jumpBufferTimer: 0,
      wasOnGround: true,
    };

    // Loadout & weapon runtime state (6 tactical slots!)
    this.slots = ['ak47', 'deagle', 'katana', 'grenade', 'flashbang', 'smoke'];
    this.activeSlot = 0;
    this.prevSlot = 2;
    this.ammoState = {};
    this.fireTimer = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this._reloadStage = 0;
    this.scopeLevel = 0;
    this.isAds = false;
    this.adsToggle = false;
    this.bloomSpread = 0;

    // Input state
    this.keys = {};
    this.mouseLeft = false;
    this.mouseRight = false;
    this.pointerLocked = false;

    this._bindUI();
    this._bindInputs();
    this._applySettings(true);
    this._updateCareerUI();
    this._renderShopUI();

    // Online Multiplayer (WebRTC PeerJS) + Cloud SQLite Account & Room Browser
    this.cloudUser = null;
    this.onlineMode = false;
    this.remotePlayers = new Map();
    this._netSyncAccum = 0;
    this.net = new OnlineRoomManager({
      onRoomUpdate: (st) => this.onlineUI?.renderRoomState(st),
      onCountdown: (sec) => this.onlineUI?.showCountdown(sec),
      onStartMatch: (st) => this._startOnlineMatch(st),
      onRoomChat: (msg) => this.onlineUI?.appendRoomChat(msg),
      onRoomClosed: (reason) => {
        document.getElementById('online-room-modal')?.classList.add('hidden');
        if (this.state === 'playing') this._returnToLobby();
        this.hud.showBanner(`🌐 ${reason}`, 'zombie-alert', 2800);
      },
      onPlayerLeft: (peerId) => {
        const rp = this.remotePlayers.get(peerId);
        if (rp) {
          rp.dispose();
          this.remotePlayers.delete(peerId);
        }
      },
      onCombatPacket: (pkt) => this._handleCombatPacket(pkt),
      onPingUpdate: (ms) => {
        const el = document.getElementById('ping-counter');
        if (el) el.textContent = `PING: ${ms}ms`;
      },
    });
    this.onlineUI = new OnlineUIController(this);
    apiClient.me().then((u) => {
      if (u) {
        this.applyCloudUser(u);
        this.onlineUI.syncAccountBadge();
      }
    });

    // Wire 3D Lobby Character & Weapon Showcase Stage!
    this.lobbyStage.bindDomElement(document.getElementById('lobby-stage-box'));
    this._syncLobbyStageCharacter(this.selectedCharacter, this.selectedPrimary);

    sound.onBgmStateChange(() => this._syncLobbyMusicBtn());
    this._syncLobbyMusicBtn();
    sound.playLobbyMusic();
    this._loadPreviewMap(this.selectedMap);

    // Silently preload 3D Bot models (Devgru + Rhino Bot) in background while user is in Lobby!
    setTimeout(() => this._startBackgroundBotPreload(), 900);

    window.addEventListener('resize', () => this._onResize());
    requestAnimationFrame(() => this._loop());
  }

  _hasUpgrade(id) {
    return this.career && Array.isArray(this.career.upgrades) && this.career.upgrades.includes(id);
  }

  applyCloudUser(user) {
    if (!user) return;
    this.cloudUser = user;
    this.career.gp = Number(user.gp || 0);
    this.career.exp = Number(user.exp || 0);
    this.career.kills = Number(user.kills || 0);
    this.career.headshots = Number(user.headshots || 0);
    this.career.wins = Number(user.wins || 0);
    this.career.matches = Number(user.matches || 0);
    if (Array.isArray(user.unlocked)) {
      this.career.upgrades = Array.from(new Set([...(this.career.upgrades || []), ...user.unlocked]));
    }
    this._saveCareer();
  }

  async _startOnlineMatch(roomState) {
    this.onlineUI?.showCountdown(0);
    document.getElementById('online-room-modal')?.classList.add('hidden');
    document.getElementById('online-browser-modal')?.classList.add('hidden');
    this.onlineMode = true;
    this.selectedMode = roomState.mode || 'tdm';
    this.selectedMap = roomState.mapId || 'warehouse';
    this.selectedWeather = roomState.weather || 'auto';
    const pingEl = document.getElementById('ping-counter');
    if (pingEl) {
      pingEl.classList.remove('hidden');
      pingEl.textContent = this.net.isHost ? 'HOST (0ms)' : `PING: ${this.net.pingMs || 20}ms`;
    }
    await this.startMatch();

    // Assign player's chosen team from Pre-Match Room Lobby & spawn 3D RemotePlayerEntities!
    const me = this.net.getMyPlayer();
    if (me) {
      this.player.name = me.name;
      if (this.selectedMode !== 'ffa' && this.selectedMode !== 'gungame') {
        this.player.team = me.team || 'blue';
      }
      this._respawnPlayer();
    }
    for (const p of roomState.players || []) {
      if (p.peerId === this.net.myPeerId) continue;
      if (!this.remotePlayers.has(p.peerId)) {
        const rp = new RemotePlayerEntity(this.scene, {
          ...p,
          team: this.selectedMode === 'ffa' || this.selectedMode === 'gungame' ? 'ffa' : p.team,
        });
        const sp = this._pickSpawn(rp.team);
        rp.pos.copy(sp);
        rp.targetPos.copy(sp);
        this.remotePlayers.set(p.peerId, rp);
      }
    }
    this.hud.showBanner(`🌐 PHÒNG ONLINE [${roomState.code}] — CHIẾN ĐẤU!`, 'hero-alert', 2800);
  }

  _handleCombatPacket(pkt) {
    if (!pkt || !this.onlineMode || this.state !== 'playing') return;
    const fromId = pkt.from;
    if (!fromId || fromId === this.net.myPeerId) return;

    if (pkt.type === 'state') {
      let rp = this.remotePlayers.get(fromId);
      if (!rp) {
        const info = this.net.roomState?.players?.find((p) => p.peerId === fromId) || { peerId: fromId, name: pkt.name || 'Online', team: pkt.team || 'red' };
        rp = new RemotePlayerEntity(this.scene, info);
        this.remotePlayers.set(fromId, rp);
      }
      rp.applyNetworkState(pkt);
    } else if (pkt.type === 'shoot') {
      const rp = this.remotePlayers.get(fromId);
      if (rp) rp.triggerRecoil();
      const sPos = new THREE.Vector3(pkt.sx, pkt.sy, pkt.sz);
      const ePos = new THREE.Vector3(pkt.ex, pkt.ey, pkt.ez);
      const dist = sPos.distanceTo(this.player.pos);
      sound.playShot(pkt.weaponId || 'ak47', Math.max(0.1, 1 - dist / 60), sPos);
      this.effects.spawnTracer(sPos, ePos, pkt.team === 'blue' ? 0x38bdf8 : 0xffaa33, pkt.weaponId === 'awm');
    } else if (pkt.type === 'hit') {
      if (pkt.targetPeerId === this.net.myPeerId && this.player.alive) {
        const attPos = pkt.ax !== undefined ? new THREE.Vector3(pkt.ax, pkt.ay, pkt.az) : null;
        const beforeAlive = this.player.alive;
        this._damagePlayer(Number(pkt.dmg) || 20, pkt.killerName || 'Địch Online', pkt.killerTeam || 'red', pkt.weaponShort || 'AR', attPos);
        if (beforeAlive && !this.player.alive) {
          this.net.sendCombatPacket({
            type: 'kill',
            killerPeerId: fromId,
            killerName: pkt.killerName || 'Địch Online',
            killerTeam: pkt.killerTeam || 'red',
            victimName: this.player.name,
            victimTeam: this.player.team,
            weaponShort: pkt.weaponShort || 'AR',
            isHeadshot: Boolean(pkt.isHeadshot),
          });
        }
      }
    } else if (pkt.type === 'kill') {
      this.hud.addKillfeed(pkt.killerName, pkt.killerTeam, pkt.weaponShort, pkt.victimName, pkt.victimTeam, Boolean(pkt.isHeadshot));
      if (pkt.killerPeerId === this.net.myPeerId) {
        this.player.kills++;
        if (pkt.isHeadshot) this.player.headshots++;
        this.player.streak = this.player.streakTimer > 0 ? this.player.streak + 1 : 1;
        this.player.streakTimer = 7.0;
        sound.playKill(this.player.streak, Boolean(pkt.isHeadshot), {});
        this.hud.showKillmark(this.player.streak, { isHeadshot: Boolean(pkt.isHeadshot) });
      }
      if (this.selectedMode === 'tdm') {
        if (pkt.killerTeam === 'blue') this.blueScore++;
        else if (pkt.killerTeam === 'red') this.redScore++;
        if (this.blueScore >= this.matchGoal) this._triggerFinalKillSlowMo(this.player.team === 'blue', `Vanguard ${this.blueScore} — ${this.redScore} Phantom`);
        else if (this.redScore >= this.matchGoal) this._triggerFinalKillSlowMo(this.player.team === 'red', `Vanguard ${this.blueScore} — ${this.redScore} Phantom`);
      }
    } else if (pkt.type === 'ping_pos') {
      if (pkt.team === this.player.team) {
        const pPos = new THREE.Vector3(pkt.x, pkt.y, pkt.z);
        if (this.activePing) this.activePing.dispose();
        this.activePing = new TacticalPing(this.scene, pPos);
        sound.playPing();
      }
    }
  }

  async _syncLobbyStageCharacter(charId, weaponId) {
    const def = CHARACTER_DEFS[charId] || CHARACTER_DEFS.skar_king;
    const wDef = WEAPON_DEFS[weaponId] || WEAPON_DEFS.ak47;
    const sc = document.getElementById('stage-char-name');
    const sw = document.getElementById('stage-wpn-name');
    if (sc) sc.textContent = def.name;
    if (sw) sw.textContent = wDef.name;
    try {
      await this.playerAvatar.setCharacter(def.id);
      this.playerAvatar.setWeapon(wDef.id);
      if (this.state === 'lobby') {
        this.lobbyStage.attachAvatar(this.playerAvatar);
      }
    } catch (err) {
      console.warn('Lobby 3D stage character preview fallback:', err);
    }
  }

  _startBackgroundBotPreload() {
    const badge = document.getElementById('bot-preload-status');
    if (isBotModelCached('enemy') && isBotModelCached('ally')) {
      if (badge) {
        badge.textContent = '✓ Bot 3D sẵn sàng';
        badge.classList.add('ready');
      }
      return;
    }
    preloadBotModels((pct) => {
      if (badge) {
        badge.textContent = pct >= 100 ? '✓ Bot 3D sẵn sàng' : `⏳ Tải sẵn Bot 3D: ${pct}%`;
        badge.classList.toggle('ready', pct >= 100);
      }
    })
      .then(() => {
        if (badge) {
          badge.textContent = '✓ Bot 3D sẵn sàng';
          badge.classList.add('ready');
        }
      })
      .catch(() => {
        if (badge) badge.textContent = 'Bot 3D: tải khi vào trận';
      });
  }

  _applySettings(silent = false) {
    const s = this.settings;
    this.sensitivity = s.sensitivity;
    this.cameraMode = s.cameraMode === 'tps' ? 'tps' : 'fps';

    // Audio mixer
    sound.applyAudioSettings({
      masterVolume: s.masterVolume,
      sfxVolume: s.sfxVolume,
      bgmVolume: s.bgmVolume,
      radioVoice: s.radioVoice,
    });

    // Graphics quality
    if (s.graphicsQuality === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.effects.setMaxDecals(18);
      this._useComposer = false;
    } else if (s.graphicsQuality === 'medium') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.4));
      this.renderer.shadowMap.enabled = true;
      this.effects.setMaxDecals(40);
      this._useComposer = false;
    } else {
      const pr = Math.min(window.devicePixelRatio, 2);
      this.renderer.setPixelRatio(pr);
      this.renderer.shadowMap.enabled = true;
      this.effects.setMaxDecals(72);
      this._useComposer = true;
      if (this.composer) this.composer.setPixelRatio(pr);
    }

    // Crosshair & HUD preferences
    this.hud.applyCrosshairSettings(s);

    // Base FOV when unscoped & not ADS
    if (this.scopeLevel === 0 && !this.isAds && !this.player.isZombie) {
      this._setCameraFov(s.fov);
    }

    // Sync all Setting UI controls (both Lobby Settings tab and Pause Modal!)
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
    const setTxt = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
    setVal('set-sens', s.sensitivity); setTxt('set-sens-val', s.sensitivity.toFixed(1));
    setVal('sens-slider', s.sensitivity); setTxt('sens-val', s.sensitivity.toFixed(1));
    setVal('set-ads', s.adsSensMult); setTxt('set-ads-val', s.adsSensMult.toFixed(2));
    setVal('pause-ads-slider', s.adsSensMult); setTxt('pause-ads-val', s.adsSensMult.toFixed(2));
    setVal('set-fov', s.fov); setTxt('set-fov-val', `${s.fov}°`);
    setVal('pause-fov-slider', s.fov); setTxt('pause-fov-val', `${s.fov}°`);
    setVal('set-master', s.masterVolume); setTxt('set-master-val', `${Math.round(s.masterVolume * 100)}%`);
    setVal('vol-slider', s.masterVolume); setTxt('vol-val', `${Math.round(s.masterVolume * 100)}%`);
    setVal('set-sfx', s.sfxVolume); setTxt('set-sfx-val', `${Math.round(s.sfxVolume * 100)}%`);
    setVal('set-bgm', s.bgmVolume); setTxt('set-bgm-val', `${Math.round(s.bgmVolume * 100)}%`);

    const syncToggle = (id, on) => {
      const b = document.getElementById(id);
      if (b) {
        b.classList.toggle('active', !!on);
        b.textContent = on ? 'BẬT' : 'TẮT';
      }
    };
    syncToggle('set-radio-btn', s.radioVoice);
    syncToggle('set-fps-btn', s.showFps);
    syncToggle('set-dmgnum-btn', s.showDamageNumbers);

    document.querySelectorAll('#set-ch-colors .swatch').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-color') === s.crosshairColor);
    });
    document.querySelectorAll('#set-ch-style button').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-style') === s.crosshairStyle);
    });
    document.querySelectorAll('#set-ch-size button').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-size') === s.crosshairSize);
    });
    document.querySelectorAll('#set-gfx button, #pause-gfx-select button').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-gfx') === s.graphicsQuality);
    });
    this._setCameraMode(s.cameraMode, silent);
    saveSettings(s);
  }

  _setCameraMode(mode, silent = false) {
    this.cameraMode = mode === 'tps' ? 'tps' : 'fps';
    this.settings.cameraMode = this.cameraMode;
    saveSettings(this.settings);
    document.querySelectorAll('#lobby-camera-select button, #pause-camera-select button').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-cam') === this.cameraMode);
    });
    if (this.state === 'playing' || this.state === 'paused') {
      const inTps = this.cameraMode === 'tps' && this.scopeLevel === 0;
      this.viewModel.setVisible(this.player.alive && !inTps && this.scopeLevel === 0);
      this.playerAvatar.setVisible(this.player.alive && inTps);
      if (this.state === 'paused' && this.player.alive && this.mapWorld) {
        this._positionCamera(0.016);
      }
      if (!silent && this.state === 'playing') {
        this.hud.showBanner(
          this.cameraMode === 'tps' ? 'ĐÃ CHUYỂN SANG GÓC NHÌN THỨ 3 (TPS)' : 'ĐÃ CHUYỂN SANG GÓC NHÌN THỨ 1 (FPS)',
          '',
          1500
        );
      }
    }
  }

  _saveCareer() {
    saveCareer(this.career);
    this._updateCareerUI();
    this._renderShopUI();
  }

  _updateCareerUI() {
    const rank = getRankInfo(this.career.exp || 0);
    const el = document.getElementById('career-stats');
    if (el) {
      el.textContent = `Hạ gục: ${this.career.kills} | Headshot: ${this.career.headshots} | EXP: ${this.career.exp.toLocaleString()}`;
    }
    const gpEl = document.getElementById('career-gp-val');
    if (gpEl) gpEl.textContent = `${this.career.gp.toLocaleString()} GP`;
    const shopGp = document.getElementById('shop-gp-balance');
    if (shopGp) shopGp.textContent = `${this.career.gp.toLocaleString()} GP`;
    const emb = document.getElementById('rank-emblem');
    if (emb) {
      emb.textContent = rank.current.emblem;
      emb.style.background = `linear-gradient(135deg, ${rank.current.color}, #1e293b)`;
    }
    const rName = document.getElementById('rank-name');
    if (rName) {
      rName.textContent = rank.current.name;
      rName.style.color = rank.current.color;
    }
    const fill = document.getElementById('rank-exp-fill');
    if (fill) fill.style.width = `${Math.max(6, Math.round(rank.pct))}%`;
  }

  _renderShopUI() {
    const grid = document.getElementById('gp-shop-grid');
    if (!grid) return;
    grid.innerHTML = GP_UPGRADES.map((item) => {
      const owned = this._hasUpgrade(item.id);
      const canBuy = !owned && this.career.gp >= item.price;
      return `
        <div class="shop-card${owned ? ' owned' : ''}">
          <div>
            <div class="shop-card-title">${item.icon} ${item.name}</div>
            <div class="shop-card-desc">${item.desc}</div>
          </div>
          <button class="shop-buy-btn${owned ? ' owned' : ''}" data-buy-id="${item.id}" ${owned || !canBuy ? 'disabled' : ''}>
            ${owned ? '✓ ĐÃ SỞ HỮU' : `${item.price.toLocaleString()} GP`}
          </button>
        </div>
      `;
    }).join('');
    grid.querySelectorAll('[data-buy-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-buy-id');
        const item = GP_UPGRADES.find((x) => x.id === id);
        if (!item || this._hasUpgrade(id) || this.career.gp < item.price) return;
        this.career.gp -= item.price;
        this.career.upgrades.push(id);
        sound.playUpgradeBuy();
        this._saveCareer();
      });
    });
  }

  _setLoadingVisible(visible, text = 'ĐANG TẢI BẢN ĐỒ 3D...') {
    if (!this._loadingOverlay) return;
    if (this._loadingText) this._loadingText.textContent = text;
    this._loadingOverlay.classList.toggle('hidden', !visible);
  }

  _setCameraFov(fov) {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    // Keep viewmodel camera FOV steady (72) so ADS zooms the world cleanly without enlarging the rifle into the screen!
    if (this.vmCamera.fov !== 72) {
      this.vmCamera.fov = 72;
      this.vmCamera.updateProjectionMatrix();
    }
  }

  _syncLobbyMusicBtn() {
    const btn = document.getElementById('btn-lobby-music');
    if (!btn) return;
    const st = sound.getLobbyMusicState();
    btn.classList.toggle('active', st === 'playing' || st === 'on');
    btn.classList.toggle('blocked', st === 'blocked');
    if (st === 'off') {
      btn.textContent = '🔇 Nhạc sảnh: TẮT';
    } else if (st === 'blocked') {
      btn.textContent = '🔊 Nhấn để bật nhạc sảnh';
    } else {
      btn.textContent = '🎵 Nhạc sảnh: ĐANG PHÁT';
    }
  }

  _clearInputs() {
    this.keys = {};
    this.mouseLeft = false;
    this.mouseRight = false;
  }

  _cancelAutoReload() {
    if (this._autoReloadTimer !== null) {
      clearTimeout(this._autoReloadTimer);
      this._autoReloadTimer = null;
    }
  }

  async _loadPreviewMap(mapId) {
    const seq = ++this._mapLoadSeq;
    const cfg = MAP_CONFIGS[mapId] || MAP_CONFIGS.industrial;
    if (this.mapWorld) this.mapWorld.dispose();
    this.viewModel.setVisible(false);

    const world = new MapWorld(this.scene, mapId, null, this.selectedWeather);
    this.mapWorld = world;
    this.vmScene.environment = this.scene.environment;

    if (!world.isReady && cfg.isGLB) {
      this._setLoadingVisible(true, `ĐANG TẢI BẢN ĐỒ 3D: ${cfg.displayName}...`);
    }

    await world.ready;
    if (seq === this._mapLoadSeq) {
      this.vmScene.environment = this.scene.environment;
      this._setLoadingVisible(false);
    }
    return world;
  }

  // =========================================================================
  // UI BINDINGS (LOBBY, PAUSE, RESULTS)
  // =========================================================================
  _bindUI() {
    const bindGroup = (selector, attr, cb) => {
      const buttons = document.querySelectorAll(`${selector} button`);
      buttons.forEach((btn) => {
        btn.addEventListener('click', () => {
          buttons.forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          cb(btn.getAttribute(attr));
        });
      });
    };

    bindGroup('#mode-select', 'data-mode', (mode) => {
      this.selectedMode = mode;
    });

    bindGroup('#map-select', 'data-map', (mapId) => {
      this.selectedMap = mapId;
      if (this.state === 'lobby') {
        this._loadPreviewMap(mapId);
      }
    });

    bindGroup('#character-select', 'data-char', (charId) => {
      this.selectedCharacter = charId;
      const def = CHARACTER_DEFS[charId];
      const nameEl = document.querySelector('.profile-name');
      if (nameEl && def) nameEl.textContent = def.name;
      this._syncLobbyStageCharacter(this.selectedCharacter, this.selectedPrimary);
    });

    bindGroup('#weapon-select', 'data-weapon', (wpn) => {
      this.selectedPrimary = wpn;
      this._syncLobbyStageCharacter(this.selectedCharacter, this.selectedPrimary);
    });

    // Lobby Right-Column Tabs (Weapons | GP Shop | Settings)
    const rightTabs = document.querySelectorAll('#lobby-right-tabs .lobby-tab');
    rightTabs.forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        rightTabs.forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.panel-right .tab-pane').forEach((p) => {
          p.classList.toggle('active', p.id === `tab-${tab}`);
        });
      });
    });

    // Quick Base Bag Switch buttons (in-match B bar)
    document.querySelectorAll('#quick-bag-list [data-qbag]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._quickSwapBaseWeapon(btn.getAttribute('data-qbag'));
      });
    });

    // Detailed Settings Controls (Lobby Tab + Pause Modal synced!)
    const bindRange = (id, key, parseFn = parseFloat) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', () => {
        this.settings[key] = parseFn(el.value);
        this._applySettings(true);
      });
    };
    bindRange('set-sens', 'sensitivity');
    bindRange('sens-slider', 'sensitivity');
    bindRange('set-ads', 'adsSensMult');
    bindRange('pause-ads-slider', 'adsSensMult');
    bindRange('set-fov', 'fov', (v) => parseInt(v, 10));
    bindRange('pause-fov-slider', 'fov', (v) => parseInt(v, 10));
    bindRange('set-master', 'masterVolume');
    bindRange('vol-slider', 'masterVolume');
    bindRange('set-sfx', 'sfxVolume');
    bindRange('set-bgm', 'bgmVolume');

    const bindToggle = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('click', () => {
        this.settings[key] = !this.settings[key];
        this._applySettings(true);
      });
    };
    bindToggle('set-radio-btn', 'radioVoice');
    bindToggle('set-fps-btn', 'showFps');
    bindToggle('set-dmgnum-btn', 'showDamageNumbers');

    document.querySelectorAll('#set-ch-colors .swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.settings.crosshairColor = btn.getAttribute('data-color');
        this._applySettings(true);
      });
    });
    document.querySelectorAll('#set-ch-style button').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.settings.crosshairStyle = btn.getAttribute('data-style');
        this._applySettings(true);
      });
    });
    document.querySelectorAll('#set-ch-size button').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.settings.crosshairSize = btn.getAttribute('data-size');
        this._applySettings(true);
      });
    });
    document.querySelectorAll('#set-gfx button, #pause-gfx-select button').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.settings.graphicsQuality = btn.getAttribute('data-gfx');
        this._applySettings(true);
      });
    });

    bindGroup('#diff-select', 'data-diff', (diff) => {
      this.selectedDiff = diff;
    });

    bindGroup('#weather-select', 'data-weather', (weather) => {
      this.selectedWeather = weather;
      if (this.state === 'lobby') {
        this._loadPreviewMap(this.selectedMap);
      }
    });

    bindGroup('#lobby-camera-select', 'data-cam', (cam) => {
      this._setCameraMode(cam, true);
    });

    bindGroup('#pause-camera-select', 'data-cam', (cam) => {
      this._setCameraMode(cam, true);
    });

    const bgmBtn = document.getElementById('btn-lobby-music');
    if (bgmBtn) {
      bgmBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        sound.toggleLobbyMusic();
        this._syncLobbyMusicBtn();
      });
    }

    // Unlock browser autoplay for lobby music on the very first user gesture anywhere in Lobby
    // (skip #btn-lobby-music itself so clicking the button doesn't double-toggle!)
    const resumeLobbyBgm = (e) => {
      if (this.state !== 'lobby') return;
      if (e && e.target && e.target.closest && e.target.closest('#btn-lobby-music')) return;
      sound.tryResumeLobbyMusicOnGesture();
    };
    window.addEventListener('pointerdown', resumeLobbyBgm);
    window.addEventListener('keydown', resumeLobbyBgm);
    window.addEventListener('touchstart', resumeLobbyBgm, { passive: true });
    window.addEventListener('wheel', resumeLobbyBgm, { passive: true });

    // Player-confirmed Respawn buttons on Death Overlay
    const confirmRespawnBtn = document.getElementById('btn-confirm-respawn');
    if (confirmRespawnBtn) {
      confirmRespawnBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._confirmRespawn();
      });
    }
    const deathLobbyBtn = document.getElementById('btn-death-lobby');
    if (deathLobbyBtn) {
      deathLobbyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._returnToLobby();
      });
    }

    document.getElementById('btn-start-match').addEventListener('click', () => {
      sound.init();
      sound.stopLobbyMusic();
      this.startMatch();
    });

    // Quick swap primary weapon from pause menu
    const pauseBtns = document.querySelectorAll('#pause-weapon-grid button');
    pauseBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const wpn = btn.getAttribute('data-weapon');
        this._quickSwapBaseWeapon(wpn, false);
        pauseBtns.forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    document.getElementById('btn-resume').addEventListener('click', () => {
      this._resumeGame();
    });

    document.getElementById('btn-return-lobby').addEventListener('click', () => {
      this._returnToLobby();
    });

    document.getElementById('btn-rematch').addEventListener('click', () => {
      this.startMatch();
    });

    document.getElementById('btn-result-lobby').addEventListener('click', () => {
      this._returnToLobby();
    });
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;

      if (this.state === 'playing') {
        if (e.code === 'Tab') {
          e.preventDefault();
          this.hud.setScoreboardVisible(true);
          this._updateScoreboardUI();
        }
        if (e.code === 'KeyB' && !e.repeat && !this.player.awaitingRespawnConfirm) {
          e.preventDefault();
          const inBaseZone = this.player.alive && !this.player.isZombie && !this.player.isHero &&
            (this.player.baseBagTimer > 0 || this.player.pos.distanceTo(this.player.spawnPos) < 9.5);
          if (inBaseZone) {
            this.quickBagOpen = !this.quickBagOpen;
            this.hud.setQuickBagVisible(this.quickBagOpen, this.selectedPrimary);
          } else {
            this._pauseGame();
          }
          return;
        }
        if (!this.player.alive) {
          if (this.player.awaitingRespawnConfirm && (e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
            e.preventDefault();
            this._confirmRespawn();
          }
          return;
        }

        // If Quick Base Bag bar is open, 1..5 immediately swaps primary loadout without pausing!
        if (this.quickBagOpen && !e.repeat) {
          const bagMap = { Digit1: 'ak47', Digit2: 'ar15', Digit3: 'm4a1', Digit4: 'awm', Digit5: 'gatling' };
          if (bagMap[e.code]) {
            e.preventDefault();
            this._quickSwapBaseWeapon(bagMap[e.code], true);
            return;
          }
        }

        if (e.code === 'Space' && !e.repeat) {
          this.player.jumpBufferTimer = 0.16; // Generous jump-buffer for crisp Bunny Hop timing!
        }

        if (e.code === 'Digit1' && !this.player.isZombie) this._equipSlot(0);
        else if (e.code === 'Digit2' && !this.player.isZombie) this._equipSlot(1);
        else if (e.code === 'Digit3') this._equipSlot(2);
        else if (e.code === 'Digit4' && !this.player.isZombie) this._equipSlot(3);
        else if (e.code === 'Digit5' && !this.player.isZombie) this._equipSlot(4);
        else if (e.code === 'Digit6' && !this.player.isZombie) this._equipSlot(5);
        else if (e.code === 'KeyG' && !e.repeat && !this.player.isZombie && !this.player.isHero) this._dropCurrentPrimary();
        else if (e.code === 'KeyQ' && !this.player.isZombie) this._equipSlot(this.prevSlot);
        else if (e.code === 'KeyR' && !this.player.isZombie) this._startReload();
        else if (e.code === 'KeyV' && !e.repeat && !this.player.isZombie) this._toggleAdsKey();
        else if (e.code === 'KeyF' && !e.repeat) {
          this.viewModel.triggerInspect();
          sound.playSwitch();
        }
        else if (e.code === 'KeyT' && !e.repeat) {
          this._setCameraMode(this.cameraMode === 'tps' ? 'fps' : 'tps');
          sound.playSwitch();
        }
        else if (e.code === 'KeyL' && !e.repeat) {
          this._toggleFlashlight();
        }
        else if (e.code === 'KeyZ' && !e.repeat) {
          this._deployTacticalPing();
        }
        else if (e.code === 'KeyU' && !e.repeat && !this.player.isZombie) {
          this._activateUltimate();
        }
        else if ((e.code === 'KeyC' || e.code === 'ControlLeft') && !e.repeat && this.player.onGround && this.player.slideCooldown <= 0) {
          const spd = Math.hypot(this.player.vel.x, this.player.vel.z);
          if (spd > 4.6) {
            this.player.slideTimer = 0.56;
            this.player.slideCooldown = 1.35;
            this.player.slideDir.set(this.player.vel.x, 0, this.player.vel.z).normalize();
            this.player.crouching = true;
            sound.playSlide();
          }
        }
        else if (e.code === 'KeyE' && !e.repeat && this.nearPickup && !this.player.isZombie && !this.player.isHero) {
          this._pickupDroppedWeapon(this.nearPickup);
        }
        else if (e.code === 'KeyE' && this.player.isZombie && this.player.zombieRageCooldown <= 0) {
          this._activateZombieRage();
        }
        else if (e.code === 'KeyE' && this.heroAvailable && !this.player.isHero && !this.player.isZombie) {
          this._transformToHero();
        }
      } else if (this.state === 'paused' && e.code === 'KeyB') {
        e.preventDefault();
        this._resumeGame();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
      if (e.code === 'Tab') {
        this.hud.setScoreboardVisible(false);
      }
    });

    window.addEventListener('mousedown', (e) => {
      if (this.state !== 'playing') return;
      // Don't fire when clicking UI buttons inside the Quick Base Bag bar!
      if (e.target && e.target.closest && e.target.closest('#quick-bag-bar')) return;
      // Wait for explicit respawn confirmation click — don't fire or hijack cursor while dead!
      if (!this.player.alive || this.player.awaitingRespawnConfirm) return;
      if (!this.pointerLocked) {
        this._safeRequestPointerLock();
      }
      if (e.button === 0) {
        this.mouseLeft = true;
        this._tryPrimaryAction();
      } else if (e.button === 2) {
        this.mouseRight = true;
        this._trySecondaryAction();
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseLeft = false;
      if (e.button === 2) {
        this.mouseRight = false;
        if (this.isAds && !this.adsToggle) {
          this.isAds = false;
          sound.playAds(false);
        }
      }
    });

    window.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mousemove', (e) => {
      if (this.state !== 'playing' || !this.pointerLocked) return;
      const adsMult = this.settings.adsSensMult || 0.62;
      const scopeMult = this.scopeLevel === 2 ? 0.25 : this.scopeLevel === 1 ? 0.45 : this.isAds ? adsMult : 1.0;
      const sens = 0.0021 * this.sensitivity * scopeMult;
      this.player.yaw -= e.movementX * sens;
      this.player.pitch = THREE.MathUtils.clamp(
        this.player.pitch - e.movementY * sens,
        -Math.PI / 2 + 0.05,
        Math.PI / 2 - 0.05
      );
      this.viewModel.addMouseSway(e.movementX, e.movementY);
    });

    window.addEventListener('wheel', (e) => {
      if (this.state !== 'playing' || !this.player.alive || this.player.isZombie) return;
      const dir = e.deltaY > 0 ? 1 : -1;
      const count = this.slots.length;
      for (let step = 1; step <= count; step++) {
        const next = (this.activeSlot + dir * step + count * 2) % count;
        const id = this.slots[next];
        if (!id) continue;
        const def = WEAPON_DEFS[id];
        if (def.type === 'grenade' && (!this.ammoState[id] || this.ammoState[id].mag <= 0)) continue;
        this._equipSlot(next);
        break;
      }
    });

    window.addEventListener('blur', () => {
      this._clearInputs();
      if (this.state === 'playing') {
        this._pauseGame();
      }
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
      if (!this.pointerLocked && this.state === 'playing' && !this.player.awaitingRespawnConfirm) {
        this._pauseGame();
      }
    });
  }

  // =========================================================================
  // MATCH LIFECYCLE
  // =========================================================================
  async startMatch() {
    if (this._startingMatch) return;
    this._startingMatch = true;
    try {
      this._cancelAutoReload();
      this._clearInputs();
      this._clearEntities();
      sound.stopLobbyMusic();
      sound.stopDeathSound();
      this.hud.resetMatchUI();

      // Hide menus & lobby backdrop while ensuring 3D map & collision grid are fully ready
      document.getElementById('lobby-screen').classList.add('hidden');
      document.getElementById('pause-menu').classList.add('hidden');
      document.getElementById('result-screen').classList.add('hidden');
      if (this._lobbyBgLayer) this._lobbyBgLayer.classList.add('hidden');
      this.lobbyStage.detachAvatar(this.scene);

      if (!this.mapWorld || this.mapWorld.config.id !== this.selectedMap || this.mapWorld.weather !== this.selectedWeather || !this.mapWorld.isReady) {
        await this._loadPreviewMap(this.selectedMap);
      } else {
        await this.mapWorld.ready;
      }

      // Spawn Explosive Red Barrels on the battlefield
      for (const bPos of (this.mapWorld.barrelSpawns || [])) {
        this.barrels.push(new ExplosiveBarrel(this.scene, bPos));
      }

      // Auto-enable Tactical Flashlight & Laser Sight in Night Rain mode!
      this.flashlightOn = this.selectedWeather === 'night_rain';
      if (this.flashlight) this.flashlight.intensity = this.flashlightOn ? 4.8 : 0;
      if (this.laserDot) this.laserDot.visible = false;

      // Show glowing 3D Bomb Sites A & B only when playing C4 Search & Destroy!
      this.mapWorld.setBombSitesVisible(this.selectedMode === 'c4');

      // Load selected 3D player character model (instant if already shown on Lobby 3D Stage!)
      const charDef = CHARACTER_DEFS[this.selectedCharacter] || CHARACTER_DEFS.skar_king;
      if (this.playerAvatar.activeId !== charDef.id) {
        if (charDef.url) {
          this._setLoadingVisible(true, `ĐANG TẢI NHÂN VẬT 3D: ${charDef.name}...`);
        }
        try {
          await this.playerAvatar.setCharacter(charDef.id, (pct) => {
            this._setLoadingVisible(true, `ĐANG TẢI NHÂN VẬT 3D: ${charDef.name} (${pct}%)`);
          });
        } catch (err) {
          console.error('Failed to load character GLB, falling back to Vanguard:', err);
          await this.playerAvatar.setCharacter('vanguard');
        }
        this._setLoadingVisible(false);
      }
      this.tpsCurrentDist = this.playerAvatar.activeDef.cameraDist || 4.0;

      // Preload & auto-rig Enemy (Devgru) and Ally (Rhino Bot) 3D models once (instant if preloaded in Lobby!)
      if (!isBotModelCached('enemy') || !isBotModelCached('ally')) {
        this._setLoadingVisible(true, 'ĐANG TẢI NHÂN VẬT PHE ĐỊCH & ĐỒNG ĐỘI 3D...');
        try {
          await preloadBotModels((pct) => {
            this._setLoadingVisible(true, `ĐANG TẢI NHÂN VẬT ĐỒNG ĐỘI & PHE ĐỊCH (${pct}%)...`);
          });
        } catch (err) {
          console.warn('Preload bot models warning:', err);
        }
        this._setLoadingVisible(false);
      }

      this.hud.setVisible(true);
      this.hud.applyCrosshairSettings(this.settings);

      // Reset scores, weapon state & timers
      this.blueScore = 0;
      this.redScore = 0;
      this.firstBloodTaken = false;
      this.player.awaitingRespawnConfirm = false;
      this.quickBagOpen = false;
      this.nearPickup = null;
      this.zombiePhase = 'prep';
      this.zombiePrepTimer = 6;
      this.supplyTimer = 15;
      this.heroAvailable = false;
      this.fireTimer = 0;
      this.reloading = false;
      this.reloadTimer = 0;
      this.bloomSpread = 0;
      this.scopeLevel = 0;
      this.isAds = false;
      this.adsToggle = false;
      this._setCameraFov(this.settings.fov || 75);
      this._resetC4State();

      if (this.selectedMode === 'zombie') {
        this.matchTime = 150;
        this.matchGoal = 0;
        this.hud.setupMatchHeader('zombie', this.mapWorld.config.displayName, 'Sống sót hết giờ!');
      } else if (this.selectedMode === 'c4') {
        this.c4.active = true;
        this.c4.round = 1;
        this.c4.maxWins = 5;
        this.c4.attackerTeam = 'red';
        this.c4.swappedSides = false;
        this.matchTime = 115;
        this.matchGoal = 5;
        this.hud.setupMatchHeader('c4', this.mapWorld.config.displayName, 'Đạt 5 Round thắng • Đổi phe R4');
      } else if (this.selectedMode === 'gungame') {
        this.gungameTier = 0;
        this.matchTime = 240;
        this.matchGoal = this.gungameLadder.length;
        this.hud.setupMatchHeader('gungame', this.mapWorld.config.displayName, '7 Cấp Vũ Khí • Chốt hạ Katana!');
      } else if (this.selectedMode === 'ffa') {
        this.matchTime = 240;
        this.matchGoal = 25;
        this.hud.setupMatchHeader('ffa', this.mapWorld.config.displayName, 'Mục tiêu: 25 mạng');
      } else {
        this.matchTime = 300;
        this.matchGoal = 40;
        this.hud.setupMatchHeader('tdm', this.mapWorld.config.displayName, 'Mục tiêu: 40 mạng');
      }

      // Reset player & 6-slot tactical loadout
      this.slots = this.selectedMode === 'gungame'
        ? [this.gungameLadder[0], 'katana', 'katana', 'grenade', 'flashbang', 'smoke']
        : [this.selectedPrimary, 'deagle', 'katana', 'grenade', 'flashbang', 'smoke'];
      this._resetAmmo();
      this.player.name = `BẠN (${charDef.shortName})`;
      this.player.team = (this.selectedMode === 'ffa' || this.selectedMode === 'gungame') ? 'ffa' : 'blue';
      this.player.kills = 0;
      this.player.deaths = 0;
      this.player.headshots = 0;
      this.player.streak = 0;
      this.player.streakTimer = 0;
      this.player.ultCharge = 35;
      this.player.ultActiveTimer = 0;
      this.player.empRevealTimer = 0;
      this.player.slideTimer = 0;
      this.player.slideCooldown = 0;
      this.slowMoTimer = 0;
      this._pendingMatchEnd = null;
      this.player.isHero = false;
      this.player.isZombie = false;
      this.player.zombieRageTimer = 0;
      this.player.zombieRageCooldown = 0;
      this.player.maxHp = 100;
      this.player.crouching = false;

      // Sync pause quick-switch highlight
      document.querySelectorAll('#pause-weapon-grid button').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-weapon') === this.selectedPrimary);
      });

      this._respawnPlayer();
      this._spawnInitialBots();

      if (this.selectedMode === 'zombie') {
        this.hud.showBanner('TÌM VỊ TRÍ PHÒNG THỦ! VIRUS X BÙNG PHÁT SAU 6 GIÂY...', 'zombie-alert', 3800);
      } else if (this.selectedMode === 'c4') {
        this.hud.showBanner('ROUND 1 — BẢO VỆ SITE A & B! HẠ PHE PHANTOM HOẶC GỠ BOM C4!', '', 3400);
        sound.playRadio('round_start');
      } else if (this.selectedMode === 'gungame') {
        this.hud.showBanner('⚡ ĐUA SÚNG 7 CẤP — MỖI MẠNG LÊN 1 CẤP VŨ KHÍ! CHỐT HẠ BẰNG KATANA!', 'hero-alert', 3400);
      } else if (this.selectedMode === 'ffa') {
        this.hud.showBanner('ĐẤU ĐƠN TỰ DO — HẠ GỤC MỌI ĐỐI THỦ!', '', 2600);
      } else {
        this.hud.showBanner('TRẬN ĐẤU BẮT ĐẦU — TIÊU DIỆT PHE PHANTOM!', '', 2600);
        sound.playRadio('round_start');
      }

      this.state = 'playing';
      const inTps = this.cameraMode === 'tps';
      this.viewModel.setVisible(!inTps);
      this.playerAvatar.setVisible(inTps);
      this._safeRequestPointerLock();
    } finally {
      this._setLoadingVisible(false);
      this._startingMatch = false;
    }
  }

  _safeRequestPointerLock() {
    try {
      const p = this.renderer.domElement.requestPointerLock?.();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    } catch {
      // Fallback when pointer lock is unavailable in embedded views
    }
  }

  _clearEntities() {
    for (const b of this.bots) b.dispose();
    this.bots = [];
    for (const s of this.supplyDrops) s.dispose();
    this.supplyDrops = [];
    for (const dw of this.droppedWeapons) dw.dispose();
    this.droppedWeapons = [];
    for (const br of this.barrels) br.dispose();
    this.barrels = [];
    for (const dc of this.decoys) dc.dispose();
    this.decoys = [];
    for (const rp of this.remotePlayers.values()) rp.dispose();
    this.remotePlayers.clear();
    if (!this.onlineMode) {
      document.getElementById('ping-counter')?.classList.add('hidden');
    }
    if (this.activePing) {
      this.activePing.dispose();
      this.activePing = null;
    }
    this.flashlightOn = false;
    if (this.flashlight) this.flashlight.intensity = 0;
    if (this.laserDot) this.laserDot.visible = false;
    this.slowMoTimer = 0;
    this._pendingMatchEnd = null;
    this._clearC4Mesh();
    this.effects.clear();
  }

  _resetAmmo() {
    this.ammoState = {};
    const extMag = this._hasUpgrade('ext_mag');
    const tacPack = this._hasUpgrade('tactical_pack');
    for (const id of Object.keys(WEAPON_DEFS)) {
      const d = WEAPON_DEFS[id];
      if (d.type === 'grenade') {
        this.ammoState[id] = { mag: d.magSize + (tacPack ? 1 : 0), reserve: 0 };
      } else if (d.magSize > 0) {
        this.ammoState[id] = {
          mag: extMag ? Math.ceil(d.magSize * 1.2) : d.magSize,
          reserve: extMag ? Math.ceil(d.maxReserve * 1.25) : d.maxReserve,
        };
      } else {
        this.ammoState[id] = { mag: 0, reserve: 0 };
      }
    }
  }

  _pickSpawn(team) {
    let pool = this.mapWorld.blueSpawns;
    if (team === 'red' || team === 'zombie') pool = this.mapWorld.redSpawns;
    else if (team === 'ffa') pool = this.mapWorld.ffaSpawns;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    const jittered = chosen.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.1, 0, (Math.random() - 0.5) * 1.1));
    return this.mapWorld.findSafePosition(jittered, 0.45, 1.75);
  }

  _spawnInitialBots() {
    // In Online Room mode, respect the Host's "Fill Bots" toggle & locked slots!
    if (this.onlineMode && this.net.roomState) {
      const rs = this.net.roomState;
      if (!rs.fillBots) return;
      const blueHumans = rs.players.filter((p) => p.team === 'blue').length;
      const redHumans = rs.players.filter((p) => p.team === 'red').length;
      const blueCap = Math.max(1, 5 - (rs.lockedSlots?.blue || 0));
      const redCap = Math.max(1, 5 - (rs.lockedSlots?.red || 0));
      if (this.selectedMode === 'tdm' || this.selectedMode === 'c4') {
        for (let i = 0; i < Math.max(0, blueCap - blueHumans); i++) {
          this.bots.push(new BotEntity(this.scene, `b_${i}`, pickBotName('blue', i), 'blue', this._pickSpawn('blue'), this.selectedDiff));
        }
        for (let i = 0; i < Math.max(0, redCap - redHumans); i++) {
          this.bots.push(new BotEntity(this.scene, `r_${i}`, pickBotName('red', i), 'red', this._pickSpawn('red'), this.selectedDiff));
        }
        return;
      }
      if (this.selectedMode === 'ffa' || this.selectedMode === 'gungame') {
        const need = Math.max(0, (rs.maxPlayers || 8) - rs.players.length);
        for (let i = 0; i < need; i++) {
          this.bots.push(new BotEntity(this.scene, `f_${i}`, pickBotName('red', i), 'ffa', this._pickSpawn('ffa'), this.selectedDiff));
        }
        return;
      }
    }
    if (this.selectedMode === 'tdm' || this.selectedMode === 'c4') {
      // 4 allies + 5 enemies
      const allyTeam = this.player.team;
      const enemyTeam = allyTeam === 'blue' ? 'red' : 'blue';
      for (let i = 0; i < 4; i++) {
        this.bots.push(new BotEntity(this.scene, `b_${i}`, pickBotName(allyTeam, i), allyTeam, this._pickSpawn(allyTeam), this.selectedDiff));
      }
      for (let i = 0; i < 5; i++) {
        this.bots.push(new BotEntity(this.scene, `r_${i}`, pickBotName(enemyTeam, i), enemyTeam, this._pickSpawn(enemyTeam), this.selectedDiff));
      }
    } else if (this.selectedMode === 'zombie') {
      // 8 ally humans who start defending with the player!
      for (let i = 0; i < 8; i++) {
        const pos = this._pickSpawn(i % 2 === 0 ? 'blue' : 'ffa');
        this.bots.push(new BotEntity(this.scene, `z_${i}`, pickBotName('blue', i), 'blue', pos, this.selectedDiff));
      }
    } else {
      // FFA: 9 rivals
      for (let i = 0; i < 9; i++) {
        this.bots.push(new BotEntity(this.scene, `f_${i}`, pickBotName('red', i), 'ffa', this._pickSpawn('ffa'), this.selectedDiff));
      }
    }
  }

  _quickSwapBaseWeapon(wpnId, closeBagBar = true) {
    if (!WEAPON_DEFS[wpnId] || this.player.isHero || this.player.isZombie) return;
    this.selectedPrimary = wpnId;
    this.slots[0] = wpnId;
    const def = WEAPON_DEFS[wpnId];
    const extMag = this._hasUpgrade('ext_mag');
    this.ammoState[wpnId] = {
      mag: extMag ? Math.ceil(def.magSize * 1.2) : def.magSize,
      reserve: extMag ? Math.ceil(def.maxReserve * 1.25) : def.maxReserve,
    };
    document.querySelectorAll('#pause-weapon-grid button').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-weapon') === wpnId);
    });
    this._equipSlot(0);
    if (closeBagBar) {
      this.quickBagOpen = false;
      this.hud.setQuickBagVisible(false);
      this.hud.showBanner(`🎒 ĐÃ ĐỔI SANG ${def.name}`, '', 1400);
    }
  }

  _confirmRespawn() {
    if (this.state !== 'playing' || this.player.alive || !this.player.awaitingRespawnConfirm) return;
    this.player.awaitingRespawnConfirm = false;
    this._respawnPlayer();
    this._safeRequestPointerLock();
  }

  _respawnPlayer() {
    this._cancelAutoReload();
    sound.stopDeathSound();
    this.player.awaitingRespawnConfirm = false;
    const sp = this._pickSpawn(this.player.team);
    this.player.pos.copy(sp);
    this.player.spawnPos.copy(sp);
    this.player.vel.set(0, 0, 0);
    this.player.yaw = Math.atan2(sp.x, sp.z);
    this.player.pitch = 0;
    this.camera.rotation.set(0, this.player.yaw, 0, 'YXZ');
    this.player.hp = this.player.maxHp;
    this.player.armor = this.player.isZombie ? 0 : this._hasUpgrade('kevlar_pro') ? 125 : 100;
    this.player.alive = true;
    this.player.crouching = false;
    this.player.respawnTimer = 0;
    this.player.streak = 0;
    // Iconic Truy Kich 3.0s Spawn Protection + 6.0s Quick Base Bag window!
    this.player.spawnShieldTimer = this.selectedMode === 'c4' ? 1.2 : 3.0;
    this.player.baseBagTimer = 6.5;
    this.quickBagOpen = false;
    this.hud.setQuickBagVisible(false);
    this.reloading = false;
    this.reloadTimer = 0;
    this.scopeLevel = 0;
    this.isAds = false;
    this.adsToggle = false;
    this._setCameraFov(this.settings.fov || 75);
    this.player.bhopChain = 0;
    this.player.bhopGraceTimer = 0;
    this.player.jumpBufferTimer = 0;
    if (this.player.isZombie) {
      this._equipSlot(2, true);
    } else if (this.selectedMode === 'gungame') {
      const ggWpn = this.gungameLadder[this.gungameTier] || 'ak47';
      this.slots = [ggWpn, 'katana', 'katana', 'grenade', 'flashbang', 'smoke'];
      this._resetAmmo();
      this._equipSlot(0, true);
    } else {
      this.slots = [this.selectedPrimary, 'deagle', 'katana', 'grenade', 'flashbang', 'smoke'];
      this._resetAmmo();
      this._equipSlot(0, true);
    }
    this.player.slideTimer = 0;
    this.player.slideCooldown = 0;
    this.hud.setRespawn(false);
    this.hud.setScope(false);
    const inTps = this.cameraMode === 'tps';
    this.viewModel.setVisible(!inTps);
    this.playerAvatar.setVisible(inTps);
    this.playerEyePos.set(sp.x, sp.y + this.player.eyeHeight, sp.z);
    this.playerAvatar.resetPose(this.player.pos, this.player.yaw);
  }

  _pauseGame() {
    if (this.state !== 'playing' || this.player.awaitingRespawnConfirm) return;
    this.state = 'paused';
    this._clearInputs();
    this.isAds = false;
    this.adsToggle = false;
    if (document.pointerLockElement) document.exitPointerLock?.();
    document.getElementById('pause-menu').classList.remove('hidden');
  }

  _resumeGame() {
    if (this.state !== 'paused') return;
    document.getElementById('pause-menu').classList.add('hidden');
    this.state = 'playing';
    this._safeRequestPointerLock();
  }

  _returnToLobby() {
    this.state = 'lobby';
    this.player.awaitingRespawnConfirm = false;
    this.quickBagOpen = false;
    this._cancelAutoReload();
    this._clearInputs();
    this.isAds = false;
    this.adsToggle = false;
    this.scopeLevel = 0;
    this._setCameraFov(this.settings.fov || 75);
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.onlineMode = false;
    document.getElementById('ping-counter')?.classList.add('hidden');
    if (this.net.inRoom) {
      this.net.leaveRoom();
    }
    this._clearEntities();
    this._resetC4State();
    this.hud.resetMatchUI();
    this.hud.setVisible(false);
    document.getElementById('pause-menu').classList.add('hidden');
    document.getElementById('result-screen').classList.add('hidden');
    document.getElementById('lobby-screen').classList.remove('hidden');
    if (this._lobbyBgLayer) this._lobbyBgLayer.classList.remove('hidden');
    this.viewModel.setVisible(false);
    sound.stopDeathSound();
    sound.playLobbyMusic();
    this._syncLobbyStageCharacter(this.selectedCharacter, this.selectedPrimary);
  }

  _endMatch(victory, subtitle) {
    if (this.state === 'ended') return;
    this.state = 'ended';
    this.player.awaitingRespawnConfirm = false;
    this.quickBagOpen = false;
    sound.stopDeathSound();
    sound.playMatchEnd(victory);
    this._cancelAutoReload();
    this._clearInputs();
    this.isAds = false;
    this.adsToggle = false;
    this.scopeLevel = 0;
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.hud.setVisible(false);

    // Reward GP & EXP + Rank-Up progression (+15% bonus with Mạ Vàng VVIP!)
    const vipMult = this._hasUpgrade('vip_gold') ? 1.15 : 1.0;
    const oldRank = getRankInfo(this.career.exp || 0);
    const earnedGP = Math.round(((victory ? 480 : 220) + this.player.kills * 30 + this.player.headshots * 18) * vipMult);
    const earnedEXP = Math.round(((victory ? 320 : 140) + this.player.kills * 40 + this.player.headshots * 20) * vipMult);
    this.career.kills += this.player.kills;
    this.career.headshots += this.player.headshots;
    this.career.matches = (this.career.matches || 0) + 1;
    if (victory) this.career.wins = (this.career.wins || 0) + 1;
    this.career.gp += earnedGP;
    this.career.exp = (this.career.exp || 0) + earnedEXP;
    const newRank = getRankInfo(this.career.exp);
    const rankUpText = newRank.level > oldRank.level ? ` • THĂNG QUÂN HÀM: ${newRank.current.name.toUpperCase()}!` : '';
    this._saveCareer();

    const allParticipants = [
      { name: this.player.name, kills: this.player.kills },
      ...this.bots.map((b) => ({ name: b.name, kills: b.kills })),
      ...Array.from(this.remotePlayers.values()).map((rp) => ({ name: rp.name, kills: rp.kills })),
    ];
    allParticipants.sort((a, b) => b.kills - a.kills);
    const mvp = allParticipants[0];
    const mvpText = mvp ? ` • 🏆 MVP: ${mvp.name} (${mvp.kills} Hạ gục)` : '';

    // Persist match result & cloud GP/EXP to SQLite API (/api/match)
    apiClient.reportMatch({
      roomCode: this.onlineMode && this.net.roomState ? this.net.roomState.code : 'OFFLINE',
      mode: this.selectedMode,
      mapId: this.selectedMap,
      winner: victory ? (this.player.team === 'red' ? 'PHANTOM' : 'VANGUARD') : 'OPPONENT',
      mvpName: mvp ? mvp.name : this.player.name,
      victory,
      kills: this.player.kills,
      deaths: this.player.deaths,
      headshots: this.player.headshots,
      earnedGP,
      earnedEXP,
    }).then((res) => {
      if (res && res.user) {
        this.applyCloudUser(res.user);
      }
    });

    const banner = document.getElementById('result-banner');
    banner.textContent = victory ? 'CHIẾN THẮNG!' : 'THẤT BẠI!';
    banner.classList.toggle('defeat', !victory);
    document.getElementById('result-sub').textContent = `${subtitle}${mvpText}${rankUpText}`;
    document.getElementById('result-stats').innerHTML = `
      <div class="r-stat"><div class="r-stat-val">${this.player.kills}</div><div class="r-stat-lbl">HẠ GỤC</div></div>
      <div class="r-stat"><div class="r-stat-val">${this.player.headshots}</div><div class="r-stat-lbl">HEADSHOT</div></div>
      <div class="r-stat"><div class="r-stat-val">+${earnedGP}</div><div class="r-stat-lbl">GP NHẬN ĐƯỢC</div></div>
      <div class="r-stat"><div class="r-stat-val">+${earnedEXP}</div><div class="r-stat-lbl">EXP (${newRank.current.short})</div></div>
    `;
    document.getElementById('result-screen').classList.remove('hidden');
  }

  // =========================================================================
  // WAVE 2 TACTICAL SYSTEMS (FLASHLIGHT, PING, ULTIMATES, BARRELS, SLOW-MO)
  // =========================================================================
  _toggleFlashlight() {
    this.flashlightOn = !this.flashlightOn;
    if (this.flashlight) this.flashlight.intensity = this.flashlightOn ? 4.8 : 0;
    if (this.laserDot && !this.flashlightOn) this.laserDot.visible = false;
    sound.playFlashlightClick();
    this.hud.showBanner(this.flashlightOn ? '🔦 ĐÈN PIN CHIẾN THUẬT & LASER: BẬT' : '🔦 ĐÈN PIN CHIẾN THUẬT: TẮT', '', 1200);
  }

  _deployTacticalPing() {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const hit = this.mapWorld.raycast(this.camera.position, dir, 95, false);
    const pingPos = hit ? hit.point.clone() : this.camera.position.clone().addScaledVector(dir, 24);
    pingPos.y = this.mapWorld.getGroundHeight(pingPos.x, pingPos.z, pingPos.y + 1.5);
    if (this.activePing) this.activePing.dispose();
    this.activePing = new TacticalPing(this.scene, pingPos);
    sound.playPing();
    if (this.onlineMode) {
      this.net.sendCombatPacket({
        type: 'ping_pos',
        x: pingPos.x,
        y: pingPos.y,
        z: pingPos.z,
        team: this.player.team,
      });
    }
    this.hud.showBanner('📍 ĐÃ ĐÁNH DẤU VỊ TRÍ CHIẾN THUẬT! ĐỒNG ĐỘI ĐANG TỚI HỖ TRỢ!', '', 1800);
  }

  _triggerFinalKillSlowMo(victory, subtitle) {
    if (this.slowMoTimer > 0 || this.state === 'ended') return;
    this.slowMoTimer = 1.65;
    this._pendingMatchEnd = { victory, subtitle };
    this.hud.showBanner('🎬 FINAL KILLCAM — HẠ GỤC QUYẾT ĐỊNH!', 'hero-alert', 1700);
  }

  _detonateBarrel(barrel, killerIsPlayer = true) {
    if (!barrel || !barrel.alive) return;
    const pos = barrel.pos.clone();
    barrel.explode();
    this.effects.spawnExplosion(pos);
    this.effects.spawnNovaRing(pos, 0xff6b2b, 26);
    const distToPlayer = pos.distanceTo(this.player.pos);
    sound.playExplosion(Math.max(0.3, 1 - distToPlayer / 55));
    if (distToPlayer < 16) {
      this.player.cameraShake = Math.max(this.player.cameraShake, (1 - distToPlayer / 16) * 0.55);
    }

    const radius = 9.0;
    const isFfaLike = this.selectedMode === 'ffa' || this.selectedMode === 'gungame';
    // Damage enemies in blast radius
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      if (killerIsPlayer && !isFfaLike && bot.team === this.player.team) continue;
      const d = bot.pos.distanceTo(pos);
      if (d < radius) {
        const factor = 1 - d / radius;
        const dmg = (bot.isZombie ? 520 : 185) * factor;
        const knock = bot.pos.clone().sub(pos).normalize();
        const killed = bot.takeDamage(dmg, knock, 16 * factor) === true;
        if (killerIsPlayer) {
          this.hud.triggerHitmarker(false, killed);
          this.hud.spawnDamageNumber(dmg, false);
        }
        if (killed && killerIsPlayer) {
          this._onPlayerKillBot(bot, { id: 'barrel', shortName: 'THÙNG XĂNG', isHeroWeapon: false }, false, false, false, false, { isBarrel: true });
        }
      }
    }
    // Chain-detonate nearby barrels!
    for (const other of this.barrels) {
      if (other !== barrel && other.alive && other.pos.distanceTo(pos) < 7.2) {
        setTimeout(() => {
          if (this.state === 'playing' && other.alive) this._detonateBarrel(other, killerIsPlayer);
        }, 160);
      }
    }
  }

  _activateUltimate() {
    if (this.player.ultCharge < 100 || !this.player.alive) return;
    this.player.ultCharge = 0;
    const charId = this.selectedCharacter || 'vanguard';
    const isFfaLike = this.selectedMode === 'ffa' || this.selectedMode === 'gungame';
    sound.playUltimate(charId);
    this.player.cameraShake = Math.max(this.player.cameraShake, 0.35);

    if (charId === 'godzilla2021' || charId === 'godzilla2024') {
      // ATOMIC PULSE: Piercing 3D energy beam!
      const color = charId === 'godzilla2024' ? 0xf472b6 : 0x38bdf8;
      const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      const start = this.playerEyePos.clone().addScaledVector(dir, 0.9);
      const wallHit = this.mapWorld.raycast(start, dir, 65, true);
      const end = wallHit ? wallHit.point.clone() : start.clone().addScaledVector(dir, 65);
      this.effects.spawnAtomicBeam(start, end, color);
      const beamLen = start.distanceTo(end);
      for (const bot of this.bots) {
        if (!bot.alive || (!isFfaLike && bot.team === this.player.team)) continue;
        const toBot = bot.getEyePosition().sub(start);
        const proj = toBot.dot(dir);
        if (proj > 0 && proj < beamLen + 1.5) {
          const perpDist = toBot.clone().addScaledVector(dir, -proj).length();
          if (perpDist < 2.2) {
            const killed = bot.takeDamage(bot.isZombie ? 900 : 260, dir, 18) === true;
            this.hud.triggerHitmarker(true, killed);
            this.hud.spawnDamageNumber(bot.isZombie ? 900 : 260, true);
            if (killed) this._onPlayerKillBot(bot, { id: 'ult', shortName: 'ATOMIC PULSE' }, true, false, false, false, { isUlt: true });
          }
        }
      }
      this.hud.showBanner('⚡ TUYỆT CHIÊU: ATOMIC PULSE — XUNG NGUYÊN TỬ XUYÊN THẤU!', 'hero-alert', 2400);
    } else if (charId === 'shimo2024') {
      // FROST NOVA: Expanding ice ring slowing enemies 55% + damage!
      this.effects.spawnNovaRing(this.player.pos, 0x7dd3fc, 28);
      for (const bot of this.bots) {
        if (!bot.alive || (!isFfaLike && bot.team === this.player.team)) continue;
        if (bot.pos.distanceTo(this.player.pos) < 16) {
          bot.applySlow(4.8);
          const killed = bot.takeDamage(bot.isZombie ? 420 : 85, bot.pos.clone().sub(this.player.pos).normalize(), 8) === true;
          this.hud.triggerHitmarker(false, killed);
          this.hud.spawnDamageNumber(bot.isZombie ? 420 : 85, false);
          if (killed) this._onPlayerKillBot(bot, { id: 'ult', shortName: 'FROST NOVA' }, false, false, false, false, { isUlt: true });
        }
      }
      this.hud.showBanner('❄️ TUYỆT CHIÊU: FROST NOVA — ĐÓNG BĂNG & LÀM CHẬM 55% ĐỊCH!', 'hero-alert', 2400);
    } else if (charId === 'skar_king') {
      // RAGE DASH: Forward dash + 5.5s faster fire rate + +35 HP heal on kill!
      const fwd = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
      this.player.vel.addScaledVector(fwd, 13.5);
      this.player.ultActiveTimer = 5.5;
      this.effects.spawnNovaRing(this.player.pos, 0xf97316, 22);
      this.hud.showBanner('🔥 TUYỆT CHIÊU: RAGE DASH — +38% TỐC BẮN & HỒI +35 HP KHI HẠ ĐỊCH!', 'hero-alert', 2600);
    } else if (charId === 'wukong') {
      // HOLO DECOY: Spawn golden clone running forward to draw bot fire!
      const fwd = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
      const spawnPos = this.player.pos.clone().addScaledVector(fwd, 1.3);
      this.decoys.push(new HoloDecoy(this.scene, spawnPos, this.player.yaw, this.player.team));
      this.effects.spawnNovaRing(spawnPos, 0xfacc15, 18);
      this.hud.showBanner('🐒 TUYỆT CHIÊU: PHÂN THÂN ẢO ẢNH — THU HÚT HỎA LỰC ĐỊCH!', 'hero-alert', 2400);
    } else {
      // VANGUARD EMP DISRUPTOR: Reveals all enemies on radar + blinds nearby bots!
      this.player.empRevealTimer = 6.5;
      this.effects.spawnNovaRing(this.player.pos, 0x38bdf8, 30);
      for (const bot of this.bots) {
        if (!bot.alive || (!isFfaLike && bot.team === this.player.team)) continue;
        if (bot.pos.distanceTo(this.player.pos) < 18) bot.applyBlind(3.2);
      }
      this.hud.showBanner('📡 TUYỆT CHIÊU: EMP DISRUPTOR — QUÉT TOÀN RADAR & GÂY NHIỄU ĐỊCH!', 'hero-alert', 2500);
    }
  }

  // =========================================================================
  // WEAPON ACTIONS (EQUIP, RELOAD, SHOOT, SCOPE, MELEE, GRENADE)
  // =========================================================================
  _currentWeapon() {
    return WEAPON_DEFS[this.slots[this.activeSlot]];
  }

  _equipSlot(slotIdx, silent = false) {
    if (slotIdx < 0 || slotIdx >= this.slots.length) return;
    const targetId = this.slots[slotIdx];
    if (!targetId) return;
    const targetDef = WEAPON_DEFS[targetId];
    if (!targetDef) return;
    // Don't switch to empty grenade slot
    if (targetDef.type === 'grenade' && (!this.ammoState[targetId] || this.ammoState[targetId].mag <= 0)) return;

    if (slotIdx !== this.activeSlot) {
      this.prevSlot = this.activeSlot;
      this.activeSlot = slotIdx;
    }
    this._cancelAutoReload();
    this.reloading = false;
    this.scopeLevel = 0;
    this.isAds = false;
    this.adsToggle = false;
    this._setCameraFov(this.settings.fov || 75);
    this.hud.setScope(false);
    const inTps = this.cameraMode === 'tps' && this.scopeLevel === 0;
    this.viewModel.setVisible(this.player.alive && !inTps);
    this.playerAvatar.setVisible(this.player.alive && inTps);
    this.viewModel.equip(targetId);
    this.playerAvatar.setWeapon(targetId);
    if (!silent) sound.playSwitch();
    this._syncWeaponHUD();
  }

  _syncWeaponHUD() {
    const w = this._currentWeapon();
    if (!w) return;
    const st = this.ammoState[w.id] || { mag: 0, reserve: 0 };
    const labels = this.slots.map((id) => {
      if (!id) return 'TRỐNG';
      const def = WEAPON_DEFS[id];
      if (!def) return 'TRỐNG';
      if (def.type === 'grenade') {
        const cnt = this.ammoState[id] ? this.ammoState[id].mag : 0;
        return `${def.shortName} x${cnt}`;
      }
      return def.shortName;
    });
    this.hud.updateWeapon(w, st.mag, st.reserve, this.activeSlot, labels);
  }

  _dropCurrentPrimary() {
    if (this.activeSlot !== 0 || !this.slots[0]) return;
    const wId = this.slots[0];
    const st = this.ammoState[wId] || { mag: 15, reserve: 30 };
    const fwd = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
    // Raycast forward so dropping a gun near a wall NEVER clips it behind the wall!
    const rayStart = new THREE.Vector3(this.player.pos.x, this.player.pos.y + 1.15, this.player.pos.z);
    const wallHit = this.mapWorld.raycast(rayStart, fwd, 1.55, false);
    const dropDist = wallHit ? Math.max(0.25, wallHit.distance - 0.35) : 1.55;
    const dropPos = this.player.pos.clone().addScaledVector(fwd, dropDist);
    dropPos.y = this.mapWorld.getGroundHeight(dropPos.x, dropPos.z, this.player.pos.y + 1.5);
    this.droppedWeapons.push(new DroppedWeapon(this.scene, wId, dropPos, st.mag, st.reserve));
    this.slots[0] = null;
    sound.playWeaponDrop();
    this.hud.showBanner(`ĐÃ VỨT ${WEAPON_DEFS[wId].name} (NHẤN E ĐỂ NHẶT LẠI)`, '', 1700);
    this._equipSlot(1, true);
  }

  _spawnBotDroppedWeapon(bot) {
    if (!bot || bot.isZombie || !bot.primaryWeaponId || !WEAPON_DEFS[bot.primaryWeaponId]) return;
    const def = WEAPON_DEFS[bot.primaryWeaponId];
    const dropPos = bot.pos.clone();
    dropPos.y = this.mapWorld.getGroundHeight(dropPos.x, dropPos.z, bot.pos.y + 1.5);
    this.droppedWeapons.push(new DroppedWeapon(this.scene, def.id, dropPos, def.magSize, Math.ceil(def.maxReserve * 0.6)));
    while (this.droppedWeapons.length > 8) {
      const old = this.droppedWeapons.shift();
      old.dispose();
    }
  }

  _pickupDroppedWeapon(drop) {
    if (!drop || this.player.isZombie || this.player.isHero) return;
    const idx = this.droppedWeapons.indexOf(drop);
    if (idx === -1) return;

    // If player already holds a primary gun, drop it neatly in exchange!
    if (this.slots[0]) {
      const oldId = this.slots[0];
      const oldSt = this.ammoState[oldId] || { mag: 15, reserve: 30 };
      this.droppedWeapons.push(new DroppedWeapon(this.scene, oldId, drop.pos.clone(), oldSt.mag, oldSt.reserve));
    }

    this.slots[0] = drop.weaponId;
    this.selectedPrimary = drop.weaponId;
    this.ammoState[drop.weaponId] = { mag: drop.mag, reserve: drop.reserve };
    drop.dispose();
    this.droppedWeapons.splice(idx, 1);
    this.nearPickup = null;
    this.hud.setPickupPrompt(false);
    sound.playPickup();
    this._equipSlot(0, true);
    this.hud.showBanner(`🔫 ĐÃ NHẶT ${WEAPON_DEFS[drop.weaponId].name}!`, 'hero-alert', 1600);
  }

  _startReload() {
    const w = this._currentWeapon();
    if (this.reloading || w.type === 'melee' || w.type === 'grenade') return;
    const st = this.ammoState[w.id];
    if (st.mag >= w.magSize || st.reserve <= 0) return;

    this._cancelAutoReload();
    this.reloading = true;
    this.reloadTimer = 0;
    this._reloadStage = 1;
    this.isAds = false;
    this.adsToggle = false;
    if (this.scopeLevel > 0) {
      this.scopeLevel = 0;
      this._setCameraFov(75);
      this.hud.setScope(false);
      const inTps = this.cameraMode === 'tps';
      this.viewModel.setVisible(!inTps);
      this.playerAvatar.setVisible(inTps);
    }
    sound.playReloadStage('magOut', w.id);
  }

  _tryPrimaryAction() {
    if (!this.player.alive || this.fireTimer > 0) return;
    const w = this._currentWeapon();

    if (w.type === 'melee') {
      this._performMelee(w, false);
      return;
    }
    if (w.type === 'grenade') {
      this._throwPlayerGrenade();
      return;
    }
    if (this.reloading) return;

    const st = this.ammoState[w.id];
    if (st.mag <= 0) {
      sound.playEmpty();
      this._startReload();
      return;
    }

    // Fire shot! (Firing immediately ends spawn shield so fights stay fair!)
    this.player.spawnShieldTimer = 0;
    this.quickBagOpen = false;
    this.hud.setQuickBagVisible(false);
    st.mag--;
    this.fireTimer = 60 / w.rpm;
    if (this.player.ultActiveTimer > 0 && this.selectedCharacter === 'skar_king') {
      this.fireTimer *= 0.72;
    }
    sound.playShot(w.id, 1.0);
    this.viewModel.triggerShot(w);
    this.playerAvatar.triggerRecoil(w.type === 'sniper' ? 1.5 : 0.8);

    // Eject spinning brass shell casing from ejection port (in FPS view)
    if (w.ejectionOffset && this.cameraMode !== 'tps') {
      const ejLocal = new THREE.Vector3(
        THREE.MathUtils.lerp(w.hipPos[0], w.adsPos ? w.adsPos[0] : w.hipPos[0], this.viewModel.adsAmount) + w.ejectionOffset[0],
        THREE.MathUtils.lerp(w.hipPos[1], w.adsPos ? w.adsPos[1] : w.hipPos[1], this.viewModel.adsAmount) + w.ejectionOffset[1],
        THREE.MathUtils.lerp(w.hipPos[2], w.adsPos ? w.adsPos[2] : w.hipPos[2], this.viewModel.adsAmount) + w.ejectionOffset[2]
      ).applyMatrix4(this.camera.matrixWorld);
      const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
      const camFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
      this.effects.spawnShellCasing(ejLocal, camRight, camUp, camFwd);
    }

    // Calculate spread (pinpoint accuracy when ADS aiming!)
    const horizSpeed = Math.hypot(this.player.vel.x, this.player.vel.z);
    let spread = w.spreadBase + this.bloomSpread;
    if (w.type === 'sniper' && this.scopeLevel === 0) spread += w.spreadHip;
    if (horizSpeed > 0.8) spread += w.spreadMove * (this.player.walking ? 0.25 : this.isAds ? 0.28 : 1.0);
    if (!this.player.onGround) spread += 0.028;
    if (this.player.crouching) spread *= 0.62;
    if (this.isAds) spread *= 0.16;
    if (w.type === 'sniper' && this.scopeLevel > 0) spread *= 0.12;

    // Ensure camera world matrix & quaternion are 100% fresh before firing!
    this.camera.updateMatrixWorld();

    // Shoot ray from camera with spread
    const dir = new THREE.Vector3(0, 0, -1);
    dir.x += (Math.random() - 0.5) * spread * 2;
    dir.y += (Math.random() - 0.5) * spread * 2;
    dir.normalize().applyQuaternion(this.camera.quaternion);

    const origin = this.camera.position.clone();
    this._fireBulletRay(origin, dir, w);

    // Apply recoil kick (noticeably steadier & more controllable when ADS!)
    const recoilMult = (this.player.crouching ? 0.7 : 1) * (this.isAds ? 0.55 : 1);
    this.bloomSpread = Math.min(0.055, this.bloomSpread + w.spreadPerShot * (this.isAds ? 0.45 : 1));
    this.player.pitch = Math.min(Math.PI / 2 - 0.05, this.player.pitch + w.recoilPitch * recoilMult);
    this.player.yaw += (Math.random() - 0.5) * w.recoilYaw * 2 * recoilMult;

    // Unscope sniper briefly after firing (classic feel)
    if (w.type === 'sniper' && this.scopeLevel > 0) {
      this.scopeLevel = 0;
      this._setCameraFov(75);
      this.hud.setScope(false);
      const inTps = this.cameraMode === 'tps';
      this.viewModel.setVisible(!inTps);
      this.playerAvatar.setVisible(inTps);
    }

    this._syncWeaponHUD();
    if (st.mag === 0 && st.reserve > 0) {
      this._cancelAutoReload();
      this._autoReloadTimer = setTimeout(() => {
        this._autoReloadTimer = null;
        if (
          this.state === 'playing' &&
          this.player.alive &&
          !this.player.isZombie &&
          this._currentWeapon().id === w.id &&
          this.ammoState[w.id].mag === 0
        ) {
          this._startReload();
        }
      }, 180);
    }
  }

  _toggleAdsKey() {
    const w = this._currentWeapon();
    if (w.zoomLevels) {
      this._trySecondaryAction();
    } else if (w.adsFov && !this.reloading) {
      this.adsToggle = !this.adsToggle;
      this.isAds = this.adsToggle;
      sound.playAds(this.isAds);
    }
  }

  _trySecondaryAction() {
    if (!this.player.alive) return;
    const w = this._currentWeapon();
    if (w.zoomLevels && !this.reloading) {
      this.scopeLevel = (this.scopeLevel + 1) % (w.zoomLevels.length + 1);
      if (this.scopeLevel === 0) {
        this._setCameraFov(75);
        this.hud.setScope(false);
        const inTps = this.cameraMode === 'tps';
        this.viewModel.setVisible(!inTps);
        this.playerAvatar.setVisible(inTps);
      } else {
        this._setCameraFov(w.zoomLevels[this.scopeLevel - 1]);
        this.hud.setScope(true, this.scopeLevel === 1 ? '2.5x' : '5.0x');
        this.viewModel.setVisible(false);
        this.playerAvatar.setVisible(false);
      }
      sound.playSwitch();
    } else if (w.adsFov && !this.reloading) {
      this.adsToggle = false;
      this.isAds = true;
      sound.playAds(true);
    } else if (w.type === 'melee' && this.fireTimer <= 0) {
      this._performMelee(w, true);
    }
  }

  _fireBulletRay(origin, dir, w) {
    // In 3rd-person, project camera-to-player plane along aim ray so enemies right in front of the player
    // are hit with 100% crosshair accuracy while objects behind the player's back are ignored!
    const inTps = this.cameraMode === 'tps' && this.scopeLevel === 0;
    let tpsAdvance = 0;
    if (inTps) {
      const camToPlayer = this.playerEyePos.clone().sub(origin);
      const proj = camToPlayer.dot(dir);
      tpsAdvance = Math.max(0.15, proj - 0.35);
    }
    const rayOrigin = tpsAdvance > 0 ? origin.clone().addScaledVector(dir, tpsAdvance) : origin;
    const rayRange = Math.max(10, w.range - tpsAdvance);

    // 1. Fast spatial DDA world raycast (works identically & instantaneously on both AABB and 79k-tri GLB maps!)
    const firstWorldHit = this.mapWorld.raycast(rayOrigin, dir, rayRange, false);
    let solidWorldHit = firstWorldHit;
    let wallbangDist = Infinity;

    if (firstWorldHit && firstWorldHit.wallbang) {
      wallbangDist = firstWorldHit.distance;
      this.effects.spawnBulletDecal(firstWorldHit.point, firstWorldHit.normal, firstWorldHit.surfaceType || 'wood');
      // Trace past wallbangable wooden crate to find hard solid wall behind it
      solidWorldHit = this.mapWorld.raycast(rayOrigin, dir, rayRange, true);
    }

    const maxValidDist = solidWorldHit ? solidWorldHit.distance : rayRange;

    // 2. Collect valid enemy bot hit meshes & explosive barrels
    const isFfaLike = this.selectedMode === 'ffa' || this.selectedMode === 'gungame';
    const enemyMeshes = [];
    for (const b of this.bots) {
      if (!b.alive) continue;
      if (!isFfaLike && b.team === this.player.team) continue;
      for (const m of b.hitMeshes) enemyMeshes.push(m);
    }
    for (const br of this.barrels) {
      if (br.alive && br.hitMesh) enemyMeshes.push(br.hitMesh);
    }
    for (const rp of this.remotePlayers.values()) {
      if (!rp.alive) continue;
      if (!isFfaLike && rp.team === this.player.team) continue;
      for (const m of rp.hitMeshes) enemyMeshes.push(m);
    }

    this._botRaycaster.set(rayOrigin, dir);
    this._botRaycaster.near = 0.05;
    this._botRaycaster.far = maxValidDist;
    const botHits = enemyMeshes.length > 0 ? this._botRaycaster.intersectObjects(enemyMeshes, false) : [];

    // Tracer & World-Space Muzzle Flash start point (exact 3D gun barrel tip in TPS, or FPS muzzle!)
    let muzzleWorld;
    if (inTps) {
      muzzleWorld = this.playerAvatar.getMuzzleWorldPosition();
    } else {
      muzzleWorld = new THREE.Vector3(0.22, -0.15, -0.82).applyMatrix4(this.camera.matrixWorld);
    }
    const flashScale = w.type === 'sniper' ? 1.45 : w.id === 'm4a1' ? 0.52 : w.id === 'gatling' ? 1.25 : 0.95;
    this.effects.spawnWorldMuzzleFlash(muzzleWorld, dir, w.flashColor || 0xffb833, inTps ? flashScale : flashScale * 0.72);
    let tracerEnd = solidWorldHit
      ? solidWorldHit.point.clone()
      : rayOrigin.clone().addScaledVector(dir, Math.min(rayRange, 65));

    let hitBot = false;
    const vipDmgMult = this._hasUpgrade('vip_gold') ? 1.08 : 1.0;
    for (const h of botHits) {
      if (h.object.userData.remotePlayer) {
        const rp = h.object.userData.remotePlayer;
        if (!rp.alive) continue;
        const zone = h.object.userData.zone;
        const isHeadshot = zone === 'head';
        let dmg = w.damage * vipDmgMult * (isHeadshot ? w.headMult : zone === 'limb' ? 0.78 : 1.0);
        tracerEnd = h.point.clone();
        this.effects.spawnImpact(h.point, 0xff3b3b, isHeadshot ? 14 : 8);
        sound.playHit(isHeadshot);
        this.hud.triggerHitmarker(isHeadshot, false);
        this.hud.spawnDamageNumber(dmg, isHeadshot);
        if (this.onlineMode) {
          this.net.sendCombatPacket({
            type: 'hit',
            targetPeerId: rp.peerId,
            dmg: Math.round(dmg),
            isHeadshot,
            weaponShort: w.shortName,
            killerName: this.player.name,
            killerTeam: this.player.team,
            ax: this.player.pos.x,
            ay: this.player.pos.y,
            az: this.player.pos.z,
          });
        }
        hitBot = true;
        break;
      }
      if (h.object.userData.barrel) {
        const barrel = h.object.userData.barrel;
        tracerEnd = h.point.clone();
        this.effects.spawnImpact(h.point, 0xffaa22, 10);
        sound.playSurfaceImpact('metal', h.point);
        this.hud.triggerHitmarker(false, false);
        if (barrel.takeDamage(w.damage)) {
          this._detonateBarrel(barrel, true);
        }
        hitBot = true;
        break;
      }
      const bot = h.object.userData.bot;
      if (!bot || !bot.alive) continue;

      const isWallbang = h.distance > wallbangDist;
      const damageMult = isWallbang ? 0.55 : 1.0;
      const zone = h.object.userData.zone;
      const isHeadshot = zone === 'head';
      let dmg = w.damage * damageMult * vipDmgMult;
      if (isHeadshot) dmg *= w.headMult;
      else if (zone === 'limb') dmg *= 0.78;
      if (bot.isZombie) dmg *= 1.35;

      tracerEnd = h.point.clone();
      this.effects.spawnImpact(h.point, bot.isZombie ? 0x8f0b10 : 0xff3b3b, isHeadshot ? 14 : 8);

      const res = bot.takeDamage(dmg, dir, w.knockback * (isHeadshot ? 1.4 : 1.0));
      if (res === 'shielded') {
        this.effects.spawnImpact(h.point, 0x38bdf8, 8);
        sound.playHit(false);
        this.hud.triggerHitmarker(false, false);
        hitBot = true;
        break;
      }
      const killed = !!res;
      sound.playHit(isHeadshot);
      this.hud.triggerHitmarker(isHeadshot, killed);
      this.hud.spawnDamageNumber(dmg, isHeadshot);

      if (killed) {
        this._onPlayerKillBot(bot, w, isHeadshot, false, false, isWallbang);
      }
      hitBot = true;
      break;
    }

    if (!hitBot && solidWorldHit) {
      this.effects.spawnBulletDecal(solidWorldHit.point, solidWorldHit.normal, solidWorldHit.surfaceType || 'concrete');
      sound.playSurfaceImpact(solidWorldHit.surfaceType || 'concrete', solidWorldHit.point);
    }

    this.effects.spawnTracer(muzzleWorld, tracerEnd, w.tracerColor || 0xffd25a, w.type === 'sniper');
    if (this.onlineMode) {
      this.net.sendCombatPacket({
        type: 'shoot',
        sx: muzzleWorld.x,
        sy: muzzleWorld.y,
        sz: muzzleWorld.z,
        ex: tracerEnd.x,
        ey: tracerEnd.y,
        ez: tracerEnd.z,
        weaponId: w.id,
        team: this.player.team,
      });
    }
  }

  _performMelee(w, heavy) {
    this.fireTimer = 60 / (heavy ? w.heavyRpm : w.rpm);
    this.viewModel.triggerSlash(heavy);
    if (w.isZombieWeapon) {
      sound.playZombieHit();
      // Heavy RMB claw lunge leaps forward toward prey!
      if (heavy) {
        const horizFwd = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
        this.player.vel.addScaledVector(horizFwd, 6.2);
        if (this.player.onGround) this.player.vel.y = 4.6;
      }
    } else {
      sound.playShot(w.id, 1.0);
    }

    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const eye = this.playerEyePos;
    const reach = w.isZombieWeapon && heavy ? w.range + 0.55 : w.range;
    this.playerAvatar.triggerSlash();

    for (const bot of this.bots) {
      if (!bot.alive) continue;
      if (this.selectedMode !== 'ffa' && this.selectedMode !== 'gungame' && bot.team === this.player.team) continue;

      const botEye = bot.getEyePosition();
      const toBot = botEye.clone().sub(eye);
      const dist = toBot.length();
      if (dist <= reach) {
        const dot = toBot.normalize().dot(forward);
        if (dot > (w.isZombieWeapon ? 0.35 : 0.45) && this.mapWorld.hasLineOfSight(eye, botEye)) {
          // ZOMBIE PLAYER SCRATCHING HUMANS / HEROES!
          if (w.isZombieWeapon) {
            if (!bot.isHero) {
              // Normal human bot is INSTANTLY INFECTED into Phe Zombie!
              this._onPlayerInfectBot(bot);
            } else {
              // AI Hero has high HP — slash them down!
              const dmg = heavy ? w.heavyDamage : w.damage;
              const killed = bot.takeDamage(dmg, forward, w.knockback);
              sound.playHit(heavy);
              this.hud.triggerHitmarker(heavy, killed);
              this.hud.spawnDamageNumber(dmg, heavy);
              this.effects.spawnImpact(bot.getEyePosition(), 0xff2233, 14);
              if (killed) {
                this._onPlayerKillHeroBot(bot, w);
              }
            }
            continue;
          }

          // Normal Knife / Hero Blade melee
          const dmg = heavy ? w.heavyDamage : w.damage;
          const killed = bot.takeDamage(dmg, forward, w.knockback);
          sound.playHit(heavy);
          this.hud.triggerHitmarker(heavy, killed);
          this.hud.spawnDamageNumber(dmg, heavy);
          this.effects.spawnImpact(bot.getEyePosition(), w.isHeroWeapon ? 0xfacc15 : 0xff4444, 12);

          if (killed) {
            if (w.isHeroWeapon && bot.isZombie) {
              bot.isPermanentDead = true;
            }
            this._onPlayerKillBot(bot, w, false, true);
          }
          if (!w.isHeroWeapon) break;
        }
      }
    }
  }

  _onPlayerInfectBot(bot) {
    this.player.kills++;
    if (this.player.streakTimer > 0) this.player.streak++;
    else this.player.streak = 1;
    this.player.streakTimer = 6.0;

    bot.mutateToZombie(false);
    sound.playKill(this.player.streak, false, { isInfect: true });
    this.hud.triggerHitmarker(false, true);
    this.effects.spawnImpact(bot.getEyePosition(), 0x8f0b10, 14);
    this.hud.showKillmark(this.player.streak, { isInfect: true });
    this.hud.addKillfeed(this.player.name, 'zombie', 'LÂY NHIỄM', bot.name, 'zombie', false);
    this._checkZombieWinCondition();
  }

  _onPlayerKillHeroBot(bot, weaponDef) {
    this.player.kills++;
    if (this.player.streakTimer > 0) this.player.streak++;
    else this.player.streak = 1;
    this.player.streakTimer = 6.0;

    bot.isPermanentDead = true; // Hero falls permanently!
    sound.playKill(this.player.streak, true, { isHeroKill: true });
    this.hud.showKillmark(this.player.streak, { isHeroKill: true });
    this.hud.addKillfeed(this.player.name, 'zombie', weaponDef.shortName, bot.name, 'blue', true);
    this._checkZombieWinCondition();
  }

  _throwPlayerGrenade() {
    const w = this._currentWeapon();
    if (!w || w.type !== 'grenade') return;
    const st = this.ammoState[w.id];
    if (!st || st.mag <= 0) return;

    this.player.spawnShieldTimer = 0;
    st.mag--;
    this.fireTimer = 0.65;
    sound.playGrenadeThrow();
    sound.playRadio('fire_in_hole');

    const gType = w.grenadeType || 'he';
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const origin = this.playerEyePos.clone().addScaledVector(dir, 0.8);
    this.playerAvatar.triggerRecoil(0.9);
    this.effects.throwGrenade(
      origin,
      dir,
      this.player,
      (pos, owner, type) => {
        if (type === 'flash') this._handleFlashbang(pos, owner);
        else if (type === 'smoke') this._handleSmoke(pos);
        else this._handleExplosion(pos, owner);
      },
      gType
    );

    this._syncWeaponHUD();
    if (st.mag <= 0) {
      this._equipSlot(this.slots[0] ? 0 : 1, true);
    }
  }

  _onBotThrowGrenade(bot, targetPos, grenadeType = 'he') {
    const start = bot.getEyePosition();
    const dir = targetPos.clone().sub(start);
    dir.y += 2.2;
    if (dir.lengthSq() < 0.01) return;
    dir.normalize();
    this.effects.throwGrenade(
      start.clone().addScaledVector(dir, 0.8),
      dir,
      bot,
      (pos, owner, type) => {
        if (type === 'flash') this._handleFlashbang(pos, owner);
        else if (type === 'smoke') this._handleSmoke(pos);
        else this._handleExplosion(pos, owner);
      },
      grenadeType
    );
  }

  _handleSmoke(pos) {
    sound.playSmokePop();
  }

  _handleFlashbang(pos, owner) {
    const radius = 17.0;
    const flashOrigin = pos.clone().add(new THREE.Vector3(0, 0.35, 0));

    // Check player line-of-sight & look angle toward flashbang!
    if (this.player.alive) {
      const dist = this.playerEyePos.distanceTo(flashOrigin);
      if (dist < radius && this.mapWorld.hasLineOfSight(flashOrigin, this.playerEyePos)) {
        const camFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
        const toFlash = flashOrigin.clone().sub(this.playerEyePos).normalize();
        const facing = THREE.MathUtils.clamp((camFwd.dot(toFlash) + 0.35) / 1.35, 0.25, 1.0);
        const distFactor = 1 - dist / radius;
        const intensity = Math.min(1.0, distFactor * facing * 1.45);
        sound.playFlashbang(intensity);
        if (intensity > 0.2) {
          this.hud.triggerFlashbang(intensity);
        }
      } else if (dist < 28) {
        sound.playFlashbang(0.25);
      }
    }

    // Blind all bots in radius with line of sight!
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      if (owner && owner === this.player && this.selectedMode !== 'ffa' && this.selectedMode !== 'gungame' && bot.team === this.player.team) continue;
      const d = bot.pos.distanceTo(pos);
      if (d < radius && this.mapWorld.hasLineOfSight(flashOrigin, bot.getEyePosition())) {
        bot.applyBlind(3.4 * (1 - d / (radius * 1.3)));
        if (owner === this.player) {
          this.hud.triggerHitmarker(false, false);
        }
      }
    }
  }

  _handleExplosion(pos, owner = this.player) {
    const distToPlayer = pos.distanceTo(this.player.pos);
    sound.playExplosion(Math.max(0.25, 1 - distToPlayer / 55));
    if (distToPlayer < 16) {
      this.player.cameraShake = Math.max(this.player.cameraShake, (1 - distToPlayer / 16) * 0.45);
    }
    const radius = 8.5;
    const blastOrigin = pos.clone().add(new THREE.Vector3(0, 0.35, 0));

    // Enemy bot HE grenade can damage player!
    if (owner && owner !== this.player && this.player.alive && distToPlayer < radius) {
      if (this.selectedMode === 'ffa' || owner.team !== this.player.team) {
        if (this.mapWorld.hasLineOfSight(blastOrigin, this.playerEyePos)) {
          const factor = 1 - distToPlayer / radius;
          this._damagePlayer(85 * factor, owner.name, owner.team, 'HE', pos);
        }
      }
    }

    for (const bot of this.bots) {
      if (!bot.alive) continue;
      if (owner === this.player && this.selectedMode !== 'ffa' && this.selectedMode !== 'gungame' && bot.team === this.player.team) continue;
      if (owner && owner !== this.player && this.selectedMode !== 'ffa' && this.selectedMode !== 'gungame' && bot.team === owner.team) continue;
      const d = bot.pos.distanceTo(pos);
      if (d < radius && this.mapWorld.hasLineOfSight(blastOrigin, bot.getEyePosition())) {
        const factor = 1 - d / radius;
        const dmg = (bot.isZombie ? 420 : 165) * factor;
        const knockDir = bot.pos.clone().sub(pos).normalize();
        const killed = bot.takeDamage(dmg, knockDir, 14 * factor);
        if (owner === this.player) {
          this.hud.triggerHitmarker(false, killed);
          this.hud.spawnDamageNumber(dmg, false);
        }
        if (killed && owner === this.player) {
          this._onPlayerKillBot(bot, WEAPON_DEFS.grenade, false, false, true, false);
        }
      }
    }
  }

  // =========================================================================
  // KILL SCORING, ZOMBIE OUTBREAK, HERO MODE & SEARCH-AND-DESTROY C4
  // =========================================================================
  _onPlayerKillBot(bot, weaponDef, isHeadshot = false, isKnife = false, isGrenade = false, isWallbang = false, extraFlags = {}) {
    this.player.kills++;
    if (isHeadshot) this.player.headshots++;

    // Signature Weapon / Character Kill VFX burst!
    const vfxStyle = extraFlags.isUlt
      ? 'cyber'
      : weaponDef.id === 'm4a1'
        ? 'cyber'
        : weaponDef.id === 'awm'
          ? 'crimson'
          : this.selectedCharacter === 'shimo2024'
            ? 'frost'
            : 'gold';
    this.effects.spawnKillVfx(bot.pos, vfxStyle);

    // Charge Ultimate Energy & Skar King Rage Heal!
    if (!extraFlags.isUlt) {
      this.player.ultCharge = Math.min(100, this.player.ultCharge + (isHeadshot ? 36 : 26));
    }
    if (this.player.ultActiveTimer > 0 && this.selectedCharacter === 'skar_king') {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 35);
    }

    // Drop enemy primary weapon on the battlefield for tactical pickup!
    if (this.selectedMode !== 'gungame') this._spawnBotDroppedWeapon(bot);

    // Multi-kill streak window (7 seconds for satisfying Free Fire streaks!)
    const isFirstBlood = !this.firstBloodTaken;
    this.firstBloodTaken = true;
    if (this.player.streakTimer > 0) this.player.streak++;
    else this.player.streak = 1;
    this.player.streakTimer = 7.0;

    sound.playKill(this.player.streak, isHeadshot, {
      isFirstBlood,
      isKnife: isKnife && !weaponDef.isHeroWeapon,
      isGrenade,
      isHero: !!weaponDef.isHeroWeapon,
    });
    if (isWallbang && this.player.streak === 1 && !isFirstBlood) {
      sound.playRadio('wallbang');
    }
    this.hud.showKillmark(this.player.streak, {
      isFirstBlood,
      isHeadshot,
      isKnife: isKnife && !weaponDef.isHeroWeapon,
      isGrenade,
      isHero: !!weaponDef.isHeroWeapon,
      isWallbang,
      isBarrel: !!extraFlags.isBarrel,
      isUlt: !!extraFlags.isUlt,
    });
    this.hud.addKillfeed(this.player.name, this.player.team, weaponDef.shortName, bot.name, bot.team, isHeadshot, isWallbang);

    if (this.selectedMode === 'tdm') {
      this.blueScore++;
      bot.respawnTimer = 3.2;
      if (this.blueScore >= this.matchGoal) {
        this._triggerFinalKillSlowMo(true, `Vanguard ${this.blueScore} — ${this.redScore} Phantom`);
      }
    } else if (this.selectedMode === 'c4') {
      bot.isPermanentDead = true; // No mid-round respawn in Search & Destroy C4!
      this._checkC4Elimination();
    } else if (this.selectedMode === 'gungame') {
      bot.respawnTimer = 2.6;
      this.gungameTier++;
      if (this.gungameTier >= this.gungameLadder.length) {
        this._triggerFinalKillSlowMo(true, `Hoàn thành 7 cấp Đua Súng (${this.player.kills} mạng)!`);
      } else {
        const nextWpn = this.gungameLadder[this.gungameTier];
        this.slots[0] = nextWpn;
        const d = WEAPON_DEFS[nextWpn];
        if (d && d.magSize > 0) {
          this.ammoState[nextWpn] = { mag: d.magSize, reserve: d.maxReserve };
        }
        this._equipSlot(0, true);
        sound.playGungameLevelUp();
        this.hud.showBanner(`⚡ LÊN CẤP ${this.gungameTier + 1}/${this.gungameLadder.length}: ${d ? d.name : nextWpn.toUpperCase()}!`, 'hero-alert', 2200);
      }
    } else if (this.selectedMode === 'ffa') {
      bot.respawnTimer = 2.8;
      if (this.player.kills >= this.matchGoal) {
        this._triggerFinalKillSlowMo(true, `Bạn dẫn đầu với ${this.player.kills} mạng hạ gục!`);
      }
    } else if (this.selectedMode === 'zombie') {
      if (!bot.isPermanentDead) {
        bot.respawnTimer = 4.2;
      }
      this._checkZombieWinCondition();
    }
  }

  _triggerZombieOutbreak() {
    this.zombiePhase = 'active';
    sound.playZombieOutbreak();

    // Mutate 3 bots into the 3 iconic Truy Kich Horror Zombie archetypes!
    const candidates = this.bots.filter((b) => b.alive && !b.isZombie);
    const wave = [
      { isBoss: true, type: 'boss', name: 'ZOMBIE CHÚA HỦY DIỆT' },
      { isBoss: false, type: 'classic', name: 'ZOMBIE MÓNG VUỐT' },
      { isBoss: false, type: 'banshee', name: 'NỮ QUỶ BÓNG ĐÊM' },
    ];
    for (let i = 0; i < Math.min(wave.length, candidates.length); i++) {
      const idx = Math.floor(Math.random() * candidates.length);
      const chosen = candidates.splice(idx, 1)[0];
      chosen.mutateToZombie(wave[i].isBoss, wave[i].type);
      chosen.name = wave[i].name;
      this.hud.addKillfeed('VIRUS X', 'zombie', 'ĐỘT BIẾN', chosen.name, 'zombie', false);
    }

    this.hud.showBanner('VIRUS X ĐÃ BÙNG PHÁT! CẨN THẬN ZOMBIE MÓNG VUỐT & ZOMBIE CHÚA!', 'zombie-alert', 4000);
    this._spawnSupplyDrop();
  }

  _spawnSupplyDrop() {
    if (this.supplyDrops.length >= 2) return;
    const pts = this.mapWorld.supplyPoints;
    if (!pts.length) return;
    const p = pts[Math.floor(Math.random() * pts.length)].clone();
    p.y = this.mapWorld.getGroundHeight(p.x, p.z, p.y + 3.0);
    this.supplyDrops.push(new SupplyDrop(this.scene, p));
    this.hud.showBanner('HÒM TIẾP TẾ ĐÃ RƠI XUỐNG BẢN ĐỒ (XEM RADAR)!', 'hero-alert', 2500);
  }

  _transformToHero() {
    this.player.isHero = true;
    this.heroAvailable = false;
    this.player.maxHp = 600;
    this.player.hp = 600;
    this.player.armor = 100;
    this.slots[2] = 'heroblade';
    this.hud.setHeroPrompt(false);
    sound.playHeroTransform();
    this._equipSlot(2, true);
    this.hud.showBanner('BẠN ĐÃ HÓA THÂN ANH HÙNG! CHÉM ZOMBIE ĐỂ TIÊU DIỆT VĨNH VIỄN!', 'hero-alert', 3600);
  }

  _infectPlayer(attackerName) {
    this.player.team = 'zombie';
    this.player.isZombie = true;
    this.player.isHero = false;
    this.player.name = 'BẠN (ZOMBIE)';
    this.player.maxHp = 1200;
    this.player.hp = 1200;
    this.player.armor = 0;
    this.player.alive = true;
    this.player.zombieRageTimer = 0;
    this.player.zombieRageCooldown = 0;
    this._cancelAutoReload();
    this.heroAvailable = false;
    this.isAds = false;
    this.adsToggle = false;
    this.scopeLevel = 0;
    this.reloading = false;
    this._setCameraFov(78);
    this.hud.setScope(false);

    // Replace slots with Horror Zombie Claws!
    this.slots = ['zombieclaw', 'zombieclaw', 'zombieclaw', 'zombieclaw', 'zombieclaw', 'zombieclaw'];
    this._equipSlot(2, true);

    sound.playZombieOutbreak();
    this.hud.triggerDamageFlash(1.0);
    this.player.cameraShake = 0.4;
    this.hud.addKillfeed(attackerName, 'zombie', 'LÂY NHIỄM', this.player.name, 'zombie', false);
    this.hud.showBanner('BẠN ĐÃ HÓA ZOMBIE! HÃY SĂN ĐUỔI & TIÊU DIỆT PHE ANH HÙNG!', 'zombie-alert', 4200);
    this._checkZombieWinCondition();
  }

  _activateZombieRage() {
    this.player.zombieRageTimer = 4.5;
    this.player.zombieRageCooldown = 12.0;
    sound.playZombieGroan(1.0);
    this.hud.showBanner('CUỒNG NỘ ZOMBIE! TĂNG TỐC ĐỘ & LỰC BẬT NHẢY!', 'zombie-alert', 2200);
  }

  _checkZombieWinCondition() {
    if (this.selectedMode !== 'zombie' || this.zombiePhase !== 'active') return;
    const survivingHumanBots = this.bots.filter((b) => b.alive && !b.isZombie);
    const aliveHumans = (this.player.alive && !this.player.isZombie ? 1 : 0) + survivingHumanBots.length;
    const remainingZombies = (this.player.isZombie ? 1 : 0) + this.bots.filter((b) => b.isZombie && !b.isPermanentDead).length;

    // Auto-transform surviving human bots into AI ANH HÙNG (HEROES) when <= 3 humans remain (or right when player turns Zombie)!
    if (aliveHumans > 0 && (aliveHumans <= 3 || this.player.isZombie)) {
      const nonHeroHumans = survivingHumanBots.filter((b) => !b.isHero);
      const currentAiHeroes = survivingHumanBots.filter((b) => b.isHero).length;
      const maxAiHeroes = this.player.isZombie ? 3 : 2;
      let spawnedHero = false;
      for (const hBot of nonHeroHumans) {
        if (currentAiHeroes + (spawnedHero ? 1 : 0) >= maxAiHeroes) break;
        hBot.transformToHero();
        this.hud.addKillfeed('VANGUARD', 'blue', 'ANH HÙNG', hBot.name, 'blue', false);
        spawnedHero = true;
      }
      if (spawnedHero && this.player.isZombie) {
        sound.playHeroTransform();
        this.hud.showBanner('CHIẾN BINH CÒN LẠI ĐÃ HÓA ANH HÙNG! HÃY CÙNG ZOMBIE HẠ GỤC CHÚNG!', 'hero-alert', 3800);
      }
    }

    // Unlock Hero transformation for Human Player when <= 3 humans remain or player killed 4+ zombies!
    if (!this.player.isHero && !this.player.isZombie && this.player.alive && (aliveHumans <= 3 || this.player.kills >= 4)) {
      if (!this.heroAvailable) {
        this.heroAvailable = true;
        this.hud.setHeroPrompt(true, false);
      }
    }

    if (remainingZombies === 0) {
      this._endMatch(!this.player.isZombie, 'Tất cả Zombie đã bị Phe Anh Hùng tiêu diệt vĩnh viễn!');
    } else if (aliveHumans === 0) {
      this._endMatch(this.player.isZombie, this.player.isZombie
        ? 'Phe Zombie của bạn đã tiêu diệt toàn bộ Phe Anh Hùng!'
        : 'Virus X đã lây nhiễm toàn bộ Chiến Binh!');
    }
  }

  // =========================================================================
  // BOT COMBAT CALLBACKS
  // =========================================================================
  _onBotShoot(bot, target) {
    const dist = bot.pos.distanceTo(this.player.pos);
    sound.playShot(bot.primaryWeaponId || 'ak47', Math.max(0.08, 1 - dist / 55), bot.pos);

    const start = bot.getEyePosition();
    const hitChance = this.selectedDiff === 'easy' ? 0.22 : this.selectedDiff === 'hard' ? 0.52 : 0.34;
    const hit = Math.random() < hitChance;

    const end = target.eyePos.clone();
    if (!hit) {
      end.x += (Math.random() - 0.5) * 2.2;
      end.y += (Math.random() - 0.5) * 1.4;
      end.z += (Math.random() - 0.5) * 2.2;
    }
    const shootDir = end.clone().sub(start).normalize();
    const botMuzzle = start.clone().addScaledVector(shootDir, 0.75);
    botMuzzle.y -= 0.16;
    this.effects.spawnWorldMuzzleFlash(botMuzzle, shootDir, bot.team === 'blue' ? 0x7dd3fc : 0xffaa33, 0.78);
    this.effects.spawnTracer(botMuzzle, end, bot.team === 'blue' ? 0x38bdf8 : 0xff9b42);

    if (!hit) {
      // Show realistic wall spark & decal when a bot misses and hits map geometry!
      const wallMiss = this.mapWorld.raycast(botMuzzle, shootDir, 55, false);
      if (wallMiss) {
        this.effects.spawnBulletDecal(wallMiss.point, wallMiss.normal, wallMiss.surfaceType || 'concrete');
      }
      return;
    }

    const baseDmg = this.selectedDiff === 'easy' ? 9 : this.selectedDiff === 'hard' ? 18 : 13;
    const dmg = bot.isHero ? baseDmg * 3.4 : baseDmg;
    const wpnTag = bot.isHero ? 'HERO' : 'AR';
    if (target.isPlayer) {
      this._damagePlayer(dmg, bot.name, bot.team, wpnTag, bot.pos);
    } else if (target.botRef) {
      const victim = target.botRef;
      const res = victim.takeDamage(victim.isZombie ? dmg * 2.2 : dmg, end.sub(start).normalize(), victim.isZombie ? 3.5 : 0.2);
      const killed = res === true;
      if (killed) {
        bot.kills++;
        this.hud.addKillfeed(bot.name, bot.team, wpnTag, victim.name, victim.team, false);
        this._spawnBotDroppedWeapon(victim);
        if (this.selectedMode === 'tdm') {
          if (bot.team === 'blue') this.blueScore++;
          else this.redScore++;
          victim.respawnTimer = 3.2;
          if (this.blueScore >= this.matchGoal) this._endMatch(true, `Vanguard ${this.blueScore} — ${this.redScore} Phantom`);
          else if (this.redScore >= this.matchGoal) this._endMatch(false, `Vanguard ${this.blueScore} — ${this.redScore} Phantom`);
        } else if (this.selectedMode === 'c4') {
          victim.isPermanentDead = true;
          this._checkC4Elimination();
        } else if (this.selectedMode === 'ffa') {
          victim.respawnTimer = 2.8;
          if (bot.kills >= this.matchGoal) this._endMatch(false, `${bot.name} đã đạt ${bot.kills} mạng trước!`);
        } else if (this.selectedMode === 'zombie') {
          if (!victim.isPermanentDead) {
            victim.respawnTimer = 4.2;
          }
          this._checkZombieWinCondition();
        }
      }
    }
  }

  _onZombieScratch(zombie, target) {
    sound.playZombieHit();
    if (target.isPlayer) {
      if (this.player.isZombie) return;
      if (this.player.isHero) {
        // Hero can survive multiple zombie scratches!
        this._damagePlayer(85, zombie.name, 'zombie', 'CÀO');
      } else {
        // Normal human player gets INFECTED and turns into Phe Zombie to keep hunting Heroes!
        this._infectPlayer(zombie.name);
      }
    } else if (target.botRef && !target.botRef.isZombie) {
      const victim = target.botRef;
      if (victim.isHero) {
        // AI Hero has high HP and fights back!
        const killed = victim.takeDamage(95, victim.pos.clone().sub(zombie.pos).normalize(), 4.0);
        if (killed) {
          zombie.kills++;
          victim.isPermanentDead = true;
          this.hud.addKillfeed(zombie.name, 'zombie', 'HẠ ANH HÙNG', victim.name, 'blue', true);
          this._checkZombieWinCondition();
        }
      } else {
        // Normal bot gets infected and mutates into a Zombie!
        zombie.kills++;
        victim.mutateToZombie(false);
        this.hud.addKillfeed(zombie.name, 'zombie', 'LÂY NHIỄM', victim.name, 'zombie', false);
        this._checkZombieWinCondition();
      }
    }
  }

  _damagePlayer(rawDmg, killerName, killerTeam, weaponShort, attackerPos = null) {
    if (!this.player.alive) return;
    // Iconic Truy Kich Spawn Protection Shield blocks incoming spawn-kill damage!
    if (this.player.spawnShieldTimer > 0) {
      if (attackerPos) this.hud.showDamageDirection(attackerPos);
      return;
    }

    let dmg = rawDmg;
    const absorbRatio = this._hasUpgrade('kevlar_pro') ? 0.42 : 0.35;
    if (this.player.armor > 0) {
      const absorbed = Math.min(this.player.armor, dmg * absorbRatio);
      this.player.armor -= absorbed;
      dmg -= absorbed;
    }
    this.player.hp = Math.max(0, this.player.hp - dmg);
    sound.playHurt();
    this.hud.triggerDamageFlash(0.8);
    if (attackerPos) this.hud.showDamageDirection(attackerPos);
    this.player.cameraShake = 0.14;

    if (this.player.hp <= 0) {
      this._cancelAutoReload();
      this.player.alive = false;
      this.player.deaths++;
      this.player.streak = 0;
      this.quickBagOpen = false;
      this.hud.setQuickBagVisible(false);
      this.scopeLevel = 0;
      this.isAds = false;
      this.adsToggle = false;
      this._setCameraFov(this.settings.fov || 75);
      this.hud.setScope(false);
      this.viewModel.setVisible(false);
      this.playerAvatar.setVisible(false);
      this.hud.addKillfeed(killerName, killerTeam, weaponShort, this.player.name, this.player.team, false);

      if (this.selectedMode === 'c4') {
        this.hud.showBanner(`BẠN ĐÃ BỊ HẠ BỞI ${killerName} — ĐANG QUAN SÁT HẾT ROUND...`, 'zombie-alert', 3800);
        this._checkC4Elimination();
      } else if (this.selectedMode === 'zombie') {
        if (this.player.isZombie) {
          this.player.awaitingRespawnConfirm = true;
          this._clearInputs();
          if (document.pointerLockElement) document.exitPointerLock?.();
          this.hud.setRespawn(true, `Bị tiêu diệt bởi ${killerName} [${weaponShort}]`, 'Nhấn nút xác nhận hoặc phím Space để hồi sinh');
        } else {
          const otherHumans = this.bots.filter((b) => b.alive && !b.isZombie).length;
          if (otherHumans > 0) {
            this._infectPlayer(killerName);
          } else {
            this._checkZombieWinCondition();
          }
        }
      } else {
        if (this.selectedMode === 'tdm') {
          this.redScore++;
          if (this.redScore >= this.matchGoal) {
            this._endMatch(false, `Vanguard ${this.blueScore} — ${this.redScore} Phantom`);
            return;
          }
        }
        this.player.awaitingRespawnConfirm = true;
        this._clearInputs();
        if (document.pointerLockElement) document.exitPointerLock?.();
        this.hud.setRespawn(true, `Hạ bởi ${killerName} [${weaponShort}]`, 'Nhấn nút xác nhận hoặc phím Space để hồi sinh');
      }
    }
  }

  // =========================================================================
  // SEARCH & DESTROY C4 MODE (5v5 ROUND-BASED PLANT & DEFUSE!)
  // =========================================================================
  _resetC4State() {
    if (this._c4EndTimer !== null) {
      clearTimeout(this._c4EndTimer);
      this._c4EndTimer = null;
    }
    this._clearC4Mesh();
    this.c4.active = false;
    this.c4.planted = false;
    this.c4.site = null;
    this.c4.pos = null;
    this.c4.timer = 38;
    this.c4.beepAccum = 0;
    this.c4.plantProgress = 0;
    this.c4.defuseProgress = 0;
    this.c4.activePlanterId = null;
    this.c4.activeDefuserId = null;
    this.c4.roundEndTimer = 0;
  }

  _clearC4Mesh() {
    if (this.c4 && this.c4.mesh) {
      this.c4.mesh.traverse((o) => {
        if (o.isMesh) {
          if (o.geometry) o.geometry.dispose();
          if (o.material) o.material.dispose();
        }
      });
      this.scene.remove(this.c4.mesh);
      this.c4.mesh = null;
      this.c4.ledMat = null;
    }
  }

  _plantC4At(siteKey, pos, planterName) {
    if (this.c4.planted || this.c4.roundEndTimer > 0) return;
    this.c4.planted = true;
    this.c4.site = siteKey;
    this.c4.pos = pos.clone();
    this.c4.pos.y = this.mapWorld.getGroundHeight(pos.x, pos.z, pos.y + 1.2);
    this.c4.timer = 38.0;
    this.c4.beepAccum = 0;
    this.c4.plantProgress = 0;

    // Build visible 3D blinking C4 charge on the bomb site!
    this._clearC4Mesh();
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.14, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x3f4c34, roughness: 0.65, metalness: 0.25 })
    );
    body.position.y = 0.08;
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.03, 0.09),
      new THREE.MeshBasicMaterial({ color: 0x111827 })
    );
    screen.position.set(0.05, 0.16, 0);
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), ledMat);
    led.position.set(-0.08, 0.17, 0);
    g.add(body, screen, led);
    g.position.copy(this.c4.pos);
    this.scene.add(g);
    this.c4.mesh = g;
    this.c4.ledMat = ledMat;

    sound.playRadio('bomb_planted');
    this.hud.addKillfeed(planterName, this.c4.attackerTeam, 'ĐẶT C4', `SITE ${siteKey}`, 'red', false);
    this.hud.showBanner(`💣 BOM C4 ĐÃ ĐƯỢC ĐẶT TẠI SITE ${siteKey}! NỔ SAU 38 GIÂY!`, 'zombie-alert', 3400);
  }

  _defuseC4(defuserName) {
    if (!this.c4.planted || this.c4.roundEndTimer > 0) return;
    const defenderTeam = this.c4.attackerTeam === 'red' ? 'blue' : 'red';
    sound.playRadio('bomb_defused');
    this.hud.addKillfeed(defuserName, defenderTeam, 'GỠ C4', `SITE ${this.c4.site}`, 'blue', false);
    this._endC4Round(defenderTeam, `BOM C4 ĐÃ ĐƯỢC GỠ BỞI ${defuserName}!`);
  }

  _detonateC4() {
    if (!this.c4.planted || this.c4.roundEndTimer > 0) return;
    const pos = this.c4.pos.clone();
    this.effects.spawnExplosion(pos);
    this.effects.spawnExplosion(pos.clone().add(new THREE.Vector3(1.5, 1.2, 0)));
    sound.playExplosion();
    this.player.cameraShake = 0.7;
    this._clearC4Mesh();
    this._endC4Round(this.c4.attackerTeam, `BOM C4 TẠI SITE ${this.c4.site} ĐÃ PHÁT NỔ!`);
  }

  _checkC4Elimination() {
    if (!this.c4.active || this.c4.roundEndTimer > 0) return;
    const blueAlive = (this.player.alive && this.player.team === 'blue' ? 1 : 0) + this.bots.filter((b) => b.alive && b.team === 'blue').length;
    const redAlive = (this.player.alive && this.player.team === 'red' ? 1 : 0) + this.bots.filter((b) => b.alive && b.team === 'red').length;

    const defenderTeam = this.c4.attackerTeam === 'red' ? 'blue' : 'red';
    if (this.c4.attackerTeam === 'red' && redAlive === 0 && !this.c4.planted) {
      this._endC4Round('blue', 'TOÀN BỘ PHE ĐẶT BOM ĐÃ BỊ TIÊU DIỆT!');
    } else if (this.c4.attackerTeam === 'blue' && blueAlive === 0 && !this.c4.planted) {
      this._endC4Round('red', 'TOÀN BỘ PHE ĐẶT BOM ĐÃ BỊ TIÊU DIỆT!');
    } else if (defenderTeam === 'blue' && blueAlive === 0) {
      this._endC4Round('red', 'TOÀN BỘ PHE PHÒNG THỦ ĐÃ BỊ TIÊU DIỆT!');
    } else if (defenderTeam === 'red' && redAlive === 0) {
      this._endC4Round('blue', 'TOÀN BỘ PHE PHÒNG THỦ ĐÃ BỊ TIÊU DIỆT!');
    }
  }

  _endC4Round(winnerTeam, reasonText) {
    if (this.c4.roundEndTimer > 0) return;
    if (winnerTeam === 'blue') this.blueScore++;
    else this.redScore++;

    sound.playRadio(winnerTeam === 'blue' ? 'ct_win' : 't_win');
    const winLabel = winnerTeam === 'blue' ? 'VANGUARD THẮNG ROUND!' : 'PHANTOM THẮNG ROUND!';
    this.hud.showBanner(`${winLabel} — ${reasonText}`, winnerTeam === 'blue' ? 'hero-alert' : 'zombie-alert', 3200);

    if (this.blueScore >= this.c4.maxWins || this.redScore >= this.c4.maxWins) {
      const playerWon = (this.player.team === 'blue' && this.blueScore >= this.c4.maxWins) ||
        (this.player.team === 'red' && this.redScore >= this.c4.maxWins);
      if (this._c4EndTimer !== null) clearTimeout(this._c4EndTimer);
      this._c4EndTimer = setTimeout(() => {
        this._c4EndTimer = null;
        if (this.state === 'playing' && this.selectedMode === 'c4') {
          this._endMatch(playerWon, `Đặt Bom C4 • Vanguard ${this.blueScore} — ${this.redScore} Phantom`);
        }
      }, 2200);
      this.c4.roundEndTimer = 99;
      return;
    }

    this.c4.roundEndTimer = 3.2;
  }

  _startNextC4Round() {
    this.c4.round++;
    this.c4.planted = false;
    this.c4.site = null;
    this.c4.pos = null;
    this.c4.timer = 38;
    this.c4.plantProgress = 0;
    this.c4.defuseProgress = 0;
    this.c4.roundEndTimer = 0;
    this._clearC4Mesh();
    for (const dw of this.droppedWeapons) dw.dispose();
    this.droppedWeapons = [];
    this.effects.clear();
    this.matchTime = 115;

    // Halftime side switch at Round 4!
    if (this.c4.round === 4 && !this.c4.swappedSides) {
      this.c4.swappedSides = true;
      this.c4.attackerTeam = this.c4.attackerTeam === 'red' ? 'blue' : 'red';
      sound.playRadio('switch_sides');
      const nowAtk = this.player.team === this.c4.attackerTeam;
      this.hud.showBanner(
        nowAtk ? '🔄 ĐỔI PHE GIỮA TRẬN! BẠN CHUYỂN SANG PHE ĐẶT BOM C4!' : '🔄 ĐỔI PHE GIỮA TRẬN! BẠN CHUYỂN SANG PHE PHÒNG THỦ!',
        'hero-alert',
        3400
      );
    } else {
      const isAtk = this.player.team === this.c4.attackerTeam;
      this.hud.showBanner(
        isAtk ? `ROUND ${this.c4.round} — TỚI SITE A HOẶC B ĐỂ ĐẶT BOM C4!` : `ROUND ${this.c4.round} — PHÒNG THỦ SITE A & B!`,
        '',
        2800
      );
      sound.playRadio('round_start');
    }

    this._respawnPlayer();
    for (const b of this.bots) {
      b.isPermanentDead = false;
      b.c4SiteTarget = Math.random() < 0.5 ? 'A' : 'B';
      b.respawn(this._pickSpawn(b.team), 1.0);
    }
  }

  _updateC4Mode(dt) {
    if (!this.c4.active) return;

    if (this.c4.roundEndTimer > 0) {
      this.c4.roundEndTimer -= dt;
      this.hud.updateC4Hud(this.c4, this.player.team, '', 0);
      if (this.c4.roundEndTimer <= 0) {
        this._startNextC4Round();
      }
      return;
    }

    // Planted C4 countdown + accelerating iconic BEEP!
    if (this.c4.planted) {
      this.c4.timer -= dt;
      const urgency = THREE.MathUtils.clamp(1 - this.c4.timer / 38, 0, 1);
      const interval = THREE.MathUtils.lerp(1.05, 0.14, urgency * urgency);
      this.c4.beepAccum += dt;
      if (this.c4.beepAccum >= interval) {
        this.c4.beepAccum = 0;
        sound.playC4Beep(urgency);
      }
      if (this.c4.ledMat) {
        this.c4.ledMat.color.setHex(this.c4.beepAccum < interval * 0.4 ? 0xff2222 : 0x330505);
      }
      if (this.c4.timer <= 0) {
        this._detonateC4();
        return;
      }
    }

    // Player Hold [E] to Plant or Defuse C4!
    let actionLabel = '';
    let actionProg = 0;
    const holdingE = !!(this.keys.KeyE && this.player.alive);
    const isAttacker = this.player.team === this.c4.attackerTeam;

    if (holdingE && isAttacker && !this.c4.planted && this.mapWorld.bombSites) {
      let inSite = null;
      for (const key of ['A', 'B']) {
        const s = this.mapWorld.bombSites[key];
        if (s && Math.hypot(this.player.pos.x - s.pos.x, this.player.pos.z - s.pos.z) <= s.radius) {
          inSite = key;
          break;
        }
      }
      if (inSite) {
        this.c4.plantProgress += dt / 3.2;
        actionLabel = `ĐANG CÀI BOM C4 TẠI SITE ${inSite}...`;
        actionProg = this.c4.plantProgress;
        if (this.c4.plantProgress >= 1.0) {
          this._plantC4At(inSite, this.player.pos, this.player.name);
        }
      } else {
        this.c4.plantProgress = 0;
      }
    } else {
      this.c4.plantProgress = Math.max(0, this.c4.plantProgress - dt * 2);
    }

    if (holdingE && !isAttacker && this.c4.planted && this.c4.pos) {
      const dist = Math.hypot(this.player.pos.x - this.c4.pos.x, this.player.pos.z - this.c4.pos.z);
      if (dist <= 3.0) {
        this.c4.defuseProgress += dt / 4.2;
        actionLabel = `ĐANG GỠ BOM C4 TẠI SITE ${this.c4.site}...`;
        actionProg = this.c4.defuseProgress;
        if (this.c4.defuseProgress >= 1.0) {
          this._defuseC4(this.player.name);
        }
      } else {
        this.c4.defuseProgress = 0;
      }
    } else if (!holdingE) {
      this.c4.defuseProgress = Math.max(0, this.c4.defuseProgress - dt * 2);
    }

    this.hud.updateC4Hud(this.c4, this.player.team, actionLabel, actionProg);
  }

  // =========================================================================
  // MAIN FRAME UPDATE
  // =========================================================================
  _positionCamera(dt) {
    this.player.cameraShake = Math.max(0, this.player.cameraShake - dt * 1.8);
    const shakePitch = (Math.random() - 0.5) * this.player.cameraShake * 0.08;
    const shakeYaw = (Math.random() - 0.5) * this.player.cameraShake * 0.08;
    const shakeY = (Math.random() - 0.5) * this.player.cameraShake * 0.08;

    this.playerEyePos.set(this.player.pos.x, this.player.pos.y + this.player.eyeHeight, this.player.pos.z);
    const slideRoll = this.player.slideTimer > 0 ? 0.11 * Math.min(1, this.player.slideTimer * 3) : 0;
    this.camera.rotation.set(this.player.pitch + shakePitch, this.player.yaw + shakeYaw, slideRoll, 'YXZ');

    const inTps = this.cameraMode === 'tps' && this.scopeLevel === 0;
    if (inTps) {
      const charDef = this.playerAvatar.activeDef || CHARACTER_DEFS.godzilla2021;
      const anchorY = this.player.crouching ? charDef.cameraHeight * 0.74 : charDef.cameraHeight;
      const anchor = new THREE.Vector3(this.player.pos.x, this.player.pos.y + anchorY, this.player.pos.z);

      const camFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion).normalize();

      const adsZoom = this.isAds ? 0.56 : 1.0;
      const targetDist = (charDef.cameraDist || 4.0) * adsZoom;
      const rightOff = (charDef.cameraRight || 0.7) * (this.isAds ? 0.85 : 1.0);

      const desired = anchor
        .clone()
        .addScaledVector(camFwd, -targetDist)
        .addScaledVector(camRight, rightOff);

      // Spring-arm wall raycast so 3rd-person camera NEVER clips through walls or roofs!
      const toCam = desired.sub(anchor);
      const desiredLen = toCam.length();
      const toCamDir = toCam.divideScalar(Math.max(0.001, desiredLen));
      const camHit = this.mapWorld.raycast(anchor, toCamDir, desiredLen + 0.25, false);
      const safeLen = camHit ? Math.max(0.5, camHit.distance - 0.3) : desiredLen;

      if (safeLen < this.tpsCurrentDist) {
        this.tpsCurrentDist = safeLen;
      } else {
        this.tpsCurrentDist = THREE.MathUtils.lerp(this.tpsCurrentDist, safeLen, Math.min(1, dt * 10));
      }

      this.camera.position.copy(anchor).addScaledVector(toCamDir, this.tpsCurrentDist);
      this.camera.position.y = Math.max(this.player.pos.y + 0.35, this.camera.position.y + shakeY);

      this.viewModel.setVisible(false);
      this.playerAvatar.setVisible(true);
      const curW = this._currentWeapon();
      const relRatio = this.reloading && curW ? this.reloadTimer / Math.max(0.1, curW.reloadTime) : 0;
      this.playerAvatar.update(
        dt,
        this.player.pos,
        this.player.yaw,
        this.player.vel,
        this.player.onGround,
        this.player.crouching,
        this.player.pitch,
        this.reloading,
        relRatio
      );
    } else {
      this.camera.position.set(this.playerEyePos.x, this.playerEyePos.y + shakeY, this.playerEyePos.z);
      this.playerAvatar.setVisible(false);
      this.viewModel.setVisible(this.scopeLevel === 0);
    }
    return inTps;
  }

  _updatePlayer(dt) {
    if (!this.player.alive) {
      // In C4 Search & Destroy mode, smoothly spectate a living teammate until the round finishes!
      if (this.selectedMode === 'c4') {
        const mate = this.bots.find((b) => b.alive && b.team === this.player.team) || this.bots.find((b) => b.alive);
        if (mate) {
          const targetCam = mate.pos.clone().add(new THREE.Vector3(-Math.sin(mate.yaw) * 3.8, 2.6, -Math.cos(mate.yaw) * 3.8));
          this.camera.position.lerp(targetCam, Math.min(1, dt * 6));
          this.camera.lookAt(mate.pos.x, mate.pos.y + 1.4, mate.pos.z);
        }
      }
      return;
    }

    const w = this._currentWeapon();

    // Movement input (prevent uncrouching into low ceilings/overhangs!)
    const wantsCrouch = !!(this.keys.ControlLeft || this.keys.ControlRight || this.keys.KeyC) || this.player.slideTimer > 0;
    if (wantsCrouch) {
      this.player.crouching = true;
    } else if (this.player.crouching) {
      if (this.mapWorld.canStandAt(this.player.pos, 0.48, 1.75)) {
        this.player.crouching = false;
      }
    }
    this.player.walking = !!(this.keys.ShiftLeft || this.keys.ShiftRight);

    // Tactical Slide & Ultimate Timers
    if (this.player.slideCooldown > 0) this.player.slideCooldown = Math.max(0, this.player.slideCooldown - dt);
    if (this.player.ultActiveTimer > 0) this.player.ultActiveTimer = Math.max(0, this.player.ultActiveTimer - dt);
    if (this.player.empRevealTimer > 0) this.player.empRevealTimer = Math.max(0, this.player.empRevealTimer - dt);
    if (!this.player.isZombie && this.player.ultCharge < 100) {
      this.player.ultCharge = Math.min(100, this.player.ultCharge + dt * 1.45);
    }
    const ultNames = {
      godzilla2021: 'ATOMIC PULSE',
      godzilla2024: 'EVOLVED PULSE',
      shimo2024: 'FROST NOVA',
      skar_king: 'RAGE DASH',
      wukong: 'PHÂN THÂN',
      vanguard: 'EMP RADAR',
    };
    this.hud.updateUltimate(
      this.player.ultCharge,
      ultNames[this.selectedCharacter] || 'TUYỆT CHIÊU',
      this.player.ultCharge >= 100 && !this.player.isZombie,
      Math.max(this.player.ultActiveTimer, this.player.empRevealTimer)
    );

    const forward = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
    const right = new THREE.Vector3(Math.cos(this.player.yaw), 0, -Math.sin(this.player.yaw));
    const wish = new THREE.Vector3();
    if (this.keys.KeyW) wish.add(forward);
    if (this.keys.KeyS) wish.sub(forward);
    if (this.keys.KeyD) wish.add(right);
    if (this.keys.KeyA) wish.sub(right);
    if (wish.lengthSq() > 0) wish.normalize();

    // Zombie Rage skill timers & HUD prompt
    if (this.player.isZombie) {
      if (this.player.zombieRageTimer > 0) this.player.zombieRageTimer = Math.max(0, this.player.zombieRageTimer - dt);
      if (this.player.zombieRageCooldown > 0) this.player.zombieRageCooldown = Math.max(0, this.player.zombieRageCooldown - dt);
      if (this.player.zombieRageTimer > 0) {
        this.hud.setHeroPrompt(true, true, `CUỒNG NỘ ZOMBIE ĐANG KÍCH HOẠT (${this.player.zombieRageTimer.toFixed(1)}s)`);
      } else if (this.player.zombieRageCooldown <= 0) {
        this.hud.setHeroPrompt(true, true, '<span class="keycap">E</span> KÍCH HOẠT <strong>CUỒNG NỘ ZOMBIE</strong> (+38% TỐC ĐỘ)');
      } else {
        this.hud.setHeroPrompt(false, true);
      }
    }

    let baseSpeed = 7.4 * w.moveMult;
    if (this.player.isZombie && this.player.zombieRageTimer > 0) baseSpeed *= 1.38;
    if (this.player.crouching && this.player.onGround && this.player.bhopChain === 0) baseSpeed *= 0.56;
    else if (this.player.walking) baseSpeed *= 0.58;
    if (this.scopeLevel > 0) baseSpeed *= 0.65;
    else if (this.isAds) baseSpeed *= 0.74;

    // Bunny Hop ("Nhảy ếch") timers & momentum multiplier
    if (this.player.jumpBufferTimer > 0) this.player.jumpBufferTimer -= dt;
    if (this.player.onGround) {
      if (!this.player.wasOnGround) {
        // Just landed! Start generous grace window to chain the next frog hop!
        this.player.bhopGraceTimer = 0.24;
      }
      if (this.player.bhopGraceTimer > 0) {
        this.player.bhopGraceTimer -= dt;
      } else if (this.player.bhopChain > 0) {
        this.player.bhopChain = 0;
      }
    }
    this.player.wasOnGround = this.player.onGround;

    const bhopMult = 1 + Math.min(this.player.bhopChain, 4) * 0.12; // Up to 1.48x speed!
    const targetSpeed = baseSpeed * bhopMult;

    // Snappy ground accel + Tactical Slide boost + Air-Strafe momentum preservation!
    if (this.player.slideTimer > 0) {
      this.player.slideTimer = Math.max(0, this.player.slideTimer - dt);
      const slideSpd = 6.2 + (this.player.slideTimer / 0.56) * 5.6;
      this.player.vel.x = this.player.slideDir.x * slideSpd;
      this.player.vel.z = this.player.slideDir.z * slideSpd;
    } else if (this.player.onGround) {
      // During the brief bhop landing grace window, reduce friction so speed carries smoothly!
      const accel = this.player.bhopGraceTimer > 0 && this.player.bhopChain > 0 ? 5.5 : 14;
      this.player.vel.x = THREE.MathUtils.lerp(this.player.vel.x, wish.x * targetSpeed, Math.min(1, dt * accel));
      this.player.vel.z = THREE.MathUtils.lerp(this.player.vel.z, wish.z * targetSpeed, Math.min(1, dt * accel));
    } else {
      // Classic Air-Strafe steering without losing momentum
      if (wish.lengthSq() > 0) {
        const curSpd = Math.hypot(this.player.vel.x, this.player.vel.z);
        const airTarget = Math.max(curSpd, targetSpeed);
        const airControl = 4.2;
        this.player.vel.x = THREE.MathUtils.lerp(this.player.vel.x, wish.x * airTarget, Math.min(1, dt * airControl));
        this.player.vel.z = THREE.MathUtils.lerp(this.player.vel.z, wish.z * airTarget, Math.min(1, dt * airControl));
      }
    }

    // Jump & Nhảy Ếch (Bunny Hop + Crouch-Frog Jump!)
    const wantsJump = this.player.jumpBufferTimer > 0 || (this.keys.Space && this.player.bhopChain > 0);
    if (wantsJump && this.player.onGround) {
      const horizNow = Math.hypot(this.player.vel.x, this.player.vel.z);
      if (this.player.bhopGraceTimer > 0 && horizNow > 3.2 && wish.lengthSq() > 0) {
        // Chained Bunny Hop!
        this.player.bhopChain = Math.min(4, this.player.bhopChain + 1);
        const boostSpeed = baseSpeed * (1 + this.player.bhopChain * 0.12);
        this.player.vel.x = wish.x * boostSpeed;
        this.player.vel.z = wish.z * boostSpeed;
        sound.playBunnyHop(this.player.bhopChain);
      } else if (this.player.crouching && wish.lengthSq() > 0) {
        // Crouch Frog-Hop kickoff ("Nhảy ếch ngồi"!)
        this.player.bhopChain = 1;
        const boostSpeed = baseSpeed * 1.12;
        this.player.vel.x = wish.x * boostSpeed;
        this.player.vel.z = wish.z * boostSpeed;
        sound.playBunnyHop(1);
      } else {
        this.player.bhopChain = 0;
      }

      const crouchBonus = this.player.crouching ? 0.85 : 0; // Crouch-jump reaches higher crates!
      const baseJump = this.player.isHero ? 9.2 : this.player.isZombie ? (this.player.zombieRageTimer > 0 ? 9.6 : 8.7) : 8.0;
      this.player.vel.y = baseJump + crouchBonus;
      this.player.onGround = false;
      this.player.jumpBufferTimer = 0;
      this.player.bhopGraceTimer = 0;
    }

    // Spawn Protection Shield & Quick Base Bag window timers
    if (this.player.spawnShieldTimer > 0) {
      this.player.spawnShieldTimer = Math.max(0, this.player.spawnShieldTimer - dt);
    }
    this.hud.setSpawnShield(this.player.spawnShieldTimer);
    if (this.player.baseBagTimer > 0) {
      this.player.baseBagTimer = Math.max(0, this.player.baseBagTimer - dt);
    }
    if (this.quickBagOpen && this.player.baseBagTimer <= 0 && this.player.pos.distanceTo(this.player.spawnPos) > 10.5) {
      this.quickBagOpen = false;
      this.hud.setQuickBagVisible(false);
    }

    // Smooth FOV zoom for ADS (Sniper scope sets exact FOV directly)
    if (this.scopeLevel === 0) {
      const baseFov = this.player.isZombie ? Math.min(100, (this.settings.fov || 75) + 4) : (this.settings.fov || 75);
      const targetFov = this.isAds && w.adsFov ? w.adsFov : baseFov + Math.min(this.player.bhopChain, 4) * 1.8;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this._setCameraFov(THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 13)));
      }
    }

    // Gravity & anti-clipping substepped capsule collision (0.48m radius prevents wall-clipping in FPS & TPS!)
    this.player.vel.y -= 21 * dt;
    const height = this.player.crouching ? 1.25 : 1.75;
    this.player.onGround = this.mapWorld.moveEntity(this.player.pos, this.player.vel, dt, 0.48, height, 0.52);

    // Smooth crouch eye height
    const targetEye = this.player.crouching ? 1.12 : 1.62;
    this.player.eyeHeight = THREE.MathUtils.lerp(this.player.eyeHeight, targetEye, Math.min(1, dt * 14));

    // Footsteps
    const horizSpeed = Math.hypot(this.player.vel.x, this.player.vel.z);
    if (this.player.onGround && horizSpeed > 1.2 && !this.player.walking && !this.player.crouching) {
      this.player.stepDist += horizSpeed * dt;
      if (this.player.stepDist > 2.3) {
        this.player.stepDist = 0;
        sound.playFootstep(0.08);
      }
    }

    // Camera position & rotation (FPS or Anti-Wall-Clipping 3rd-Person Over-the-Shoulder!)
    const inTps = this._positionCamera(dt);

    // Tactical Laser Dot Sight raycast when Flashlight/Laser [L] is ON!
    if (this.laserDot) {
      if (this.flashlightOn && this.player.alive && this.scopeLevel === 0) {
        const lDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
        const lHit = this.mapWorld.raycast(this.camera.position, lDir, 65, false);
        if (lHit) {
          this.laserDot.position.copy(lHit.point).addScaledVector(lDir, -0.04);
          this.laserDot.scale.setScalar(THREE.MathUtils.clamp(lHit.distance * 0.065, 0.45, 2.2));
          this.laserDot.visible = true;
        } else {
          this.laserDot.visible = false;
        }
      } else {
        this.laserDot.visible = false;
      }
    }

    // Weapon timers & Auto-fire
    if (this.fireTimer > 0) this.fireTimer -= dt;
    if (this.player.streakTimer > 0) this.player.streakTimer -= dt;
    this.bloomSpread = Math.max(0, this.bloomSpread - dt * 0.14);

    if (this.mouseLeft && w.auto && this.fireTimer <= 0) {
      this._tryPrimaryAction();
    }

    // Reload progress + synchronized Foley stage sounds (Mag In + Bolt Rack!)
    if (this.reloading) {
      this.reloadTimer += dt;
      const ratio = this.reloadTimer / w.reloadTime;
      if (this._reloadStage < 2 && ratio >= 0.52) {
        this._reloadStage = 2;
        sound.playReloadStage('magIn', w.id);
      }
      if (this._reloadStage < 3 && ratio >= 0.72) {
        this._reloadStage = 3;
        sound.playReloadStage('boltRack', w.id);
      }
      this.hud.updateReload(true, ratio);
      if (this.reloadTimer >= w.reloadTime) {
        const st = this.ammoState[w.id];
        const need = w.magSize - st.mag;
        const take = Math.min(need, st.reserve);
        st.mag += take;
        st.reserve -= take;
        this.reloading = false;
        this._reloadStage = 0;
        this.hud.updateReload(false, 0);
        this._syncWeaponHUD();
        // If player is still holding Right-Click while reload finished, enter ADS seamlessly!
        if (this.mouseRight && w.adsFov) {
          this.isAds = true;
          sound.playAds(true);
        }
      }
    } else {
      this.hud.updateReload(false, 0);
    }

    // Viewmodel & Crosshair updates (pass full motion context for sprint, strafe roll, jump & landing animations!)
    const localRightSpeed = this.player.vel.x * right.x + this.player.vel.z * right.z;
    this.viewModel.update(
      dt,
      horizSpeed,
      this.reloading,
      this.reloadTimer / Math.max(0.1, w.reloadTime),
      this.mouseLeft && !this.reloading,
      this.isAds,
      {
        onGround: this.player.onGround,
        velY: this.player.vel.y,
        localRightSpeed,
        isCrouching: this.player.crouching,
      }
    );
    const chGap = 5 + this.bloomSpread * 380 + (horizSpeed > 1 ? 6 : 0) - (this.player.crouching ? 2 : 0);
    // Keep precision crosshair visible whenever not in full-screen sniper scope (tight crimson dot in ADS!)
    const showCrosshair = this.scopeLevel === 0;
    this.hud.updateCrosshair(chGap, showCrosshair, this.isAds);

    // Vitals HUD + Bunny Hop speed badge + Zombie Vision
    const rageMult = this.player.isZombie && this.player.zombieRageTimer > 0 ? 1.38 : 1.0;
    const speedPct = Math.round(w.moveMult * bhopMult * rageMult * 100);
    const stanceTxt = this.player.isZombie
      ? `${this.player.zombieRageTimer > 0 ? 'ZOMBIE CUỒNG NỘ' : 'PHE ZOMBIE'} | ${speedPct}% TỐC ĐỘ`
      : this.player.isHero
        ? `ANH HÙNG | ${speedPct}% TỐC ĐỘ`
        : `${this.isAds ? 'NGẮM BẮN (ADS)' : this.player.crouching ? 'NGỒI' : this.player.walking ? 'ĐI ÊM' : 'CHẠY'} | ${speedPct}% TỐC ĐỘ`;
    this.hud.updateVitals(
      this.player.hp,
      this.player.maxHp,
      this.player.armor,
      stanceTxt,
      this.player.isHero,
      this.player.bhopChain,
      speedPct,
      this.player.isZombie,
      this.player.zombieRageTimer > 0
    );

    // Dropped Weapon Pickups on battlefield (Auto-pickup if primary empty, or press [E] to swap!)
    let closestDrop = null;
    let closestDropDist = 2.3;
    for (let i = this.droppedWeapons.length - 1; i >= 0; i--) {
      const dw = this.droppedWeapons[i];
      if (!dw.update(dt, this.elapsed)) {
        dw.dispose();
        this.droppedWeapons.splice(i, 1);
        continue;
      }
      if (!this.player.isZombie && !this.player.isHero && dw.pickupDelay <= 0) {
        const d = dw.pos.distanceTo(this.player.pos);
        if (d < 1.35 && !this.slots[0]) {
          this._pickupDroppedWeapon(dw);
          continue;
        }
        if (d < closestDropDist) {
          closestDropDist = d;
          closestDrop = dw;
        }
      }
    }
    this.nearPickup = closestDrop;
    if (closestDrop) {
      this.hud.setPickupPrompt(true, `<span class="keycap">E</span> NHẶT <strong>${closestDrop.def.name}</strong> (${closestDrop.mag}/${closestDrop.reserve})`);
    } else {
      this.hud.setPickupPrompt(false);
    }

    // Supply Drop pickups (Only Human/Hero players can pick up human supply crates!)
    for (let i = this.supplyDrops.length - 1; i >= 0; i--) {
      const drop = this.supplyDrops[i];
      drop.update(dt, this.elapsed);
      if (!this.player.isZombie && drop.pos.distanceTo(this.player.pos) < 1.85) {
        sound.playPickup();
        // Refill all weapons & boost HP/Armor + grenades!
        for (const id of Object.keys(this.ammoState)) {
          const def = WEAPON_DEFS[id];
          this.ammoState[id].mag = def.magSize;
          this.ammoState[id].reserve = def.maxReserve;
        }
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 60);
        this.player.armor = 100;
        this._syncWeaponHUD();
        this.hud.showBanner('ĐÃ NHẶT HÒM TIẾP TẾ! ĐẦY ĐẠN + HỒI MÁU & GIÁP!', 'hero-alert', 2400);
        drop.dispose();
        this.supplyDrops.splice(i, 1);
      }
    }
  }

  _updateMatchLogic(dt) {
    // Match Timer
    if (this.selectedMode === 'c4') {
      this._updateC4Mode(dt);
      if (this.c4.roundEndTimer <= 0 && !this.c4.planted) {
        this.matchTime -= dt;
        if (this.matchTime <= 0) {
          const defTeam = this.c4.attackerTeam === 'red' ? 'blue' : 'red';
          this._endC4Round(defTeam, 'HẾT GIỜ ROUND — PHE PHÒNG THỦ GIỮ VỮNG SITE!');
        }
      }
    } else {
      this.matchTime -= dt;
      if (this.matchTime <= 0) {
        if (this.selectedMode === 'zombie') {
          this._endMatch(!this.player.isZombie, this.player.isZombie
            ? 'Hết giờ! Phe Chiến Binh & Anh Hùng đã sống sót!'
            : 'Chiến Binh đã sống sót vượt qua thảm họa Virus X!');
        } else if (this.selectedMode === 'tdm') {
          this._endMatch(this.blueScore >= this.redScore, `Hết giờ! Vanguard ${this.blueScore} — ${this.redScore} Phantom`);
        } else {
          const topBot = Math.max(0, ...this.bots.map((b) => b.kills));
          this._endMatch(this.player.kills >= topBot, `Hết giờ! Bạn đạt ${this.player.kills} mạng (Top Bot: ${topBot})`);
        }
        return;
      }
    }

    // Zombie countdown & supply drop timer
    if (this.selectedMode === 'zombie') {
      if (this.zombiePhase === 'prep') {
        this.zombiePrepTimer -= dt;
        if (this.zombiePrepTimer <= 0) {
          this._triggerZombieOutbreak();
        }
      } else {
        this.supplyTimer -= dt;
        if (this.supplyTimer <= 0) {
          this.supplyTimer = 20;
          this._spawnSupplyDrop();
        }
      }
    }

    // Update Explosive Barrels, Wukong HoloDecoys & Tactical Ping
    for (const br of this.barrels) br.update(dt);
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const dc = this.decoys[i];
      if (!dc.update(dt, this.mapWorld)) {
        dc.dispose();
        this.decoys.splice(i, 1);
      }
    }
    if (this.activePing && !this.activePing.update(dt, this.elapsed)) {
      this.activePing.dispose();
      this.activePing = null;
    }

    // Update 3D Online Remote Players & broadcast local player state at 25Hz!
    if (this.onlineMode) {
      for (const rp of this.remotePlayers.values()) rp.update(dt);
      this._netSyncAccum += dt;
      if (this._netSyncAccum >= 0.04) {
        this._netSyncAccum = 0;
        const curW = this._currentWeapon();
        this.net.sendCombatPacket({
          type: 'state',
          x: Number(this.player.pos.x.toFixed(2)),
          y: Number(this.player.pos.y.toFixed(2)),
          z: Number(this.player.pos.z.toFixed(2)),
          yaw: Number(this.player.yaw.toFixed(3)),
          pitch: Number(this.player.pitch.toFixed(3)),
          crouch: this.player.crouching,
          ground: this.player.onGround,
          hp: Math.round(this.player.hp),
          alive: this.player.alive,
          weaponId: curW ? curW.id : 'ak47',
          name: this.player.name,
          team: this.player.team,
        });
      }
    }

    // Build target list for bots (use playerEyePos so bots aim at player body, not 3rd-person camera!)
    const targets = [];
    if (this.player.alive) {
      targets.push({
        id: 'player',
        isPlayer: true,
        team: this.player.team,
        alive: true,
        pos: this.player.pos,
        eyePos: this.playerEyePos,
      });
    }
    for (const dc of this.decoys) {
      if (!dc.alive) continue;
      targets.push({
        id: dc.id,
        isPlayer: false,
        team: dc.team,
        alive: true,
        pos: dc.pos,
        eyePos: dc.getEyePosition(),
      });
    }
    for (const b of this.bots) {
      targets.push({
        id: b.id,
        isPlayer: false,
        botRef: b,
        team: b.team,
        alive: b.alive,
        pos: b.pos,
        eyePos: b.getEyePosition(),
      });
    }

    // Tactical AI context shared with all bots (Smoke LOS blocking, Grenade throwing, Zombie hold spots, C4 plant/defuse, Ally Ping!)
    const tacticalCtx = {
      mode: this.selectedMode,
      c4: this.c4,
      allyPing: this.activePing ? this.activePing.pos : null,
      playerTeam: this.player.team,
      isBlockedBySmoke: (a, b) => this.effects.isBlockedBySmoke(a, b),
      onBotThrowGrenade: (bot, tgtPos, gType) => this._onBotThrowGrenade(bot, tgtPos, gType),
      onBotPlantC4: (bot, siteKey, stepDt) => {
        if (!this.c4.planted && this.c4.roundEndTimer <= 0) {
          if (this.c4.activePlanterId && this.c4.activePlanterId !== bot.id) return;
          this.c4.activePlanterId = bot.id;
          this.c4.plantProgress += stepDt / 3.4;
          if (this.c4.plantProgress >= 1.0) {
            this.c4.activePlanterId = null;
            this._plantC4At(siteKey, bot.pos, bot.name);
          }
        }
      },
      onBotDefuseC4: (bot, stepDt) => {
        if (this.c4.planted && this.c4.roundEndTimer <= 0) {
          if (this.c4.activeDefuserId && this.c4.activeDefuserId !== bot.id) return;
          this.c4.activeDefuserId = bot.id;
          this.c4.defuseProgress += stepDt / 4.6;
          if (this.c4.defuseProgress >= 1.0) {
            this.c4.activeDefuserId = null;
            this._defuseC4(bot.name);
          }
        }
      },
    };

    // Update all bots + respawn dead ones + close-range Zombie terror vignette
    let closestZombieDist = Infinity;
    for (const b of this.bots) {
      if (!b.alive && !b.isPermanentDead) {
        b.respawnTimer -= dt;
        if (b.respawnTimer <= 0) {
          b.respawn(this._pickSpawn(b.team), this.selectedMode === 'c4' ? 0 : 2.0);
        }
      }
      if (b.alive && b.isZombie && this.player.alive) {
        const d = b.pos.distanceTo(this.player.pos);
        if (d < closestZombieDist) closestZombieDist = d;
      }
      b.update(
        dt,
        this.mapWorld,
        targets,
        this.camera.position,
        (shooter, tgt) => this._onBotShoot(shooter, tgt),
        (zmb, tgt) => this._onZombieScratch(zmb, tgt),
        (vol) => sound.playZombieGroan(vol),
        tacticalCtx
      );
    }
    if (this.selectedMode === 'zombie' && !this.player.isZombie && closestZombieDist < 7.5 && this.player.alive) {
      const pulse = (1 - closestZombieDist / 7.5) * (0.28 + Math.sin(this.elapsed * 9) * 0.1);
      this.hud.triggerDamageFlash(pulse);
    }

    // Update Top Scoreboard HUD
    if (this.selectedMode === 'zombie') {
      const humans = (this.player.alive && !this.player.isZombie ? 1 : 0) + this.bots.filter((b) => b.alive && !b.isZombie).length;
      const zombies = (this.player.isZombie ? 1 : 0) + this.bots.filter((b) => b.isZombie && !b.isPermanentDead).length;
      this.hud.updateScores(humans, zombies, this.matchTime);
    } else if (this.selectedMode === 'gungame') {
      this.hud.updateScores(Math.min(this.gungameTier + 1, this.gungameLadder.length), this.gungameLadder.length, this.matchTime);
    } else if (this.selectedMode === 'ffa') {
      const topKills = Math.max(this.player.kills, ...this.bots.map((b) => b.kills));
      this.hud.updateScores(this.player.kills, topKills, this.matchTime);
    } else {
      this.hud.updateScores(this.blueScore, this.redScore, this.matchTime);
    }

    // Radar update (with Bomb Sites A/B, planted C4, Tactical Ping & EMP Reveal!)
    this.hud.drawRadar(
      this.mapWorld,
      this.player.pos,
      this.player.yaw,
      this.bots,
      this.supplyDrops,
      this.selectedMode,
      this.player.isZombie,
      this.c4,
      this.player.team,
      this.activePing ? this.activePing.pos : null,
      this.player.empRevealTimer > 0
    );
  }

  _updateScoreboardUI() {
    const rows = [
      {
        name: this.player.name,
        team: this.player.team,
        kills: this.player.kills,
        deaths: this.player.deaths,
        isPlayer: true,
      },
      ...this.bots.map((b) => ({
        name: b.name,
        team: b.team,
        kills: b.kills,
        deaths: b.deaths,
        isPlayer: false,
      })),
      ...Array.from(this.remotePlayers.values()).map((rp) => ({
        name: `🌐 ${rp.name}`,
        team: rp.team,
        kills: rp.kills,
        deaths: rp.deaths,
        isPlayer: false,
      })),
    ];
    this.hud.renderScoreboard(this.selectedMode, this.mapWorld.config.displayName, rows);
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    const rawDt = Math.min(0.05, this.clock.getDelta());
    let dt = rawDt;
    if (this.state === 'playing' && this.slowMoTimer > 0) {
      this.slowMoTimer -= rawDt;
      dt = rawDt * 0.28;
      if (this.slowMoTimer <= 0 && this._pendingMatchEnd) {
        const { victory, subtitle } = this._pendingMatchEnd;
        this._pendingMatchEnd = null;
        this._endMatch(victory, subtitle);
      }
    }
    this.elapsed += dt;

    // Live FPS meter
    this._fpsFrames++;
    this._fpsAccum += dt;
    if (this._fpsAccum >= 0.4) {
      this._fpsValue = this._fpsFrames / this._fpsAccum;
      this._fpsFrames = 0;
      this._fpsAccum = 0;
      if (this.state === 'playing') {
        this.hud.updateFps(this._fpsValue, this.settings.showFps);
      }
    }

    if (this.state === 'lobby') {
      // Transparent canvas over Lobby Armory artwork + live interactive 3D Character & Weapon Stage!
      this.lobbyStage.update(dt, this.elapsed);
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.clear();
      this.lobbyStage.renderIntoElement(this.renderer);
      return;
    }

    if (this.mapWorld) this.mapWorld.update(dt, this.elapsed);

    if (this.state === 'playing') {
      sound.updateListener(this.player.pos, this.player.yaw);
      this._updatePlayer(dt);
      this._updateMatchLogic(dt);
      this.effects.update(dt, this.mapWorld);
      this.hud.tickOverlayFX(dt, this.player.pos, this.player.yaw);
    }

    this.renderer.setClearColor(0x070b12, 1);
    this.renderer.clear();
    if (this._useComposer && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    if (this.viewModel.root.visible) {
      this.renderer.clearDepth();
      this.renderer.render(this.vmScene, this.vmCamera);
    }
  }

  _onResize() {
    const aspect = window.innerWidth / window.innerHeight;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.vmCamera.aspect = aspect;
    this.vmCamera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    if (this.composer) {
      this.composer.setSize(window.innerWidth, window.innerHeight);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new TruyKichGame();
});

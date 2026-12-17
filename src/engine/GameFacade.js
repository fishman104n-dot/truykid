import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { sound } from '../audio.js';
import { MapWorld } from '../maps.js';
import { WEAPON_DEFS, WeaponViewModel, EffectsManager } from '../weapons.js';
import { BotEntity, ExplosiveBarrel, TacticalPing, pickBotName } from '../entities.js';
import { PlayerCharacterAvatar } from '../characters.js';
import { RemotePlayerEntity } from '../remotePlayer.js';
import { EventBus } from './core/EventBus.js';
import { GameStateMachine, GameStates } from './core/GameStateMachine.js';
import { PreloadManager } from './core/PreloadManager.js';
import { InputManager } from './input/InputManager.js';
import { GUNGAME_LADDER, GAME_MODES } from '../../shared/constants/gameConfig.js';
import { apiClient } from './net/ApiClient.js';
import { AbilitySystem } from './abilities/AbilitySystem.js';
import { C4Controller } from './modes/C4Controller.js';

/**
 * GameFacade (Facade Pattern — Single Clean Boundary between React SPA and 3D Three.js Engine).
 * Supports PC Keyboard+Mouse, Xbox/PS Gamepad (+Rumble), Mobile/Tablet Virtual Touch Controls,
 * 2-Tier Preload Barrier (zero pop-in), and Colyseus Authoritative Multiplayer!
 */
export class GameFacade {
  constructor() {
    this.bus = new EventBus();
    this.fsm = new GameStateMachine(this.bus, GameStates.IDLE);
    this.preloader = new PreloadManager(this.bus);
    this.container = null;
    this.renderer = null;
    this.composer = null;
    this.scene = null;
    this.camera = null;
    this.vmScene = null;
    this.vmCamera = null;
    this.input = null;
    this.mapWorld = null;
    this.viewModel = null;
    this.effects = null;
    this.playerAvatar = null;
    this.bots = [];
    this.barrels = [];
    this.remotePlayers = new Map();
    this.activePing = null;
    this.battleRoom = null;
    this.rafId = 0;
    this.clock = new THREE.Clock();
    this._raycaster = new THREE.Raycaster();
    this._hudAccum = 0;
    this._netAccum = 0;
    this._fpsFrames = 0;
    this._fpsAccum = 0;
    this._fps = 60;
    this.cameraMode = 'fps';
    this.settings = { sensitivity: 1.0, fov: 75, graphics: 'high' };
    this.disposed = false;
  }

  async mount(containerEl, config = {}) {
    this.dispose();
    this.disposed = false;
    this.container = containerEl;
    this.config = {
      mode: config.mode || 'tdm',
      mapId: config.mapId === 'industrial' ? 'warehouse' : (config.mapId || 'warehouse'),
      weather: config.weather || 'day',
      charId: config.charId || 'devgru_blue',
      primaryWeapon: config.primaryWeapon || 'ak47',
      playerName: config.playerName || 'ĐẶC NHIỆM',
      playerTeam: config.playerTeam || 'blue',
      fillBots: config.fillBots !== false,
      battleRoom: config.battleRoom || null,
      difficulty: config.difficulty || 'normal',
      settings: config.settings || {},
    };
    this.settings = { ...this.settings, ...this.config.settings };
    this.battleRoom = this.config.battleRoom;
    this.fsm.transition(GameStates.PRELOADING);

    // 1. Setup Renderer & Scenes
    const w = containerEl.clientWidth || window.innerWidth;
    const h = containerEl.clientHeight || window.innerHeight;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.autoClear = false;
    containerEl.innerHTML = '';
    containerEl.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(this.settings.fov || 75, w / h, 0.08, 300);
    this.scene.add(this.camera);

    // Tactical Flashlight + Pinpoint Laser Dot
    this.flashlightOn = this.config.weather === 'night_rain';
    this.flashlight = new THREE.SpotLight(0xfff4d8, this.flashlightOn ? 4.8 : 0, 42, Math.PI / 5.2, 0.48, 1.2);
    this.flashlightTarget = new THREE.Object3D();
    this.flashlightTarget.position.set(0, 0, -12);
    this.camera.add(this.flashlight, this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;
    this.laserDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.014, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2a44, transparent: true, opacity: 0.94 })
    );
    this.laserDot.visible = false;
    this.scene.add(this.laserDot);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.28, 0.5, 0.88));
    this.composer.addPass(new SMAAPass(w, h));
    this.composer.addPass(new OutputPass());

    this.vmScene = new THREE.Scene();
    this.vmScene.add(new THREE.AmbientLight(0xdce8ff, 0.85));
    const vmSun = new THREE.DirectionalLight(0xfff1dc, 1.5);
    vmSun.position.set(2, 4, 3);
    this.vmScene.add(vmSun);
    this.vmCamera = new THREE.PerspectiveCamera(62, w / h, 0.02, 12);

    this.viewModel = new WeaponViewModel(this.vmScene);
    this.effects = new EffectsManager(this.scene);
    this.playerAvatar = new PlayerCharacterAvatar(this.scene);
    this.input = new InputManager(this.renderer.domElement, this.bus);
    this.abilities = new AbilitySystem();

    // 2. Build Map & Execute STRICT 2-Tier Preload Barrier (zero pop-in!)
    this.mapWorld = new MapWorld(this.scene, this.config.mapId, null, this.config.weather);
    await this.preloader.preloadMatch({
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      mapWorld: this.mapWorld,
    });
    if (this.disposed) return;

    await this.playerAvatar.setCharacter(this.config.charId).catch(() => {});
    this.playerAvatar.setVisible(this.cameraMode === 'tps');
    this.mapWorld.setBombSitesVisible(this.config.mode === 'c4');
    this.c4Ctrl = this.config.mode === 'c4' ? new C4Controller(this.scene, this.mapWorld, this.effects, this.bus) : null;
    for (const bp of this.mapWorld.barrelSpawns || []) {
      this.barrels.push(new ExplosiveBarrel(this.scene, bp));
    }

    // 3. Init Player & Match State
    const modeDef = GAME_MODES.find((m) => m.id === this.config.mode) || GAME_MODES[0];
    this.matchTime = modeDef.duration;
    this.matchGoal = modeDef.goal;
    this.blueScore = 0;
    this.redScore = 0;
    this.gungameTier = 0;
    this.fireTimer = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.isAds = false;
    this.bloomSpread = 0;
    this.slots = this.config.mode === 'gungame'
      ? [GUNGAME_LADDER[0], 'deagle', 'katana', 'grenade', 'flashbang', 'smoke']
      : [this.config.primaryWeapon, 'deagle', 'katana', 'grenade', 'flashbang', 'smoke'];
    this.activeSlot = 0;
    this.ammoState = {};
    for (const id of Object.keys(WEAPON_DEFS)) {
      const d = WEAPON_DEFS[id];
      this.ammoState[id] = { mag: d.magSize || 0, reserve: d.maxReserve || 0 };
    }

    this.player = {
      name: this.config.playerName,
      team: this.config.mode === 'ffa' || this.config.mode === 'gungame' ? 'ffa' : this.config.playerTeam,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      yaw: 0,
      pitch: 0,
      eyeHeight: 1.62,
      onGround: true,
      crouching: false,
      slideTimer: 0,
      slideCooldown: 0,
      slideDir: new THREE.Vector3(),
      hp: 100,
      maxHp: 100,
      armor: 100,
      alive: true,
      spawnShield: 2.5,
      ultCharge: 35,
      kills: 0,
      deaths: 0,
      headshots: 0,
      streak: 0,
      streakTimer: 0,
      cameraShake: 0,
    };

    this._respawnPlayer();
    this._spawnBots();
    this._bindColyseusEvents();

    this._onResize = () => {
      if (!this.container || !this.renderer) return;
      const nw = this.container.clientWidth || window.innerWidth;
      const nh = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = nw / nh;
      this.camera.updateProjectionMatrix();
      this.vmCamera.aspect = nw / nh;
      this.vmCamera.updateProjectionMatrix();
      this.renderer.setSize(nw, nh);
      this.composer?.setSize(nw, nh);
    };
    window.addEventListener('resize', this._onResize);

    sound.init();
    sound.stopLobbyMusic();
    this.fsm.transition(GameStates.PLAYING);
    this.bus.emit('hud:banner', { text: `⚡ ${modeDef.name} — ${this.mapWorld.config.displayName}` });
    this.clock.getDelta();
    this._loop();
  }

  requestPointerLock() {
    if (this.input?.activeDevice === 'touch') return;
    try { this.renderer?.domElement?.requestPointerLock?.(); } catch {}
  }

  _bindColyseusEvents() {
    const room = this.battleRoom;
    if (!room) return;

    const syncRemotePlayers = () => {
      if (!room.state?.players) return;
      room.state.players.forEach((p, sid) => {
        if (sid === room.sessionId) return;
        let rp = this.remotePlayers.get(sid);
        if (!rp) {
          rp = new RemotePlayerEntity(this.scene, {
            peerId: sid,
            name: p.name,
            team: p.team,
            charId: p.charId || 'devgru_blue',
            weaponId: p.weaponId || 'ak47',
          });
          this.remotePlayers.set(sid, rp);
        }
        rp.applyNetworkState({
          x: p.x,
          y: p.y,
          z: p.z,
          yaw: p.yaw,
          pitch: p.pitch,
          crouch: p.crouch,
          ground: p.onGround,
          hp: p.hp,
          alive: p.alive,
          weaponId: p.weaponId,
        });
      });
      for (const [sid, rp] of this.remotePlayers.entries()) {
        if (!room.state.players.has(sid)) {
          rp.dispose();
          this.remotePlayers.delete(sid);
        }
      }
      this.blueScore = room.state.blueScore;
      this.redScore = room.state.redScore;
      this.matchTime = room.state.matchTime;
    };

    room.onStateChange(syncRemotePlayers);
    room.onMessage('shoot', (d) => {
      const rp = this.remotePlayers.get(d.from);
      if (rp) rp.triggerRecoil();
      const s = new THREE.Vector3(d.sx, d.sy, d.sz);
      const e = new THREE.Vector3(d.ex, d.ey, d.ez);
      sound.playShot(d.weaponId || 'ak47', Math.max(0.1, 1 - s.distanceTo(this.player.pos) / 60), s);
      this.effects.spawnTracer(s, e, d.team === 'blue' ? 0x38bdf8 : 0xffaa33, d.weaponId === 'awm');
    });
    room.onMessage('damaged', (d) => {
      this.player.hp = d.hp;
      this.player.armor = d.armor;
      sound.playHurt();
      this.player.cameraShake = 0.16;
      this.input?.rumble(120, 0.6, 0.5);
      this.bus.emit('hud:damage', { hp: d.hp });
      if (d.hp <= 0 && this.player.alive) {
        this.player.alive = false;
        this.player.deaths++;
        this.viewModel.setVisible(false);
        this.bus.emit('hud:dead', { killer: 'Địch Online' });
      }
    });
    room.onMessage('kill_event', (k) => {
      this.bus.emit('hud:killfeed', k);
      if (k.killerId === room.sessionId) {
        this.player.kills++;
        if (k.isHeadshot) this.player.headshots++;
        sound.playKill(1, k.isHeadshot, {});
        this.bus.emit('hud:hitmarker', { headshot: k.isHeadshot, kill: true });
      }
    });
    room.onMessage('ping_pos', (d) => {
      if (d.team === this.player.team) {
        if (this.activePing) this.activePing.dispose();
        this.activePing = new TacticalPing(this.scene, new THREE.Vector3(d.x, d.y, d.z));
        sound.playPing();
      }
    });
    room.onMessage('match_end', (res) => {
      this._endMatch(res.winnerTeam === this.player.team, res.subtitle, res.mvpName);
    });
  }

  _pickSpawn(team) {
    const pool = team === 'red' ? this.mapWorld.redSpawns : team === 'ffa' ? this.mapWorld.ffaSpawns : this.mapWorld.blueSpawns;
    const chosen = pool[Math.floor(Math.random() * pool.length)] || new THREE.Vector3(0, 0, 0);
    return this.mapWorld.findSafePosition(chosen.clone(), 0.45, 1.75);
  }

  _spawnBots() {
    if (!this.config.fillBots) return;
    const onlineHumans = this.battleRoom?.state?.players?.size || 1;
    if (this.config.mode === 'tdm' || this.config.mode === 'c4') {
      const bNeed = Math.max(0, 4 - (this.player.team === 'blue' ? 0 : 1));
      const rNeed = Math.max(0, 5 - Math.max(0, onlineHumans - 1));
      for (let i = 0; i < bNeed; i++) {
        this.bots.push(new BotEntity(this.scene, `b_${i}`, pickBotName('blue', i), 'blue', this._pickSpawn('blue'), this.config.difficulty));
      }
      for (let i = 0; i < rNeed; i++) {
        this.bots.push(new BotEntity(this.scene, `r_${i}`, pickBotName('red', i), 'red', this._pickSpawn('red'), this.config.difficulty));
      }
    } else {
      const need = Math.max(2, 8 - onlineHumans);
      for (let i = 0; i < need; i++) {
        this.bots.push(new BotEntity(this.scene, `f_${i}`, pickBotName('red', i), 'ffa', this._pickSpawn('ffa'), this.config.difficulty));
      }
    }
  }

  _respawnPlayer() {
    const sp = this._pickSpawn(this.player.team);
    this.player.pos.copy(sp);
    this.player.vel.set(0, 0, 0);
    this.player.yaw = Math.atan2(sp.x, sp.z);
    this.player.pitch = 0;
    this.player.hp = 100;
    this.player.armor = 100;
    this.player.alive = true;
    this.player.spawnShield = 2.5;
    this.reloading = false;
    this._equipSlot(0, true);
    this.battleRoom?.send('respawn');
    this.bus.emit('hud:respawned');
  }

  respawn() {
    if (!this.player || this.player.alive) return;
    this._respawnPlayer();
    this.requestPointerLock();
  }

  _equipSlot(idx, silent = false) {
    const id = this.slots[idx];
    if (!id || !WEAPON_DEFS[id]) return;
    this.activeSlot = idx;
    this.reloading = false;
    this.viewModel.equip(id);
    this.playerAvatar.setWeapon(id);
    this.viewModel.setVisible(this.player.alive && this.cameraMode === 'fps');
    this.playerAvatar.setVisible(this.player.alive && this.cameraMode === 'tps');
    if (!silent) sound.playSwitch();
  }

  _tryFire() {
    if (!this.player.alive || this.fireTimer > 0 || this.reloading) return;
    const w = WEAPON_DEFS[this.slots[this.activeSlot]];
    if (!w) return;
    const st = this.ammoState[w.id];
    if (w.magSize > 0) {
      if (st.mag <= 0) {
        this._startReload();
        return;
      }
      st.mag--;
    }
    this.player.spawnShield = 0;
    this.fireTimer = (60 / (w.rpm || 500)) * (this.abilities?.overdriveTimer > 0 ? 0.72 : 1.0);
    sound.playShot(w.id, 1.0);
    this.viewModel.triggerShot(w);
    this.playerAvatar.triggerRecoil(0.9);
    this.input?.rumble(55, 0.28, 0.18);

    this.camera.updateMatrixWorld();
    const spread = (w.spreadBase || 0.008) * (this.isAds ? 0.2 : 1.0) + this.bloomSpread;
    const dir = new THREE.Vector3((Math.random() - 0.5) * spread * 2, (Math.random() - 0.5) * spread * 2, -1)
      .normalize()
      .applyQuaternion(this.camera.quaternion);
    const origin = this.camera.position.clone();
    const worldHit = this.mapWorld.raycast(origin, dir, w.range || 90, false);
    const maxDist = worldHit ? worldHit.distance : (w.range || 90);

    const isFfa = this.config.mode === 'ffa' || this.config.mode === 'gungame';
    const meshes = [];
    for (const b of this.bots) {
      if (b.alive && (isFfa || b.team !== this.player.team)) meshes.push(...b.hitMeshes);
    }
    for (const rp of this.remotePlayers.values()) {
      if (rp.alive && (isFfa || rp.team !== this.player.team)) meshes.push(...rp.hitMeshes);
    }
    for (const br of this.barrels) {
      if (br.alive && br.hitMesh) meshes.push(br.hitMesh);
    }

    this._raycaster.set(origin, dir);
    this._raycaster.near = 0.05;
    this._raycaster.far = maxDist;
    const hits = meshes.length ? this._raycaster.intersectObjects(meshes, false) : [];
    const muzzle = new THREE.Vector3(0.22, -0.15, -0.82).applyMatrix4(this.camera.matrixWorld);
    let endPt = worldHit ? worldHit.point.clone() : origin.clone().addScaledVector(dir, Math.min(maxDist, 65));

    if (hits.length > 0) {
      const h = hits[0];
      endPt = h.point.clone();
      const ud = h.object.userData;
      if (ud.barrel) {
        this.effects.spawnImpact(h.point, 0xffaa22, 10);
        if (ud.barrel.takeDamage(w.damage || 30)) {
          ud.barrel.explode();
          this.effects.spawnExplosion(ud.barrel.pos);
          sound.playExplosion(0.9);
          this.input?.rumble(220, 0.8, 0.7);
        }
      } else if (ud.remotePlayer) {
        const isHead = ud.zone === 'head';
        const dmg = Math.round((w.damage || 28) * (isHead ? (w.headMult || 2.2) : 1.0));
        this.effects.spawnImpact(h.point, 0xff3b3b, isHead ? 14 : 8);
        sound.playHit(isHead);
        this.bus.emit('hud:hitmarker', { headshot: isHead, kill: false });
        this.battleRoom?.send('hit_claim', {
          targetSessionId: ud.remotePlayer.peerId,
          dmg,
          isHeadshot: isHead,
          weaponShort: w.shortName,
        });
      } else if (ud.bot) {
        const bot = ud.bot;
        const isHead = ud.zone === 'head';
        const dmg = (w.damage || 28) * (isHead ? (w.headMult || 2.2) : 1.0);
        this.effects.spawnImpact(h.point, 0xff3b3b, isHead ? 14 : 8);
        const killed = bot.takeDamage(dmg, dir, w.knockback || 2) === true;
        sound.playHit(isHead);
        this.bus.emit('hud:hitmarker', { headshot: isHead, kill: killed });
        if (killed) this._onKillBot(bot, w, isHead);
      }
    } else if (worldHit) {
      this.effects.spawnBulletDecal(worldHit.point, worldHit.normal, worldHit.surfaceType || 'concrete');
      sound.playSurfaceImpact(worldHit.surfaceType || 'concrete', worldHit.point);
    }

    this.effects.spawnTracer(muzzle, endPt, w.tracerColor || 0xffd25a, w.type === 'sniper');
    this.bloomSpread = Math.min(0.05, this.bloomSpread + (w.spreadPerShot || 0.008));
    this.player.pitch = Math.min(Math.PI / 2 - 0.05, this.player.pitch + (w.recoilPitch || 0.014) * (this.isAds ? 0.55 : 1));

    this.battleRoom?.send('shoot', {
      sx: muzzle.x, sy: muzzle.y, sz: muzzle.z,
      ex: endPt.x, ey: endPt.y, ez: endPt.z,
      weaponId: w.id,
    });
  }

  _startReload() {
    const w = WEAPON_DEFS[this.slots[this.activeSlot]];
    if (!w || !w.magSize || this.reloading) return;
    const st = this.ammoState[w.id];
    if (st.mag >= w.magSize || st.reserve <= 0) return;
    this.reloading = true;
    this.reloadTimer = 0;
    sound.playReloadStage('magOut', w.id);
  }

  _onKillBot(bot, w, isHead) {
    this.player.kills++;
    if (isHead) this.player.headshots++;
    this.player.ultCharge = Math.min(100, this.player.ultCharge + (isHead ? 35 : 25));
    if (this.abilities?.overdriveTimer > 0) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30);
    }
    this.effects.spawnKillVfx(bot.pos, w.id === 'm4a1' ? 'cyber' : 'gold');
    sound.playKill(1, isHead, {});
    this.bus.emit('hud:killfeed', {
      killerName: this.player.name,
      killerTeam: this.player.team,
      weaponShort: w.shortName,
      victimName: bot.name,
      victimTeam: bot.team,
      isHeadshot: isHead,
    });
    bot.respawnTimer = 3.0;
    if (this.config.mode === 'tdm') {
      if (this.player.team === 'blue') this.blueScore++;
      else this.redScore++;
      if (this.blueScore >= this.matchGoal || this.redScore >= this.matchGoal) {
        this._endMatch(true, `Vanguard ${this.blueScore} — ${this.redScore} Phantom`);
      }
    } else if (this.config.mode === 'gungame') {
      this.gungameTier++;
      if (this.gungameTier >= GUNGAME_LADDER.length) {
        this._endMatch(true, 'Hoàn thành 6 cấp Đua Súng!');
      } else {
        this.slots[0] = GUNGAME_LADDER[this.gungameTier];
        this._equipSlot(0, true);
        sound.playGungameLevelUp();
        this.bus.emit('hud:banner', { text: `⚡ LÊN CẤP ${this.gungameTier + 1}/${GUNGAME_LADDER.length}: ${WEAPON_DEFS[this.slots[0]].name}` });
      }
    } else if (this.config.mode === 'ffa' && this.player.kills >= this.matchGoal) {
      this._endMatch(true, `Dẫn đầu với ${this.player.kills} mạng!`);
    }
  }

  _endMatch(victory, subtitle, mvpName = null) {
    if (this.fsm.is(GameStates.ENDED)) return;
    this.fsm.transition(GameStates.ENDED);
    if (document.pointerLockElement) document.exitPointerLock?.();
    sound.playMatchEnd(victory);
    const earnedGP = (victory ? 480 : 220) + this.player.kills * 30 + this.player.headshots * 18;
    const earnedEXP = (victory ? 320 : 140) + this.player.kills * 40 + this.player.headshots * 20;
    if (!this.battleRoom) {
      apiClient.reportOfflineMatch({
        mode: this.config.mode,
        mapId: this.config.mapId,
        weather: this.config.weather,
        victory,
        mvpName: mvpName || this.player.name,
        kills: this.player.kills,
        deaths: this.player.deaths,
        headshots: this.player.headshots,
        earnedGP,
        earnedEXP,
      });
    }
    this.bus.emit('match:end', {
      victory,
      subtitle,
      mvpName: mvpName || this.player.name,
      kills: this.player.kills,
      deaths: this.player.deaths,
      headshots: this.player.headshots,
      earnedGP,
      earnedEXP,
    });
  }

  _loop() {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(() => this._loop());
    const dt = Math.min(0.05, this.clock.getDelta());

    this._fpsFrames++;
    this._fpsAccum += dt;
    if (this._fpsAccum >= 0.45) {
      this._fps = Math.round(this._fpsFrames / this._fpsAccum);
      this._fpsFrames = 0;
      this._fpsAccum = 0;
    }

    if (this.fsm.is(GameStates.PLAYING)) {
      this._updatePlaying(dt);
    }

    this.renderer.setClearColor(0x070b12, 1);
    this.renderer.clear();
    this.composer.render();
    if (this.viewModel.root.visible) {
      this.renderer.clearDepth();
      this.renderer.render(this.vmScene, this.vmCamera);
    }
  }

  _updatePlaying(dt) {
    const inp = this.input.sample(dt, this.settings.sensitivity || 1.0);
    if (inp.pausePressed) {
      if (document.pointerLockElement) document.exitPointerLock?.();
      this.bus.emit('hud:pauseToggle');
    }

    if (this.player.alive) {
      this.player.yaw -= inp.lookDeltaX;
      this.player.pitch = THREE.MathUtils.clamp(this.player.pitch - inp.lookDeltaY, -Math.PI / 2 + 0.06, Math.PI / 2 - 0.06);
      this.isAds = inp.ads;
      this.player.crouching = inp.crouchHeld || this.player.slideTimer > 0;

      if (inp.cameraTogglePressed) {
        this.cameraMode = this.cameraMode === 'fps' ? 'tps' : 'fps';
        this.viewModel.setVisible(this.cameraMode === 'fps');
        this.playerAvatar.setVisible(this.cameraMode === 'tps');
      }
      if (inp.flashlightPressed) {
        this.flashlightOn = !this.flashlightOn;
        this.flashlight.intensity = this.flashlightOn ? 4.8 : 0;
        sound.playFlashlightClick();
      }
      if (inp.slotPressed >= 0) this._equipSlot(inp.slotPressed);
      if (inp.reloadPressed) this._startReload();
      if (inp.ultPressed) {
        this.abilities.trigger(this.config.charId, {
          player: this.player,
          bots: this.bots,
          effects: this.effects,
          bus: this.bus,
          isFfa: this.config.mode === 'ffa' || this.config.mode === 'gungame',
        });
      }
      this.abilities.update(dt);
      if (this.c4Ctrl) {
        this.c4Ctrl.update(dt, this.player, inp.interactHeld, (winTeam, msg) => {
          if (winTeam === 'blue') this.blueScore++;
          else this.redScore++;
          this.bus.emit('hud:banner', { text: msg });
          if (this.blueScore >= this.matchGoal || this.redScore >= this.matchGoal) {
            this._endMatch(winTeam === this.player.team, `Đặt Bom C4 • ${this.blueScore} — ${this.redScore}`);
          } else {
            this.c4Ctrl.reset();
            this._respawnPlayer();
          }
        });
      }
      if (inp.pingPressed) {
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
        const hit = this.mapWorld.raycast(this.camera.position, fwd, 90, false);
        const pt = hit ? hit.point.clone() : this.camera.position.clone().addScaledVector(fwd, 22);
        if (this.activePing) this.activePing.dispose();
        this.activePing = new TacticalPing(this.scene, pt);
        sound.playPing();
        this.battleRoom?.send('ping_pos', { x: pt.x, y: pt.y, z: pt.z });
      }

      // Movement + Slide
      if (this.player.slideCooldown > 0) this.player.slideCooldown = Math.max(0, this.player.slideCooldown - dt);
      const fwd = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
      const right = new THREE.Vector3(Math.cos(this.player.yaw), 0, -Math.sin(this.player.yaw));
      const wish = new THREE.Vector3().addScaledVector(fwd, inp.moveY).addScaledVector(right, inp.moveX);
      if (wish.lengthSq() > 1) wish.normalize();

      const w = WEAPON_DEFS[this.slots[this.activeSlot]] || WEAPON_DEFS.ak47;
      if (inp.slidePressed && this.player.onGround && this.player.slideCooldown <= 0 && Math.hypot(this.player.vel.x, this.player.vel.z) > 4.2) {
        this.player.slideTimer = 0.52;
        this.player.slideCooldown = 1.3;
        this.player.slideDir.set(this.player.vel.x, 0, this.player.vel.z).normalize();
        sound.playSlide();
      }

      if (this.player.slideTimer > 0) {
        this.player.slideTimer = Math.max(0, this.player.slideTimer - dt);
        const sp = 6.2 + (this.player.slideTimer / 0.52) * 5.2;
        this.player.vel.x = this.player.slideDir.x * sp;
        this.player.vel.z = this.player.slideDir.z * sp;
      } else {
        const spd = 7.4 * (w.moveMult || 1) * (this.player.crouching ? 0.56 : inp.walkHeld ? 0.58 : this.isAds ? 0.74 : 1);
        this.player.vel.x = THREE.MathUtils.lerp(this.player.vel.x, wish.x * spd, Math.min(1, dt * 13));
        this.player.vel.z = THREE.MathUtils.lerp(this.player.vel.z, wish.z * spd, Math.min(1, dt * 13));
      }
      if ((inp.jumpPressed || inp.jumpHeld) && this.player.onGround) {
        this.player.vel.y = 8.1;
        this.player.onGround = false;
      }
      this.player.vel.y -= 21 * dt;
      this.player.onGround = this.mapWorld.moveEntity(this.player.pos, this.player.vel, dt, 0.48, this.player.crouching ? 1.25 : 1.75, 0.52);
      this.player.eyeHeight = THREE.MathUtils.lerp(this.player.eyeHeight, this.player.crouching ? 1.12 : 1.62, Math.min(1, dt * 14));
      this.player.cameraShake = Math.max(0, this.player.cameraShake - dt * 1.8);
      if (this.player.spawnShield > 0) this.player.spawnShield = Math.max(0, this.player.spawnShield - dt);
      this.player.ultCharge = Math.min(100, this.player.ultCharge + dt * 1.5);

      // Camera FPS / TPS
      this.camera.rotation.set(this.player.pitch, this.player.yaw, this.player.slideTimer > 0 ? 0.1 : 0, 'YXZ');
      const eye = new THREE.Vector3(this.player.pos.x, this.player.pos.y + this.player.eyeHeight, this.player.pos.z);
      if (this.cameraMode === 'tps') {
        const cFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
        const cRight = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
        const desired = eye.clone().addScaledVector(cFwd, -3.5).addScaledVector(cRight, 0.62);
        this.camera.position.copy(desired);
        this.playerAvatar.update(dt, this.player.pos, this.player.yaw, this.player.vel, this.player.onGround, this.player.crouching, this.player.pitch, this.reloading, 0);
      } else {
        this.camera.position.copy(eye);
      }

      // Pinpoint Laser Dot
      if (this.flashlightOn) {
        const lDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
        const lHit = this.mapWorld.raycast(this.camera.position, lDir, 65, false);
        if (lHit) {
          this.laserDot.position.copy(lHit.point).addScaledVector(lDir, -0.04);
          this.laserDot.scale.setScalar(THREE.MathUtils.clamp(lHit.distance * 0.065, 0.45, 2.2));
          this.laserDot.visible = true;
        } else this.laserDot.visible = false;
      } else {
        this.laserDot.visible = false;
      }

      // Combat & Reload
      if (this.fireTimer > 0) this.fireTimer -= dt;
      this.bloomSpread = Math.max(0, this.bloomSpread - dt * 0.14);
      if (inp.fire) this._tryFire();

      if (this.reloading) {
        this.reloadTimer += dt;
        if (this.reloadTimer >= (w.reloadTime || 2.0)) {
          const st = this.ammoState[w.id];
          const take = Math.min(w.magSize - st.mag, st.reserve);
          st.mag += take;
          st.reserve -= take;
          this.reloading = false;
          sound.playReloadStage('boltRack', w.id);
        }
      }

      this.viewModel.update(dt, Math.hypot(this.player.vel.x, this.player.vel.z), this.reloading, this.reloadTimer / Math.max(0.1, w.reloadTime || 2), inp.fire, this.isAds, {
        onGround: this.player.onGround,
        velY: this.player.vel.y,
        localRightSpeed: 0,
        isCrouching: this.player.crouching,
      });
    }

    // Update World, Bots, Remote Players & Colyseus 25Hz Sync
    this.mapWorld.update(dt, this.clock.elapsedTime);
    this.effects.update(dt, this.mapWorld);
    for (const br of this.barrels) br.update(dt);
    for (const rp of this.remotePlayers.values()) rp.update(dt);
    if (this.activePing && !this.activePing.update(dt, this.clock.elapsedTime)) {
      this.activePing.dispose();
      this.activePing = null;
    }

    const targets = [];
    if (this.player.alive) {
      targets.push({ id: 'player', isPlayer: true, team: this.player.team, alive: true, pos: this.player.pos, eyePos: this.camera.position });
    }
    for (const b of this.bots) {
      targets.push({ id: b.id, isPlayer: false, botRef: b, team: b.team, alive: b.alive, pos: b.pos, eyePos: b.getEyePosition() });
    }
    for (const b of this.bots) {
      if (!b.alive) {
        b.respawnTimer -= dt;
        if (b.respawnTimer <= 0) b.respawn(this._pickSpawn(b.team), 1.5);
      }
      b.update(dt, this.mapWorld, targets, this.camera.position, (shooter, tgt) => {
        if (tgt.isPlayer && this.player.alive && this.player.spawnShield <= 0 && Math.random() < 0.3) {
          this.player.hp = Math.max(0, this.player.hp - 11);
          sound.playHurt();
          this.bus.emit('hud:damage', { hp: this.player.hp });
          if (this.player.hp <= 0) {
            this.player.alive = false;
            this.player.deaths++;
            this.viewModel.setVisible(false);
            this.bus.emit('hud:dead', { killer: shooter.name });
          }
        }
      }, () => {}, () => {}, { mode: this.config.mode });
    }

    if (!this.battleRoom) {
      this.matchTime = Math.max(0, this.matchTime - dt);
      if (this.matchTime <= 0) this._endMatch(this.blueScore >= this.redScore, 'Hết giờ thi đấu!');
    } else {
      this._netAccum += dt;
      if (this._netAccum >= 0.04) {
        this._netAccum = 0;
        this.battleRoom.send('move', {
          x: Number(this.player.pos.x.toFixed(2)),
          y: Number(this.player.pos.y.toFixed(2)),
          z: Number(this.player.pos.z.toFixed(2)),
          yaw: Number(this.player.yaw.toFixed(3)),
          pitch: Number(this.player.pitch.toFixed(3)),
          crouch: this.player.crouching,
          onGround: this.player.onGround,
          weaponId: this.slots[this.activeSlot],
        });
      }
    }

    // Emit throttled HUD snapshot to React (~15Hz)
    this._hudAccum += dt;
    if (this._hudAccum >= 0.065) {
      this._hudAccum = 0;
      const w = WEAPON_DEFS[this.slots[this.activeSlot]] || WEAPON_DEFS.ak47;
      const st = this.ammoState[w.id] || { mag: 0, reserve: 0 };
      const isFfa = this.config.mode === 'ffa' || this.config.mode === 'gungame';
      const empOn = this.abilities?.empRevealTimer > 0;
      const radarBlips = [];
      for (const b of this.bots) {
        if (!b.alive) continue;
        const isAlly = !isFfa && b.team === this.player.team;
        if (isAlly || empOn || b.pos.distanceTo(this.player.pos) < 28) {
          radarBlips.push({ dx: b.pos.x - this.player.pos.x, dz: b.pos.z - this.player.pos.z, ally: isAlly });
        }
      }
      for (const rp of this.remotePlayers.values()) {
        if (!rp.alive) continue;
        const isAlly = !isFfa && rp.team === this.player.team;
        if (isAlly || empOn || rp.pos.distanceTo(this.player.pos) < 32) {
          radarBlips.push({ dx: rp.pos.x - this.player.pos.x, dz: rp.pos.z - this.player.pos.z, ally: isAlly });
        }
      }
      this.bus.emit('hud:update', {
        hp: Math.round(this.player.hp),
        armor: Math.round(this.player.armor),
        alive: this.player.alive,
        weaponName: w.name,
        mag: st.mag,
        reserve: st.reserve,
        activeSlot: this.activeSlot,
        slots: this.slots.map((id) => WEAPON_DEFS[id]?.shortName || ''),
        reloading: this.reloading,
        blueScore: this.blueScore,
        redScore: this.redScore,
        matchTime: Math.ceil(this.matchTime),
        matchGoal: this.matchGoal,
        fps: this._fps,
        ultCharge: Math.round(this.player.ultCharge),
        ultName: this.abilities.getName(this.config.charId),
        c4Planted: Boolean(this.c4Ctrl?.planted),
        c4Timer: this.c4Ctrl?.planted ? Math.ceil(this.c4Ctrl.timer) : 0,
        c4Site: this.c4Ctrl?.site || '',
        c4ActionLabel: this.c4Ctrl?.actionLabel || '',
        c4ActionProgress: this.c4Ctrl?.actionProgress || 0,
        contextHint: this.c4Ctrl?.contextHint || '',
        yaw: this.player.yaw,
        radarBlips,
        device: this.input.activeDevice,
        isAds: this.isAds,
      });
    }
  }

  dispose() {
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this._onResize) window.removeEventListener('resize', this._onResize);
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.input?.dispose();
    for (const b of this.bots) b.dispose();
    this.bots = [];
    for (const br of this.barrels) br.dispose();
    this.barrels = [];
    for (const rp of this.remotePlayers.values()) rp.dispose();
    this.remotePlayers.clear();
    if (this.activePing) { this.activePing.dispose(); this.activePing = null; }
    this.c4Ctrl?.dispose();
    this.c4Ctrl = null;
    this.effects?.clear();
    this.mapWorld?.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}

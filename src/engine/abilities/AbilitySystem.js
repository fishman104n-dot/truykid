import * as THREE from 'three';
import { sound } from '../../audio.js';

/**
 * Strategy Pattern for Military Spec-Ops Operator Tactical Skills ([U] / Touch ⚡ / Gamepad RB).
 * Each operator has a distinct, balanced tactical ability (zero hard-coded if/else in GameFacade!).
 */
const STRATEGIES = {
  devgru_blue: {
    name: 'EMP DISRUPTOR',
    execute(ctx) {
      ctx.empRevealTimer = 6.5;
      ctx.effects.spawnNovaRing(ctx.player.pos, 0x38bdf8, 28);
      for (const b of ctx.bots) {
        if (b.alive && (ctx.isFfa || b.team !== ctx.player.team) && b.pos.distanceTo(ctx.player.pos) < 18) {
          b.applyBlind(3.2);
        }
      }
      ctx.bus.emit('hud:banner', { text: '📡 EMP DISRUPTOR — QUÉT TOÀN RADAR & GÂY NHIỄU ĐỊCH!' });
    },
  },
  recon_olive: {
    name: 'TACTICAL OVERDRIVE',
    execute(ctx) {
      ctx.overdriveTimer = 5.5;
      ctx.effects.spawnNovaRing(ctx.player.pos, 0x22c55e, 24);
      ctx.bus.emit('hud:banner', { text: '⚡ TACTICAL OVERDRIVE — +30% TỐC BẮN & HỒI +30 HP KHI HẠ ĐỊCH!' });
    },
  },
  phantom_black: {
    name: 'FLASH PULSE',
    execute(ctx) {
      ctx.effects.spawnNovaRing(ctx.player.pos, 0xfacc15, 28);
      for (const b of ctx.bots) {
        if (b.alive && (ctx.isFfa || b.team !== ctx.player.team) && b.pos.distanceTo(ctx.player.pos) < 15) {
          b.applySlow(4.5);
          b.applyBlind(2.4);
          b.takeDamage(55, b.pos.clone().sub(ctx.player.pos).normalize(), 6);
        }
      }
      ctx.bus.emit('hud:banner', { text: '💥 FLASH PULSE — CHOÁNG & LÀM CHẬM 55% ĐỊCH XUNG QUANH!' });
    },
  },
  desert_breacher: {
    name: 'BALLISTIC SURGE',
    execute(ctx) {
      const fwd = new THREE.Vector3(-Math.sin(ctx.player.yaw), 0, -Math.cos(ctx.player.yaw));
      ctx.player.vel.addScaledVector(fwd, 12.5);
      ctx.player.armor = 125;
      ctx.effects.spawnNovaRing(ctx.player.pos, 0xf97316, 24);
      ctx.bus.emit('hud:banner', { text: '🛡️ BALLISTIC SURGE — LƯỚT ĐỘT KÍCH & NẠP ĐẦY 125 GIÁP!' });
    },
  },
};

export class AbilitySystem {
  constructor() {
    this.empRevealTimer = 0;
    this.overdriveTimer = 0;
  }

  getName(charId) {
    return (STRATEGIES[charId] || STRATEGIES.devgru_blue).name;
  }

  update(dt) {
    if (this.empRevealTimer > 0) this.empRevealTimer = Math.max(0, this.empRevealTimer - dt);
    if (this.overdriveTimer > 0) this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
  }

  trigger(charId, ctx) {
    if (ctx.player.ultCharge < 100 || !ctx.player.alive) return false;
    ctx.player.ultCharge = 0;
    const strat = STRATEGIES[charId] || STRATEGIES.devgru_blue;
    sound.playUltimate('vanguard');
    ctx.player.cameraShake = Math.max(ctx.player.cameraShake, 0.25);
    strat.execute({ ...ctx, empRevealTimer: this.empRevealTimer, overdriveTimer: this.overdriveTimer });
    if (charId === 'devgru_blue') this.empRevealTimer = 6.5;
    if (charId === 'recon_olive') this.overdriveTimer = 5.5;
    return true;
  }
}

import * as THREE from 'three';
import { sound } from '../../audio.js';

/**
 * Search & Destroy C4 Mode Controller (SRP).
 * Handles Site A/B proximity, Plant/Defuse progress via [E] or Touch Context button,
 * 3D blinking C4 charge, accelerating beep countdown, and round victory.
 */
export class C4Controller {
  constructor(scene, mapWorld, effects, bus) {
    this.scene = scene;
    this.mapWorld = mapWorld;
    this.effects = effects;
    this.bus = bus;
    this.reset();
  }

  reset() {
    this._clearMesh();
    this.planted = false;
    this.site = '';
    this.pos = null;
    this.timer = 38;
    this.beepAccum = 0;
    this.plantProgress = 0;
    this.defuseProgress = 0;
    this.attackerTeam = 'red';
    this.actionLabel = '';
    this.actionProgress = 0;
    this.contextHint = '';
  }

  _clearMesh() {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh = null;
      this.ledMat = null;
    }
  }

  _spawnMesh(pos) {
    this._clearMesh();
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.14, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x3f4c34, roughness: 0.65, metalness: 0.25 })
    );
    body.position.y = 0.08;
    this.ledMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), this.ledMat);
    led.position.set(-0.08, 0.17, 0);
    g.add(body, led);
    g.position.copy(pos);
    this.scene.add(g);
    this.mesh = g;
  }

  plantAt(siteKey, pos, planterName) {
    if (this.planted) return;
    this.planted = true;
    this.site = siteKey;
    this.pos = pos.clone();
    this.pos.y = this.mapWorld.getGroundHeight(pos.x, pos.z, pos.y + 1.2);
    this.timer = 38;
    this.beepAccum = 0;
    this.plantProgress = 0;
    this._spawnMesh(this.pos);
    sound.playRadio('bomb_planted');
    this.bus.emit('hud:banner', { text: `💣 BOM C4 ĐÃ ĐẶT TẠI SITE ${siteKey} bởi ${planterName}!` });
  }

  update(dt, player, interactHeld, onRoundWin) {
    this.actionLabel = '';
    this.actionProgress = 0;
    this.contextHint = '';

    if (this.planted) {
      this.timer -= dt;
      const urgency = THREE.MathUtils.clamp(1 - this.timer / 38, 0, 1);
      const interval = THREE.MathUtils.lerp(1.05, 0.14, urgency * urgency);
      this.beepAccum += dt;
      if (this.beepAccum >= interval) {
        this.beepAccum = 0;
        sound.playC4Beep(urgency);
      }
      if (this.ledMat) {
        this.ledMat.color.setHex(this.beepAccum < interval * 0.4 ? 0xff2222 : 0x330505);
      }
      if (this.timer <= 0) {
        this.effects.spawnExplosion(this.pos);
        sound.playExplosion(1.0);
        this._clearMesh();
        this.planted = false;
        onRoundWin?.(this.attackerTeam, `BOM C4 TẠI SITE ${this.site} ĐÃ PHÁT NỔ!`);
        return;
      }
    }

    if (!player.alive) return;
    const isAttacker = player.team === this.attackerTeam;

    if (isAttacker && !this.planted && this.mapWorld.bombSites) {
      let inSite = null;
      for (const key of ['A', 'B']) {
        const s = this.mapWorld.bombSites[key];
        if (s && Math.hypot(player.pos.x - s.pos.x, player.pos.z - s.pos.z) <= s.radius) {
          inSite = key;
          break;
        }
      }
      if (inSite) {
        this.contextHint = `💣 CÀI C4 (SITE ${inSite})`;
        if (interactHeld) {
          this.plantProgress += dt / 3.0;
          this.actionLabel = `ĐANG CÀI BOM C4 TẠI SITE ${inSite}...`;
          this.actionProgress = Math.min(1, this.plantProgress);
          if (this.plantProgress >= 1) this.plantAt(inSite, player.pos, player.name);
        } else {
          this.plantProgress = Math.max(0, this.plantProgress - dt * 2);
        }
      }
    } else if (!isAttacker && this.planted && this.pos) {
      const d = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
      if (d <= 3.2) {
        this.contextHint = `🔧 GỠ C4 (SITE ${this.site})`;
        if (interactHeld) {
          this.defuseProgress += dt / 4.0;
          this.actionLabel = `ĐANG GỠ BOM C4 TẠI SITE ${this.site}...`;
          this.actionProgress = Math.min(1, this.defuseProgress);
          if (this.defuseProgress >= 1) {
            sound.playRadio('bomb_defused');
            this._clearMesh();
            this.planted = false;
            const defTeam = this.attackerTeam === 'red' ? 'blue' : 'red';
            onRoundWin?.(defTeam, `BOM C4 ĐÃ ĐƯỢC GỠ BỞI ${player.name}!`);
          }
        } else {
          this.defuseProgress = Math.max(0, this.defuseProgress - dt * 2);
        }
      }
    }
  }

  dispose() {
    this._clearMesh();
  }
}

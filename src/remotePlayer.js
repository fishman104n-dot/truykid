import * as THREE from 'three';
import { PlayerCharacterAvatar } from './characters.js';

/**
 * 3D Interpolated Remote Online Player Entity.
 * Renders the remote player's chosen 3D character + 3D weapon, overhead Team Nameplate + HP bar,
 * and precise hitboxes for multiplayer gunfights!
 */
export class RemotePlayerEntity {
  constructor(scene, info) {
    this.scene = scene;
    this.peerId = info.peerId;
    this.name = info.name || 'Chiến Binh';
    this.team = info.team || 'red';
    this.charId = info.charId || 'skar_king';
    this.weaponId = info.weaponId || 'ak47';

    this.pos = new THREE.Vector3(0, 0, 0);
    this.targetPos = new THREE.Vector3(0, 0, 0);
    this.vel = new THREE.Vector3(0, 0, 0);
    this.yaw = 0;
    this.targetYaw = 0;
    this.pitch = 0;
    this.crouching = false;
    this.onGround = true;
    this.hp = 100;
    this.maxHp = 100;
    this.alive = true;
    this.kills = 0;
    this.deaths = 0;

    // 3D Character Avatar + Weapon
    this.avatar = new PlayerCharacterAvatar(scene);
    this.avatar.setVisible(true);
    this.avatar.setCharacter(this.charId).catch(() => this.avatar.setCharacter('vanguard'));
    this.avatar.setWeapon(this.weaponId);

    // Hitbox container (for raycast shots)
    this.hitGroup = new THREE.Group();
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), hitMat);
    headMesh.position.y = 1.62;
    headMesh.userData = { remotePlayer: this, zone: 'head' };
    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 0.48), hitMat);
    bodyMesh.position.y = 1.0;
    bodyMesh.userData = { remotePlayer: this, zone: 'body' };
    const legMesh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.46), hitMat);
    legMesh.position.y = 0.34;
    legMesh.userData = { remotePlayer: this, zone: 'limb' };
    this.hitGroup.add(headMesh, bodyMesh, legMesh);
    this.hitMeshes = [headMesh, bodyMesh, legMesh];
    this.scene.add(this.hitGroup);

    // Overhead Nameplate + HP Bar Sprite
    this.labelCanvas = document.createElement('canvas');
    this.labelCanvas.width = 256;
    this.labelCanvas.height = 64;
    this.labelTex = new THREE.CanvasTexture(this.labelCanvas);
    this.labelSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.labelTex, transparent: true, depthTest: false })
    );
    this.labelSprite.scale.set(1.85, 0.46, 1);
    this.scene.add(this.labelSprite);
    this._redrawLabel();
  }

  _redrawLabel() {
    const ctx = this.labelCanvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 64);
    const isBlue = this.team === 'blue';
    ctx.fillStyle = 'rgba(8, 13, 24, 0.78)';
    ctx.fillRect(14, 6, 228, 48);
    ctx.strokeStyle = isBlue ? '#38bdf8' : '#ef4444';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 6, 228, 48);

    ctx.font = 'bold 20px Rajdhani, Segoe UI, sans-serif';
    ctx.fillStyle = isBlue ? '#7dd3fc' : '#fca5a5';
    ctx.textAlign = 'center';
    ctx.fillText(this.name.slice(0, 18), 128, 30);

    // HP bar
    const ratio = Math.max(0, Math.min(1, this.hp / Math.max(1, this.maxHp)));
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(30, 39, 196, 8);
    ctx.fillStyle = isBlue ? '#22c55e' : '#ef4444';
    ctx.fillRect(30, 39, Math.round(196 * ratio), 8);
    this.labelTex.needsUpdate = true;
  }

  applyNetworkState(pkt) {
    if (typeof pkt.x === 'number') {
      this.targetPos.set(pkt.x, pkt.y, pkt.z);
      if (this.pos.distanceToSquared(this.targetPos) > 144) {
        this.pos.copy(this.targetPos);
      }
    }
    if (typeof pkt.yaw === 'number') this.targetYaw = pkt.yaw;
    if (typeof pkt.pitch === 'number') this.pitch = pkt.pitch;
    if (typeof pkt.crouch === 'boolean') this.crouching = pkt.crouch;
    if (typeof pkt.ground === 'boolean') this.onGround = pkt.ground;
    if (typeof pkt.hp === 'number' && pkt.hp !== this.hp) {
      this.hp = pkt.hp;
      this._redrawLabel();
    }
    if (typeof pkt.alive === 'boolean') {
      this.alive = pkt.alive;
      this.avatar.setVisible(this.alive);
      this.labelSprite.visible = this.alive;
    }
    if (pkt.weaponId && pkt.weaponId !== this.weaponId) {
      this.weaponId = pkt.weaponId;
      this.avatar.setWeapon(this.weaponId);
    }
  }

  triggerRecoil() {
    this.avatar.triggerRecoil(0.9);
  }

  getEyePosition() {
    return new THREE.Vector3(this.pos.x, this.pos.y + (this.crouching ? 1.15 : 1.58), this.pos.z);
  }

  update(dt) {
    const prev = this.pos.clone();
    this.pos.lerp(this.targetPos, Math.min(1, dt * 15));
    const invDt = dt > 0.001 ? 1 / dt : 60;
    this.vel.copy(this.pos).sub(prev).multiplyScalar(invDt);

    // Shortest-angle yaw lerp
    let diff = this.targetYaw - this.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.yaw += diff * Math.min(1, dt * 16);

    this.hitGroup.position.copy(this.pos);
    this.hitGroup.rotation.y = this.yaw;
    this.hitGroup.visible = this.alive;

    if (this.alive) {
      this.avatar.update(dt, this.pos, this.yaw, this.vel, this.onGround, this.crouching, this.pitch, false, 0);
      this.labelSprite.position.set(this.pos.x, this.pos.y + (this.crouching ? 1.85 : 2.28), this.pos.z);
    }
  }

  dispose() {
    this.avatar.setVisible(false);
    this.scene.remove(this.avatar.root);
    this.scene.remove(this.hitGroup);
    this.scene.remove(this.labelSprite);
    this.labelTex.dispose();
    this.labelSprite.material.dispose();
  }
}

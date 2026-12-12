import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  getGoldDragonMaterial,
  getCyberCarbonMaterial,
  getCrimsonDragonMaterial,
  getGunGripMaterial,
  getZombieFleshMaterial,
} from './textures.js';

const weaponGltfLoader = new GLTFLoader();
weaponGltfLoader.setMeshoptDecoder(MeshoptDecoder);
const weaponGlbCache = new Map();

export function loadWeaponGLB(url) {
  if (weaponGlbCache.has(url)) return weaponGlbCache.get(url);
  const p = new Promise((resolve, reject) => {
    weaponGltfLoader.load(
      url,
      (gltf) => resolve(gltf.scene),
      undefined,
      (err) => {
        weaponGlbCache.delete(url);
        reject(err);
      }
    );
  });
  weaponGlbCache.set(url, p);
  return p;
}

export const WEAPON_DEFS = {
  ak47: {
    id: 'ak47',
    name: 'AK-47 PBR TACTICAL',
    shortName: 'AK-47',
    slot: 0,
    type: 'rifle',
    auto: true,
    damage: 36,
    headMult: 4.0,
    rpm: 600,
    magSize: 30,
    maxReserve: 120,
    reloadTime: 1.65,
    spreadBase: 0.008,
    spreadMove: 0.032,
    spreadPerShot: 0.011,
    recoilPitch: 0.022,
    recoilYaw: 0.009,
    moveMult: 0.89,
    knockback: 4.2,
    range: 120,
    tracerColor: 0xffd25a,
    flashColor: 0xffb833,
    zoomLevels: null,
    adsFov: 52,
    hipPos: [0.22, -0.23, -0.44],
    adsPos: [0.0, -0.118, -0.35],
    ejectionOffset: [0.06, 0.025, -0.12],
    muzzleOffset: [0.0, 0.02, -0.94],
    glbUrl: '/models/weapons/ak47_pbr.glb',
    glbRotY: Math.PI,
    glbLength: 0.96,
  },
  ar15: {
    id: 'ar15',
    name: 'COLT AR-15 SP1',
    shortName: 'AR-15',
    slot: 0,
    type: 'rifle',
    auto: true,
    damage: 34,
    headMult: 3.6,
    rpm: 680,
    magSize: 30,
    maxReserve: 120,
    reloadTime: 1.52,
    spreadBase: 0.0055,
    spreadMove: 0.023,
    spreadPerShot: 0.008,
    recoilPitch: 0.016,
    recoilYaw: 0.006,
    moveMult: 0.91,
    knockback: 4.0,
    range: 125,
    tracerColor: 0xffdf78,
    flashColor: 0xffc448,
    zoomLevels: null,
    adsFov: 50,
    hipPos: [0.22, -0.22, -0.43],
    adsPos: [0.0, -0.122, -0.36],
    ejectionOffset: [0.055, 0.025, -0.1],
    muzzleOffset: [0.0, 0.022, -0.94],
    glbUrl: '/models/weapons/colt_ar15_sp1.glb',
    glbRotY: 0,
    glbLength: 0.96,
  },
  m4a1: {
    id: 'm4a1',
    name: 'M4A1-S CYBER PULSE',
    shortName: 'M4A1-S',
    slot: 0,
    type: 'rifle',
    auto: true,
    damage: 31,
    headMult: 3.4,
    rpm: 720,
    magSize: 35,
    maxReserve: 140,
    reloadTime: 1.4,
    spreadBase: 0.005,
    spreadMove: 0.022,
    spreadPerShot: 0.007,
    recoilPitch: 0.014,
    recoilYaw: 0.005,
    moveMult: 0.92,
    knockback: 3.8,
    range: 120,
    tracerColor: 0x38e8ff,
    flashColor: 0x22e3ff,
    zoomLevels: null,
    adsFov: 50,
    hipPos: [0.23, -0.21, -0.40],
    adsPos: [0.0, -0.09, -0.27],
    ejectionOffset: [0.06, 0.02, -0.1],
    muzzleOffset: [0.0, 0.01, -0.84],
  },
  awm: {
    id: 'awm',
    name: 'AWM CRIMSON DRAGON',
    shortName: 'AWM',
    slot: 0,
    type: 'sniper',
    auto: false,
    damage: 118,
    headMult: 3.5,
    rpm: 52,
    magSize: 10,
    maxReserve: 40,
    reloadTime: 1.9,
    spreadBase: 0.0008,
    spreadHip: 0.055,
    spreadMove: 0.04,
    spreadPerShot: 0.03,
    recoilPitch: 0.068,
    recoilYaw: 0.012,
    moveMult: 0.82,
    knockback: 11.0,
    range: 160,
    tracerColor: 0xff5a36,
    flashColor: 0xff6b2b,
    zoomLevels: [28, 14],
    hipPos: [0.24, -0.22, -0.44],
    adsPos: [0.0, -0.1, -0.28],
    ejectionOffset: [0.07, 0.025, -0.12],
    muzzleOffset: [0.0, 0.018, -0.98],
  },
  gatling: {
    id: 'gatling',
    name: 'GATLING VULCAN INFERNO',
    shortName: 'GATLING',
    slot: 0,
    type: 'mg',
    auto: true,
    damage: 26,
    headMult: 2.8,
    rpm: 960,
    magSize: 120,
    maxReserve: 240,
    reloadTime: 2.35,
    spreadBase: 0.016,
    spreadMove: 0.036,
    spreadPerShot: 0.004,
    recoilPitch: 0.011,
    recoilYaw: 0.008,
    moveMult: 0.78,
    knockback: 5.5,
    range: 100,
    tracerColor: 0xff9a2e,
    flashColor: 0xff7722,
    zoomLevels: null,
    adsFov: 60,
    hipPos: [0.27, -0.26, -0.44],
    adsPos: [0.12, -0.19, -0.34],
    ejectionOffset: [0.1, -0.02, -0.12],
    muzzleOffset: [0.0, -0.01, -0.78],
  },
  deagle: {
    id: 'deagle',
    name: 'DESERT EAGLE TITANIUM',
    shortName: 'DEAGLE',
    slot: 1,
    type: 'pistol',
    auto: false,
    damage: 54,
    headMult: 3.2,
    rpm: 270,
    magSize: 7,
    maxReserve: 42,
    reloadTime: 1.25,
    spreadBase: 0.008,
    spreadMove: 0.025,
    spreadPerShot: 0.018,
    recoilPitch: 0.042,
    recoilYaw: 0.01,
    moveMult: 0.96,
    knockback: 5.0,
    range: 95,
    tracerColor: 0xffe484,
    flashColor: 0xffd055,
    zoomLevels: null,
    adsFov: 58,
    hipPos: [0.21, -0.21, -0.36],
    adsPos: [0.0, -0.078, -0.29],
    ejectionOffset: [0.05, 0.03, -0.08],
    muzzleOffset: [0.0, 0.02, -0.32],
  },
  katana: {
    id: 'katana',
    name: 'KATANA VIPER NEO',
    shortName: 'KATANA',
    slot: 2,
    type: 'melee',
    auto: false,
    damage: 58,
    heavyDamage: 135,
    headMult: 1.8,
    rpm: 135,
    heavyRpm: 75,
    magSize: 0,
    maxReserve: 0,
    reloadTime: 0,
    moveMult: 1.05,
    knockback: 8.0,
    range: 3.1,
    zoomLevels: null,
    hipPos: [0.3, -0.28, -0.48],
  },
  heroblade: {
    id: 'heroblade',
    name: 'SONG KIẾM ANH HÙNG',
    shortName: 'HERO BLADE',
    slot: 2,
    type: 'melee',
    auto: true,
    damage: 240,
    heavyDamage: 520,
    headMult: 2.0,
    rpm: 170,
    heavyRpm: 95,
    magSize: 0,
    maxReserve: 0,
    reloadTime: 0,
    moveMult: 1.2,
    knockback: 16.0,
    range: 4.3,
    isHeroWeapon: true,
    zoomLevels: null,
    hipPos: [0, 0, 0],
  },
  grenade: {
    id: 'grenade',
    name: 'LỰU ĐẠN NỔ HE',
    shortName: 'HE',
    slot: 3,
    type: 'grenade',
    grenadeType: 'he',
    auto: false,
    damage: 145,
    rpm: 60,
    magSize: 2,
    maxReserve: 0,
    reloadTime: 0,
    moveMult: 1.0,
    knockback: 14.0,
    range: 9.0,
    zoomLevels: null,
    hipPos: [0.24, -0.24, -0.42],
  },
  flashbang: {
    id: 'flashbang',
    name: 'BOM CHOÁNG FLASH M84',
    shortName: 'FLASH',
    slot: 4,
    type: 'grenade',
    grenadeType: 'flash',
    auto: false,
    damage: 0,
    rpm: 65,
    magSize: 1,
    maxReserve: 0,
    reloadTime: 0,
    moveMult: 1.02,
    knockback: 0,
    range: 16.0,
    zoomLevels: null,
    hipPos: [0.24, -0.24, -0.42],
  },
  smoke: {
    id: 'smoke',
    name: 'BOM KHÓI SMOKE M18',
    shortName: 'SMOKE',
    slot: 5,
    type: 'grenade',
    grenadeType: 'smoke',
    auto: false,
    damage: 0,
    rpm: 65,
    magSize: 1,
    maxReserve: 0,
    reloadTime: 0,
    moveMult: 1.02,
    knockback: 0,
    range: 10.0,
    zoomLevels: null,
    hipPos: [0.24, -0.24, -0.42],
  },
  zombieclaw: {
    id: 'zombieclaw',
    name: 'MÓNG VUỐT ZOMBIE',
    shortName: 'MÓNG VUỐT',
    slot: 2,
    type: 'melee',
    auto: true,
    damage: 145,
    heavyDamage: 280,
    headMult: 1.5,
    rpm: 135,
    heavyRpm: 72,
    magSize: 0,
    maxReserve: 0,
    reloadTime: 0,
    moveMult: 1.18,
    knockback: 7.5,
    range: 3.4,
    isZombieWeapon: true,
    zoomLevels: null,
    hipPos: [0, 0, 0],
  },
};

// Crisp procedural fiery gas-jet starburst texture for realistic FPS & World-Space Muzzle Flashes!
let _muzzleTexCache = null;
function getMuzzleFlashTexture() {
  if (_muzzleTexCache) return _muzzleTexCache;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  // Soft outer golden plasma halo
  const gOuter = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  gOuter.addColorStop(0.0, 'rgba(255, 255, 245, 1.0)');
  gOuter.addColorStop(0.22, 'rgba(255, 224, 130, 0.92)');
  gOuter.addColorStop(0.55, 'rgba(255, 130, 28, 0.45)');
  gOuter.addColorStop(1.0, 'rgba(255, 70, 0, 0.0)');
  ctx.fillStyle = gOuter;
  ctx.fillRect(0, 0, 128, 128);

  // Jagged supersonic muzzle gas spikes
  ctx.save();
  ctx.translate(64, 64);
  for (let i = 0; i < 8; i++) {
    ctx.rotate((Math.PI * 2) / 8);
    const len = i % 2 === 0 ? 58 : 40;
    const w = i % 2 === 0 ? 11 : 7;
    const sg = ctx.createLinearGradient(0, 0, len, 0);
    sg.addColorStop(0, 'rgba(255, 255, 250, 0.98)');
    sg.addColorStop(0.45, 'rgba(255, 185, 55, 0.72)');
    sg.addColorStop(1, 'rgba(255, 90, 10, 0.0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(0, -w);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, w);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  _muzzleTexCache = new THREE.CanvasTexture(c);
  return _muzzleTexCache;
}

// High-detail chipped bullet hole crater texture (replaces plain dark circle!)
let _bulletHoleTexCache = null;
function getBulletHoleTexture() {
  if (_bulletHoleTexCache) return _bulletHoleTexCache;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);

  // Outer scorch & chipped concrete/paint rim
  const gRim = ctx.createRadialGradient(32, 32, 6, 32, 32, 28);
  gRim.addColorStop(0.0, 'rgba(10, 10, 12, 0.98)');
  gRim.addColorStop(0.42, 'rgba(24, 24, 28, 0.88)');
  gRim.addColorStop(0.68, 'rgba(95, 90, 82, 0.42)');
  gRim.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = gRim;
  ctx.fillRect(0, 0, 64, 64);

  // Subtle radial cracks
  ctx.strokeStyle = 'rgba(20, 20, 22, 0.65)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.moveTo(32 + Math.cos(a) * 8, 32 + Math.sin(a) * 8);
    ctx.lineTo(32 + Math.cos(a) * 23, 32 + Math.sin(a) * 23);
    ctx.stroke();
  }

  _bulletHoleTexCache = new THREE.CanvasTexture(c);
  return _bulletHoleTexCache;
}

export class WeaponViewModel {
  constructor(camera) {
    this.camera = camera;
    this.root = new THREE.Group();
    this.camera.add(this.root);

    this.models = {};
    this.activeId = null;

    // Animated mechanical parts & VFX materials
    this.parts = {
      akBolt: null,
      m4Bolt: null,
      awmBolt: null,
      deagleSlide: null,
      gatlingBarrel: null,
      gatlingRing: null,
      gatlingHeatMat: null,
      grenadeLedMat: null,
      pulseMats: [],
      auras: [],
      glbRigs: {}, // { ak47: { bolt, mag, trigger, chargingHandle, leftHand, ... }, ar15: { ... } }
    };

    // Local VFX pools attached to viewmodel (smoke puffs & melee slash wave)
    this.smokePuffs = [];
    this.vfxGroup = new THREE.Group();
    this.camera.add(this.vfxGroup);

    // Rich realistic multi-axis animation state
    this.recoilZ = 0;
    this.recoilRotX = 0;
    this.recoilRotY = 0;
    this.recoilRotZ = 0;
    this.boltKick = 0;
    this.triggerPull = 0;
    this.awmBoltAnim = 0;
    this.barrelHeat = 0;
    this.bobTime = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.swayRoll = 0;
    this.strafeRoll = 0;
    this.sprintBlend = 0;
    this.landDip = 0;
    this.landDipVel = 0;
    this.wasOnGround = true;
    this.switchAnim = 0;
    this.slashAnim = 0;
    this.slashHeavy = false;
    this.inspectAnim = 0;
    this.flashTimer = 0;
    this.adsAmount = 0;
    this.elapsed = 0;

    // Multi-plane Volumetric Muzzle Flash + Light
    this.muzzleLight = new THREE.PointLight(0xffbb44, 0, 10);
    this.muzzleLight.position.set(0.12, -0.08, -0.95);
    this.root.add(this.muzzleLight);

    const weaponFill = new THREE.PointLight(0xfff4e0, 0.95, 2.6);
    weaponFill.position.set(-0.2, 0.3, 0.18);
    this.root.add(weaponFill);

    this.muzzleFlashGroup = this._createVolumetricMuzzleFlash();
    this.muzzleFlashGroup.visible = false;
    this.root.add(this.muzzleFlashGroup);

    // 3D Glowing Melee Slash Arc Mesh
    this.slashArc = this._createSlashArcMesh();
    this.slashArc.visible = false;
    this.vfxGroup.add(this.slashArc);

    this._buildAllModels();
  }

  _createVolumetricMuzzleFlash() {
    const g = new THREE.Group();
    const tex = getMuzzleFlashTexture();
    const coreMat = new THREE.MeshBasicMaterial({
      map: tex,
      color: 0xfff8e6,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rayMat = new THREE.MeshBasicMaterial({
      map: tex,
      color: 0xffb833,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.flashRayMat = rayMat;

    // Front bright textured starburst billboard
    const front = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.44), coreMat);
    g.add(front);

    // 3 intersecting axial flame jet planes stretching forward out of the muzzle!
    const jetGeo = new THREE.PlaneGeometry(0.24, 0.48);
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Mesh(jetGeo, rayMat);
      p.rotation.x = Math.PI / 2;
      p.rotation.z = (i * Math.PI) / 3;
      p.position.z = -0.18;
      g.add(p);
    }

    return g;
  }

  _createSlashArcMesh() {
    const geo = new THREE.RingGeometry(0.36, 0.56, 24, 1, -Math.PI * 0.45, Math.PI * 0.9);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x22e3ff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, -0.05, -0.68);
    return mesh;
  }

  _mat(color, metalness = 0.55, roughness = 0.35, emissive = 0x000000, emissiveIntensity = 0) {
    return new THREE.MeshStandardMaterial({ color, metalness, roughness, emissive, emissiveIntensity });
  }

  _box(parent, w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  }

  _cyl(parent, rt, rb, len, x, y, z, mat, rx = Math.PI / 2, ry = 0, rz = 0, seg = 12) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, len, seg), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  }

  _addFloatingEmbers(parent, color, count, bounds, offset) {
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = offset[0] + (Math.random() - 0.5) * bounds[0];
      positions[i * 3 + 1] = offset[1] + (Math.random() - 0.5) * bounds[1];
      positions[i * 3 + 2] = offset[2] + (Math.random() - 0.5) * bounds[2];
      speeds[i] = 0.08 + Math.random() * 0.14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color,
      size: 0.014,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    parent.add(pts);
    this.parts.auras.push({ pts, speeds, bounds, offset });
  }

  _addTacticalArms(parent, rightGrip, leftSupport = null) {
    const sleeveMat = this._mat(0x213144, 0.08, 0.84);
    const armorPad = this._mat(0x161b22, 0.3, 0.6);
    const gloveMat = getGunGripMaterial();

    const rHand = new THREE.Group();
    rHand.position.set(...rightGrip);
    this._box(rHand, 0.068, 0.076, 0.085, 0, 0, 0, gloveMat);
    // Carbon knuckle armor plate
    this._box(rHand, 0.072, 0.022, 0.036, 0, 0.024, -0.02, armorPad);
    this._box(rHand, 0.024, 0.028, 0.052, -0.036, 0.018, -0.01, gloveMat);
    // Seamless gloved wrist cuff & rounded tactical forearm sleeve (no exposed flat end-caps!)
    const rArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.34, 8, 12), sleeveMat);
    rArm.position.set(0.055, -0.085, 0.21);
    rArm.rotation.set(1.28, 0.22, -0.2);
    rHand.add(rArm);
    parent.add(rHand);

    let lHandRef = null;
    if (leftSupport) {
      const lHand = new THREE.Group();
      lHand.position.set(...leftSupport);
      this._box(lHand, 0.072, 0.064, 0.092, 0, 0, 0, gloveMat);
      this._box(lHand, 0.074, 0.02, 0.038, 0, -0.022, -0.02, armorPad);
      // Seamless rounded tactical forearm sleeve + cuff watch
      const lArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.36, 8, 12), sleeveMat);
      lArm.position.set(-0.11, -0.095, 0.2);
      lArm.rotation.set(1.18, -0.44, 0.36);
      lHand.add(lArm);
      parent.add(lHand);
      lHandRef = lHand;
    }
    return { rHand, lHand: lHandRef };
  }

  _attachGLBRifle(weaponId, targetGroup, def) {
    loadWeaponGLB(def.glbUrl)
      .then((sceneTemplate) => {
        const clone = sceneTemplate.clone(true);
        const pivot = new THREE.Group();
        pivot.add(clone);

        // Clean up decorative showcase cartridge on AK-47 & enable crisp PBR shading
        clone.traverse((obj) => {
          if (obj.name && /cal_7_62x39/i.test(obj.name)) {
            obj.visible = false;
          }
          if (obj.isMesh) {
            obj.frustumCulled = false;
            obj.castShadow = false;
            obj.receiveShadow = false;
          }
        });

        pivot.rotation.y = def.glbRotY || 0;
        pivot.updateMatrixWorld(true);

        // Compute bounds ignoring hidden decorative bullets
        const box = new THREE.Box3();
        clone.traverse((obj) => {
          if (obj.isMesh && obj.visible) {
            box.expandByObject(obj);
          }
        });
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const lenZ = Math.max(0.01, size.z);
        const scale = (def.glbLength || 0.95) / lenZ;
        pivot.scale.setScalar(scale);
        pivot.updateMatrixWorld(true);

        // Recompute scaled bounds to place receiver cleanly at viewmodel origin with muzzle forward (-Z)
        const sBox = new THREE.Box3();
        clone.traverse((obj) => {
          if (obj.isMesh && obj.visible) {
            sBox.expandByObject(obj);
          }
        });
        const sCenter = new THREE.Vector3();
        sBox.getCenter(sCenter);

        pivot.position.x -= sCenter.x;
        // Align upper sight rail near y = +0.06..+0.09 so ADS sights align cleanly with center screen!
        pivot.position.y -= sBox.max.y - 0.105;
        // Put buttstock near +0.28 and muzzle extending forward to ~ -0.68
        pivot.position.z -= sBox.max.z - 0.28;
        pivot.updateMatrixWorld(true);

        // Identify movable mechanical sub-parts for authentic recoil & reload animation!
        const rig = {
          bolt: null,
          chargingHandle: null,
          mag: null,
          trigger: null,
          leftHand: null,
          boltAxisZ: weaponId === 'ak47' ? -1 : 1, // AK rotated PI so local -Z is backward (+Z world)
          boltTravel: weaponId === 'ak47' ? 6.5 : 0.45,
          magDropDist: weaponId === 'ak47' ? 16.0 : 1.5,
        };

        clone.traverse((obj) => {
          const n = obj.name || '';
          if (weaponId === 'ak47') {
            if (!rig.bolt && /bolt_carrier/i.test(n)) rig.bolt = { obj, restPos: obj.position.clone(), restRot: obj.rotation.clone() };
            if (!rig.mag && /magazine/i.test(n)) rig.mag = { obj, restPos: obj.position.clone(), restRot: obj.rotation.clone() };
            if (!rig.trigger && /trigger/i.test(n)) rig.trigger = { obj, restPos: obj.position.clone(), restRot: obj.rotation.clone() };
          } else if (weaponId === 'ar15') {
            if (!rig.mag && /Plane\.009_Plane\.000_0/i.test(n)) rig.mag = { obj, restPos: obj.position.clone(), restRot: obj.rotation.clone() };
            if (!rig.chargingHandle && /Plane\.028_0/i.test(n)) rig.chargingHandle = { obj, restPos: obj.position.clone(), restRot: obj.rotation.clone() };
            if (!rig.bolt && /Cylinder\.009_Cylinder\.027_0/i.test(n)) rig.bolt = { obj, restPos: obj.position.clone(), restRot: obj.rotation.clone() };
            if (!rig.trigger && /Plane\.010_0/i.test(n)) rig.trigger = { obj, restPos: obj.position.clone(), restRot: obj.rotation.clone() };
          }
        });

        // Replace temporary fallback procedural meshes with the real PBR GLB rifle + animated hands!
        while (targetGroup.children.length) {
          targetGroup.remove(targetGroup.children[0]);
        }
        targetGroup.add(pivot);

        const hands = this._addTacticalArms(
          targetGroup,
          weaponId === 'ar15' ? [0.008, -0.145, 0.07] : [0.008, -0.15, 0.05],
          weaponId === 'ar15' ? [-0.015, -0.088, -0.31] : [-0.015, -0.095, -0.3]
        );
        if (hands.lHand) {
          rig.leftHand = { obj: hands.lHand, restPos: hands.lHand.position.clone(), restRot: hands.lHand.rotation.clone() };
        }
        this.parts.glbRigs[weaponId] = rig;
      })
      .catch((err) => {
        console.warn(`Could not load weapon GLB ${def.glbUrl}:`, err);
      });
  }

  _buildAllModels() {
    const darkMetal = this._mat(0x161b22, 0.85, 0.26);
    const gunMetal = this._mat(0x323b47, 0.78, 0.3);
    const goldDragon = getGoldDragonMaterial();
    const cyberCarbon = getCyberCarbonMaterial();
    const crimsonDragon = getCrimsonDragonMaterial();
    const gripMat = getGunGripMaterial();
    const woodMat = this._mat(0x6e3b1a, 0.12, 0.62);
    const silverMat = this._mat(0xd8e2ee, 0.94, 0.14);
    const oliveMat = this._mat(0x3b4f31, 0.28, 0.62);

    const goldGlow = this._mat(0xffcf40, 0.4, 0.15, 0xffaa00, 1.6);
    const cyanGlow = this._mat(0x22e3ff, 0.4, 0.15, 0x00d8ff, 1.8);
    const crimsonGlow = this._mat(0xff3838, 0.4, 0.15, 0xff1e2d, 1.8);
    const redDotGlow = this._mat(0xff2b38, 0.2, 0.1, 0xff1e2d, 2.6);
    const greenDotGlow = this._mat(0x22ff66, 0.2, 0.1, 0x22ff66, 2.2);
    const opticGlass = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      roughness: 0.08,
      metalness: 0.8,
    });

    this.parts.pulseMats.push(goldGlow, cyanGlow, crimsonGlow);

    // =========================================================================
    // 1. AK-47 GOLD DRAGON VIP
    // =========================================================================
    const ak = new THREE.Group();
    // Main engraved gold receiver & top dust cover
    this._box(ak, 0.066, 0.082, 0.43, 0, -0.004, -0.08, goldDragon);
    this._box(ak, 0.056, 0.022, 0.36, 0, 0.042, -0.06, darkMetal);
    // Picatinny rail ridges along top
    for (let z = -0.22; z <= 0.08; z += 0.028) {
      this._box(ak, 0.044, 0.009, 0.014, 0, 0.054, z, goldDragon);
    }
    // Glowing Dragon Energy Spine along sides
    this._box(ak, 0.07, 0.01, 0.34, 0, 0.012, -0.1, goldGlow);
    // Animated Reciprocating Bolt Carrier (right side)
    const akBolt = this._box(ak, 0.02, 0.024, 0.11, 0.036, 0.018, -0.12, silverMat);
    this._box(akBolt, 0.026, 0.012, 0.014, 0.015, 0, -0.03, goldDragon); // Charging handle
    this.parts.akBolt = akBolt;
    // Ventilated Tactical Handguard + Wooden/Gold Trim
    this._box(ak, 0.058, 0.068, 0.25, 0, -0.004, -0.39, darkMetal);
    this._box(ak, 0.062, 0.024, 0.23, 0, -0.022, -0.39, woodMat);
    for (let z = -0.3; z >= -0.48; z -= 0.042) {
      this._box(ak, 0.062, 0.012, 0.016, 0, 0.014, z, goldGlow); // Glowing heat vents
    }
    // Gas block, fluted barrel & angled muzzle compensator
    this._cyl(ak, 0.014, 0.016, 0.36, 0, 0.012, -0.64, darkMetal);
    this._cyl(ak, 0.011, 0.011, 0.24, 0, 0.04, -0.46, goldDragon);
    this._box(ak, 0.026, 0.044, 0.035, 0, 0.028, -0.56, goldDragon); // Gas block
    this._cyl(ak, 0.02, 0.018, 0.075, 0, 0.012, -0.82, goldDragon); // Compensator brake
    this._box(ak, 0.008, 0.038, 0.016, 0, 0.044, -0.76, darkMetal); // Front sight post
    // Curved ribbed Gold Magazine with glowing core line
    const akMag = new THREE.Group();
    akMag.position.set(0, -0.135, -0.19);
    akMag.rotation.x = 0.28;
    this._box(akMag, 0.044, 0.195, 0.072, 0, 0, 0, goldDragon);
    this._box(akMag, 0.048, 0.15, 0.012, 0, -0.01, -0.015, goldGlow);
    for (let y = -0.07; y <= 0.07; y += 0.035) {
      this._box(akMag, 0.048, 0.008, 0.074, 0, y, 0, darkMetal);
    }
    ak.add(akMag);
    // Ergonomic knurled grip + Trigger guard + Stock
    this._box(ak, 0.042, 0.12, 0.05, 0, -0.1, 0.06, gripMat, -0.26);
    this._box(ak, 0.012, 0.035, 0.07, 0, -0.06, -0.02, goldDragon);
    this._box(ak, 0.048, 0.086, 0.22, 0, -0.02, 0.22, woodMat);
    this._box(ak, 0.052, 0.09, 0.018, 0, -0.02, 0.33, goldDragon);
    // Precision Reflex Red-Dot Sight with Tinted Glass Lens
    this._box(ak, 0.046, 0.014, 0.11, 0, 0.056, -0.06, darkMetal);
    this._box(ak, 0.006, 0.044, 0.028, -0.021, 0.084, -0.07, darkMetal);
    this._box(ak, 0.006, 0.044, 0.028, 0.021, 0.084, -0.07, darkMetal);
    this._box(ak, 0.048, 0.006, 0.028, 0, 0.106, -0.07, goldDragon);
    this._box(ak, 0.036, 0.038, 0.003, 0, 0.086, -0.07, opticGlass);
    this._box(ak, 0.004, 0.004, 0.004, 0, 0.088, -0.069, redDotGlow);
    this._addFloatingEmbers(ak, 0xffd25a, 14, [0.16, 0.16, 0.65], [0, 0.02, -0.25]);
    this._addTacticalArms(ak, [0.005, -0.11, 0.07], [-0.015, -0.06, -0.34]);
    ak.position.set(...WEAPON_DEFS.ak47.hipPos);
    this.models.ak47 = ak;
    this._attachGLBRifle('ak47', ak, WEAPON_DEFS.ak47);

    // =========================================================================
    // 1B. COLT AR-15 SP1 (Real GLB Rifle with Animated Bolt, Charging Handle & Mag!)
    // =========================================================================
    const ar15 = new THREE.Group();
    this._box(ar15, 0.058, 0.076, 0.42, 0, 0, -0.06, darkMetal);
    this._cyl(ar15, 0.013, 0.013, 0.44, 0, 0.012, -0.5, darkMetal);
    this._addTacticalArms(ar15, [0.005, -0.105, 0.06], [-0.018, -0.045, -0.27]);
    ar15.position.set(...WEAPON_DEFS.ar15.hipPos);
    this.models.ar15 = ar15;
    this._attachGLBRifle('ar15', ar15, WEAPON_DEFS.ar15);

    // =========================================================================
    // 2. M4A1-S CYBER PULSE VIP
    // =========================================================================
    const m4 = new THREE.Group();
    this._box(m4, 0.064, 0.088, 0.42, 0, 0, -0.06, cyberCarbon);
    // Glowing internal Plasma Core Chamber visible on both sides
    this._cyl(m4, 0.018, 0.018, 0.24, 0, 0.01, -0.12, cyanGlow);
    this._box(m4, 0.068, 0.01, 0.39, 0, 0.04, -0.1, cyanGlow);
    // Animated M4 Bolt
    this.parts.m4Bolt = this._box(m4, 0.016, 0.022, 0.09, 0.032, 0.015, -0.09, silverMat);
    // Sculpted Quad-Rail + Side Tactical Laser Module + Cyan Laser Beam!
    this._box(m4, 0.058, 0.068, 0.29, 0, 0.005, -0.38, cyberCarbon);
    for (let z = -0.26; z >= -0.49; z -= 0.036) {
      this._box(m4, 0.064, 0.01, 0.012, 0, 0.005, z, gunMetal);
    }
    // Side PEQ Laser Box
    this._box(m4, 0.028, 0.026, 0.09, 0.042, 0.015, -0.41, darkMetal);
    this._box(m4, 0.008, 0.008, 0.01, 0.045, 0.015, -0.46, cyanGlow);
    // Subtle Laser Sight Beam extending forward
    const laserBeamMat = new THREE.MeshBasicMaterial({
      color: 0x22e3ff,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._cyl(m4, 0.0018, 0.0018, 3.2, 0.045, 0.015, -2.06, laserBeamMat);
    // Vented Cyber Suppressor with Glowing Cooling Rings
    this._cyl(m4, 0.023, 0.023, 0.32, 0, 0.01, -0.68, darkMetal);
    for (const rz of [-0.58, -0.68, -0.78]) {
      this._cyl(m4, 0.0255, 0.0255, 0.014, 0, 0.01, rz, cyanGlow);
    }
    // Futuristic Magazine + Angled Foregrip + Grip
    this._box(m4, 0.044, 0.175, 0.066, 0, -0.125, -0.15, cyberCarbon, 0.1);
    this._box(m4, 0.048, 0.12, 0.014, 0, -0.125, -0.15, cyanGlow, 0.1);
    this._box(m4, 0.032, 0.075, 0.034, 0, -0.06, -0.37, gripMat, 0.2); // Vertical foregrip
    this._box(m4, 0.042, 0.11, 0.05, 0, -0.1, 0.07, gripMat, -0.22);
    // Open Cyber Holographic Sight with Translucent Glass & Cyan Reticle
    this._box(m4, 0.052, 0.016, 0.12, 0, 0.054, -0.05, darkMetal);
    this._box(m4, 0.007, 0.046, 0.058, -0.023, 0.084, -0.05, darkMetal);
    this._box(m4, 0.007, 0.046, 0.058, 0.023, 0.084, -0.05, darkMetal);
    this._box(m4, 0.052, 0.007, 0.058, 0, 0.108, -0.05, cyberCarbon);
    this._box(m4, 0.04, 0.04, 0.003, 0, 0.086, -0.05, opticGlass);
    this._box(m4, 0.004, 0.004, 0.004, 0, 0.086, -0.048, cyanGlow);
    this._addFloatingEmbers(m4, 0x22e3ff, 14, [0.16, 0.16, 0.68], [0, 0.02, -0.28]);
    this._addTacticalArms(m4, [0.005, -0.11, 0.08], [-0.015, -0.06, -0.35]);
    m4.position.set(...WEAPON_DEFS.m4a1.hipPos);
    this.models.m4a1 = m4;

    // =========================================================================
    // 3. AWM CRIMSON DRAGON VIP
    // =========================================================================
    const awm = new THREE.Group();
    this._box(awm, 0.068, 0.092, 0.56, 0, -0.01, -0.12, crimsonDragon);
    this._box(awm, 0.074, 0.016, 0.44, 0, 0.012, -0.14, goldDragon);
    // Glowing Dragon Eye Core on receiver side
    this._box(awm, 0.076, 0.022, 0.065, 0, 0.008, -0.14, crimsonGlow);
    // Heavy Fluted Barrel & Double-Chamber Gold Muzzle Brake
    this._cyl(awm, 0.016, 0.022, 0.58, 0, 0.018, -0.66, darkMetal);
    this._box(awm, 0.042, 0.036, 0.09, 0, 0.018, -0.96, goldDragon);
    this._box(awm, 0.046, 0.014, 0.022, 0, 0.018, -0.94, darkMetal);
    this._box(awm, 0.046, 0.014, 0.022, 0, 0.018, -0.98, darkMetal);
    // Folded Tactical Bipod Legs underneath forend
    this._cyl(awm, 0.008, 0.008, 0.24, -0.032, -0.055, -0.44, gunMetal);
    this._cyl(awm, 0.008, 0.008, 0.24, 0.032, -0.055, -0.44, gunMetal);
    // Animated Gold Bolt-Action Handle
    const awmBolt = new THREE.Group();
    awmBolt.position.set(0.036, 0.02, -0.04);
    this._cyl(awmBolt, 0.008, 0.008, 0.055, 0.022, -0.01, 0, goldDragon, 0, 0, Math.PI / 2);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), goldDragon);
    knob.position.set(0.048, -0.015, 0);
    awmBolt.add(knob);
    awm.add(awmBolt);
    this.parts.awmBolt = awmBolt;
    // Detailed Sniper Telescopic Scope + Turret Knobs + Emerald Lens
    this._cyl(awm, 0.022, 0.022, 0.34, 0, 0.088, -0.14, darkMetal);
    this._cyl(awm, 0.034, 0.024, 0.09, 0, 0.088, -0.33, goldDragon); // Objective bell
    this._cyl(awm, 0.028, 0.023, 0.06, 0, 0.088, 0.03, gunMetal); // Eyepiece
    this._cyl(awm, 0.012, 0.012, 0.025, 0, 0.118, -0.14, goldDragon, 0, 0, 0); // Elevation turret
    this._cyl(awm, 0.012, 0.012, 0.025, 0.03, 0.088, -0.14, goldDragon, 0, 0, Math.PI / 2); // Windage turret
    this._box(awm, 0.024, 0.042, 0.022, 0, 0.055, -0.05, gunMetal);
    this._box(awm, 0.024, 0.042, 0.022, 0, 0.055, -0.22, gunMetal);
    this._box(awm, 0.048, 0.12, 0.08, 0, -0.11, -0.16, darkMetal);
    this._addFloatingEmbers(awm, 0xff5a36, 12, [0.16, 0.16, 0.72], [0, 0.02, -0.3]);
    this._addTacticalArms(awm, [0.005, -0.11, 0.09], [-0.015, -0.06, -0.32]);
    awm.position.set(...WEAPON_DEFS.awm.hipPos);
    this.models.awm = awm;

    // =========================================================================
    // 4. GATLING VULCAN INFERNO
    // =========================================================================
    const gat = new THREE.Group();
    this._box(gat, 0.155, 0.155, 0.36, 0, -0.02, -0.04, cyberCarbon);
    this._box(gat, 0.162, 0.022, 0.28, 0, 0.02, -0.04, crimsonDragon);
    // Double brass ammo drum + visible belt feed
    this._cyl(gat, 0.088, 0.088, 0.2, 0, -0.145, -0.04, goldDragon, 0, 0, Math.PI / 2);
    this._box(gat, 0.04, 0.09, 0.07, -0.075, -0.08, -0.04, goldDragon, 0, 0, 0.35);
    // Rear glowing reactor cooling ring
    const gatRing = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 8, 16), crimsonGlow);
    gatRing.position.set(0, -0.02, 0.145);
    gat.add(gatRing);
    this.parts.gatlingRing = gatRing;
    // Top chainsaw carry handle
    this._box(gat, 0.16, 0.022, 0.18, 0, 0.095, -0.04, darkMetal);
    this._box(gat, 0.02, 0.05, 0.025, -0.07, 0.07, -0.11, gunMetal);
    this._box(gat, 0.02, 0.05, 0.025, 0.07, 0.07, -0.11, gunMetal);
    // 6-Barrel Rotating Cluster + Dynamic Heat-Up Glowing Tips!
    const gatHeatMat = new THREE.MeshStandardMaterial({
      color: 0x3b424d,
      metalness: 0.85,
      roughness: 0.28,
      emissive: 0xff3b00,
      emissiveIntensity: 0,
    });
    this.parts.gatlingHeatMat = gatHeatMat;
    const barrels = new THREE.Group();
    barrels.position.set(0, -0.01, -0.46);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bx = Math.cos(a) * 0.045;
      const by = Math.sin(a) * 0.045;
      this._cyl(barrels, 0.012, 0.012, 0.44, bx, by, 0.08, darkMetal);
      this._cyl(barrels, 0.013, 0.013, 0.18, bx, by, -0.22, gatHeatMat); // Glowing red-hot tips!
    }
    this._cyl(barrels, 0.068, 0.068, 0.032, 0, 0, -0.16, goldDragon);
    this._cyl(barrels, 0.068, 0.068, 0.032, 0, 0, 0.12, crimsonDragon);
    gat.add(barrels);
    this.parts.gatlingBarrel = barrels;
    this._addFloatingEmbers(gat, 0xff7722, 14, [0.22, 0.22, 0.65], [0, -0.02, -0.35]);
    this._addTacticalArms(gat, [0.06, -0.06, 0.12], [-0.09, 0.06, -0.04]);
    gat.position.set(...WEAPON_DEFS.gatling.hipPos);
    this.models.gatling = gat;

    // =========================================================================
    // 5. DESERT EAGLE TITANIUM VIP (with Animated Blowback Slide!)
    // =========================================================================
    const deagle = new THREE.Group();
    // Lower frame + grip + trigger guard
    this._box(deagle, 0.046, 0.034, 0.26, 0, -0.018, -0.05, darkMetal);
    this._box(deagle, 0.042, 0.13, 0.062, 0, -0.095, 0.04, gripMat, -0.24);
    this._box(deagle, 0.014, 0.035, 0.06, 0, -0.052, -0.02, darkMetal);
    // Animated Chrome Blowback Slide + Top Vented Rib + Tritium Sights
    const slide = new THREE.Group();
    this._box(slide, 0.052, 0.058, 0.32, 0, 0.024, -0.08, silverMat);
    this._box(slide, 0.056, 0.01, 0.24, 0, 0.028, -0.1, goldDragon); // Gold engraving accent
    // Slide rear serrations
    for (let z = 0.02; z <= 0.06; z += 0.014) {
      this._box(slide, 0.055, 0.04, 0.005, 0, 0.024, z, darkMetal);
    }
    this._box(slide, 0.006, 0.012, 0.008, -0.012, 0.06, 0.06, greenDotGlow);
    this._box(slide, 0.006, 0.012, 0.008, 0.012, 0.06, 0.06, greenDotGlow);
    this._box(slide, 0.006, 0.015, 0.008, 0, 0.062, -0.22, redDotGlow);
    deagle.add(slide);
    this.parts.deagleSlide = slide;
    this._addTacticalArms(deagle, [0.0, -0.1, 0.05], [-0.015, -0.11, 0.04]);
    deagle.position.set(...WEAPON_DEFS.deagle.hipPos);
    this.models.deagle = deagle;

    // =========================================================================
    // 6. KATANA VIPER NEO (Curved Plasma-Edged Blade + Energy Motes)
    // =========================================================================
    const katana = new THREE.Group();
    // Diamond-wrapped Tsuka hilt
    this._cyl(katana, 0.017, 0.016, 0.24, 0, -0.17, 0, gripMat, 0, 0, 0);
    for (let y = -0.26; y <= -0.08; y += 0.036) {
      this._box(katana, 0.036, 0.014, 0.02, 0, y, 0, cyanGlow, 0, 0, 0.6);
    }
    this._cyl(katana, 0.022, 0.022, 0.018, 0, -0.29, 0, goldDragon, 0, 0, 0); // Pommel
    // Ornate Gold Tsuba Guard
    this._cyl(katana, 0.052, 0.052, 0.014, 0, -0.045, 0, goldDragon, 0, 0, 0, 8);
    // Slightly curved multi-segment forged steel blade + glowing neon edge
    this._box(katana, 0.012, 0.34, 0.044, 0, 0.13, 0, silverMat);
    this._box(katana, 0.011, 0.32, 0.04, 0, 0.45, 0.014, silverMat, 0.06);
    this._box(katana, 0.016, 0.34, 0.01, 0, 0.13, -0.024, cyanGlow);
    this._box(katana, 0.015, 0.33, 0.01, 0, 0.45, -0.008, cyanGlow, 0.06);
    this._addFloatingEmbers(katana, 0x22e3ff, 16, [0.1, 0.65, 0.1], [0, 0.3, 0]);
    this._addTacticalArms(katana, [0.0, -0.16, 0.01]);
    katana.position.set(...WEAPON_DEFS.katana.hipPos);
    katana.rotation.set(0.35, -0.25, 0.38);
    this.models.katana = katana;

    // =========================================================================
    // 7. SONG KIẾM ANH HÙNG (HERO DUAL FLAME BLADES)
    // =========================================================================
    const hero = new THREE.Group();
    for (const side of [-1, 1]) {
      const blade = new THREE.Group();
      this._cyl(blade, 0.019, 0.018, 0.24, 0, -0.15, 0, gripMat, 0, 0, 0);
      this._cyl(blade, 0.06, 0.06, 0.018, 0, -0.03, 0, goldDragon, 0, 0, 0, 8);
      this._box(blade, 0.016, 0.72, 0.052, 0, 0.33, 0, goldDragon);
      this._box(blade, 0.02, 0.7, 0.018, 0, 0.33, -0.026, goldGlow);
      this._addFloatingEmbers(blade, 0xffcf40, 14, [0.12, 0.72, 0.12], [0, 0.32, 0]);
      this._addTacticalArms(blade, [0, -0.15, 0.01]);
      blade.position.set(side * 0.34, -0.25, -0.5);
      blade.rotation.set(0.38, -side * 0.32, side * 0.42);
      hero.add(blade);
    }
    this.models.heroblade = hero;

    // =========================================================================
    // 8. HE FRAG GRENADE (with Blinking Armed LED)
    // =========================================================================
    const nade = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), oliveMat);
    body.scale.set(1, 1.24, 1);
    nade.add(body);
    this._cyl(nade, 0.072, 0.072, 0.012, 0, 0, 0, darkMetal, 0, 0, 0);
    this._cyl(nade, 0.024, 0.028, 0.048, 0, 0.086, 0, gunMetal, 0, 0, 0);
    this._box(nade, 0.016, 0.095, 0.022, 0.048, 0.04, 0, goldDragon, 0, 0, -0.22);
    // Safety pin ring
    const pin = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 8, 14), silverMat);
    pin.position.set(-0.04, 0.09, 0);
    nade.add(pin);
    // Blinking red LED
    const ledMat = this._mat(0xff2222, 0.2, 0.2, 0xff0000, 2.0);
    this.parts.grenadeLedMat = ledMat;
    this._box(nade, 0.016, 0.016, 0.016, 0, 0.04, -0.065, ledMat);
    this._addTacticalArms(nade, [0.02, -0.06, 0.04]);
    nade.position.set(...WEAPON_DEFS.grenade.hipPos);
    this.models.grenade = nade;

    // 8B. FLASHBANG M84 (Tactical metallic cylinder with blue/white stun band!)
    const flash = new THREE.Group();
    const flBody = this._mat(0xc8d4e0, 0.72, 0.28);
    const flBand = this._mat(0x38bdf8, 0.4, 0.3, 0x0ea5e9, 0.75);
    const flCap = this._mat(0x1f2733, 0.8, 0.3);
    this._cyl(flash, 0.048, 0.048, 0.16, 0, 0, 0, flBody, 0, 0, 0, 14);
    this._cyl(flash, 0.051, 0.051, 0.032, 0, 0.015, 0, flBand, 0, 0, 0, 14);
    this._cyl(flash, 0.038, 0.045, 0.03, 0, 0.09, 0, flCap, 0, 0, 0, 12);
    this._box(flash, 0.016, 0.09, 0.022, 0.048, 0.02, 0, flCap, 0, 0, -0.18);
    this._addTacticalArms(flash, [0.02, -0.06, 0.04]);
    flash.position.set(...WEAPON_DEFS.flashbang.hipPos);
    this.models.flashbang = flash;

    // 8C. SMOKE M18 (Tactical canister with teal/white smoke band!)
    const smoke = new THREE.Group();
    const smBody = this._mat(0x3a464e, 0.55, 0.42);
    const smBand = this._mat(0x2dd4bf, 0.35, 0.38, 0x14b8a6, 0.45);
    this._cyl(smoke, 0.052, 0.052, 0.175, 0, 0, 0, smBody, 0, 0, 0, 14);
    this._cyl(smoke, 0.055, 0.055, 0.036, 0, -0.01, 0, smBand, 0, 0, 0, 14);
    this._cyl(smoke, 0.042, 0.048, 0.028, 0, 0.096, 0, flCap, 0, 0, 0, 12);
    this._box(smoke, 0.016, 0.095, 0.022, 0.052, 0.02, 0, flCap, 0, 0, -0.16);
    this._addTacticalArms(smoke, [0.02, -0.06, 0.04]);
    smoke.position.set(...WEAPON_DEFS.smoke.hipPos);
    this.models.smoke = smoke;

    // =========================================================================
    // 9. FIRST-PERSON HORROR ZOMBIE CLAWS (Gaunt Skeletal Hands + Curved Scythe Talons!)
    // =========================================================================
    const zClaw = new THREE.Group();
    const zFlesh = getZombieFleshMaterial('classic');
    const zBlood = this._mat(0x5c080c, 0.08, 0.72);
    const zBone = this._mat(0x231d1b, 0.25, 0.52);
    const zTip = this._mat(0x8c0c12, 0.18, 0.35, 0x3b0205, 0.35);

    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      // Gaunt decayed forearm angled up from lower edges
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.38, 6, 8), zFlesh);
      forearm.position.set(side * 0.36, -0.34, -0.34);
      forearm.rotation.set(1.05, -side * 0.28, side * 0.32);
      arm.add(forearm);

      // Flat gaunt skeletal hand (mottled corpse flesh + dark blood veins, NOT bulbous!)
      const hand = new THREE.Group();
      hand.position.set(side * 0.27, -0.22, -0.52);
      hand.rotation.set(0.32, -side * 0.24, -side * 0.18);
      this._box(hand, 0.085, 0.032, 0.11, 0, 0, 0, zFlesh);
      this._box(hand, 0.072, 0.018, 0.06, 0, 0.012, -0.02, zBlood); // Raw bloody back of hand
      // Bony knuckle ridges
      for (const kx of [-0.03, -0.01, 0.01, 0.03]) {
        this._box(hand, 0.014, 0.022, 0.024, kx, 0.012, -0.052, zBone);
      }

      // 4 Long Splayed Skeletal Fingers + Curved Bloody Scythe Talons curving upward & inward!
      const fingers = [
        [-0.034, -0.055, 0.28, 0.16],
        [-0.011, -0.06, 0.1, 0.19],
        [0.012, -0.06, -0.08, 0.18],
        [0.035, -0.052, -0.24, 0.15],
      ];
      for (const [fx, fz, spreadY, len] of fingers) {
        const fGroup = new THREE.Group();
        fGroup.position.set(fx, 0.005, fz);
        fGroup.rotation.set(0.28, spreadY - side * 0.08, 0);
        // Gaunt decayed finger phalanx
        this._cyl(fGroup, 0.008, 0.011, len * 0.65, 0, 0.02, -len * 0.32, zFlesh, Math.PI / 2 - 0.35);
        // Razor-sharp curved black-bloody bone claw hooking forward!
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.011, len * 1.15, 5), zTip);
        tip.position.set(-side * 0.015, 0.045, -len * 1.05);
        tip.rotation.set(-Math.PI / 2 - 0.35, 0, side * 0.18);
        fGroup.add(tip);
        hand.add(fGroup);
      }

      // Opposable clawed thumb on inner side
      const thumb = new THREE.Group();
      thumb.position.set(-side * 0.046, -0.005, -0.01);
      thumb.rotation.set(0.15, side * 0.65, 0);
      this._cyl(thumb, 0.009, 0.012, 0.075, 0, 0.01, -0.04, zFlesh, Math.PI / 2 - 0.25);
      const thumbTip = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.11, 5), zTip);
      thumbTip.position.set(0, 0.015, -0.11);
      thumbTip.rotation.set(-Math.PI / 2 - 0.2, 0, 0);
      thumb.add(thumbTip);
      hand.add(thumb);

      arm.add(hand);
      zClaw.add(arm);
    }
    this._addFloatingEmbers(zClaw, 0xff2233, 14, [0.65, 0.28, 0.45], [0, -0.14, -0.52]);
    this.models.zombieclaw = zClaw;

    for (const key of Object.keys(this.models)) {
      this.models[key].visible = false;
      this.root.add(this.models[key]);
    }
  }

  equip(weaponId) {
    if (this.activeId && this.models[this.activeId]) {
      this.models[this.activeId].visible = false;
    }
    this.activeId = weaponId;
    if (this.models[weaponId]) {
      this.models[weaponId].visible = true;
    }
    this.switchAnim = 1.0;
    this.inspectAnim = 0;
    this.adsAmount = 0;
    this.barrelHeat = 0;
  }

  setVisible(v) {
    this.root.visible = v;
  }

  triggerInspect() {
    if (this.adsAmount > 0.1 || this.slashAnim > 0) return;
    this.inspectAnim = 1.0;
  }

  cancelInspect() {
    this.inspectAnim = 0;
  }

  triggerShot(weaponDef) {
    this.inspectAnim = 0;
    const adsDamp = 1 - this.adsAmount * 0.52;
    const isHeavy = weaponDef.type === 'sniper' || weaponDef.id === 'deagle';
    this.recoilZ = Math.min(0.15, this.recoilZ + (weaponDef.type === 'sniper' ? 0.13 : 0.052) * adsDamp);
    this.recoilRotX = Math.min(0.36, this.recoilRotX + (weaponDef.type === 'sniper' ? 0.25 : 0.082) * adsDamp);
    this.recoilRotY += (Math.random() - 0.5) * (isHeavy ? 0.075 : 0.042) * adsDamp;
    this.recoilRotZ += (Math.random() - 0.5) * (isHeavy ? 0.12 : 0.068) * adsDamp;
    this.boltKick = 1.0;
    this.triggerPull = 1.0;
    this.barrelHeat = Math.min(1.0, this.barrelHeat + (weaponDef.id === 'gatling' ? 0.08 : 0.22));

    if (weaponDef.id === 'awm') {
      this.awmBoltAnim = 1.0;
    }

    if (weaponDef.type !== 'melee' && weaponDef.type !== 'grenade') {
      this.flashTimer = 0.048;
      this.flashRayMat.color.setHex(weaponDef.flashColor || 0xffb833);
      this.muzzleLight.color.setHex(weaponDef.flashColor || 0xffbb44);
      this.muzzleFlashGroup.visible = true;
      this.muzzleFlashGroup.position.set(
        THREE.MathUtils.lerp(0.21, 0.0, this.adsAmount),
        THREE.MathUtils.lerp(-0.12, -0.05, this.adsAmount),
        weaponDef.id === 'deagle' ? -0.68 : -1.12
      );
      this.muzzleFlashGroup.rotation.z = Math.random() * Math.PI * 2;
      const s = (weaponDef.id === 'awm' ? 1.45 : weaponDef.id === 'm4a1' ? 0.6 : 1.0) * (0.85 + Math.random() * 0.45) * (1 - this.adsAmount * 0.35);
      this.muzzleFlashGroup.scale.setScalar(s);
      this.muzzleLight.intensity = weaponDef.id === 'm4a1' ? 1.5 : 3.8;

      // Spawn a faint barrel heat smoke wisp!
      if (Math.random() < 0.65) {
        this._spawnBarrelSmoke(this.muzzleFlashGroup.position);
      }
    }
  }

  _spawnBarrelSmoke(localOrigin) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xdce6f2,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.028, 7, 6), mat);
    puff.position.copy(localOrigin);
    puff.position.z += 0.08;
    this.vfxGroup.add(puff);
    this.smokePuffs.push({
      mesh: puff,
      vx: (Math.random() - 0.5) * 0.08,
      vy: 0.14 + Math.random() * 0.1,
      life: 0.55,
      maxLife: 0.55,
    });
  }

  triggerSlash(heavy = false) {
    this.inspectAnim = 0;
    this.slashAnim = 1.0;
    this.slashHeavy = heavy;
    // Trigger 3D glowing melee slash ribbon!
    this.slashArc.visible = true;
    const isHero = this.activeId === 'heroblade';
    const isZombie = this.activeId === 'zombieclaw';
    this.slashArc.material.color.setHex(isHero ? 0xffcf40 : isZombie ? 0xff1e2d : 0x22e3ff);
    this.slashArc.scale.setScalar(isHero ? 1.35 : isZombie ? (heavy ? 1.3 : 1.05) : heavy ? 1.15 : 0.92);
    this.slashArc.rotation.set(0.25, 0, heavy ? -0.45 : 0.35);
  }

  addMouseSway(dx, dy) {
    const mult = 1 - this.adsAmount * 0.72;
    this.swayX = THREE.MathUtils.clamp(this.swayX - dx * 0.00022 * mult, -0.055, 0.055);
    this.swayY = THREE.MathUtils.clamp(this.swayY + dy * 0.00022 * mult, -0.042, 0.042);
    this.swayRoll = THREE.MathUtils.clamp(this.swayRoll - dx * 0.00055 * mult, -0.11, 0.11);
  }

  update(dt, moveSpeed, isReloading, reloadRatio, isFiring, isAds = false, motion = null) {
    this.elapsed += dt;

    const onGround = motion ? motion.onGround : true;
    const velY = motion ? motion.velY : 0;
    const localRight = motion ? motion.localRightSpeed : 0;
    const isCrouching = motion ? motion.isCrouching : false;

    // Detect landing impact for realistic weight dip spring!
    if (onGround && !this.wasOnGround) {
      this.landDipVel = -0.68;
    } else if (!onGround && this.wasOnGround && velY > 2) {
      this.landDipVel = 0.28;
    }
    this.wasOnGround = onGround;

    // Damped spring for jump/landing weapon weight inertia
    const springF = -this.landDip * 145 - this.landDipVel * 16;
    this.landDipVel += springF * dt;
    this.landDip = THREE.MathUtils.clamp(this.landDip + this.landDipVel * dt, -0.08, 0.055);

    // Smooth ADS lerp
    const targetAds = isAds && !isReloading ? 1 : 0;
    if (targetAds > 0) this.inspectAnim = 0;
    this.adsAmount = THREE.MathUtils.lerp(this.adsAmount, targetAds, Math.min(1, dt * 13));

    const def = this.activeId ? WEAPON_DEFS[this.activeId] : null;
    const activeModel = this.activeId ? this.models[this.activeId] : null;
    if (def && activeModel && def.hipPos && def.adsPos) {
      activeModel.position.set(
        THREE.MathUtils.lerp(def.hipPos[0], def.adsPos[0], this.adsAmount),
        THREE.MathUtils.lerp(def.hipPos[1], def.adsPos[1], this.adsAmount),
        THREE.MathUtils.lerp(def.hipPos[2], def.adsPos[2], this.adsAmount)
      );
    }

    // Muzzle flash decay
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        this.muzzleFlashGroup.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    // Mechanical bolt, trigger & slide blowback recovery
    this.boltKick = Math.max(0, this.boltKick - dt * 15);
    this.triggerPull = Math.max(0, this.triggerPull - dt * 18);
    if (this.parts.akBolt) this.parts.akBolt.position.z = -0.12 + this.boltKick * 0.075;
    if (this.parts.m4Bolt) this.parts.m4Bolt.position.z = -0.09 + this.boltKick * 0.065;
    if (this.parts.deagleSlide) this.parts.deagleSlide.position.z = this.boltKick * 0.055;

    if (this.awmBoltAnim > 0) {
      this.awmBoltAnim = Math.max(0, this.awmBoltAnim - dt * 1.6);
      const phase = 1 - this.awmBoltAnim;
      if (this.parts.awmBolt) {
        const lift = Math.sin(Math.min(1, phase * 2) * Math.PI) * 0.85;
        const pull = Math.sin(phase * Math.PI) * 0.09;
        this.parts.awmBolt.rotation.z = lift;
        this.parts.awmBolt.position.z = -0.04 + pull;
      }
    }

    // Animate real GLB rifle internal mechanical parts (Bolt Carrier, Charging Handle, Magazine, Trigger, Left Hand)!
    const glbRig = this.activeId ? this.parts.glbRigs[this.activeId] : null;
    let reloadBoltRack = 0;
    let reloadMagDrop = 0;
    let reloadMagSlapBump = 0;
    if (isReloading) {
      const r = THREE.MathUtils.clamp(reloadRatio, 0, 1);
      if (r < 0.28) {
        // Stage 1: Pull magazine cleanly out of receiver
        const p = r / 0.28;
        reloadMagDrop = p * p;
      } else if (r < 0.62) {
        // Stage 2: Insert fresh magazine upward into magwell
        const p = (r - 0.28) / 0.34;
        reloadMagDrop = Math.max(0, 1 - p * p);
        if (p > 0.82) reloadMagSlapBump = Math.sin(((p - 0.82) / 0.18) * Math.PI) * 0.032;
      } else if (r < 0.88) {
        // Stage 3: Pull charging handle / rack bolt back & release!
        const p = (r - 0.62) / 0.26;
        reloadBoltRack = Math.sin(p * Math.PI);
      }
    }

    if (glbRig) {
      const totalBolt = Math.min(1, this.boltKick + reloadBoltRack);
      if (glbRig.bolt) {
        glbRig.bolt.obj.position.copy(glbRig.bolt.restPos);
        glbRig.bolt.obj.position.z += glbRig.boltAxisZ * totalBolt * glbRig.boltTravel;
      }
      if (glbRig.chargingHandle) {
        glbRig.chargingHandle.obj.position.copy(glbRig.chargingHandle.restPos);
        glbRig.chargingHandle.obj.position.z += glbRig.boltAxisZ * reloadBoltRack * 0.68;
      }
      if (glbRig.mag) {
        glbRig.mag.obj.position.copy(glbRig.mag.restPos);
        glbRig.mag.obj.rotation.copy(glbRig.mag.restRot);
        if (reloadMagDrop > 0.001) {
          glbRig.mag.obj.position.y -= reloadMagDrop * glbRig.magDropDist;
          glbRig.mag.obj.rotation.x += reloadMagDrop * 0.35;
        }
      }
      if (glbRig.trigger) {
        glbRig.trigger.obj.rotation.copy(glbRig.trigger.restRot);
        glbRig.trigger.obj.rotation.x -= this.triggerPull * 0.28;
      }
      if (glbRig.leftHand) {
        const lh = glbRig.leftHand;
        lh.obj.position.copy(lh.restPos);
        lh.obj.rotation.copy(lh.restRot);
        if (isReloading) {
          const r = THREE.MathUtils.clamp(reloadRatio, 0, 1);
          if (r < 0.62) {
            // Left hand moves down to pull & insert magazine
            lh.obj.position.y -= reloadMagDrop * 0.18;
            lh.obj.position.z += Math.sin(Math.min(1, r / 0.62) * Math.PI) * 0.11;
          } else if (r < 0.88) {
            // Left hand reaches up & back to rack charging handle / bolt!
            lh.obj.position.y += reloadBoltRack * 0.095;
            lh.obj.position.z += reloadBoltRack * 0.16;
            lh.obj.position.x += reloadBoltRack * 0.04;
          }
        }
      }
    }

    // Barrel heat cooldown & Gatling orange-red glow
    this.barrelHeat = Math.max(0, this.barrelHeat - dt * 0.32);
    if (this.parts.gatlingHeatMat) {
      this.parts.gatlingHeatMat.emissiveIntensity = this.barrelHeat * 2.4;
    }
    if (this.parts.gatlingBarrel && this.activeId === 'gatling') {
      this.parts.gatlingBarrel.rotation.z += dt * (isFiring ? 28 : 1.5 + this.barrelHeat * 8);
    }
    if (this.parts.gatlingRing) {
      this.parts.gatlingRing.rotation.z -= dt * (isFiring ? 12 : 2.5);
    }

    // Pulsing VIP Energy Cores & Grenade LED
    const pulse = 1.3 + Math.sin(this.elapsed * 4.5) * 0.55;
    for (const m of this.parts.pulseMats) {
      m.emissiveIntensity = pulse;
    }
    if (this.parts.grenadeLedMat) {
      this.parts.grenadeLedMat.emissiveIntensity = Math.sin(this.elapsed * 9) > 0 ? 2.4 : 0.2;
    }

    // Floating VIP Weapon Aura Embers
    for (const aura of this.parts.auras) {
      if (!aura.pts.parent || !aura.pts.parent.visible) continue;
      const arr = aura.pts.geometry.attributes.position.array;
      for (let i = 0; i < aura.speeds.length; i++) {
        arr[i * 3 + 1] += aura.speeds[i] * dt;
        if (arr[i * 3 + 1] > aura.offset[1] + aura.bounds[1] * 0.65) {
          arr[i * 3] = aura.offset[0] + (Math.random() - 0.5) * aura.bounds[0];
          arr[i * 3 + 1] = aura.offset[1] - aura.bounds[1] * 0.5;
          arr[i * 3 + 2] = aura.offset[2] + (Math.random() - 0.5) * aura.bounds[2];
        }
      }
      aura.pts.geometry.attributes.position.needsUpdate = true;
    }

    // Update Barrel Smoke Puffs
    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const sp = this.smokePuffs[i];
      sp.life -= dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.scale.addScalar(dt * 2.2);
      sp.mesh.material.opacity = Math.max(0, (sp.life / sp.maxLife) * 0.22);
      if (sp.life <= 0) {
        this.vfxGroup.remove(sp.mesh);
        sp.mesh.geometry.dispose();
        sp.mesh.material.dispose();
        this.smokePuffs.splice(i, 1);
      }
    }

    // Update Melee Slash Wave Ribbon
    if (this.slashAnim > 0) {
      this.slashAnim = Math.max(0, this.slashAnim - dt * (this.slashHeavy ? 3.2 : 4.8));
      this.slashArc.rotation.z += dt * (this.slashHeavy ? -11 : 13);
      this.slashArc.material.opacity = Math.sin(this.slashAnim * Math.PI) * 0.85;
      if (this.slashAnim <= 0) this.slashArc.visible = false;
    }

    // Weapon Inspect Animation ("Soi Súng" - F key)
    let inspX = 0, inspY = 0, inspZ = 0, inspRotX = 0, inspRotY = 0, inspRotZ = 0;
    if (this.inspectAnim > 0) {
      this.inspectAnim = Math.max(0, this.inspectAnim - dt * 0.42);
      const t = 1 - this.inspectAnim;
      const env = Math.sin(t * Math.PI);
      inspX = -0.1 * env;
      inspY = 0.055 * env;
      inspZ = 0.07 * env;
      inspRotY = Math.sin(t * Math.PI * 2) * 0.65 + 0.35 * env;
      inspRotZ = -0.38 * env;
      inspRotX = 0.16 * env;
    }

    // Dynamic Tactical Sprint Pose (angles weapon smoothly across chest while sprinting!)
    const isSprinting =
      moveSpeed > 5.0 &&
      onGround &&
      !isCrouching &&
      !isAds &&
      !isFiring &&
      !isReloading &&
      this.inspectAnim <= 0 &&
      this.slashAnim <= 0 &&
      def &&
      def.type !== 'melee';
    this.sprintBlend = THREE.MathUtils.lerp(this.sprintBlend, isSprinting ? 1 : 0, Math.min(1, dt * (isSprinting ? 7.5 : 15)));

    // Recoil, Sway, Strafe Roll, Organic Breathing & Figure-8 Run Bob
    this.recoilZ = THREE.MathUtils.lerp(this.recoilZ, 0, Math.min(1, dt * 15));
    this.recoilRotX = THREE.MathUtils.lerp(this.recoilRotX, 0, Math.min(1, dt * 14));
    this.recoilRotY = THREE.MathUtils.lerp(this.recoilRotY, 0, Math.min(1, dt * 14));
    this.recoilRotZ = THREE.MathUtils.lerp(this.recoilRotZ, 0, Math.min(1, dt * 13));
    this.swayX = THREE.MathUtils.lerp(this.swayX, 0, Math.min(1, dt * 10));
    this.swayY = THREE.MathUtils.lerp(this.swayY, 0, Math.min(1, dt * 10));
    this.swayRoll = THREE.MathUtils.lerp(this.swayRoll, 0, Math.min(1, dt * 10));
    this.strafeRoll = THREE.MathUtils.lerp(this.strafeRoll, THREE.MathUtils.clamp(-localRight * 0.011, -0.085, 0.085) * (1 - this.adsAmount * 0.75), Math.min(1, dt * 10));
    this.switchAnim = Math.max(0, this.switchAnim - dt * 4.5);

    if (moveSpeed > 0.5 && onGround) this.bobTime += dt * (6.8 + moveSpeed * 0.78);
    else this.bobTime += dt * 1.75;

    const adsBobDamp = 1 - this.adsAmount * 0.82;
    const isMoving = moveSpeed > 0.5 && onGround;
    const bobAmp = (isMoving ? 0.014 + this.sprintBlend * 0.012 : 0.0032) * adsBobDamp;
    const bobX = Math.cos(this.bobTime * 0.5) * bobAmp;
    const bobY = Math.abs(Math.sin(this.bobTime * 0.5)) * bobAmp * (isMoving ? 1.35 : 0.85) - bobAmp * 0.4;
    const bobRoll = isMoving ? Math.sin(this.bobTime * 0.5) * (0.025 + this.sprintBlend * 0.045) * adsBobDamp : Math.sin(this.elapsed * 1.4) * 0.006 * adsBobDamp;

    // Multi-stage realistic Reload pose (tilts receiver cleanly for magazine swap + bolt rack bump!)
    let reloadPosX = 0, reloadPosY = 0, reloadPosZ = 0, reloadRotX = 0, reloadRotY = 0, reloadRotZ = 0;
    if (isReloading) {
      const r = THREE.MathUtils.clamp(reloadRatio, 0, 1);
      const env = Math.sin(r * Math.PI);
      const stageRoll = r < 0.62 ? 0.52 * Math.sin((r / 0.62) * Math.PI) : -0.26 * Math.sin(((r - 0.62) / 0.38) * Math.PI);
      reloadPosX = -0.055 * env;
      reloadPosY = -0.095 * env + reloadMagSlapBump;
      reloadPosZ = 0.04 * env + reloadBoltRack * 0.035;
      reloadRotX = 0.28 * env + reloadMagSlapBump * 3.5;
      reloadRotY = 0.22 * env;
      reloadRotZ = stageRoll;
    }

    // Tactical sprint position & rotation offsets
    const sprintX = -0.075 * this.sprintBlend;
    const sprintY = -0.055 * this.sprintBlend;
    const sprintZ = 0.045 * this.sprintBlend;
    const sprintRotX = -0.18 * this.sprintBlend;
    const sprintRotY = 0.44 * this.sprintBlend;
    const sprintRotZ = 0.2 * this.sprintBlend;

    // Airborne float offset
    const airY = !onGround ? THREE.MathUtils.clamp(-velY * 0.0045, -0.035, 0.035) : 0;

    let slashPosX = 0, slashPosZ = 0, slashRotX = 0, slashRotY = 0;
    if (this.slashAnim > 0) {
      const s = Math.sin(this.slashAnim * Math.PI);
      slashPosX = -s * (this.slashHeavy ? 0.28 : 0.2);
      slashPosZ = -s * (this.slashHeavy ? 0.24 : 0.14);
      slashRotX = -s * (this.slashHeavy ? 1.1 : 0.7);
      slashRotY = s * (this.slashHeavy ? 0.85 : 0.6);
    }

    this.root.position.set(
      this.swayX + bobX + slashPosX + inspX + reloadPosX + sprintX,
      this.swayY + bobY + this.landDip + airY - this.switchAnim * 0.28 + inspY + reloadPosY + sprintY,
      this.recoilZ + slashPosZ + inspZ + reloadPosZ + sprintZ
    );
    this.root.rotation.set(
      this.recoilRotX - this.switchAnim * 0.45 + slashRotX + inspRotX + reloadRotX + sprintRotX + this.landDip * 1.4,
      this.recoilRotY + slashRotY + inspRotY + reloadRotY + sprintRotY,
      this.recoilRotZ + this.swayRoll + this.strafeRoll + bobRoll + inspRotZ + reloadRotZ + sprintRotZ
    );
  }
}

// Helper to attach ultra-detailed 3D weapons matching studio artwork (`wpn_*.jpg`) to characters!
// Origin (0,0,0) = exact Pistol Grip (right hand), Muzzle points along -Z, Stock extends to +Z!
export async function createThirdPersonWeapon(weaponId) {
  const def = WEAPON_DEFS[weaponId] || WEAPON_DEFS.ak47;
  const holder = new THREE.Group();
  holder.userData.foregripZ = -0.34;
  holder.userData.muzzleZ = -0.82;

  const box = (w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    holder.add(m);
    return m;
  };
  const cyl = (rt, rb, len, x, y, z, mat, rx = Math.PI / 2, ry = 0, rz = 0, seg = 12) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, len, seg), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    holder.add(m);
    return m;
  };

  // 1. REAL PBR GLB MODELS (AK-47 PBR Tactical & Colt AR-15 SP1) — exact pistol-grip origin alignment!
  if (def.glbUrl) {
    try {
      const template = await loadWeaponGLB(def.glbUrl);
      const clone = template.clone(true);
      clone.traverse((obj) => {
        if (obj.name && /cal_7_62x39/i.test(obj.name)) obj.visible = false;
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.frustumCulled = false;
        }
      });
      const pivot = new THREE.Group();
      pivot.add(clone);
      pivot.rotation.y = def.glbRotY || 0;
      pivot.updateMatrixWorld(true);

      const b = new THREE.Box3();
      clone.traverse((obj) => { if (obj.isMesh && obj.visible) b.expandByObject(obj); });
      const size = new THREE.Vector3();
      b.getSize(size);
      const targetLen = 1.06;
      const scale = targetLen / Math.max(0.01, size.z);
      pivot.scale.setScalar(scale);
      pivot.updateMatrixWorld(true);

      const sBox = new THREE.Box3();
      clone.traverse((obj) => { if (obj.isMesh && obj.visible) sBox.expandByObject(obj); });
      const sCenter = new THREE.Vector3();
      sBox.getCenter(sCenter);
      // Place trigger/pistol grip right at (0,0,0) so Right Hand holds grip & Stock rests toward shoulder!
      pivot.position.set(-sCenter.x, -sCenter.y + 0.045, -sCenter.z - 0.16);
      holder.add(pivot);
      holder.userData.foregripZ = -0.35;
      holder.userData.muzzleZ = -0.76;
      return holder;
    } catch {
      // Fallback to high-detail procedural model below
    }
  }

  const carbonMat = getCyberCarbonMaterial();
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1d232c, metalness: 0.84, roughness: 0.28 });
  const gunSteel = new THREE.MeshStandardMaterial({ color: 0x2d3644, metalness: 0.88, roughness: 0.24 });
  const matteBlack = new THREE.MeshStandardMaterial({ color: 0x14181f, metalness: 0.42, roughness: 0.58 });
  const gripMat = getGunGripMaterial();

  // 2. M4A1-S CYBER PULSE (Matches wpn_m4a1.jpg: carbon receiver, glowing cyan rails, suppressor, holo optic!)
  if (weaponId === 'm4a1') {
    const cyanGlow = new THREE.MeshStandardMaterial({
      color: 0x38e8ff,
      emissive: 0x00d8ff,
      emissiveIntensity: 1.8,
      metalness: 0.3,
      roughness: 0.2,
    });
    // Upper & lower carbon receiver
    box(0.068, 0.095, 0.34, 0, 0.06, -0.08, carbonMat);
    box(0.056, 0.04, 0.32, 0, 0.115, -0.09, darkMetal); // Picatinny top rail
    // Glowing neon cyan energy strips along receiver & handguard (iconic Cyber Pulse look!)
    box(0.074, 0.016, 0.31, 0, 0.072, -0.10, cyanGlow);
    box(0.070, 0.014, 0.24, 0, 0.065, -0.40, cyanGlow);
    // Ventilated quad-rail handguard
    box(0.064, 0.076, 0.28, 0, 0.064, -0.39, carbonMat);
    // Fluted matte-black tactical suppressor!
    cyl(0.027, 0.027, 0.28, 0, 0.068, -0.68, matteBlack, Math.PI / 2, 0, 0, 14);
    cyl(0.029, 0.029, 0.025, 0, 0.068, -0.56, cyanGlow, Math.PI / 2, 0, 0, 14);
    // Pistol grip at (0,0,0) + trigger guard
    box(0.044, 0.125, 0.055, 0, -0.025, 0.015, gripMat, 0.26);
    box(0.024, 0.014, 0.09, 0, -0.015, -0.055, darkMetal);
    // Angled foregrip for left hand
    box(0.038, 0.08, 0.042, 0, -0.012, -0.37, gripMat, -0.22);
    // Curved 30-rd STANAG magazine
    box(0.042, 0.16, 0.068, 0, -0.055, -0.17, darkMetal, -0.18);
    box(0.046, 0.02, 0.072, 0, -0.13, -0.185, cyanGlow, -0.18);
    // Collapsible tactical buttstock
    cyl(0.022, 0.022, 0.24, 0, 0.07, 0.20, darkMetal);
    box(0.048, 0.125, 0.15, 0, 0.038, 0.28, carbonMat);
    // Holographic Red-Dot Sight (matches wpn_m4a1.jpg!)
    box(0.052, 0.058, 0.105, 0, 0.155, -0.07, matteBlack);
    box(0.034, 0.034, 0.008, 0, 0.158, -0.07, cyanGlow);
    holder.userData.foregripZ = -0.37;
    holder.userData.muzzleZ = -0.84;
    return holder;
  }

  // 3. AWM CRIMSON DRAGON (Matches wpn_awm.jpg: crimson/gold body, long scope, fluted barrel, muzzle brake, bipod!)
  if (weaponId === 'awm') {
    const crimsonMat = getCrimsonDragonMaterial();
    const goldMat = getGoldDragonMaterial();
    // Long crimson-red sniper chassis & thumbhole stock
    box(0.068, 0.102, 0.56, 0, 0.055, -0.14, crimsonMat);
    box(0.056, 0.115, 0.28, 0, 0.028, 0.26, crimsonMat);
    box(0.058, 0.038, 0.14, 0, 0.105, 0.23, matteBlack); // Cheek riser
    // Sculpted gold dragon trim plates & rails
    box(0.074, 0.024, 0.44, 0, 0.072, -0.18, goldMat);
    box(0.052, 0.018, 0.28, 0, 0.116, -0.12, goldMat);
    // Heavy fluted precision barrel + rectangular muzzle brake!
    cyl(0.019, 0.023, 0.58, 0, 0.076, -0.68, darkMetal, Math.PI / 2, 0, 0, 14);
    box(0.044, 0.044, 0.095, 0, 0.076, -0.99, goldMat);
    // High-power tactical Sniper Scope with rings & glowing amber objective lens!
    cyl(0.024, 0.024, 0.34, 0, 0.175, -0.13, matteBlack, Math.PI / 2, 0, 0, 14);
    cyl(0.034, 0.025, 0.095, 0, 0.175, -0.33, darkMetal, Math.PI / 2, 0, 0, 14);
    cyl(0.029, 0.024, 0.075, 0, 0.175, 0.06, darkMetal, Math.PI / 2, 0, 0, 14);
    box(0.026, 0.048, 0.028, 0, 0.138, -0.05, goldMat);
    box(0.026, 0.048, 0.028, 0, 0.138, -0.22, goldMat);
    // Bolt handle + box magazine + pistol grip at (0,0,0)
    cyl(0.008, 0.008, 0.07, -0.055, 0.075, -0.02, goldMat, 0, 0, Math.PI / 2, 8);
    box(0.042, 0.12, 0.052, 0, -0.025, 0.015, gripMat, 0.24);
    box(0.046, 0.11, 0.095, 0, -0.042, -0.17, darkMetal);
    // Folded bipod legs under forend
    cyl(0.009, 0.009, 0.24, 0.04, 0.01, -0.52, gunSteel, Math.PI / 2 + 0.12);
    cyl(0.009, 0.009, 0.24, -0.04, 0.01, -0.52, gunSteel, Math.PI / 2 + 0.12);
    holder.userData.foregripZ = -0.36;
    holder.userData.muzzleZ = -1.04;
    return holder;
  }

  // 4. GATLING VULCAN INFERNO (Matches wpn_gatling.jpg: 6 rotating barrels w/ molten orange tips, ammo drum, carry handle!)
  if (weaponId === 'gatling') {
    const moltenGlow = new THREE.MeshStandardMaterial({
      color: 0xff7a1a,
      emissive: 0xff4d00,
      emissiveIntensity: 1.9,
      metalness: 0.45,
      roughness: 0.28,
    });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a838, metalness: 0.9, roughness: 0.22 });
    // Heavy rotary motor housing
    cyl(0.092, 0.098, 0.38, 0, 0.04, -0.12, darkMetal, Math.PI / 2, 0, 0, 14);
    box(0.14, 0.12, 0.28, 0, 0.04, -0.10, gunSteel);
    // 6-Barrel Rotary Cluster + Clamp Rings + Glowing Molten Orange Muzzle Tips!
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const bx = Math.cos(ang) * 0.052;
      const by = 0.04 + Math.sin(ang) * 0.052;
      cyl(0.013, 0.013, 0.62, bx, by, -0.60, gunSteel, Math.PI / 2, 0, 0, 8);
      cyl(0.0145, 0.0145, 0.14, bx, by, -0.86, moltenGlow, Math.PI / 2, 0, 0, 8);
    }
    cyl(0.076, 0.076, 0.036, 0, 0.04, -0.46, darkMetal, Math.PI / 2, 0, 0, 16);
    cyl(0.076, 0.076, 0.036, 0, 0.04, -0.76, darkMetal, Math.PI / 2, 0, 0, 16);
    // Top chainsaw carry handle (for left hand!) + rear trigger grip at (0,0,0)
    box(0.022, 0.095, 0.026, 0, 0.16, -0.08, darkMetal);
    box(0.022, 0.095, 0.026, 0, 0.16, -0.34, darkMetal);
    box(0.032, 0.026, 0.30, 0, 0.205, -0.21, moltenGlow);
    box(0.046, 0.12, 0.056, 0, -0.02, 0.04, gripMat, 0.2);
    // Heavy underslung rotary ammo drum + brass belt!
    cyl(0.11, 0.11, 0.16, -0.04, -0.12, -0.18, matteBlack, 0, 0, Math.PI / 2, 16);
    box(0.05, 0.11, 0.09, -0.09, -0.04, -0.18, brassMat, 0, 0, 0.3);
    holder.userData.foregripZ = -0.30;
    holder.userData.muzzleZ = -0.94;
    return holder;
  }

  // 5. DESERT EAGLE TITANIUM (Heavy iconic beveled .50 AE sidearm!)
  if (weaponId === 'deagle') {
    const titanium = new THREE.MeshStandardMaterial({ color: 0xbac4d0, metalness: 0.9, roughness: 0.2 });
    box(0.046, 0.068, 0.28, 0, 0.068, -0.10, titanium);
    box(0.042, 0.028, 0.24, 0, 0.032, -0.09, darkMetal);
    box(0.042, 0.115, 0.058, 0, -0.022, 0.01, gripMat, 0.22);
    holder.userData.foregripZ = -0.04;
    holder.userData.muzzleZ = -0.26;
    return holder;
  }

  // 6. KATANA VIPER NEO & SONG KIẾM ANH HÙNG (Detailed glowing energy blades!)
  if (def.type === 'melee') {
    if (weaponId === 'zombieclaw') return holder;
    const isHero = weaponId === 'heroblade';
    const edgeMat = new THREE.MeshStandardMaterial({
      color: isHero ? 0xffd740 : 0x38e8ff,
      emissive: isHero ? 0xffa000 : 0x00d8ff,
      emissiveIntensity: 1.7,
      metalness: 0.7,
      roughness: 0.18,
    });
    cyl(0.019, 0.019, 0.24, 0, 0, 0.06, gripMat, Math.PI / 2); // Wrapped hilt
    box(0.08, 0.08, 0.016, 0, 0, -0.065, isHero ? getGoldDragonMaterial() : darkMetal); // Tsuba guard
    box(0.018, 0.052, 0.88, 0, 0.008, -0.52, gunSteel); // Blade spine
    box(0.022, 0.018, 0.88, 0, 0.035, -0.52, edgeMat); // Glowing plasma edge
    holder.userData.foregripZ = 0.02;
    holder.userData.muzzleZ = -0.96;
    return holder;
  }

  // 7. TACTICAL GRENADES (HE / Flashbang / Smoke)
  if (def.type === 'grenade') {
    if (weaponId === 'flashbang') {
      cyl(0.044, 0.044, 0.15, 0, 0.02, -0.02, new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.7, roughness: 0.3 }), 0);
      cyl(0.046, 0.046, 0.03, 0, 0.03, -0.02, new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.8 }), 0);
    } else if (weaponId === 'smoke') {
      cyl(0.046, 0.046, 0.16, 0, 0.02, -0.02, new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.45 }), 0);
      cyl(0.048, 0.048, 0.032, 0, 0.01, -0.02, new THREE.MeshStandardMaterial({ color: 0x2dd4bf, emissive: 0x14b8a6, emissiveIntensity: 0.6 }), 0);
    } else {
      const nade = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), new THREE.MeshStandardMaterial({ color: 0x3b4f31, roughness: 0.6 }));
      nade.position.set(0, 0.02, -0.02);
      holder.add(nade);
    }
    return holder;
  }

  // Generic tactical rifle fallback
  box(0.065, 0.10, 0.44, 0, 0.055, -0.12, darkMetal);
  cyl(0.018, 0.018, 0.42, 0, 0.068, -0.52, gunSteel);
  box(0.042, 0.12, 0.054, 0, -0.02, 0.01, gripMat, 0.22);
  return holder;
}

export class DroppedWeapon {
  constructor(scene, weaponId, pos, mag, reserve) {
    this.scene = scene;
    this.weaponId = weaponId;
    this.def = WEAPON_DEFS[weaponId] || WEAPON_DEFS.ak47;
    this.pos = pos.clone();
    this.mag = mag;
    this.reserve = reserve;
    this.life = 28.0;
    this.pickupDelay = 0.65; // Prevents instant re-pickup right when pressing G!
    this._disposed = false;

    this.group = new THREE.Group();
    this.gun = new THREE.Group();
    this.gun.scale.setScalar(1.12);
    this.gun.rotation.set(0, 0, Math.PI * 0.08);
    this.gun.position.y = 0.26;
    this.group.add(this.gun);

    // Attach crisp 3D weapon mesh asynchronously (supports both PBR GLB rifles & procedural weapons!)
    Promise.resolve(createThirdPersonWeapon(weaponId))
      .then((mesh) => {
        if (this._disposed || !mesh) return;
        this.gun.add(mesh);
      })
      .catch(() => {});

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.42, 20),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    this.ring = ring;
    this.group.add(ring);

    this.group.position.copy(this.pos);
    this.scene.add(this.group);
  }

  update(dt, elapsed) {
    this.life -= dt;
    if (this.pickupDelay > 0) this.pickupDelay -= dt;
    this.gun.rotation.y += dt * 1.65;
    this.gun.position.y = 0.26 + Math.sin(elapsed * 3.8) * 0.05;
    this.ring.material.opacity = 0.42 + Math.sin(elapsed * 5.0) * 0.24;
    return this.life > 0;
  }

  dispose() {
    this._disposed = true;
    this.group.traverse((obj) => {
      if (obj.isMesh) {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      }
    });
    this.scene.remove(this.group);
  }
}

export class EffectsManager {
  constructor(scene) {
    this.scene = scene;
    this.tracers = [];
    this.particles = [];
    this.shells = [];
    this.grenades = [];
    this.decals = [];
    this.smokeClouds = [];
    this.worldFlashes = [];
    this.maxDecals = 64;

    this.shellGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.036, 6);
    this.shellMat = new THREE.MeshStandardMaterial({ color: 0xe8b948, metalness: 0.92, roughness: 0.18 });
    this.impactGeo = new THREE.BoxGeometry(0.048, 0.048, 0.048);
    this.sparkStreakGeo = new THREE.BoxGeometry(0.018, 0.018, 0.22);
    this.tracerGeo = new THREE.CylinderGeometry(0.018, 0.028, 1.0, 6, 1, true);
    this.tracerGeo.rotateX(Math.PI / 2); // Align cylinder along +Z so lookAt points straight along bullet path!
    this.debrisGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    this.explosionSphereGeo = new THREE.SphereGeometry(0.5, 12, 10);
    this.grenadeGeo = new THREE.SphereGeometry(0.11, 10, 8);
    this.canisterGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.19, 10);
    this.smokePuffGeo = new THREE.IcosahedronGeometry(1.0, 1);
    this.decalGeo = new THREE.PlaneGeometry(0.20, 0.20);
    const holeTex = getBulletHoleTexture();
    this.decalMatWood = new THREE.MeshBasicMaterial({ map: holeTex, color: 0x5c361a, transparent: true, opacity: 0.94, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.decalMatMetal = new THREE.MeshBasicMaterial({ map: holeTex, color: 0x1b222c, transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.decalMatConcrete = new THREE.MeshBasicMaterial({ map: holeTex, color: 0x3b3d42, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });

    // Shared reusable dynamic world muzzle-flash PointLight (zero light allocation per shot!)
    this.worldFlashLight = new THREE.PointLight(0xffb844, 0, 15);
    this.scene.add(this.worldFlashLight);
    this.worldFlashLightTimer = 0;
    this._muzzlePlaneGeo = new THREE.PlaneGeometry(0.68, 0.68);
  }

  setMaxDecals(n) {
    this.maxDecals = Math.max(0, n);
    while (this.decals.length > this.maxDecals) {
      const old = this.decals.shift();
      this.scene.remove(old.mesh);
    }
  }

  clear() {
    for (const t of this.tracers) {
      this.scene.remove(t.line);
      t.line.material.dispose();
    }
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      p.mesh.material.dispose();
    }
    for (const s of this.shells) this.scene.remove(s.mesh);
    for (const g of this.grenades) {
      this.scene.remove(g.mesh);
      g.mesh.material.dispose();
    }
    for (const d of this.decals) {
      this.scene.remove(d.mesh);
    }
    for (const sc of this.smokeClouds) {
      for (const puff of sc.puffs) {
        this.scene.remove(puff.mesh);
        puff.mesh.material.dispose();
      }
    }
    for (const wf of this.worldFlashes) {
      this.scene.remove(wf.group);
      wf.mat.dispose();
    }
    this.worldFlashLight.intensity = 0;
    this.worldFlashLightTimer = 0;
    this.tracers = [];
    this.particles = [];
    this.shells = [];
    this.grenades = [];
    this.decals = [];
    this.smokeClouds = [];
    this.worldFlashes = [];
  }

  // World-space fiery 3D muzzle starburst + dynamic light illuminating walls/crates/teammates!
  spawnWorldMuzzleFlash(pos, dir, color = 0xffb833, scale = 1.0) {
    this.worldFlashLight.position.copy(pos);
    this.worldFlashLight.color.setHex(color);
    this.worldFlashLight.intensity = 6.5 * scale;
    this.worldFlashLightTimer = 0.095;

    const tex = getMuzzleFlashTexture();
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const group = new THREE.Group();
    const p1 = new THREE.Mesh(this._muzzlePlaneGeo, mat);
    const p2 = new THREE.Mesh(this._muzzlePlaneGeo, mat);
    p2.rotation.y = Math.PI / 2;
    const p3 = new THREE.Mesh(this._muzzlePlaneGeo, mat);
    p3.rotation.x = Math.PI / 2;
    group.add(p1, p2, p3);
    group.position.copy(pos);
    if (dir) group.lookAt(pos.clone().add(dir));
    group.rotation.z += Math.random() * Math.PI * 2;
    group.scale.setScalar(scale * (0.95 + Math.random() * 0.35));
    this.scene.add(group);
    this.worldFlashes.push({ group, mat, life: 0.095, maxLife: 0.095 });

    // Subtle rising gunsmoke wisp from barrel (kept small & offset so crosshair stays 100% clear!)
    const smokeMat = new THREE.MeshBasicMaterial({ color: 0xdbe4ee, transparent: true, opacity: 0.14, depthWrite: false });
    const smoke = new THREE.Mesh(this.smokePuffGeo, smokeMat);
    smoke.position.set(pos.x, pos.y + 0.06, pos.z);
    smoke.scale.setScalar(0.055 * scale);
    this.scene.add(smoke);
    this.particles.push({
      mesh: smoke,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.72 + Math.random() * 0.35, (Math.random() - 0.5) * 0.4),
      life: 0.35,
      maxLife: 0.35,
      gravity: -0.35,
      expandRate: 0.42,
    });
  }

  // Persistent bullet hole crater aligned cleanly to wall/crate surface normal + material-specific particles!
  spawnBulletDecal(point, normal, surfaceType = 'concrete') {
    if (this.maxDecals <= 0 || !point || !normal) return;
    const mat = surfaceType === 'wood' ? this.decalMatWood : surfaceType === 'metal' ? this.decalMatMetal : this.decalMatConcrete;
    const mesh = new THREE.Mesh(this.decalGeo, mat);
    mesh.position.copy(point).addScaledVector(normal, 0.012);
    const lookTarget = mesh.position.clone().add(normal);
    mesh.lookAt(lookTarget);
    const scale = 0.72 + Math.random() * 0.55;
    mesh.scale.setScalar(scale);
    this.scene.add(mesh);
    this.decals.push({ mesh, life: 22.0 });

    while (this.decals.length > this.maxDecals) {
      const old = this.decals.shift();
      this.scene.remove(old.mesh);
    }

    // Surface-specific realistic debris, ricochet spark streaks & impact dust cloud!
    if (surfaceType === 'wood') {
      this.spawnImpact(point, 0xc28546, 8, normal);
      this._spawnDustPuff(point, normal, 0xb89368, 0.24);
    } else if (surfaceType === 'metal') {
      this.spawnSparkShower(point, normal, 0xffe07d, 10);
      this._spawnDustPuff(point, normal, 0xffc866, 0.16);
    } else {
      this.spawnSparkShower(point, normal, 0xffd27a, 5);
      this.spawnImpact(point, 0xa8b2be, 6, normal);
      this._spawnDustPuff(point, normal, 0xc6cdd6, 0.28);
    }
  }

  _spawnDustPuff(point, normal, color, startScale = 0.22) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.48, depthWrite: false });
    const mesh = new THREE.Mesh(this.smokePuffGeo, mat);
    mesh.position.copy(point).addScaledVector(normal, 0.08);
    mesh.scale.setScalar(startScale);
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vel: normal.clone().multiplyScalar(0.9).add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.55, (Math.random() - 0.5) * 0.5)),
      life: 0.48,
      maxLife: 0.48,
      gravity: 0.4,
      expandRate: 1.4,
    });
  }

  // Hot luminous ricochet spark streaks bouncing off metal & concrete!
  spawnSparkShower(pos, normal, color = 0xffe07d, count = 9) {
    const n = normal || new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffffff : color,
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sparkStreakGeo, mat);
      mesh.position.copy(pos);
      const vel = n.clone().multiplyScalar(3.5 + Math.random() * 5.5).add(
        new THREE.Vector3((Math.random() - 0.5) * 7.5, Math.random() * 4.5 + 0.5, (Math.random() - 0.5) * 7.5)
      );
      mesh.lookAt(pos.clone().add(vel));
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life: 0.22 + Math.random() * 0.16, maxLife: 0.38, gravity: 15, orientVel: true });
    }
  }

  // Expanding volumetric tactical Smoke Cloud that visually conceals lanes & blocks Bot Line-of-Sight!
  spawnSmokeCloud(pos) {
    const puffs = [];
    const puffCount = 11;
    for (let i = 0; i < puffCount; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0xd2dce6 : 0xb8c6d4,
        roughness: 1.0,
        metalness: 0.0,
        transparent: true,
        opacity: 0.02,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.smokePuffGeo, mat);
      const ang = (i / puffCount) * Math.PI * 2 + Math.random() * 0.4;
      const rad = i === 0 ? 0.2 : 1.0 + Math.random() * 1.9;
      const targetPos = new THREE.Vector3(
        pos.x + Math.cos(ang) * rad,
        pos.y + 1.05 + (i % 3) * 0.75 + Math.random() * 0.35,
        pos.z + Math.sin(ang) * rad
      );
      mesh.position.copy(pos).add(new THREE.Vector3(0, 0.35, 0));
      mesh.scale.setScalar(0.35);
      this.scene.add(mesh);
      puffs.push({
        mesh,
        targetPos,
        targetScale: 1.75 + Math.random() * 1.15,
        spin: (Math.random() - 0.5) * 0.45,
      });
    }
    this.smokeClouds.push({
      center: pos.clone().add(new THREE.Vector3(0, 1.5, 0)),
      radius: 4.4,
      age: 0,
      duration: 13.0,
      puffs,
    });
  }

  // Returns true if line segment p1 -> p2 passes through an active tactical smoke cloud!
  isBlockedBySmoke(p1, p2) {
    if (this.smokeClouds.length === 0) return false;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dz = p2.z - p1.z;
    const lenSq = dx * dx + dy * dy + dz * dz;
    if (lenSq < 1e-4) return false;

    for (let i = 0; i < this.smokeClouds.length; i++) {
      const sc = this.smokeClouds[i];
      if (sc.age < 0.45 || sc.age > sc.duration - 1.2) continue;
      const t = Math.max(0, Math.min(1, ((sc.center.x - p1.x) * dx + (sc.center.y - p1.y) * dy + (sc.center.z - p1.z) * dz) / lenSq));
      const cx = p1.x + dx * t - sc.center.x;
      const cy = p1.y + dy * t - sc.center.y;
      const cz = p1.z + dz * t - sc.center.z;
      if (cx * cx + cy * cy + cz * cz <= sc.radius * sc.radius) {
        return true;
      }
    }
    return false;
  }

  spawnFlashBurst(pos) {
    const sphere = new THREE.Mesh(
      this.explosionSphereGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1.0 })
    );
    sphere.position.copy(pos);
    this.scene.add(sphere);
    this.particles.push({
      mesh: sphere,
      vel: new THREE.Vector3(0, 0, 0),
      life: 0.24,
      maxLife: 0.24,
      gravity: 0,
      expandRate: 22,
    });
  }

  // Physically eject a spinning brass shell casing into world space!
  spawnShellCasing(worldPos, rightDir, upDir, forwardDir) {
    const mesh = new THREE.Mesh(this.shellGeo, this.shellMat);
    mesh.position.copy(worldPos);
    mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    this.scene.add(mesh);

    const vel = new THREE.Vector3()
      .addScaledVector(rightDir, 2.2 + Math.random() * 1.2)
      .addScaledVector(upDir, 1.4 + Math.random() * 0.8)
      .addScaledVector(forwardDir, (Math.random() - 0.5) * 0.9);

    this.shells.push({
      mesh,
      vel,
      spin: new THREE.Vector3(14 + Math.random() * 10, 12 + Math.random() * 10, 16),
      life: 1.4,
    });
  }

  // Glowing 3D luminous bullet tracer streak flying visibly from muzzle to impact!
  spawnTracer(start, end, color = 0xffd25a, isSniperTrail = false) {
    const diff = end.clone().sub(start);
    const totalDist = diff.length();
    if (totalDist < 0.25) return;
    while (this.tracers.length >= 24) {
      const old = this.tracers.shift();
      this.scene.remove(old.line);
      old.line.material.dispose();
    }
    const dir = diff.divideScalar(totalDist);
    const segLen = Math.min(totalDist, isSniperTrail ? totalDist : 14.0);
    const mat = new THREE.MeshBasicMaterial({
      color: isSniperTrail ? 0xffe6b8 : color,
      transparent: true,
      opacity: isSniperTrail ? 0.65 : 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.tracerGeo, mat);
    mesh.scale.set(isSniperTrail ? 1.6 : 1, isSniperTrail ? 1.6 : 1, segLen);
    mesh.position.copy(start).addScaledVector(dir, segLen * 0.5);
    mesh.lookAt(end);
    this.scene.add(mesh);
    const dur = isSniperTrail ? 0.55 : Math.min(0.20, Math.max(0.11, totalDist / 185));
    this.tracers.push({
      line: mesh,
      start: start.clone(),
      end: end.clone(),
      dir,
      totalDist,
      segLen,
      speed: isSniperTrail ? 0 : 185,
      traveled: segLen * 0.5,
      life: dur,
      maxLife: dur,
    });
  }

  spawnImpact(pos, color = 0xffcc66, count = 8, normal = null) {
    const n = normal || new THREE.Vector3(0, 1, 0);
    // Strict agy-fast-inspired particle budget cap (prevents GC spikes in heavy firefights!)
    while (this.particles.length > 92) {
      const old = this.particles.shift();
      this.scene.remove(old.mesh);
      old.mesh.material.dispose();
    }
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.impactGeo, mat);
      mesh.position.copy(pos);
      const vel = n.clone().multiplyScalar(2.0 + Math.random() * 2.5).add(
        new THREE.Vector3((Math.random() - 0.5) * 6.0, Math.random() * 4.2 + 0.8, (Math.random() - 0.5) * 6.0)
      );
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life: 0.35 + Math.random() * 0.2, maxLife: 0.5, gravity: 14 });
    }
  }

  // Signature weapon Kill-Effect VFX burst (Cyan Cyber Voxels / Crimson Dragon Embers / Ice Crystals!)
  spawnKillVfx(pos, style = 'cyber') {
    const color =
      style === 'crimson' ? 0xff4524 :
      style === 'gold' ? 0xfacc15 :
      style === 'frost' ? 0x67e8f9 : 0x38e8ff;
    const count = 16;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffffff : color,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.impactGeo, mat);
      mesh.scale.setScalar(1.35 + Math.random() * 0.9);
      mesh.position.set(pos.x + (Math.random() - 0.5) * 0.6, pos.y + 0.6 + Math.random() * 0.9, pos.z + (Math.random() - 0.5) * 0.6);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 4.5,
        2.4 + Math.random() * 4.2,
        (Math.random() - 0.5) * 4.5
      );
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life: 0.65 + Math.random() * 0.3, maxLife: 0.95, gravity: style === 'frost' ? 4 : -1.2 });
    }
  }

  // Blazing 3D Atomic Pulse beam for Godzilla Ultimate!
  spawnAtomicBeam(start, end, color = 0x38e8ff) {
    const diff = end.clone().sub(start);
    const len = Math.max(0.5, diff.length());
    const dir = diff.clone().divideScalar(len);
    const geo = new THREE.CylinderGeometry(0.22, 0.36, len, 10, 1, true);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(geo, mat);
    beam.position.copy(start).addScaledVector(dir, len * 0.5);
    beam.lookAt(end);
    this.scene.add(beam);
    this.particles.push({
      mesh: beam,
      vel: new THREE.Vector3(0, 0, 0),
      life: 0.55,
      maxLife: 0.55,
      gravity: 0,
      expandRate: 0.8,
    });
  }

  // Expanding 3D Energy Nova Ring (Shimo Frost Nova / Vanguard EMP!)
  spawnNovaRing(pos, color = 0x67e8f9, expandRate = 26) {
    const ringGeo = new THREE.RingGeometry(0.5, 1.05, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, pos.y + 0.3, pos.z);
    this.scene.add(ring);
    this.particles.push({
      mesh: ring,
      vel: new THREE.Vector3(0, 0.25, 0),
      life: 0.55,
      maxLife: 0.55,
      gravity: 0,
      expandRate,
    });
  }

  spawnExplosion(pos) {
    const sphere = new THREE.Mesh(
      this.explosionSphereGeo,
      new THREE.MeshBasicMaterial({ color: 0xff8c24, transparent: true, opacity: 0.9 })
    );
    sphere.position.copy(pos);
    this.scene.add(sphere);
    this.particles.push({
      mesh: sphere,
      vel: new THREE.Vector3(0, 0.4, 0),
      life: 0.32,
      maxLife: 0.32,
      gravity: 0,
      expandRate: 14,
    });

    // Expanding horizontal shockwave blast ring for cinematic HE / C4 explosions!
    const ringGeo = new THREE.RingGeometry(0.45, 0.85, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd07a,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, pos.y + 0.25, pos.z);
    this.scene.add(ring);
    this.particles.push({
      mesh: ring,
      vel: new THREE.Vector3(0, 0.15, 0),
      life: 0.42,
      maxLife: 0.42,
      gravity: 0,
      expandRate: 22,
    });

    for (let i = 0; i < 24; i++) {
      const col = i % 3 === 0 ? 0xff4400 : i % 3 === 1 ? 0xffbb33 : 0x333333;
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.debrisGeo, mat);
      mesh.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 18,
        Math.random() * 11 + 3,
        (Math.random() - 0.5) * 18
      );
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life: 0.55 + Math.random() * 0.35, maxLife: 0.9, gravity: 18 });
    }
  }

  throwGrenade(origin, direction, owner, onExplode, grenadeType = 'he') {
    const isCanister = grenadeType === 'flash' || grenadeType === 'smoke';
    const mat =
      grenadeType === 'flash'
        ? new THREE.MeshStandardMaterial({ color: 0xdbeafe, emissive: 0x38bdf8, emissiveIntensity: 0.8 })
        : grenadeType === 'smoke'
          ? new THREE.MeshStandardMaterial({ color: 0x475569, emissive: 0x2dd4bf, emissiveIntensity: 0.55 })
          : new THREE.MeshStandardMaterial({ color: 0x3d5432, emissive: 0xaa2200, emissiveIntensity: 0.6 });
    const mesh = new THREE.Mesh(isCanister ? this.canisterGeo : this.grenadeGeo, mat);
    mesh.position.copy(origin);
    this.scene.add(mesh);

    const vel = direction.clone().multiplyScalar(grenadeType === 'smoke' ? 18 : 21);
    vel.y += 4.5;

    const fuse = grenadeType === 'flash' ? 1.35 : grenadeType === 'smoke' ? 1.55 : 1.75;
    this.grenades.push({ mesh, vel, fuse, owner, onExplode, grenadeType });
  }

  update(dt, mapWorld) {
    if (this.worldFlashLightTimer > 0) {
      this.worldFlashLightTimer -= dt;
      if (this.worldFlashLightTimer <= 0) {
        this.worldFlashLight.intensity = 0;
      } else {
        this.worldFlashLight.intensity *= 0.72;
      }
    }
    for (let i = this.worldFlashes.length - 1; i >= 0; i--) {
      const wf = this.worldFlashes[i];
      wf.life -= dt;
      wf.mat.opacity = Math.max(0, wf.life / wf.maxLife);
      if (wf.life <= 0) {
        this.scene.remove(wf.group);
        wf.mat.dispose();
        this.worldFlashes.splice(i, 1);
      }
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.dir) {
        t.traveled = Math.min(t.totalDist - t.segLen * 0.5, t.traveled + t.speed * dt);
        t.line.position.copy(t.start).addScaledVector(t.dir, t.traveled);
      }
      t.line.material.opacity = Math.max(0, t.life / t.maxLife);
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.material.dispose();
        this.tracers.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.orientVel && p.vel.lengthSq() > 0.05) {
        p.mesh.lookAt(p.mesh.position.clone().add(p.vel));
      }
      if (p.expandRate) p.mesh.scale.addScalar(p.expandRate * dt);
      p.mesh.material.opacity = Math.max(0, p.life / p.maxLife);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      }
    }

    // Update ejected spinning brass shell casings
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.life -= dt;
      s.vel.y -= 13.5 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.spin.x * dt;
      s.mesh.rotation.y += s.spin.y * dt;
      if (s.mesh.position.y < 0.02) {
        s.mesh.position.y = 0.02;
        s.vel.y = -s.vel.y * 0.35;
        s.vel.x *= 0.65;
        s.vel.z *= 0.65;
      }
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.shells.splice(i, 1);
      }
    }

    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.vel.y -= 20 * dt;
      const prev = g.mesh.position;
      const stepVec = g.vel.clone().multiplyScalar(dt);
      const stepDist = stepVec.length();
      const next = prev.clone().add(stepVec);

      // Swept raycast collision prevents grenades from tunneling through walls & GLB meshes!
      if (mapWorld && stepDist > 1e-4) {
        const dir = stepVec.clone().divideScalar(stepDist);
        const hit = mapWorld.raycast(prev, dir, stepDist + 0.14, false);
        if (hit) {
          const n = hit.normal;
          next.copy(hit.point).addScaledVector(n, 0.14);
          const vn = g.vel.dot(n);
          if (vn < 0) {
            const restitution = n.y > 0.5 ? 0.44 : 0.52;
            g.vel.addScaledVector(n, -(1 + restitution) * vn);
            if (n.y > 0.5) {
              g.vel.x *= 0.72;
              g.vel.z *= 0.72;
            }
          }
        }
      }

      if (next.y < 0.12 && (!mapWorld || !mapWorld.config.isGLB)) {
        next.y = 0.12;
        g.vel.y = -g.vel.y * 0.45;
        g.vel.x *= 0.72;
        g.vel.z *= 0.72;
      }

      g.mesh.position.copy(next);
      g.mesh.rotation.x += dt * 8;

      if (g.fuse <= 0) {
        const pos = g.mesh.position.clone();
        this.scene.remove(g.mesh);
        g.mesh.material.dispose();
        this.grenades.splice(i, 1);
        if (g.grenadeType === 'flash') {
          this.spawnFlashBurst(pos);
        } else if (g.grenadeType === 'smoke') {
          this.spawnSmokeCloud(pos);
        } else {
          this.spawnExplosion(pos);
        }
        if (g.onExplode) g.onExplode(pos, g.owner, g.grenadeType);
      }
    }

    // Age & fade bullet decals cleanly
    for (let i = this.decals.length - 1; i >= 0; i--) {
      this.decals[i].life -= dt;
      if (this.decals[i].life <= 0) {
        this.scene.remove(this.decals[i].mesh);
        this.decals.splice(i, 1);
      }
    }

    // Animate tactical smoke clouds (expand quickly, billow gently, then dissipate!)
    for (let i = this.smokeClouds.length - 1; i >= 0; i--) {
      const sc = this.smokeClouds[i];
      sc.age += dt;
      const expandT = Math.min(1, sc.age / 0.85);
      const fadeOutT = sc.age > sc.duration - 2.2 ? Math.max(0, (sc.duration - sc.age) / 2.2) : 1.0;
      const alpha = expandT * fadeOutT * 0.78;
      for (let j = 0; j < sc.puffs.length; j++) {
        const p = sc.puffs[j];
        p.mesh.position.lerp(p.targetPos, Math.min(1, dt * 3.4));
        const s = THREE.MathUtils.lerp(p.mesh.scale.x, p.targetScale, Math.min(1, dt * 3.2));
        p.mesh.scale.setScalar(s);
        p.mesh.rotation.y += p.spin * dt;
        p.mesh.material.opacity = alpha;
      }
      if (sc.age >= sc.duration) {
        for (const p of sc.puffs) {
          this.scene.remove(p.mesh);
          p.mesh.material.dispose();
        }
        this.smokeClouds.splice(i, 1);
      }
    }
  }
}

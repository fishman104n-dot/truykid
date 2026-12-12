import * as THREE from 'three';
import { getZombieFleshMaterial, getZombieRagsMaterial } from './textures.js';
import { createBotModelInstance } from './botModels.js';

const BOT_NAMES_BLUE = ['Sói Bạc', 'Bão Tố', 'Hải Âu', 'Thép Đen', 'Chiến Ưng', 'Hổ Trắng', 'Tia Chớp', 'Bạch Hổ'];
const BOT_NAMES_RED = ['Bóng Ma', 'Huyết Long', 'Độc Nhãn', 'Lưỡi Hái', 'Hỏa Diệm', 'Ám Ảnh', 'Mãng Xà', 'Hắc Điểu'];

export class BotEntity {
  constructor(scene, id, name, team, spawnPos, difficulty = 'normal') {
    this.scene = scene;
    this.id = id;
    this.name = name;
    this.team = team; // 'blue' | 'red' | 'ffa' | 'zombie'
    this.difficulty = difficulty;

    this.isZombie = team === 'zombie';
    this.isBossZombie = false;
    this.isHero = false;
    this.zombieType = 'classic'; // 'classic' | 'banshee' | 'boss'
    this.isPermanentDead = false;

    this.maxHp = 100;
    this.hp = 100;
    this.alive = true;
    this.respawnTimer = 0;
    this.deathAnim = 0;
    this.slashAnim = 0;
    this.groanTimer = 2 + Math.random() * 6;

    this.kills = 0;
    this.deaths = 0;

    this.pos = spawnPos.clone();
    this.vel = new THREE.Vector3();
    this.knockVel = new THREE.Vector3();
    this.yaw = Math.random() * Math.PI * 2;
    this.onGround = true;

    // AI state
    this.waypoint = null;
    this.strafeDir = Math.random() > 0.5 ? 1 : -1;
    this.strafeTimer = 1 + Math.random() * 2;
    this.fireCooldown = 0.5 + Math.random() * 0.6;
    this.attackCooldown = 0;
    this.spottedTimer = 0;
    this.stuckTimer = 0;
    this.detourTimer = 0;
    this.losTimer = Math.random() * 0.12;
    this.cachedTargetId = null;
    this.cachedHasLOS = false;
    this.lastPos = spawnPos.clone();
    this.walkCycle = Math.random() * 6;
    this.hitFlash = 0;
    this.blindTimer = 0;
    this.slowTimer = 0;
    this.spawnShieldTimer = 0;
    this.grenadeCooldown = 7 + Math.random() * 10;
    this.c4SiteTarget = Math.random() < 0.5 ? 'A' : 'B';
    // Match visual bot model weapon (Rhino Bot = pulse carbine m4a1, Devgru = ak47/ar15)
    const pool = this.team === 'blue' ? ['m4a1'] : ['ak47', 'ar15'];
    this.primaryWeaponId = pool[Math.floor(Math.random() * pool.length)];
    this.bossHeart = null;
    this.bossAura = null;

    this.hitMeshes = [];
    this.root = new THREE.Group();
    this.bodyParts = {};
    this.glbRig = null;
    this.glbModelSeq = 0;
    this._disposed = false;
    this._buildModel();
    this.root.position.copy(this.pos);
    this.scene.add(this.root);
  }

  _addPart(geo, mat, x, y, z, zone, parent = this.root, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    if (zone) {
      m.userData = { bot: this, zone };
      this.hitMeshes.push(m);
    }
    parent.add(m);
    return m;
  }

  _disposeChildren() {
    this.glbModelSeq++;
    if (this.glbRig) {
      if (this.glbRig.root.parent === this.root) {
        this.root.remove(this.glbRig.root);
      }
      this.glbRig.dispose();
      this.glbRig = null;
    }

    this.root.traverse((obj) => {
      if (obj === this.root) return;
      if (obj.isMesh || obj.isPoints) {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      }
    });
    while (this.root.children.length) {
      this.root.remove(this.root.children[0]);
    }
    this.hitMeshes = [];
    this.materials = [];
    this.bossHeart = null;
    this.bossAura = null;
  }

  _buildModel() {
    this._disposeChildren();

    if (this.isZombie) {
      this._buildHorrorZombieModel();
    } else {
      this._buildHumanSoldierModel();
    }
  }

  // =========================================================================
  // TERRIFYING TRUY KÍCH HORROR ZOMBIE MODELS (Classic Claw, Banshee, Boss)
  // =========================================================================
  _buildHorrorZombieModel() {
    const type = this.zombieType; // 'classic' | 'banshee' | 'boss'
    const isBoss = type === 'boss';
    const isBanshee = type === 'banshee';

    const scale = isBoss ? 1.24 : isBanshee ? 0.96 : 1.05;
    this.root.scale.setScalar(scale);

    // Clone flesh material per entity so hit-flash only flashes THIS zombie!
    const fleshMat = getZombieFleshMaterial(type).clone();
    const ragColor = isBoss ? '#221416' : isBanshee ? '#331d3d' : '#2b3a4f'; // Classic tattered blue jeans!
    const ragsMat = getZombieRagsMaterial(ragColor).clone();
    const bloodMat = new THREE.MeshStandardMaterial({
      color: 0x6b080c,
      roughness: 0.28,
      metalness: 0.12,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0xbcb296,
      roughness: 0.65,
      metalness: 0.05,
    });
    const clawBaseMat = new THREE.MeshStandardMaterial({
      color: 0x241d1c,
      roughness: 0.42,
      metalness: 0.25,
    });
    const clawTipMat = new THREE.MeshStandardMaterial({
      color: 0x7d0d12,
      roughness: 0.22,
      metalness: 0.2,
    });
    const socketMat = new THREE.MeshBasicMaterial({ color: 0x050203 });
    const eyeGlowColor = isBoss ? 0xff1e00 : isBanshee ? 0xd946ef : 0xff5522;
    const eyeMat = new THREE.MeshBasicMaterial({ color: eyeGlowColor });
    const heartMat = new THREE.MeshStandardMaterial({
      color: 0xff1e2d,
      emissive: 0xd90b1c,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });

    this.materials = [fleshMat, ragsMat];

    // Dark blood-tinted ground shadow
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 16),
      new THREE.MeshBasicMaterial({ color: 0x0a0202, transparent: true, opacity: 0.42, depthWrite: false })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.02;
    this.root.add(shadowDisc);

    // ===== PELVIS & SHREDDED RAGGED PANTS (y = 0.84) =====
    const pelvisGroup = new THREE.Group();
    pelvisGroup.position.set(0, 0.84, 0);
    this.root.add(pelvisGroup);

    const hipWidth = isBanshee ? 0.145 : isBoss ? 0.21 : 0.165;
    const pelvis = this._addPart(new THREE.CylinderGeometry(hipWidth, hipWidth * 0.92, 0.22, 10), ragsMat, 0, 0, 0, 'body', pelvisGroup);
    pelvis.scale.set(1.12, 1, 0.78);

    // Jagged shredded cloth strips dangling from waist
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      this._addPart(
        new THREE.ConeGeometry(0.055, 0.22, 4),
        ragsMat,
        Math.cos(a) * hipWidth * 0.95,
        -0.14,
        Math.sin(a) * hipWidth * 0.75,
        null,
        pelvisGroup,
        Math.PI,
        a,
        (Math.random() - 0.5) * 0.2
      );
    }

    // ===== GAUNT CROOKED LEGS + BARE CLAWED FEET =====
    const buildZombieLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * (isBanshee ? 0.105 : 0.13), -0.05, 0);
      pelvisGroup.add(hip);

      // Ragged pant-leg thigh
      const thighR = isBanshee ? 0.058 : isBoss ? 0.092 : 0.07;
      this._addPart(new THREE.CapsuleGeometry(thighR, 0.28, 6, 8), ragsMat, 0, -0.19, 0, 'limb', hip);

      // Slightly bent predatory knee
      const knee = new THREE.Group();
      knee.position.set(0, -0.38, 0.02);
      hip.add(knee);

      // Exposed gaunt decayed lower shin (bare skin & blood)
      const shinR = isBanshee ? 0.044 : isBoss ? 0.072 : 0.052;
      this._addPart(new THREE.CapsuleGeometry(shinR, 0.28, 6, 8), isBanshee ? ragsMat : fleshMat, 0, -0.2, -0.01, 'limb', knee);
      // Bloody knee wound
      this._addPart(new THREE.SphereGeometry(shinR * 1.05, 8, 6), bloodMat, 0, -0.01, 0.025, null, knee);

      // Bare gnarled foot with dark toe claws
      this._addPart(new THREE.BoxGeometry(0.095, 0.06, 0.21), fleshMat, 0, -0.4, 0.05, null, knee);
      for (const tx of [-0.03, 0, 0.03]) {
        this._addPart(new THREE.ConeGeometry(0.012, 0.07, 4), clawBaseMat, tx, -0.41, 0.17, null, knee, Math.PI / 2, 0, 0);
      }
      return { hip, knee };
    };
    const leftLeg = buildZombieLeg(-1);
    const rightLeg = buildZombieLeg(1);

    // ===== SEVERELY HUNCHED GAUNT TORSO WITH EXPOSED RIBCAGE & WOUNDS =====
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 0.1, 0.03);
    // Iconic Truy Kich hunched forward predator silhouette!
    torsoGroup.rotation.x = isBanshee ? 0.32 : isBoss ? 0.42 : 0.5;
    pelvisGroup.add(torsoGroup);

    // Emaciated sunken abdomen + broad hunched upper chest
    const waistR = isBanshee ? 0.11 : isBoss ? 0.18 : 0.13;
    const chestR = isBanshee ? 0.155 : isBoss ? 0.26 : 0.2;
    const torsoMesh = this._addPart(new THREE.CylinderGeometry(chestR, waistR, 0.46, 12), fleshMat, 0, 0.22, 0, 'body', torsoGroup);
    torsoMesh.scale.set(1.15, 1, 0.78);

    // Exposed skeletal ribcage peeking through gaping bloody chest wound!
    this._addPart(new THREE.BoxGeometry(chestR * 1.15, 0.22, 0.06), bloodMat, 0, 0.24, chestR * 0.64, 'body', torsoGroup);
    for (const ry of [0.16, 0.215, 0.27, 0.325]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(chestR * 0.68, 0.014, 6, 12, Math.PI * 0.9), boneMat);
      rib.position.set(0, ry, 0.02);
      rib.rotation.set(Math.PI / 2, 0, -Math.PI * 0.45);
      torsoGroup.add(rib);
    }

    // Protruding crooked spine vertebrae along the hunched back
    for (let i = 0; i < 5; i++) {
      this._addPart(
        new THREE.ConeGeometry(isBoss ? 0.042 : 0.026, isBoss ? 0.15 : 0.075, 5),
        isBoss ? clawTipMat : boneMat,
        0,
        0.1 + i * 0.08,
        -chestR * 0.74,
        null,
        torsoGroup,
        -1.35,
        0,
        0
      );
    }

    // Archetype torso details
    if (isBanshee) {
      // Torn purple corset/rags on Banshee
      this._addPart(new THREE.CylinderGeometry(chestR * 1.03, waistR * 1.05, 0.28, 10), ragsMat, 0, 0.19, 0, 'body', torsoGroup);
    } else if (isBoss) {
      // Exposed glowing pulsing crimson heart inside Boss Zombie Chúa ribcage + huge shoulder bone spikes!
      const heart = this._addPart(new THREE.SphereGeometry(0.085, 10, 8), heartMat, 0.03, 0.25, chestR * 0.56, 'body', torsoGroup);
      this.bossHeart = heart;
      for (const s of [-1, 1]) {
        this._addPart(new THREE.ConeGeometry(0.07, 0.34, 6), boneMat, s * 0.27, 0.46, -0.02, null, torsoGroup, -0.25, 0, -s * 0.55);
        this._addPart(new THREE.ConeGeometry(0.05, 0.26, 6), clawTipMat, s * 0.21, 0.48, -0.1, null, torsoGroup, -0.65, 0, -s * 0.35);
      }
    } else {
      // Classic Zombie torn ragged shirt shreds around shoulders
      this._addPart(new THREE.CylinderGeometry(chestR * 1.06, chestR * 0.92, 0.14, 10), ragsMat, 0, 0.38, 0, null, torsoGroup);
    }

    // ===== HORRIFYING GAUNT SKULL HEAD, HOLLOW SOCKETS & GAPING BLOODY JAW =====
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.45, 0.05);
    // Counter-tilt head forward so zombie glares straight at prey while hunched!
    headGroup.rotation.x = -torsoGroup.rotation.x * 0.72;
    torsoGroup.add(headGroup);

    // Sinewy crooked neck with dark blood veins
    this._addPart(new THREE.CylinderGeometry(0.052, 0.068, 0.12, 8), fleshMat, 0, 0.03, 0.01, 'body', headGroup, 0.25);

    // Gaunt skull cranium (crisp Headshot hitbox!)
    const skull = this._addPart(new THREE.SphereGeometry(0.135, 14, 12), fleshMat, 0, 0.18, 0.02, 'head', headGroup);
    skull.scale.set(0.84, 1.12, 1.06);

    // Prominent gaunt brow ridge & sunken cheekbones
    this._addPart(new THREE.BoxGeometry(0.175, 0.038, 0.07), fleshMat, 0, 0.225, 0.115, null, headGroup);
    // Deep hollow black eye sockets + tiny eerie glowing pinprick pupils
    for (const sx of [-0.044, 0.044]) {
      this._addPart(new THREE.SphereGeometry(0.03, 8, 8), socketMat, sx, 0.192, 0.128, null, headGroup);
      this._addPart(new THREE.SphereGeometry(0.012, 6, 6), eyeMat, sx, 0.192, 0.152, null, headGroup);
    }
    // Hollow dark nasal cavity (skull-like nose)
    this._addPart(new THREE.ConeGeometry(0.018, 0.036, 4), socketMat, 0, 0.158, 0.148, null, headGroup);

    // Upper teeth & bloody gums
    this._addPart(new THREE.BoxGeometry(0.1, 0.036, 0.055), bloodMat, 0, 0.118, 0.125, null, headGroup);
    for (let tx = -0.036; tx <= 0.036; tx += 0.018) {
      this._addPart(new THREE.ConeGeometry(0.007, 0.026, 4), boneMat, tx, 0.098, 0.148, null, headGroup, Math.PI, 0, 0);
    }

    // Animated hinged lower jaw (snaps open & shut while hunting!)
    const jawGroup = new THREE.Group();
    jawGroup.position.set(0, 0.1, 0.06);
    headGroup.add(jawGroup);
    this._addPart(new THREE.BoxGeometry(0.095, 0.045, 0.095), fleshMat, 0, -0.028, 0.045, 'head', jawGroup);
    this._addPart(new THREE.BoxGeometry(0.084, 0.025, 0.075), socketMat, 0, -0.005, 0.045, null, jawGroup); // Dark mouth cavity
    for (let tx = -0.032; tx <= 0.032; tx += 0.016) {
      this._addPart(new THREE.ConeGeometry(0.0065, 0.024, 4), boneMat, tx, 0.008, 0.082, null, jawGroup);
    }
    // Blood dripping down chin
    this._addPart(new THREE.BoxGeometry(0.075, 0.035, 0.025), bloodMat, 0, -0.045, 0.086, null, jawGroup);

    // Banshee wild dark jagged hair hanging from skull
    if (isBanshee) {
      const hairMat = new THREE.MeshStandardMaterial({ color: 0x140e1a, roughness: 0.9 });
      this._addPart(new THREE.SphereGeometry(0.145, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), hairMat, 0, 0.195, 0.005, null, headGroup);
      for (let h = -2; h <= 2; h++) {
        this._addPart(new THREE.ConeGeometry(0.04, 0.34, 4), hairMat, h * 0.048, 0.06, -0.11, null, headGroup, Math.PI + 0.25, 0, h * 0.08);
      }
    }

    // ===== UNNATURALLY LONG ARMS + MASSIVE CURVED SCYTHE CLAWS (ICONIC TRUY KÍCH!) =====
    const buildHorrorArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * (chestR + 0.055), 0.38, 0.02);
      torsoGroup.add(shoulder);

      // Bony knotted shoulder
      this._addPart(new THREE.SphereGeometry(isBoss ? 0.09 : 0.064, 8, 8), fleshMat, 0, 0, 0, 'limb', shoulder);
      // Freakishly elongated gaunt upper arm (0.36m)
      const armR = isBanshee ? 0.038 : isBoss ? 0.068 : 0.046;
      const upperLen = isBanshee ? 0.31 : 0.36;
      this._addPart(new THREE.CapsuleGeometry(armR, upperLen, 6, 8), fleshMat, 0, -upperLen * 0.56, 0, 'limb', shoulder);

      const elbow = new THREE.Group();
      elbow.position.set(0, -upperLen - 0.04, 0);
      shoulder.add(elbow);

      // Freakishly elongated bloody forearm dangling toward the knees (0.44m!)
      const foreLen = isBanshee ? 0.34 : isBoss ? 0.46 : 0.42;
      this._addPart(new THREE.CapsuleGeometry(armR * 0.86, foreLen, 6, 8), fleshMat, 0, -foreLen * 0.52, 0, 'limb', elbow);
      // Blood-drenched wrist/hand
      this._addPart(new THREE.SphereGeometry(armR * 1.05, 8, 8), bloodMat, 0, -foreLen - 0.02, 0.01, null, elbow);

      // 4 MASSIVE CURVED SCYTHE BONE TALONS (2-segment inward curve just like the screenshot!)
      const clawScale = isBoss ? 1.32 : isBanshee ? 0.92 : 1.15;
      const fingerOffsets = [
        [-0.038, 0.015, -0.22],
        [-0.013, 0.024, -0.07],
        [0.013, 0.024, 0.07],
        [0.038, 0.015, 0.22],
      ];
      for (const [fx, fz, spreadZ] of fingerOffsets) {
        const finger = new THREE.Group();
        finger.position.set(fx, -foreLen - 0.04, fz);
        finger.rotation.set(0.28, 0, spreadZ - side * 0.14);
        // Proximal dark bone talon segment
        this._addPart(new THREE.CylinderGeometry(0.008 * clawScale, 0.013 * clawScale, 0.2 * clawScale, 5), clawBaseMat, 0, -0.1 * clawScale, 0, null, finger);
        // Distal razor-curved bloody scythe tip hooking inward!
        this._addPart(
          new THREE.ConeGeometry(0.01 * clawScale, 0.24 * clawScale, 5),
          clawTipMat,
          -side * 0.025 * clawScale,
          -0.29 * clawScale,
          0.055 * clawScale,
          null,
          finger,
          Math.PI + 0.52,
          0,
          side * 0.22
        );
        elbow.add(finger);
      }

      return { shoulder, elbow };
    };

    const leftArm = buildHorrorArm(-1);
    const rightArm = buildHorrorArm(1);

    // Classic dangling outward-hanging horror claw posture (matches screenshot center zombie!)
    leftArm.shoulder.rotation.set(-0.32, 0.12, 0.28);
    leftArm.elbow.rotation.set(-0.48, 0, -0.18);
    rightArm.shoulder.rotation.set(-0.32, -0.12, -0.28);
    rightArm.elbow.rotation.set(-0.48, 0, 0.18);

    // Boss Dark Crimson Spores Aura
    if (isBoss) {
      const pCount = 18;
      const arr = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        arr[i * 3] = (Math.random() - 0.5) * 0.9;
        arr[i * 3 + 1] = 0.4 + Math.random() * 1.4;
        arr[i * 3 + 2] = (Math.random() - 0.5) * 0.9;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const pMat = new THREE.PointsMaterial({
        color: 0xff2233,
        size: 0.09,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.bossAura = new THREE.Points(pGeo, pMat);
      this.root.add(this.bossAura);
    }

    // Floating Health Bar above head
    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.82, 0.09),
      new THREE.MeshBasicMaterial({ color: 0x0b0507, side: THREE.DoubleSide })
    );
    hpBg.position.set(0, 1.98, 0);
    const hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(0.78, 0.06),
      new THREE.MeshBasicMaterial({
        color: isBoss ? 0xff1e38 : isBanshee ? 0xc026d3 : 0xdc2626,
        side: THREE.DoubleSide,
      })
    );
    hpFill.position.set(0, 0, 0.005);
    hpBg.add(hpFill);
    this.root.add(hpBg);

    this.bodyParts = { pelvisGroup, torsoGroup, headGroup, jawGroup, leftLeg, rightLeg, leftArm, rightArm, hpBg, hpFill };
  }

  // =========================================================================
  // 3D GLB HUMAN BOT MODELS: RHINO BOT (ALLY / BLUE) & DEVGRU (ENEMY / RED & FFA)
  // =========================================================================
  _buildHumanSoldierModel() {
    this.root.scale.setScalar(this.isHero ? 1.08 : 1.0);
    const kind = this.team === 'blue' ? 'ally' : 'enemy';
    const seq = ++this.glbModelSeq;

    // Ground contact shadow + subtle team ring for instant Ally vs Enemy recognition
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(kind === 'ally' ? 0.56 : 0.48, 18),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.02;
    this.root.add(shadowDisc);

    const ringColor = this.isHero ? 0xfacc15 : this.team === 'blue' ? 0x38bdf8 : 0xef4444;
    const teamRing = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.54, 24),
      new THREE.MeshBasicMaterial({
        color: ringColor,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    teamRing.rotation.x = -Math.PI / 2;
    teamRing.position.y = 0.03;
    this.root.add(teamRing);

    // Lightweight invisible raycast hitboxes (0.05ms bullet hit detection — never raycasts 60k-tri SkinnedMeshes!)
    const hitMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const addHitbox = (geo, x, y, z, zone) => {
      const m = new THREE.Mesh(geo, hitMat);
      m.position.set(x, y, z);
      m.userData = { bot: this, zone };
      this.hitMeshes.push(m);
      this.root.add(m);
      return m;
    };
    const isRhino = kind === 'ally';
    addHitbox(new THREE.SphereGeometry(isRhino ? 0.24 : 0.2, 10, 8), 0, isRhino ? 1.72 : 1.66, isRhino ? 0.14 : 0.02, 'head');
    addHitbox(new THREE.CylinderGeometry(isRhino ? 0.36 : 0.28, isRhino ? 0.32 : 0.25, 0.72, 10), 0, isRhino ? 1.22 : 1.18, 0, 'body');
    addHitbox(new THREE.CylinderGeometry(isRhino ? 0.3 : 0.24, isRhino ? 0.28 : 0.22, 0.84, 8), 0, 0.42, 0, 'limb');

    // Golden Hero Aura around AI Heroes
    if (this.isHero) {
      const pCount = 18;
      const arr = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        arr[i * 3] = (Math.random() - 0.5) * 0.95;
        arr[i * 3 + 1] = 0.25 + Math.random() * 1.65;
        arr[i * 3 + 2] = (Math.random() - 0.5) * 0.95;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const pMat = new THREE.PointsMaterial({
        color: 0xfacc15,
        size: 0.09,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.bossAura = new THREE.Points(pGeo, pMat);
      this.root.add(this.bossAura);
    }

    // Floating Team / Health Bar above head
    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(this.isHero ? 0.9 : 0.78, 0.09),
      new THREE.MeshBasicMaterial({ color: 0x0b1016, side: THREE.DoubleSide })
    );
    hpBg.position.set(0, isRhino ? 2.18 : 2.08, 0);
    const hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(this.isHero ? 0.86 : 0.74, 0.06),
      new THREE.MeshBasicMaterial({
        color: this.isHero ? 0xfacc15 : this.team === 'blue' ? 0x38bdf8 : 0xef4444,
        side: THREE.DoubleSide,
      })
    );
    hpFill.position.set(0, 0, 0.005);
    hpBg.add(hpFill);
    this.root.add(hpBg);

    this.materials = [];
    this.bodyParts = { hpBg, hpFill };

    // Attach cached & smoothly rigged 3D GLB character (Rhino Bot for Ally, Auto-Skinned Devgru for Enemy!)
    createBotModelInstance(kind, this.isHero)
      .then((rigCtrl) => {
        if (this._disposed || seq !== this.glbModelSeq || this.isZombie) {
          rigCtrl.dispose();
          return;
        }
        this.glbRig = rigCtrl;
        this.root.add(rigCtrl.root);
        rigCtrl.reset(this.yaw);
      })
      .catch((err) => {
        console.warn(`Bot GLB (${kind}) failed to load, falling back to procedural soldier:`, err);
        if (!this._disposed && seq === this.glbModelSeq && !this.isZombie) {
          this._buildFallbackProceduralSoldier(hpBg, hpFill);
        }
      });
  }

  _buildFallbackProceduralSoldier(hpBg, hpFill) {
    const uniformCol = this.team === 'blue' ? 0x253b54 : 0x322629;
    const vestCol = this.team === 'blue' ? 0x1c2836 : 0x5c1d1f;
    const uniformMat = new THREE.MeshStandardMaterial({ color: uniformCol, roughness: 0.84 });
    const vestMat = new THREE.MeshStandardMaterial({ color: vestCol, roughness: 0.68 });
    this.materials = [uniformMat, vestMat];
    const pelvisGroup = new THREE.Group();
    pelvisGroup.position.set(0, 0.88, 0);
    this.root.add(pelvisGroup);
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 0.12, 0);
    pelvisGroup.add(torsoGroup);
    this._addPart(new THREE.BoxGeometry(0.4, 0.5, 0.28), vestMat, 0, 0.25, 0, null, torsoGroup);
    this._addPart(new THREE.SphereGeometry(0.15, 12, 10), uniformMat, 0, 0.66, 0, null, torsoGroup);
    const mkLeg = (s) => {
      const hip = new THREE.Group();
      hip.position.set(s * 0.13, -0.04, 0);
      pelvisGroup.add(hip);
      this._addPart(new THREE.CapsuleGeometry(0.08, 0.56, 6, 8), uniformMat, 0, -0.4, 0, null, hip);
      const knee = new THREE.Group();
      hip.add(knee);
      return { hip, knee };
    };
    const leftLeg = mkLeg(-1);
    const rightLeg = mkLeg(1);
    const leftArm = { shoulder: new THREE.Group(), elbow: new THREE.Group() };
    const rightArm = { shoulder: new THREE.Group(), elbow: new THREE.Group() };
    this.bodyParts = { pelvisGroup, torsoGroup, leftLeg, rightLeg, leftArm, rightArm, hpBg, hpFill };
  }

  transformToHero() {
    if (this.isZombie || this.isHero) return;
    this.isHero = true;
    this.maxHp = 650;
    this.hp = this.maxHp;
    this.alive = true;
    this.name = `ANH HÙNG ${this.name}`;
    this._buildModel();
  }

  mutateToZombie(isBoss = false, forcedType = null) {
    this.team = 'zombie';
    this.isZombie = true;
    this.isHero = false;
    this.isBossZombie = isBoss;
    if (forcedType) {
      this.zombieType = forcedType;
    } else if (isBoss) {
      this.zombieType = 'boss';
    } else {
      // Mix of Classic Long-Claw Stalkers (65%) and Fast Pale Banshees (35%)!
      this.zombieType = Math.random() < 0.35 ? 'banshee' : 'classic';
    }
    this.maxHp = this.zombieType === 'boss' ? 1600 : this.zombieType === 'banshee' ? 560 : 720;
    this.hp = this.maxHp;
    this.alive = true;
    this.isPermanentDead = false;
    this.deathAnim = 0;
    this.root.rotation.x = 0;
    this._buildModel();
  }

  respawn(pos, shieldSeconds = 2.0) {
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    this.knockVel.set(0, 0, 0);
    this.hp = this.maxHp;
    this.alive = true;
    this.deathAnim = 0;
    this.blindTimer = 0;
    this.spawnShieldTimer = shieldSeconds;
    this.root.visible = true;
    this.root.rotation.set(0, this.yaw, 0);
    this.root.position.copy(this.pos);
    this.waypoint = null;
    if (this.glbRig) {
      this.glbRig.reset(this.yaw);
    }
  }

  applyBlind(duration = 3.2) {
    this.blindTimer = Math.max(this.blindTimer, duration);
  }

  applySlow(duration = 5.0) {
    this.slowTimer = Math.max(this.slowTimer, duration);
  }

  takeDamage(amount, knockDir = null, knockStrength = 0) {
    if (!this.alive) return false;
    if (this.spawnShieldTimer > 0) return 'shielded';
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlash = 0.11;
    this.spottedTimer = 2.0;

    if (knockDir && knockStrength > 0) {
      const mult = this.isZombie ? (this.isBossZombie ? 0.85 : 1.35) : 0.25;
      this.knockVel.x += knockDir.x * knockStrength * mult;
      this.knockVel.z += knockDir.z * knockStrength * mult;
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.deaths++;
      this.deathAnim = 1.0;
      return true;
    }
    return false;
  }

  getEyePosition() {
    const h = this.isBossZombie ? 1.82 : this.isZombie ? 1.48 : 1.62;
    return new THREE.Vector3(this.pos.x, this.pos.y + h, this.pos.z);
  }

  dispose() {
    this._disposed = true;
    this._disposeChildren();
    this.scene.remove(this.root);
  }

  update(dt, mapWorld, targets, cameraPos, onShoot, onZombieScratch, onZombieGroan, tacticalCtx = null) {
    // Spawn shield countdown & Hit flash feedback
    if (this.spawnShieldTimer > 0) {
      this.spawnShieldTimer = Math.max(0, this.spawnShieldTimer - dt);
    }
    if (this.blindTimer > 0) {
      this.blindTimer = Math.max(0, this.blindTimer - dt);
    }
    if (this.slowTimer > 0) {
      this.slowTimer = Math.max(0, this.slowTimer - dt);
    }
    if (this.grenadeCooldown > 0) {
      this.grenadeCooldown = Math.max(0, this.grenadeCooldown - dt);
    }

    if (this.hitFlash > 0) {
      this.hitFlash -= dt;
      const intensity = this.hitFlash > 0 ? 0.45 : 0;
      if (this.glbRig) {
        this.glbRig.setHitFlash(intensity);
      }
      for (const m of this.materials) {
        m.emissive.setHex(intensity > 0 ? 0xff4444 : 0x000000);
        m.emissiveIntensity = intensity;
      }
    }

    if (!this.alive) {
      if (this.deathAnim > 0) {
        this.deathAnim = Math.max(0, this.deathAnim - dt * 1.9);
        if (this.glbRig) {
          this.glbRig.update(dt, this.yaw, this.vel, true, false);
        } else {
          this.root.rotation.x = -(1 - this.deathAnim) * (Math.PI / 2);
          this.root.position.y = this.pos.y + 0.14;
        }
      } else {
        this.root.visible = false;
      }
      return;
    }

    if (this.spottedTimer > 0) this.spottedTimer -= dt;
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.slashAnim > 0) this.slashAnim = Math.max(0, this.slashAnim - dt * 3.8);

    // Periodic eerie zombie groans when nearby
    if (this.isZombie) {
      this.groanTimer -= dt;
      if (this.groanTimer <= 0) {
        this.groanTimer = 4.5 + Math.random() * 6.5;
        if (cameraPos && onZombieGroan) {
          const d = this.pos.distanceTo(cameraPos);
          if (d < 26) onZombieGroan(1 - d / 26);
        }
      }
    }

    if (this.bodyParts.hpBg) {
      const showBar = this.isZombie || this.isHero || this.hp < this.maxHp;
      this.bodyParts.hpBg.visible = showBar;
      if (showBar && cameraPos) {
        this.bodyParts.hpBg.lookAt(cameraPos);
        const ratio = Math.max(0.01, this.hp / this.maxHp);
        this.bodyParts.hpFill.scale.x = ratio;
        this.bodyParts.hpFill.position.x = -(1 - ratio) * (this.isHero ? 0.42 : this.isZombie ? 0.39 : 0.355);
      }
    }

    const myEye = this.getEyePosition();
    this.losTimer -= dt;
    if (this.detourTimer > 0) this.detourTimer -= dt;

    let bestTarget = null;
    let bestDist = Infinity;
    let hasLOS = false;

    if (this.losTimer <= 0) {
      this.losTimer = 0.12 + Math.random() * 0.05;
      const smokeBlocked = tacticalCtx && tacticalCtx.isBlockedBySmoke ? tacticalCtx.isBlockedBySmoke : null;
      for (const t of targets) {
        if (!t.alive || t.id === this.id) continue;
        if (this.team !== 'ffa' && t.team === this.team) continue;

        const dist = myEye.distanceTo(t.eyePos);
        if (dist < bestDist) {
          let visible = false;
          if (dist < 65 && this.blindTimer <= 0) {
            visible = mapWorld.hasLineOfSight(myEye, t.eyePos) && (!smokeBlocked || !smokeBlocked(myEye, t.eyePos));
          }
          if (visible || (this.isZombie && !hasLOS)) {
            bestTarget = t;
            bestDist = dist;
            hasLOS = visible;
          }
        }
      }
      this.cachedTargetId = bestTarget ? bestTarget.id : null;
      this.cachedHasLOS = hasLOS;
    } else if (this.cachedTargetId) {
      for (const t of targets) {
        if (t.alive && t.id === this.cachedTargetId && (this.team === 'ffa' || t.team !== this.team)) {
          bestTarget = t;
          bestDist = myEye.distanceTo(t.eyePos);
          hasLOS = this.cachedHasLOS && this.blindTimer <= 0;
          break;
        }
      }
    }

    const rawBaseSpeed = this.isZombie
      ? (this.zombieType === 'banshee' ? 7.9 : this.isBossZombie ? 7.4 : 6.8)
      : (this.difficulty === 'hard' ? 5.9 : 5.1);
    const baseSpeed = this.slowTimer > 0 ? rawBaseSpeed * 0.45 : rawBaseSpeed;

    const moveDir = new THREE.Vector3();
    const mode = tacticalCtx ? tacticalCtx.mode : 'tdm';
    const c4 = tacticalCtx ? tacticalCtx.c4 : null;

    // 0. FLASHBANG BLINDNESS: stagger erratically & cannot shoot accurately!
    if (this.blindTimer > 0) {
      this.yaw += Math.sin(this.walkCycle * 3.5) * dt * 3.2;
      moveDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(0.45);
    } else if (this.isZombie && bestTarget && (hasLOS || this.detourTimer <= 0)) {
      const toTarget = bestTarget.pos.clone().sub(this.pos);
      toTarget.y = 0;
      if (toTarget.lengthSq() > 0.01) {
        toTarget.normalize();
        moveDir.copy(toTarget);
        this.yaw = Math.atan2(toTarget.x, toTarget.z);
      }
      if (this.onGround && bestTarget.pos.y > this.pos.y + 0.8 && bestDist < 7) {
        this.vel.y = this.zombieType === 'banshee' ? 8.6 : 7.8;
      }
      if (bestDist < (this.isBossZombie ? 2.65 : 2.25) && Math.abs(bestTarget.pos.y - this.pos.y) < 1.85) {
        if (this.attackCooldown <= 0 && mapWorld.hasLineOfSight(myEye, bestTarget.eyePos)) {
          this.attackCooldown = 0.85;
          this.slashAnim = 1.0;
          if (onZombieScratch) onZombieScratch(this, bestTarget);
        }
      }
    } else if (!this.isZombie && bestTarget && hasLOS && bestDist < 52) {
      const toTarget = bestTarget.pos.clone().sub(this.pos);
      const horiz = new THREE.Vector3(toTarget.x, 0, toTarget.z).normalize();
      this.yaw = Math.atan2(horiz.x, horiz.z);

      this.strafeTimer -= dt;
      if (this.strafeTimer <= 0) {
        this.strafeDir *= -1;
        this.strafeTimer = (this.difficulty === 'hard' ? 0.55 : 0.8) + Math.random() * 1.1;
      }
      const right = new THREE.Vector3(-horiz.z, 0, horiz.x);
      const lowHp = this.hp < this.maxHp * 0.42;

      // Dynamic Truy Kich strafing + low-HP evasive retreat behind cover!
      moveDir.addScaledVector(right, this.strafeDir * (lowHp ? 0.95 : 0.82));
      if (lowHp && bestDist < 24) {
        moveDir.addScaledVector(horiz, -0.78);
      } else if (bestDist > 22) {
        moveDir.addScaledVector(horiz, 0.55);
      } else if (bestDist < 9) {
        moveDir.addScaledVector(horiz, -0.55);
      }
      if (moveDir.lengthSq() > 0.01) moveDir.normalize();

      // Tactical Grenade Throw when fighting at medium range (Normal/Hard)
      if (
        this.difficulty !== 'easy' &&
        this.grenadeCooldown <= 0 &&
        bestDist > 11 &&
        bestDist < 28 &&
        tacticalCtx &&
        tacticalCtx.onBotThrowGrenade
      ) {
        this.grenadeCooldown = 14 + Math.random() * 12;
        const gType = Math.random() < 0.35 ? 'flash' : 'he';
        tacticalCtx.onBotThrowGrenade(this, bestTarget.pos, gType);
      }

      if (this.fireCooldown <= 0) {
        const diffRate = this.difficulty === 'easy' ? 0.62 : this.difficulty === 'hard' ? 0.22 : 0.36;
        this.fireCooldown = diffRate + Math.random() * 0.22;
        this.spottedTimer = 2.5;
        this.spawnShieldTimer = 0; // Firing cancels spawn shield
        if (this.glbRig) this.glbRig.triggerRecoil();
        if (onShoot) onShoot(this, bestTarget);
      }
    } else if (mode === 'zombie' && !this.isZombie && mapWorld.zombieHoldSpots && mapWorld.zombieHoldSpots.length > 0) {
      // Zombie Defense AI: Human bots group up on elevated high-ground hold spots to defend together!
      if (!this.waypoint || this.pos.distanceTo(this.waypoint) > 4.5) {
        const spots = mapWorld.zombieHoldSpots;
        let closestSpot = spots[0];
        let bestS = Infinity;
        for (const s of spots) {
          const d = this.pos.distanceTo(s);
          if (d < bestS) {
            bestS = d;
            closestSpot = s;
          }
        }
        this.waypoint = closestSpot.clone();
      }
      const distHold = this.pos.distanceTo(this.waypoint);
      if (distHold > 2.2) {
        const toWp = this.waypoint.clone().sub(this.pos);
        toWp.y = 0;
        if (toWp.lengthSq() > 0.1) {
          toWp.normalize();
          moveDir.copy(toWp);
          this.yaw = Math.atan2(toWp.x, toWp.z);
        }
      } else {
        // Hold high ground & scan for incoming Zombies!
        this.yaw += Math.sin(this.walkCycle * 0.5) * dt * 1.1;
      }
    } else if (mode === 'c4' && c4 && mapWorld.bombSites && mapWorld.bombSites.A) {
      // Search & Destroy C4 Tactical AI!
      const isAttacker = this.team === c4.attackerTeam;
      if (isAttacker && !c4.planted) {
        const site = mapWorld.bombSites[this.c4SiteTarget] || mapWorld.bombSites.A;
        const distSite = Math.hypot(site.pos.x - this.pos.x, site.pos.z - this.pos.z);
        if (distSite > site.radius * 0.65) {
          const toSite = site.pos.clone().sub(this.pos);
          toSite.y = 0;
          if (toSite.lengthSq() > 0.05) {
            toSite.normalize();
            moveDir.copy(toSite);
            this.yaw = Math.atan2(toSite.x, toSite.z);
          }
        } else if (tacticalCtx.onBotPlantC4) {
          tacticalCtx.onBotPlantC4(this, this.c4SiteTarget, dt);
        }
      } else if (!isAttacker && c4.planted && c4.pos) {
        const distBomb = Math.hypot(c4.pos.x - this.pos.x, c4.pos.z - this.pos.z);
        if (distBomb > 2.2) {
          const toBomb = c4.pos.clone().sub(this.pos);
          toBomb.y = 0;
          if (toBomb.lengthSq() > 0.05) {
            toBomb.normalize();
            moveDir.copy(toBomb);
            this.yaw = Math.atan2(toBomb.x, toBomb.z);
          }
        } else if (tacticalCtx.onBotDefuseC4) {
          tacticalCtx.onBotDefuseC4(this, dt);
        }
      } else {
        // Patrol assigned Bomb Site
        const site = mapWorld.bombSites[this.c4SiteTarget] || mapWorld.bombSites.A;
        if (!this.waypoint || this.pos.distanceTo(this.waypoint) < 2.2) {
          const ang = Math.random() * Math.PI * 2;
          this.waypoint = site.pos.clone().add(new THREE.Vector3(Math.cos(ang) * 4.5, 0, Math.sin(ang) * 4.5));
        }
        const toWp = this.waypoint.clone().sub(this.pos);
        toWp.y = 0;
        if (toWp.lengthSq() > 0.1) {
          toWp.normalize();
          moveDir.copy(toWp);
          this.yaw = Math.atan2(toWp.x, toWp.z);
        }
      }
    } else if (tacticalCtx && tacticalCtx.allyPing && this.team === tacticalCtx.playerTeam && !this.isZombie && this.pos.distanceTo(tacticalCtx.allyPing) > 3.2) {
      // Ally Rhino Bots obey player's Tactical Ping (key Z) and move to support!
      const toPing = tacticalCtx.allyPing.clone().sub(this.pos);
      toPing.y = 0;
      if (toPing.lengthSq() > 0.1) {
        toPing.normalize();
        moveDir.copy(toPing);
        this.yaw = Math.atan2(toPing.x, toPing.z);
      }
    } else {
      if (!this.waypoint || this.pos.distanceTo(this.waypoint) < 2.2) {
        const wps = mapWorld.waypoints;
        if (wps.length > 0) {
          this.waypoint = wps[Math.floor(Math.random() * wps.length)].clone();
        }
      }
      if (this.waypoint) {
        const toWp = this.waypoint.clone().sub(this.pos);
        toWp.y = 0;
        if (toWp.lengthSq() > 0.1) {
          toWp.normalize();
          moveDir.copy(toWp);
          this.yaw = Math.atan2(toWp.x, toWp.z);
        }
      }
    }

    this.stuckTimer += dt;
    if (this.stuckTimer > 0.7) {
      if (this.pos.distanceTo(this.lastPos) < 0.35 && moveDir.lengthSq() > 0.1) {
        if (this.onGround) this.vel.y = 7.4;
        this.strafeDir *= -1;
        if (mapWorld.waypoints.length > 0) {
          this.waypoint = mapWorld.waypoints[Math.floor(Math.random() * mapWorld.waypoints.length)].clone();
          if (this.isZombie) this.detourTimer = 2.6;
        }
      }
      this.lastPos.copy(this.pos);
      this.stuckTimer = 0;
    }

    this.knockVel.multiplyScalar(Math.max(0, 1 - dt * 7.5));
    this.vel.x = moveDir.x * baseSpeed + this.knockVel.x;
    this.vel.z = moveDir.z * baseSpeed + this.knockVel.z;
    this.vel.y -= 21 * dt;

    this.onGround = mapWorld.moveEntity(this.pos, this.vel, dt, 0.44, 1.75, 0.56);

    this.root.position.copy(this.pos);

    if (this.glbRig) {
      this.glbRig.update(dt, this.yaw, this.vel, this.onGround, true);
      this.root.rotation.y = this.glbRig.visualYaw;
      if (this.bossAura) {
        this.bossAura.rotation.y += dt * 1.2;
      }
      return;
    }

    this.root.rotation.y = this.yaw;

    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    const { pelvisGroup, torsoGroup, headGroup, jawGroup, leftLeg, rightLeg, leftArm, rightArm } = this.bodyParts;
    if (!pelvisGroup) return;

    if (horizSpeed > 0.4) {
      this.walkCycle += dt * horizSpeed * (this.isZombie ? 2.05 : 1.85);
      const s = Math.sin(this.walkCycle);
      const c = Math.cos(this.walkCycle);

      leftLeg.hip.rotation.x = s * (this.isZombie ? 0.74 : 0.62);
      rightLeg.hip.rotation.x = -s * (this.isZombie ? 0.74 : 0.62);
      leftLeg.knee.rotation.x = Math.max(0, -c * 0.78);
      rightLeg.knee.rotation.x = Math.max(0, c * 0.78);

      pelvisGroup.position.y = (this.isZombie ? 0.84 : 0.88) + Math.abs(c) * (this.isZombie ? 0.065 : 0.04);
      torsoGroup.rotation.y = -s * (this.isZombie ? 0.16 : 0.08);

      if (this.isZombie) {
        // Ferocious horror loping arms + slashing swipe + erratic head twitch + snapping jaw!
        const slashLift = Math.sin(this.slashAnim * Math.PI) * 1.45;
        leftArm.shoulder.rotation.x = -0.35 + s * 0.45 - slashLift;
        rightArm.shoulder.rotation.x = -0.35 - s * 0.45 - slashLift;
        torsoGroup.rotation.z = s * 0.11;
        if (headGroup) {
          headGroup.rotation.z = Math.sin(this.walkCycle * 0.7) * 0.22;
        }
        if (jawGroup) {
          jawGroup.rotation.x = 0.22 + Math.abs(Math.sin(this.walkCycle * 0.85)) * 0.38;
        }
      }
    } else {
      this.walkCycle += dt * 2.2;
      leftLeg.hip.rotation.x *= 0.85;
      rightLeg.hip.rotation.x *= 0.85;
      leftLeg.knee.rotation.x *= 0.85;
      rightLeg.knee.rotation.x *= 0.85;
      pelvisGroup.position.y = (this.isZombie ? 0.84 : 0.88) + Math.sin(this.walkCycle) * 0.015;
      torsoGroup.rotation.y *= 0.88;
      if (this.isZombie && jawGroup) {
        jawGroup.rotation.x = 0.18 + Math.sin(this.walkCycle * 1.5) * 0.12;
      }
    }

    // Boss pulsing heart & floating crimson spores
    if (this.bossHeart) {
      const pulse = 1 + Math.sin(this.walkCycle * 1.8) * 0.16;
      this.bossHeart.scale.setScalar(pulse);
    }
    if (this.bossAura) {
      this.bossAura.rotation.y += dt * 1.2;
    }
  }
}

export class SupplyDrop {
  constructor(scene, pos) {
    this.scene = scene;
    this.pos = pos.clone();
    this.active = true;

    this.group = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.9, 0.9),
      new THREE.MeshStandardMaterial({
        color: 0xf5b731,
        emissive: 0xd98200,
        emissiveIntensity: 0.45,
        metalness: 0.68,
        roughness: 0.22,
      })
    );
    box.position.y = 0.65;
    box.castShadow = true;
    this.group.add(box);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.35, 9, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffd54f,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
      })
    );
    beam.position.y = 4.5;
    this.group.add(beam);

    this.group.position.copy(this.pos);
    this.scene.add(this.group);
    this.box = box;
  }

  update(dt, time) {
    this.box.rotation.y += dt * 1.8;
    this.box.position.y = 0.65 + Math.sin(time * 3.5) * 0.14;
  }

  dispose() {
    this.active = false;
    this.group.traverse((obj) => {
      if (obj.isMesh) {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      }
    });
    this.scene.remove(this.group);
  }
}

export class ExplosiveBarrel {
  constructor(scene, pos) {
    this.scene = scene;
    this.pos = pos.clone();
    this.hp = 45;
    this.alive = true;
    this.respawnTimer = 0;

    this.group = new THREE.Group();
    const drumMat = new THREE.MeshStandardMaterial({
      color: 0xcc2222,
      roughness: 0.42,
      metalness: 0.55,
      emissive: 0x3a0606,
      emissiveIntensity: 0.35,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.38,
      metalness: 0.35,
      emissive: 0x854d0e,
      emissiveIntensity: 0.3,
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.18, 16), drumMat);
    body.position.y = 0.59;
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData = { barrel: this };
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.415, 0.415, 0.16, 16), bandMat);
    band.position.y = 0.62;
    band.userData = { barrel: this };
    this.hitMesh = body;
    this.drumMat = drumMat;
    this.group.add(body, band);
    this.group.position.copy(this.pos);
    this.scene.add(this.group);
  }

  takeDamage(dmg) {
    if (!this.alive) return false;
    this.hp -= dmg;
    this.drumMat.emissive.setHex(0xff5500);
    this.drumMat.emissiveIntensity = 1.2;
    if (this.hp <= 0) {
      this.alive = false;
      this.group.visible = false;
      this.respawnTimer = 28;
      return true;
    }
    return false;
  }

  update(dt) {
    if (!this.alive) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        this.alive = true;
        this.hp = 45;
        this.group.visible = true;
        this.drumMat.emissive.setHex(0x3a0606);
        this.drumMat.emissiveIntensity = 0.35;
      }
      return;
    }
    if (this.drumMat.emissiveIntensity > 0.36) {
      this.drumMat.emissiveIntensity = Math.max(0.35, this.drumMat.emissiveIntensity - dt * 2.5);
    }
  }

  dispose() {
    this.group.traverse((obj) => {
      if (obj.isMesh) {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      }
    });
    this.scene.remove(this.group);
  }
}

export class HoloDecoy {
  constructor(scene, pos, yaw, team) {
    this.scene = scene;
    this.id = `decoy_${Math.random().toString(36).slice(2, 7)}`;
    this.team = team;
    this.pos = pos.clone();
    this.yaw = yaw;
    this.alive = true;
    this.life = 6.0;
    this.vel = new THREE.Vector3(-Math.sin(yaw) * 5.8, 0, -Math.cos(yaw) * 5.8);

    this.group = new THREE.Group();
    const holoMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.65,
      wireframe: false,
    });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.82, 6, 10), holoMat);
    torso.position.y = 1.05;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), holoMat);
    head.position.y = 1.68;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.48, 20),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    this.group.add(torso, head, ring);
    this.group.position.copy(this.pos);
    this.scene.add(this.group);
    this.holoMat = holoMat;
  }

  getEyePosition() {
    return new THREE.Vector3(this.pos.x, this.pos.y + 1.55, this.pos.z);
  }

  update(dt, mapWorld, elapsed) {
    this.life -= dt;
    if (this.life <= 0) {
      this.alive = false;
      return false;
    }
    this.vel.y -= 20 * dt;
    mapWorld.moveEntity(this.pos, this.vel, dt, 0.4, 1.7, 0.5);
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    this.holoMat.opacity = 0.42 + Math.sin(elapsed * 16) * 0.22;
    return true;
  }

  dispose() {
    this.alive = false;
    this.group.traverse((o) => {
      if (o.isMesh) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      }
    });
    this.scene.remove(this.group);
  }
}

export class TacticalPing {
  constructor(scene, pos) {
    this.scene = scene;
    this.pos = pos.clone();
    this.life = 8.0;

    this.group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mat);
    diamond.position.y = 1.6;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.08, 4.5, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.y = 2.25;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 24), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    this.diamond = diamond;
    this.ring = ring;
    this.group.add(diamond, beam, ring);
    this.group.position.copy(this.pos);
    this.scene.add(this.group);
  }

  update(dt, elapsed) {
    this.life -= dt;
    this.diamond.rotation.y += dt * 3.0;
    this.diamond.position.y = 1.6 + Math.sin(elapsed * 5) * 0.18;
    const s = 1 + Math.sin(elapsed * 6) * 0.18;
    this.ring.scale.setScalar(s);
    return this.life > 0;
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.isMesh) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      }
    });
    this.scene.remove(this.group);
  }
}

export function pickBotName(team, index) {
  const list = team === 'blue' ? BOT_NAMES_BLUE : BOT_NAMES_RED;
  return list[index % list.length];
}

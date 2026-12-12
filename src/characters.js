import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { createThirdPersonWeapon } from './weapons.js';

const _handLWorldPos = new THREE.Vector3();
const _muzzleLocalTmp = new THREE.Vector3();

export const CHARACTER_DEFS = {
  skar_king: {
    id: 'skar_king',
    name: 'SKAR KING',
    shortName: 'SKAR KING',
    tag: 'BẠO CHÚA',
    tagClass: 'tag-red',
    desc: 'GxK 2024 • Bạo Chúa Trái Đất Rỗng nhanh nhẹn & hung tợn',
    url: '/models/characters/skar_king.glb',
    rotY: Math.PI,
    targetHeight: 2.05,
    centerMode: 'center',
    cameraDist: 4.0,
    cameraHeight: 1.82,
    cameraRight: 0.72,
    rigStyle: 'biped',
    armDrop: 1.0,
    armFwd: 0.54,
    elbowBend: 0.72,
    strideAmp: 0.68,
    weaponMountPos: [0.36, 1.28, -0.38],
  },
  shimo: {
    id: 'shimo',
    name: 'SHIMO 2024',
    shortName: 'SHIMO',
    tag: 'BĂNG ĐẾ',
    tagClass: 'tag-cyan',
    desc: 'GxK 2024 • Cổ Thần Băng Giá với 9 đốt đuôi chuyển động mượt',
    url: '/models/characters/shimo.glb',
    rotY: Math.PI,
    targetHeight: 2.05,
    centerMode: 'pelvis',
    cameraDist: 4.8,
    cameraHeight: 1.9,
    cameraRight: 0.85,
    rigStyle: 'quadruped',
    armDrop: 0.0,
    armFwd: 0.0,
    elbowBend: 0.14,
    strideAmp: 0.5,
    weaponMountPos: [0.48, 1.28, -0.62],
  },
  godzilla2024: {
    id: 'godzilla2024',
    name: 'GODZILLA EVOLVED',
    shortName: 'GODZILLA 24',
    tag: 'EVOLVED',
    tagClass: 'tag-pink',
    desc: 'GxK 2024 • Godzilla Tiến Hóa gai hồng & 13 đốt đuôi uy lực',
    url: '/models/characters/godzilla_2024.glb',
    rotY: Math.PI,
    targetHeight: 2.25,
    centerMode: 'pelvis',
    cameraDist: 4.6,
    cameraHeight: 2.0,
    cameraRight: 0.82,
    rigStyle: 'kaiju',
    armDrop: 0.18,
    armFwd: 0.32,
    elbowBend: 0.36,
    strideAmp: 0.56,
    weaponMountPos: [0.46, 1.42, -0.52],
  },
  godzilla2021: {
    id: 'godzilla2021',
    name: 'GODZILLA 2021',
    shortName: 'GODZILLA 21',
    tag: 'TITAN',
    tagClass: 'tag-blue',
    desc: 'GvK 2021 • Vua Quái Vật vây lưng xanh năng lượng nguyên tử',
    url: '/models/characters/godzilla_2021.glb',
    rotY: Math.PI,
    targetHeight: 2.2,
    centerMode: 'pelvis',
    cameraDist: 4.5,
    cameraHeight: 1.95,
    cameraRight: 0.8,
    rigStyle: 'kaiju',
    armDrop: 0.15,
    armFwd: 0.28,
    elbowBend: 0.32,
    strideAmp: 0.54,
    weaponMountPos: [0.44, 1.38, -0.48],
  },
  wukong: {
    id: 'wukong',
    name: 'TÔN NGỘ KHÔNG',
    shortName: 'WUKONG',
    tag: 'ĐẠI THÁNH',
    tagClass: 'tag-gold',
    desc: 'Black Myth: Wukong • Tề Thiên Đại Thánh chiến giáp hoàng kim',
    url: '/models/characters/wukong.glb',
    rotY: Math.PI / 2,
    targetHeight: 1.95,
    centerMode: 'center',
    cameraDist: 3.7,
    cameraHeight: 1.72,
    cameraRight: 0.65,
    rigStyle: 'biped',
    armDrop: 0.85,
    armFwd: 0.52,
    elbowBend: 0.72,
    strideAmp: 0.66,
    weaponMountPos: [0.3, 1.24, -0.34],
  },
  vanguard: {
    id: 'vanguard',
    name: 'CHIẾN BINH VANGUARD',
    shortName: 'VANGUARD',
    tag: 'MẶC ĐỊNH',
    tagClass: 'tag-green',
    desc: 'Đặc nhiệm Truy Kích tiêu chuẩn • Tải tức thì',
    url: null,
    rotY: Math.PI,
    targetHeight: 1.85,
    centerMode: 'center',
    cameraDist: 3.5,
    cameraHeight: 1.65,
    cameraRight: 0.6,
    rigStyle: 'procedural',
    armDrop: 0,
    armFwd: 0,
    elbowBend: 0,
    strideAmp: 0.7,
    weaponMountPos: [0.28, 1.2, -0.32],
  },
};

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const characterCache = new Map();

// Reusable scratch math objects for zero-allocation silky-smooth skeletal animation
const _qAccum = new THREE.Quaternion();
const _qDelta = new THREE.Quaternion();
const _tmpQuat = new THREE.Quaternion();
const _wrapperInvQuat = new THREE.Quaternion();
const _handWorldPos = new THREE.Vector3();

const CHAR_RIGHT = new THREE.Vector3(1, 0, 0);
const CHAR_UP = new THREE.Vector3(0, 1, 0);
const CHAR_BACK = new THREE.Vector3(0, 0, 1);

function normBoneName(s) {
  return (s || '').toLowerCase().replace(/[\s.-]+/g, '_');
}

// Frame-rate independent exponential damping (never jitters or stutters across any FPS!)
function damp(cur, target, lambda, dt) {
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
}

function wrapAngleDelta(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Infinitely smooth C-infinity knee flexion curve [0..1] (zero sharp V-kinks!)
function smoothKneeCurve(phase) {
  const u = 0.5 - 0.5 * Math.cos(phase - 0.45);
  return u * u;
}

// Extract numeric ordering for spine/neck/tail chains so traveling waves flow strictly base -> tip
function extractChainOrder(name) {
  const n = normBoneName(name);
  if (/lower/.test(n)) return 1;
  if (/middle/.test(n)) return 2;
  if (/upper/.test(n)) return 3;
  if (/^bip_head/.test(n) || /^head_\d+/.test(n)) return 99;
  const m = n.match(/(?:tail|spine|neck|chest)_?0*(\d+)/);
  return m ? parseInt(m[1], 10) : 0;
}

// Capture bind-pose orientation and compute character-space rotation axes in parent-local frame
function makeRigBone(bone, wrapper) {
  if (!bone || !bone.parent) return null;
  wrapper.updateMatrixWorld(true);
  wrapper.getWorldQuaternion(_wrapperInvQuat).invert();
  bone.parent.getWorldQuaternion(_tmpQuat);
  _tmpQuat.premultiply(_wrapperInvQuat);
  const invParentInWrapper = _tmpQuat.clone().invert();

  return {
    bone,
    restQuat: bone.quaternion.clone(),
    restPos: bone.position.clone(),
    axisRight: CHAR_RIGHT.clone().applyQuaternion(invParentInWrapper).normalize(),
    axisUp: CHAR_UP.clone().applyQuaternion(invParentInWrapper).normalize(),
    axisBack: CHAR_BACK.clone().applyQuaternion(invParentInWrapper).normalize(),
  };
}

// Smoothly SLERP bone toward character-space target pose (zero snapping or hitching!)
function applyCharRotSmooth(rigBone, rx = 0, ry = 0, rz = 0, slerpAlpha = 1.0) {
  if (!rigBone) return;
  _qAccum.copy(rigBone.restQuat);
  if (rz !== 0) {
    _qDelta.setFromAxisAngle(rigBone.axisBack, rz);
    _qAccum.premultiply(_qDelta);
  }
  if (ry !== 0) {
    _qDelta.setFromAxisAngle(rigBone.axisUp, ry);
    _qAccum.premultiply(_qDelta);
  }
  if (rx !== 0) {
    _qDelta.setFromAxisAngle(rigBone.axisRight, rx);
    _qAccum.premultiply(_qDelta);
  }
  if (slerpAlpha >= 0.999) {
    rigBone.bone.quaternion.copy(_qAccum);
  } else {
    rigBone.bone.quaternion.slerp(_qAccum, slerpAlpha);
  }
}

function buildProceduralVanguard() {
  const wrapper = new THREE.Group();
  const uniformMat = new THREE.MeshStandardMaterial({ color: 0x223850, roughness: 0.82, metalness: 0.08 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0x1a2533, roughness: 0.65, metalness: 0.22 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.55,
    roughness: 0.3,
    metalness: 0.5,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd8a888, roughness: 0.65 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.72, metalness: 0.2 });

  const add = (geo, mat, x, y, z, parent) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.9, 0);
  wrapper.add(pelvis);

  const buildLeg = (side) => {
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.13, 0, 0);
    pelvis.add(thigh);
    add(new THREE.CapsuleGeometry(0.082, 0.3, 6, 10), uniformMat, 0, -0.22, 0, thigh);
    const knee = new THREE.Group();
    knee.position.set(0, -0.44, 0);
    thigh.add(knee);
    add(new THREE.CapsuleGeometry(0.068, 0.28, 6, 10), uniformMat, 0, -0.2, 0, knee);
    add(new THREE.BoxGeometry(0.12, 0.09, 0.24), darkMat, 0, -0.41, -0.04, knee);
    return { thigh, knee };
  };
  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  const spine = new THREE.Group();
  spine.position.set(0, 0.08, 0);
  pelvis.add(spine);
  add(new THREE.BoxGeometry(0.42, 0.52, 0.26), vestMat, 0, 0.28, 0, spine);
  add(new THREE.BoxGeometry(0.18, 0.07, 0.28), accentMat, 0, 0.38, 0, spine);

  const head = new THREE.Group();
  head.position.set(0, 0.56, 0);
  spine.add(head);
  add(new THREE.SphereGeometry(0.14, 14, 12), skinMat, 0, 0.16, 0, head);
  add(new THREE.SphereGeometry(0.158, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), darkMat, 0, 0.18, 0, head);
  add(new THREE.BoxGeometry(0.2, 0.055, 0.04), accentMat, 0, 1.59 - 1.42, -0.13, head);

  const buildArm = (side) => {
    const upper = new THREE.Group();
    upper.position.set(side * 0.28, 0.48, 0);
    spine.add(upper);
    add(new THREE.CapsuleGeometry(0.058, 0.24, 6, 8), uniformMat, 0, -0.15, 0, upper);
    const lower = new THREE.Group();
    lower.position.set(0, -0.3, 0);
    upper.add(lower);
    add(new THREE.CapsuleGeometry(0.048, 0.22, 6, 8), uniformMat, 0, -0.13, 0, lower);
    const hand = new THREE.Group();
    hand.position.set(0, -0.24, 0);
    lower.add(hand);
    return { upper, lower, hand };
  };
  const armL = buildArm(-1);
  const armR = buildArm(1);

  wrapper.updateMatrixWorld(true);
  const rig = {
    pelvis: makeRigBone(pelvis, wrapper),
    spines: [makeRigBone(spine, wrapper)],
    necks: [makeRigBone(head, wrapper)],
    jaw: null,
    clavicleL: null,
    clavicleR: null,
    thighL: makeRigBone(legL.thigh, wrapper),
    thighR: makeRigBone(legR.thigh, wrapper),
    kneeL: makeRigBone(legL.knee, wrapper),
    kneeR: makeRigBone(legR.knee, wrapper),
    footL: null,
    footR: null,
    armL: makeRigBone(armL.upper, wrapper),
    armR: makeRigBone(armR.upper, wrapper),
    forearmL: makeRigBone(armL.lower, wrapper),
    forearmR: makeRigBone(armR.lower, wrapper),
    handL: armL.hand,
    handR: armR.hand,
    tails: [],
  };

  return { wrapper, rig };
}

function loadCharacterEntry(def, onProgress) {
  if (!def.url) {
    return Promise.resolve(buildProceduralVanguard());
  }
  if (characterCache.has(def.id)) {
    return characterCache.get(def.id);
  }

  const promise = new Promise((resolve, reject) => {
    loader.load(
      def.url,
      (gltf) => {
        const model = gltf.scene;
        const wrapper = new THREE.Group();
        const pivot = new THREE.Group();
        pivot.add(model);
        wrapper.add(pivot);

        const rawBones = {
          pelvis: null,
          spines: [],
          necks: [],
          jaw: null,
          clavicleL: null,
          clavicleR: null,
          thighL: null,
          thighR: null,
          kneeL: null,
          kneeR: null,
          footL: null,
          footR: null,
          armL: null,
          armR: null,
          forearmL: null,
          forearmR: null,
          handL: null,
          handR: null,
          tails: [],
        };

        model.traverse((obj) => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            obj.frustumCulled = false;
            if (obj.material) {
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const m of mats) {
                if (m.roughness !== undefined && m.roughness < 0.15) {
                  m.roughness = 0.35;
                }
              }
            }
          }

          const n = normBoneName(obj.name);
          if (!n || /end_|_end$|twist|hlp|muscle|dorsal|cloth|fur|fx_|hit_|ro_|skin_|breath|cheek|brow|lip|mouth|eye|tongue|nose|throat/.test(n)) {
            return;
          }

          if (!rawBones.pelvis && /^(pelvis|root_?hips|bip_pelvis)/.test(n)) rawBones.pelvis = obj;

          // Capture ALL spine segments (3 on Skar King & Godzilla 2021, 4 on Shimo, 2 on Godzilla 2024!)
          if (/^(spine_0[1-4]|spine_?(lower|middle|upper)|bip_spine_\d|bn_chest_0\d)/.test(n)) {
            rawBones.spines.push(obj);
          }

          // Capture ALL neck & head segments for graceful organic head/neck curves!
          if (/^(neck_0\d|head_\d+|head_?neck_?(lower|middle|upper)|bip001_?neck\d*|bip_neck(_\d)?|bip_head)/.test(n)) {
            rawBones.necks.push(obj);
          }

          if (!rawBones.jaw && /jaw/.test(n)) rawBones.jaw = obj;

          // Clavicles / collars for natural breathing & arm-swing shoulder motion
          if (!rawBones.clavicleL && /^(clavicle_l|bip_collar_l|arm_?left_?shoulder_?1)/.test(n)) rawBones.clavicleL = obj;
          if (!rawBones.clavicleR && /^(clavicle_r|bip_collar_r|arm_?right_?shoulder_?1)/.test(n)) rawBones.clavicleR = obj;

          if (!rawBones.thighL && /^(thigh_l|leg_?left_?thigh|bip001_?l_?thigh|bip_thigh_l|bip_hip_l)/.test(n)) rawBones.thighL = obj;
          if (!rawBones.thighR && /^(thigh_r|leg_?right_?thigh|bip001_?r_?thigh|bip_thigh_r|bip_hip_r)/.test(n)) rawBones.thighR = obj;
          if (!rawBones.kneeL && /^(calf_l|leg_?left_?knee|bip001_?l_?calf|bip_knee_l)/.test(n)) rawBones.kneeL = obj;
          if (!rawBones.kneeR && /^(calf_r|leg_?right_?knee|bip001_?r_?calf|bip_knee_r)/.test(n)) rawBones.kneeR = obj;
          if (!rawBones.footL && /^(foot_l|leg_?left_?ankle|bip_foot_l)/.test(n)) rawBones.footL = obj;
          if (!rawBones.footR && /^(foot_r|leg_?right_?ankle|bip_foot_r)/.test(n)) rawBones.footR = obj;

          if (!rawBones.armL && /^(upperarm_l|arm_?left_?shoulder_?2|bip_upperarm_l)/.test(n)) rawBones.armL = obj;
          if (!rawBones.armR && /^(upperarm_r|arm_?right_?shoulder_?2|bip_upperarm_r)/.test(n)) rawBones.armR = obj;
          if (!rawBones.forearmL && /^(lowerarm_l|arm_?left_?elbow|bip_lowerarm_l)/.test(n)) rawBones.forearmL = obj;
          if (!rawBones.forearmR && /^(lowerarm_r|arm_?right_?elbow|bip_lowerarm_r)/.test(n)) rawBones.forearmR = obj;
          if (!rawBones.handL && /^(hand_l|arm_?left_?wrist|bip_hand_l)/.test(n)) rawBones.handL = obj;
          if (!rawBones.handR && /^(hand_r|arm_?right_?wrist|bip_hand_r)/.test(n)) rawBones.handR = obj;

          // Capture ALL tail segments (all 13 on Godzilla 2021/2024, all 9 on Shimo!)
          if (/^(bip_)?tail(_?\d+)?_\d+/.test(n)) {
            rawBones.tails.push(obj);
          }
        });

        // Sort multi-bone chains strictly from base -> tip
        rawBones.spines.sort((a, b) => extractChainOrder(a.name) - extractChainOrder(b.name));
        rawBones.necks.sort((a, b) => extractChainOrder(a.name) - extractChainOrder(b.name));
        rawBones.tails.sort((a, b) => extractChainOrder(a.name) - extractChainOrder(b.name));

        // Normalize height, feet-on-ground & forward orientation (-Z)
        pivot.rotation.y = def.rotY || Math.PI;
        wrapper.updateMatrixWorld(true);

        const rawBox = new THREE.Box3().setFromObject(pivot);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);
        const rawHeight = rawSize.y > 0.001 ? rawSize.y : 1.0;
        const scale = def.targetHeight / rawHeight;
        pivot.scale.setScalar(scale);
        wrapper.updateMatrixWorld(true);

        const scaledBox = new THREE.Box3().setFromObject(pivot);
        const scaledCenter = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);

        pivot.position.y -= scaledBox.min.y;
        if (def.centerMode === 'pelvis' && rawBones.pelvis) {
          const pelvisWorld = new THREE.Vector3();
          rawBones.pelvis.getWorldPosition(pelvisWorld);
          pivot.position.x -= pelvisWorld.x;
          pivot.position.z -= pelvisWorld.z;
        } else {
          pivot.position.x -= scaledCenter.x;
          pivot.position.z -= scaledCenter.z;
        }
        wrapper.updateMatrixWorld(true);

        // Bake exact character-space rotation axes for every bone in every chain!
        const rig = {
          pelvis: makeRigBone(rawBones.pelvis, wrapper),
          spines: rawBones.spines.map((b) => makeRigBone(b, wrapper)).filter(Boolean),
          necks: rawBones.necks.map((b) => makeRigBone(b, wrapper)).filter(Boolean),
          jaw: makeRigBone(rawBones.jaw, wrapper),
          clavicleL: makeRigBone(rawBones.clavicleL, wrapper),
          clavicleR: makeRigBone(rawBones.clavicleR, wrapper),
          thighL: makeRigBone(rawBones.thighL, wrapper),
          thighR: makeRigBone(rawBones.thighR, wrapper),
          kneeL: makeRigBone(rawBones.kneeL, wrapper),
          kneeR: makeRigBone(rawBones.kneeR, wrapper),
          footL: makeRigBone(rawBones.footL, wrapper),
          footR: makeRigBone(rawBones.footR, wrapper),
          armL: makeRigBone(rawBones.armL, wrapper),
          armR: makeRigBone(rawBones.armR, wrapper),
          forearmL: makeRigBone(rawBones.forearmL, wrapper),
          forearmR: makeRigBone(rawBones.forearmR, wrapper),
          handL: rawBones.handL || null,
          handR: rawBones.handR || null,
          tails: rawBones.tails.map((b) => makeRigBone(b, wrapper)).filter(Boolean),
        };

        resolve({ wrapper, rig });
      },
      (xhr) => {
        if (onProgress && xhr.lengthComputable && xhr.total > 0) {
          onProgress(Math.min(100, Math.round((xhr.loaded / xhr.total) * 100)));
        }
      },
      (err) => {
        characterCache.delete(def.id);
        reject(err);
      }
    );
  });

  characterCache.set(def.id, promise);
  return promise;
}

export class PlayerCharacterAvatar {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.animGroup = new THREE.Group();
    this.root.add(this.animGroup);
    this.root.visible = false;
    this.scene.add(this.root);

    this.weaponMount = new THREE.Group();
    this.animGroup.add(this.weaponMount);
    this.activeWeaponId = null;
    this.weaponSeq = 0;

    this.activeId = null;
    this.activeDef = CHARACTER_DEFS.skar_king;
    this.entry = null;
    this.loadSeq = 0;

    // Continuous spring/exponentially-damped animation channels (ZERO snapping or stuttering!)
    this.walkCycle = 0;
    this.tailPhase = 0;
    this.elapsed = 0;
    this.hasInitializedPos = false;
    this.visualYaw = 0;
    this.visualY = 0;
    this.smoothYawVel = 0;
    this.smoothSpeed = 0;
    this.smoothLocalFwd = 0;
    this.smoothLocalRight = 0;
    this.smoothDirBlend = 1; // Smoothly blends +1 (forward) <-> -1 (backward) with ZERO snap!
    this.crouchBlend = 0;
    this.airBlend = 0;
    this.landSquash = 0;
    this.landSquashVel = 0;
    this.wasOnGround = true;
    this.recoilKick = 0;
    this.slashAnim = 0;
    this.roarAnim = 0;
    this.smoothPitch = 0;
    this.smoothReload = 0;
    this.weaponPosSmooth = new THREE.Vector3();
    this.weaponPosInit = false;

    // Ground contact shadow disc underneath the player avatar
    const shadowGeo = new THREE.CircleGeometry(0.75, 22);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    this.shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.03;
    this.root.add(this.shadowDisc);
  }

  async setCharacter(charId, onProgress = null) {
    const def = CHARACTER_DEFS[charId] || CHARACTER_DEFS.skar_king;
    this.activeDef = def;
    if (this.activeId === def.id && this.entry) {
      return this.entry;
    }

    const seq = ++this.loadSeq;
    const entry = await loadCharacterEntry(def, onProgress);
    if (seq !== this.loadSeq) return entry;

    if (this.entry && this.entry.wrapper.parent === this.animGroup) {
      this.animGroup.remove(this.entry.wrapper);
    }
    if (entry.wrapper.parent) {
      entry.wrapper.parent.remove(entry.wrapper);
    }

    this.animGroup.add(entry.wrapper);
    this.entry = entry;
    this.activeId = def.id;
    this.hasInitializedPos = false;
    this.weaponPosInit = false;

    // Snap immediately into natural combat-ready stance on frame 0 (never show A-pose!)
    this._applyPose(0.016, true, false, 0, true);
    return entry;
  }

  async setWeapon(weaponId) {
    if (this.activeWeaponId === weaponId) return;
    this.activeWeaponId = weaponId;
    const seq = ++this.weaponSeq;
    const mesh = await createThirdPersonWeapon(weaponId);
    if (seq !== this.weaponSeq) return;
    while (this.weaponMount.children.length) {
      this.weaponMount.remove(this.weaponMount.children[0]);
    }
    this.weaponMount.add(mesh);
    this.activeWeaponMuzzleZ = (mesh && mesh.userData && typeof mesh.userData.muzzleZ === 'number') ? mesh.userData.muzzleZ : -0.78;
  }

  getMuzzleWorldPosition(out = new THREE.Vector3()) {
    this.root.updateMatrixWorld(true);
    _muzzleLocalTmp.set(0, 0.065, this.activeWeaponMuzzleZ || -0.78);
    out.copy(_muzzleLocalTmp).applyMatrix4(this.weaponMount.matrixWorld);
    return out;
  }

  setVisible(visible) {
    this.root.visible = visible && !!this.entry;
  }

  resetPose(pos, yaw) {
    this.hasInitializedPos = true;
    this.visualYaw = yaw;
    this.visualY = pos.y;
    this.root.position.copy(pos);
    this.root.rotation.y = yaw;
    this.smoothSpeed = 0;
    this.smoothYawVel = 0;
    this.smoothLocalFwd = 0;
    this.smoothLocalRight = 0;
    this.landSquash = 0;
    this.landSquashVel = 0;
    this.weaponPosInit = false;
    this._applyPose(0.016, true, false, 0, true);
  }

  triggerRecoil(strength = 1.0) {
    this.recoilKick = Math.min(1.0, this.recoilKick + 0.55 * strength);
    this.roarAnim = Math.min(1.0, this.roarAnim + 0.5 * strength);
  }

  triggerSlash() {
    this.slashAnim = 1.0;
    this.roarAnim = 1.0;
  }

  _applyPose(dt, onGround, isReloading, reloadRatio, instant = false) {
    if (!this.entry || !this.entry.rig) return;
    const rig = this.entry.rig;
    const def = this.activeDef;

    // Exponential bone quaternion slerp factor -> buttery smooth transitions with ZERO hitching!
    const boneAlpha = instant ? 1.0 : 1 - Math.exp(-15 * dt);
    const tailAlpha = instant ? 1.0 : 1 - Math.exp(-11 * dt);

    const sb = THREE.MathUtils.clamp(this.smoothSpeed / 7.4, 0, 1.35);
    const cb = this.crouchBlend;
    const ab = this.airBlend;
    const lsq = Math.max(0, this.landSquash);
    const breath = Math.sin(this.elapsed * 2.15);
    const breathSlow = Math.sin(this.elapsed * 1.05);
    const turnLag = THREE.MathUtils.clamp(this.smoothYawVel * 0.22, -0.55, 0.55);

    // Continuous smooth directional phase (smoothly scales backward walking without flipping!)
    const pL = this.walkCycle;
    const pR = this.walkCycle + Math.PI;
    const sL = Math.sin(pL);
    const sR = Math.sin(pR);
    const kL = smoothKneeCurve(pL);
    const kR = smoothKneeCurve(pR);
    const dirScale = this.smoothDirBlend; // Smoothly moves between +1 and -0.85

    // ===== 1. LEGS (Thighs, Knees, Ankles — C-infinity fluid stride, crouch & jump tuck!) =====
    const stride = def.strideAmp || 0.62;
    const legSwingL = sL * stride * sb * dirScale + cb * 0.52 + ab * 0.48 + lsq * 0.24;
    const legSwingR = sR * stride * sb * dirScale + cb * 0.52 + ab * 0.18 + lsq * 0.24;

    const kneeBendL = kL * 0.78 * sb + cb * 0.85 + ab * 0.72 + lsq * 0.42;
    const kneeBendR = kR * 0.78 * sb + cb * 0.85 + ab * 0.42 + lsq * 0.42;

    const ankleL = Math.sin(pL - 0.75) * 0.28 * sb + kL * 0.34 * sb + cb * 0.25;
    const ankleR = Math.sin(pR - 0.75) * 0.28 * sb + kR * 0.34 * sb + cb * 0.25;

    if (def.rigStyle === 'quadruped') {
      // Shimo fluid 4-legged Frost Titan gait (diagonal limb coupling: front-L pairs with hind-R!)
      const qStride = 0.48 * sb * dirScale;
      applyCharRotSmooth(rig.thighL, sL * qStride + cb * 0.22, 0, 0, boneAlpha);
      applyCharRotSmooth(rig.thighR, sR * qStride + cb * 0.22, 0, 0, boneAlpha);
      applyCharRotSmooth(rig.kneeL, -(kL * 0.58 * sb + cb * 0.42 + lsq * 0.28), 0, 0, boneAlpha);
      applyCharRotSmooth(rig.kneeR, -(kR * 0.58 * sb + cb * 0.42 + lsq * 0.28), 0, 0, boneAlpha);
      applyCharRotSmooth(rig.footL, ankleL * 0.8, 0, 0, boneAlpha);
      applyCharRotSmooth(rig.footR, ankleR * 0.8, 0, 0, boneAlpha);

      // Front limbs (opposite phase to hind legs -> authentic quadrupedal prowl!)
      applyCharRotSmooth(rig.clavicleL, -sL * 0.08 * sb + breath * 0.025, 0, 0, boneAlpha);
      applyCharRotSmooth(rig.clavicleR, -sR * 0.08 * sb + breath * 0.025, 0, 0, boneAlpha);
      applyCharRotSmooth(rig.armL, sR * qStride * 1.08 + ab * 0.32, 0, 0, boneAlpha);
      applyCharRotSmooth(rig.armR, sL * qStride * 1.08 + ab * 0.32 + this.recoilKick * 0.18, 0, 0, boneAlpha);
      applyCharRotSmooth(rig.forearmL, kR * 0.52 * sb + 0.14 + lsq * 0.2, 0, 0, boneAlpha);
      applyCharRotSmooth(rig.forearmR, kL * 0.52 * sb + 0.14 + lsq * 0.2, 0, 0, boneAlpha);
    } else {
      // Bipeds (Skar King, Wukong, Vanguard) & Bipedal Kaiju (Godzilla 2021, Godzilla 2024)
      applyCharRotSmooth(rig.thighL, legSwingL, 0, 0, boneAlpha);
      applyCharRotSmooth(rig.thighR, legSwingR, 0, 0, boneAlpha);
      applyCharRotSmooth(rig.kneeL, -kneeBendL, 0, 0, boneAlpha);
      applyCharRotSmooth(rig.kneeR, -kneeBendR, 0, 0, boneAlpha);
      applyCharRotSmooth(rig.footL, ankleL, 0, 0, boneAlpha);
      applyCharRotSmooth(rig.footR, ankleR, 0, 0, boneAlpha);

      // ===== 2. CLAVICLES, ARMS & FOREARMS (Natural Two-Handed Tactical Rifle Grip vs One-Handed Stance!) =====
      const slashArc = Math.sin(this.slashAnim * Math.PI);
      const reloadEnv = this.smoothReload;
      const aimPitch = THREE.MathUtils.clamp(this.smoothPitch, -0.55, 0.55);
      const wId = this.activeWeaponId || 'ak47';
      const isTwoHanded = wId === 'ak47' || wId === 'ar15' || wId === 'm4a1' || wId === 'awm' || wId === 'gatling';
      const isHeavyGun = wId === 'gatling';

      const drop = def.armDrop || 0;
      const baseFwd = def.armFwd || 0.28;
      const elbowBase = def.elbowBend || 0.45;

      // Subtle shoulder breathing & tactical recoil heave
      applyCharRotSmooth(rig.clavicleL, breath * 0.025 + (isTwoHanded ? 0.06 : -sL * 0.05 * sb), (isTwoHanded ? -0.14 : -sL * 0.06 * sb), 0.04 * breath, boneAlpha);
      applyCharRotSmooth(rig.clavicleR, breath * 0.025 + (isTwoHanded ? 0.04 : sL * 0.05 * sb) + this.recoilKick * 0.09, (isTwoHanded ? 0.08 : sL * 0.05 * sb), -0.04 * breath, boneAlpha);

      if (isTwoHanded) {
        // Mathematically verified natural chest-height Two-Handed Tactical Rifle Grip!
        // Elbows stay comfortably tucked down near ribs (NEVER raised above head!);
        // Right hand grips pistol grip at chest level, Left hand cradles the forend forward!
        const swayRun = sL * 0.065 * sb * dirScale;
        const hipLower = isHeavyGun ? -0.18 : 0;
        const dropR = Math.max(drop, 0.95);

        const armRFwd = 0.10 + hipLower + aimPitch * 0.38 + swayRun + this.recoilKick * 0.20 - reloadEnv * 0.10 + breath * 0.02;
        const armRDrop = -(dropR + 0.08) + ab * 0.06;
        const armRYaw = 0.22 - this.recoilKick * 0.04;

        const armLFwd = 0.24 + hipLower + aimPitch * 0.34 - swayRun * 0.75 + this.recoilKick * 0.12 + reloadEnv * 0.25 + breath * 0.02;
        const armLDrop = (dropR + 0.04) - ab * 0.06;
        const armLYaw = -0.44 - reloadEnv * 0.18;

        applyCharRotSmooth(rig.armL, armLFwd, armLYaw, armLDrop, boneAlpha);
        applyCharRotSmooth(rig.armR, armRFwd, armRYaw, armRDrop, boneAlpha);
        applyCharRotSmooth(rig.forearmL, 0.30 + (isHeavyGun ? -0.08 : 0) + this.recoilKick * 0.12 + reloadEnv * 0.35, -0.66, 0, boneAlpha);
        applyCharRotSmooth(rig.forearmR, 0.44 + this.recoilKick * 0.18, 0.62, 0, boneAlpha);
      } else {
        // Pistol / Katana / Grenade athletic combat stance (elbows naturally down!)
        const dropOne = Math.max(drop, 0.92);
        const armLFwd = 0.14 - sL * 0.34 * sb * dirScale + reloadEnv * 0.32 + ab * 0.18 + breath * 0.03;
        const armLDrop = dropOne - ab * 0.10;
        const armLYaw = -0.18 - reloadEnv * 0.28;

        const armRFwd =
          0.22 +
          aimPitch * 0.42 +
          sL * 0.18 * sb * dirScale +
          this.recoilKick * 0.24 +
          slashArc * 0.95 -
          reloadEnv * 0.14 +
          breath * 0.025;
        const armRDrop = -dropOne + ab * 0.08;
        const armRYaw = 0.18 - slashArc * 0.48;

        applyCharRotSmooth(rig.armL, armLFwd, armLYaw, armLDrop, boneAlpha);
        applyCharRotSmooth(rig.armR, armRFwd, armRYaw, armRDrop, boneAlpha);
        applyCharRotSmooth(rig.forearmL, 0.26 + (0.5 - 0.5 * sL) * 0.22 * sb + reloadEnv * 0.36, -0.22, 0, boneAlpha);
        applyCharRotSmooth(rig.forearmR, 0.38 + this.recoilKick * 0.18 - slashArc * 0.34, 0.24, 0, boneAlpha);
      }
    }

    // ===== 3. PELVIS + FULL MULTI-SEGMENT SPINE & NECK CURVES =====
    const torsoTwist = -sL * 0.16 * sb + Math.sin(this.slashAnim * Math.PI) * 0.36 - turnLag * 0.25;
    const totalLean = -(0.05 + sb * 0.15 + cb * 0.26 + lsq * 0.14) + this.recoilKick * 0.12 + breath * 0.045;
    const strafeBank = THREE.MathUtils.clamp(-this.smoothLocalRight * 0.015, -0.1, 0.1);

    applyCharRotSmooth(rig.pelvis, 0, sL * 0.09 * sb, sL * 0.05 * sb + strafeBank * 0.35, boneAlpha);

    // Distribute curve evenly across ALL spine bones (2..4 segments) for organic flexibility!
    const spineCount = Math.max(1, rig.spines.length);
    for (let i = 0; i < rig.spines.length; i++) {
      const weight = (i + 1) / ((spineCount * (spineCount + 1)) / 2); // Progressive upper-back flexibility
      const segPitch = totalLean * weight + THREE.MathUtils.clamp(this.smoothPitch * 0.22, -0.2, 0.2) * weight;
      const segYaw = torsoTwist * weight;
      const segRoll = strafeBank * 0.65 * weight;
      applyCharRotSmooth(rig.spines[i], segPitch, segYaw, segRoll, boneAlpha);
    }

    // Distribute head-tracking, breathing & turn-lead smoothly across ALL neck & head bones!
    const totalHeadPitch = THREE.MathUtils.clamp(this.smoothPitch * 0.48, -0.42, 0.42) - totalLean * 0.48 + breath * 0.035;
    const totalHeadYaw = -torsoTwist * 0.48 + turnLag * 0.42 + (1 - Math.min(1, sb)) * breathSlow * 0.1;
    const neckCount = Math.max(1, rig.necks.length);
    for (let i = 0; i < rig.necks.length; i++) {
      const share = 1 / neckCount;
      applyCharRotSmooth(rig.necks[i], totalHeadPitch * share, totalHeadYaw * share, -strafeBank * 0.3 * share, boneAlpha);
    }

    // Monster / Warrior Jaw breathes organically & opens smoothly into a roar on shot/slash!
    if (rig.jaw) {
      const jawOpen = 0.04 + (0.5 + 0.5 * breath) * 0.065 + this.roarAnim * 0.38;
      applyCharRotSmooth(rig.jaw, -jawOpen, 0, 0, boneAlpha);
    }

    // ===== 4. FULL MULTI-SEGMENT LIQUID TAIL WAVE (ALL 9..13 TAIL BONES!) =====
    const tailLen = rig.tails.length;
    if (tailLen > 0) {
      const baseSwish = 0.048 + sb * 0.082;
      const baseLift = 0.022 + sb * 0.032;
      for (let i = 0; i < tailLen; i++) {
        const t = i / Math.max(1, tailLen - 1); // 0 at base -> 1 at tip
        const phase = this.tailPhase - i * 0.46;
        const ampGrow = 0.65 + t * 1.15;
        const swish = Math.sin(phase) * baseSwish * ampGrow + turnLag * (0.045 + t * 0.095);
        const lift = Math.cos(phase * 0.72 + 0.4) * baseLift * (0.6 + t * 0.75) - ab * 0.03;
        applyCharRotSmooth(rig.tails[i], lift, swish, swish * 0.18, tailAlpha);
      }
    }

    // ===== 5. NATURAL TWO-HANDED 3RD-PERSON WEAPON MOUNT (Aligns Grip in HandR & Barrel toward HandL!) =====
    const slashArcW = Math.sin(this.slashAnim * Math.PI);
    const reloadEnvW = this.smoothReload;
    const wIdW = this.activeWeaponId || 'ak47';
    const isTwoHandedW = wIdW === 'ak47' || wIdW === 'ar15' || wIdW === 'm4a1' || wIdW === 'awm' || wIdW === 'gatling';
    const targetWPos = _handWorldPos;
    let handAlignYaw = -0.10;
    let handAlignPitch = 0;

    if (rig.handR && def.rigStyle !== 'quadruped') {
      this.root.updateMatrixWorld(true);
      rig.handR.getWorldPosition(targetWPos);
      this.animGroup.worldToLocal(targetWPos);
      // Align pistol grip (0,0,0) directly inside Right Hand palm!
      targetWPos.x -= slashArcW * 0.14;
      targetWPos.y += 0.02;
      targetWPos.z += -0.04 + this.recoilKick * 0.10 - slashArcW * 0.16;

      // Dynamically aim barrel from Right Hand toward Left Hand foregrip for authentic 2-handed grip!
      if (isTwoHandedW && rig.handL && reloadEnvW < 0.15) {
        rig.handL.getWorldPosition(_handLWorldPos);
        this.animGroup.worldToLocal(_handLWorldPos);
        const dx = _handLWorldPos.x - targetWPos.x;
        const dy = _handLWorldPos.y - targetWPos.y;
        const dz = _handLWorldPos.z - targetWPos.z;
        const horizLen = Math.hypot(dx, dz);
        if (horizLen > 0.14 && dz < -0.02) {
          // Weapon points along -Z, so yaw = atan2(-dx, -dz) aligns barrel cleanly onto handL!
          const rawYaw = Math.atan2(-dx, -dz);
          handAlignYaw = THREE.MathUtils.clamp(rawYaw * 0.65, -0.42, 0.28);
          handAlignPitch = THREE.MathUtils.clamp(Math.atan2(dy, horizLen) * 0.45, -0.25, 0.25);
        }
      }
    } else {
      const mp = def.weaponMountPos || [0.32, 1.25, -0.35];
      const smoothBounce = 0.5 * (1 - Math.cos(this.walkCycle * 2));
      targetWPos.set(
        mp[0] - slashArcW * 0.2 - reloadEnvW * 0.1,
        mp[1] * (1 - cb * 0.2) - lsq * 0.08 + smoothBounce * 0.03 * sb + breath * 0.012,
        mp[2] + this.recoilKick * 0.11 - slashArcW * 0.22
      );
    }

    if (!this.weaponPosInit || instant) {
      this.weaponPosSmooth.copy(targetWPos);
      this.weaponPosInit = true;
    } else {
      const wpAlpha = 1 - Math.exp(-22 * dt);
      this.weaponPosSmooth.lerp(targetWPos, wpAlpha);
    }
    this.weaponMount.position.copy(this.weaponPosSmooth);

    const targetWRx =
      THREE.MathUtils.clamp(this.smoothPitch * 0.72, -0.65, 0.65) +
      handAlignPitch +
      this.recoilKick * 0.24 -
      slashArcW * 1.05 +
      reloadEnvW * 0.34;
    const targetWRy = handAlignYaw - torsoTwist * 0.24 + slashArcW * 0.72 + reloadEnvW * 0.42;
    const targetWRz = reloadEnvW * 0.45 + THREE.MathUtils.clamp(-this.smoothLocalRight * 0.012, -0.08, 0.08);
    if (instant) {
      this.weaponMount.rotation.set(targetWRx, targetWRy, targetWRz);
    } else {
      this.weaponMount.rotation.x = damp(this.weaponMount.rotation.x, targetWRx, 18, dt);
      this.weaponMount.rotation.y = damp(this.weaponMount.rotation.y, targetWRy, 18, dt);
      this.weaponMount.rotation.z = damp(this.weaponMount.rotation.z, targetWRz, 18, dt);
    }
  }

  update(dt, pos, yaw, vel, onGround, crouching, pitch = 0, isReloading = false, reloadRatio = 0) {
    if (!this.entry) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.elapsed += safeDt;

    // Initialize visual smoothing smoothly on first frame after spawn/switch
    if (!this.hasInitializedPos) {
      this.resetPose(pos, yaw);
      return;
    }

    // Smooth visual body yaw + compute turn velocity for natural head-lead & tail follow-through!
    const yawDiff = wrapAngleDelta(yaw - this.visualYaw);
    const turnRate = yawDiff / safeDt;
    this.smoothYawVel = damp(this.smoothYawVel, THREE.MathUtils.clamp(turnRate, -8, 8), 9, safeDt);
    this.visualYaw += yawDiff * (1 - Math.exp(-18 * safeDt));

    // Smooth vertical step-up glide (prevents abrupt pops when stepping over curbs/stairs!)
    const dy = pos.y - this.visualY;
    if (onGround && Math.abs(dy) < 0.7) {
      this.visualY = damp(this.visualY, pos.y, 20, safeDt);
    } else {
      this.visualY = pos.y;
    }

    this.root.position.set(pos.x, this.visualY, pos.z);
    this.root.rotation.y = this.visualYaw;

    // Smooth continuous velocity channels (ZERO binary jumps!)
    const horizSpeed = Math.hypot(vel.x, vel.z);
    const fwdX = -Math.sin(this.visualYaw);
    const fwdZ = -Math.cos(this.visualYaw);
    const rightX = Math.cos(this.visualYaw);
    const rightZ = -Math.sin(this.visualYaw);
    const rawFwd = vel.x * fwdX + vel.z * fwdZ;
    const rawRight = vel.x * rightX + vel.z * rightZ;

    this.smoothSpeed = damp(this.smoothSpeed, onGround ? horizSpeed : horizSpeed * 0.25, 11, safeDt);
    this.smoothLocalFwd = damp(this.smoothLocalFwd, rawFwd, 10, safeDt);
    this.smoothLocalRight = damp(this.smoothLocalRight, rawRight, 10, safeDt);
    this.smoothPitch = damp(this.smoothPitch, pitch, 14, safeDt);

    // Smooth forward/backward stride blend (NEVER flips abruptly!)
    const targetDirBlend = rawFwd < -0.6 ? -0.85 : 1.0;
    this.smoothDirBlend = damp(this.smoothDirBlend, targetDirBlend, 8, safeDt);

    // Smooth state blends & spring-damped landing compression
    this.crouchBlend = damp(this.crouchBlend, crouching ? 1 : 0, 10, safeDt);
    this.airBlend = damp(this.airBlend, onGround ? 0 : 1, 11, safeDt);
    const targetReload = isReloading ? Math.sin(THREE.MathUtils.clamp(reloadRatio, 0, 1) * Math.PI) : 0;
    this.smoothReload = damp(this.smoothReload, targetReload, 12, safeDt);

    if (onGround && !this.wasOnGround) {
      this.landSquashVel = 6.5;
    }
    this.wasOnGround = onGround;
    const springF = -this.landSquash * 95 - this.landSquashVel * 14;
    this.landSquashVel += springF * safeDt;
    this.landSquash = THREE.MathUtils.clamp(this.landSquash + this.landSquashVel * safeDt, -0.15, 1.0);

    this.recoilKick = damp(this.recoilKick, 0, 10, safeDt);
    this.slashAnim = Math.max(0, this.slashAnim - safeDt * 3.4);
    this.roarAnim = damp(this.roarAnim, 0, 4.2, safeDt);

    // Advance smooth continuous stride & tail wave phases (NO abrupt frequency jumps!)
    const strideRate = 1.6 + this.smoothSpeed * 1.15;
    this.walkCycle += safeDt * strideRate;
    this.tailPhase += safeDt * (2.2 + this.smoothSpeed * 0.72);

    // Update all damped skeletal chains
    this._applyPose(safeDt, onGround, isReloading, reloadRatio, false);

    // Smooth C-infinity whole-body gait glide & banking lean
    const sb = THREE.MathUtils.clamp(this.smoothSpeed / 7.4, 0, 1.35);
    const smoothBounce = 0.5 * (1 - Math.cos(this.walkCycle * 2)); // Smooth [0..1] wave, ZERO V-cusp!
    const idleBreathY = Math.sin(this.elapsed * 2.15) * 0.012 * (1 - Math.min(1, sb));
    const crouchDrop = this.crouchBlend * 0.24 + Math.max(0, this.landSquash) * 0.12;
    const targetPosY = Math.max(-0.3, smoothBounce * 0.075 * sb + idleBreathY - crouchDrop);

    const targetFwdLean = THREE.MathUtils.clamp(-this.smoothLocalFwd * 0.0085, -0.065, 0.055);
    const targetSideBank = THREE.MathUtils.clamp(-this.smoothLocalRight * 0.011, -0.075, 0.075);
    const targetAirTilt = this.airBlend * THREE.MathUtils.clamp(vel.y * 0.01, -0.08, 0.08);

    this.animGroup.position.y = damp(this.animGroup.position.y, targetPosY, 16, safeDt);
    this.animGroup.position.z = damp(this.animGroup.position.z, this.recoilKick * 0.055, 16, safeDt);
    this.animGroup.rotation.x = damp(this.animGroup.rotation.x, targetFwdLean + targetAirTilt, 12, safeDt);
    this.animGroup.rotation.z = damp(this.animGroup.rotation.z, targetSideBank, 12, safeDt);
  }
}

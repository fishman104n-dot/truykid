import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export const BOT_MODEL_URLS = {
  enemy: '/models/bots/devgru_enemy.glb',
  ally: '/models/bots/devgru_enemy.glb',
};

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const templateCache = new Map();

// Reusable scratch math objects for zero-allocation per-bot animation
const _qAccum = new THREE.Quaternion();
const _qDelta = new THREE.Quaternion();
const _tmpQuat = new THREE.Quaternion();
const _wrapperInvQuat = new THREE.Quaternion();
const _handWorldPos = new THREE.Vector3();

// Bots in entities.js face +Z!
// So in bot-local space: character's RIGHT = (-1,0,0), UP = (0,1,0), BACK = (0,0,-1).
// That keeps exact same sign conventions:
// +rx = swing hanging limb forward (+Z), -rx = bend knee backward (-Z), +rz = lower left arm down, -rz = lower right arm down!
const BOT_RIGHT = new THREE.Vector3(-1, 0, 0);
const BOT_UP = new THREE.Vector3(0, 1, 0);
const BOT_BACK = new THREE.Vector3(0, 0, -1);

function normName(s) {
  return (s || '').toLowerCase().replace(/[\s.-]+/g, '_');
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function damp(cur, target, lambda, dt) {
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
}

function wrapAngleDelta(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function smoothKneeCurve(phase) {
  const u = 0.5 - 0.5 * Math.cos(phase - 0.45);
  return u * u;
}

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
    axisRight: BOT_RIGHT.clone().applyQuaternion(invParentInWrapper).normalize(),
    axisUp: BOT_UP.clone().applyQuaternion(invParentInWrapper).normalize(),
    axisBack: BOT_BACK.clone().applyQuaternion(invParentInWrapper).normalize(),
  };
}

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

// =========================================================================
// RUNTIME SEAMLESS AUTO-SKINNING FOR DEVGRU (UN-RIGGED STATIC GLB -> 17-BONE SKINNED MESH!)
// Computes smooth multi-bone blended weights across every joint so arms, legs,
// knees, torso & head bend continuously with 100% connected volume (ZERO tearing/gaps!).
// =========================================================================
function buildAutoSkinnedDevgru(gltfScene) {
  gltfScene.updateMatrixWorld(true);

  const root = new THREE.Group();
  root.name = 'DevgruSkinnedRoot';

  // Exact 17-bone anatomical skeleton matching measured Devgru landmarks (facing +Z, +X = Left, -X = Right)
  const B = {
    pelvis: 0, spine: 1, chest: 2, neck: 3, head: 4,
    armL: 5, forearmL: 6, handL: 7,
    armR: 8, forearmR: 9, handR: 10,
    thighL: 11, kneeL: 12, footL: 13,
    thighR: 14, kneeR: 15, footR: 16,
  };

  const mkBone = (name, x, y, z, parent) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    if (parent) parent.add(b);
    return b;
  };

  const pelvis = mkBone('dev_pelvis', 0, 0.95, 0, root);
  const spine = mkBone('dev_spine', 0, 0.16, 0, pelvis);
  const chest = mkBone('dev_chest', 0, 0.24, 0, spine);
  const neck = mkBone('dev_neck', 0, 0.19, 0, chest);
  const head = mkBone('dev_head', 0, 0.11, 0, neck);

  const armL = mkBone('dev_arm_l', 0.185, 0.11, -0.01, chest);
  const forearmL = mkBone('dev_forearm_l', 0.185, -0.16, -0.01, armL);
  const handL = mkBone('dev_hand_l', 0.19, -0.18, 0.03, forearmL);

  const armR = mkBone('dev_arm_r', -0.185, 0.11, -0.01, chest);
  const forearmR = mkBone('dev_forearm_r', -0.185, -0.16, -0.01, armR);
  const handR = mkBone('dev_hand_r', -0.19, -0.18, 0.03, forearmR);

  const thighL = mkBone('dev_thigh_l', 0.115, -0.05, 0, pelvis);
  const kneeL = mkBone('dev_knee_l', 0.025, -0.40, 0, thighL);
  const footL = mkBone('dev_foot_l', 0.02, -0.37, 0, kneeL);

  const thighR = mkBone('dev_thigh_r', -0.115, -0.05, 0, pelvis);
  const kneeR = mkBone('dev_knee_r', -0.025, -0.40, 0, thighR);
  const footR = mkBone('dev_foot_r', -0.02, -0.37, 0, kneeR);

  const bones = [
    pelvis, spine, chest, neck, head,
    armL, forearmL, handL,
    armR, forearmR, handR,
    thighL, kneeL, footL,
    thighR, kneeR, footR,
  ];
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);

  // Helper to pack top-4 bone weights cleanly (normalized to sum = 1.0)
  const wBuf = new Float32Array(17);
  const writeWeights = (skinIndices, skinWeights, vIdx) => {
    let i0 = 0, i1 = 0, i2 = 0, i3 = 0;
    let w0 = 0, w1 = 0, w2 = 0, w3 = 0;
    for (let bi = 0; bi < 17; bi++) {
      const w = wBuf[bi];
      if (w <= 1e-4) continue;
      if (w > w0) {
        w3 = w2; i3 = i2; w2 = w1; i2 = i1; w1 = w0; i1 = i0; w0 = w; i0 = bi;
      } else if (w > w1) {
        w3 = w2; i3 = i2; w2 = w1; i2 = i1; w1 = w; i1 = bi;
      } else if (w > w2) {
        w3 = w2; i3 = i2; w2 = w; i2 = bi;
      } else if (w > w3) {
        w3 = w; i3 = bi;
      }
    }
    const sum = w0 + w1 + w2 + w3;
    const inv = sum > 1e-6 ? 1 / sum : 1;
    const o = vIdx * 4;
    skinIndices[o] = i0; skinIndices[o + 1] = i1; skinIndices[o + 2] = i2; skinIndices[o + 3] = i3;
    skinWeights[o] = sum > 1e-6 ? w0 * inv : 1;
    skinWeights[o + 1] = w1 * inv;
    skinWeights[o + 2] = w2 * inv;
    skinWeights[o + 3] = w3 * inv;
  };

  // Arm segment geometry for smooth sleeve projection: shoulder (0.185, 1.46) -> wrist (0.56, 1.12)
  const shX = 0.185, shY = 1.46;
  const wrX = 0.56, wrY = 1.12;
  const armDx = wrX - shX, armDy = wrY - shY;
  const armLenSq = armDx * armDx + armDy * armDy;

  const tmpV = new THREE.Vector3();
  const yFloorShift = -0.012; // Exact ground contact for trainers

  gltfScene.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const parentName = normName(obj.parent ? obj.parent.name : obj.name);

    // Clone geometry and bake world transform into model space (feet at Y=0)
    const geo = obj.geometry.clone();
    geo.applyMatrix4(obj.matrixWorld);
    geo.translate(0, yFloorShift, 0);

    const posAttr = geo.attributes.position;
    const vCount = posAttr.count;
    const skinIndices = new Uint16Array(vCount * 4);
    const skinWeights = new Float32Array(vCount * 4);

    const isHeadMesh = /eye|face|mesh1/.test(parentName);
    const isArmourMesh = /bodyarmour/.test(parentName);
    const isHandMesh = /hand/.test(parentName);
    const isBootMesh = /trainer/.test(parentName);
    const isTrousersMesh = /trouser/.test(parentName);

    for (let v = 0; v < vCount; v++) {
      wBuf.fill(0);
      tmpV.fromBufferAttribute(posAttr, v);
      const vx = tmpV.x;
      const vy = tmpV.y;
      const absX = Math.abs(vx);
      const isLeft = vx >= 0;

      if (isHeadMesh) {
        const hW = smoothstep(1.51, 1.60, vy);
        wBuf[B.head] = hW;
        wBuf[B.neck] = 1 - hW;
      } else if (isArmourMesh) {
        const cW = smoothstep(1.16, 1.34, vy);
        wBuf[B.chest] = cW;
        wBuf[B.spine] = 1 - cW;
      } else if (isHandMesh) {
        const bHand = isLeft ? B.handL : B.handR;
        const bFore = isLeft ? B.forearmL : B.forearmR;
        const t = smoothstep(0.50, 0.58, absX);
        wBuf[bHand] = 0.25 + 0.75 * t;
        wBuf[bFore] = 1 - wBuf[bHand];
      } else if (isBootMesh) {
        const bFoot = isLeft ? B.footL : B.footR;
        const bKnee = isLeft ? B.kneeL : B.kneeR;
        const fW = 1 - smoothstep(0.11, 0.18, vy);
        wBuf[bFoot] = fW;
        wBuf[bKnee] = 1 - fW;
      } else if (isTrousersMesh) {
        const bThigh = isLeft ? B.thighL : B.thighR;
        const bKnee = isLeft ? B.kneeL : B.kneeR;
        const bFoot = isLeft ? B.footL : B.footR;

        // Smooth pelvis <-> legs transition (prevents crotch pinching!)
        const pelvW = smoothstep(0.79, 0.99, vy);
        const legW = 1 - pelvW;
        // Also soften center seam near X = 0 around upper thighs
        const seamPelv = (1 - smoothstep(0.0, 0.06, absX)) * smoothstep(0.72, 0.85, vy);
        const totalPelv = Math.min(1, pelvW + seamPelv * 0.5);
        const remLeg = 1 - totalPelv;

        const thighRatio = smoothstep(0.42, 0.58, vy);
        const footRatio = 1 - smoothstep(0.08, 0.17, vy);
        const kneeRatio = Math.max(0, 1 - thighRatio - footRatio);

        wBuf[B.pelvis] = totalPelv;
        wBuf[bThigh] = remLeg * thighRatio;
        wBuf[bKnee] = remLeg * kneeRatio;
        wBuf[bFoot] = remLeg * footRatio;
      } else {
        // UBACS combat shirt & sleeves -> seamless torso + shoulder + elbow + wrist deformation!
        const bArm = isLeft ? B.armL : B.armR;
        const bFore = isLeft ? B.forearmL : B.forearmR;
        const bHand = isLeft ? B.handL : B.handR;

        // Torso weights along Y
        const wNeck = smoothstep(1.49, 1.59, vy);
        const wSpineLow = 1 - smoothstep(1.06, 1.28, vy);
        const wPelvis = 1 - smoothstep(0.92, 1.08, vy);
        const wChest = Math.max(0, 1 - wNeck - wSpineLow);
        const wSpine = Math.max(0, wSpineLow - wPelvis);

        // Smooth sleeve blend starting from shoulder joint (|X| = 0.155 -> 0.245)
        const armBlend = smoothstep(0.155, 0.245, absX) * smoothstep(0.88, 1.02, vy);
        const torsoBlend = 1 - armBlend;

        // Project onto shoulder -> wrist axis for smooth elbow & wrist transitions
        const tArm = Math.max(0, Math.min(1.1, ((absX - shX) * armDx + (vy - shY) * armDy) / armLenSq));
        const foreRatio = smoothstep(0.38, 0.62, tArm);
        const handRatio = smoothstep(0.86, 1.04, tArm);
        const upperRatio = 1 - foreRatio;
        const pureFore = Math.max(0, foreRatio - handRatio);

        wBuf[B.pelvis] = torsoBlend * wPelvis;
        wBuf[B.spine] = torsoBlend * wSpine;
        wBuf[B.chest] = torsoBlend * wChest;
        wBuf[B.neck] = torsoBlend * wNeck;
        wBuf[bArm] = armBlend * upperRatio;
        wBuf[bFore] = armBlend * pureFore;
        wBuf[bHand] = armBlend * handRatio;
      }

      writeWeights(skinIndices, skinWeights, v);
    }

    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

    const skMesh = new THREE.SkinnedMesh(geo, obj.material);
    skMesh.name = obj.name || parentName;
    skMesh.castShadow = true;
    skMesh.receiveShadow = true;
    skMesh.frustumCulled = false;
    root.add(skMesh);
    skMesh.updateMatrixWorld(true);
    skMesh.bind(skeleton);
  });

  // Normalize overall height to 1.88m
  const wrapper = new THREE.Group();
  wrapper.add(root);
  root.scale.setScalar(1.88 / 1.835);
  wrapper.updateMatrixWorld(true);
  return wrapper;
}

function buildNormalizedRhinoTemplate(gltfScene) {
  const wrapper = new THREE.Group();
  const pivot = new THREE.Group();
  pivot.add(gltfScene);
  wrapper.add(pivot);

  gltfScene.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m.roughness !== undefined && m.roughness < 0.15) m.roughness = 0.35;
        }
      }
    }
  });

  wrapper.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(pivot);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);
  const scale = 1.98 / Math.max(0.1, rawSize.y);
  pivot.scale.setScalar(scale);
  wrapper.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(pivot);
  const center = new THREE.Vector3();
  scaledBox.getCenter(center);
  pivot.position.y -= scaledBox.min.y;
  pivot.position.x -= center.x;
  pivot.position.z -= center.z;
  wrapper.updateMatrixWorld(true);
  return wrapper;
}

function loadBotTemplate(kind, onProgress) {
  if (templateCache.has(kind)) return templateCache.get(kind);
  const url = BOT_MODEL_URLS[kind];

  const promise = new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        const template =
          kind === 'enemy'
            ? buildAutoSkinnedDevgru(gltf.scene)
            : buildNormalizedRhinoTemplate(gltf.scene);
        resolve(template);
      },
      (xhr) => {
        if (onProgress && xhr.lengthComputable && xhr.total > 0) {
          onProgress(Math.min(100, Math.round((xhr.loaded / xhr.total) * 100)));
        }
      },
      (err) => {
        templateCache.delete(kind);
        reject(err);
      }
    );
  });

  templateCache.set(kind, promise);
  return promise;
}

export async function preloadBotModels(onProgress = null) {
  let enemyPct = templateCache.has('enemy') ? 100 : 0;
  let allyPct = templateCache.has('ally') ? 100 : 0;
  const emit = () => {
    if (onProgress) onProgress(Math.round((enemyPct * 0.25 + allyPct * 0.75)));
  };

  await Promise.all([
    loadBotTemplate('enemy', (p) => { enemyPct = p; emit(); }),
    loadBotTemplate('ally', (p) => { allyPct = p; emit(); }),
  ]);
}

export function isBotModelCached(kind) {
  return templateCache.has(kind);
}

// Create an independent rigged bot instance (shares GPU geometry & textures, owns independent skeleton + hit-flash materials!)
export async function createBotModelInstance(kind, isHero = false) {
  const template = await loadBotTemplate(kind);
  const cloned = SkeletonUtils.clone(template);

  // Clone lightweight material wrappers so hit-flash only flashes THIS bot (textures remain shared in VRAM!)
  const flashMaterials = [];
  cloned.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    obj.frustumCulled = false;
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => {
          const c = m.clone();
          if (c.emissive) flashMaterials.push(c);
          return c;
        });
      } else {
        const c = obj.material.clone();
        if (c.emissive) flashMaterials.push(c);
        obj.material = c;
      }
    }
  });

  // Map skeleton bones (works for both Auto-Skinned Devgru AND 102-bone CC_Base Rhino Bot!)
  const raw = {
    pelvis: null,
    spines: [],
    necks: [],
    jaw: null,
    clavicleL: null,
    clavicleR: null,
    armL: null,
    armR: null,
    forearmL: null,
    forearmR: null,
    handL: null,
    handR: null,
    thighL: null,
    thighR: null,
    kneeL: null,
    kneeR: null,
    footL: null,
    footR: null,
  };

  cloned.traverse((obj) => {
    if (!obj.isBone) return;
    const n = normName(obj.name);
    if (/twist0|sharebone|toe|pinky|ring|mid|index|thumb|facial|tongue|teeth|eye|upperjaw/.test(n)) return;

    if (!raw.pelvis && /(dev_pelvis|cc_base_pelvis|cc_base_hip)/.test(n)) raw.pelvis = obj;
    if (/(dev_spine|dev_chest|cc_base_waist|cc_base_spine01|cc_base_spine02)/.test(n)) raw.spines.push(obj);
    if (/(dev_neck|dev_head|cc_base_necktwist01|cc_base_necktwist02|cc_base_head)/.test(n)) raw.necks.push(obj);
    if (!raw.jaw && /cc_base_jawroot/.test(n)) raw.jaw = obj;

    if (!raw.clavicleL && /cc_base_l_clavicle/.test(n)) raw.clavicleL = obj;
    if (!raw.clavicleR && /cc_base_r_clavicle/.test(n)) raw.clavicleR = obj;
    if (!raw.armL && /(dev_arm_l|cc_base_l_upperarm)/.test(n)) raw.armL = obj;
    if (!raw.armR && /(dev_arm_r|cc_base_r_upperarm)/.test(n)) raw.armR = obj;
    if (!raw.forearmL && /(dev_forearm_l|cc_base_l_forearm)/.test(n)) raw.forearmL = obj;
    if (!raw.forearmR && /(dev_forearm_r|cc_base_r_forearm)/.test(n)) raw.forearmR = obj;
    if (!raw.handL && /(dev_hand_l|cc_base_l_hand)/.test(n)) raw.handL = obj;
    if (!raw.handR && /(dev_hand_r|cc_base_r_hand)/.test(n)) raw.handR = obj;

    if (!raw.thighL && /(dev_thigh_l|cc_base_l_thigh)/.test(n)) raw.thighL = obj;
    if (!raw.thighR && /(dev_thigh_r|cc_base_r_thigh)/.test(n)) raw.thighR = obj;
    if (!raw.kneeL && /(dev_knee_l|cc_base_l_calf)/.test(n)) raw.kneeL = obj;
    if (!raw.kneeR && /(dev_knee_r|cc_base_r_calf)/.test(n)) raw.kneeR = obj;
    if (!raw.footL && /(dev_foot_l|cc_base_l_foot)/.test(n)) raw.footL = obj;
    if (!raw.footR && /(dev_foot_r|cc_base_r_foot)/.test(n)) raw.footR = obj;
  });

  cloned.updateMatrixWorld(true);
  const rig = {
    pelvis: makeRigBone(raw.pelvis, cloned),
    spines: raw.spines.map((b) => makeRigBone(b, cloned)).filter(Boolean),
    necks: raw.necks.map((b) => makeRigBone(b, cloned)).filter(Boolean),
    jaw: makeRigBone(raw.jaw, cloned),
    clavicleL: makeRigBone(raw.clavicleL, cloned),
    clavicleR: makeRigBone(raw.clavicleR, cloned),
    armL: makeRigBone(raw.armL, cloned),
    armR: makeRigBone(raw.armR, cloned),
    forearmL: makeRigBone(raw.forearmL, cloned),
    forearmR: makeRigBone(raw.forearmR, cloned),
    handL: raw.handL,
    handR: raw.handR,
    thighL: makeRigBone(raw.thighL, cloned),
    thighR: makeRigBone(raw.thighR, cloned),
    kneeL: makeRigBone(raw.kneeL, cloned),
    kneeR: makeRigBone(raw.kneeR, cloned),
    footL: makeRigBone(raw.footL, cloned),
    footR: makeRigBone(raw.footR, cloned),
  };

  // Build crisp tactical rifle (or Golden Hero Blade) mounted to the animated right hand!
  const weaponGroup = new THREE.Group();
  const gunMetal = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.34, metalness: 0.82 });
  const gunAccent = new THREE.MeshStandardMaterial({
    color: isHero ? 0x22e3ff : kind === 'ally' ? 0x38bdf8 : 0x7c4520,
    emissive: isHero ? 0x00d4ff : 0x000000,
    emissiveIntensity: isHero ? 1.6 : 0,
    roughness: 0.42,
    metalness: 0.45,
  });

  if (isHero) {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 8), gunMetal);
    hilt.rotation.x = Math.PI / 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.09, 0.95), gunMetal);
    blade.position.set(0, 0.01, 0.56);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.028, 0.92), gunAccent);
    edge.position.set(0, 0.052, 0.56);
    weaponGroup.add(hilt, blade, edge);
  } else if (kind === 'ally') {
    // Heavy Vanguard Pulse Rifle proportioned for Rhino Bot's bulky armored gauntlets (facing +Z)
    const pulseGlow = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.35,
      roughness: 0.25,
      metalness: 0.5,
    });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.145, 0.56), gunMetal);
    chassis.position.set(0, 0.01, 0.22);
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.115, 0.38), gunAccent);
    shroud.position.set(0, 0.02, 0.58);
    const barrelTop = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.52, 8), gunMetal);
    barrelTop.rotation.x = Math.PI / 2;
    barrelTop.position.set(0, 0.045, 0.72);
    const barrelBot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.44, 8), gunMetal);
    barrelBot.rotation.x = Math.PI / 2;
    barrelBot.position.set(0, -0.012, 0.68);
    const energyRailL = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.028, 0.48), pulseGlow);
    energyRailL.position.set(0.058, 0.032, 0.42);
    const energyRailR = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.028, 0.48), pulseGlow);
    energyRailR.position.set(-0.058, 0.032, 0.42);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.22, 0.11), gunMetal);
    mag.position.set(0, -0.14, 0.30);
    mag.rotation.x = 0.18;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.13, 0.30), gunMetal);
    stock.position.set(0, -0.01, -0.16);
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.065, 0.18), gunMetal);
    optic.position.set(0, 0.11, 0.18);
    weaponGroup.add(chassis, shroud, barrelTop, barrelBot, energyRailL, energyRailR, mag, stock, optic);
  } else {
    // Detailed tactical carbine facing +Z for Devgru
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.095, 0.42), gunMetal);
    receiver.position.set(0, 0, 0.14);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.42, 8), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.015, 0.52);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.17, 0.068), gunMetal);
    mag.position.set(0, -0.11, 0.24);
    mag.rotation.x = 0.2;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.088, 0.26), gunAccent);
    stock.position.set(0, -0.012, -0.16);
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.045, 0.12), gunMetal);
    optic.position.set(0, 0.072, 0.12);
    weaponGroup.add(receiver, barrel, mag, stock, optic);
  }

  return new BotRigController(kind, cloned, rig, flashMaterials, weaponGroup);
}

// =========================================================================
// SILKY-SMOOTH QUATERNION-SLERP BOT RIG ANIMATOR (Shared by Devgru & Rhino Bot!)
// =========================================================================
export class BotRigController {
  constructor(kind, modelRoot, rig, flashMaterials, weaponGroup) {
    this.kind = kind; // 'enemy' (Devgru) | 'ally' (Rhino Bot)
    this.root = new THREE.Group();
    this.animGroup = new THREE.Group();
    this.root.add(this.animGroup);
    this.animGroup.add(modelRoot);
    this.modelRoot = modelRoot;
    this.rig = rig;
    this.flashMaterials = flashMaterials;
    this.weaponMount = new THREE.Group();
    this.weaponMount.add(weaponGroup);
    this.animGroup.add(this.weaponMount);

    // Per-model pose tuning (Devgru = agile tactical A-pose; Rhino = heavy armored combat mech-rhino)
    this.armDrop = kind === 'ally' ? 0.58 : 0.92;
    this.armFwd = kind === 'ally' ? 0.52 : 0.62;
    this.elbowBend = kind === 'ally' ? 0.72 : 0.85;
    this.strideAmp = kind === 'ally' ? 0.58 : 0.68;

    // Continuous damped animation channels (ZERO sudden snaps or stiffness!)
    this.elapsed = Math.random() * 10;
    this.walkCycle = Math.random() * Math.PI * 2;
    this.visualYaw = 0;
    this.hasInit = false;
    this.smoothSpeed = 0;
    this.smoothLocalFwd = 0;
    this.smoothLocalRight = 0;
    this.smoothDirBlend = 1;
    this.smoothYawVel = 0;
    this.airBlend = 0;
    this.recoilKick = 0;
    this.deathBlend = 0;
    this.weaponPosSmooth = new THREE.Vector3();
    this.weaponPosInit = false;

    // Immediately enter natural combat stance on frame 0 (never freeze in A-pose!)
    this._applyPose(0.016, true, true);
  }

  reset(yaw) {
    this.visualYaw = yaw;
    this.hasInit = true;
    this.smoothSpeed = 0;
    this.smoothLocalFwd = 0;
    this.smoothLocalRight = 0;
    this.smoothYawVel = 0;
    this.recoilKick = 0;
    this.deathBlend = 0;
    this.weaponPosInit = false;
    this.animGroup.position.set(0, 0, 0);
    this.animGroup.rotation.set(0, 0, 0);
    this._applyPose(0.016, true, true);
  }

  triggerRecoil() {
    this.recoilKick = Math.min(1.0, this.recoilKick + 0.75);
  }

  setHitFlash(intensity) {
    for (let i = 0; i < this.flashMaterials.length; i++) {
      const m = this.flashMaterials[i];
      if (!m.emissive) continue;
      if (intensity > 0) {
        m.emissive.setHex(0xff3b3b);
        m.emissiveIntensity = intensity;
      } else {
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
    }
  }

  _applyPose(dt, onGround, instant = false) {
    const rig = this.rig;
    const boneAlpha = instant ? 1.0 : 1 - Math.exp(-15 * dt);

    const sb = THREE.MathUtils.clamp(this.smoothSpeed / 5.4, 0, 1.3);
    const ab = this.airBlend;
    const db = this.deathBlend;
    const breath = Math.sin(this.elapsed * 2.3);
    const breathSlow = Math.sin(this.elapsed * 1.15);
    const turnLag = THREE.MathUtils.clamp(this.smoothYawVel * 0.2, -0.45, 0.45);

    const pL = this.walkCycle;
    const pR = this.walkCycle + Math.PI;
    const sL = Math.sin(pL);
    const sR = Math.sin(pR);
    const kL = smoothKneeCurve(pL);
    const kR = smoothKneeCurve(pR);
    const dirScale = this.smoothDirBlend;

    // 1. LEGS (Connected thigh -> knee -> foot C-infinity stride + death buckle!)
    const live = 1 - db;
    const legSwingL = (sL * this.strideAmp * sb * dirScale + ab * 0.45) * live + db * 0.45;
    const legSwingR = (sR * this.strideAmp * sb * dirScale + ab * 0.2) * live + db * 0.25;
    const kneeBendL = (kL * 0.78 * sb + ab * 0.65) * live + db * 0.95;
    const kneeBendR = (kR * 0.78 * sb + ab * 0.4) * live + db * 0.85;
    const ankleL = (Math.sin(pL - 0.7) * 0.26 * sb + kL * 0.3 * sb) * live;
    const ankleR = (Math.sin(pR - 0.7) * 0.26 * sb + kR * 0.3 * sb) * live;

    applyCharRotSmooth(rig.thighL, legSwingL, 0, 0, boneAlpha);
    applyCharRotSmooth(rig.thighR, legSwingR, 0, 0, boneAlpha);
    applyCharRotSmooth(rig.kneeL, -kneeBendL, 0, 0, boneAlpha);
    applyCharRotSmooth(rig.kneeR, -kneeBendR, 0, 0, boneAlpha);
    applyCharRotSmooth(rig.footL, ankleL, 0, 0, boneAlpha);
    applyCharRotSmooth(rig.footR, ankleR, 0, 0, boneAlpha);

    // 2. ARMS (Model-specific kinematics: Heavy Mech Rifle Stance for Rhino Bot vs Two-Handed Carbine for Devgru!)
    applyCharRotSmooth(rig.clavicleL, breath * 0.03 * live, -sL * 0.05 * sb * live, 0.04 * breath * live, boneAlpha);
    applyCharRotSmooth(rig.clavicleR, (breath * 0.03 + this.recoilKick * 0.08) * live, sL * 0.05 * sb * live, -0.04 * breath * live, boneAlpha);

    if (this.kind === 'ally') {
      // Rhino Bot (wide heavy mech shoulders): Right arm drives Vanguard Heavy Pulse Rifle straight forward;
      // Left arm holds athletic combat guard & swings organically in counter-phase to stride!
      const armRD = -0.38 * live - 0.55 * db;
      const armRY = (1.10 + sL * 0.04 * sb) * live;
      const armRF = (0.28 + sL * 0.08 * sb * dirScale + this.recoilKick * 0.24 + breath * 0.025) * live;

      const armLD = 0.42 * live + 0.55 * db;
      const armLY = (-0.92 - sL * 0.18 * sb * dirScale) * live;
      const armLF = (0.28 - sL * 0.26 * sb * dirScale + this.recoilKick * 0.08 + breath * 0.03) * live;

      applyCharRotSmooth(rig.armR, armRF, armRY, armRD, boneAlpha);
      applyCharRotSmooth(rig.forearmR, (0.16 + this.recoilKick * 0.18) * live, 0.42 * live, 0, boneAlpha);
      applyCharRotSmooth(rig.armL, armLF, armLY, armLD, boneAlpha);
      applyCharRotSmooth(rig.forearmL, (0.22 + kL * 0.20 * sb) * live, -0.68 * live, 0, boneAlpha);
    } else {
      // Devgru (agile human tactical operator): Two-handed carbine stance with left hand snug on forend!
      const armLDrop = this.armDrop * live + 0.45 * db;
      const armRDrop = -this.armDrop * live - 0.45 * db;

      const armLFwd = (this.armFwd + 0.16 - sL * 0.12 * sb * dirScale + this.recoilKick * 0.16 + breath * 0.025) * live;
      const armLYaw = (-0.46 - sL * 0.04 * sb) * live;
      const armRFwd = (this.armFwd + 0.22 + sL * 0.10 * sb * dirScale + this.recoilKick * 0.28 + breath * 0.02) * live;
      const armRYaw = (0.22 + sL * 0.04 * sb) * live;

      applyCharRotSmooth(rig.armL, armLFwd, armLYaw, armLDrop, boneAlpha);
      applyCharRotSmooth(rig.armR, armRFwd, armRYaw, armRDrop, boneAlpha);
      applyCharRotSmooth(rig.forearmL, (this.elbowBend + 0.16 + kL * 0.10 * sb + this.recoilKick * 0.14) * live, -0.52 * live, 0, boneAlpha);
      applyCharRotSmooth(rig.forearmR, (this.elbowBend + 0.16 + this.recoilKick * 0.2) * live, 0.22 * live, 0, boneAlpha);
    }

    // 3. PELVIS, MULTI-SEGMENT SPINE & NECK/HEAD (Organic counter-twist, breathing & recoil!)
    const torsoTwist = (-sL * 0.15 * sb - turnLag * 0.22) * live;
    const totalLean = (-(0.05 + sb * 0.14) + this.recoilKick * 0.12 + breath * 0.03) * live + db * 0.35;
    const strafeBank = THREE.MathUtils.clamp(-this.smoothLocalRight * 0.016, -0.1, 0.1) * live;

    applyCharRotSmooth(rig.pelvis, 0, sL * 0.08 * sb * live, (sL * 0.045 * sb + strafeBank * 0.3) * live, boneAlpha);

    const spineCount = Math.max(1, rig.spines.length);
    for (let i = 0; i < rig.spines.length; i++) {
      const weight = (i + 1) / ((spineCount * (spineCount + 1)) / 2);
      applyCharRotSmooth(rig.spines[i], totalLean * weight, torsoTwist * weight, strafeBank * 0.6 * weight, boneAlpha);
    }

    const headYaw = (-torsoTwist * 0.55 + turnLag * 0.35 + (1 - Math.min(1, sb)) * breathSlow * 0.12) * live;
    const headPitch = (-totalLean * 0.45 + breath * 0.03) * live - db * 0.25;
    const neckCount = Math.max(1, rig.necks.length);
    for (let i = 0; i < rig.necks.length; i++) {
      const share = 1 / neckCount;
      applyCharRotSmooth(rig.necks[i], headPitch * share, headYaw * share, 0, boneAlpha);
    }

    if (rig.jaw) {
      applyCharRotSmooth(rig.jaw, -(0.03 + (0.5 + 0.5 * breath) * 0.05 + this.recoilKick * 0.22) * live, 0, 0, boneAlpha);
    }

    // 4. ANIMATED TACTICAL RIFLE TRACKING RIGHT HAND (+Z forward!)
    if (rig.handR) {
      this.root.updateMatrixWorld(true);
      rig.handR.getWorldPosition(_handWorldPos);
      this.animGroup.worldToLocal(_handWorldPos);
      if (this.kind === 'ally') {
        _handWorldPos.x -= 0.02;
        _handWorldPos.y += 0.05;
        _handWorldPos.z += 0.20 - this.recoilKick * 0.10;
      } else {
        _handWorldPos.y += 0.03;
        _handWorldPos.z += 0.10 - this.recoilKick * 0.09;
      }
    } else {
      _handWorldPos.set(this.kind === 'ally' ? -0.40 : -0.24, 1.24, 0.42 - this.recoilKick * 0.09);
    }

    if (!this.weaponPosInit || instant) {
      this.weaponPosSmooth.copy(_handWorldPos);
      this.weaponPosInit = true;
    } else {
      this.weaponPosSmooth.lerp(_handWorldPos, 1 - Math.exp(-20 * dt));
    }
    this.weaponMount.position.copy(this.weaponPosSmooth);
    this.weaponMount.rotation.set(
      -this.recoilKick * 0.22,
      (this.kind === 'ally' ? 0.04 : 0.12) - torsoTwist * 0.30,
      strafeBank * 0.4
    );
  }

  update(dt, yaw, vel, onGround, alive) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.elapsed += safeDt;

    if (!this.hasInit) {
      this.reset(yaw);
    }

    if (!alive) {
      this.deathBlend = damp(this.deathBlend, 1, 8, safeDt);
      this.smoothSpeed = damp(this.smoothSpeed, 0, 10, safeDt);
      this._applyPose(safeDt, true, false);
      this.animGroup.rotation.x = damp(this.animGroup.rotation.x, -Math.PI * 0.48, 7, safeDt);
      this.animGroup.position.y = damp(this.animGroup.position.y, 0.16, 7, safeDt);
      return;
    }

    this.deathBlend = damp(this.deathBlend, 0, 14, safeDt);

    // Smooth visual yaw turn & turn-rate inertia
    const yawDiff = wrapAngleDelta(yaw - this.visualYaw);
    this.smoothYawVel = damp(this.smoothYawVel, THREE.MathUtils.clamp(yawDiff / safeDt, -7, 7), 9, safeDt);
    this.visualYaw += yawDiff * (1 - Math.exp(-14 * safeDt));

    // Local velocity in +Z-forward bot frame
    const horizSpeed = Math.hypot(vel.x, vel.z);
    const fwdX = Math.sin(this.visualYaw);
    const fwdZ = Math.cos(this.visualYaw);
    const rightX = -Math.cos(this.visualYaw);
    const rightZ = Math.sin(this.visualYaw);
    const rawFwd = vel.x * fwdX + vel.z * fwdZ;
    const rawRight = vel.x * rightX + vel.z * rightZ;

    this.smoothSpeed = damp(this.smoothSpeed, onGround ? horizSpeed : horizSpeed * 0.25, 10, safeDt);
    this.smoothLocalFwd = damp(this.smoothLocalFwd, rawFwd, 10, safeDt);
    this.smoothLocalRight = damp(this.smoothLocalRight, rawRight, 10, safeDt);
    this.smoothDirBlend = damp(this.smoothDirBlend, rawFwd < -0.5 ? -0.85 : 1.0, 8, safeDt);
    this.airBlend = damp(this.airBlend, onGround ? 0 : 1, 11, safeDt);
    this.recoilKick = damp(this.recoilKick, 0, 12, safeDt);

    this.walkCycle += safeDt * (1.8 + this.smoothSpeed * 1.35);

    this._applyPose(safeDt, onGround, false);

    const sb = THREE.MathUtils.clamp(this.smoothSpeed / 5.4, 0, 1.3);
    const smoothBounce = 0.5 * (1 - Math.cos(this.walkCycle * 2));
    const targetY = smoothBounce * 0.065 * sb + Math.sin(this.elapsed * 2.3) * 0.01 * (1 - Math.min(1, sb));
    const targetLeanX = THREE.MathUtils.clamp(this.smoothLocalFwd * 0.012, -0.06, 0.07);
    const targetBankZ = THREE.MathUtils.clamp(this.smoothLocalRight * 0.014, -0.08, 0.08);

    this.animGroup.position.y = damp(this.animGroup.position.y, targetY, 16, safeDt);
    this.animGroup.rotation.x = damp(this.animGroup.rotation.x, targetLeanX, 12, safeDt);
    this.animGroup.rotation.z = damp(this.animGroup.rotation.z, targetBankZ, 12, safeDt);
  }

  dispose() {
    // Dispose ONLY per-bot cloned material wrappers & procedural weapon meshes (keep shared GLB geometries & textures cached!)
    for (let i = 0; i < this.flashMaterials.length; i++) {
      this.flashMaterials[i].dispose();
    }
    this.flashMaterials.length = 0;
    this.weaponMount.traverse((obj) => {
      if (obj.isMesh) {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      }
    });
  }
}

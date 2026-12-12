import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CollisionWorld } from './collision.js';
import {
  getConcreteFloorMaterial,
  getWallMaterial,
  getCrateMaterial,
  getContainerMaterial,
  getDesertFloorMaterial,
  getDesertWallMaterial,
  getBioFloorMaterial,
  getBioWallMaterial,
  getRampMaterial,
  createSkyDome,
} from './textures.js';

export const MAP_CONFIGS = {
  industrial: {
    id: 'industrial',
    displayName: 'KHU CÔNG NGHIỆP',
    halfW: 62,
    halfD: 53,
    skyColor: 0x9ac3e4,
    fogColor: 0x98bddb,
    fogNear: 50,
    fogFar: 185,
    isGLB: true,
    glbUrl: '/models/low_poly_industrial_zone.glb',
    glbOffset: [-13, -0.84, 9],
  },
  warehouse: {
    id: 'warehouse',
    displayName: 'KHO HÀNG CŨ',
    halfW: 30,
    halfD: 38,
    skyColor: 0x89b4d8,
    fogColor: 0x7da4c4,
    fogNear: 32,
    fogFar: 95,
  },
  biolab: {
    id: 'biolab',
    displayName: 'PHÒNG THÍ NGHIỆM X',
    halfW: 30,
    halfD: 34,
    skyColor: 0x0e1924,
    fogColor: 0x10202e,
    fogNear: 24,
    fogFar: 82,
  },
  desert: {
    id: 'desert',
    displayName: 'BÃO SA MẠC',
    halfW: 34,
    halfD: 40,
    skyColor: 0xe6c896,
    fogColor: 0xdfbe8a,
    fogNear: 36,
    fogFar: 105,
  },
};

// Cache loaded GLB maps & prebuilt spatial collision grids so switching maps / rematches are instant!
const glbMapCache = new Map();
const gltfLoader = new GLTFLoader();
gltfLoader.setMeshoptDecoder(MeshoptDecoder);

function loadAndCacheGLB(config) {
  if (glbMapCache.has(config.glbUrl)) {
    return glbMapCache.get(config.glbUrl);
  }

  const promise = new Promise((resolve, reject) => {
    gltfLoader.load(
      config.glbUrl,
      (gltf) => {
        const root = gltf.scene;
        const [ox, oy, oz] = config.glbOffset || [0, 0, 0];
        root.position.set(ox, oy, oz);
        root.updateMatrixWorld(true);

        const collisionTemplate = new CollisionWorld(3.0);
        const radarGrid = new Map();
        const RADAR_CELL = 2.6;

        root.traverse((obj) => {
          if (!obj.isMesh) return;
          obj.userData.isCachedGLB = true;

          const matName = (obj.material && obj.material.name) || obj.name || '';
          const isFoliage = /kust|branches|leaf|leaves|foliage|grass/i.test(matName);
          const isGlass = /glass/i.test(matName);

          obj.castShadow = !isGlass;
          obj.receiveShadow = true;

          if (obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (isFoliage) {
                m.alphaTest = 0.42;
                m.side = THREE.DoubleSide;
              }
              if (m.roughness !== undefined && m.roughness < 0.2 && !isGlass) {
                m.roughness = 0.55;
              }
            }
          }

          if (!isFoliage) {
            const isWood = /wood|crate|box|plank|pallet|board/i.test(matName);
            const isMetal = /metal|steel|iron|cont|pipe|tank|roof|gate|fence/i.test(matName);
            const surfaceType = isWood ? 'wood' : isMetal ? 'metal' : 'concrete';
            obj.userData.isMapSolid = true;
            obj.userData.wallbang = isWood;
            collisionTemplate.addMeshTriangles(obj, { minYCutoff: -3.0, wallbang: isWood, surfaceType });
          }
        });

        // Build clean radar rects from wall/building triangles at player-to-roof height
        for (let i = 0; i < collisionTemplate.tris.length; i++) {
          const tri = collisionTemplate.tris[i];
          if (tri.maxY < 0.8 || tri.minY > 4.5) continue;
          if (Math.abs(tri.ny) > 0.78) continue; // Ignore flat ground & flat roofs
          const cx = (tri.ax + tri.bx + tri.cx) / 3;
          const cz = (tri.az + tri.bz + tri.cz) / 3;
          if (Math.abs(cx) > config.halfW || Math.abs(cz) > config.halfD) continue;
          const gx = Math.floor(cx / RADAR_CELL);
          const gz = Math.floor(cz / RADAR_CELL);
          const key = `${gx},${gz}`;
          if (!radarGrid.has(key)) {
            radarGrid.set(key, {
              x: gx * RADAR_CELL,
              z: gz * RADAR_CELL,
              w: RADAR_CELL,
              d: RADAR_CELL,
              color: tri.maxY > 5.0 ? '#74879c' : '#58697c',
            });
          }
        }

        const radarRects = Array.from(radarGrid.values());
        resolve({ root, collisionTemplate, radarRects });
      },
      undefined,
      (err) => {
        glbMapCache.delete(config.glbUrl);
        reject(err);
      }
    );
  });

  glbMapCache.set(config.glbUrl, promise);
  return promise;
}

export class MapWorld {
  constructor(scene, mapId = 'industrial', onReady = null, weather = 'auto') {
    this.scene = scene;
    this.weather = weather || 'auto';
    this.config = MAP_CONFIGS[mapId] || MAP_CONFIGS.industrial;
    this.group = new THREE.Group();
    this.collision = new CollisionWorld(3.0);
    this.colliders = []; // Legacy AABB list (synced with collision.boxes)
    this.solidMeshes = [];
    this.radarRects = [];
    this.blueSpawns = [];
    this.redSpawns = [];
    this.ffaSpawns = [];
    this.supplyPoints = [];
    this.waypoints = [];
    this.zombieHoldSpots = [];
    this.barrelSpawns = [];
    this.bombSites = {};
    this.bombSiteGroup = new THREE.Group();
    this.bombSiteGroup.visible = false;
    this.group.add(this.bombSiteGroup);
    this.animatedProps = [];
    this.disposed = false;
    this.isReady = false;
    this._skyEnvTexture = null;
    this._glbAttached = null;

    this.bounds = {
      halfW: this.config.halfW,
      halfD: this.config.halfD,
      minY: this.config.isGLB ? -0.6 : 0,
    };

    this.ready = this._build().then(() => {
      if (!this.disposed) {
        this.isReady = true;
        if (onReady) onReady(this);
      }
      return this;
    });

    this.scene.add(this.group);
  }

  dispose() {
    this.disposed = true;
    // Detach cached GLB before disposing procedural children so cache stays intact!
    if (this._glbAttached && this._glbAttached.parent === this.group) {
      this.group.remove(this._glbAttached);
      this._glbAttached = null;
    }

    this.scene.remove(this.group);
    this.group.traverse((obj) => {
      if (obj.userData && obj.userData.isCachedGLB) return;
      if (obj.isMesh || obj.isPoints) {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      }
    });

    if (this._skyEnvTexture) {
      if (this.scene.environment === this._skyEnvTexture) {
        this.scene.environment = null;
      }
      this._skyEnvTexture.dispose();
      this._skyEnvTexture = null;
    }

    this.collision.clear();
    this.colliders = [];
    this.solidMeshes = [];
  }

  addBox(x, y, z, w, h, d, material, options = {}) {
    let mesh = null;
    if (options.visible !== false) {
      const geo = new THREE.BoxGeometry(w, h, d);
      mesh = new THREE.Mesh(geo, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = options.castShadow !== false;
      mesh.receiveShadow = options.receiveShadow !== false;
      mesh.userData.isMapSolid = true;
      mesh.userData.wallbang = !!options.wallbang;
      this.group.add(mesh);
    }

    if (options.collide !== false) {
      const surfaceType = options.surfaceType || (options.wallbang ? 'wood' : (material && material.metalness >= 0.45 ? 'metal' : 'concrete'));
      const box = this.collision.addBox(
        x - w / 2,
        x + w / 2,
        y - h / 2,
        y + h / 2,
        z - d / 2,
        z + d / 2,
        !!options.wallbang,
        surfaceType
      );
      this.colliders.push(box);
      if (mesh) this.solidMeshes.push(mesh);
    }

    if (options.radar !== false && h >= 1.0 && !options.isFloor && options.visible !== false) {
      this.radarRects.push({
        x: x - w / 2,
        z: z - d / 2,
        w,
        d,
        color: options.radarColor || '#68798d',
      });
    }
    return mesh;
  }

  // Build smooth stepped ramp from (x, yBottom, zStart) up to (x, yTop, zEnd) along X or Z
  addStairs(cx, yBottom, cz, width, height, length, dir, material) {
    const steps = Math.max(4, Math.ceil(height / 0.34));
    const stepH = height / steps;
    const stepLen = length / steps;

    for (let i = 0; i < steps; i++) {
      const h = (i + 1) * stepH;
      const y = yBottom + h / 2;
      if (dir === '+z' || dir === '-z') {
        const sign = dir === '+z' ? 1 : -1;
        const z = cz - sign * (length / 2) + sign * (i + 0.5) * stepLen;
        this.addBox(cx, y, z, width, h, stepLen + 0.04, material, { radar: i === 0, radarColor: '#98a6b8' });
      } else {
        const sign = dir === '+x' ? 1 : -1;
        const x = cx - sign * (length / 2) + sign * (i + 0.5) * stepLen;
        this.addBox(x, y, cz, stepLen + 0.04, h, width, material, { radar: i === 0, radarColor: '#98a6b8' });
      }
    }
  }

  _setupLighting(isNight = false, isLargeMap = false) {
    const w = this.weather || 'auto';
    const effNight = w === 'night_rain' ? true : w === 'day' || w === 'sunset' ? false : isNight;
    const effSunset = w === 'sunset';
    const bgCol = effNight ? 0x0b1526 : effSunset ? 0xc87d4b : this.config.skyColor;
    const fogCol = effNight ? 0x0e1c30 : effSunset ? 0xb56d42 : this.config.fogColor;
    this.scene.background = new THREE.Color(bgCol);
    const fogDensity = effNight ? 0.0155 : effSunset ? 0.0085 : isLargeMap ? 0.0036 : 0.0075;
    this.scene.fog = new THREE.FogExp2(fogCol, fogDensity);

    // Realistic Sky Dome & IBL Environment reflections
    const { mesh: skyMesh, envTexture } = createSkyDome(this.config.id, w);
    this.group.add(skyMesh);
    this.scene.environment = envTexture;
    this._skyEnvTexture = envTexture;

    const hemi = new THREE.HemisphereLight(
      effNight ? 0x62b4e8 : effSunset ? 0xffc694 : 0xe4f1ff,
      effNight ? 0x101c2a : effSunset ? 0x5c3822 : 0x6f614e,
      effNight ? 0.62 : effSunset ? 0.85 : isLargeMap ? 0.95 : 0.85
    );
    this.group.add(hemi);

    const sun = new THREE.DirectionalLight(
      effNight ? 0x8ad8ff : effSunset ? 0xffa652 : 0xfff2dc,
      effNight ? 1.05 : effSunset ? 1.75 : 1.85
    );
    sun.position.set(isLargeMap ? 54 : 32, effSunset ? 28 : isLargeMap ? 78 : 52, isLargeMap ? 42 : 24);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = isLargeMap ? 220 : 140;
    const d = isLargeMap ? 78 : 52;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
    this.group.add(sun);

    // Subtle cool/neon back-rim fill light for realistic depth on characters & containers
    const rim = new THREE.DirectionalLight(effNight ? 0x22e3ff : effSunset ? 0x8b5cf6 : 0x9cc4ee, effNight ? 0.68 : 0.48);
    rim.position.set(-40, 24, -44);
    this.group.add(rim);

    // Rain particle curtain in Night Rain mode, or atmospheric dust otherwise!
    if (w === 'night_rain') {
      const rCount = 900;
      const rPos = new Float32Array(rCount * 3);
      for (let i = 0; i < rCount; i++) {
        rPos[i * 3] = (Math.random() - 0.5) * this.config.halfW * 1.9;
        rPos[i * 3 + 1] = Math.random() * 22;
        rPos[i * 3 + 2] = (Math.random() - 0.5) * this.config.halfD * 1.9;
      }
      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
      const rCanvas = document.createElement('canvas');
      rCanvas.width = 8;
      rCanvas.height = 48;
      const rCtx = rCanvas.getContext('2d');
      const rGrad = rCtx.createLinearGradient(0, 0, 0, 48);
      rGrad.addColorStop(0, 'rgba(186,230,253,0)');
      rGrad.addColorStop(0.45, 'rgba(186,230,253,0.85)');
      rGrad.addColorStop(1, 'rgba(224,242,254,0)');
      rCtx.fillStyle = rGrad;
      rCtx.fillRect(3, 0, 2, 48);
      const rainTex = new THREE.CanvasTexture(rCanvas);
      const rMat = new THREE.PointsMaterial({
        color: 0xcbeeff,
        map: rainTex,
        size: 0.62,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      });
      const rain = new THREE.Points(rGeo, rMat);
      this.group.add(rain);
      this.animatedProps.push({ mesh: rain, type: 'rain' });
    } else {
      const pCount = isLargeMap ? 180 : 140;
      const positions = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        positions[i * 3] = (Math.random() - 0.5) * this.config.halfW * 1.8;
        positions[i * 3 + 1] = 0.6 + Math.random() * 10.5;
        positions[i * 3 + 2] = (Math.random() - 0.5) * this.config.halfD * 1.8;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const pMat = new THREE.PointsMaterial({
        color: effNight ? 0x44ffaa : effSunset ? 0xffcf88 : this.config.id === 'desert' ? 0xffe4b5 : 0xffffff,
        size: effNight ? 0.12 : 0.09,
        transparent: true,
        opacity: effNight ? 0.45 : 0.25,
        depthWrite: false,
      });
      const dust = new THREE.Points(pGeo, pMat);
      this.group.add(dust);
      this.animatedProps.push({ mesh: dust, type: 'dust' });
    }
  }

  _buildBoundaryWalls(hw, hd, wallHeight, wallMat, visible = true) {
    const t = 1.6;
    const opts = { radar: false, visible };
    this.addBox(0, wallHeight / 2, -hd - t / 2, hw * 2 + t * 2, wallHeight, t, wallMat, opts);
    this.addBox(0, wallHeight / 2, hd + t / 2, hw * 2 + t * 2, wallHeight, t, wallMat, opts);
    this.addBox(-hw - t / 2, wallHeight / 2, 0, t, wallHeight, hd * 2, wallMat, opts);
    this.addBox(hw + t / 2, wallHeight / 2, 0, t, wallHeight, hd * 2, wallMat, opts);
  }

  async _build() {
    if (this.config.id === 'industrial') {
      await this._buildIndustrialZone();
    } else if (this.config.id === 'biolab') {
      this._buildBioLab();
    } else if (this.config.id === 'desert') {
      this._buildDesertStorm();
    } else {
      this._buildWarehouse();
    }
  }

  // =========================================================================
  // MAP 0: KHU CÔNG NGHIỆP (3D GLB INDUSTRIAL ZONE WITH FULL MESH COLLISION)
  // =========================================================================
  async _buildIndustrialZone() {
    this._setupLighting(false, true);
    const { halfW: hw, halfD: hd } = this.config;

    // Invisible perimeter walls around fenced compound so nobody can escape out-of-bounds
    this._buildBoundaryWalls(hw, hd, 16, null, false);

    // Verified clear spawn points, supply drops & AI patrol waypoints inside the compound
    this.blueSpawns = [
      new THREE.Vector3(-36, 0, -44),
      new THREE.Vector3(-36, 0, -32),
      new THREE.Vector3(-36, 0, -16),
      new THREE.Vector3(-28, 0, -34),
      new THREE.Vector3(-12, 0, -24),
      new THREE.Vector3(0, 0, -24),
    ];
    this.redSpawns = [
      new THREE.Vector3(28, 0, 32),
      new THREE.Vector3(12, 0, 32),
      new THREE.Vector3(40, 0, 32),
      new THREE.Vector3(24, 0, 24),
      new THREE.Vector3(44, 0, 24),
      new THREE.Vector3(8, 0, 24),
    ];
    this.ffaSpawns = [
      new THREE.Vector3(-36, 0, -44),
      new THREE.Vector3(-36, 0, -16),
      new THREE.Vector3(36, 0, -32),
      new THREE.Vector3(44, 0, -12),
      new THREE.Vector3(44, 0, 16),
      new THREE.Vector3(28, 0, 32),
      new THREE.Vector3(-20, 0, 32),
      new THREE.Vector3(-24, 0, 12),
      new THREE.Vector3(8, 0, 12),
      new THREE.Vector3(12, 0, -24),
    ];
    this.supplyPoints = [
      new THREE.Vector3(0, 0, -24),
      new THREE.Vector3(-24, 0, 16),
      new THREE.Vector3(24, 0, 16),
      new THREE.Vector3(44, 0, 0),
      new THREE.Vector3(-36, 0, -24),
      new THREE.Vector3(8, 0, 24),
    ];
    this.waypoints = [
      new THREE.Vector3(-36, 0, -44),
      new THREE.Vector3(-36, 0, -32),
      new THREE.Vector3(-36, 0, -16),
      new THREE.Vector3(-36, 0, 0),
      new THREE.Vector3(-24, 0, 12),
      new THREE.Vector3(-24, 0, 24),
      new THREE.Vector3(-20, 0, 32),
      new THREE.Vector3(-8, 0, 24),
      new THREE.Vector3(8, 0, 12),
      new THREE.Vector3(8, 0, 24),
      new THREE.Vector3(12, 0, 32),
      new THREE.Vector3(24, 0, 12),
      new THREE.Vector3(24, 0, 24),
      new THREE.Vector3(28, 0, 32),
      new THREE.Vector3(40, 0, 32),
      new THREE.Vector3(44, 0, 16),
      new THREE.Vector3(44, 0, 0),
      new THREE.Vector3(44, 0, -12),
      new THREE.Vector3(36, 0, -16),
      new THREE.Vector3(36, 0, -32),
      new THREE.Vector3(24, 0, -24),
      new THREE.Vector3(12, 0, -24),
      new THREE.Vector3(0, 0, -24),
      new THREE.Vector3(-12, 0, -24),
    ];

    try {
      const cached = await loadAndCacheGLB(this.config);
      if (this.disposed) return;

      // Re-attach the cached 3D model cleanly to this map's group
      if (cached.root.parent) cached.root.parent.remove(cached.root);
      this.group.add(cached.root);
      this._glbAttached = cached.root;

      // Share prebuilt spatial triangle collision grid (O(1) instant setup!)
      this.collision.copyTrianglesFrom(cached.collisionTemplate);
      this.radarRects = cached.radarRects;

      // Snap spawns, supply points & waypoints to exact ground mesh height
      const snapList = (list) => {
        for (let i = 0; i < list.length; i++) {
          list[i] = this.findSafePosition(list[i], 0.45, 1.75);
        }
      };
      snapList(this.blueSpawns);
      snapList(this.redSpawns);
      snapList(this.ffaSpawns);
      snapList(this.supplyPoints);
      snapList(this.waypoints);
      this.bombSites = {
        A: { label: 'A', pos: this.findSafePosition(new THREE.Vector3(-12, 0, -18), 0.5, 1.8), radius: 5.5 },
        B: { label: 'B', pos: this.findSafePosition(new THREE.Vector3(24, 0, -18), 0.5, 1.8), radius: 5.5 },
      };
      this.zombieHoldSpots = [
        this.findSafePosition(new THREE.Vector3(-12, 0, -24), 0.45, 1.75),
        this.findSafePosition(new THREE.Vector3(24, 0, -24), 0.45, 1.75),
        this.findSafePosition(new THREE.Vector3(44, 0, 0), 0.45, 1.75),
      ];
      this.barrelSpawns = [
        this.findSafePosition(new THREE.Vector3(-6, 0, -6), 0.5, 1.4),
        this.findSafePosition(new THREE.Vector3(10, 0, 8), 0.5, 1.4),
        this.findSafePosition(new THREE.Vector3(24, 0, -10), 0.5, 1.4),
        this.findSafePosition(new THREE.Vector3(-16, 0, 14), 0.5, 1.4),
        this.findSafePosition(new THREE.Vector3(36, 0, 4), 0.5, 1.4),
      ];
      this._buildBombSiteMarkers();
    } catch (err) {
      console.error('Failed to load industrial GLB map, falling back to ground plane:', err);
      const floorMat = getConcreteFloorMaterial(24, 24);
      this.addBox(0, -0.5, 0, hw * 2 + 2, 1, hd * 2 + 2, floorMat, { isFloor: true, castShadow: false });
      this.bombSites = {
        A: { label: 'A', pos: new THREE.Vector3(-12, 0, -18), radius: 5.5 },
        B: { label: 'B', pos: new THREE.Vector3(24, 0, -18), radius: 5.5 },
      };
      this.zombieHoldSpots = [new THREE.Vector3(0, 0, -20)];
      this._buildBombSiteMarkers();
    }
  }

  // =========================================================================
  // MAP 1: KHO HÀNG CŨ (WAREHOUSE) - Classic Symmetrical Truy Kich TDM Arena
  // =========================================================================
  _buildWarehouse() {
    this._setupLighting(false);
    const { halfW: hw, halfD: hd } = this.config;

    const floorMat = getConcreteFloorMaterial(15, 19);
    const wallMat = getWallMaterial('#5d6875', '#2a333d', 8, 1);
    const redContMat = getContainerMaterial('#b93a32', '#7e221b');
    const blueContMat = getContainerMaterial('#2c629e', '#1a3f68');
    const oliveContMat = getContainerMaterial('#4e6b48', '#33482f');
    const crateMat = getCrateMaterial();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x454f5d, roughness: 0.42, metalness: 0.55 });
    const rampMat = getRampMaterial();

    // Ground
    this.addBox(0, -0.5, 0, hw * 2 + 2, 1, hd * 2 + 2, floorMat, { isFloor: true, castShadow: false });
    this._buildBoundaryWalls(hw, hd, 9, wallMat);

    // Team Base Sniper Balconies (North = Blue/Vanguard, South = Red/Phantom)
    const buildBase = (sign, teamMat) => {
      const zBase = sign * 29;
      this.addBox(0, 1.3, zBase, 16, 2.6, 5.5, steelMat, { radarColor: sign < 0 ? '#2b6cb0' : '#c53030' });
      this.addBox(-4.5, 3.15, zBase - sign * 2.5, 4.5, 1.1, 0.5, teamMat);
      this.addBox(4.5, 3.15, zBase - sign * 2.5, 4.5, 1.1, 0.5, teamMat);
      this.addStairs(-10.5, 0, zBase, 3.2, 2.6, 5.2, '+x', rampMat);
      this.addStairs(10.5, 0, zBase, 3.2, 2.6, 5.2, '-x', rampMat);
      this.addBox(-11, 1.5, sign * 20.5, 7, 3.0, 1.4, wallMat);
      this.addBox(11, 1.5, sign * 20.5, 7, 3.0, 1.4, wallMat);
      this.addBox(0, 5.5, sign * (hd - 0.3), 18, 1.2, 0.4, teamMat, { collide: false, radar: false });
    };
    buildBase(-1, blueContMat);
    buildBase(1, redContMat);

    // Center Shipping Containers
    this.addBox(0, 1.65, 0, 4.4, 3.3, 12.5, oliveContMat, { radarColor: '#56784f' });
    this.addBox(-11.5, 1.65, -7.5, 4.2, 3.3, 9.5, blueContMat, { radarColor: '#2f6aa8' });
    this.addBox(11.5, 1.65, 7.5, 4.2, 3.3, 9.5, redContMat, { radarColor: '#b93a32' });
    this.addBox(12, 1.65, -8.5, 9.5, 3.3, 4.2, redContMat, { radarColor: '#b93a32' });
    this.addBox(-12, 1.65, 8.5, 9.5, 3.3, 4.2, blueContMat, { radarColor: '#2f6aa8' });

    // Side corridor cover walls
    this.addBox(-22.5, 2.0, 0, 2.2, 4.0, 14, wallMat);
    this.addBox(22.5, 2.0, 0, 2.2, 4.0, 14, wallMat);

    // Wooden crate clusters (Jumpable & Wallbangable!)
    const crates = [
      [-4.2, 0.85, -13, 1.7, 1.7, 1.7],
      [-5.9, 0.55, -13, 1.1, 1.1, 1.1],
      [4.2, 0.85, 13, 1.7, 1.7, 1.7],
      [5.9, 0.55, 13, 1.1, 1.1, 1.1],
      [4.5, 0.85, -3.5, 1.8, 1.7, 1.8],
      [-4.5, 0.85, 3.5, 1.8, 1.7, 1.8],
      [-18, 0.85, -14, 2.2, 1.7, 2.2],
      [18, 0.85, 14, 2.2, 1.7, 2.2],
      [-18, 0.85, 14, 2.0, 1.7, 2.0],
      [18, 0.85, -14, 2.0, 1.7, 2.0],
      [0, 0.55, -7.2, 1.8, 1.1, 1.6],
      [0, 1.1, -8.7, 1.8, 2.2, 1.4],
      [0, 0.55, 7.2, 1.8, 1.1, 1.6],
      [0, 1.1, 8.7, 1.8, 2.2, 1.4],
    ];
    for (const [x, y, z, w, h, d] of crates) {
      this.addBox(x, y, z, w, h, d, crateMat, { wallbang: true, radarColor: '#a67b4d' });
    }

    for (let z = -28; z <= 28; z += 14) {
      this.addBox(0, 8.8, z, hw * 2, 0.6, 0.8, steelMat, { collide: false, radar: false, castShadow: false });
    }

    this.blueSpawns = [
      new THREE.Vector3(-8, 0, -34),
      new THREE.Vector3(0, 0, -34.5),
      new THREE.Vector3(8, 0, -34),
      new THREE.Vector3(-18, 0, -31),
      new THREE.Vector3(18, 0, -31),
      new THREE.Vector3(-4, 2.6, -29),
    ];
    this.redSpawns = [
      new THREE.Vector3(-8, 0, 34),
      new THREE.Vector3(0, 0, 34.5),
      new THREE.Vector3(8, 0, 34),
      new THREE.Vector3(-18, 0, 31),
      new THREE.Vector3(18, 0, 31),
      new THREE.Vector3(4, 2.6, 29),
    ];
    this.ffaSpawns = [
      ...this.blueSpawns.slice(0, 3),
      ...this.redSpawns.slice(0, 3),
      new THREE.Vector3(-26, 0, 0),
      new THREE.Vector3(26, 0, 0),
      new THREE.Vector3(-25, 0, -19),
      new THREE.Vector3(25, 0, 19),
    ];
    this.supplyPoints = [
      new THREE.Vector3(0, 3.3, 0),
      new THREE.Vector3(-25, 0, 0),
      new THREE.Vector3(25, 0, 0),
      new THREE.Vector3(0, 0, -16),
      new THREE.Vector3(0, 0, 16),
    ];
    this.waypoints = [
      new THREE.Vector3(-26, 0, -24),
      new THREE.Vector3(26, 0, -24),
      new THREE.Vector3(-26, 0, 0),
      new THREE.Vector3(26, 0, 0),
      new THREE.Vector3(-26, 0, 24),
      new THREE.Vector3(26, 0, 24),
      new THREE.Vector3(-6, 0, -17),
      new THREE.Vector3(6, 0, -17),
      new THREE.Vector3(-6, 0, 17),
      new THREE.Vector3(6, 0, 17),
      new THREE.Vector3(-6, 0, 0),
      new THREE.Vector3(6, 0, 0),
      new THREE.Vector3(-16, 0, 0),
      new THREE.Vector3(16, 0, 0),
      new THREE.Vector3(0, 0, -24),
      new THREE.Vector3(0, 0, 24),
    ];
    this.bombSites = {
      A: { label: 'A', pos: new THREE.Vector3(-19, 0, -19), radius: 5.0 },
      B: { label: 'B', pos: new THREE.Vector3(19, 0, -19), radius: 5.0 },
    };
    this.zombieHoldSpots = [
      new THREE.Vector3(-3, 2.6, -29),
      new THREE.Vector3(3, 2.6, -29),
      new THREE.Vector3(-3, 2.6, 29),
      new THREE.Vector3(3, 2.6, 29),
    ];
    this.barrelSpawns = [
      new THREE.Vector3(-5.8, 0, -11.2),
      new THREE.Vector3(5.8, 0, 11.2),
      new THREE.Vector3(-16, 0, -2),
      new THREE.Vector3(16, 0, 2),
      new THREE.Vector3(-4.5, 0, 5.5),
      new THREE.Vector3(4.5, 0, -5.5),
    ];
    this._buildBombSiteMarkers();
  }

  // =========================================================================
  // MAP 2: PHÒNG THÍ NGHIỆM X (BIO-LAB) - Iconic Zombie Defense Arena
  // =========================================================================
  _buildBioLab() {
    this._setupLighting(true);
    const { halfW: hw, halfD: hd } = this.config;

    const floorMat = getBioFloorMaterial(14, 16);
    const wallMat = getBioWallMaterial(7, 1);
    const platformMat = new THREE.MeshStandardMaterial({ color: 0x334455, roughness: 0.45, metalness: 0.58 });
    const crateMat = getCrateMaterial();
    const rampMat = getRampMaterial();
    const bioGlowMat = new THREE.MeshStandardMaterial({
      color: 0x10e890,
      emissive: 0x0bd980,
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.72,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x79d2f2,
      transparent: true,
      opacity: 0.3,
      roughness: 0.15,
      metalness: 0.6,
    });

    this.addBox(0, -0.5, 0, hw * 2 + 2, 1, hd * 2 + 2, floorMat, { isFloor: true, castShadow: false });
    this._buildBoundaryWalls(hw, hd, 10, wallMat);

    const coreGeo = new THREE.CylinderGeometry(2.2, 2.2, 6.2, 16);
    const coreMesh = new THREE.Mesh(coreGeo, bioGlowMat);
    coreMesh.position.set(0, 3.1, 0);
    this.group.add(coreMesh);
    this.animatedProps.push({ mesh: coreMesh, type: 'pulse' });

    const bioLight = new THREE.PointLight(0x14ff99, 2.2, 26);
    bioLight.position.set(0, 4.5, 0);
    this.group.add(bioLight);

    this.addBox(0, 0.4, 0, 5.4, 0.8, 5.4, platformMat, { radarColor: '#16c982' });
    this.addBox(0, 3.1, 0, 4.6, 5.4, 4.6, glassMat, { radar: false });

    this.addBox(0, 1.5, -21, 14, 3.0, 6.5, platformMat, { radarColor: '#3a7ca5' });
    this.addStairs(-9.5, 0, -21, 2.6, 3.0, 5.8, '+x', rampMat);
    this.addBox(-4, 3.55, -17.9, 4.5, 1.1, 0.4, platformMat);
    this.addBox(4, 3.55, -17.9, 4.5, 1.1, 0.4, platformMat);

    this.addBox(0, 1.5, 21, 14, 3.0, 6.5, platformMat, { radarColor: '#3a7ca5' });
    this.addStairs(9.5, 0, 21, 2.6, 3.0, 5.8, '-x', rampMat);
    this.addBox(-4, 3.55, 17.9, 4.5, 1.1, 0.4, platformMat);
    this.addBox(4, 3.55, 17.9, 4.5, 1.1, 0.4, platformMat);

    this.addBox(-22, 1.4, 0, 6.5, 2.8, 16, platformMat, { radarColor: '#486075' });
    this.addStairs(-22, 0, -11, 2.6, 2.8, 6.0, '+z', rampMat);
    this.addBox(22, 1.4, 0, 6.5, 2.8, 16, platformMat, { radarColor: '#486075' });
    this.addStairs(22, 0, 11, 2.6, 2.8, 6.0, '-z', rampMat);

    const pillars = [
      [-10, 2.2, -9, 2.4, 4.4, 2.4],
      [10, 2.2, -9, 2.4, 4.4, 2.4],
      [-10, 2.2, 9, 2.4, 4.4, 2.4],
      [10, 2.2, 9, 2.4, 4.4, 2.4],
    ];
    for (const [x, y, z, w, h, d] of pillars) {
      this.addBox(x, y, z, w, h, d, wallMat, { radarColor: '#52657a' });
    }

    const crates = [
      [-14, 0.75, 0, 2.0, 1.5, 2.0],
      [14, 0.75, 0, 2.0, 1.5, 2.0],
      [0, 0.75, -10.5, 2.4, 1.5, 1.8],
      [0, 0.75, 10.5, 2.4, 1.5, 1.8],
      [-15, 0.55, -21, 1.6, 1.1, 1.6],
      [15, 0.55, 21, 1.6, 1.1, 1.6],
      [-16, 0.85, 14, 2.2, 1.7, 2.2],
      [16, 0.85, -14, 2.2, 1.7, 2.2],
    ];
    for (const [x, y, z, w, h, d] of crates) {
      this.addBox(x, y, z, w, h, d, crateMat, { wallbang: true, radarColor: '#9e7245' });
    }

    for (const [lx, lz] of [[-16, -16], [16, -16], [-16, 16], [16, 16]]) {
      const pLight = new THREE.PointLight(0x38bdf8, 1.1, 24);
      pLight.position.set(lx, 7.5, lz);
      this.group.add(pLight);
    }

    this.blueSpawns = [
      new THREE.Vector3(-4, 3.0, -21),
      new THREE.Vector3(4, 3.0, -21),
      new THREE.Vector3(-12, 0, -27),
      new THREE.Vector3(12, 0, -27),
      new THREE.Vector3(-22, 2.8, -3),
      new THREE.Vector3(0, 0, -29),
    ];
    this.redSpawns = [
      new THREE.Vector3(-4, 3.0, 21),
      new THREE.Vector3(4, 3.0, 21),
      new THREE.Vector3(-12, 0, 27),
      new THREE.Vector3(12, 0, 27),
      new THREE.Vector3(22, 2.8, 3),
      new THREE.Vector3(0, 0, 29),
    ];
    this.ffaSpawns = [
      new THREE.Vector3(0, 3.0, -21),
      new THREE.Vector3(0, 3.0, 21),
      new THREE.Vector3(-22, 2.8, 0),
      new THREE.Vector3(22, 2.8, 0),
      new THREE.Vector3(-16, 0, -25),
      new THREE.Vector3(16, 0, -25),
      new THREE.Vector3(-16, 0, 25),
      new THREE.Vector3(16, 0, 25),
      new THREE.Vector3(-14, 0, 6),
      new THREE.Vector3(14, 0, -6),
    ];
    this.supplyPoints = [
      new THREE.Vector3(0, 0, -13),
      new THREE.Vector3(0, 0, 13),
      new THREE.Vector3(-14, 0, -7),
      new THREE.Vector3(14, 0, 7),
      new THREE.Vector3(-22, 2.8, 4),
      new THREE.Vector3(22, 2.8, -4),
    ];
    this.waypoints = [
      new THREE.Vector3(-15, 0, -18),
      new THREE.Vector3(15, 0, -18),
      new THREE.Vector3(-15, 0, 18),
      new THREE.Vector3(15, 0, 18),
      new THREE.Vector3(-15, 0, 0),
      new THREE.Vector3(15, 0, 0),
      new THREE.Vector3(0, 0, -14),
      new THREE.Vector3(0, 0, 14),
      new THREE.Vector3(-6, 0, -6),
      new THREE.Vector3(6, 0, 6),
      new THREE.Vector3(-6, 0, 6),
      new THREE.Vector3(6, 0, -6),
      new THREE.Vector3(-22, 2.8, 0),
      new THREE.Vector3(22, 2.8, 0),
      new THREE.Vector3(0, 3.0, -21),
      new THREE.Vector3(0, 3.0, 21),
    ];
    this.bombSites = {
      A: { label: 'A', pos: new THREE.Vector3(-15, 0, -16), radius: 5.0 },
      B: { label: 'B', pos: new THREE.Vector3(15, 0, -16), radius: 5.0 },
    };
    this.zombieHoldSpots = [
      new THREE.Vector3(-22, 2.8, 0),
      new THREE.Vector3(22, 2.8, 0),
      new THREE.Vector3(0, 3.0, -21),
      new THREE.Vector3(0, 3.0, 21),
    ];
    this.barrelSpawns = [
      new THREE.Vector3(-10, 0, -10),
      new THREE.Vector3(10, 0, 10),
      new THREE.Vector3(-10, 0, 10),
      new THREE.Vector3(10, 0, -10),
    ];
    this._buildBombSiteMarkers();
  }

  // =========================================================================
  // MAP 3: BÃO SA MẠC (DESERT STORM) - 3-Lane Classic Dust-Style Map
  // =========================================================================
  _buildDesertStorm() {
    this._setupLighting(false);
    const { halfW: hw, halfD: hd } = this.config;

    const floorMat = getDesertFloorMaterial(16, 18);
    const wallMat = getDesertWallMaterial(4, 1);
    const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x997c54, roughness: 0.88 });
    const crateMat = getCrateMaterial();
    const rampMat = getRampMaterial();

    this.addBox(0, -0.5, 0, hw * 2 + 2, 1, hd * 2 + 2, floorMat, { isFloor: true, castShadow: false });
    this._buildBoundaryWalls(hw, hd, 9, wallMat);

    this.addBox(-11, 2.6, -10, 2.4, 5.2, 15, wallMat, { radarColor: '#b59668' });
    this.addBox(-11, 2.6, 13, 2.4, 5.2, 14, wallMat, { radarColor: '#b59668' });

    this.addBox(11, 2.6, -13, 2.4, 5.2, 14, wallMat, { radarColor: '#b59668' });
    this.addBox(11, 2.6, 10, 2.4, 5.2, 15, wallMat, { radarColor: '#b59668' });

    this.addBox(-4.8, 2.6, 0, 5.5, 5.2, 2.2, wallMat);
    this.addBox(4.8, 2.6, 0, 5.5, 5.2, 2.2, wallMat);
    this.addBox(0, 4.4, 0, 4.2, 1.6, 2.2, darkStoneMat, { radar: false });

    this.addBox(-23, 1.1, -18, 12, 2.2, 10, darkStoneMat, { radarColor: '#a68555' });
    this.addStairs(-23, 0, -10.5, 4.0, 2.2, 5.0, '-z', rampMat);
    this.addBox(-21, 3.05, -18, 2.2, 1.7, 2.2, crateMat, { wallbang: true });
    this.addBox(-25, 3.05, -15, 2.0, 1.7, 2.0, crateMat, { wallbang: true });

    this.addBox(23, 1.1, 18, 12, 2.2, 10, darkStoneMat, { radarColor: '#a68555' });
    this.addStairs(23, 0, 10.5, 4.0, 2.2, 5.0, '+z', rampMat);
    this.addBox(21, 3.05, 18, 2.2, 1.7, 2.2, crateMat, { wallbang: true });
    this.addBox(25, 3.05, 15, 2.0, 1.7, 2.0, crateMat, { wallbang: true });

    const crates = [
      [-23, 0.85, 6, 2.4, 1.7, 2.4],
      [-21, 0.85, 16, 2.2, 1.7, 2.2],
      [23, 0.85, -6, 2.4, 1.7, 2.4],
      [21, 0.85, -16, 2.2, 1.7, 2.2],
      [0, 0.85, -15, 2.6, 1.7, 2.0],
      [0, 0.85, 15, 2.6, 1.7, 2.0],
      [-5, 0.85, -26, 2.2, 1.7, 2.2],
      [5, 0.85, 26, 2.2, 1.7, 2.2],
    ];
    for (const [x, y, z, w, h, d] of crates) {
      this.addBox(x, y, z, w, h, d, crateMat, { wallbang: true, radarColor: '#9e7245' });
    }

    this.blueSpawns = [
      new THREE.Vector3(-8, 0, -35),
      new THREE.Vector3(0, 0, -35),
      new THREE.Vector3(8, 0, -35),
      new THREE.Vector3(-18, 0, -33),
      new THREE.Vector3(18, 0, -33),
    ];
    this.redSpawns = [
      new THREE.Vector3(-8, 0, 35),
      new THREE.Vector3(0, 0, 35),
      new THREE.Vector3(8, 0, 35),
      new THREE.Vector3(-18, 0, 33),
      new THREE.Vector3(18, 0, 33),
    ];
    this.ffaSpawns = [
      ...this.blueSpawns.slice(0, 3),
      ...this.redSpawns.slice(0, 3),
      new THREE.Vector3(-25, 2.2, -18),
      new THREE.Vector3(25, 2.2, 18),
      new THREE.Vector3(-26, 0, 12),
      new THREE.Vector3(26, 0, -12),
    ];
    this.supplyPoints = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-23, 2.2, -19),
      new THREE.Vector3(23, 2.2, 19),
      new THREE.Vector3(-25, 0, 10),
      new THREE.Vector3(25, 0, -10),
    ];
    this.waypoints = [
      new THREE.Vector3(-24, 0, -28),
      new THREE.Vector3(24, 0, -28),
      new THREE.Vector3(-24, 0, 28),
      new THREE.Vector3(24, 0, 28),
      new THREE.Vector3(-24, 0, 0),
      new THREE.Vector3(24, 0, 0),
      new THREE.Vector3(0, 0, -24),
      new THREE.Vector3(0, 0, 24),
      new THREE.Vector3(0, 0, -7),
      new THREE.Vector3(0, 0, 7),
      new THREE.Vector3(-16, 0, 2),
      new THREE.Vector3(16, 0, -2),
    ];
    this.bombSites = {
      A: { label: 'A', pos: new THREE.Vector3(-23, 2.2, -18), radius: 5.4 },
      B: { label: 'B', pos: new THREE.Vector3(22, 0, -20), radius: 5.4 },
    };
    this.zombieHoldSpots = [
      new THREE.Vector3(-23, 2.2, -18),
      new THREE.Vector3(23, 2.2, 18),
    ];
    this.barrelSpawns = [
      new THREE.Vector3(-2.5, 0, -13),
      new THREE.Vector3(2.5, 0, 13),
      new THREE.Vector3(-19, 0, 2),
      new THREE.Vector3(19, 0, -2),
    ];
    this._buildBombSiteMarkers();
  }

  _buildBombSiteMarkers() {
    while (this.bombSiteGroup.children.length > 0) {
      this.bombSiteGroup.remove(this.bombSiteGroup.children[0]);
    }
    for (const key of ['A', 'B']) {
      const site = this.bombSites[key];
      if (!site) continue;
      const color = key === 'A' ? 0xff4b4b : 0xf59e0b;

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(site.radius - 0.25, site.radius, 36),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(site.pos.x, site.pos.y + 0.06, site.pos.z);
      this.bombSiteGroup.add(ring);

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.45, 7.5, 12, 1, true),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
      );
      beam.position.set(site.pos.x, site.pos.y + 3.8, site.pos.z);
      this.bombSiteGroup.add(beam);

      // Crisp floating Site A / B holographic sign!
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');
      ctx.fillStyle = key === 'A' ? 'rgba(220,38,38,0.88)' : 'rgba(217,119,6,0.88)';
      ctx.beginPath();
      ctx.arc(64, 64, 54, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 68px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(key, 64, 68);
      const tex = new THREE.CanvasTexture(c);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      sprite.position.set(site.pos.x, site.pos.y + 3.4, site.pos.z);
      sprite.scale.set(1.6, 1.6, 1);
      this.bombSiteGroup.add(sprite);
    }
  }

  setBombSitesVisible(visible) {
    if (this.bombSiteGroup) {
      this.bombSiteGroup.visible = !!visible;
    }
  }

  update(dt, time) {
    for (const prop of this.animatedProps) {
      if (prop.type === 'pulse') {
        prop.mesh.rotation.y += dt * 0.5;
        prop.mesh.material.emissiveIntensity = 0.7 + Math.sin(time * 3.0) * 0.25;
      } else if (prop.type === 'dust') {
        prop.mesh.rotation.y = Math.sin(time * 0.08) * 0.06;
        prop.mesh.position.y = Math.sin(time * 0.5) * 0.2;
      } else if (prop.type === 'rain') {
        const attr = prop.mesh.geometry.attributes.position;
        for (let i = 0; i < attr.count; i++) {
          let y = attr.getY(i) - dt * 24;
          if (y < 0) y = 21 + Math.random() * 2;
          attr.setY(i, y);
        }
        attr.needsUpdate = true;
      }
    }
  }

  // =========================================================================
  // UNIFIED ANTI-CLIPPING COLLISION & FAST SPATIAL RAYCAST API
  // =========================================================================
  moveEntity(pos, vel, dt, radius = 0.44, height = 1.75, stepHeight = 0.52) {
    return this.collision.moveCapsule(pos, vel, dt, radius, height, stepHeight, this.bounds);
  }

  canStandAt(pos, radius = 0.44, standHeight = 1.75) {
    return !this.collision.hasOverlap(pos.x, pos.y + 0.08, pos.z, radius * 0.94, standHeight - 0.08);
  }

  raycast(origin, dir, maxDist = 150, ignoreWallbang = false) {
    return this.collision.raycast(origin, dir, maxDist, ignoreWallbang);
  }

  hasLineOfSight(a, b) {
    return this.collision.hasLineOfSight(a, b);
  }

  getGroundHeight(x, z, fromY = 4.0) {
    return this.collision.getGroundHeight(x, z, fromY);
  }

  findSafePosition(pos, radius = 0.44, height = 1.75) {
    return this.collision.findSafePosition(pos, radius, height, this.bounds);
  }
}

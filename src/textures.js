import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

const cache = new Map();
const hdTexLoader = new THREE.TextureLoader();
const hdHdrLoader = new RGBELoader();
const hdSetCache = new Map();

function loadHDPbrSet(prefix) {
  if (hdSetCache.has(prefix)) return hdSetCache.get(prefix);
  const load = (suffix, isColor) =>
    new Promise((resolve) => {
      hdTexLoader.load(
        `/textures/hd/${prefix}_${suffix}.jpg`,
        (tex) => {
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.anisotropy = 16;
          if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
          resolve(tex);
        },
        undefined,
        () => resolve(null)
      );
    });
  const p = Promise.all([load('color', true), load('normal', false), load('rough', false)]).then(
    ([map, normalMap, roughnessMap]) => ({ map, normalMap, roughnessMap })
  );
  hdSetCache.set(prefix, p);
  return p;
}

// Seamlessly upgrades a MeshStandardMaterial to real 1K Poly Haven PBR textures (with repeat & tint support!)
function applyHDPbrOverlay(mat, prefix, rx, ry, options = {}) {
  loadHDPbrSet(prefix).then((set) => {
    if (!set || !mat) return;
    const prep = (src) => {
      if (!src) return null;
      const t = src.clone();
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      t.anisotropy = 16;
      t.needsUpdate = true;
      return t;
    };
    if (set.map && !options.keepBaseMap) mat.map = prep(set.map);
    if (set.normalMap) {
      mat.normalMap = prep(set.normalMap);
      mat.normalScale = new THREE.Vector2(options.normalStrength ?? 0.95, options.normalStrength ?? 0.95);
      mat.bumpMap = null;
    }
    if (set.roughnessMap) {
      mat.roughnessMap = prep(set.roughnessMap);
      if (options.roughness !== undefined) mat.roughness = options.roughness;
    }
    if (options.colorTint) mat.color.set(options.colorTint);
    mat.needsUpdate = true;
  });
  return mat;
}

const hdrCache = new Map();
function loadHDEnv(hdrFile) {
  if (hdrCache.has(hdrFile)) return hdrCache.get(hdrFile);
  const p = new Promise((resolve) => {
    hdHdrLoader.load(
      `/textures/hd/${hdrFile}`,
      (tex) => {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        resolve(tex);
      },
      undefined,
      () => resolve(null)
    );
  });
  hdrCache.set(hdrFile, p);
  return p;
}

function makeCanvasTexture(key, width, height, drawFn, repeatX = 1, repeatY = 1, isColor = true) {
  const fullKey = `${key}_${repeatX}_${repeatY}_${isColor ? 'c' : 'd'}`;
  if (cache.has(fullKey)) return cache.get(fullKey);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 16;
  cache.set(fullKey, tex);
  return tex;
}

// Helper to draw realistic multi-scale surface noise
function drawNoise(ctx, w, h, count, minA, maxA, darkChance = 0.5, maxSize = 4) {
  for (let i = 0; i < count; i++) {
    const a = minA + Math.random() * (maxA - minA);
    ctx.fillStyle = Math.random() < darkChance ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 0.7})`;
    const s = 1 + Math.random() * maxSize;
    ctx.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
}

// Realistic PBR Concrete Floor (Albedo + Bump + Roughness)
export function getConcreteFloorMaterial(rx = 14, ry = 18) {
  const map = makeCanvasTexture('pbr_concrete_map', 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#565d67';
    ctx.fillRect(0, 0, w, h);
    // Large weathered patches
    for (let i = 0; i < 45; i++) {
      const gx = Math.random() * w;
      const gy = Math.random() * h;
      const r = 25 + Math.random() * 85;
      const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, r);
      const dark = Math.random() > 0.45;
      grad.addColorStop(0, dark ? 'rgba(22,26,32,0.22)' : 'rgba(180,190,200,0.14)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }
    drawNoise(ctx, w, h, 4500, 0.03, 0.12, 0.55, 3);
    // Concrete slab seams
    ctx.strokeStyle = 'rgba(16,20,25,0.62)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.beginPath();
    ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
    ctx.stroke();
    // Fine hairline cracks
    ctx.strokeStyle = 'rgba(20,24,28,0.35)';
    ctx.lineWidth = 1.5;
    for (let c = 0; c < 4; c++) {
      let cx = Math.random() * w;
      let cy = Math.random() * h;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 6; s++) {
        cx += (Math.random() - 0.5) * 32;
        cy += (Math.random() - 0.5) * 32;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  }, rx, ry, true);

  const bumpMap = makeCanvasTexture('pbr_concrete_bump', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    drawNoise(ctx, w, h, 3500, 0.06, 0.25, 0.5, 3);
    ctx.strokeStyle = '#202020';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.beginPath();
    ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
    ctx.stroke();
  }, rx, ry, false);

  const mat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.06,
    roughness: 0.88,
    metalness: 0.08,
  });
  return applyHDPbrOverlay(mat, 'concrete', rx * 0.5, ry * 0.5, { normalStrength: 1.35, roughness: 0.88, colorTint: '#7b8490' });
}

// Realistic Industrial Wall Material
export function getWallMaterial(baseHex = '#616b78', accentHex = '#232b36', rx = 8, ry = 1) {
  const map = makeCanvasTexture(`pbr_wall_${baseHex}_${accentHex}`, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    // Vertical weathering streaks from top
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * w;
      const len = 60 + Math.random() * 240;
      const grad = ctx.createLinearGradient(0, 0, 0, len);
      grad.addColorStop(0, 'rgba(15,20,28,0.28)');
      grad.addColorStop(1, 'rgba(15,20,28,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 4 + Math.random() * 14, len);
    }
    drawNoise(ctx, w, h, 3200, 0.02, 0.09, 0.55, 3);
    // Architectural panel lines & bolts
    ctx.strokeStyle = 'rgba(0,0,0,0.34)';
    ctx.lineWidth = 3;
    for (let x = 0; x <= w; x += 128) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(0, h * 0.48); ctx.lineTo(w, h * 0.48); ctx.stroke();
    // Lower dark wainscoting & hazard stripe
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, h - 88, w, 88);
    ctx.fillStyle = '#d49a24';
    ctx.fillRect(0, h - 98, w, 10);
    // Subtle dark grime near floor
    const floorGrime = ctx.createLinearGradient(0, h - 60, 0, h);
    floorGrime.addColorStop(0, 'rgba(0,0,0,0)');
    floorGrime.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = floorGrime;
    ctx.fillRect(0, h - 60, w, 60);
  }, rx, ry, true);

  const bumpMap = makeCanvasTexture('pbr_wall_bump', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    drawNoise(ctx, w, h, 2400, 0.04, 0.16, 0.5, 2);
    ctx.strokeStyle = '#303030';
    ctx.lineWidth = 3;
    for (let x = 0; x <= w; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
  }, rx, ry, false);

  return new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.05,
    roughness: 0.78,
    metalness: 0.14,
  });
}

// Realistic Weathered Wooden Military Crate Material
export function getCrateMaterial() {
  const map = makeCanvasTexture('pbr_crate_map', 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#855c34';
    ctx.fillRect(0, 0, w, h);
    // Planks with wood grain
    for (let y = 0; y < h; y += 64) {
      ctx.fillStyle = (y / 64) % 2 === 0 ? '#8f653b' : '#7b542e';
      ctx.fillRect(0, y, w, 60);
      // Wood grain lines
      for (let g = 0; g < 16; g++) {
        ctx.fillStyle = g % 2 === 0 ? 'rgba(50,30,10,0.16)' : 'rgba(220,175,115,0.1)';
        ctx.fillRect(0, y + Math.random() * 58, w, 1.5 + Math.random() * 2);
      }
      ctx.fillStyle = '#3b2410';
      ctx.fillRect(0, y + 60, w, 4);
    }
    // Outer wooden framing with bevel shadows
    ctx.strokeStyle = '#5e3d1e';
    ctx.lineWidth = 44;
    ctx.strokeRect(22, 22, w - 44, h - 44);
    ctx.strokeStyle = 'rgba(255,220,170,0.16)';
    ctx.lineWidth = 3;
    ctx.strokeRect(44, 44, w - 88, h - 88);
    // Diagonal reinforcement brace
    ctx.beginPath();
    ctx.moveTo(44, 44);
    ctx.lineTo(w - 44, h - 44);
    ctx.lineWidth = 36;
    ctx.strokeStyle = '#6f4925';
    ctx.stroke();
    // Metal corner brackets & rivets
    ctx.fillStyle = '#2d333a';
    const corners = [[0, 0], [w - 48, 0], [0, h - 48], [w - 48, h - 48]];
    for (const [cx, cy] of corners) {
      ctx.fillRect(cx, cy, 48, 16);
      ctx.fillRect(cx, cy, 16, 48);
    }
    // Stencil
    ctx.fillStyle = 'rgba(20,14,8,0.52)';
    ctx.font = 'bold 46px monospace';
    ctx.fillText('MIL-04', 175, 272);
    drawNoise(ctx, w, h, 2200, 0.03, 0.1, 0.6, 3);
  }, 1, 1, true);

  const bumpMap = makeCanvasTexture('pbr_crate_bump', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      ctx.fillStyle = '#242424';
      ctx.fillRect(0, y + 30, w, 2);
    }
    ctx.strokeStyle = '#c8c8c8';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, w - 22, h - 22);
    ctx.beginPath();
    ctx.moveTo(22, 22); ctx.lineTo(w - 22, h - 22);
    ctx.lineWidth = 18;
    ctx.stroke();
    drawNoise(ctx, w, h, 1500, 0.05, 0.2, 0.5, 2);
  }, 1, 1, false);

  const mat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.08,
    roughness: 0.88,
    metalness: 0.05,
  });
  return applyHDPbrOverlay(mat, 'wood_crate', 1, 1, { keepBaseMap: true, normalStrength: 1.15, roughness: 0.86 });
}

// Realistic Corrugated Shipping Container with Rust & Specular Ribs
export function getContainerMaterial(color = '#a8342d', darkColor = '#6e1d18') {
  const map = makeCanvasTexture(`pbr_cont_${color}`, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      const grad = ctx.createLinearGradient(x, 0, x + 32, 0);
      grad.addColorStop(0, darkColor);
      grad.addColorStop(0.28, color);
      grad.addColorStop(0.55, 'rgba(255,255,255,0.16)');
      grad.addColorStop(0.75, color);
      grad.addColorStop(1, darkColor);
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 32, h);
    }
    // Steel top/bottom rails
    ctx.fillStyle = darkColor;
    ctx.fillRect(0, 0, w, 28);
    ctx.fillRect(0, h - 28, w, 28);
    // Rust & scuff weathering near bottom
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = 'rgba(72, 36, 16, 0.22)';
      ctx.fillRect(Math.random() * w, h - 110 + Math.random() * 90, 12 + Math.random() * 44, 6 + Math.random() * 18);
    }
    // Cargo serial stripe
    ctx.fillStyle = 'rgba(240,245,250,0.8)';
    ctx.fillRect(36, 74, 145, 22);
    ctx.fillStyle = 'rgba(25,30,36,0.75)';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('VGD-77', 44, 132);
    drawNoise(ctx, w, h, 2600, 0.02, 0.09, 0.55, 2);
  }, 2, 1, true);

  const bumpMap = makeCanvasTexture('pbr_cont_bump', 256, 256, (ctx, w, h) => {
    for (let x = 0; x < w; x += 16) {
      const grad = ctx.createLinearGradient(x, 0, x + 16, 0);
      grad.addColorStop(0, '#303030');
      grad.addColorStop(0.5, '#e8e8e8');
      grad.addColorStop(1, '#303030');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 16, h);
    }
  }, 2, 1, false);

  const mat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.14,
    roughness: 0.52,
    metalness: 0.55,
  });
  return applyHDPbrOverlay(mat, 'metal_corr', 2, 1, {
    keepBaseMap: true,
    normalStrength: 1.15,
    roughness: 0.62,
  });
}

// Realistic Sunlit Desert Sandstone Floor & Brick Walls
export function getDesertFloorMaterial(rx = 16, ry = 18) {
  const map = makeCanvasTexture('pbr_desert_floor', 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#c8aa7a';
    ctx.fillRect(0, 0, w, h);
    // Wind-blown sand ripples
    for (let y = 0; y < h; y += 18) {
      ctx.fillStyle = (y / 18) % 2 === 0 ? 'rgba(255,240,208,0.12)' : 'rgba(128,94,52,0.12)';
      ctx.fillRect(0, y, w, 9);
    }
    drawNoise(ctx, w, h, 5000, 0.04, 0.14, 0.5, 3);
    // Cobblestone tile lines
    ctx.strokeStyle = 'rgba(110,80,42,0.28)';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  }, rx, ry, true);

  const bumpMap = makeCanvasTexture('pbr_desert_floor_bump', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    drawNoise(ctx, w, h, 3500, 0.06, 0.22, 0.5, 3);
  }, rx, ry, false);

  const mat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.06,
    roughness: 0.92,
    metalness: 0.02,
  });
  return applyHDPbrOverlay(mat, 'desert_sand', rx * 0.5, ry * 0.5, { normalStrength: 0.85, roughness: 0.96, colorTint: '#e2c598' });
}

export function getDesertWallMaterial(rx = 4, ry = 1) {
  const map = makeCanvasTexture('pbr_desert_wall', 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#d3b68a';
    ctx.fillRect(0, 0, w, h);
    // Stucco weathering & brick hints
    const rows = 10;
    const rh = h / rows;
    ctx.strokeStyle = 'rgba(116,84,48,0.34)';
    ctx.lineWidth = 3;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      const off = (r % 2) * 48;
      for (let x = off; x < w; x += 96) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + rh); ctx.stroke();
      }
    }
    drawNoise(ctx, w, h, 3500, 0.03, 0.12, 0.55, 3);
    ctx.fillStyle = '#9e7f54';
    ctx.fillRect(0, h - 52, w, 52);
  }, rx, ry, true);

  const bumpMap = makeCanvasTexture('pbr_desert_wall_bump', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#888888';
    ctx.fillRect(0, 0, w, h);
    drawNoise(ctx, w, h, 2600, 0.06, 0.22, 0.5, 3);
  }, rx, ry, false);

  return new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.08,
    roughness: 0.88,
    metalness: 0.04,
  });
}

// Realistic Sci-Fi Bio-Lab Metallic Floor & Walls
export function getBioFloorMaterial(rx = 14, ry = 16) {
  const map = makeCanvasTexture('pbr_bio_floor', 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#1b242e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2c3b4c';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    // Tread diamond pattern
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let y = 24; y < h - 20; y += 32) {
      for (let x = 24; x < w - 20; x += 32) {
        ctx.fillRect(x, y, 10, 4);
      }
    }
    ctx.strokeStyle = 'rgba(16, 232, 144, 0.18)';
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 28, w - 56, h - 56);
    drawNoise(ctx, w, h, 2200, 0.02, 0.08, 0.5, 2);
  }, rx, ry, true);

  const bumpMap = makeCanvasTexture('pbr_bio_floor_bump', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#707070';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d0d0d0';
    for (let y = 12; y < h - 10; y += 16) {
      for (let x = 12; x < w - 10; x += 16) {
        ctx.fillRect(x, y, 5, 2);
      }
    }
  }, rx, ry, false);

  const mat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.05,
    roughness: 0.44,
    metalness: 0.62,
  });
  return applyHDPbrOverlay(mat, 'scifi_metal', rx * 0.5, ry * 0.5, { normalStrength: 0.85, roughness: 0.55, colorTint: '#4f6d82' });
}

export function getBioWallMaterial(rx = 7, ry = 1) {
  const map = makeCanvasTexture('pbr_bio_wall', 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#202c38';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2b3a4a';
    ctx.fillRect(18, 22, w - 36, h - 144);
    // Bio-hazard glowing cyan/green accent
    ctx.fillStyle = '#14e890';
    ctx.fillRect(0, h - 108, w, 14);
    ctx.fillStyle = '#121820';
    ctx.fillRect(0, h - 94, w, 94);
    ctx.fillStyle = '#d9a422';
    for (let x = -80; x < w + 80; x += 68) {
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + 30, h);
      ctx.lineTo(x + 68, h - 72);
      ctx.lineTo(x + 38, h - 72);
      ctx.closePath();
      ctx.fill();
    }
    drawNoise(ctx, w, h, 2400, 0.02, 0.08, 0.5, 2);
  }, rx, ry, true);

  const mat = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.52,
    metalness: 0.48,
  });
  return applyHDPbrOverlay(mat, 'scifi_metal', rx * 0.5, ry * 0.5, {
    keepBaseMap: true,
    normalStrength: 0.75,
    roughness: 0.58,
  });
}

export function getRampMaterial() {
  const map = makeCanvasTexture('pbr_ramp', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#3f4a58';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 24) {
      ctx.fillStyle = '#5c6b7e';
      ctx.fillRect(14, y, w - 28, 8);
      ctx.fillStyle = '#252c36';
      ctx.fillRect(14, y + 8, w - 28, 3);
    }
    ctx.fillStyle = '#e0a92b';
    ctx.fillRect(0, 0, 14, h);
    ctx.fillRect(w - 14, 0, 14, h);
  }, 1, 3, true);

  return new THREE.MeshStandardMaterial({
    map,
    roughness: 0.48,
    metalness: 0.52,
  });
}

// Realistic Sky Dome with Sun Disc, Horizon Atmospheric Scattering & Soft Clouds
export function createSkyDome(mode = 'warehouse', weather = 'auto') {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (mode === 'biolab') {
    grad.addColorStop(0, '#040a12');
    grad.addColorStop(0.42, '#0c1c2e');
    grad.addColorStop(0.55, '#133144');
    grad.addColorStop(1, '#081018');
  } else if (mode === 'desert') {
    grad.addColorStop(0, '#2a6bb0');
    grad.addColorStop(0.36, '#7cb2dc');
    grad.addColorStop(0.52, '#f0d8b2');
    grad.addColorStop(0.65, '#cfa875');
    grad.addColorStop(1, '#8c6d45');
  } else {
    // Crisp realistic daylight sky
    grad.addColorStop(0, '#1e5294');
    grad.addColorStop(0.35, '#5b93c9');
    grad.addColorStop(0.52, '#cfe0ee');
    grad.addColorStop(0.62, '#99a8b8');
    grad.addColorStop(1, '#4c5560');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Soft wispy clouds
  const cloudCount = mode === 'biolab' ? 18 : 42;
  for (let i = 0; i < cloudCount; i++) {
    const cx = Math.random() * 1024;
    const cy = 65 + Math.random() * 175;
    const rx = 40 + Math.random() * 110;
    const ry = 10 + Math.random() * 24;
    const cGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
    const col = mode === 'biolab' ? 'rgba(40, 90, 120, 0.22)' : 'rgba(255, 252, 245, 0.34)';
    cGrad.addColorStop(0, col);
    cGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Sun / Moon glow
  const sx = 240;
  const sy = mode === 'biolab' ? 130 : 148;
  const sunGlow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 95);
  if (mode === 'biolab') {
    sunGlow.addColorStop(0, 'rgba(180, 240, 255, 0.85)');
    sunGlow.addColorStop(0.3, 'rgba(60, 170, 220, 0.25)');
    sunGlow.addColorStop(1, 'rgba(0,0,0,0)');
  } else {
    sunGlow.addColorStop(0, 'rgba(255, 252, 232, 1)');
    sunGlow.addColorStop(0.22, 'rgba(255, 230, 170, 0.65)');
    sunGlow.addColorStop(1, 'rgba(255, 210, 140, 0)');
  }
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, 1024, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;

  const skyGeo = new THREE.SphereGeometry(280, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false });
  const mesh = new THREE.Mesh(skyGeo, skyMat);

  // Seamlessly upgrade sky dome & scene IBL reflections to real 1K Poly Haven HDRI!
  const hdrFile =
    weather === 'night_rain' ? 'sky_night.hdr' :
    weather === 'sunset' ? 'sky_sunset.hdr' :
    weather === 'day' ? 'sky_day.hdr' :
    mode === 'biolab' ? 'sky_night.hdr' :
    mode === 'desert' ? 'sky_sunset.hdr' : 'sky_day.hdr';
  const result = { mesh, envTexture: tex };
  loadHDEnv(hdrFile).then((hdrTex) => {
    if (!hdrTex || !skyMat) return;
    skyMat.map = hdrTex;
    skyMat.needsUpdate = true;
    result.envTexture = hdrTex;
    if (mesh.parent && mesh.parent.parent && mesh.parent.parent.isScene) {
      mesh.parent.parent.environment = hdrTex;
    }
  });
  return result;
}

// =========================================================================
// PROCEDURAL VIP WEAPON SKIN TEXTURES (Gold Dragon, Cyber Carbon, Crimson)
// =========================================================================
export function getGoldDragonMaterial() {
  const map = makeCanvasTexture('wpn_gold_dragon', 256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#c8921e');
    grad.addColorStop(0.5, '#f6d265');
    grad.addColorStop(1, '#b87d14');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Engraved dragon-scale arcs
    ctx.strokeStyle = 'rgba(70, 42, 6, 0.42)';
    ctx.lineWidth = 2;
    for (let y = 0; y < h + 24; y += 20) {
      const off = ((y / 20) % 2) * 14;
      for (let x = -14; x < w + 28; x += 28) {
        ctx.beginPath();
        ctx.arc(x + off, y, 13, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }
    }
    // Fine brushed metal lines
    for (let y = 0; y < h; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,250,210,0.08)' : 'rgba(60,35,5,0.06)';
      ctx.fillRect(0, y, w, 1);
    }
  }, 1, 1, true);

  return new THREE.MeshStandardMaterial({
    map,
    metalness: 0.92,
    roughness: 0.2,
  });
}

export function getCyberCarbonMaterial() {
  const map = makeCanvasTexture('wpn_cyber_carbon', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#151c26';
    ctx.fillRect(0, 0, w, h);
    // Carbon fiber twill weave
    for (let y = 0; y < h; y += 8) {
      for (let x = 0; x < w; x += 8) {
        ctx.fillStyle = ((x + y) / 8) % 2 === 0 ? '#1e2836' : '#0f141c';
        ctx.fillRect(x, y, 7, 7);
      }
    }
    // Glowing cyan circuit traces
    ctx.strokeStyle = 'rgba(34, 227, 255, 0.48)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 64); ctx.lineTo(80, 64); ctx.lineTo(110, 94); ctx.lineTo(256, 94);
    ctx.moveTo(0, 180); ctx.lineTo(140, 180); ctx.lineTo(170, 150); ctx.lineTo(256, 150);
    ctx.stroke();
  }, 1, 1, true);

  return new THREE.MeshStandardMaterial({
    map,
    metalness: 0.68,
    roughness: 0.3,
  });
}

export function getCrimsonDragonMaterial() {
  const map = makeCanvasTexture('wpn_crimson_dragon', 256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#6e1018');
    grad.addColorStop(0.5, '#c4222c');
    grad.addColorStop(1, '#4f0c12');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Gold fiery tribal dragon stripes
    ctx.strokeStyle = 'rgba(246, 198, 66, 0.55)';
    ctx.lineWidth = 4;
    for (let i = -60; i < w + 60; i += 48) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.quadraticCurveTo(i + 24, h * 0.5, i - 16, h);
      ctx.stroke();
    }
  }, 1, 1, true);

  return new THREE.MeshStandardMaterial({
    map,
    metalness: 0.72,
    roughness: 0.25,
  });
}

export function getGunGripMaterial() {
  const map = makeCanvasTexture('wpn_grip_knurl', 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#181c22';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1.5;
    for (let i = -w; i < w * 2; i += 8) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i + h, 0); ctx.lineTo(i, h); ctx.stroke();
    }
  }, 1, 1, true);

  return new THREE.MeshStandardMaterial({
    map,
    metalness: 0.2,
    roughness: 0.85,
  });
}

// =========================================================================
// HORRIFYING DECAYED ZOMBIE FLESH, BLOOD & TATTERED CLOTH TEXTURES
// =========================================================================
export function getZombieFleshMaterial(variant = 'classic') {
  const key = `zombie_flesh_${variant}`;
  const map = makeCanvasTexture(key, 256, 256, (ctx, w, h) => {
    // Corpse-pale decayed base tones matching classic Truy Kich zombies
    if (variant === 'boss') {
      ctx.fillStyle = '#472a2a'; // Dark charred blood-necrotic flesh
    } else if (variant === 'banshee') {
      ctx.fillStyle = '#a89fa8'; // Deathly pale violet-grey corpse skin
    } else {
      ctx.fillStyle = '#7c7868'; // Rotting olive-grey decayed corpse flesh
    }
    ctx.fillRect(0, 0, w, h);

    // Mottled bruising & rot patches
    for (let i = 0; i < 40; i++) {
      const gx = Math.random() * w;
      const gy = Math.random() * h;
      const r = 14 + Math.random() * 44;
      const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, r);
      const col = variant === 'boss'
        ? 'rgba(130, 14, 18, 0.35)'
        : i % 2 === 0 ? 'rgba(38, 34, 28, 0.32)' : 'rgba(92, 22, 22, 0.24)';
      grad.addColorStop(0, col);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // Dark infected pulsing veins
    ctx.strokeStyle = variant === 'boss' ? 'rgba(190, 20, 20, 0.65)' : 'rgba(32, 26, 28, 0.52)';
    ctx.lineWidth = 2;
    for (let v = 0; v < 14; v++) {
      let vx = Math.random() * w;
      let vy = Math.random() * h;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      for (let s = 0; s < 5; s++) {
        vx += (Math.random() - 0.5) * 34;
        vy += (Math.random() - 0.5) * 34;
        ctx.lineTo(vx, vy);
      }
      ctx.stroke();
    }

    // Raw bloody wounds & dried blood streaks
    for (let b = 0; b < 18; b++) {
      ctx.fillStyle = b % 3 === 0 ? 'rgba(135, 10, 12, 0.68)' : 'rgba(65, 8, 10, 0.55)';
      const bx = Math.random() * w;
      const by = Math.random() * h;
      ctx.beginPath();
      ctx.ellipse(bx, by, 4 + Math.random() * 14, 6 + Math.random() * 22, Math.random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    drawNoise(ctx, w, h, 2600, 0.04, 0.14, 0.6, 2);
  }, 1, 1, true);

  const bumpMap = makeCanvasTexture(`${key}_bump`, 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    drawNoise(ctx, w, h, 1800, 0.08, 0.28, 0.55, 3);
  }, 1, 1, false);

  return new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.09,
    roughness: variant === 'boss' ? 0.55 : 0.72,
    metalness: 0.06,
  });
}

export function getZombieRagsMaterial(colorHex = '#2a3748') {
  const map = makeCanvasTexture(`zombie_rags_${colorHex}`, 128, 128, (ctx, w, h) => {
    ctx.fillStyle = colorHex;
    ctx.fillRect(0, 0, w, h);
    // Dirt & dried blood smears on tattered pants/clothes
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(18, 14, 12, 0.45)' : 'rgba(95, 12, 12, 0.35)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 8 + Math.random() * 24, 6 + Math.random() * 18);
    }
    drawNoise(ctx, w, h, 1200, 0.05, 0.16, 0.6, 2);
  }, 1, 1, true);

  return new THREE.MeshStandardMaterial({
    map,
    roughness: 0.92,
    metalness: 0.02,
  });
}



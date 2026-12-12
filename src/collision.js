import * as THREE from 'three';

const EPS = 1e-6;
const WALKABLE_NY = 0.65; // ~49.5 degrees max walkable slope

// Closest point on triangle (a,b,c) to point p -> writes into out {x,y,z}
function closestPointOnTriangle(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz, out) {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;

  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) {
    out.x = ax; out.y = ay; out.z = az;
    return;
  }

  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) {
    out.x = bx; out.y = by; out.z = bz;
    return;
  }

  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    out.x = ax + v * abx;
    out.y = ay + v * aby;
    out.z = az + v * abz;
    return;
  }

  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) {
    out.x = cx; out.y = cy; out.z = cz;
    return;
  }

  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    out.x = ax + w * acx;
    out.y = ay + w * acy;
    out.z = az + w * acz;
    return;
  }

  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    out.x = bx + w * (cx - bx);
    out.y = by + w * (cy - by);
    out.z = bz + w * (cz - bz);
    return;
  }

  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  out.x = ax + abx * v + acx * w;
  out.y = ay + aby * v + acy * w;
  out.z = az + abz * v + acz * w;
}

// Closest points between vertical segment [(sx, sy0, sz) -> (sx, sy1, sz)] and edge [(ex0,ey0,ez0) -> (ex1,ey1,ez1)]
function closestVerticalSegToEdge(sx, sy0, sy1, sz, ex0, ey0, ez0, ex1, ey1, ez1, outSegY, outEdge) {
  const dx = ex1 - ex0;
  const dy = ey1 - ey0;
  const dz = ez1 - ez0;
  const syLen = sy1 - sy0;

  // Segment S(u) = (sx, sy0 + u*syLen, sz), u in [0,1]
  // Edge E(v) = (ex0 + v*dx, ey0 + v*dy, ez0 + v*dz), v in [0,1]
  // Minimize |S(u) - E(v)|^2
  const rx = sx - ex0;
  const ry = sy0 - ey0;
  const rz = sz - ez0;

  const a = syLen * syLen;
  const b = syLen * dy;
  const c = dx * dx + dy * dy + dz * dz;
  const d = syLen * ry;
  const e = dx * rx + dy * ry + dz * rz;

  let u = 0;
  let v = 0;

  if (c <= EPS) {
    v = 0;
    u = a > EPS ? Math.max(0, Math.min(1, -d / a)) : 0;
  } else if (a <= EPS) {
    u = 0;
    v = Math.max(0, Math.min(1, e / c));
  } else {
    const det = a * c - b * b;
    if (det > EPS) {
      u = (b * e - c * d) / det;
      v = (a * e - b * d) / det;
    } else {
      u = 0;
      v = e / c;
    }

    if (u < 0) {
      u = 0;
      v = Math.max(0, Math.min(1, e / c));
    } else if (u > 1) {
      u = 1;
      v = Math.max(0, Math.min(1, (e + b) / c));
    }

    if (v < 0) {
      v = 0;
      u = Math.max(0, Math.min(1, -d / a));
    } else if (v > 1) {
      v = 1;
      u = Math.max(0, Math.min(1, (b - d) / a));
    }
  }

  outSegY.y = sy0 + u * syLen;
  outEdge.x = ex0 + v * dx;
  outEdge.y = ey0 + v * dy;
  outEdge.z = ez0 + v * dz;
}

const _tmpQ = { x: 0, y: 0, z: 0 };
const _tmpSegY = { y: 0 };
const _tmpEdge = { x: 0, y: 0, z: 0 };

// Exact closest pair between vertical capsule segment [(sx, sy0, sz)..(sx, sy1, sz)] and triangle tri
function closestVerticalSegToTri(sx, sy0, sy1, sz, tri, out) {
  let bestDistSq = Infinity;
  let bestSy = sy0;
  let bestQx = 0, bestQy = 0, bestQz = 0;

  const testPair = (sy, qx, qy, qz) => {
    const dx = sx - qx;
    const dy = sy - qy;
    const dz = sz - qz;
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestSy = sy;
      bestQx = qx;
      bestQy = qy;
      bestQz = qz;
    }
  };

  // 1. Bottom & top capsule sphere centers against triangle face
  closestPointOnTriangle(sx, sy0, sz, tri.ax, tri.ay, tri.az, tri.bx, tri.by, tri.bz, tri.cx, tri.cy, tri.cz, _tmpQ);
  testPair(sy0, _tmpQ.x, _tmpQ.y, _tmpQ.z);

  closestPointOnTriangle(sx, sy1, sz, tri.ax, tri.ay, tri.az, tri.bx, tri.by, tri.bz, tri.cx, tri.cy, tri.cz, _tmpQ);
  testPair(sy1, _tmpQ.x, _tmpQ.y, _tmpQ.z);

  // 2. Intersection of vertical line (sx, y, sz) with triangle plane (if non-vertical)
  if (Math.abs(tri.ny) > 1e-5) {
    const planeY = tri.ay - (tri.nx * (sx - tri.ax) + tri.nz * (sz - tri.az)) / tri.ny;
    const clampedY = Math.max(sy0, Math.min(sy1, planeY));
    closestPointOnTriangle(sx, clampedY, sz, tri.ax, tri.ay, tri.az, tri.bx, tri.by, tri.bz, tri.cx, tri.cy, tri.cz, _tmpQ);
    testPair(clampedY, _tmpQ.x, _tmpQ.y, _tmpQ.z);
  }

  // 3. Vertical segment against the 3 triangle edges (critical for walls & angled ridges!)
  closestVerticalSegToEdge(sx, sy0, sy1, sz, tri.ax, tri.ay, tri.az, tri.bx, tri.by, tri.bz, _tmpSegY, _tmpEdge);
  testPair(_tmpSegY.y, _tmpEdge.x, _tmpEdge.y, _tmpEdge.z);

  closestVerticalSegToEdge(sx, sy0, sy1, sz, tri.bx, tri.by, tri.bz, tri.cx, tri.cy, tri.cz, _tmpSegY, _tmpEdge);
  testPair(_tmpSegY.y, _tmpEdge.x, _tmpEdge.y, _tmpEdge.z);

  closestVerticalSegToEdge(sx, sy0, sy1, sz, tri.cx, tri.cy, tri.cz, tri.ax, tri.ay, tri.az, _tmpSegY, _tmpEdge);
  testPair(_tmpSegY.y, _tmpEdge.x, _tmpEdge.y, _tmpEdge.z);

  out.distSq = bestDistSq;
  out.sy = bestSy;
  out.qx = bestQx;
  out.qy = bestQy;
  out.qz = bestQz;
}

// Ray vs AABB slab intersection -> returns distance t >= 0 or -1
function raycastAABB(ox, oy, oz, dx, dy, dz, maxDist, b, outNormal) {
  let tmin = 0;
  let tmax = maxDist;
  let nx = 0, ny = 0, nz = 0;

  // X slab
  if (Math.abs(dx) < EPS) {
    if (ox < b.minX || ox > b.maxX) return -1;
  } else {
    const inv = 1 / dx;
    let t1 = (b.minX - ox) * inv;
    let t2 = (b.maxX - ox) * inv;
    let s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tmin) { tmin = t1; nx = s; ny = 0; nz = 0; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return -1;
  }

  // Y slab
  if (Math.abs(dy) < EPS) {
    if (oy < b.minY || oy > b.maxY) return -1;
  } else {
    const inv = 1 / dy;
    let t1 = (b.minY - oy) * inv;
    let t2 = (b.maxY - oy) * inv;
    let s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tmin) { tmin = t1; nx = 0; ny = s; nz = 0; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return -1;
  }

  // Z slab
  if (Math.abs(dz) < EPS) {
    if (oz < b.minZ || oz > b.maxZ) return -1;
  } else {
    const inv = 1 / dz;
    let t1 = (b.minZ - oz) * inv;
    let t2 = (b.maxZ - oz) * inv;
    let s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tmin) { tmin = t1; nx = 0; ny = 0; nz = s; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return -1;
  }

  if (outNormal) {
    outNormal.x = nx;
    outNormal.y = ny;
    outNormal.z = nz;
  }
  return tmin;
}

// Double-sided Moller-Trumbore ray-triangle intersection -> returns distance t >= 0 or -1
function raycastTriangle(ox, oy, oz, dx, dy, dz, maxDist, tri) {
  const e1x = tri.bx - tri.ax, e1y = tri.by - tri.ay, e1z = tri.bz - tri.az;
  const e2x = tri.cx - tri.ax, e2y = tri.cy - tri.ay, e2z = tri.cz - tri.az;

  const hx = dy * e2z - dz * e2y;
  const hy = dz * e2x - dx * e2z;
  const hz = dx * e2y - dy * e2x;

  const a = e1x * hx + e1y * hy + e1z * hz;
  if (a > -1e-7 && a < 1e-7) return -1;

  const f = 1 / a;
  const sx = ox - tri.ax, sy = oy - tri.ay, sz = oz - tri.az;
  const u = f * (sx * hx + sy * hy + sz * hz);
  if (u < -1e-5 || u > 1 + 1e-5) return -1;

  const qx = sy * e1z - sz * e1y;
  const qy = sz * e1x - sx * e1z;
  const qz = sx * e1y - sy * e1x;

  const v = f * (dx * qx + dy * qy + dz * qz);
  if (v < -1e-5 || u + v > 1 + 1e-5) return -1;

  const t = f * (e2x * qx + e2y * qy + e2z * qz);
  if (t > 1e-5 && t <= maxDist) return t;
  return -1;
}

export class CollisionWorld {
  constructor(cellSize = 3.0) {
    this.cellSize = cellSize;
    this.invCell = 1 / cellSize;
    this.boxes = [];
    this.tris = [];
    this.boxGrid = new Map();
    this.triGrid = new Map();
    this._sharedTriangles = false;
    this._queryId = 1;
    this._boxStamp = [];
    this._triStamp = [];
    this._candBoxes = [];
    this._candTris = [];
    this._triOut = { distSq: 0, sy: 0, qx: 0, qy: 0, qz: 0 };
    this._rayNorm = { x: 0, y: 0, z: 0 };
  }

  clear() {
    this.boxes.length = 0;
    this.boxGrid.clear();
    this._boxStamp.length = 0;
    if (this._sharedTriangles) {
      // Detach cleanly without mutating the cached GLB CollisionWorld template!
      this.tris = [];
      this.triGrid = new Map();
      this._triStamp = [];
      this._sharedTriangles = false;
    } else {
      this.tris.length = 0;
      this.triGrid.clear();
      this._triStamp.length = 0;
    }
  }

  _cellKey(gx, gz) {
    return ((gx + 32768) << 16) | ((gz + 32768) & 0xffff);
  }

  _insertIntoGrid(grid, index, minX, maxX, minZ, maxZ) {
    const gx0 = Math.floor(minX * this.invCell);
    const gx1 = Math.floor(maxX * this.invCell);
    const gz0 = Math.floor(minZ * this.invCell);
    const gz1 = Math.floor(maxZ * this.invCell);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const key = this._cellKey(gx, gz);
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = [];
          grid.set(key, bucket);
        }
        bucket.push(index);
      }
    }
  }

  addBox(minX, maxX, minY, maxY, minZ, maxZ, wallbang = false, surfaceType = null) {
    const idx = this.boxes.length;
    const box = {
      minX, maxX, minY, maxY, minZ, maxZ,
      wallbang,
      surfaceType: surfaceType || (wallbang ? 'wood' : 'concrete'),
    };
    this.boxes.push(box);
    this._boxStamp.push(0);
    this._insertIntoGrid(this.boxGrid, idx, minX, maxX, minZ, maxZ);
    return box;
  }

  addTriangle(ax, ay, az, bx, by, bz, cx, cy, cz, wallbang = false, surfaceType = null) {
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-6) return; // Skip degenerate zero-area triangles

    const invLen = 1 / len;
    const minX = Math.min(ax, bx, cx);
    const maxX = Math.max(ax, bx, cx);
    const minY = Math.min(ay, by, cy);
    const maxY = Math.max(ay, by, cy);
    const minZ = Math.min(az, bz, cz);
    const maxZ = Math.max(az, bz, cz);

    const idx = this.tris.length;
    this.tris.push({
      ax, ay, az, bx, by, bz, cx, cy, cz,
      nx: nx * invLen, ny: ny * invLen, nz: nz * invLen,
      minX, maxX, minY, maxY, minZ, maxZ,
      wallbang,
      surfaceType: surfaceType || (wallbang ? 'wood' : 'concrete'),
    });
    this._triStamp.push(0);
    this._insertIntoGrid(this.triGrid, idx, minX, maxX, minZ, maxZ);
  }

  addMeshTriangles(mesh, options = {}) {
    const { minYCutoff = -5, wallbang = false, surfaceType = null } = options;
    mesh.updateMatrixWorld(true);
    const geom = mesh.geometry;
    if (!geom || !geom.attributes.position) return;

    const posAttr = geom.attributes.position;
    const index = geom.index;
    const mat = mesh.matrixWorld;
    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    const vC = new THREE.Vector3();

    const triCount = index ? index.count / 3 : posAttr.count / 3;
    for (let t = 0; t < triCount; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      vA.fromBufferAttribute(posAttr, i0).applyMatrix4(mat);
      vB.fromBufferAttribute(posAttr, i1).applyMatrix4(mat);
      vC.fromBufferAttribute(posAttr, i2).applyMatrix4(mat);

      if (Math.max(vA.y, vB.y, vC.y) < minYCutoff) continue;

      this.addTriangle(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z, wallbang, surfaceType);
    }
  }

  // Clone prebuilt static triangles & grid from another CollisionWorld (for fast GLB map reload!)
  copyTrianglesFrom(other) {
    this.tris = other.tris;
    this.triGrid = other.triGrid;
    this._triStamp = new Array(this.tris.length).fill(0);
    this._sharedTriangles = true;
  }

  _collectCandidates(minX, maxX, minZ, maxZ) {
    const qid = ++this._queryId;
    if (qid > 0x3fffffff) {
      this._queryId = 1;
      this._boxStamp.fill(0);
      this._triStamp.fill(0);
    }

    this._candBoxes.length = 0;
    this._candTris.length = 0;

    const gx0 = Math.floor(minX * this.invCell);
    const gx1 = Math.floor(maxX * this.invCell);
    const gz0 = Math.floor(minZ * this.invCell);
    const gz1 = Math.floor(maxZ * this.invCell);

    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const key = this._cellKey(gx, gz);
        const bList = this.boxGrid.get(key);
        if (bList) {
          for (let i = 0; i < bList.length; i++) {
            const idx = bList[i];
            if (this._boxStamp[idx] !== qid) {
              this._boxStamp[idx] = qid;
              this._candBoxes.push(this.boxes[idx]);
            }
          }
        }
        const tList = this.triGrid.get(key);
        if (tList) {
          for (let i = 0; i < tList.length; i++) {
            const idx = tList[i];
            if (this._triStamp[idx] !== qid) {
              this._triStamp[idx] = qid;
              this._candTris.push(this.tris[idx]);
            }
          }
        }
      }
    }
  }

  // Test if vertical capsule at (x, y, z) overlaps any solid box or triangle
  hasOverlap(x, y, z, radius, height) {
    const r = radius;
    const rSq = r * r;
    const sy0 = y + r;
    const sy1 = Math.max(sy0, y + height - r);

    this._collectCandidates(x - r, x + r, z - r, z + r);

    for (let i = 0; i < this._candBoxes.length; i++) {
      const b = this._candBoxes[i];
      if (y + height <= b.minY + 0.01 || y >= b.maxY - 0.01) continue;
      const qx = Math.max(b.minX, Math.min(x, b.maxX));
      const qz = Math.max(b.minZ, Math.min(z, b.maxZ));
      let sy, qy;
      if (sy1 < b.minY) { sy = sy1; qy = b.minY; }
      else if (sy0 > b.maxY) { sy = sy0; qy = b.maxY; }
      else { sy = qy = 0.5 * (Math.max(sy0, b.minY) + Math.min(sy1, b.maxY)); }

      const dx = x - qx, dy = sy - qy, dz = z - qz;
      if (dx * dx + dy * dy + dz * dz < rSq - 1e-4) {
        return true;
      }
    }

    for (let i = 0; i < this._candTris.length; i++) {
      const tri = this._candTris[i];
      if (tri.maxY < y + 0.02 || tri.minY > y + height - 0.02) continue;
      if (tri.maxX < x - r || tri.minX > x + r || tri.maxZ < z - r || tri.minZ > z + r) continue;
      closestVerticalSegToTri(x, sy0, sy1, z, tri, this._triOut);
      if (this._triOut.distSq < rSq - 1e-4) {
        return true;
      }
    }

    return false;
  }

  // =========================================================================
  // SUBSTEPPED CAPSULE COLLISION WITH ITERATIVE DEPENETRATION & STEP-UP
  // Prevents wall-clipping, high-speed tunneling, and corner snagging!
  // =========================================================================
  moveCapsule(pos, vel, dt, radius = 0.44, height = 1.75, stepHeight = 0.52, bounds = null) {
    const totalDx = vel.x * dt;
    const totalDy = vel.y * dt;
    const totalDz = vel.z * dt;
    const totalDist = Math.hypot(totalDx, totalDy, totalDz);

    // Substep so we never travel more than 42% of our capsule radius per step -> zero wall tunneling!
    const maxStepDist = Math.max(0.14, radius * 0.42);
    const substeps = Math.min(14, Math.max(1, Math.ceil(totalDist / maxStepDist)));
    const subDt = dt / substeps;

    let onGround = false;
    const minFloorY = bounds && bounds.minY !== undefined ? bounds.minY : 0;

    for (let step = 0; step < substeps; step++) {
      const prevX = pos.x;
      const prevY = pos.y;
      const prevZ = pos.z;

      pos.x += vel.x * subDt;
      pos.y += vel.y * subDt;
      pos.z += vel.z * subDt;

      // Clamp inside playable arena perimeter before resolving local geometry
      if (bounds) {
        const limX = bounds.halfW - radius;
        const limZ = bounds.halfD - radius;
        if (pos.x < -limX) { pos.x = -limX; if (vel.x < 0) vel.x = 0; }
        else if (pos.x > limX) { pos.x = limX; if (vel.x > 0) vel.x = 0; }
        if (pos.z < -limZ) { pos.z = -limZ; if (vel.z < 0) vel.z = 0; }
        else if (pos.z > limZ) { pos.z = limZ; if (vel.z > 0) vel.z = 0; }
      }

      // Collect nearby colliders once per substep (padded for resolution shifts)
      const pad = radius + 0.35;
      this._collectCandidates(pos.x - pad, pos.x + pad, pos.z - pad, pos.z + pad);

      // Iterative depenetration passes (4 passes cleanly handles 90-deg corners & tight doorways)
      for (let iter = 0; iter < 4; iter++) {
        let resolvedAny = false;

        // --- 1. Resolve against AABB Boxes ---
        for (let i = 0; i < this._candBoxes.length; i++) {
          const b = this._candBoxes[i];
          if (pos.y + height <= b.minY - 0.01 || pos.y >= b.maxY + 0.01) continue;
          if (pos.x + radius <= b.minX || pos.x - radius >= b.maxX) continue;
          if (pos.z + radius <= b.minZ || pos.z - radius >= b.maxZ) continue;

          const sy0 = pos.y + radius;
          const sy1 = Math.max(sy0, pos.y + height - radius);
          const qx = Math.max(b.minX, Math.min(pos.x, b.maxX));
          const qz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
          let sy, qy;
          if (sy1 < b.minY) { sy = sy1; qy = b.minY; }
          else if (sy0 > b.maxY) { sy = sy0; qy = b.maxY; }
          else { sy = qy = 0.5 * (Math.max(sy0, b.minY) + Math.min(sy1, b.maxY)); }

          let dx = pos.x - qx;
          let dy = sy - qy;
          let dz = pos.z - qz;
          const distSq = dx * dx + dy * dy + dz * dz;
          if (distSq >= radius * radius) continue;

          let nx, ny, nz, pen;
          if (distSq > 1e-10) {
            const dist = Math.sqrt(distSq);
            nx = dx / dist;
            ny = dy / dist;
            nz = dz / dist;
            pen = radius - dist;
          } else {
            // Capsule centerline is strictly inside the box: eject via nearest face!
            const penLeft = pos.x - b.minX;
            const penRight = b.maxX - pos.x;
            const penBack = pos.z - b.minZ;
            const penFront = b.maxZ - pos.z;
            const penTop = b.maxY - pos.y;
            const minHoriz = Math.min(penLeft, penRight, penBack, penFront);
            if (penTop <= stepHeight && vel.y <= 1.2) {
              nx = 0; ny = 1; nz = 0; pen = penTop;
            } else if (minHoriz === penLeft) { nx = -1; ny = 0; nz = 0; pen = penLeft + radius; }
            else if (minHoriz === penRight) { nx = 1; ny = 0; nz = 0; pen = penRight + radius; }
            else if (minHoriz === penBack) { nx = 0; ny = 0; nz = -1; pen = penBack + radius; }
            else { nx = 0; ny = 0; nz = 1; pen = penFront + radius; }
          }

          // Smooth Step-Up onto low curbs/stairs/crates
          if (ny < WALKABLE_NY && ny > -0.5) {
            const lift = b.maxY - pos.y;
            if (lift > 0.005 && lift <= stepHeight && vel.y <= 1.5) {
              if (!this._hasHeadroomBlock(pos.x, b.maxY + 0.005, pos.z, radius * 0.94, height)) {
                pos.y = b.maxY;
                if (vel.y < 0) vel.y = 0;
                onGround = true;
                resolvedAny = true;
                continue;
              }
            }
          }

          if (ny >= WALKABLE_NY) {
            // Standing on top of box -> lift vertically onto exact top surface
            if (pos.y < b.maxY && b.maxY - pos.y <= radius + 0.25) {
              pos.y = b.maxY;
            } else {
              pos.y += pen / ny;
            }
            if (vel.y < 0) vel.y = 0;
            onGround = true;
          } else if (ny <= -WALKABLE_NY) {
            pos.y += ny * pen;
            if (vel.y > 0) vel.y = 0;
          } else {
            // Pure horizontal wall push so walls never launch player upward or push into floor
            const hLen = Math.hypot(nx, nz);
            if (hLen > 1e-5) {
              const hnx = nx / hLen;
              const hnz = nz / hLen;
              pos.x += hnx * (pen + 0.0005);
              pos.z += hnz * (pen + 0.0005);
              const vn = vel.x * hnx + vel.z * hnz;
              if (vn < 0) {
                vel.x -= hnx * vn;
                vel.z -= hnz * vn;
              }
            }
          }
          resolvedAny = true;
        }

        // --- 2. Resolve against GLB Triangles ---
        const rSq = radius * radius;

        for (let i = 0; i < this._candTris.length; i++) {
          const tri = this._candTris[i];
          if (tri.maxY < pos.y - 0.05 || tri.minY > pos.y + height + 0.05) continue;
          if (tri.maxX < pos.x - radius || tri.minX > pos.x + radius) continue;
          if (tri.maxZ < pos.z - radius || tri.minZ > pos.z + radius) continue;

          const sy0Now = pos.y + radius;
          const sy1Now = Math.max(sy0Now, pos.y + height - radius);
          closestVerticalSegToTri(pos.x, sy0Now, sy1Now, pos.z, tri, this._triOut);
          if (this._triOut.distSq >= rSq) continue;

          let nx, ny, nz, pen;
          if (this._triOut.distSq > 1e-10) {
            const dist = Math.sqrt(this._triOut.distSq);
            nx = (pos.x - this._triOut.qx) / dist;
            ny = (this._triOut.sy - this._triOut.qy) / dist;
            nz = (pos.z - this._triOut.qz) / dist;
            pen = radius - dist;
          } else {
            // Centerline right on triangle face -> push out along triangle normal opposing velocity
            const dotV = vel.x * tri.nx + vel.y * tri.ny + vel.z * tri.nz;
            const sign = Math.abs(tri.ny) >= WALKABLE_NY
              ? (tri.ny >= 0 ? 1 : -1)
              : (dotV > 0 ? -1 : 1);
            nx = tri.nx * sign;
            ny = tri.ny * sign;
            nz = tri.nz * sign;
            pen = radius;
          }

          if (ny >= WALKABLE_NY) {
            // Walkable floor or ramp -> pure vertical lift (pen / ny) prevents downhill sliding!
            pos.y += Math.min(pen * 1.55, pen / ny);
            if (vel.y < 0) vel.y = 0;
            onGround = true;
          } else if (ny <= -WALKABLE_NY) {
            // Ceiling / underside of roof
            pos.y += ny * pen;
            if (vel.y > 0) vel.y = 0;
          } else {
            // Wall or curb! Check smooth step-up first for low curbs/steps on GLB terrain
            const lift = tri.maxY - pos.y;
            if (lift > 0.005 && lift <= stepHeight && (this._triOut.qy - pos.y) <= stepHeight && vel.y <= 1.5) {
              if (!this._hasHeadroomBlock(pos.x, tri.maxY + 0.01, pos.z, radius * 0.92, height)) {
                pos.y = tri.maxY + 0.005;
                if (vel.y < 0) vel.y = 0;
                onGround = true;
                resolvedAny = true;
                continue;
              }
            }
            // Flatten normal to XZ so running into steep or angled GLB walls never lifts or clips!
            const hLen = Math.hypot(nx, nz);
            if (hLen > 1e-5) {
              const hnx = nx / hLen;
              const hnz = nz / hLen;
              pos.x += hnx * (pen + 0.0005);
              pos.z += hnz * (pen + 0.0005);
              const vn = vel.x * hnx + vel.z * hnz;
              if (vn < 0) {
                vel.x -= hnx * vn;
                vel.z -= hnz * vn;
              }
            } else {
              pos.y += ny * pen;
            }
          }
          resolvedAny = true;
        }

        if (!resolvedAny) break;
      }

      // Swept anti-tunneling wall guard: prevents EVER crossing to the back side of a thin GLB wall or acute corner!
      const moveDx = pos.x - prevX;
      const moveDz = pos.z - prevZ;
      const moveHoriz = Math.hypot(moveDx, moveDz);
      if (moveHoriz > 1e-4) {
        const dirX = moveDx / moveHoriz;
        const dirZ = moveDz / moveHoriz;
        const checkHeights = [prevY + Math.max(stepHeight + 0.08, 0.6), prevY + Math.min(height - 0.22, 1.35)];
        for (let hi = 0; hi < checkHeights.length; hi++) {
          const hit = this.raycast(
            { x: prevX, y: checkHeights[hi], z: prevZ },
            { x: dirX, y: 0, z: dirZ },
            moveHoriz + radius * 0.45,
            false
          );
          if (hit && Math.abs(hit.normal.y) < WALKABLE_NY) {
            const hLen = Math.hypot(hit.normal.x, hit.normal.z);
            if (hLen > 1e-4) {
              const hnx = hit.normal.x / hLen;
              const hnz = hit.normal.z / hLen;
              // Keep strictly on the approached side of the wall
              if (hit.distance <= moveHoriz + 0.02) {
                const backDist = Math.max(0, hit.distance - radius * 0.5);
                pos.x = prevX + dirX * backDist + hnx * 0.02;
                pos.z = prevZ + dirZ * backDist + hnz * 0.02;
                const vn = vel.x * hnx + vel.z * hnz;
                if (vn < 0) {
                  vel.x -= hnx * vn;
                  vel.z -= hnz * vn;
                }
                break;
              }
            }
          }
        }
      }

      // Safety ground floor so entities can never fall into the void
      if (pos.y < minFloorY) {
        pos.y = minFloorY;
        if (vel.y < 0) vel.y = 0;
        onGround = true;
      }
    }

    return onGround;
  }

  // Fast headroom check using already-collected candidates if possible, or fresh query
  _hasHeadroomBlock(x, y, z, radius, height) {
    const r = radius;
    const rSq = r * r;
    const sy0 = y + r;
    const sy1 = Math.max(sy0, y + height - r);

    for (let i = 0; i < this._candBoxes.length; i++) {
      const b = this._candBoxes[i];
      if (y + height <= b.minY + 0.02 || y >= b.maxY - 0.02) continue;
      if (x + r <= b.minX || x - r >= b.maxX || z + r <= b.minZ || z - r >= b.maxZ) continue;
      const qx = Math.max(b.minX, Math.min(x, b.maxX));
      const qz = Math.max(b.minZ, Math.min(z, b.maxZ));
      let sy, qy;
      if (sy1 < b.minY) { sy = sy1; qy = b.minY; }
      else if (sy0 > b.maxY) { sy = sy0; qy = b.maxY; }
      else { sy = qy = 0.5 * (Math.max(sy0, b.minY) + Math.min(sy1, b.maxY)); }
      const dx = x - qx, dy = sy - qy, dz = z - qz;
      if (dx * dx + dy * dy + dz * dz < rSq - 1e-4) return true;
    }

    for (let i = 0; i < this._candTris.length; i++) {
      const tri = this._candTris[i];
      if (tri.maxY < y + 0.05 || tri.minY > y + height - 0.02) continue;
      if (tri.maxX < x - r || tri.minX > x + r || tri.maxZ < z - r || tri.minZ > z + r) continue;
      closestVerticalSegToTri(x, sy0, sy1, z, tri, this._triOut);
      if (this._triOut.distSq < rSq - 1e-4) return true;
    }
    return false;
  }

  // =========================================================================
  // FAST 2D XZ DDA RAYCAST ACROSS SPATIAL HASH GRID
  // =========================================================================
  raycast(origin, dir, maxDist = 150, ignoreWallbang = false) {
    const ox = origin.x, oy = origin.y, oz = origin.z;
    const dx = dir.x, dy = dir.y, dz = dir.z;

    const qid = ++this._queryId;
    if (qid > 0x3fffffff) {
      this._queryId = 1;
      this._boxStamp.fill(0);
      this._triStamp.fill(0);
    }

    let gx = Math.floor(ox * this.invCell);
    let gz = Math.floor(oz * this.invCell);

    const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
    const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;

    let tMaxX = Infinity;
    let tDeltaX = Infinity;
    if (Math.abs(dx) > 1e-8) {
      const nextBoundaryX = (gx + (stepX > 0 ? 1 : 0)) * this.cellSize;
      tMaxX = (nextBoundaryX - ox) / dx;
      tDeltaX = Math.abs(this.cellSize / dx);
    }

    let tMaxZ = Infinity;
    let tDeltaZ = Infinity;
    if (Math.abs(dz) > 1e-8) {
      const nextBoundaryZ = (gz + (stepZ > 0 ? 1 : 0)) * this.cellSize;
      tMaxZ = (nextBoundaryZ - oz) / dz;
      tDeltaZ = Math.abs(this.cellSize / dz);
    }

    let bestDist = maxDist;
    let hitWallbang = false;
    let hitSurface = 'concrete';
    let hitNx = 0, hitNy = 1, hitNz = 0;
    let found = false;

    const maxSteps = Math.ceil((maxDist * Math.hypot(dx, dz)) * this.invCell) + 6;
    const norm = this._rayNorm;

    for (let s = 0; s < maxSteps; s++) {
      const key = this._cellKey(gx, gz);

      const bList = this.boxGrid.get(key);
      if (bList) {
        for (let i = 0; i < bList.length; i++) {
          const idx = bList[i];
          if (this._boxStamp[idx] === qid) continue;
          this._boxStamp[idx] = qid;
          const b = this.boxes[idx];
          if (ignoreWallbang && b.wallbang) continue;
          const t = raycastAABB(ox, oy, oz, dx, dy, dz, bestDist, b, norm);
          if (t >= 0 && t < bestDist) {
            bestDist = t;
            hitWallbang = b.wallbang;
            hitSurface = b.surfaceType || (b.wallbang ? 'wood' : 'concrete');
            hitNx = norm.x; hitNy = norm.y; hitNz = norm.z;
            found = true;
          }
        }
      }

      const tList = this.triGrid.get(key);
      if (tList) {
        for (let i = 0; i < tList.length; i++) {
          const idx = tList[i];
          if (this._triStamp[idx] === qid) continue;
          this._triStamp[idx] = qid;
          const tri = this.tris[idx];
          if (ignoreWallbang && tri.wallbang) continue;
          const t = raycastTriangle(ox, oy, oz, dx, dy, dz, bestDist, tri);
          if (t >= 0 && t < bestDist) {
            bestDist = t;
            hitWallbang = tri.wallbang;
            hitSurface = tri.surfaceType || (tri.wallbang ? 'wood' : 'concrete');
            const flip = (dx * tri.nx + dy * tri.ny + dz * tri.nz) > 0 ? -1 : 1;
            hitNx = tri.nx * flip;
            hitNy = tri.ny * flip;
            hitNz = tri.nz * flip;
            found = true;
          }
        }
      }

      const nextT = Math.min(tMaxX, tMaxZ);
      if (found && bestDist <= nextT + 1e-4) break;
      if (nextT > maxDist) break;

      if (tMaxX < tMaxZ) {
        gx += stepX;
        tMaxX += tDeltaX;
      } else {
        gz += stepZ;
        tMaxZ += tDeltaZ;
      }
    }

    if (!found) return null;
    return {
      distance: bestDist,
      point: new THREE.Vector3(ox + dx * bestDist, oy + dy * bestDist, oz + dz * bestDist),
      normal: new THREE.Vector3(hitNx, hitNy, hitNz),
      wallbang: hitWallbang,
      surfaceType: hitSurface,
    };
  }

  hasLineOfSight(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.05) return true;
    const inv = 1 / dist;
    const hit = this.raycast(a, { x: dx * inv, y: dy * inv, z: dz * inv }, dist - 0.15, false);
    return hit === null;
  }

  getGroundHeight(x, z, fromY = 4.0) {
    const hit = this.raycast({ x, y: fromY, z }, { x: 0, y: -1, z: 0 }, fromY + 6.0, false);
    if (hit && hit.normal.y > 0.5) {
      return hit.point.y;
    }
    return 0;
  }

  // Ensures a spawn point never clips inside any wall or building
  findSafePosition(pos, radius = 0.44, height = 1.75, bounds = null) {
    const test = pos.clone();
    const groundY = this.getGroundHeight(test.x, test.z, Math.max(test.y + 2.5, 4.0));
    if (Math.abs(groundY - test.y) < 3.0) test.y = groundY;

    if (!this.hasOverlap(test.x, test.y + 0.05, test.z, radius, height)) {
      return test;
    }

    // Spiral outward search to find closest clear spot
    for (let ring = 1; ring <= 6; ring++) {
      const dist = ring * 1.1;
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const cx = pos.x + Math.cos(ang) * dist;
        const cz = pos.z + Math.sin(ang) * dist;
        if (bounds && (Math.abs(cx) > bounds.halfW - 1.5 || Math.abs(cz) > bounds.halfD - 1.5)) continue;
        const cy = this.getGroundHeight(cx, cz, Math.max(pos.y + 2.5, 4.0));
        if (!this.hasOverlap(cx, cy + 0.05, cz, radius, height)) {
          return new THREE.Vector3(cx, cy, cz);
        }
      }
    }
    return test;
  }
}

import * as THREE from 'three';

const ZERO_VEL = new THREE.Vector3();
const ZERO_POS = new THREE.Vector3(0, 0, 0);

// Interactive 3D Character & Weapon Showcase Pedestal rendered inside the Lobby using the main WebGLRenderer!
export class Lobby3DStage {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
    this.camera.position.set(0, 1.48, 4.35);
    this.camera.lookAt(0, 1.05, 0);

    // Studio rim lighting (gold key + tactical cyan rim + soft hemisphere fill)
    this.scene.add(new THREE.HemisphereLight(0xdcebff, 0x1b2333, 1.15));

    const key = new THREE.DirectionalLight(0xfff1d6, 1.85);
    key.position.set(3.2, 5.2, 4.0);
    this.scene.add(key);

    const rimCyan = new THREE.DirectionalLight(0x38bdf8, 1.25);
    rimCyan.position.set(-4.0, 3.0, -3.2);
    this.scene.add(rimCyan);

    const rimAmber = new THREE.PointLight(0xf59e0b, 1.6, 12);
    rimAmber.position.set(2.2, 0.7, 2.2);
    this.scene.add(rimAmber);

    // Sleek glowing military holographic pedestal
    this.pedestalGroup = new THREE.Group();
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x141b29,
      metalness: 0.85,
      roughness: 0.28,
    });
    const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.34, 0.14, 36), baseMat);
    baseDisc.position.y = -0.07;
    this.pedestalGroup.add(baseDisc);

    const innerPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.96, 1.0, 0.03, 32),
      new THREE.MeshStandardMaterial({ color: 0x0b101a, metalness: 0.7, roughness: 0.4 })
    );
    innerPlate.position.y = 0.015;
    this.pedestalGroup.add(innerPlate);

    this.holoRingOuter = new THREE.Mesh(
      new THREE.RingGeometry(1.06, 1.14, 48),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      })
    );
    this.holoRingOuter.rotation.x = -Math.PI / 2;
    this.holoRingOuter.position.y = 0.022;
    this.pedestalGroup.add(this.holoRingOuter);

    this.holoRingInner = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 0.90, 6),
      new THREE.MeshBasicMaterial({
        color: 0xf5b731,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      })
    );
    this.holoRingInner.rotation.x = -Math.PI / 2;
    this.holoRingInner.position.y = 0.025;
    this.pedestalGroup.add(this.holoRingInner);

    this.scene.add(this.pedestalGroup);

    this.avatar = null;
    this.turntableYaw = Math.PI + 0.35; // Character faces slightly toward camera (playerAvatar faces -Z -> PI turns toward +Z camera!)
    this.isDragging = false;
    this.lastDragX = 0;
    this.stageEl = null;
  }

  bindDomElement(el) {
    this.stageEl = el;
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.lastDragX = e.clientX;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastDragX;
      this.lastDragX = e.clientX;
      this.turntableYaw += dx * 0.011;
    });
    window.addEventListener('pointerup', () => {
      this.isDragging = false;
    });
  }

  attachAvatar(playerAvatar) {
    this.avatar = playerAvatar;
    if (!playerAvatar) return;
    if (playerAvatar.root.parent !== this.scene) {
      this.scene.add(playerAvatar.root);
    }
    playerAvatar.setVisible(true);
    playerAvatar.resetPose(ZERO_POS, this.turntableYaw);
  }

  detachAvatar(targetScene) {
    if (!this.avatar) return;
    if (targetScene && this.avatar.root.parent !== targetScene) {
      targetScene.add(this.avatar.root);
    }
    this.avatar.setVisible(false);
  }

  update(dt, elapsed) {
    if (!this.isDragging) {
      this.turntableYaw += dt * 0.34;
    }
    this.holoRingInner.rotation.z = elapsed * 0.5;
    this.holoRingOuter.material.opacity = 0.62 + Math.sin(elapsed * 2.8) * 0.16;

    if (this.avatar && this.avatar.root.parent === this.scene) {
      this.avatar.setVisible(true);
      this.avatar.update(dt, ZERO_POS, this.turntableYaw, ZERO_VEL, true, false, 0, false, 0);
      // Adjust camera framing smoothly for Kaiju/Quadruped vs Biped characters
      const def = this.avatar.activeDef;
      const targetZ = def && def.rigStyle === 'quadruped' ? 5.2 : def && def.rigStyle === 'kaiju' ? 4.8 : 4.1;
      const targetY = def && def.targetHeight ? def.targetHeight * 0.56 : 1.1;
      this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, targetZ, Math.min(1, dt * 6));
      this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, targetY + 0.35, Math.min(1, dt * 6));
      this.camera.lookAt(0, targetY * 0.92, 0);
    }
  }

  renderIntoElement(renderer) {
    if (!this.stageEl) return;
    const rect = this.stageEl.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;

    const fullW = window.innerWidth;
    const fullH = window.innerHeight;
    const left = Math.max(0, Math.floor(rect.left));
    const width = Math.min(fullW - left, Math.floor(rect.width));
    const height = Math.floor(rect.height);
    const bottom = Math.max(0, Math.floor(fullH - rect.bottom));
    if (width <= 0 || height <= 0) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    renderer.setScissorTest(true);
    renderer.setViewport(left, bottom, width, height);
    renderer.setScissor(left, bottom, width, height);
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, fullW, fullH);
  }
}

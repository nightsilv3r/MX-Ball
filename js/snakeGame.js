import * as THREE from 'three';
import { createMXSphereModel } from './sphereMesh.js';

const BEST_SCORE_KEY = 'mx_snake_best_v1';

/**
 * Full-screen 3D Rolling Snake Game:
 * - The player's hot-pink 26-key MX sphere is the snake's head.
 * - Moves ONLY when you roll it (Arrow keys, pointer drag, or A–Z / ESP32 switches)
 *   so physical desk rolling maps 1-to-1 to the snake's movement.
 * - Eating neon food orbs grows a matching hot-pink & black segmented tail behind the sphere.
 * - Colliding with the arena boundary or your own tail ends the run.
 */
export class SnakeGame {
  constructor(container, engine, calibration, hudElements) {
    this.container = container;
    this.engine = engine;
    this.calibration = calibration;
    this.hud = hudElements;

    this.arenaHalf = 13.5; // 27 x 27 world-unit arena
    this.headRadius = 0.92;
    this.segmentSpacing = 1.05;

    this.pos = new THREE.Vector3(0, 0, 0);
    this.heading = 0; // radians, 0 = +X
    this.prevEnginePos = new THREE.Vector3();

    this.score = 0;
    this.bestScore = Number(localStorage.getItem(BEST_SCORE_KEY) || 0);
    this.tailLength = 0;
    this.gameOver = false;
    this.paused = false;

    // Dense path history for smooth tail following
    this.pathHistory = []; // [{x, z}]
    this.tailMeshes = [];
    this.foods = [];

    // Pointer drag-to-roll joystick
    this.dragging = false;
    this.dragOrigin = null;
    this.dragVector = { x: 0, z: 0 };

    this._initThree();
    this._bindPointer();
    this.resetGame();

    this._resizeObserver = new ResizeObserver(() => this.resize());
    this._resizeObserver.observe(container);
  }

  _initThree() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#7ec8f2');
    this.scene.fog = new THREE.Fog('#a9dcf7', 26, 62);

    const w = this.container.clientWidth || 960;
    const h = this.container.clientHeight || 640;

    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 120);
    this.camera.position.set(0, 15, 13);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // Bright sunny daylight lighting
    this.scene.add(new THREE.HemisphereLight(0xdff4ff, 0x3a7d34, 0.95));

    this.dirLight = new THREE.DirectionalLight(0xfff6dc, 1.55);
    this.dirLight.position.set(14, 24, 14);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(512, 512);
    const d = 22;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.scene.add(this.dirLight);

    this._buildArena();

    // MX Sphere head
    this.sphereModel = createMXSphereModel(0.9);
    this.accentColor = new THREE.Color('#ff2e88');
    this.scene.add(this.sphereModel.root);

    // Ground heading indicator
    this.headingGroup = new THREE.Group();
    this.headingGroup.position.y = 0.055;
    this.scene.add(this.headingGroup);

    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(1.3, 0);
    arrowShape.lineTo(0.92, 0.25);
    arrowShape.lineTo(1.0, 0.08);
    arrowShape.lineTo(0.8, 0.08);
    arrowShape.lineTo(0.8, -0.08);
    arrowShape.lineTo(1.0, -0.08);
    arrowShape.lineTo(0.92, -0.25);
    arrowShape.closePath();
    const arrowMesh = new THREE.Mesh(
      new THREE.ShapeGeometry(arrowShape),
      new THREE.MeshBasicMaterial({ color: 0xff2e88, side: THREE.DoubleSide })
    );
    arrowMesh.rotation.x = -Math.PI / 2;
    this.headingGroup.add(arrowMesh);

    // Shared tail segment geometries & materials matching the hot-pink + black MX head
    this.tailGroup = new THREE.Group();
    this.scene.add(this.tailGroup);
    this.segBodyGeo = new THREE.SphereGeometry(0.64, 16, 12);
    this.segBodyMat = new THREE.MeshStandardMaterial({
      color: 0xe82775,
      roughness: 0.45,
      metalness: 0.08,
    });
    this.segBandGeo = new THREE.TorusGeometry(0.64, 0.055, 6, 20);
    this.segBandMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.55,
      metalness: 0.15,
    });
    this.segStudGeo = new THREE.BoxGeometry(0.26, 0.14, 0.26);
    this.segStudMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.5,
      metalness: 0.12,
    });

    // Shared apple geometries & materials (zero per-spawn allocation)
    this.appleBodyGeo = new THREE.SphereGeometry(0.46, 14, 12);
    this.appleBodyMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.25, metalness: 0.08 });
    this.appleStemGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.26, 6);
    this.appleStemMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
    this.appleLeafGeo = new THREE.SphereGeometry(0.16, 8, 6);
    this.appleLeafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.6 });
    this.appleRingGeo = new THREE.RingGeometry(0.42, 0.54, 20);
    this.appleRingMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });

    // Food group
    this.foodGroup = new THREE.Group();
    this.scene.add(this.foodGroup);
  }

  _buildArena() {
    const size = this.arenaHalf * 2;

    // Procedural sunlit checkerboard lawn grass texture
    const grassCanvas = document.createElement('canvas');
    grassCanvas.width = 256;
    grassCanvas.height = 256;
    const gctx = grassCanvas.getContext('2d');
    const tile = 128;
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        gctx.fillStyle = (x + y) % 2 === 0 ? '#56b847' : '#4aa63c';
        gctx.fillRect(x * tile, y * tile, tile, tile);
      }
    }
    // Subtle grass speckles
    for (let i = 0; i < 600; i++) {
      gctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(20,70,15,0.08)';
      gctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    }
    const grassTex = new THREE.CanvasTexture(grassCanvas);
    grassTex.wrapS = THREE.RepeatWrapping;
    grassTex.wrapT = THREE.RepeatWrapping;
    grassTex.repeat.set(7, 7);
    grassTex.colorSpace = THREE.SRGBColorSpace;

    // Surrounding sunlit meadow outside the fence
    const meadow = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140),
      new THREE.MeshStandardMaterial({ color: 0x3d8f34, roughness: 0.95 })
    );
    meadow.rotation.x = -Math.PI / 2;
    meadow.position.y = -0.35;
    this.scene.add(meadow);

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(size + 1.2, 0.4, size + 1.2),
      new THREE.MeshStandardMaterial({
        map: grassTex,
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    floor.position.y = -0.2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Warm wooden garden fence around the grassy arena
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xa1622e,
      roughness: 0.85,
      metalness: 0.05,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xc27d42,
      roughness: 0.78,
    });

    const wallH = 0.85;
    const thick = 0.55;
    const specs = [
      { x: 0, z: -this.arenaHalf - thick / 2, w: size + thick * 2, d: thick },
      { x: 0, z: this.arenaHalf + thick / 2, w: size + thick * 2, d: thick },
      { x: -this.arenaHalf - thick / 2, z: 0, w: thick, d: size },
      { x: this.arenaHalf + thick / 2, z: 0, w: thick, d: size },
    ];

    for (const s of specs) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(s.w, wallH, s.d), woodMat);
      wall.position.set(s.x, wallH / 2, s.z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.scene.add(wall);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.08, 0.12, s.d + 0.08), capMat);
      rail.position.set(s.x, wallH + 0.06, s.z);
      rail.castShadow = true;
      this.scene.add(rail);
    }
  }

  _bindPointer() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      if (this.gameOver) return;
      this.dragging = true;
      this.dragOrigin = { x: e.clientX, y: e.clientY };
      this.dragVector = { x: 0, z: 0 };
      dom.setPointerCapture(e.pointerId);
    });

    dom.addEventListener('pointermove', (e) => {
      if (!this.dragging || !this.dragOrigin) return;
      const dx = e.clientX - this.dragOrigin.x;
      const dy = e.clientY - this.dragOrigin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        const clamped = Math.min(1, dist / 65);
        this.dragVector.x = (dx / dist) * clamped;
        this.dragVector.z = (dy / dist) * clamped;
      } else {
        this.dragVector.x = 0;
        this.dragVector.z = 0;
      }
    });

    const endDrag = (e) => {
      this.dragging = false;
      this.dragOrigin = null;
      this.dragVector = { x: 0, z: 0 };
      if (dom.hasPointerCapture(e.pointerId)) {
        dom.releasePointerCapture(e.pointerId);
      }
    };
    dom.addEventListener('pointerup', endDrag);
    dom.addEventListener('pointercancel', endDrag);
  }

  resetGame() {
    this.pos.set(0, 0, 0);
    this.heading = 0;
    this.score = 0;
    this.tailLength = 0;
    this.gameOver = false;
    this.paused = false;

    this.prevEnginePos.copy(this.engine.position);

    // Seed initial path behind the sphere so tail starts cleanly extended
    this.pathHistory = [];
    for (let i = 0; i < 60; i++) {
      this.pathHistory.push({ x: -i * 0.14, z: 0 });
    }

    // Clear existing tail & food meshes
    while (this.tailGroup.children.length > 0) {
      this.tailGroup.remove(this.tailGroup.children[0]);
    }
    this.tailMeshes = [];

    while (this.foodGroup.children.length > 0) {
      this.foodGroup.remove(this.foodGroup.children[0]);
    }
    this.foods = [];

    this._ensureTailMeshes();
    this._layoutTailSegments();
    for (let i = 0; i < 3; i++) {
      this._spawnFood();
    }

    if (this.hud.overOverlay) this.hud.overOverlay.hidden = true;
    this._updateHud();
  }

  syncEngineOrigin() {
    this.prevEnginePos.copy(this.engine.position);
  }

  togglePause() {
    if (this.gameOver) return false;
    this.paused = !this.paused;
    return this.paused;
  }

  _createTailSegment() {
    const seg = new THREE.Group();

    const sphere = new THREE.Mesh(this.segBodyGeo, this.segBodyMat);
    sphere.castShadow = true;
    sphere.receiveShadow = true;
    seg.add(sphere);

    const band = new THREE.Mesh(this.segBandGeo, this.segBandMat);
    band.rotation.y = Math.PI / 2;
    seg.add(band);

    const topStud = new THREE.Mesh(this.segStudGeo, this.segStudMat);
    topStud.position.y = 0.64;
    seg.add(topStud);

    return seg;
  }

  _ensureTailMeshes() {
    while (this.tailMeshes.length < this.tailLength) {
      const seg = this._createTailSegment();
      seg.position.set(this.pos.x, 0.54, this.pos.z);
      this.tailGroup.add(seg);
      this.tailMeshes.push(seg);
    }
  }

  _layoutTailSegments() {
    this._ensureTailMeshes();
    let distAccum = 0;
    let pathIdx = 0;
    for (let s = 0; s < this.tailMeshes.length; s++) {
      const targetDist = (s + 1) * this.segmentSpacing;
      while (pathIdx < this.pathHistory.length - 1 && distAccum < targetDist) {
        const p0 = this.pathHistory[pathIdx];
        const p1 = this.pathHistory[pathIdx + 1];
        distAccum += Math.hypot(p1.x - p0.x, p1.z - p0.z);
        pathIdx++;
      }
      const pt = this.pathHistory[Math.min(pathIdx, this.pathHistory.length - 1)];
      const prevPt = this.pathHistory[Math.max(0, pathIdx - 1)];
      const seg = this.tailMeshes[s];
      seg.position.x = pt.x;
      seg.position.z = pt.z;

      // Orient segment band along the tail curve
      const segDx = prevPt.x - pt.x;
      const segDz = prevPt.z - pt.z;
      if (Math.hypot(segDx, segDz) > 1e-4) {
        seg.rotation.y = -Math.atan2(segDz, segDx);
      }

      // Gently taper toward the tip of the tail
      const ratio = s / Math.max(1, this.tailMeshes.length - 1);
      const scale = 1.0 - ratio * 0.42;
      seg.scale.setScalar(scale);
      seg.position.y = 0.64 * scale;
    }
  }

  _spawnFood() {
    const pad = 2.0;
    const range = (this.arenaHalf - pad) * 2;
    let x = 0;
    let z = 0;

    for (let tries = 0; tries < 25; tries++) {
      x = (Math.random() - 0.5) * range;
      z = (Math.random() - 0.5) * range;
      if (Math.hypot(x - this.pos.x, z - this.pos.z) > 3.2) break;
    }

    const group = new THREE.Group();
    group.position.set(x, 0, z);

    // Shiny 3D red apple with brown stem and green leaf (reusing shared geometries/materials)
    const appleGroup = new THREE.Group();
    appleGroup.position.y = 0.62;

    const appleBody = new THREE.Mesh(this.appleBodyGeo, this.appleBodyMat);
    appleBody.scale.set(1.04, 0.92, 1.04);
    appleBody.castShadow = true;
    appleGroup.add(appleBody);

    const stem = new THREE.Mesh(this.appleStemGeo, this.appleStemMat);
    stem.position.set(0, 0.44, 0);
    stem.rotation.z = 0.18;
    appleGroup.add(stem);

    const leaf = new THREE.Mesh(this.appleLeafGeo, this.appleLeafMat);
    leaf.scale.set(1.3, 0.35, 0.7);
    leaf.position.set(0.14, 0.48, 0);
    leaf.rotation.z = -0.35;
    appleGroup.add(leaf);

    group.add(appleGroup);

    const ring = new THREE.Mesh(this.appleRingGeo, this.appleRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    group.add(ring);

    this.foodGroup.add(group);
    this.foods.push({ group, orb: appleGroup, ring, x, z, phase: Math.random() * Math.PI * 2 });
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _triggerGameOver(reason) {
    this.gameOver = true;
    this.endTimestamp = performance.now();
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      try {
        localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
      } catch {
        // Ignore storage errors
      }
    }
    this._updateHud();
    if (this.hud.overOverlay) {
      this.hud.overStats.textContent = `${reason} · Score: ${this.score} · Length: ${this.tailLength} · Best: ${this.bestScore}`;
      this.hud.overOverlay.hidden = false;
    }
  }

  tryContinue() {
    if (!this.gameOver) return false;
    if (performance.now() - (this.endTimestamp || 0) < 450) return false;
    this.resetGame();
    return true;
  }

  updateAndRender(dt, continuousInput) {
    const combinedInput = {
      x: continuousInput.x + this.dragVector.x,
      z: continuousInput.z + this.dragVector.z,
    };

    if (!this.gameOver && !this.paused) {
      // Advance shared RollingEngine purely from user rolling (including 3D popover drag!)
      this.engine.update(dt, combinedInput);

      const moveScale = 1.85;
      const dx = (this.engine.position.x - this.prevEnginePos.x) * moveScale;
      const dz = (this.engine.position.z - this.prevEnginePos.z) * moveScale;
      this.prevEnginePos.copy(this.engine.position);
      const moved = Math.hypot(dx, dz);

      if (moved > 1e-4) {
        this.pos.x += dx;
        this.pos.z += dz;
        this.heading = Math.atan2(dz, dx);

        // Record dense path history for tail segments
        const headPt = this.pathHistory[0];
        if (!headPt || Math.hypot(this.pos.x - headPt.x, this.pos.z - headPt.z) > 0.1) {
          this.pathHistory.unshift({ x: this.pos.x, z: this.pos.z });
          const maxHistory = Math.max(80, this.tailLength * 16);
          if (this.pathHistory.length > maxHistory) {
            this.pathHistory.length = maxHistory;
          }
        }

        this._layoutTailSegments();

        // Check arena boundary collision
        const limit = this.arenaHalf - this.headRadius;
        if (Math.abs(this.pos.x) > limit || Math.abs(this.pos.z) > limit) {
          this._triggerGameOver('Hit the arena wall!');
        }

        // Check self-tail collision (skip first 4 neck segments)
        if (!this.gameOver) {
          for (let s = 4; s < this.tailMeshes.length; s++) {
            const seg = this.tailMeshes[s];
            if (Math.hypot(this.pos.x - seg.position.x, this.pos.z - seg.position.z) < 0.85) {
              this._triggerGameOver('Rolled into your own tail!');
              break;
            }
          }
        }

        // Check food pickups
        if (!this.gameOver) {
          for (let i = this.foods.length - 1; i >= 0; i--) {
            const f = this.foods[i];
            if (Math.hypot(this.pos.x - f.x, this.pos.z - f.z) < 1.15) {
              this.foodGroup.remove(f.group);
              this.foods.splice(i, 1);
              this.score += 10;
              this.tailLength += 1;
              if (this.score > this.bestScore) {
                this.bestScore = this.score;
              }
              this._layoutTailSegments();
              this._spawnFood();
              this._updateHud();
            }
          }
        }
      }
    }

    // Animate food orbs
    const t = performance.now() * 0.003;
    for (const f of this.foods) {
      f.orb.rotation.y = t + f.phase;
      f.orb.position.y = 0.72 + Math.sin(t * 2 + f.phase) * 0.14;
      const pulse = 1 + Math.sin(t * 2.5 + f.phase) * 0.12;
      f.ring.scale.setScalar(pulse);
    }

    // Update MX sphere head & heading arrow
    this.sphereModel.root.position.x = this.pos.x;
    this.sphereModel.root.position.z = this.pos.z;
    this.sphereModel.body.quaternion.copy(this.engine.quaternion);
    this.sphereModel.updateKeycaps(this.engine.contactKeys, this.accentColor, dt);

    // Bottom-of-screen letter indicator + HUD
    const activeLetters = [...this.engine.contactKeys].map((id) =>
      this.calibration.getLetterForSlot(id)
    );
    const label = activeLetters.length ? activeLetters.join(' · ') : '—';
    if (this.hud.keys) this.hud.keys.textContent = label;
    if (this.hud.bottomLetter) {
      this.hud.bottomLetter.textContent = label;
      this.hud.bottomLetter.classList.toggle('active', activeLetters.length > 0);
    }

    this.headingGroup.position.x = this.pos.x;
    this.headingGroup.position.z = this.pos.z;
    this.headingGroup.rotation.y = -this.heading;

    // Smooth elevated camera following the snake
    const camLerp = Math.min(1, dt * 5.5);
    this.camera.position.x += (this.pos.x * 0.65 - this.camera.position.x) * camLerp;
    this.camera.position.y += (12.8 - this.camera.position.y) * camLerp;
    this.camera.position.z += (this.pos.z * 0.65 + 11.0 - this.camera.position.z) * camLerp;
    this.camera.lookAt(this.pos.x * 0.55, 0.45, this.pos.z * 0.55);

    this.renderer.render(this.scene, this.camera);
  }

  _updateHud() {
    if (this.hud.score) this.hud.score.textContent = String(this.score);
    if (this.hud.length) this.hud.length.textContent = String(this.tailLength);
    if (this.hud.best) this.hud.best.textContent = String(this.bestScore);
  }
}

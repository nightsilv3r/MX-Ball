import * as THREE from 'three';
import { createMXSphereModel } from './sphereMesh.js';

const BEST_SCORE_KEY = 'mx_asteroids_best_v1';

/**
 * Generates a craggy, faceted 3D asteroid geometry by perturbing dodecahedron vertices.
 */
function createAsteroidGeometry(radius) {
  const geo = new THREE.DodecahedronGeometry(radius, 1);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const seen = new Map();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)}`;
    let scale = seen.get(key);
    if (scale === undefined) {
      scale = 0.78 + Math.random() * 0.42;
      seen.set(key, scale);
    }
    v.multiplyScalar(scale);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Full-screen 3D Space Asteroid Dodger:
 * - Roll your MX sphere across a deep-space starfield to dodge incoming tumbling 3D asteroids.
 * - Moves 1:1 with user rolling (Arrow keys, drag, or A–Z / Bluetooth HID switches).
 * - Collect cyan Shield Cores for +50 bonus points and a 1-hit protective energy shield.
 */
export class SpaceGame {
  constructor(container, engine, calibration, hudElements) {
    this.container = container;
    this.engine = engine;
    this.calibration = calibration;
    this.hud = hudElements;

    this.boundX = 13.5;
    this.boundZ = 9.0;
    this.playerRadius = 0.85;

    this.pos = new THREE.Vector3(0, 0, 0);
    this.heading = -Math.PI / 2; // defaults straight up toward incoming asteroids
    this.prevEnginePos = new THREE.Vector3();

    this.elapsedTime = 0;
    this.bonusScore = 0;
    this.score = 0;
    this.bestScore = Number(localStorage.getItem(BEST_SCORE_KEY) || 0);
    this.hasShield = false;
    this.blasterTimer = 0;
    this.fireCooldown = 0;
    this.invulnTimer = 0;
    this.gameOver = false;
    this.paused = false;

    this.asteroids = [];
    this.powerups = []; // [{mesh, kind: 'shield'|'blaster', vz, phase}]
    this.lasers = []; // [{mesh, vx, vz, life}]
    this.bursts = []; // [{mesh, age, maxAge}]
    this.spawnTimer = 0;
    this.powerupSpawnTimer = 5;

    // Pointer drag-to-roll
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
    this.scene.background = new THREE.Color('#05070f');
    this.scene.fog = new THREE.Fog('#05070f', 26, 68);

    const w = this.container.clientWidth || 960;
    const h = this.container.clientHeight || 640;

    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 140);
    this.camera.position.set(0, 17.5, 10.5);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.container.appendChild(this.renderer.domElement);

    // Space lighting (cool starlight + warm sun rim)
    this.scene.add(new THREE.AmbientLight(0x94a3b8, 0.65));

    const sun = new THREE.DirectionalLight(0xfff1d6, 1.5);
    sun.position.set(16, 20, 10);
    this.scene.add(sun);

    const nebulaRim = new THREE.DirectionalLight(0x818cf8, 0.85);
    nebulaRim.position.set(-14, 6, -12);
    this.scene.add(nebulaRim);

    // Deep-space streaming starfield
    const starCount = 750;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 76;
      starPositions[i * 3 + 1] = -2 - Math.random() * 24;
      starPositions[i * 3 + 2] = (Math.random() - 0.5) * 56;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.starPoints = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.22, transparent: true, opacity: 0.85 })
    );
    this.scene.add(this.starPoints);

    // Subtle holographic flight boundary frame so player knows the dodge zone
    const borderGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-this.boundX, 0, -this.boundZ),
      new THREE.Vector3(this.boundX, 0, -this.boundZ),
      new THREE.Vector3(this.boundX, 0, this.boundZ),
      new THREE.Vector3(-this.boundX, 0, this.boundZ),
      new THREE.Vector3(-this.boundX, 0, -this.boundZ),
    ]);
    const borderLine = new THREE.Line(
      borderGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28 })
    );
    this.scene.add(borderLine);

    // Player MX Sphere
    this.sphereModel = createMXSphereModel(0.78);
    this.sphereModel.root.position.y = 0;
    this.accentColor = new THREE.Color('#ff2e88');
    this.scene.add(this.sphereModel.root);

    // Optional translucent cyan energy shield bubble around player
    this.shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.12, 24, 18),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.24,
        wireframe: true,
        depthWrite: false,
      })
    );
    this.shieldMesh.visible = false;
    this.sphereModel.root.add(this.shieldMesh);

    this.asteroidGroup = new THREE.Group();
    this.scene.add(this.asteroidGroup);

    this.orbGroup = new THREE.Group();
    this.scene.add(this.orbGroup);

    this.laserGroup = new THREE.Group();
    this.scene.add(this.laserGroup);

    this.burstGroup = new THREE.Group();
    this.scene.add(this.burstGroup);

    // Subtle blaster aura ring + aim chevron showing current firing direction
    this.blasterAura = new THREE.Group();
    const auraRing = new THREE.Mesh(
      new THREE.RingGeometry(1.0, 1.15, 32),
      new THREE.MeshBasicMaterial({
        color: 0xff2e88,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      })
    );
    auraRing.rotation.x = -Math.PI / 2;
    this.blasterAura.add(auraRing);

    const aimShape = new THREE.Shape();
    aimShape.moveTo(1.55, 0);
    aimShape.lineTo(1.18, 0.24);
    aimShape.lineTo(1.26, 0);
    aimShape.lineTo(1.18, -0.24);
    aimShape.closePath();
    const aimMesh = new THREE.Mesh(
      new THREE.ShapeGeometry(aimShape),
      new THREE.MeshBasicMaterial({ color: 0xff4da6, side: THREE.DoubleSide, depthWrite: false })
    );
    aimMesh.rotation.x = -Math.PI / 2;
    aimMesh.position.y = 0.02;
    this.blasterAura.add(aimMesh);

    this.blasterAura.visible = false;
    this.sphereModel.root.add(this.blasterAura);

    this.laserGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.95, 8);
    this.laserGeo.rotateX(Math.PI / 2);
    this.laserMat = new THREE.MeshBasicMaterial({ color: 0xff4da6 });

    // Reusable asteroid materials (varied space rock hues)
    this.rockMaterials = [
      new THREE.MeshStandardMaterial({ color: 0x6b6560, roughness: 0.92, metalness: 0.12, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x52525b, roughness: 0.88, metalness: 0.18, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x7c5e4c, roughness: 0.9, metalness: 0.1, flatShading: true }),
    ];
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
      if (dom.hasPointerCapture(e.pointerId)) dom.releasePointerCapture(e.pointerId);
    };
    dom.addEventListener('pointerup', endDrag);
    dom.addEventListener('pointercancel', endDrag);
  }

  resetGame() {
    this.pos.set(0, 0, 2);
    this.heading = -Math.PI / 2;
    this.prevEnginePos.copy(this.engine.position);

    this.elapsedTime = 0;
    this.bonusScore = 0;
    this.score = 0;
    this.hasShield = false;
    this.blasterTimer = 0;
    this.fireCooldown = 0;
    this.invulnTimer = 0;
    this.shieldMesh.visible = false;
    this.blasterAura.visible = false;
    this.gameOver = false;
    this.paused = false;
    this.spawnTimer = 0.4;
    this.powerupSpawnTimer = 5;

    while (this.asteroidGroup.children.length > 0) {
      this.asteroidGroup.remove(this.asteroidGroup.children[0]);
    }
    this.asteroids = [];

    while (this.orbGroup.children.length > 0) {
      this.orbGroup.remove(this.orbGroup.children[0]);
    }
    this.powerups = [];

    while (this.laserGroup.children.length > 0) {
      this.laserGroup.remove(this.laserGroup.children[0]);
    }
    this.lasers = [];

    while (this.burstGroup.children.length > 0) {
      this.burstGroup.remove(this.burstGroup.children[0]);
    }
    this.bursts = [];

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

  _spawnAsteroid() {
    const radius = 0.65 + Math.random() * 1.15;
    const mat = this.rockMaterials[Math.floor(Math.random() * this.rockMaterials.length)];
    const mesh = new THREE.Mesh(createAsteroidGeometry(radius), mat);

    // Spawn from top edge (most common) or sides, aimed across the arena
    const sideRoll = Math.random();
    let x, z, vx, vz;
    const speedBase = 5.2 + Math.min(8.5, this.elapsedTime * 0.16) + Math.random() * 3.0;

    if (sideRoll < 0.65) {
      // Top -> bottom
      x = (Math.random() * 2 - 1) * (this.boundX + 2);
      z = -this.boundZ - 5;
      const aimX = (Math.random() * 2 - 1) * this.boundX * 0.85;
      const dx = aimX - x;
      const dz = this.boundZ + 6 - z;
      const len = Math.hypot(dx, dz) || 1;
      vx = (dx / len) * speedBase;
      vz = (dz / len) * speedBase;
    } else if (sideRoll < 0.825) {
      // Left -> right
      x = -this.boundX - 5;
      z = (Math.random() * 2 - 1) * this.boundZ;
      vx = speedBase;
      vz = (Math.random() - 0.5) * speedBase * 0.55;
    } else {
      // Right -> left
      x = this.boundX + 5;
      z = (Math.random() * 2 - 1) * this.boundZ;
      vx = -speedBase;
      vz = (Math.random() - 0.5) * speedBase * 0.55;
    }

    mesh.position.set(x, 0, z);
    this.asteroidGroup.add(mesh);

    this.asteroids.push({
      mesh,
      radius: radius * 0.86,
      vx,
      vz,
      rotX: (Math.random() - 0.5) * 3.2,
      rotY: (Math.random() - 0.5) * 3.2,
      rotZ: (Math.random() - 0.5) * 3.2,
    });
  }

  _spawnPowerup() {
    const kind = Math.random() < 0.62 ? 'blaster' : 'shield';
    const x = (Math.random() * 2 - 1) * (this.boundX - 2.5);
    const z = -this.boundZ - 3;

    const geo =
      kind === 'blaster'
        ? new THREE.TetrahedronGeometry(0.54, 0)
        : new THREE.OctahedronGeometry(0.45, 0);
    const color = kind === 'blaster' ? 0xff2e88 : 0x38bdf8;
    const emissive = kind === 'blaster' ? 0xf97316 : 0x0ea5e9;

    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color,
        emissive,
        emissiveIntensity: 0.95,
        roughness: 0.2,
      })
    );
    mesh.position.set(x, 0, z);
    this.orbGroup.add(mesh);
    this.powerups.push({ mesh, kind, vz: 3.4, phase: Math.random() * Math.PI * 2 });
  }

  _fireAlongHeading() {
    const speed = 26;
    const vx = Math.cos(this.heading) * speed;
    const vz = Math.sin(this.heading) * speed;

    const bolt = new THREE.Mesh(this.laserGeo, this.laserMat);
    bolt.position.set(
      this.pos.x + Math.cos(this.heading) * 1.0,
      0,
      this.pos.z + Math.sin(this.heading) * 1.0
    );
    bolt.rotation.y = Math.atan2(vx, vz);
    this.laserGroup.add(bolt);
    this.lasers.push({ mesh: bolt, vx, vz, life: 1.4 });
  }

  _spawnExplosion(x, z, colorHex = 0xff7b29) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.25, 0.55, 20),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.05, z);
    this.burstGroup.add(ring);
    this.bursts.push({ mesh: ring, age: 0, maxAge: 0.42 });
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _triggerGameOver() {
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
      this.hud.overStats.textContent = `Survived ${this.elapsedTime.toFixed(1)}s · Score: ${this.score} · Best: ${this.bestScore}`;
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

    // Scroll starfield smoothly for sense of flying through space
    const starPos = this.starPoints.geometry.attributes.position;
    const starSpeed = this.paused || this.gameOver ? 1.5 : 8.5 + Math.min(10, this.elapsedTime * 0.2);
    for (let i = 0; i < starPos.count; i++) {
      let z = starPos.getZ(i) + starSpeed * dt;
      if (z > 28) z = -28;
      starPos.setZ(i, z);
    }
    starPos.needsUpdate = true;

    if (!this.gameOver && !this.paused) {
      this.elapsedTime += dt;
      this.score = Math.floor(this.elapsedTime * 10) + this.bonusScore;
      if (this.invulnTimer > 0) this.invulnTimer -= dt;

      // Move MX sphere strictly from user rolling (including 3D popover drag!)
      this.engine.update(dt, combinedInput);

      const moveScale = 2.15;
      const dx = (this.engine.position.x - this.prevEnginePos.x) * moveScale;
      const dz = (this.engine.position.z - this.prevEnginePos.z) * moveScale;
      this.prevEnginePos.copy(this.engine.position);

      if (Math.hypot(dx, dz) > 1e-4) {
        this.heading = Math.atan2(dz, dx);
      }

      this.pos.x = THREE.MathUtils.clamp(this.pos.x + dx, -this.boundX + 0.8, this.boundX - 0.8);
      this.pos.z = THREE.MathUtils.clamp(this.pos.z + dz, -this.boundZ + 0.8, this.boundZ - 0.8);

      // Spawn asteroids faster as survival time increases
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this._spawnAsteroid();
        const interval = Math.max(0.28, 0.92 - this.elapsedTime * 0.014);
        this.spawnTimer = interval;
      }

      // Spawn occasional Blaster & Shield powerups
      this.powerupSpawnTimer -= dt;
      if (this.powerupSpawnTimer <= 0) {
        this._spawnPowerup();
        this.powerupSpawnTimer = 6.5 + Math.random() * 4.5;
      }

      // Blaster firing along the direction you last rolled
      if (this.blasterTimer > 0) {
        this.blasterTimer = Math.max(0, this.blasterTimer - dt);
        this.blasterAura.visible = this.blasterTimer > 0;
        this.blasterAura.rotation.y = -this.heading;
        this.fireCooldown -= dt;
        if (this.fireCooldown <= 0) {
          this._fireAlongHeading();
          this.fireCooldown = 0.22;
        }
      }

      // Update plasma lasers & asteroid hits
      for (let i = this.lasers.length - 1; i >= 0; i--) {
        const l = this.lasers[i];
        l.mesh.position.x += l.vx * dt;
        l.mesh.position.z += l.vz * dt;
        l.life -= dt;

        let hit = false;
        for (let j = this.asteroids.length - 1; j >= 0; j--) {
          const a = this.asteroids[j];
          const d = Math.hypot(l.mesh.position.x - a.mesh.position.x, l.mesh.position.z - a.mesh.position.z);
          if (d < a.radius + 0.45) {
            this._spawnExplosion(a.mesh.position.x, a.mesh.position.z, 0xff7b29);
            this.asteroidGroup.remove(a.mesh);
            a.mesh.geometry.dispose();
            this.asteroids.splice(j, 1);
            this.bonusScore += 25;
            hit = true;
            break;
          }
        }

        if (hit || l.life <= 0) {
          this.laserGroup.remove(l.mesh);
          this.lasers.splice(i, 1);
        }
      }

      // Update asteroids & check collisions
      for (let i = this.asteroids.length - 1; i >= 0; i--) {
        const a = this.asteroids[i];
        a.mesh.position.x += a.vx * dt;
        a.mesh.position.z += a.vz * dt;
        a.mesh.rotation.x += a.rotX * dt;
        a.mesh.rotation.y += a.rotY * dt;
        a.mesh.rotation.z += a.rotZ * dt;

        // Remove if far outside arena
        if (
          Math.abs(a.mesh.position.x) > this.boundX + 9 ||
          Math.abs(a.mesh.position.z) > this.boundZ + 9
        ) {
          this.asteroidGroup.remove(a.mesh);
          a.mesh.geometry.dispose();
          this.asteroids.splice(i, 1);
          continue;
        }

        // Collision check
        const dist = Math.hypot(this.pos.x - a.mesh.position.x, this.pos.z - a.mesh.position.z);
        if (dist < this.playerRadius + a.radius && this.invulnTimer <= 0) {
          if (this.hasShield) {
            // Shield absorbs the impact and shatters the asteroid!
            this.hasShield = false;
            this.shieldMesh.visible = false;
            this.invulnTimer = 0.85;
            this._spawnExplosion(a.mesh.position.x, a.mesh.position.z, 0x38bdf8);
            this.asteroidGroup.remove(a.mesh);
            a.mesh.geometry.dispose();
            this.asteroids.splice(i, 1);
          } else {
            this._triggerGameOver();
            break;
          }
        }
      }

      // Update powerup orbs (Blaster & Shield)
      const t = performance.now() * 0.004;
      for (let i = this.powerups.length - 1; i >= 0; i--) {
        const o = this.powerups[i];
        o.mesh.position.z += o.vz * dt;
        o.mesh.rotation.y = t + o.phase;
        o.mesh.rotation.x = t * 0.6;

        if (o.mesh.position.z > this.boundZ + 5) {
          this.orbGroup.remove(o.mesh);
          this.powerups.splice(i, 1);
          continue;
        }

        if (Math.hypot(this.pos.x - o.mesh.position.x, this.pos.z - o.mesh.position.z) < 1.3) {
          if (o.kind === 'blaster') {
            this.blasterTimer = 10.0;
            this.fireCooldown = 0;
            this.blasterAura.visible = true;
            this.bonusScore += 30;
            this._spawnExplosion(o.mesh.position.x, o.mesh.position.z, 0xff2e88);
          } else {
            this.hasShield = true;
            this.shieldMesh.visible = true;
            this.bonusScore += 50;
            this._spawnExplosion(o.mesh.position.x, o.mesh.position.z, 0x38bdf8);
          }
          this.orbGroup.remove(o.mesh);
          this.powerups.splice(i, 1);
        }
      }

      // Animate explosion bursts
      for (let i = this.bursts.length - 1; i >= 0; i--) {
        const b = this.bursts[i];
        b.age += dt;
        const p = b.age / b.maxAge;
        if (p >= 1) {
          this.burstGroup.remove(b.mesh);
          b.mesh.geometry.dispose();
          b.mesh.material.dispose();
          this.bursts.splice(i, 1);
        } else {
          b.mesh.scale.setScalar(1 + p * 3.8);
          b.mesh.material.opacity = (1 - p) * 0.9;
        }
      }

      this._updateHud();
    }

    // Update MX sphere & shield spin
    this.sphereModel.root.position.x = this.pos.x;
    this.sphereModel.root.position.z = this.pos.z;
    this.sphereModel.body.quaternion.copy(this.engine.quaternion);
    this.sphereModel.updateKeycaps(this.engine.contactKeys, this.accentColor, dt);
    if (this.shieldMesh.visible) {
      this.shieldMesh.rotation.y += dt * 1.4;
      this.shieldMesh.rotation.x += dt * 0.8;
    }

    this.renderer.render(this.scene, this.camera);
  }

  _updateHud() {
    if (this.hud.score) this.hud.score.textContent = String(this.score);
    if (this.hud.time) this.hud.time.textContent = `${this.elapsedTime.toFixed(1)}s`;
    if (this.hud.best) this.hud.best.textContent = String(Math.max(this.score, this.bestScore));
    if (this.hud.shield) this.hud.shield.textContent = this.hasShield ? 'Active' : 'None';
    if (this.hud.blaster) {
      this.hud.blaster.textContent = this.blasterTimer > 0 ? `${this.blasterTimer.toFixed(1)}s` : 'Off';
    }
  }
}

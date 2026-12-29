import * as THREE from 'three';
import { createMXSphereModel } from './sphereMesh.js';

/**
 * Generates an odd-sized grid maze (1 = wall, 0 = path) using recursive backtracker,
 * then opens a few extra shortcuts so rolling feels fast and fun.
 */
function generateMazeGrid(cols, rows) {
  const grid = Array.from({ length: rows }, () => Array(cols).fill(1));
  const stack = [[1, 1]];
  grid[1][1] = 0;

  const dirs = [
    [0, -2],
    [2, 0],
    [0, 2],
    [-2, 0],
  ];

  while (stack.length > 0) {
    const [cx, cy] = stack[stack.length - 1];
    const neighbors = [];

    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx > 0 && nx < cols - 1 && ny > 0 && ny < rows - 1 && grid[ny][nx] === 1) {
        neighbors.push([nx, ny, cx + dx / 2, cy + dy / 2]);
      }
    }

    if (neighbors.length === 0) {
      stack.pop();
    } else {
      const [nx, ny, wx, wy] = neighbors[Math.floor(Math.random() * neighbors.length)];
      grid[wy][wx] = 0;
      grid[ny][nx] = 0;
      stack.push([nx, ny]);
    }
  }

  // Braid ~12% of interior walls for alternate routes
  for (let y = 2; y < rows - 2; y++) {
    for (let x = 2; x < cols - 2; x++) {
      if (grid[y][x] === 1 && Math.random() < 0.12) {
        const horizOpen = grid[y][x - 1] === 0 && grid[y][x + 1] === 0;
        const vertOpen = grid[y - 1][x] === 0 && grid[y + 1][x] === 0;
        if (horizOpen !== vertOpen) {
          grid[y][x] = 0;
        }
      }
    }
  }

  return grid;
}

export class MazeGame {
  constructor(container, engine, calibration, hudElements) {
    this.container = container;
    this.engine = engine;
    this.calibration = calibration;
    this.hud = hudElements;

    this.level = 1;
    this.cellSize = 2.9;
    this.wallHeight = 1.35;
    this.sphereRadius = 0.84; // physical collision radius in maze units

    this.cameraMode = 'chase'; // 'chase' | 'topdown'
    this.elapsedTime = 0;
    this.won = false;
    this.running = false;

    this.grid = [];
    this.cols = 7;
    this.rows = 7;
    this.wallBoxes = []; // [{minX, maxX, minZ, maxZ}]
    this.collectibles = []; // [{mesh, x, z, collected}]
    this.torches = []; // [{flame, innerFlame, light, phase}]
    this.collectedCount = 0;
    this.goalPos = new THREE.Vector3();

    this.pos = new THREE.Vector3();
    this.prevEnginePos = new THREE.Vector3();
    this.heading = 0;

    // Pointer drag-to-roll velocity vector
    this.dragging = false;
    this.dragOrigin = null;
    this.dragVector = { x: 0, z: 0 };

    // 3D Trail
    this.trailPoints = [];
    this.maxTrail = 280;

    this._initThree();
    this._bindPointer();
    this.loadLevel(1);

    this._resizeObserver = new ResizeObserver(() => this.resize());
    this._resizeObserver.observe(container);
  }

  _initThree() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#1a120b');

    const w = this.container.clientWidth || 960;
    const h = this.container.clientHeight || 640;

    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 140);
    // Strictly fixed overhead top-down orientation (zero rotation / zero gimbal flip)
    this.camera.position.set(0, 34, 0);
    this.camera.rotation.set(-Math.PI / 2, 0, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // Warm desert torchlit temple lighting
    this.scene.add(new THREE.AmbientLight(0x8c6239, 0.62));

    this.dirLight = new THREE.DirectionalLight(0xffd29d, 1.05);
    this.dirLight.position.set(10, 18, 12);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 55;
    const d = 22;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.scene.add(this.dirLight);

    const warmRim = new THREE.DirectionalLight(0xff7b29, 0.55);
    warmRim.position.set(-12, 8, -10);
    this.scene.add(warmRim);

    // Dynamic maze container
    this.mazeGroup = new THREE.Group();
    this.scene.add(this.mazeGroup);

    // Player MX sphere model
    this.sphereModel = createMXSphereModel(0.82);
    this.accentColor = new THREE.Color('#f59e0b');
    this.scene.add(this.sphereModel.root);

    // Direction ring + arrow on ground under sphere
    this.headingGroup = new THREE.Group();
    this.headingGroup.position.y = 0.04;
    this.scene.add(this.headingGroup);

    const ringGeo = new THREE.RingGeometry(0.72, 0.82, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff2e88,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    this.headingGroup.add(ring);

    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(1.25, 0);
    arrowShape.lineTo(0.88, 0.24);
    arrowShape.lineTo(0.96, 0.08);
    arrowShape.lineTo(0.78, 0.08);
    arrowShape.lineTo(0.78, -0.08);
    arrowShape.lineTo(0.96, -0.08);
    arrowShape.lineTo(0.88, -0.24);
    arrowShape.closePath();
    const arrowMesh = new THREE.Mesh(
      new THREE.ShapeGeometry(arrowShape),
      new THREE.MeshBasicMaterial({ color: 0xff2e88, side: THREE.DoubleSide, depthWrite: false })
    );
    arrowMesh.rotation.x = -Math.PI / 2;
    arrowMesh.position.y = 0.01;
    this.headingGroup.add(arrowMesh);

    // 3D floor trail
    this.trailPositions = new Float32Array(this.maxTrail * 3);
    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    this.trailGeo.setDrawRange(0, 0);
    this.trailLine = new THREE.Line(
      this.trailGeo,
      new THREE.LineBasicMaterial({ color: 0xff2e88, transparent: true, opacity: 0.75 })
    );
    this.trailLine.frustumCulled = false;
    this.scene.add(this.trailLine);
  }

  _bindPointer() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      if (this.won) return;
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

  cellToWorld(cx, cy) {
    const halfW = ((this.cols - 1) * this.cellSize) / 2;
    const halfH = ((this.rows - 1) * this.cellSize) / 2;
    return {
      x: cx * this.cellSize - halfW,
      z: cy * this.cellSize - halfH,
    };
  }

  loadLevel(levelNum) {
    this.level = levelNum;
    // Bigger mazes: 11x11 -> 13x13 -> 15x15 -> 17x17
    const size = Math.min(17, 9 + levelNum * 2);
    this.cols = size;
    this.rows = size;
    this.grid = generateMazeGrid(this.cols, this.rows);

    this.elapsedTime = 0;
    this.won = false;
    this.portalUnlocked = false;
    this.collectedCount = 0;
    this.trailPoints.length = 0;
    this.trailGeo.setDrawRange(0, 0);

    this._rebuildMazeScene();

    // Place player at start cell (1, 1)
    const start = this.cellToWorld(1, 1);
    this.pos.set(start.x, 0, start.z);
    this.prevEnginePos.copy(this.engine.position);
    this.heading = 0;

    // Snap fixed-rotation overhead camera close above the player
    this.camera.position.set(this.pos.x, 14.5, this.pos.z);
    this.camera.rotation.set(-Math.PI / 2, 0, 0);

    if (this.hud.winOverlay) this.hud.winOverlay.hidden = true;
    this._updateHud();
  }

  _createSandstoneTexture() {
    if (this._sandstoneTex) return this._sandstoneTex;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#c89b62';
    ctx.fillRect(0, 0, 256, 256);

    // Carved Egyptian stone brick courses
    ctx.strokeStyle = '#8b6234';
    ctx.lineWidth = 4;
    const rowH = 64;
    for (let row = 0; row < 4; row++) {
      const y = row * rowH;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();

      const offset = row % 2 === 0 ? 0 : 64;
      for (let x = offset; x < 256; x += 128) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + rowH);
        ctx.stroke();
      }
    }

    // Subtle sandstone grain
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,235,195,0.12)' : 'rgba(90,55,20,0.12)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this._sandstoneTex = tex;
    return tex;
  }

  _rebuildMazeScene() {
    // Clear previous maze meshes
    while (this.mazeGroup.children.length > 0) {
      this.mazeGroup.remove(this.mazeGroup.children[0]);
    }
    this.wallBoxes = [];
    this.collectibles = [];
    this.torches = [];

    const totalW = this.cols * this.cellSize;
    const totalH = this.rows * this.cellSize;

    // Warm desert sand floor
    const floorGeo = new THREE.BoxGeometry(totalW + 2.5, 0.4, totalH + 2.5);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x9c7444,
      roughness: 0.94,
      metalness: 0.04,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.2;
    floor.receiveShadow = true;
    this.mazeGroup.add(floor);

    // Carved Egyptian sandstone walls + dark gold cornice cap
    const sandstoneTex = this._createSandstoneTexture();
    const wallGeo = new THREE.BoxGeometry(this.cellSize, this.wallHeight, this.cellSize);
    const wallMat = new THREE.MeshStandardMaterial({
      map: sandstoneTex,
      roughness: 0.85,
      metalness: 0.06,
    });
    const capGeo = new THREE.BoxGeometry(this.cellSize * 0.98, 0.12, this.cellSize * 0.98);
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xa67c46,
      roughness: 0.8,
    });

    // Wall torch geometries & materials
    const sconceGeo = new THREE.CylinderGeometry(0.08, 0.05, 0.42, 8);
    const sconceMat = new THREE.MeshStandardMaterial({ color: 0x4a3520, roughness: 0.7, metalness: 0.4 });
    const flameOuterGeo = new THREE.ConeGeometry(0.18, 0.52, 8);
    const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a });
    const flameInnerGeo = new THREE.ConeGeometry(0.1, 0.34, 8);
    const flameInnerMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });

    const openCells = [];
    const halfCell = this.cellSize / 2;
    let torchLightCount = 0;

    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const wPos = this.cellToWorld(x, y);
        if (this.grid[y][x] === 1) {
          const wall = new THREE.Mesh(wallGeo, wallMat);
          wall.position.set(wPos.x, this.wallHeight / 2, wPos.z);
          wall.castShadow = true;
          wall.receiveShadow = true;
          this.mazeGroup.add(wall);

          const cap = new THREE.Mesh(capGeo, capMat);
          cap.position.set(wPos.x, this.wallHeight + 0.06, wPos.z);
          this.mazeGroup.add(cap);

          this.wallBoxes.push({
            minX: wPos.x - halfCell,
            maxX: wPos.x + halfCell,
            minZ: wPos.z - halfCell,
            maxZ: wPos.z + halfCell,
          });

          // Mount flickering wall fires on select walls bordering open corridors
          if ((x + y) % 3 === 0) {
            const adjDirs = [
              { dx: 0, dz: 1 },
              { dx: 1, dz: 0 },
              { dx: 0, dz: -1 },
              { dx: -1, dz: 0 },
            ];
            for (const dir of adjDirs) {
              const nx = x + dir.dx;
              const ny = y + dir.dz;
              if (nx > 0 && nx < this.cols - 1 && ny > 0 && ny < this.rows - 1 && this.grid[ny][nx] === 0) {
                const tx = wPos.x + dir.dx * (halfCell + 0.12);
                const tz = wPos.z + dir.dz * (halfCell + 0.12);

                const torchGroup = new THREE.Group();
                torchGroup.position.set(tx, this.wallHeight * 0.72, tz);

                const sconce = new THREE.Mesh(sconceGeo, sconceMat);
                sconce.position.y = -0.18;
                torchGroup.add(sconce);

                const flame = new THREE.Mesh(flameOuterGeo, flameOuterMat);
                flame.position.y = 0.22;
                torchGroup.add(flame);

                const innerFlame = new THREE.Mesh(flameInnerGeo, flameInnerMat);
                innerFlame.position.y = 0.16;
                torchGroup.add(innerFlame);

                // Attach real warm flickering PointLights to up to 6 torches for smooth 60fps
                let light = null;
                if (torchLightCount < 6) {
                  light = new THREE.PointLight(0xff7b29, 3.2, 8.5, 1.8);
                  light.position.y = 0.35;
                  torchGroup.add(light);
                  torchLightCount++;
                }

                this.mazeGroup.add(torchGroup);
                this.torches.push({
                  flame,
                  innerFlame,
                  light,
                  phase: Math.random() * Math.PI * 2,
                });
                break;
              }
            }
          }
        } else if (!(x === 1 && y === 1) && !(x === this.cols - 2 && y === this.rows - 2)) {
          openCells.push({ x: wPos.x, z: wPos.z });
        }
      }
    }

    // Start pad glow
    const startW = this.cellToWorld(1, 1);
    const startPad = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.95, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    startPad.rotation.x = -Math.PI / 2;
    startPad.position.set(startW.x, 0.03, startW.z);
    this.mazeGroup.add(startPad);

    // Goal Portal at bottom-right corner (starts locked until all gems are collected)
    const goalW = this.cellToWorld(this.cols - 2, this.rows - 2);
    this.goalPos.set(goalW.x, 0, goalW.z);

    this.goalGroup = new THREE.Group();
    this.goalGroup.position.set(goalW.x, 0.05, goalW.z);

    this.portalBaseMat = new THREE.MeshBasicMaterial({
      color: 0x64748b,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const portalBase = new THREE.Mesh(new THREE.CircleGeometry(1.05, 32), this.portalBaseMat);
    portalBase.rotation.x = -Math.PI / 2;
    this.goalGroup.add(portalBase);

    this.portalRingMat = new THREE.MeshStandardMaterial({
      color: 0x78716c,
      emissive: 0x44403c,
      emissiveIntensity: 0.3,
    });
    this.portalRingOuter = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.09, 12, 36),
      this.portalRingMat
    );
    this.portalRingOuter.rotation.x = Math.PI / 2;
    this.portalRingOuter.position.y = 0.25;
    this.goalGroup.add(this.portalRingOuter);

    this.portalBeaconMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: 0x475569,
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });
    this.portalBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), this.portalBeaconMat);
    this.portalBeacon.position.y = 0.7;
    this.goalGroup.add(this.portalBeacon);
    this.mazeGroup.add(this.goalGroup);

    // Scatter collectible golden relics in open cells
    const gemCount = Math.min(openCells.length, 6 + this.level * 2);
    for (let i = openCells.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [openCells[i], openCells[j]] = [openCells[j], openCells[i]];
    }

    const gemGeo = new THREE.OctahedronGeometry(0.32, 0);
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.4,
    });

    for (let i = 0; i < gemCount; i++) {
      const cell = openCells[i];
      const mesh = new THREE.Mesh(gemGeo, gemMat.clone());
      mesh.position.set(cell.x, 0.72, cell.z);
      mesh.castShadow = true;
      this.mazeGroup.add(mesh);
      this.collectibles.push({
        mesh,
        x: cell.x,
        z: cell.z,
        collected: false,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  toggleCameraMode() {
    this.cameraMode = this.cameraMode === 'chase' ? 'topdown' : 'chase';
    return this.cameraMode;
  }

  syncEngineOrigin() {
    this.prevEnginePos.copy(this.engine.position);
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _resolveWallCollisions() {
    const r = this.sphereRadius;
    // Run 2 iterations for clean corner sliding
    for (let iter = 0; iter < 2; iter++) {
      for (const box of this.wallBoxes) {
        const closestX = Math.max(box.minX, Math.min(this.pos.x, box.maxX));
        const closestZ = Math.max(box.minZ, Math.min(this.pos.z, box.maxZ));
        const dx = this.pos.x - closestX;
        const dz = this.pos.z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < r * r) {
          const dist = Math.sqrt(distSq);
          if (dist > 1e-5) {
            const overlap = r - dist;
            this.pos.x += (dx / dist) * overlap;
            this.pos.z += (dz / dist) * overlap;
          } else {
            // Center inside wall fallback: push along smallest penetration axis
            const penLeft = Math.abs(this.pos.x - box.minX);
            const penRight = Math.abs(box.maxX - this.pos.x);
            const penTop = Math.abs(this.pos.z - box.minZ);
            const penBottom = Math.abs(box.maxZ - this.pos.z);
            const minPen = Math.min(penLeft, penRight, penTop, penBottom);
            if (minPen === penLeft) this.pos.x = box.minX - r;
            else if (minPen === penRight) this.pos.x = box.maxX + r;
            else if (minPen === penTop) this.pos.z = box.minZ - r;
            else this.pos.z = box.maxZ + r;
          }
        }
      }
    }
  }

  updateAndRender(dt, continuousInput) {
    // Combine arrow keys + pointer drag joystick
    const combinedInput = {
      x: continuousInput.x + this.dragVector.x,
      z: continuousInput.z + this.dragVector.z,
    };

    if (!this.won) {
      this.elapsedTime += dt;

      // Advance shared RollingEngine (captures A-Z switches, arrows, drag, AND 3D popover drag!)
      this.engine.update(dt, combinedInput);

      // Apply delta movement since last frame to maze sphere position with wall collisions
      const moveScale = 1.65;
      const dx = (this.engine.position.x - this.prevEnginePos.x) * moveScale;
      const dz = (this.engine.position.z - this.prevEnginePos.z) * moveScale;
      this.prevEnginePos.copy(this.engine.position);

      if (Math.abs(dx) > 1e-5 || Math.abs(dz) > 1e-5) {
        this.pos.x += dx;
        this.pos.z += dz;
        this._resolveWallCollisions();
        this.heading = Math.atan2(dz, dx);

        // Record 3D floor trail
        const last = this.trailPoints[this.trailPoints.length - 1];
        if (!last || Math.hypot(last.x - this.pos.x, last.z - this.pos.z) > 0.14) {
          this.trailPoints.push({ x: this.pos.x, z: this.pos.z });
          if (this.trailPoints.length > this.maxTrail) this.trailPoints.shift();
          for (let i = 0; i < this.trailPoints.length; i++) {
            this.trailPositions[i * 3] = this.trailPoints[i].x;
            this.trailPositions[i * 3 + 1] = 0.05;
            this.trailPositions[i * 3 + 2] = this.trailPoints[i].z;
          }
          this.trailGeo.attributes.position.needsUpdate = true;
          this.trailGeo.setDrawRange(0, this.trailPoints.length);
        }
      }

      // Check collectibles
      for (const item of this.collectibles) {
        if (item.collected) continue;
        if (Math.hypot(this.pos.x - item.x, this.pos.z - item.z) < 0.95) {
          item.collected = true;
          item.mesh.visible = false;
          this.collectedCount++;

          // Unlock exit portal once ALL gems are collected
          if (this.collectedCount >= this.collectibles.length && !this.portalUnlocked) {
            this.portalUnlocked = true;
            this.portalBaseMat.color.setHex(0x4ade80);
            this.portalBaseMat.opacity = 0.32;
            this.portalRingMat.color.setHex(0x4ade80);
            this.portalRingMat.emissive.setHex(0x22c55e);
            this.portalRingMat.emissiveIntensity = 1.0;
            this.portalBeaconMat.color.setHex(0x86efac);
            this.portalBeaconMat.emissive.setHex(0x4ade80);
            this.portalBeaconMat.emissiveIntensity = 1.0;
          }
        }
      }

      // Check goal portal (only exits once all collectibles are gathered!)
      if (this.portalUnlocked && Math.hypot(this.pos.x - this.goalPos.x, this.pos.z - this.goalPos.z) < 1.05) {
        this.won = true;
        this._showWin();
      }
    }

    // Animate collectibles, goal beacon, and flickering wall fires
    const t = performance.now() * 0.0025;
    for (const item of this.collectibles) {
      if (item.collected) continue;
      item.mesh.rotation.y = t + item.phase;
      item.mesh.position.y = 0.68 + Math.sin(t * 1.8 + item.phase) * 0.12;
    }
    for (const torch of this.torches) {
      const flicker = 0.85 + Math.sin(t * 7.5 + torch.phase) * 0.18 + Math.cos(t * 13 + torch.phase) * 0.09;
      torch.flame.scale.set(0.92 + flicker * 0.1, flicker * 1.12, 0.92 + flicker * 0.1);
      torch.innerFlame.scale.setScalar(0.85 + flicker * 0.18);
      if (torch.light) {
        torch.light.intensity = 2.6 + flicker * 1.2;
      }
    }
    if (this.portalBeacon) {
      this.portalBeacon.rotation.y = this.portalUnlocked ? t * 2.2 : t * 0.35;
      this.portalBeacon.position.y = this.portalUnlocked
        ? 1.15 + Math.sin(t * 2.4) * 0.18
        : 0.65;
    }
    if (this.portalRingOuter) {
      this.portalRingOuter.rotation.z = this.portalUnlocked ? t * 1.4 : 0;
    }

    // Update 3D MX sphere position, orientation & glowing pressed keycaps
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

    // Update heading ring & arrow
    this.headingGroup.position.x = this.pos.x;
    this.headingGroup.position.z = this.pos.z;
    this.headingGroup.rotation.y = -this.heading;

    // Update shadow light to follow player
    this.dirLight.position.set(this.pos.x + 10, 18, this.pos.z + 12);
    this.dirLight.target.position.set(this.pos.x, 0, this.pos.z);
    this.dirLight.target.updateMatrixWorld();

    // Close top-down camera smoothly following the player (fixed orientation, never rotates)
    const camLerp = Math.min(1, dt * 6.5);
    this.camera.position.x += (this.pos.x - this.camera.position.x) * camLerp;
    this.camera.position.y = 14.5;
    this.camera.position.z += (this.pos.z - this.camera.position.z) * camLerp;

    this.renderer.render(this.scene, this.camera);
    this._updateHud();
  }

  _updateHud() {
    if (this.hud.level) this.hud.level.textContent = `Level ${this.level}`;
    if (this.hud.gems) {
      const done = this.portalUnlocked ? ' (Exit Open!)' : '';
      this.hud.gems.textContent = `${this.collectedCount} / ${this.collectibles.length}${done}`;
    }
    if (this.hud.time) this.hud.time.textContent = `${this.elapsedTime.toFixed(1)}s`;
  }

  _showWin() {
    this.endTimestamp = performance.now();
    if (!this.hud.winOverlay) return;
    this.hud.winStats.textContent = `Level ${this.level} cleared in ${this.elapsedTime.toFixed(1)}s · ${this.collectedCount}/${this.collectibles.length} relics collected`;
    this.hud.winOverlay.hidden = false;
  }

  tryContinue() {
    if (!this.won) return false;
    if (performance.now() - (this.endTimestamp || 0) < 450) return false;
    this.loadLevel(this.level + 1);
    return true;
  }
}

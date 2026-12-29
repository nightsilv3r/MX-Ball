import * as THREE from 'three';
import { createMXSphereModel } from './sphereMesh.js';

export class SphereViz3D {
  constructor(container, engine) {
    this.container = container;
    this.engine = engine;
    this.accentColor = new THREE.Color('#ff2e88');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0e121b');
    this.scene.fog = new THREE.Fog('#0e121b', 7, 18);

    const w = container.clientWidth || 280;
    const h = container.clientHeight || 226;

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 80);
    this.zoomFactor = 1.45;
    this.targetZoomFactor = 1.45;
    this.camera.position.set(0, 2.45 * this.zoomFactor, 2.55 * this.zoomFactor);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this._setupLights();
    this._setupFloor();
    this._setupSphereModel();
    this._setupDirectionArrow();
    this._setupTrail3D();
    this._bindPointer();

    this._resizeObserver = new ResizeObserver(() => this.resize());
    this._resizeObserver.observe(container);
  }

  _bindPointer() {
    const dom = this.renderer.domElement;
    let dragging = false;
    let last = null;

    dom.addEventListener('pointerdown', (e) => {
      dragging = true;
      last = { x: e.clientX, y: e.clientY };
      dom.setPointerCapture(e.pointerId);
    });
    dom.addEventListener('pointermove', (e) => {
      if (!dragging || !last) return;
      const dx = (e.clientX - last.x) / 55;
      const dz = (e.clientY - last.y) / 55;
      last = { x: e.clientX, y: e.clientY };
      this.engine.rollByGroundDelta(dx, dz, 1 / 60);
    });
    const end = (e) => {
      dragging = false;
      last = null;
      if (dom.hasPointerCapture(e.pointerId)) dom.releasePointerCapture(e.pointerId);
    };
    dom.addEventListener('pointerup', end);
    dom.addEventListener('pointercancel', end);

    // Mouse wheel zoom in/out on the 3D preview
    dom.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const delta = Math.sign(e.deltaY) * 0.12;
        this.targetZoomFactor = THREE.MathUtils.clamp(this.targetZoomFactor + delta, 0.55, 3.0);
      },
      { passive: false }
    );
  }

  _setupLights() {
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.7);
    this.scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
    keyLight.position.set(4, 8, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(512, 512);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rimLight.position.set(-5, 3, -4);
    this.scene.add(rimLight);
  }

  _setupFloor() {
    const floorGeo = new THREE.PlaneGeometry(60, 60);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x101521,
      roughness: 0.92,
      metalness: 0.08,
    });
    this.floor = new THREE.Mesh(floorGeo, floorMat);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);

    this.grid = new THREE.GridHelper(24, 24, 0x334155, 0x1e293b);
    this.grid.position.y = 0.005;
    this.scene.add(this.grid);
  }

  _setupSphereModel() {
    this.sphereModel = createMXSphereModel(1.0);
    this.scene.add(this.sphereModel.root);
  }

  _setupDirectionArrow() {
    this.headingGroup = new THREE.Group();
    this.headingGroup.position.y = 0.03;
    this.scene.add(this.headingGroup);

    const ringGeo = new THREE.RingGeometry(0.92, 1.02, 40);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff2e88,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.ringMesh = new THREE.Mesh(ringGeo, ringMat);
    this.ringMesh.rotation.x = -Math.PI / 2;
    this.headingGroup.add(this.ringMesh);

    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(1.75, 0);
    arrowShape.lineTo(1.22, 0.34);
    arrowShape.lineTo(1.34, 0.11);
    arrowShape.lineTo(1.04, 0.11);
    arrowShape.lineTo(1.04, -0.11);
    arrowShape.lineTo(1.34, -0.11);
    arrowShape.lineTo(1.22, -0.34);
    arrowShape.closePath();

    const arrowGeo = new THREE.ShapeGeometry(arrowShape);
    this.arrowMat = new THREE.MeshBasicMaterial({
      color: 0xff2e88,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    this.arrowMesh = new THREE.Mesh(arrowGeo, this.arrowMat);
    this.arrowMesh.rotation.x = -Math.PI / 2;
    this.arrowMesh.position.y = 0.01;
    this.headingGroup.add(this.arrowMesh);
  }

  _setupTrail3D() {
    const maxPts = this.engine.maxTrailPoints;
    this.trailPositions = new Float32Array(maxPts * 3);
    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    this.trailGeo.setDrawRange(0, 0);

    this.trailMat = new THREE.LineBasicMaterial({
      color: 0xff2e88,
      linewidth: 2,
      transparent: true,
      opacity: 0.9,
    });
    this.trailLine = new THREE.Line(this.trailGeo, this.trailMat);
    this.trailLine.frustumCulled = false;
    this.scene.add(this.trailLine);
  }

  setAccentColor(hex) {
    this.accentColor.set(hex);
    this.arrowMat.color.copy(this.accentColor);
    this.ringMesh.material.color.copy(this.accentColor);
    this.trailMat.color.copy(this.accentColor);
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  render(dt) {
    const pos = this.engine.position;

    this.sphereModel.root.position.x = pos.x;
    this.sphereModel.root.position.z = pos.z;
    this.sphereModel.body.quaternion.copy(this.engine.quaternion);
    this.sphereModel.updateKeycaps(this.engine.contactKeys, this.accentColor, dt);

    this.headingGroup.position.x = pos.x;
    this.headingGroup.position.z = pos.z;
    this.headingGroup.rotation.y = -this.engine.heading;

    this.floor.position.x = pos.x;
    this.floor.position.z = pos.z;
    this.grid.position.x = Math.round(pos.x);
    this.grid.position.z = Math.round(pos.z);

    const pts = this.engine.trail3D;
    const count = pts.length;
    for (let i = 0; i < count; i++) {
      this.trailPositions[i * 3] = pts[i].x;
      this.trailPositions[i * 3 + 1] = 0.04;
      this.trailPositions[i * 3 + 2] = pts[i].z;
    }
    this.trailGeo.attributes.position.needsUpdate = true;
    this.trailGeo.setDrawRange(0, count);

    this.zoomFactor += (this.targetZoomFactor - this.zoomFactor) * Math.min(1, dt * 10);
    const camTargetX = pos.x;
    const camTargetY = 2.45 * this.zoomFactor;
    const camTargetZ = pos.z + 2.55 * this.zoomFactor;
    const camLerp = Math.min(1, dt * 7);
    this.camera.position.x += (camTargetX - this.camera.position.x) * camLerp;
    this.camera.position.y += (camTargetY - this.camera.position.y) * camLerp;
    this.camera.position.z += (camTargetZ - this.camera.position.z) * camLerp;
    this.camera.lookAt(pos.x, 0.92, pos.z);

    this.renderer.render(this.scene, this.camera);
  }
}

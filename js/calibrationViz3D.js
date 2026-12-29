import * as THREE from 'three';
import { SPHERE_KEYS } from './sphereGeometry.js';
import { createMXSphereModel } from './sphereMesh.js';

/**
 * 3D MX Sphere preview inside the Hardware & Keys Calibration screen.
 * Smoothly rotates the sphere so whichever button you are calibrating (or hovering)
 * faces directly toward the camera and glows bright cyan.
 */
export class CalibrationViz3D {
  constructor(container) {
    this.container = container;
    this.targetSlotId = 0;
    this.pressedSlots = new Set();

    this.currentQuat = new THREE.Quaternion();
    this.targetQuat = new THREE.Quaternion();
    this.highlightColor = new THREE.Color('#38bdf8');
    this.pressedColor = new THREE.Color('#ff2e88');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c1018');

    const w = container.clientWidth || 260;
    const h = container.clientHeight || 260;

    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 40);
    // Camera sits slightly elevated along +Z looking straight at the sphere center
    this.cameraDir = new THREE.Vector3(0, 0.28, 1).normalize();
    this.camera.position.copy(this.cameraDir).multiplyScalar(3.35);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    // Studio lights
    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.8));

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
    keyLight.position.set(3, 5, 6);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.7);
    rimLight.position.set(-4, -2, -3);
    this.scene.add(rimLight);

    // Centered MX Sphere model (y = 0)
    this.sphereModel = createMXSphereModel(0.95);
    this.sphereModel.root.position.y = 0;
    this.scene.add(this.sphereModel.root);

    this.focusSlot(0);

    this._resizeObserver = new ResizeObserver(() => this.resize());
    this._resizeObserver.observe(container);
  }

  /**
   * Rotates the 3D sphere so the given slotId (0..25) points directly at the camera.
   */
  focusSlot(slotId) {
    if (slotId === null || slotId === undefined) return;
    const key = SPHERE_KEYS[slotId];
    if (!key) return;
    this.targetSlotId = slotId;

    // Shortest-arc quaternion bringing local key.normal -> cameraDir
    const normal = key.normal.clone().normalize();
    const dot = THREE.MathUtils.clamp(normal.dot(this.cameraDir), -1, 1);

    if (dot < -0.9995) {
      // Opposite side: rotate 180 deg around Y
      this.targetQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
    } else {
      this.targetQuat.setFromUnitVectors(normal, this.cameraDir);
    }
  }

  setPressedSlots(pressedSet) {
    this.pressedSlots = pressedSet;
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
    // Smoothly slerp sphere orientation toward the focused button
    const t = 1 - Math.exp(-9 * dt);
    this.currentQuat.slerp(this.targetQuat, t);
    this.sphereModel.body.quaternion.copy(this.currentQuat);

    // Highlight focused calibration target in cyan + any physically pressed key in pink
    const lerpSpeed = Math.min(1, dt * 16);
    for (const entry of this.sphereModel.keycapEntries) {
      const isTarget = entry.id === this.targetSlotId;
      const isPressed = this.pressedSlots.has(entry.id);
      const active = isTarget || isPressed;
      const targetAmt = active ? 1 : 0;

      entry.pressedAmount += (targetAmt - entry.pressedAmount) * lerpSpeed;
      entry.cap.position.y = entry.restY - (isPressed ? entry.depressDist : 0);

      if (entry.pressedAmount > 0.02) {
        const col = isPressed ? this.pressedColor : this.highlightColor;
        entry.capTopMat.emissive.copy(col);
        entry.capTopMat.emissiveIntensity = entry.pressedAmount * 1.05;
        entry.capSideMat.emissive.copy(col);
        entry.capSideMat.emissiveIntensity = entry.pressedAmount * 0.6;
      } else {
        entry.capTopMat.emissiveIntensity = 0;
        entry.capSideMat.emissiveIntensity = 0;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}

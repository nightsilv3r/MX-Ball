import * as THREE from 'three';
import { createMXSphereModel } from './sphereMesh.js';

/**
 * Tiny transparent-background live 3D MX sphere rendered inside the top-right logo button.
 * Mirrors the real-time orientation and pressed keycaps of the RollingEngine.
 */
export class MiniLogo3D {
  constructor(container, engine) {
    this.container = container;
    this.engine = engine;
    this.accentColor = new THREE.Color('#ff2e88');

    this.scene = new THREE.Scene();

    const size = container.clientWidth || 44;
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 20);
    this.camera.position.set(0, 0.55, 3.1);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(size, size);
    container.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.9));

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(3, 5, 5);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rimLight.position.set(-4, -2, -3);
    this.scene.add(rimLight);

    this.sphereModel = createMXSphereModel(0.88);
    this.sphereModel.root.position.y = 0;
    this.scene.add(this.sphereModel.root);

    this.idleSpin = new THREE.Quaternion();
    this.idleAngle = 0;
    this._qTmp = new THREE.Quaternion();
    this._axisY = new THREE.Vector3(0.22, 1, 0.12).normalize();
  }

  setAccentColor(hex) {
    this.accentColor.set(hex);
  }

  render(dt) {
    // Gentle continuous life motion layered subtly when stationary, plus exact live engine motion
    if (this.engine.speed < 0.05 && !this.engine.hasSwitchTarget) {
      this.idleAngle += dt * 0.55;
    }
    this.idleSpin.setFromAxisAngle(this._axisY, this.idleAngle);
    this._qTmp.copy(this.engine.quaternion).multiply(this.idleSpin);

    this.sphereModel.body.quaternion.copy(this._qTmp);
    this.sphereModel.updateKeycaps(this.engine.contactKeys, this.accentColor, dt);

    this.renderer.render(this.scene, this.camera);
  }
}

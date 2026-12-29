import * as THREE from 'three';
import { SPHERE_KEYS } from './sphereGeometry.js';

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const WORLD_DOWN = new THREE.Vector3(0, -1, 0);

/**
 * RollingEngine tracks:
 * - 3D orientation (quaternion) of the 26-key sphere
 * - 2D ground position (x, z) in world units (mapped to 2D canvas & 3D floor)
 * - Heading angle, velocity, and currently pressed bottom switches
 *
 * Supports two seamless input mechanisms:
 * 1. Physical switch presses (A–Z / ESP32 WebSocket):
 *    Computes the centroid normal of the pressed switches, rotates the sphere
 *    shortest-arc so that contact normal points straight down (0, -1, 0),
 *    and advances the 2D ground position by exact rolling kinematics:
 *      dp = R * (axis x UP) * dTheta
 * 2. Continuous ground-roll impulse (Arrow keys / Drag / Demo):
 *    Moves (x, z), applies exact rolling quaternion around (UP x dir),
 *    and automatically detects which of the 26 switches are touching the ground!
 */
export class RollingEngine {
  constructor() {
    this.radius = 1.0; // virtual sphere radius in world units (1 unit ≈ 4.5 cm)
    this.pixelsPerUnit = 75; // 1 world unit on ground = 75 px on 2D canvas

    this.quaternion = new THREE.Quaternion();
    this.targetQuaternion = new THREE.Quaternion();
    this.hasSwitchTarget = false;

    // Ground position in world units (x = right, z = down on 2D canvas)
    this.position = new THREE.Vector3(0, 0, 0);
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.heading = 0; // radians, 0 = +X, PI/2 = +Z
    this.speed = 0; // world units / sec

    // Active switch sets
    this.hardwarePressedKeys = new Set(); // keys explicitly pressed by A–Z or ESP32
    this.contactKeys = new Set(); // keys currently touching the ground (for viz & stamps)
    this.newlyPressedKeys = []; // keys that just touched down this frame

    // Demo mode state
    this.demoActive = false;
    this.demoTime = 0;

    // Trail history in world coordinates for the 3D visualizer
    this.trail3D = [];
    this.maxTrailPoints = 220;

    // Scratch vectors/quaternions
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._axis = new THREE.Vector3();
    this._dq = new THREE.Quaternion();
    this._prevQuat = new THREE.Quaternion();

    this._recomputeGroundContact(false);
  }

  resetPosition() {
    this.position.set(0, 0, 0);
    this.velocity.set(0, 0, 0);
    this.speed = 0;
    this.trail3D.length = 0;
  }

  /**
   * Called when physical switch(es) (or A–Z keys) change state.
   */
  setHardwareKeys(keyIdIterable) {
    this.hardwarePressedKeys = new Set(keyIdIterable);
    this._updateTargetFromHardwareKeys();
  }

  pressHardwareKey(keyId) {
    if (!this.hardwarePressedKeys.has(keyId)) {
      this.hardwarePressedKeys.add(keyId);
      this._updateTargetFromHardwareKeys();
    }
  }

  releaseHardwareKey(keyId) {
    if (this.hardwarePressedKeys.delete(keyId)) {
      if (this.hardwarePressedKeys.size > 0) {
        this._updateTargetFromHardwareKeys();
      }
    }
  }

  _updateTargetFromHardwareKeys() {
    if (this.hardwarePressedKeys.size === 0) return;

    // Average local-space normal of all currently pressed switches
    const localContact = new THREE.Vector3();
    for (const id of this.hardwarePressedKeys) {
      const key = SPHERE_KEYS[id];
      if (key) localContact.add(key.normal);
    }
    if (localContact.lengthSq() < 1e-6) return;
    localContact.normalize();

    // Transform local contact normal into current world space
    const worldContact = localContact.clone().applyQuaternion(this.quaternion).normalize();

    // Shortest-arc rotation bringing worldContact -> WORLD_DOWN (0, -1, 0)
    const dot = THREE.MathUtils.clamp(worldContact.dot(WORLD_DOWN), -1, 1);
    const deltaQ = new THREE.Quaternion();

    if (dot < -0.9995) {
      // Opposite pole pressed: roll along current heading direction
      const rollAxis = new THREE.Vector3(-Math.sin(this.heading), 0, Math.cos(this.heading)).normalize();
      deltaQ.setFromAxisAngle(rollAxis, Math.PI);
    } else {
      deltaQ.setFromUnitVectors(worldContact, WORLD_DOWN);
    }

    this.targetQuaternion.copy(deltaQ).multiply(this.quaternion).normalize();
    this.hasSwitchTarget = true;
  }

  /**
   * Apply a direct external IMU quaternion (optional future ESP32 + MPU6050/BNO085).
   */
  applyExternalQuaternion(qx, qy, qz, qw) {
    this.hasSwitchTarget = false;
    this.targetQuaternion.set(qx, qy, qz, qw).normalize();
    this._applyQuaternionStep(this.targetQuaternion, 1 / 60);
  }

  /**
   * Continuous roll impulse on the ground plane (dx, dz in world units).
   * Used by arrow keys, mouse drag, or demo mode.
   */
  rollByGroundDelta(dx, dz, dt) {
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-6) return;

    this.hasSwitchTarget = false;
    this.position.x += dx;
    this.position.z += dz;

    const dir = this._v1.set(dx / dist, 0, dz / dist);
    this.heading = Math.atan2(dir.z, dir.x);

    // Rotation axis for rolling along dir on y=0 plane: UP x dir
    // Check: dir = +X (1,0,0) => UP(0,1,0) x (1,0,0) = (0,0,-1) = -Z. Correct!
    this._axis.crossVectors(WORLD_UP, dir).normalize();
    const angle = dist / this.radius;

    this._dq.setFromAxisAngle(this._axis, angle);
    this.quaternion.premultiply(this._dq).normalize();
    this.targetQuaternion.copy(this.quaternion);

    if (dt > 0) {
      this.velocity.set(dx / dt, 0, dz / dt);
      this.speed = dist / dt;
    }

    this._recordTrailPoint();
    this._recomputeGroundContact(true);
  }

  /**
   * Per-frame update.
   * @param {number} dt seconds
   * @param {{x: number, z: number}} continuousInput normalized direction from arrow keys
   */
  update(dt, continuousInput = { x: 0, z: 0 }) {
    this.newlyPressedKeys.length = 0;

    // 1. Auto-roll demo mode (draws a smooth evolving Lissajous / flower path)
    if (this.demoActive) {
      this.demoTime += dt;
      const t = this.demoTime;
      const speed = 2.6;
      const dirX = Math.cos(t * 0.9) + 0.55 * Math.cos(t * 2.3);
      const dirZ = Math.sin(t * 1.1) - 0.55 * Math.sin(t * 1.9);
      const len = Math.hypot(dirX, dirZ) || 1;
      this.rollByGroundDelta((dirX / len) * speed * dt, (dirZ / len) * speed * dt, dt);
      return;
    }

    // 2. Continuous arrow-key rolling
    const inputMag = Math.hypot(continuousInput.x, continuousInput.z);
    if (inputMag > 0.01) {
      const rollSpeed = 3.2; // world units/sec
      const dx = (continuousInput.x / inputMag) * rollSpeed * dt;
      const dz = (continuousInput.z / inputMag) * rollSpeed * dt;
      this.rollByGroundDelta(dx, dz, dt);
      return;
    }

    // 3. Discrete physical switch-contact rolling (slerp toward target orientation)
    if (this.hasSwitchTarget) {
      const angleDiff = this.quaternion.angleTo(this.targetQuaternion);
      if (angleDiff < 0.002) {
        this._applyQuaternionStep(this.targetQuaternion, dt);
        this.hasSwitchTarget = false;
        this.velocity.multiplyScalar(0.5);
        this.speed = this.velocity.length();
      } else {
        const t = 1 - Math.exp(-14 * dt);
        const nextQ = this.quaternion.clone().slerp(this.targetQuaternion, t);
        this._applyQuaternionStep(nextQ, dt);
      }
      return;
    }

    // Decay velocity when idle
    this.velocity.multiplyScalar(Math.exp(-12 * dt));
    this.speed = this.velocity.length();
    if (this.speed < 0.01) this.speed = 0;
  }

  _applyQuaternionStep(nextQ, dt) {
    // Delta rotation in world space: dq = nextQ * inv(prevQ)
    this._prevQuat.copy(this.quaternion);
    this._dq.copy(nextQ).multiply(this._prevQuat.invert()).normalize();

    const w = THREE.MathUtils.clamp(this._dq.w, -1, 1);
    const angle = 2 * Math.acos(w);
    const sinHalf = Math.sqrt(Math.max(0, 1 - w * w));

    this.quaternion.copy(nextQ).normalize();

    if (sinHalf > 1e-5 && angle > 1e-5) {
      this._axis.set(this._dq.x / sinHalf, this._dq.y / sinHalf, this._dq.z / sinHalf).normalize();
      // Rolling ground displacement: dp = R * (axis x UP) * angle
      this._v2.crossVectors(this._axis, WORLD_UP).multiplyScalar(this.radius * angle);
      const dx = this._v2.x;
      const dz = this._v2.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 1e-5) {
        this.position.x += dx;
        this.position.z += dz;
        this.heading = Math.atan2(dz, dx);
        if (dt > 0) {
          this.velocity.set(dx / dt, 0, dz / dt);
          this.speed = dist / dt;
        }
        this._recordTrailPoint();
      }
    }

    this._recomputeGroundContact(true);
  }

  _recordTrailPoint() {
    const last = this.trail3D[this.trail3D.length - 1];
    if (!last || Math.hypot(last.x - this.position.x, last.z - this.position.z) > 0.06) {
      this.trail3D.push({ x: this.position.x, z: this.position.z });
      if (this.trail3D.length > this.maxTrailPoints) {
        this.trail3D.shift();
      }
    }
  }

  /**
   * Computes which of the 26 physical switches are currently facing the ground
   * (within a realistic bottom-contact cone, ~34 degrees from straight down).
   */
  _recomputeGroundContact(trackNew) {
    const prev = new Set(this.contactKeys);
    this.contactKeys.clear();

    // Always include explicitly pressed hardware keys
    for (const id of this.hardwarePressedKeys) {
      this.contactKeys.add(id);
    }

    // Also include keys physically touching the bottom plane
    const cosThreshold = Math.cos(34 * (Math.PI / 180));
    for (const key of SPHERE_KEYS) {
      this._v1.copy(key.normal).applyQuaternion(this.quaternion);
      if (this._v1.dot(WORLD_DOWN) >= cosThreshold) {
        this.contactKeys.add(key.id);
      }
    }

    if (trackNew) {
      for (const id of this.contactKeys) {
        if (!prev.has(id)) {
          this.newlyPressedKeys.push(id);
        }
      }
    }
  }

  /**
   * Returns which hemisphere ('A' or 'B') is predominantly facing UP right now.
   */
  getTopHemisphere() {
    this._v1.set(0, 1, 0).applyQuaternion(this.quaternion);
    return this._v1.y >= 0 ? 'A' : 'B';
  }
}

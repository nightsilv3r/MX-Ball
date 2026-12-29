import * as THREE from 'three';
import { SPHERE_KEYS } from './sphereGeometry.js';

let cachedKeycapTexture = null;

/**
 * Generates a procedural matte-black concentric-circle texture
 * inspired by the user's 3D-printed abstract keycaps.
 */
export function getKeycapTopTexture() {
  if (cachedKeycapTexture) return cachedKeycapTexture;

  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#3f3f46';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, size - 12, size - 12);

  const cx = size / 2;
  const cy = size / 2;
  const radii = [42, 30, 18, 8];
  radii.forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = idx % 2 === 0 ? '#52525b' : '#27272a';
    ctx.lineWidth = idx === 0 ? 5 : 4;
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedKeycapTexture = tex;
  return tex;
}

/**
 * Creates the 3D MX sphere model (hot-pink 2-hemisphere shell + 26 radial MX switches).
 * Returns { root, body, outerRadius, keycapEntries, updateKeycaps(activeSet, accentColor, dt) }.
 */
export function createMXSphereModel(scale = 1.0) {
  const shellRadius = 0.82 * scale;
  const outerRadius = 1.05 * scale;

  const root = new THREE.Group();
  root.position.y = outerRadius;

  const body = new THREE.Group();
  root.add(body);

  // Hot-pink 3D-printed shell
  const shellGeo = new THREE.SphereGeometry(shellRadius, 36, 28);
  const shellMat = new THREE.MeshStandardMaterial({
    color: 0xe82775,
    roughness: 0.45,
    metalness: 0.08,
  });
  const shellMesh = new THREE.Mesh(shellGeo, shellMat);
  shellMesh.castShadow = true;
  body.add(shellMesh);

  // Equatorial seam ring
  const seamGeo = new THREE.TorusGeometry(shellRadius + 0.006 * scale, 0.018 * scale, 8, 48);
  const seamMat = new THREE.MeshStandardMaterial({
    color: 0x3b0820,
    roughness: 0.8,
  });
  const seamMesh = new THREE.Mesh(seamGeo, seamMat);
  seamMesh.rotation.x = Math.PI / 2;
  body.add(seamMesh);

  const housingGeo = new THREE.BoxGeometry(0.24 * scale, 0.12 * scale, 0.24 * scale);
  // Lightweight translucent material (avoids expensive MeshPhysicalMaterial transmission pass)
  const housingMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.25,
    metalness: 0.05,
    transparent: true,
    opacity: 0.58,
  });

  const stemGeo = new THREE.BoxGeometry(0.11 * scale, 0.09 * scale, 0.11 * scale);
  const stemMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.35,
  });

  const capTopTex = getKeycapTopTexture();
  const capGeo = new THREE.BoxGeometry(0.27 * scale, 0.14 * scale, 0.27 * scale);
  const baseCapSideMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.55,
    metalness: 0.1,
  });

  const keycapEntries = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (const key of SPHERE_KEYS) {
    const mount = new THREE.Group();
    const q = new THREE.Quaternion().setFromUnitVectors(up, key.normal);
    mount.quaternion.copy(q);

    const housing = new THREE.Mesh(housingGeo, housingMat);
    housing.position.y = shellRadius + 0.04 * scale;
    mount.add(housing);

    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.y = shellRadius + 0.11 * scale;
    mount.add(stem);

    const capTopMat = new THREE.MeshStandardMaterial({
      map: capTopTex,
      roughness: 0.5,
      metalness: 0.1,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
    });

    const capSideMat = baseCapSideMat.clone();
    const materials = [
      capSideMat,
      capSideMat,
      capTopMat,
      capSideMat,
      capSideMat,
      capSideMat,
    ];

    const cap = new THREE.Mesh(capGeo, materials);
    const restY = shellRadius + 0.18 * scale;
    cap.position.y = restY;
    cap.castShadow = true;
    mount.add(cap);

    body.add(mount);
    keycapEntries.push({
      id: key.id,
      cap,
      capTopMat,
      capSideMat,
      restY,
      depressDist: 0.065 * scale,
      pressedAmount: 0,
    });
  }

  function updateKeycaps(activeSet, accentColor, dt) {
    const lerpSpeed = Math.min(1, dt * 18);
    for (const entry of keycapEntries) {
      const target = activeSet.has(entry.id) ? 1 : 0;
      entry.pressedAmount += (target - entry.pressedAmount) * lerpSpeed;
      entry.cap.position.y = entry.restY - entry.pressedAmount * entry.depressDist;

      if (entry.pressedAmount > 0.02) {
        entry.capTopMat.emissive.copy(accentColor);
        entry.capTopMat.emissiveIntensity = entry.pressedAmount * 0.9;
        entry.capSideMat.emissive.copy(accentColor);
        entry.capSideMat.emissiveIntensity = entry.pressedAmount * 0.45;
      } else {
        entry.capTopMat.emissiveIntensity = 0;
        entry.capSideMat.emissiveIntensity = 0;
      }
    }
  }

  return { root, body, outerRadius, keycapEntries, updateKeycaps };
}

/**
 * Floating 3D letter indicator rendered directly on top of the rolling sphere.
 * Only redraws its canvas texture when the active-keys label changes.
 */
export function createKeyBadgeSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.2, 0.82, 1);
  sprite.renderOrder = 10;

  let lastText = null;

  function setText(text) {
    if (text === lastText) return;
    lastText = text;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!text) {
      sprite.visible = false;
      return;
    }

    sprite.visible = true;
    ctx.font = '800 44px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(9, 12, 20, 0.9)';
    ctx.strokeText(text, canvas.width / 2, canvas.height / 2);

    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    tex.needsUpdate = true;
  }

  return { sprite, setText };
}

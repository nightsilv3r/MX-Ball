import * as THREE from 'three';

/**
 * Exact 26-switch layout matching the physical 2-hemisphere rolling sphere:
 * Each hemisphere (13 switches):
 *  - 1 middle top (pole) button
 *  - 4 cross inner buttons (N, E, S, W at 36 deg from pole)
 *  - 4 cross outer buttons (N, E, S, W at 72 deg from pole, near the seam)
 *  - 4 diagonal buttons between the cross arms (NE, SE, SW, NW at 58 deg from pole)
 *
 * Total: 13 x 2 = 26 switches, mapped 1-to-1 to keys A–Z.
 */

const DEG = Math.PI / 180;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function sphericalToVec3(thetaRad, phiRad) {
  const sinT = Math.sin(thetaRad);
  return new THREE.Vector3(
    sinT * Math.cos(phiRad),
    Math.cos(thetaRad),
    sinT * Math.sin(phiRad)
  ).normalize();
}

export function buildSphereKeyLayout() {
  const keys = [];
  let idx = 0;

  const hemiSpecs = [
    { hemi: 'A', sign: 1, seamFlip: false },
    { hemi: 'B', sign: -1, seamFlip: true },
  ];

  const cardinals = [
    { label: 'N', phi: 0 },
    { label: 'E', phi: 90 },
    { label: 'S', phi: 180 },
    { label: 'W', phi: 270 },
  ];

  const diagonals = [
    { label: 'NE', phi: 45 },
    { label: 'SE', phi: 135 },
    { label: 'SW', phi: 225 },
    { label: 'NW', phi: 315 },
  ];

  for (const spec of hemiSpecs) {
    const mapTheta = (degFromPole) =>
      (spec.sign === 1 ? degFromPole : 180 - degFromPole) * DEG;

    // 1. Pole button
    keys.push({
      id: idx,
      letter: LETTERS[idx],
      hemi: spec.hemi,
      role: 'Pole',
      normal: sphericalToVec3(mapTheta(0), 0),
    });
    idx++;

    // 2. Cross inner ring (1st step down each arm of the cross)
    for (const c of cardinals) {
      keys.push({
        id: idx,
        letter: LETTERS[idx],
        hemi: spec.hemi,
        role: `Cross Inner ${c.label}`,
        normal: sphericalToVec3(mapTheta(36), c.phi * DEG),
      });
      idx++;
    }

    // 3. Cross outer ring (2nd step down each arm, near equatorial seam)
    for (const c of cardinals) {
      keys.push({
        id: idx,
        letter: LETTERS[idx],
        hemi: spec.hemi,
        role: `Cross Outer ${c.label}`,
        normal: sphericalToVec3(mapTheta(72), c.phi * DEG),
      });
      idx++;
    }

    // 4. Diagonal buttons between the cross edges
    for (const d of diagonals) {
      keys.push({
        id: idx,
        letter: LETTERS[idx],
        hemi: spec.hemi,
        role: `Diagonal ${d.label}`,
        normal: sphericalToVec3(mapTheta(58), d.phi * DEG),
      });
      idx++;
    }
  }

  return keys;
}

export const SPHERE_KEYS = buildSphereKeyLayout();

export const LETTER_TO_KEY_ID = Object.fromEntries(
  SPHERE_KEYS.map((k) => [k.letter, k.id])
);

import { SPHERE_KEYS } from './sphereGeometry.js';

const STORAGE_KEY = 'spherekeys_calibration_v1';

/**
 * CalibrationStore maps physical switch inputs (letters 'A'..'Z' or ESP32 raw indices 0..25)
 * to logical 3D sphere positions (slotId 0..25).
 *
 * Internally stores:
 *   slotToLetter[slotId] = 'A'..'Z'   (which physical key triggers this 3D sphere slot)
 */
export class CalibrationStore {
  constructor() {
    this.slotToLetter = this._defaultMap();
    this.load();
  }

  _defaultMap() {
    return SPHERE_KEYS.map((k) => k.letter);
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length === SPHERE_KEYS.length) {
        this.slotToLetter = parsed.map((v, i) =>
          typeof v === 'string' && v.length === 1 ? v.toUpperCase() : SPHERE_KEYS[i].letter
        );
      }
    } catch {
      this.slotToLetter = this._defaultMap();
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.slotToLetter));
    } catch {
      // Ignore storage quota errors
    }
  }

  reset() {
    this.slotToLetter = this._defaultMap();
    this.save();
  }

  getLetterForSlot(slotId) {
    return this.slotToLetter[slotId] ?? SPHERE_KEYS[slotId]?.letter ?? '?';
  }

  /**
   * Look up which 3D sphere slot a physical letter ('A'..'Z') is bound to.
   */
  getSlotForLetter(letter) {
    const upper = String(letter).toUpperCase();
    const idx = this.slotToLetter.indexOf(upper);
    return idx >= 0 ? idx : undefined;
  }

  /**
   * Look up which 3D sphere slot a raw ESP32 switch index (0..25) is bound to.
   * Treats raw index 0..25 as letters 'A'..'Z' so BLE HID and WLAN share one calibration.
   */
  getSlotForRawIndex(rawIdx) {
    if (rawIdx < 0 || rawIdx >= SPHERE_KEYS.length) return undefined;
    const letter = SPHERE_KEYS[rawIdx].letter;
    return this.getSlotForLetter(letter);
  }

  /**
   * Assign a physical letter to a specific 3D sphere slot.
   * If another slot already held that letter, swaps them cleanly so every
   * physical key stays uniquely mapped (1-to-1).
   */
  assignLetterToSlot(slotId, letter) {
    const upper = String(letter).toUpperCase();
    if (slotId < 0 || slotId >= SPHERE_KEYS.length) return;
    if (upper.length !== 1 || upper < 'A' || upper > 'Z') return;

    const existingSlot = this.slotToLetter.indexOf(upper);
    const prevLetter = this.slotToLetter[slotId];

    this.slotToLetter[slotId] = upper;
    if (existingSlot !== -1 && existingSlot !== slotId) {
      this.slotToLetter[existingSlot] = prevLetter;
    }
    this.save();
  }

  exportJSON() {
    const mapping = SPHERE_KEYS.map((k) => ({
      slotId: k.id,
      hemi: k.hemi,
      role: k.role,
      physicalKey: this.slotToLetter[k.id],
      rawIndex: this.slotToLetter[k.id].charCodeAt(0) - 65,
    }));
    return JSON.stringify({ version: 1, mapping }, null, 2);
  }

  importJSON(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (Array.isArray(parsed?.mapping) && parsed.mapping.length === SPHERE_KEYS.length) {
      const next = this._defaultMap();
      for (const item of parsed.mapping) {
        if (
          typeof item.slotId === 'number' &&
          item.slotId >= 0 &&
          item.slotId < SPHERE_KEYS.length &&
          typeof item.physicalKey === 'string' &&
          item.physicalKey.length === 1
        ) {
          next[item.slotId] = item.physicalKey.toUpperCase();
        }
      }
      this.slotToLetter = next;
      this.save();
      return true;
    }
    return false;
  }
}

import { SPHERE_KEYS } from './sphereGeometry.js';

/**
 * Computes 2D percentage coordinates (x%, y%) for each of the 13 buttons on a
 * top-down hemisphere diagram matching the physical cross + diagonals layout:
 *  - Pole: center (50%, 50%)
 *  - Cross Inner (N, E, S, W): radius 21%
 *  - Cross Outer (N, E, S, W): radius 40%
 *  - Diagonals (NE, SE, SW, NW): radius 33%
 */
function getHemisphereButtonCoords(role) {
  const cx = 50;
  const cy = 50;

  if (role === 'Pole') return { x: cx, y: cy, kind: 'pole' };

  const dirAngles = {
    N: -90,
    NE: -45,
    E: 0,
    SE: 45,
    S: 90,
    SW: 135,
    W: 180,
    NW: -135,
  };

  const parts = role.split(' ');
  const dir = parts[parts.length - 1];
  const angleRad = (dirAngles[dir] ?? 0) * (Math.PI / 180);

  let radius = 33;
  let kind = 'diag';
  if (role.startsWith('Cross Inner')) {
    radius = 21.5;
    kind = 'inner';
  } else if (role.startsWith('Cross Outer')) {
    radius = 40.5;
    kind = 'outer';
  }

  return {
    x: cx + Math.cos(angleRad) * radius,
    y: cy + Math.sin(angleRad) * radius,
    kind,
  };
}

export class CalibrationView {
  constructor(calibrationStore, inputBridge, elements, viz3D = null) {
    this.store = calibrationStore;
    this.inputBridge = inputBridge;
    this.els = elements;
    this.viz3D = viz3D;

    this.buttonEls = new Map(); // slotId -> button element
    this.mode = 'idle'; // 'idle' | 'single' | 'guided'
    this.activeSlotId = null;
    this.guidedIndex = 0;

    this._renderHemispheres();
    this._bindControls();
    this._updateBanner();
  }

  _renderHemispheres() {
    this._populateHemisphere('A', this.els.hemiA);
    this._populateHemisphere('B', this.els.hemiB);
    this.refreshLabels();
  }

  _populateHemisphere(hemiId, container) {
    container.innerHTML = '';

    // Subtle cross & ring guides inside the hemisphere disc
    const guides = document.createElement('div');
    guides.className = 'hemi-guides';
    guides.innerHTML = `
      <span class="guide-line horiz"></span>
      <span class="guide-line vert"></span>
      <span class="guide-ring inner-ring"></span>
      <span class="guide-ring outer-ring"></span>
      <span class="compass n">N</span>
      <span class="compass e">E</span>
      <span class="compass s">S</span>
      <span class="compass w">W</span>
    `;
    container.appendChild(guides);

    const hemiKeys = SPHERE_KEYS.filter((k) => k.hemi === hemiId);
    for (const key of hemiKeys) {
      const { x, y, kind } = getHemisphereButtonCoords(key.role);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `hemi-btn kind-${kind}`;
      btn.style.left = `${x}%`;
      btn.style.top = `${y}%`;
      btn.title = `Hemisphere ${key.hemi} · ${key.role} (Click to remap)`;
      btn.innerHTML = `
        <span class="hemi-btn-ring"></span>
        <span class="hemi-btn-letter mono"></span>
      `;
      btn.addEventListener('click', () => this.startSingleCalibrate(key.id));
      btn.addEventListener('mouseenter', () => {
        if (this.mode === 'idle') {
          this._focus3D(key.id);
        }
      });
      container.appendChild(btn);
      this.buttonEls.set(key.id, btn);
    }
  }

  _bindControls() {
    this.els.btnGuided.addEventListener('click', () => {
      if (this.mode === 'guided') {
        this.cancelCalibration();
      } else {
        this.startGuidedCalibration();
      }
    });

    this.els.btnCancel.addEventListener('click', () => this.cancelCalibration());

    this.els.btnReset.addEventListener('click', () => {
      this.cancelCalibration();
      this.store.reset();
      this.refreshLabels();
      this._flashStatus('Reset all 26 buttons to default A–Z layout.');
    });

    this.els.btnExport.addEventListener('click', () => {
      const json = this.store.exportJSON();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'mxball-calibration.json';
      a.click();
      URL.revokeObjectURL(url);
      this._flashStatus('Exported mxball-calibration.json');
    });

    this.els.btnImport.addEventListener('click', () => {
      this.els.fileImport.value = '';
      this.els.fileImport.click();
    });

    this.els.fileImport.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        if (this.store.importJSON(text)) {
          this.cancelCalibration();
          this.refreshLabels();
          this._flashStatus(`Imported calibration from ${file.name}`);
        } else {
          this._flashStatus('Invalid calibration JSON format.');
        }
      } catch {
        this._flashStatus('Could not read calibration file.');
      }
    });
  }

  _focus3D(slotId) {
    if (this.viz3D) this.viz3D.focusSlot(slotId);
    const k = SPHERE_KEYS[slotId];
    if (k && this.els.vizLabel) {
      const assigned = this.store.getLetterForSlot(slotId);
      this.els.vizLabel.textContent = `Hemi ${k.hemi} · ${k.role} (${assigned})`;
    }
  }

  startSingleCalibrate(slotId) {
    this.mode = 'single';
    this.activeSlotId = slotId;
    this._focus3D(slotId);
    this.inputBridge.setCaptureHandler((letter) => this._handleCapturedKey(letter));
    this._updateTargetVisuals();
    this._updateBanner();
  }

  startGuidedCalibration() {
    this.mode = 'guided';
    this.guidedIndex = 0;
    this.activeSlotId = 0;
    this._focus3D(0);
    this.inputBridge.setCaptureHandler((letter) => this._handleCapturedKey(letter));
    this._updateTargetVisuals();
    this._updateBanner();
  }

  cancelCalibration() {
    this.mode = 'idle';
    this.activeSlotId = null;
    this.inputBridge.setCaptureHandler(null);
    this._updateTargetVisuals();
    this._updateBanner();
  }

  _handleCapturedKey(letter) {
    if (this.activeSlotId === null) return false;

    const assignedSlot = this.activeSlotId;
    this.store.assignLetterToSlot(assignedSlot, letter);
    this.refreshLabels();

    // Brief success flash on the button that was just mapped
    const btn = this.buttonEls.get(assignedSlot);
    if (btn) {
      btn.classList.remove('just-mapped');
      void btn.offsetWidth;
      btn.classList.add('just-mapped');
      setTimeout(() => btn.classList.remove('just-mapped'), 550);
    }

    if (this.mode === 'guided') {
      this.guidedIndex++;
      if (this.guidedIndex >= SPHERE_KEYS.length) {
        this.cancelCalibration();
        this._flashStatus('All 26 buttons calibrated and saved!');
        return true;
      }
      this.activeSlotId = this.guidedIndex;
      this._focus3D(this.activeSlotId);
      this._updateTargetVisuals();
      this._updateBanner();
    } else {
      const slot = SPHERE_KEYS[assignedSlot];
      this.cancelCalibration();
      this._flashStatus(`Mapped physical key "${letter}" → Hemisphere ${slot.hemi} · ${slot.role}`);
    }
    return true;
  }

  refreshLabels() {
    for (const key of SPHERE_KEYS) {
      const btn = this.buttonEls.get(key.id);
      if (!btn) continue;
      const letterEl = btn.querySelector('.hemi-btn-letter');
      if (letterEl) {
        letterEl.textContent = this.store.getLetterForSlot(key.id);
      }
    }
  }

  syncPressedSlots(pressedSet) {
    for (const [slotId, btn] of this.buttonEls) {
      btn.classList.toggle('pressed', pressedSet.has(slotId));
    }
  }

  _updateTargetVisuals() {
    for (const [slotId, btn] of this.buttonEls) {
      btn.classList.toggle('listening', slotId === this.activeSlotId);
      btn.classList.toggle(
        'done-step',
        this.mode === 'guided' && slotId < this.guidedIndex
      );
    }
  }

  _updateBanner() {
    const isCalibrating = this.mode !== 'idle';
    this.els.btnCancel.hidden = !isCalibrating;
    this.els.btnGuided.textContent =
      this.mode === 'guided' ? 'Stop Guided Calibration' : 'Guided Calibration (1→26)';
    this.els.btnGuided.classList.toggle('active', this.mode === 'guided');

    if (this.els.progressWrap && this.els.progressFill) {
      const showProg = this.mode === 'guided';
      this.els.progressWrap.hidden = !showProg;
      if (showProg) {
        const pct = Math.round((this.guidedIndex / SPHERE_KEYS.length) * 100);
        this.els.progressFill.style.width = `${pct}%`;
      }
    }

    if (this.mode === 'guided' && this.activeSlotId !== null) {
      const k = SPHERE_KEYS[this.activeSlotId];
      this.els.banner.className = 'cal-banner listening';
      this.els.banner.innerHTML = `
        <span class="cal-step mono">${this.guidedIndex + 1} / ${SPHERE_KEYS.length}</span>
        <span>Press the physical switch for <strong>Hemisphere ${k.hemi} · ${k.role}</strong></span>
        <span class="cal-hint">(Press <code>Esc</code> to cancel)</span>
      `;
    } else if (this.mode === 'single' && this.activeSlotId !== null) {
      const k = SPHERE_KEYS[this.activeSlotId];
      this.els.banner.className = 'cal-banner listening';
      this.els.banner.innerHTML = `
        <span>Listening… press the physical switch for <strong>Hemisphere ${k.hemi} · ${k.role}</strong></span>
        <span class="cal-hint">(Press <code>Esc</code> to cancel)</span>
      `;
    } else {
      this.els.banner.className = 'cal-banner';
      this.els.banner.innerHTML = `
        <span>Click any button on either hemisphere to remap it, or run <strong>Guided Calibration</strong> to map all 26 in sequence.</span>
      `;
    }
  }

  _flashStatus(message) {
    this.els.banner.className = 'cal-banner success';
    this.els.banner.textContent = message;
  }
}

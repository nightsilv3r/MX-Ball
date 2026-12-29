import { SPHERE_KEYS } from './sphereGeometry.js';

/**
 * PaintGame renders a 2D drawing driven by the rolling sphere's ground movement.
 * Uses an offscreen artwork layer so the live cursor/reticle & heading arrow can
 * be drawn cleanly on top every frame without smearing.
 */
export class PaintGame {
  constructor(canvas, engine, calibration, onColorChange) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.engine = engine;
    this.calibration = calibration;
    this.onColorChange = onColorChange;

    // Offscreen persistent artwork canvas
    this.artCanvas = document.createElement('canvas');
    this.artCtx = this.artCanvas.getContext('2d');

    this.brush = 'ink'; // 'ink' | 'stamp' | 'neon' | 'rainbow'
    this.color = '#18181b';
    this.brushSize = 8;
    this.penDown = true;
    this.rainbowHue = 330;

    this.lastScreenX = null;
    this.lastScreenY = null;

    // Pointer drag-to-roll state
    this.dragging = false;
    this.lastPointer = null;

    this._bindPointer();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));

    // Preserve existing artwork when resizing
    let snapshot = null;
    if (this.artCanvas.width > 0 && this.artCanvas.height > 0) {
      snapshot = document.createElement('canvas');
      snapshot.width = this.artCanvas.width;
      snapshot.height = this.artCanvas.height;
      snapshot.getContext('2d').drawImage(this.artCanvas, 0, 0);
    }

    this.canvas.width = w;
    this.canvas.height = h;
    this.artCanvas.width = w;
    this.artCanvas.height = h;

    if (snapshot) {
      const dx = Math.floor((w - snapshot.width) / 2);
      const dy = Math.floor((h - snapshot.height) / 2);
      this.artCtx.drawImage(snapshot, dx, dy);
    }

    this.lastScreenX = null;
    this.lastScreenY = null;
  }

  _bindPointer() {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      this.canvas.setPointerCapture(e.pointerId);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging || !this.lastPointer) return;
      const dxPx = e.clientX - this.lastPointer.x;
      const dyPx = e.clientY - this.lastPointer.y;
      this.lastPointer = { x: e.clientX, y: e.clientY };

      const dxWorld = dxPx / this.engine.pixelsPerUnit;
      const dzWorld = dyPx / this.engine.pixelsPerUnit;
      this.engine.rollByGroundDelta(dxWorld, dzWorld, 1 / 60);
    });

    const endDrag = (e) => {
      this.dragging = false;
      this.lastPointer = null;
      if (this.canvas.hasPointerCapture(e.pointerId)) {
        this.canvas.releasePointerCapture(e.pointerId);
      }
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }

  worldToScreen(wx, wz) {
    return {
      x: this.canvas.width / 2 + wx * this.engine.pixelsPerUnit,
      y: this.canvas.height / 2 + wz * this.engine.pixelsPerUnit,
    };
  }

  setBrush(brush) {
    this.brush = brush;
  }

  setColor(color) {
    this.color = color;
    if (this.onColorChange) this.onColorChange(color);
  }

  setBrushSize(size) {
    this.brushSize = Number(size);
  }

  setPenDown(down) {
    this.penDown = down;
    if (!down) {
      this.lastScreenX = null;
      this.lastScreenY = null;
    }
  }

  clear() {
    this.artCtx.clearRect(0, 0, this.artCanvas.width, this.artCanvas.height);
  }

  centerSphere() {
    this.engine.resetPosition();
    this.lastScreenX = null;
    this.lastScreenY = null;
  }

  exportPNG() {
    const out = document.createElement('canvas');
    out.width = this.artCanvas.width;
    out.height = this.artCanvas.height;
    const octx = out.getContext('2d');
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(this.artCanvas, 0, 0);

    const a = document.createElement('a');
    a.download = `mxball-drawing-${Date.now()}.png`;
    a.href = out.toDataURL('image/png');
    a.click();
  }

  _activeStrokeColor() {
    if (this.brush === 'rainbow') {
      return `hsl(${Math.round(this.rainbowHue) % 360}, 92%, 62%)`;
    }
    return this.color;
  }

  /**
   * Classic MS Paint Spray Paint whose radius & particle count scale with rolling speed!
   */
  _drawSpray(x0, y0, x1, y1, color, speed) {
    const ctx = this.artCtx;
    const speedBoost = Math.min(3.8, 1 + speed * 0.55);
    const radius = Math.max(8, this.brushSize * 2.1 * speedBoost);
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.ceil(dist / 6));
    const dotsPerStep = Math.round(14 + speed * 6);

    ctx.save();
    ctx.fillStyle = color;

    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;

      for (let i = 0; i < dotsPerStep; i++) {
        // Gaussian-ish radial falloff so center is denser and edges mist softly
        const angle = Math.random() * Math.PI * 2;
        const r = radius * Math.pow(Math.random(), 0.72);
        const px = cx + Math.cos(angle) * r;
        const py = cy + Math.sin(angle) * r;
        const dotSize = 0.9 + Math.random() * (1.2 + speed * 0.18);
        ctx.globalAlpha = 0.28 + Math.random() * 0.55;
        ctx.fillRect(px, py, dotSize, dotSize);
      }
    }
    ctx.restore();
  }

  /**
   * Classic MS Paint 45-degree Calligraphy nib brush.
   */
  _drawCalligraphy(x0, y0, x1, y1, color) {
    const ctx = this.artCtx;
    const nib = Math.max(4, this.brushSize * 1.45);
    const dx = Math.cos(-Math.PI / 4) * nib;
    const dy = Math.sin(-Math.PI / 4) * nib;

    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x0 - dx, y0 - dy);
    ctx.lineTo(x0 + dx, y0 + dy);
    ctx.lineTo(x1 + dx, y1 + dy);
    ctx.lineTo(x1 - dx, y1 - dy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  updateAndRender(dt) {
    const pos = this.worldToScreen(this.engine.position.x, this.engine.position.z);

    // Auto-wrap gently if the sphere rolls way off-screen
    const margin = 40;
    const halfW = this.canvas.width / 2;
    const halfH = this.canvas.height / 2;
    if (
      pos.x < -margin ||
      pos.x > this.canvas.width + margin ||
      pos.y < -margin ||
      pos.y > this.canvas.height + margin
    ) {
      if (pos.x < -margin) this.engine.position.x = (halfW + margin - 10) / this.engine.pixelsPerUnit;
      if (pos.x > this.canvas.width + margin) this.engine.position.x = -(halfW + margin - 10) / this.engine.pixelsPerUnit;
      if (pos.y < -margin) this.engine.position.z = (halfH + margin - 10) / this.engine.pixelsPerUnit;
      if (pos.y > this.canvas.height + margin) this.engine.position.z = -(halfH + margin - 10) / this.engine.pixelsPerUnit;
      this.lastScreenX = null;
      this.lastScreenY = null;
      return;
    }

    // Advance rainbow hue with movement
    if (this.brush === 'rainbow' && this.engine.speed > 0.05) {
      this.rainbowHue = (this.rainbowHue + this.engine.speed * dt * 45) % 360;
    }

    // Draw stroke onto persistent artwork canvas
    if (this.penDown) {
      if (this.lastScreenX !== null && this.lastScreenY !== null) {
        const dist = Math.hypot(pos.x - this.lastScreenX, pos.y - this.lastScreenY);
        if (dist > 0.6) {
          const strokeColor = this._activeStrokeColor();
          const ctx = this.artCtx;

          if (this.brush === 'spray') {
            this._drawSpray(this.lastScreenX, this.lastScreenY, pos.x, pos.y, strokeColor, this.engine.speed);
          } else if (this.brush === 'calligraphy') {
            this._drawCalligraphy(this.lastScreenX, this.lastScreenY, pos.x, pos.y, strokeColor);
          } else if (this.brush === 'eraser') {
            ctx.save();
            ctx.globalCompositeOperation = 'destination-out';
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.lineWidth = this.brushSize * 2.4;
            ctx.beginPath();
            ctx.moveTo(this.lastScreenX, this.lastScreenY);
            ctx.lineTo(pos.x, pos.y);
            ctx.stroke();
            ctx.restore();
          } else {
            ctx.save();
            ctx.strokeStyle = strokeColor;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            if (this.brush === 'neon') {
              ctx.shadowColor = strokeColor;
              ctx.shadowBlur = this.brushSize * 2.2;
              ctx.lineWidth = this.brushSize;
            } else {
              // Subtle velocity-sensitive width for Pencil & Rainbow
              const speedFactor = Math.max(0.65, Math.min(1.35, 1.15 - this.engine.speed * 0.08));
              ctx.lineWidth = this.brushSize * speedFactor;
            }

            ctx.beginPath();
            ctx.moveTo(this.lastScreenX, this.lastScreenY);
            ctx.lineTo(pos.x, pos.y);
            ctx.stroke();
            ctx.restore();
          }
        }
      }
      this.lastScreenX = pos.x;
      this.lastScreenY = pos.y;
    }

    // Composite frame onto visible canvas
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Subtle background dot grid
    this._drawDotGrid(ctx);

    // Persistent artwork
    ctx.drawImage(this.artCanvas, 0, 0);

    // Live sphere reticle & heading indicator
    this._drawSphereCursor(ctx, pos.x, pos.y);
  }

  _drawDotGrid(ctx) {
    // Crisp white Windows 11 MS Paint paper surface with subtle drafting dots
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    const step = 32;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.065)';
    for (let x = step / 2; x < this.canvas.width; x += step) {
      for (let y = step / 2; y < this.canvas.height; y += step) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }
  }

  _drawSphereCursor(ctx, x, y) {
    const strokeColor = this._activeStrokeColor();
    const heading = this.engine.heading;

    ctx.save();
    ctx.translate(x, y);

    // Outer dashed ring if pen is up, solid glow if pen is down
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.strokeStyle = this.penDown ? strokeColor : 'rgba(148,163,184,0.6)';
    ctx.lineWidth = 2;
    if (!this.penDown) ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Direction chevron
    ctx.rotate(heading);
    ctx.beginPath();
    ctx.moveTo(27, 0);
    ctx.lineTo(18, -6);
    ctx.lineTo(20, 0);
    ctx.lineTo(18, 6);
    ctx.closePath();
    ctx.fillStyle = strokeColor;
    ctx.fill();

    // Inner core dot (high contrast on white MS Paint paper)
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#18181b';
    ctx.fill();

    ctx.restore();

    // Floating active key badge below reticle
    const keys = [...this.engine.contactKeys]
      .map((id) =>
        this.calibration ? this.calibration.getLetterForSlot(id) : SPHERE_KEYS[id]?.letter
      )
      .filter(Boolean);
    if (keys.length > 0) {
      ctx.save();
      ctx.font = '700 11px "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#242424';
      ctx.fillText(keys.join(' · '), x, y + 32);
      ctx.restore();
    }
  }
}

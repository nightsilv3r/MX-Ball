import { CalibrationStore } from './calibrationStore.js';
import { RollingEngine } from './rollingEngine.js';
import { InputBridge } from './inputBridge.js';
import { SphereViz3D } from './sphereViz3D.js';
import { MiniLogo3D } from './miniLogo3D.js';
import { PaintGame } from './paintGame.js';
import { SoundRollGame } from './soundRollGame.js';
import { MazeGame } from './mazeGame.js';
import { SnakeGame } from './snakeGame.js';
import { SpaceGame } from './spaceGame.js';
import { StoryGame } from './storyGame.js';
import { CalibrationView } from './calibrationView.js';
import { CalibrationViz3D } from './calibrationViz3D.js';

// Core systems
const calibration = new CalibrationStore();
const engine = new RollingEngine();

const miniLogo3D = new MiniLogo3D(document.getElementById('mx-logo-3d'), engine);

const threeContainer = document.getElementById('three-container');
const viz3D = new SphereViz3D(threeContainer, engine);

const paintCanvas = document.getElementById('paint-canvas');
const paintGame = new PaintGame(paintCanvas, engine, calibration, (color) => {
  viz3D.setAccentColor(color);
  miniLogo3D.setAccentColor(color);
});

const soundRollGame = new SoundRollGame(
  document.getElementById('synth-container'),
  engine,
  calibration,
  {
    presetSelect: document.getElementById('synth-preset'),
    scaleSelect: document.getElementById('synth-scale'),
    btnSustain: document.getElementById('btn-synth-sustain'),
    notesHud: document.getElementById('synth-notes'),
    registerHud: document.getElementById('synth-register'),
    waveCanvas: document.getElementById('synth-waveform'),
    toast: document.getElementById('synth-toast'),
  }
);

const mazeGame = new MazeGame(document.getElementById('maze-container'), engine, calibration, {
  level: document.getElementById('maze-level'),
  gems: document.getElementById('maze-gems'),
  time: document.getElementById('maze-time'),
  winOverlay: document.getElementById('maze-win-overlay'),
  winStats: document.getElementById('maze-win-stats'),
});

const snakeGame = new SnakeGame(document.getElementById('snake-container'), engine, calibration, {
  score: document.getElementById('snake-score'),
  length: document.getElementById('snake-length'),
  best: document.getElementById('snake-best'),
  overOverlay: document.getElementById('snake-over-overlay'),
  overStats: document.getElementById('snake-over-stats'),
});

const spaceGame = new SpaceGame(document.getElementById('space-container'), engine, calibration, {
  score: document.getElementById('space-score'),
  time: document.getElementById('space-time'),
  shield: document.getElementById('space-shield'),
  blaster: document.getElementById('space-blaster'),
  best: document.getElementById('space-best'),
  overOverlay: document.getElementById('space-over-overlay'),
  overStats: document.getElementById('space-over-stats'),
});

const storyGame = new StoryGame(engine, calibration, {
  themeSelect: document.getElementById('story-theme'),
  btnAuto: document.getElementById('btn-story-auto'),
  btnClear: document.getElementById('btn-story-clear'),
  btnCopy: document.getElementById('btn-story-copy'),
  storyOutput: document.getElementById('story-output'),
  wordCount: document.getElementById('story-word-count'),
  nextRole: document.getElementById('story-next-role'),
  buffer: document.getElementById('story-buffer'),
  suggestions: document.getElementById('story-suggestions'),
});

let activeTab = 'paint';

// UI elements
const hudKeys = document.getElementById('hud-keys');
const hudHeading = document.getElementById('hud-heading');
const hudPos = document.getElementById('hud-pos');
const hudSpeed = document.getElementById('hud-speed');
const vizHemi = document.getElementById('viz-hemi');
const vizSpeed = document.getElementById('viz-speed');
const btnSnakePause = document.getElementById('btn-snake-pause');
const btnSpacePause = document.getElementById('btn-space-pause');
const btnThemeToggle = document.getElementById('btn-theme-toggle');

// Fluent 2 Dark / Light theme icon toggle (persisted)
function applyTheme(theme) {
  const isLight = theme === 'light';
  document.documentElement.dataset.theme = isLight ? 'light' : 'dark';
  btnThemeToggle.title = isLight ? 'Switch to Dark theme' : 'Switch to Light theme';
  try {
    localStorage.setItem('mx_fluent_theme', isLight ? 'light' : 'dark');
  } catch {
    // Ignore storage errors
  }
}
applyTheme(localStorage.getItem('mx_fluent_theme') || 'dark');
btnThemeToggle.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  applyTheme(next);
});

// Subtle Fluent Reveal Highlight pointer tracking on settings rows & bottom docks
document.addEventListener('pointermove', (e) => {
  const el = e.target.closest('.settings-row, .app-bottom-dock');
  if (!el) return;
  const r = el.getBoundingClientRect();
  el.style.setProperty('--rx', `${e.clientX - r.left}px`);
  el.style.setProperty('--ry', `${e.clientY - r.top}px`);
});

// Global Floating Windows (3D Sphere + Unified Active Keys/Telemetry)
const mainStage = document.querySelector('.main-stage');
const vizCard = document.getElementById('viz-card');
const telemetryCard = document.getElementById('telemetry-card');
const btnToggleSphere = document.getElementById('btn-toggle-sphere');
const btnToggleKeys = document.getElementById('btn-toggle-keys');
const btnVizAutoRoll = document.getElementById('btn-viz-autoroll');
const btnVizFullscreen = document.getElementById('btn-viz-fullscreen');
const btnVizClose = document.getElementById('btn-viz-close');
const btnTelemetryClose = document.getElementById('btn-telemetry-close');

function syncOverlayState() {
  const vizOpen = !vizCard.classList.contains('closed');
  const telOpen = !telemetryCard.classList.contains('closed');
  btnToggleSphere.classList.toggle('active', vizOpen);
  btnToggleKeys.classList.toggle('active', telOpen);
  if (vizOpen) {
    setTimeout(() => viz3D.resize(), 220);
    requestAnimationFrame(() => viz3D.resize());
  }
}

btnToggleSphere.addEventListener('click', () => {
  const willClose = !vizCard.classList.contains('closed');
  vizCard.classList.toggle('closed', willClose);
  if (willClose) vizCard.classList.remove('fullscreen');
  syncOverlayState();
});

btnToggleKeys.addEventListener('click', () => {
  telemetryCard.classList.toggle('closed');
  syncOverlayState();
});

btnVizAutoRoll.addEventListener('click', () => {
  if (activeTab === 'synth') {
    soundRollGame.synth.ensureStarted();
  }
  setDemoState(!engine.demoActive);
});

btnVizFullscreen.addEventListener('click', () => {
  vizCard.classList.toggle('fullscreen');
  syncOverlayState();
});

btnVizClose.addEventListener('click', () => {
  vizCard.classList.remove('fullscreen');
  vizCard.classList.add('closed');
  syncOverlayState();
});

btnTelemetryClose.addEventListener('click', () => {
  telemetryCard.classList.add('closed');
  syncOverlayState();
});

/**
 * Reusable drag-to-move + corner-handle free-resize helper for floating Acrylic windows.
 */
function makeFloatingWindow(cardEl, dragHandleEl, resizeHandleEl, minW, minH, onResize) {
  dragHandleEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || cardEl.classList.contains('fullscreen')) return;

    const stageRect = mainStage.getBoundingClientRect();
    const cardRect = cardEl.getBoundingClientRect();
    const offsetX = e.clientX - cardRect.left;
    const offsetY = e.clientY - cardRect.top;

    cardEl.style.right = 'auto';
    cardEl.style.left = `${cardRect.left - stageRect.left}px`;
    cardEl.style.top = `${cardRect.top - stageRect.top}px`;
    cardEl.classList.add('interacting');
    dragHandleEl.setPointerCapture(e.pointerId);

    const onMove = (ev) => {
      const sRect = mainStage.getBoundingClientRect();
      const maxLeft = Math.max(0, sRect.width - cardEl.offsetWidth);
      const maxTop = Math.max(0, sRect.height - cardEl.offsetHeight);
      const nextLeft = Math.max(0, Math.min(maxLeft, ev.clientX - sRect.left - offsetX));
      const nextTop = Math.max(0, Math.min(maxTop, ev.clientY - sRect.top - offsetY));
      cardEl.style.left = `${nextLeft}px`;
      cardEl.style.top = `${nextTop}px`;
    };

    const onUp = (ev) => {
      cardEl.classList.remove('interacting');
      if (dragHandleEl.hasPointerCapture(ev.pointerId)) {
        dragHandleEl.releasePointerCapture(ev.pointerId);
      }
      dragHandleEl.removeEventListener('pointermove', onMove);
      dragHandleEl.removeEventListener('pointerup', onUp);
      dragHandleEl.removeEventListener('pointercancel', onUp);
    };

    dragHandleEl.addEventListener('pointermove', onMove);
    dragHandleEl.addEventListener('pointerup', onUp);
    dragHandleEl.addEventListener('pointercancel', onUp);
  });

  resizeHandleEl.addEventListener('pointerdown', (e) => {
    if (cardEl.classList.contains('fullscreen')) return;
    e.preventDefault();

    const stageRect = mainStage.getBoundingClientRect();
    const cardRect = cardEl.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = cardRect.width;
    const startH = cardRect.height;

    cardEl.style.right = 'auto';
    cardEl.style.left = `${cardRect.left - stageRect.left}px`;
    cardEl.style.top = `${cardRect.top - stageRect.top}px`;
    cardEl.classList.add('interacting');
    resizeHandleEl.setPointerCapture(e.pointerId);

    const onMove = (ev) => {
      const sRect = mainStage.getBoundingClientRect();
      const curLeft = parseFloat(cardEl.style.left) || 0;
      const curTop = parseFloat(cardEl.style.top) || 0;
      const maxW = Math.max(minW, sRect.width - curLeft);
      const maxH = Math.max(minH, sRect.height - curTop);
      const nextW = Math.max(minW, Math.min(maxW, startW + (ev.clientX - startX)));
      const nextH = Math.max(minH, Math.min(maxH, startH + (ev.clientY - startY)));
      cardEl.style.width = `${nextW}px`;
      cardEl.style.height = `${nextH}px`;
      if (onResize) onResize();
    };

    const onUp = (ev) => {
      cardEl.classList.remove('interacting');
      if (resizeHandleEl.hasPointerCapture(ev.pointerId)) {
        resizeHandleEl.releasePointerCapture(ev.pointerId);
      }
      resizeHandleEl.removeEventListener('pointermove', onMove);
      resizeHandleEl.removeEventListener('pointerup', onUp);
      resizeHandleEl.removeEventListener('pointercancel', onUp);
      if (onResize) onResize();
    };

    resizeHandleEl.addEventListener('pointermove', onMove);
    resizeHandleEl.addEventListener('pointerup', onUp);
    resizeHandleEl.addEventListener('pointercancel', onUp);
  });
}

makeFloatingWindow(
  vizCard,
  document.getElementById('viz-drag-handle'),
  document.getElementById('viz-resize-handle'),
  200,
  200,
  () => viz3D.resize()
);

makeFloatingWindow(
  telemetryCard,
  document.getElementById('telemetry-drag-handle'),
  document.getElementById('telemetry-resize-handle'),
  170,
  130
);

function setDemoState(active) {
  engine.demoActive = active;
  btnVizAutoRoll.classList.toggle('checked', active);
  btnVizAutoRoll.setAttribute('aria-checked', String(active));
}

function updateSnakePauseLabel() {
  btnSnakePause.textContent = snakeGame.paused ? 'Resume' : 'Pause';
  btnSnakePause.classList.toggle('active', snakeGame.paused);
}

function updateSpacePauseLabel() {
  btnSpacePause.textContent = spaceGame.paused ? 'Resume' : 'Pause';
  btnSpacePause.classList.toggle('active', spaceGame.paused);
}

let calibrationView = null;

const inputBridge = new InputBridge(engine, calibration, {
  onTogglePen: () => {
    if (activeTab === 'synth') {
      soundRollGame.toggleSustain();
    } else if (activeTab === 'snake') {
      snakeGame.togglePause();
      updateSnakePauseLabel();
    } else if (activeTab === 'space') {
      spaceGame.togglePause();
      updateSpacePauseLabel();
    } else if (activeTab === 'story') {
      storyGame.commitTopSuggestion();
    }
  },
  onStopDemo: () => {
    setDemoState(false);
    storyGame.stopDemo();
    soundRollGame.stopDemo();
  },
  onCancelCapture: () => calibrationView?.cancelCalibration(),
});

const calibrationViz3D = new CalibrationViz3D(document.getElementById('cal-three-container'));

calibrationView = new CalibrationView(
  calibration,
  inputBridge,
  {
    hemiA: document.getElementById('hemi-disc-a'),
    hemiB: document.getElementById('hemi-disc-b'),
    banner: document.getElementById('cal-banner'),
    btnGuided: document.getElementById('btn-cal-guided'),
    btnCancel: document.getElementById('btn-cal-cancel'),
    btnReset: document.getElementById('btn-cal-reset'),
    btnExport: document.getElementById('btn-cal-export'),
    btnImport: document.getElementById('btn-cal-import'),
    fileImport: document.getElementById('file-cal-import'),
    vizLabel: document.getElementById('cal-viz-label'),
    progressWrap: document.getElementById('cal-progress-wrap'),
    progressFill: document.getElementById('cal-progress-fill'),
  },
  calibrationViz3D
);

// Tab switching
const tabs = document.querySelectorAll('.tab');
const panels = document.querySelectorAll('.tab-panel');
tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const target = tab.dataset.tab;
    activeTab = target;

    if (target !== 'hardware') {
      calibrationView.cancelCalibration();
    }
    if (target !== 'paint' && engine.demoActive) {
      setDemoState(false);
    }
    if (target !== 'story') {
      storyGame.stopDemo();
    }
    if (target !== 'synth') {
      soundRollGame.stopDemo();
    }

    tabs.forEach((t) => {
      t.classList.toggle('active', t === tab);
      t.setAttribute('aria-selected', String(t === tab));
    });
    panels.forEach((p) => {
      p.classList.toggle('active', p.id === `panel-${target}`);
    });

    if (target === 'paint') {
      paintGame.lastScreenX = null;
      paintGame.lastScreenY = null;
      requestAnimationFrame(() => paintGame.resize());
    } else if (target === 'synth') {
      soundRollGame.syncContactState();
      requestAnimationFrame(() => soundRollGame.resize());
    } else if (target === 'maze') {
      mazeGame.syncEngineOrigin();
      requestAnimationFrame(() => mazeGame.resize());
    } else if (target === 'snake') {
      snakeGame.syncEngineOrigin();
      requestAnimationFrame(() => snakeGame.resize());
    } else if (target === 'space') {
      spaceGame.syncEngineOrigin();
      requestAnimationFrame(() => spaceGame.resize());
    } else if (target === 'hardware') {
      requestAnimationFrame(() => calibrationViz3D.resize());
    }
  });
});

// Paint toolbar controls
document.querySelectorAll('[data-brush]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-brush]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    paintGame.setBrush(btn.dataset.brush);
  });
});

document.querySelectorAll('.swatch').forEach((swatch) => {
  swatch.addEventListener('click', () => {
    document.querySelectorAll('.swatch').forEach((s) => s.classList.remove('active'));
    swatch.classList.add('active');
    paintGame.setColor(swatch.dataset.color);
  });
});

const brushSlider = document.getElementById('brush-size');
brushSlider.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  const min = Number(e.target.min);
  const max = Number(e.target.max);
  e.target.style.setProperty('--pct', `${((val - min) / (max - min)) * 100}%`);
  paintGame.setBrushSize(val);
});

document.getElementById('btn-center').addEventListener('click', () => paintGame.centerSphere());
document.getElementById('btn-clear').addEventListener('click', () => paintGame.clear());
document.getElementById('btn-save').addEventListener('click', () => paintGame.exportPNG());

// Maze controls
document.getElementById('btn-maze-new').addEventListener('click', () => {
  mazeGame.loadLevel(mazeGame.level);
});

// Snake controls
btnSnakePause.addEventListener('click', () => {
  snakeGame.togglePause();
  updateSnakePauseLabel();
});
document.getElementById('btn-snake-restart').addEventListener('click', () => {
  snakeGame.resetGame();
  updateSnakePauseLabel();
});

// Space Asteroids controls
btnSpacePause.addEventListener('click', () => {
  spaceGame.togglePause();
  updateSpacePauseLabel();
});
document.getElementById('btn-space-restart').addEventListener('click', () => {
  spaceGame.resetGame();
  updateSpacePauseLabel();
});

// Press any key (or click overlay) to continue after Maze Cleared / Game Over
function handleEndScreenContinue() {
  if (activeTab === 'maze') return mazeGame.tryContinue();
  if (activeTab === 'snake') {
    if (snakeGame.tryContinue()) {
      updateSnakePauseLabel();
      return true;
    }
  }
  if (activeTab === 'space') {
    if (spaceGame.tryContinue()) {
      updateSpacePauseLabel();
      return true;
    }
  }
  return false;
}

window.addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (handleEndScreenContinue()) {
    e.preventDefault();
  }
});

['maze-win-overlay', 'snake-over-overlay', 'space-over-overlay'].forEach((id) => {
  document.getElementById(id).addEventListener('click', () => handleEndScreenContinue());
});

// Main animation loop
let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  const continuous = inputBridge.getContinuousVector();
  if ((continuous.x !== 0 || continuous.z !== 0) && engine.demoActive) {
    setDemoState(false);
    storyGame.stopDemo();
    soundRollGame.stopDemo();
  }

  if (activeTab === 'maze') {
    mazeGame.updateAndRender(dt, continuous);
  } else if (activeTab === 'snake') {
    snakeGame.updateAndRender(dt, continuous);
  } else if (activeTab === 'space') {
    spaceGame.updateAndRender(dt, continuous);
  } else if (activeTab === 'story') {
    storyGame.updateAndRender(dt, continuous);
  } else if (activeTab === 'synth') {
    soundRollGame.updateAndRender(dt, continuous);
  } else {
    engine.update(dt, continuous);
    if (activeTab === 'paint') {
      paintGame.updateAndRender(dt);
    }
  }

  // Always render the live transparent 3D MX logo top-right
  miniLogo3D.render(dt);

  // Update global 3D popover when open
  btnVizAutoRoll.classList.toggle('checked', engine.demoActive);
  btnVizAutoRoll.setAttribute('aria-checked', String(engine.demoActive));
  if (!vizCard.classList.contains('closed')) {
    viz3D.render(dt);
    vizHemi.textContent = `Top: Hemisphere ${engine.getTopHemisphere()}`;
    vizSpeed.textContent = `${(engine.speed * 4.5).toFixed(1)} cm/s`;
  }

  // Update unified Active Keys & Telemetry floating window when open
  if (!telemetryCard.classList.contains('closed')) {
    const rolledLetters = [...engine.contactKeys].map((id) => calibration.getLetterForSlot(id));
    hudKeys.textContent = rolledLetters.length ? rolledLetters.join(' · ') : '—';
    hudKeys.classList.toggle('active', rolledLetters.length > 0);

    const headingDeg = ((Math.round((engine.heading * 180) / Math.PI) % 360) + 360) % 360;
    hudHeading.textContent = `${headingDeg}°`;
    hudPos.textContent = `${engine.position.x.toFixed(1)}, ${engine.position.z.toFixed(1)}`;
    hudSpeed.textContent = `${(engine.speed * 4.5).toFixed(1)} cm/s`;
  }

  if (activeTab === 'hardware') {
    calibrationView.syncPressedSlots(engine.contactKeys);
    calibrationViz3D.setPressedSlots(engine.contactKeys);
    calibrationViz3D.render(dt);
  }
}

requestAnimationFrame(animate);

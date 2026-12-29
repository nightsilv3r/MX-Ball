import * as THREE from 'three';
import { createMXSphereModel } from './sphereMesh.js';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function midiToName(midi) {
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const oct = Math.floor(midi / 12) - 1;
  return `${name}${oct}`;
}

/**
 * Computes a luminous color based on both the musical note (pitch class 0..11)
 * and octave height (bass = deeper rich tones, treble = brighter shimmering tones).
 */
function midiToColor(midi) {
  const pitchClass = ((midi % 12) + 12) % 12;
  const hue = (pitchClass / 12) * 360;
  // Normalize height roughly from C2 (36) to C6 (84)
  const heightNorm = Math.max(0, Math.min(1, (midi - 36) / 48));
  const sat = Math.round(92 - heightNorm * 14);
  const light = Math.round(44 + heightNorm * 28);
  return new THREE.Color(`hsl(${Math.round(hue)}, ${sat}%, ${light}%)`);
}

export const INSTRUMENTS = [
  { id: 'grand', index: 0, name: 'Grand Klavier', color: '#ff2e88' },
  { id: 'rhodes', index: 1, name: 'Rhodes EP', color: '#38bdf8' },
  { id: 'celesta', index: 2, name: 'Crystal Celesta', color: '#e2e8f0' },
  { id: 'synth', index: 3, name: 'Analog Synth', color: '#c084fc' },
  { id: 'marimba', index: 4, name: 'Warm Marimba', color: '#facc15' },
  { id: 'organ', index: 5, name: 'Space Organ', color: '#4ade80' },
  { id: 'guitar', index: 6, name: 'Plucked Guitar', color: '#fb923c' },
  { id: 'trumpet', index: 7, name: 'Brass Trumpet', color: '#f59e0b' },
];

const INSTRUMENT_BY_ID = Object.fromEntries(INSTRUMENTS.map((i) => [i.id, i]));

const SCALES = {
  major: {
    id: 'major',
    label: 'C Dur',
    short: 'C DUR',
    color: '#ff7eb6',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    trebleRoot: 60,
    bassRoot: 48,
  },
  minor: {
    id: 'minor',
    label: 'A Moll',
    short: 'A MOLL',
    color: '#60a5fa',
    intervals: [0, 2, 3, 5, 7, 8, 10],
    trebleRoot: 57,
    bassRoot: 45,
  },
  dminor: {
    id: 'dminor',
    label: 'D Moll',
    short: 'D MOLL',
    color: '#818cf8',
    intervals: [0, 2, 3, 5, 7, 8, 10],
    trebleRoot: 62,
    bassRoot: 50,
  },
  pentatonic: {
    id: 'pentatonic',
    label: 'Pentatonik',
    short: 'PENTA',
    color: '#fbbf24',
    intervals: [0, 2, 4, 7, 9],
    trebleRoot: 60,
    bassRoot: 48,
  },
  blues: {
    id: 'blues',
    label: 'Blues',
    short: 'BLUES',
    color: '#f97316',
    intervals: [0, 3, 5, 6, 7, 10],
    trebleRoot: 60,
    bassRoot: 48,
  },
  japanese: {
    id: 'japanese',
    label: 'Hirajoshi',
    short: 'JAPAN',
    color: '#f43f5e',
    intervals: [0, 2, 3, 7, 8],
    trebleRoot: 60,
    bassRoot: 48,
  },
  chromatic: {
    id: 'chromatic',
    label: 'Chromatisch',
    short: 'CHROMA',
    color: '#94a3b8',
    intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    trebleRoot: 60,
    bassRoot: 47,
  },
};

const SCALE_LIST = Object.values(SCALES);

function buildSlotMidiMap(scaleKey) {
  const spec = SCALES[scaleKey] || SCALES.major;
  const iv = spec.intervals;
  const map = new Array(26);

  const noteAt = (root, step) => {
    const oct = Math.floor(step / iv.length);
    const deg = step % iv.length;
    return root + oct * 12 + iv[deg];
  };

  for (let i = 0; i < 13; i++) map[i] = noteAt(spec.trebleRoot, i);
  for (let i = 0; i < 13; i++) map[13 + i] = noteAt(spec.bassRoot, i);
  return map;
}

/**
 * Polyphonic Web Audio API Multi-Instrument Synthesizer
 * Supports 8 instruments: Grand Klavier, Rhodes EP, Crystal Celesta,
 * Analog Synth, Warm Marimba, Space Organ, Plucked Guitar, and Brass Trumpet.
 */
class MultiInstrumentSynth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.analyser = null;
    this.preset = 'grand';
    this.sustain = true;
    this.activeVoices = new Map();
  }

  ensureStarted() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.master = this.ctx.createGain();
      this.master.gain.value = 0.52;

      const delay = this.ctx.createDelay(0.6);
      delay.delayTime.value = 0.24;
      const delayFeedback = this.ctx.createGain();
      delayFeedback.gain.value = 0.26;
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2200;
      const wetGain = this.ctx.createGain();
      wetGain.gain.value = 0.24;

      delay.connect(delayFilter);
      delayFilter.connect(delayFeedback);
      delayFeedback.connect(delay);
      delayFilter.connect(wetGain);

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;

      this.master.connect(this.analyser);
      this.master.connect(delay);
      wetGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  playPickupChime(midiNotes = [72, 76, 79, 84]) {
    this.ensureStarted();
    const now = this.ctx.currentTime;
    midiNotes.forEach((midi, idx) => {
      const freq = midiToFreq(midi);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.045);
      gain.gain.linearRampToValueAtTime(0.14, now + idx * 0.045 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + idx * 0.045 + 0.28);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.3);
    });
  }

  noteOn(slotId, midi, velocity = 0.8) {
    this.ensureStarted();
    this.noteOff(slotId);

    const now = this.ctx.currentTime;
    const freq = midiToFreq(midi);
    const vel = Math.max(0.25, Math.min(1, velocity));

    const voiceGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';

    const oscs = [];
    let releaseTime = this.sustain ? 2.4 : 0.45;
    let maxDur = this.sustain ? 3.4 : 1.4;

    if (this.preset === 'grand') {
      filter.frequency.setValueAtTime(1600 + vel * 2800, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 1.8);

      const o1 = this.ctx.createOscillator();
      o1.type = 'triangle';
      o1.frequency.setValueAtTime(freq, now);

      const o2 = this.ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.setValueAtTime(freq * 2, now);
      const o2g = this.ctx.createGain();
      o2g.gain.value = 0.24;

      const o3 = this.ctx.createOscillator();
      o3.type = 'sawtooth';
      o3.frequency.setValueAtTime(freq * 1.0018, now);
      const o3g = this.ctx.createGain();
      o3g.gain.value = 0.14;

      o1.connect(filter);
      o2.connect(o2g); o2g.connect(filter);
      o3.connect(o3g); o3g.connect(filter);
      oscs.push(o1, o2, o3);

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.26 * vel, now + 0.012);
      voiceGain.gain.exponentialRampToValueAtTime(0.0008, now + (this.sustain ? 2.8 : 1.1));
    } else if (this.preset === 'rhodes') {
      filter.frequency.setValueAtTime(2400 + vel * 1800, now);
      filter.frequency.exponentialRampToValueAtTime(700, now + 1.6);

      const o1 = this.ctx.createOscillator();
      o1.type = 'sine';
      o1.frequency.setValueAtTime(freq, now);

      const o2 = this.ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.setValueAtTime(freq * 3, now);
      const o2g = this.ctx.createGain();
      o2g.gain.setValueAtTime(0.18 * vel, now);
      o2g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      o1.connect(filter);
      o2.connect(o2g); o2g.connect(filter);
      oscs.push(o1, o2);

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.28 * vel, now + 0.015);
      voiceGain.gain.exponentialRampToValueAtTime(0.0008, now + (this.sustain ? 3.2 : 1.2));
    } else if (this.preset === 'celesta') {
      filter.frequency.setValueAtTime(5200, now);

      const o1 = this.ctx.createOscillator();
      o1.type = 'sine';
      o1.frequency.setValueAtTime(freq * 2, now);

      const o2 = this.ctx.createOscillator();
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(freq * 4, now);
      const o2g = this.ctx.createGain();
      o2g.gain.setValueAtTime(0.16 * vel, now);
      o2g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      o1.connect(filter);
      o2.connect(o2g); o2g.connect(filter);
      oscs.push(o1, o2);

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.2 * vel, now + 0.008);
      voiceGain.gain.exponentialRampToValueAtTime(0.0008, now + (this.sustain ? 2.4 : 0.9));
      releaseTime = 1.6;
    } else if (this.preset === 'synth') {
      // Detuned dual-sawtooth analog synth with resonant filter sweep
      filter.Q.value = 5.5;
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(2800 + vel * 2000, now + 0.06);
      filter.frequency.exponentialRampToValueAtTime(500, now + 1.4);

      const o1 = this.ctx.createOscillator();
      o1.type = 'sawtooth';
      o1.frequency.setValueAtTime(freq * 0.996, now);

      const o2 = this.ctx.createOscillator();
      o2.type = 'sawtooth';
      o2.frequency.setValueAtTime(freq * 1.004, now);

      o1.connect(filter);
      o2.connect(filter);
      oscs.push(o1, o2);

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.2 * vel, now + 0.015);
      voiceGain.gain.exponentialRampToValueAtTime(0.0008, now + (this.sustain ? 2.2 : 0.8));
    } else if (this.preset === 'marimba') {
      // Woody percussive marimba mallet strike
      filter.frequency.setValueAtTime(2800, now);

      const o1 = this.ctx.createOscillator();
      o1.type = 'sine';
      o1.frequency.setValueAtTime(freq, now);

      const o2 = this.ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.setValueAtTime(freq * 4, now);
      const o2g = this.ctx.createGain();
      o2g.gain.setValueAtTime(0.32 * vel, now);
      o2g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      o1.connect(filter);
      o2.connect(o2g); o2g.connect(filter);
      oscs.push(o1, o2);

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.32 * vel, now + 0.005);
      voiceGain.gain.exponentialRampToValueAtTime(0.0008, now + (this.sustain ? 0.95 : 0.5));
      maxDur = 1.1;
    } else if (this.preset === 'guitar') {
      // Plucked Guitar: bright pick attack decaying rapidly into warm woody string resonance
      filter.Q.value = 1.8;
      filter.frequency.setValueAtTime(4200 + vel * 2400, now);
      filter.frequency.exponentialRampToValueAtTime(520, now + 0.55);

      const o1 = this.ctx.createOscillator();
      o1.type = 'sawtooth';
      o1.frequency.setValueAtTime(freq, now);

      const o2 = this.ctx.createOscillator();
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(freq * 2, now);
      const o2g = this.ctx.createGain();
      o2g.gain.setValueAtTime(0.28 * vel, now);
      o2g.gain.exponentialRampToValueAtTime(0.01, now + 0.22);

      o1.connect(filter);
      o2.connect(o2g); o2g.connect(filter);
      oscs.push(o1, o2);

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.28 * vel, now + 0.004);
      voiceGain.gain.exponentialRampToValueAtTime(0.0008, now + (this.sustain ? 2.1 : 0.85));
      maxDur = 2.3;
    } else if (this.preset === 'trumpet') {
      // Brass Trumpet: lip-buzz sawtooth with characteristic brass filter swell + vibrato
      filter.Q.value = 2.6;
      filter.frequency.setValueAtTime(380, now);
      filter.frequency.exponentialRampToValueAtTime(2900 + vel * 1400, now + 0.065);
      filter.frequency.exponentialRampToValueAtTime(1600, now + 0.9);

      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 5.6;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.setValueAtTime(0, now);
      lfoGain.gain.linearRampToValueAtTime(freq * 0.009, now + 0.25);
      lfo.connect(lfoGain);

      const o1 = this.ctx.createOscillator();
      o1.type = 'sawtooth';
      o1.frequency.setValueAtTime(freq, now);
      lfoGain.connect(o1.frequency);

      const o2 = this.ctx.createOscillator();
      o2.type = 'square';
      o2.frequency.setValueAtTime(freq * 1.002, now);
      const o2g = this.ctx.createGain();
      o2g.gain.value = 0.2;

      o1.connect(filter);
      o2.connect(o2g); o2g.connect(filter);
      oscs.push(o1, o2, lfo);

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.24 * vel, now + 0.055);
      voiceGain.gain.exponentialRampToValueAtTime(0.0008, now + (this.sustain ? 1.8 : 0.75));
      maxDur = 2.0;
    } else {
      // Space Organ: lush drawbar harmonics + subtle vibrato LFO
      filter.frequency.setValueAtTime(2600, now);

      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 5.4;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = freq * 0.006;
      lfo.connect(lfoGain);

      const ratios = [
        { r: 1, g: 0.45 },
        { r: 2, g: 0.25 },
        { r: 3, g: 0.14 },
        { r: 0.5, g: 0.2 },
      ];
      for (const h of ratios) {
        const o = this.ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(freq * h.r, now);
        lfoGain.connect(o.frequency);
        const hg = this.ctx.createGain();
        hg.gain.value = h.g;
        o.connect(hg);
        hg.connect(filter);
        oscs.push(o);
      }
      oscs.push(lfo);

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.24 * vel, now + 0.045);
      voiceGain.gain.exponentialRampToValueAtTime(0.0008, now + (this.sustain ? 3.2 : 1.0));
    }

    filter.connect(voiceGain);
    voiceGain.connect(this.master);

    oscs.forEach((o) => o.start(now));
    oscs.forEach((o) => o.stop(now + maxDur + 0.05));

    const voice = {
      stop: () => {
        if (!this.ctx || this.sustain) return;
        const t = this.ctx.currentTime;
        voiceGain.gain.cancelScheduledValues(t);
        voiceGain.gain.setValueAtTime(Math.max(0.001, voiceGain.gain.value), t);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.35, releaseTime));
      },
    };

    this.activeVoices.set(slotId, voice);
  }

  noteOff(slotId) {
    const v = this.activeVoices.get(slotId);
    if (v) {
      v.stop();
      this.activeVoices.delete(slotId);
    }
  }

  getWaveformData(targetArray) {
    if (!this.analyser) return false;
    this.analyser.getByteTimeDomainData(targetArray);
    return true;
  }
}

export class SoundRollGame {
  constructor(container, engine, calibration, elements) {
    this.container = container;
    this.engine = engine;
    this.calibration = calibration;
    this.els = elements;

    this.synth = new MultiInstrumentSynth();
    this.scaleKey = 'major';
    this.slotMidi = buildSlotMidiMap(this.scaleKey);

    this.demoActive = false;
    this.lastContactSet = new Set(this.engine.contactKeys);
    this.recentNotes = [];
    this.ripples = [];
    this.rippleSeq = 0;

    // Random instrument & Tonart powerups on the tabletop
    this.powerups = [];
    this.maxPowerups = 5;
    this.powerupSpawnTimer = 0;

    // Pointer drag-to-roll
    this.dragging = false;
    this.lastPointer = null;

    this.waveData = new Uint8Array(256);
    this.waveCtx = this.els.waveCanvas.getContext('2d');
    this.waveColor = '#ff2e88';

    // GPU water shader wave ring buffer (up to 10 simultaneous colored water waves)
    // waterWaveData: (x, z, startTime, strength)
    // waterWaveMeta: (instrumentIndex, pitchNorm, headingRad, reserved)
    this.maxWaterWaves = 10;
    this.waterWaveIdx = 0;
    this.waterTime = 0;
    this.waterWaveData = Array.from({ length: this.maxWaterWaves }, () => new THREE.Vector4(0, 0, -99, 0));
    this.waterWaveMeta = Array.from({ length: this.maxWaterWaves }, () => new THREE.Vector4(0, 0.5, 0, 0));
    this.waterWaveColors = Array.from({ length: this.maxWaterWaves }, () => new THREE.Color('#ff2e88'));

    this._initThree();
    this._bindPointer();
    this._bindControls();

    // Seed initial powerups (2 instruments + 2 Tonarten)
    this._spawnPowerup('instrument');
    this._spawnPowerup('scale');
    this._spawnPowerup('instrument');
    this._spawnPowerup('scale');

    this._resizeObserver = new ResizeObserver(() => this.resize());
    this._resizeObserver.observe(container);
  }

  _initThree() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#090c14');

    const w = this.container.clientWidth || 960;
    const h = this.container.clientHeight || 640;

    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 100);
    this.camera.position.set(0, 22, 0.01);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // Lights
    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.72));

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
    keyLight.position.set(5, 10, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(keyLight);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.75);
    rim.position.set(-6, 4, -5);
    this.scene.add(rim);

    // Interactive GLSL Water Shader Floor — subtle, instrument-specific wave physics & reflections
    this.waterUniforms = {
      uTime: { value: 0 },
      uBallPos: { value: new THREE.Vector2(0, 0) },
      uAccentColor: { value: new THREE.Color('#ff2e88') },
      uInstrument: { value: 0.0 },
      uWaves: { value: this.waterWaveData },
      uWaveMeta: { value: this.waterWaveMeta },
      uWaveColors: { value: this.waterWaveColors },
    };

    const waterMat = new THREE.ShaderMaterial({
      uniforms: this.waterUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec2 uBallPos;
        uniform vec3 uAccentColor;
        uniform float uInstrument;
        uniform vec4 uWaves[10];
        uniform vec4 uWaveMeta[10];
        uniform vec3 uWaveColors[10];
        varying vec3 vWorldPos;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        void main() {
          vec2 p = vWorldPos.xz;

          // Subtle instrument-tuned ambient water character
          float calmSpeed = (uInstrument > 4.5 && uInstrument < 5.5) ? 0.18 : 0.28;
          float n1 = noise(p * 0.42 + vec2(uTime * calmSpeed, -uTime * 0.21));
          float n2 = noise(p * 0.88 - vec2(uTime * 0.32, uTime * 0.18));
          float ambientHeight = n1 * 0.6 + n2 * 0.4;

          // Deep tranquil water base subtly tinted by active instrument mood
          vec3 baseDark = vec3(0.025, 0.04, 0.075);
          vec3 baseMid = mix(vec3(0.055, 0.095, 0.155), uAccentColor * 0.14, 0.16);
          vec3 col = mix(baseDark, baseMid, ambientHeight);

          // Delicate organic water caustics
          float caustic = smoothstep(0.68, 0.95, abs(sin(p.x * 0.85 + n1 * 3.2 + uTime * 0.6) * cos(p.y * 0.85 + n2 * 3.2 - uTime * 0.55)));
          col += vec3(0.04, 0.07, 0.12) * caustic * 0.35;

          // Accumulate subtle instrument-specific water waves & reflections
          vec3 waveGlow = vec3(0.0);
          float totalCrest = 0.0;

          for (int i = 0; i < 10; i++) {
            vec4 w = uWaves[i]; // x, z, startTime, strength
            vec4 m = uWaveMeta[i]; // instIndex, pitchNorm, heading, 0
            float age = uTime - w.z;

            if (age > 0.0 && age < 5.2 && w.w > 0.0) {
              vec2 dvec = p - w.xy;
              float dist = length(dvec);
              float inst = m.x;
              float pitch = m.y;

              float speed = 3.2 + pitch * 1.4;
              float radius = age * speed;
              float crest = 0.0;
              float reflection = 0.0;

              if (inst < 0.5) {
                // 0: Grand Klavier — classic graceful concentric water rings
                float band = exp(-pow((dist - radius) * 1.35, 2.0));
                float fade = exp(-age * 0.82) * w.w;
                float ring = 0.5 + 0.5 * sin((dist - radius) * 7.0);
                crest = band * (0.45 + 0.55 * ring) * fade;
                reflection = exp(-dist * 0.24) * exp(-age * 1.1) * 0.22 * w.w;
              } else if (inst < 1.5) {
                // 1: Rhodes EP — wide, soft velvet bloom swells
                float band = exp(-pow((dist - radius * 0.82) * 0.72, 2.0));
                float fade = exp(-age * 0.65) * w.w;
                crest = band * fade * 0.78;
                reflection = exp(-dist * 0.18) * exp(-age * 0.9) * 0.26 * w.w;
              } else if (inst < 2.5) {
                // 2: Crystal Celesta — fine shimmering interference ripples + tiny glints
                float band = exp(-pow((dist - radius * 1.1) * 1.9, 2.0));
                float fade = exp(-age * 0.9) * w.w;
                float shimmer = pow(0.5 + 0.5 * sin((dist - radius) * 16.0 + n2 * 4.0), 3.0);
                crest = band * (0.35 + 0.85 * shimmer) * fade;
                reflection = exp(-dist * 0.3) * exp(-age * 1.25) * 0.18 * w.w;
              } else if (inst < 3.5) {
                // 3: Analog Synth — subtle geometric square/diamond pulse riding the wave
                float manhattan = abs(dvec.x) + abs(dvec.y);
                float dShape = mix(dist, manhattan * 0.78, 0.55);
                float band = exp(-pow((dShape - radius) * 1.5, 2.0));
                float scan = 0.65 + 0.35 * sin(p.y * 5.0 - uTime * 3.0);
                float fade = exp(-age * 0.85) * w.w;
                crest = band * scan * fade * 0.9;
                reflection = exp(-dShape * 0.26) * exp(-age * 1.1) * 0.2 * w.w;
              } else if (inst < 4.5) {
                // 4: Warm Marimba — crisp wooden double-bounce concentric droplet
                float r1 = exp(-pow((dist - radius * 1.15) * 2.1, 2.0));
                float r2 = exp(-pow((dist - max(0.0, radius * 1.15 - 0.95)) * 2.2, 2.0)) * 0.55;
                float fade = exp(-age * 1.15) * w.w;
                crest = (r1 + r2) * fade * 0.95;
                reflection = exp(-dist * 0.35) * exp(-age * 1.5) * 0.18 * w.w;
              } else if (inst < 5.5) {
                // 5: Space Organ — slow breathing harmonic aura with gentle vibrato
                float vib = sin(uTime * 5.5 + dist * 1.8) * 0.18;
                float band = exp(-pow((dist - radius * 0.62 + vib) * 0.65, 2.0));
                float fade = exp(-age * 0.52) * w.w;
                crest = band * fade * 0.72;
                reflection = exp(-dist * 0.16) * exp(-age * 0.75) * 0.24 * w.w;
              } else if (inst < 6.5) {
                // 6: Plucked Guitar — subtle elongated plucked-string harmonic wave
                float c = cos(m.z);
                float s = sin(m.z);
                vec2 rot = vec2(dvec.x * c + dvec.y * s, -dvec.x * s + dvec.y * c);
                float stringDist = length(vec2(rot.x * 0.52, rot.y * 1.45));
                float pluck = 0.5 + 0.5 * sin(rot.x * 6.0 - age * 14.0);
                float band = exp(-pow((stringDist - radius * 0.9) * 1.4, 2.0));
                float fade = exp(-age * 0.95) * w.w;
                crest = band * (0.45 + 0.55 * pluck) * fade * 0.92;
                reflection = exp(-stringDist * 0.26) * exp(-age * 1.2) * 0.2 * w.w;
              } else {
                // 7: Brass Trumpet — warm directional fan / flare swell
                vec2 dir = vec2(cos(m.z), sin(m.z));
                float align = 0.55 + 0.45 * max(0.0, dot(normalize(dvec + 0.0001), dir));
                float band = exp(-pow((dist - radius * 1.05) * 1.1, 2.0));
                float fade = exp(-age * 0.8) * w.w;
                crest = band * align * fade * 0.95;
                reflection = exp(-dist * 0.22) * align * exp(-age * 1.05) * 0.24 * w.w;
              }

              waveGlow += uWaveColors[i] * (crest * 0.62 + reflection);
              totalCrest += crest * 0.65;
            }
          }

          // Subtle glossy specular glint on displaced water crests
          float spec = pow(clamp(totalCrest + ambientHeight * 0.22, 0.0, 1.0), 3.2);
          col += waveGlow;
          col += vec3(0.85, 0.92, 1.0) * spec * 0.2;

          // Delicate colored reflection directly beneath the rolling MX sphere
          float ballDist = length(p - uBallPos);
          float ballGlow = exp(-ballDist * 0.62) * 0.2;
          col += uAccentColor * ballGlow * (0.75 + 0.25 * n2);

          // Gentle vignette toward far edges
          float vig = smoothstep(28.0, 4.0, length(p));
          col *= mix(0.42, 1.0, vig);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), waterMat);
    this.floor.rotation.x = -Math.PI / 2;
    this.scene.add(this.floor);

    // Compact 3D MX Sphere viewed from directly above
    this.sphereModel = createMXSphereModel(0.55);
    this.accentColor = new THREE.Color('#ff2e88');
    this.scene.add(this.sphereModel.root);

    this.rippleGroup = new THREE.Group();
    this.scene.add(this.rippleGroup);

    this.powerupGroup = new THREE.Group();
    this.scene.add(this.powerupGroup);
  }

  _bindPointer() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      this.synth.ensureStarted();
      this.dragging = true;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      dom.setPointerCapture(e.pointerId);
    });
    dom.addEventListener('pointermove', (e) => {
      if (!this.dragging || !this.lastPointer) return;
      const dx = (e.clientX - this.lastPointer.x) / 42;
      const dz = (e.clientY - this.lastPointer.y) / 42;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      this.engine.rollByGroundDelta(dx, dz, 1 / 60);
    });
    const end = (e) => {
      this.dragging = false;
      this.lastPointer = null;
      if (dom.hasPointerCapture(e.pointerId)) dom.releasePointerCapture(e.pointerId);
    };
    dom.addEventListener('pointerup', end);
    dom.addEventListener('pointercancel', end);
  }

  _bindControls() {
    this.els.presetSelect.addEventListener('change', (e) => {
      this.synth.ensureStarted();
      this.setInstrument(e.target.value, false);
    });

    this.els.scaleSelect.addEventListener('change', (e) => {
      this.synth.ensureStarted();
      this.setScale(e.target.value, false);
    });

    this.els.btnSustain.addEventListener('click', () => this.toggleSustain());
  }

  syncContactState() {
    this.lastContactSet = new Set(this.engine.contactKeys);
  }

  stopDemo() {
    this.demoActive = false;
  }

  setScale(scaleKey, fromPowerup = false) {
    const spec = SCALES[scaleKey] || SCALES.major;
    this.scaleKey = spec.id;
    this.slotMidi = buildSlotMidiMap(spec.id);
    this.els.scaleSelect.value = spec.id;

    if (fromPowerup && this.els.toast) {
      this._showToast(`Tonart: ${spec.label}`, spec.color);
    }
  }

  _showToast(text, colorHex) {
    if (!this.els.toast) return;
    this.els.toast.textContent = text;
    this.els.toast.style.borderLeftColor = colorHex;
    this.els.toast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.els.toast.classList.remove('show');
    }, 1700);
  }

  setInstrument(id, fromPowerup = false) {
    const inst = INSTRUMENT_BY_ID[id] || INSTRUMENTS[0];
    this.synth.preset = inst.id;
    this.waveColor = inst.color;
    this.accentColor.set(inst.color);
    this.els.presetSelect.value = inst.id;

    if (fromPowerup) {
      this._showToast(`Instrument: ${inst.name}`, inst.color);
    }
  }

  _getVisibleBounds() {
    const halfH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5)) * this.camera.position.y;
    const halfW = halfH * this.camera.aspect;
    return { halfW, halfH };
  }

  _spawnPowerup(forcedKind = null) {
    // Balance instrument (crystal) and Tonart (halo ring) powerups
    const instCount = this.powerups.filter((p) => p.kind === 'instrument').length;
    const scaleCount = this.powerups.filter((p) => p.kind === 'scale').length;
    const kind = forcedKind || (scaleCount < instCount ? 'scale' : Math.random() < 0.5 ? 'instrument' : 'scale');

    let payload;
    if (kind === 'instrument') {
      const choices = INSTRUMENTS.filter((i) => i.id !== this.synth.preset);
      payload = choices[Math.floor(Math.random() * choices.length)] || INSTRUMENTS[0];
    } else {
      const choices = SCALE_LIST.filter((s) => s.id !== this.scaleKey);
      payload = choices[Math.floor(Math.random() * choices.length)] || SCALE_LIST[0];
    }

    const { halfW, halfH } = this._getVisibleBounds();
    const spanX = Math.max(4, halfW - 2.2);
    const spanZ = Math.max(3, halfH - 2.4);

    let x = 0;
    let z = 0;
    const pos = this.engine.position;
    for (let tries = 0; tries < 20; tries++) {
      x = (Math.random() * 2 - 1) * spanX;
      z = (Math.random() * 2 - 1) * spanZ;
      const farFromBall = Math.hypot(x - pos.x, z - pos.z) > 3.2;
      const farFromOthers = this.powerups.every((p) => Math.hypot(x - p.x, z - p.z) > 2.8);
      if (farFromBall && farFromOthers) break;
    }

    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const colorObj = new THREE.Color(payload.color);
    // Diamonds (Octahedron) for Instruments, Round (Sphere) for Tonarten — no text labels
    const meshGeo =
      kind === 'instrument'
        ? new THREE.OctahedronGeometry(0.48, 0)
        : new THREE.SphereGeometry(0.42, 24, 18);

    const crystal = new THREE.Mesh(
      meshGeo,
      new THREE.MeshStandardMaterial({
        color: colorObj,
        emissive: colorObj,
        emissiveIntensity: 0.78,
        roughness: 0.2,
        metalness: 0.3,
      })
    );
    crystal.position.y = 0.65;
    crystal.castShadow = true;
    group.add(crystal);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 32),
      new THREE.MeshBasicMaterial({
        color: colorObj,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03 + (this.rippleSeq++ % 32) * 0.002;
    group.add(ring);

    this.powerupGroup.add(group);
    this.powerups.push({
      group,
      crystal,
      ring,
      kind,
      payload,
      x,
      z,
      age: 0,
      lifetime: 16 + Math.random() * 10,
      phase: Math.random() * Math.PI * 2,
    });
  }

  _removePowerup(index) {
    const p = this.powerups[index];
    this.powerupGroup.remove(p.group);
    this.powerups.splice(index, 1);
  }

  toggleSustain() {
    this.synth.sustain = !this.synth.sustain;
    this.els.btnSustain.classList.toggle('checked', this.synth.sustain);
    this.els.btnSustain.setAttribute('aria-checked', String(this.synth.sustain));
  }

  _emitWaterWave(x, z, colorObj, strength = 0.85, pitchNorm = 0.5) {
    const idx = this.waterWaveIdx % this.maxWaterWaves;
    this.waterWaveIdx++;
    const inst = INSTRUMENT_BY_ID[this.synth.preset] || INSTRUMENTS[0];
    this.waterWaveData[idx].set(x, z, this.waterTime, strength);
    this.waterWaveMeta[idx].set(inst.index, pitchNorm, this.engine.heading, 0);
    this.waterWaveColors[idx].copy(colorObj);
  }

  _spawnRipple(x, z, colorHex, maxScale = 5.2, pitchNorm = 0.5) {
    const colorObj = colorHex instanceof THREE.Color ? colorHex : new THREE.Color(colorHex);
    // All visual feedback now lives subtly inside the GLSL water shader itself
    this._emitWaterWave(x, z, colorObj, maxScale > 6 ? 1.15 : 0.82, pitchNorm);
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);

    const wc = this.els.waveCanvas;
    wc.width = Math.max(200, wc.clientWidth);
    wc.height = Math.max(40, wc.clientHeight);
  }

  _drawWaveform() {
    const c = this.els.waveCanvas;
    const ctx = this.waveCtx;
    const w = c.width;
    const h = c.height;

    ctx.clearRect(0, 0, w, h);

    const hasAudio = this.synth.getWaveformData(this.waveData);
    ctx.beginPath();
    ctx.lineWidth = 2;
    ctx.strokeStyle = this.waveColor;

    const len = this.waveData.length;
    for (let i = 0; i < len; i++) {
      const x = (i / (len - 1)) * w;
      const v = hasAudio ? (this.waveData[i] - 128) / 128 : 0;
      const y = h / 2 + v * (h * 0.42);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  updateAndRender(dt, continuousInput) {
    if ((continuousInput.x !== 0 || continuousInput.z !== 0) && this.demoActive) {
      this.stopDemo();
    }

    this.engine.update(dt, continuousInput);

    const pos = this.engine.position;
    const current = this.engine.contactKeys;

    // Trigger instrument notes when new switches touch the ground
    for (const slotId of current) {
      if (!this.lastContactSet.has(slotId)) {
        const midi = this.slotMidi[slotId];
        if (midi !== undefined) {
          const vel = Math.min(1, 0.48 + this.engine.speed * 0.14);
          this.synth.noteOn(slotId, midi, vel);

          // Pitch + octave-height color drives subtle instrument-specific water waves!
          const noteColor = midiToColor(midi);
          const pitchNorm = Math.max(0, Math.min(1, (midi - 36) / 48));
          this.accentColor.copy(noteColor);
          this.waveColor = `#${noteColor.getHexString()}`;
          this._spawnRipple(pos.x, pos.z, noteColor, 5.4, pitchNorm);

          const noteLabel = midiToName(midi);
          this.recentNotes.push(noteLabel);
          if (this.recentNotes.length > 6) this.recentNotes.shift();
          this.els.notesHud.textContent = this.recentNotes.join('  ');
        }
      }
    }

    for (const prevId of this.lastContactSet) {
      if (!current.has(prevId)) {
        this.synth.noteOff(prevId);
      }
    }
    this.lastContactSet = new Set(current);

    // Keep ball inside the fixed overhead viewport (wrap cleanly like Roll Paint)
    const { halfW, halfH } = this._getVisibleBounds();
    const pad = 0.6;
    if (pos.x < -halfW - pad) pos.x = halfW + pad * 0.5;
    if (pos.x > halfW + pad) pos.x = -halfW - pad * 0.5;
    if (pos.z < -halfH - pad) pos.z = halfH + pad * 0.5;
    if (pos.z > halfH + pad) pos.z = -halfH - pad * 0.5;

    // Update 3D MX sphere on the fixed tabletop stage
    this.sphereModel.root.position.x = pos.x;
    this.sphereModel.root.position.z = pos.z;
    this.sphereModel.body.quaternion.copy(this.engine.quaternion);
    this.sphereModel.updateKeycaps(current, this.accentColor, dt);

    // Bottom-of-screen letter indicator + HUD
    const activeLetters = [...current].map((id) => this.calibration.getLetterForSlot(id));
    const label = activeLetters.length ? activeLetters.join(' · ') : '—';
    if (this.els.keysHud) this.els.keysHud.textContent = label;
    if (this.els.bottomLetter) {
      this.els.bottomLetter.textContent = label;
      this.els.bottomLetter.classList.toggle('active', activeLetters.length > 0);
    }

    // Update & check random instrument powerups
    this.powerupSpawnTimer += dt;
    if (this.powerups.length < this.maxPowerups && this.powerupSpawnTimer > 3.5) {
      this.powerupSpawnTimer = 0;
      this._spawnPowerup();
    }

    const t = performance.now() * 0.003;
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const p = this.powerups[i];
      p.age += dt;

      // Animate crystal & ring
      p.crystal.rotation.y = t + p.phase;
      p.crystal.rotation.x = t * 0.6 + p.phase;
      p.ring.scale.setScalar(1 + Math.sin(t * 2.2 + p.phase) * 0.14);

      // Check pickup collision with the rolling sphere
      if (Math.hypot(pos.x - p.x, pos.z - p.z) < 1.25) {
        if (p.kind === 'instrument') {
          this.setInstrument(p.payload.id, true);
          this.synth.playPickupChime([72, 76, 79, 84]);
        } else {
          this.setScale(p.payload.id, true);
          // Play a quick 4-note arpeggio in the newly picked Tonart!
          const r = p.payload.trebleRoot;
          const iv = p.payload.intervals;
          const arp = [r, r + iv[1 % iv.length], r + iv[2 % iv.length], r + 12];
          this.synth.playPickupChime(arp);
        }
        this._spawnRipple(p.x, p.z, p.payload.color, 9.5);
        this._removePowerup(i);
        this._spawnPowerup(p.kind);
        continue;
      }

      // Gently expire old untouched powerups so fresh instruments cycle in
      if (p.age > p.lifetime) {
        this._removePowerup(i);
      }
    }

    // Animate expanding 3D floor ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.age += dt;
      const p = r.age / r.maxAge;
      if (p >= 1) {
        this.rippleGroup.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.ripples.splice(i, 1);
      } else {
        const s = 1 + p * r.maxScale;
        r.mesh.scale.setScalar(s);
        r.mesh.material.opacity = (1 - p) * 0.85;
      }
    }

    // Update GLSL water shader uniforms
    const activeInst = INSTRUMENT_BY_ID[this.synth.preset] || INSTRUMENTS[0];
    this.waterTime += dt;
    this.waterUniforms.uTime.value = this.waterTime;
    this.waterUniforms.uBallPos.value.set(pos.x, pos.z);
    this.waterUniforms.uAccentColor.value.copy(this.accentColor);
    this.waterUniforms.uInstrument.value = activeInst.index;

    this.renderer.render(this.scene, this.camera);
    this._drawWaveform();

    const topHemi = this.engine.getTopHemisphere();
    this.els.registerHud.textContent = topHemi === 'A' ? 'Bass (Hemi B Down)' : 'Treble (Hemi A Down)';
  }
}

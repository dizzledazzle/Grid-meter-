import { RawAudioFrame } from '../audio/AudioEngine';
import {
  BallisticsPreset,
  ColorPaletteId,
  MeterPreset,
  MeterSettings,
  MeterTelemetry,
  RGBColor,
} from '../types/meter';

export const DEFAULT_SETTINGS: MeterSettings = {
  mode: 'dual-split',
  orientation: 'up',
  palette: 'broadcast',
  ballistics: 'ppm',
  peakHoldMs: 1500,
  gainDb: 3,
  floorDb: -54,
  ceilingDb: 0,
  brightness: 0.92,
  gamma: 1.15,
  showPeaks: true,
  mirrorStereo: false,
};

export const BUILTIN_PRESETS: MeterPreset[] = [
  {
    id: 'preset-dual-desk',
    name: 'Dual Desk Split',
    builtIn: true,
    settings: { ...DEFAULT_SETTINGS, mode: 'dual-split', palette: 'broadcast', ballistics: 'ppm' },
  },
  {
    id: 'preset-club-rta',
    name: 'Club Mix RTA',
    builtIn: true,
    settings: {
      ...DEFAULT_SETTINGS,
      mode: 'rta-8',
      palette: 'cyan-ice',
      ballistics: 'snappy',
      gainDb: 6,
      floorDb: -58,
    },
  },
  {
    id: 'preset-broadcast-vu',
    name: 'Broadcast Stereo VU',
    builtIn: true,
    settings: {
      ...DEFAULT_SETTINGS,
      mode: 'stereo-vu',
      palette: 'tungsten',
      ballistics: 'vu',
      peakHoldMs: 1500,
    },
  },
  {
    id: 'preset-waterfall-heat',
    name: 'Waterfall Heat',
    builtIn: true,
    settings: {
      ...DEFAULT_SETTINGS,
      mode: 'waterfall',
      palette: 'sunset',
      ballistics: 'snappy',
      showPeaks: false,
    },
  },
  {
    id: 'preset-beat-pulse',
    name: 'Beat Radial Matrix',
    builtIn: true,
    settings: {
      ...DEFAULT_SETTINGS,
      mode: 'beat-matrix',
      palette: 'phosphor',
      ballistics: 'snappy',
      gainDb: 5,
    },
  },
];

const PALETTES: Record<ColorPaletteId, [RGBColor, RGBColor, RGBColor]> = {
  broadcast: [
    { r: 16, g: 185, b: 129 },
    { r: 245, g: 158, b: 11 },
    { r: 239, g: 68, b: 68 },
  ],
  'cyan-ice': [
    { r: 14, g: 116, b: 144 },
    { r: 6, g: 182, b: 212 },
    { r: 224, g: 242, b: 254 },
  ],
  tungsten: [
    { r: 180, g: 83, b: 9 },
    { r: 245, g: 158, b: 11 },
    { r: 254, g: 243, b: 199 },
  ],
  phosphor: [
    { r: 5, g: 150, b: 105 },
    { r: 52, g: 211, b: 153 },
    { r: 236, g: 253, b: 245 },
  ],
  sunset: [
    { r: 99, g: 102, b: 241 },
    { r: 244, g: 63, b: 94 },
    { r: 251, g: 191, b: 36 },
  ],
};

const BALLISTIC_COEFFS: Record<BallisticsPreset, { attack: number; release: number }> = {
  ppm: { attack: 0.72, release: 0.12 },
  vu: { attack: 0.24, release: 0.14 },
  snappy: { attack: 0.88, release: 0.24 },
  smooth: { attack: 0.16, release: 0.07 },
};

const BAND_EDGES_8 = [20, 70, 140, 280, 560, 1200, 2600, 5600, 16000];
const BAND_EDGES_6 = [25, 100, 250, 700, 2000, 5500, 16000];

function lerpColor(a: RGBColor, b: RGBColor, t: number): RGBColor {
  const clamped = Math.max(0, Math.min(1, t));
  return {
    r: Math.round(a.r + (b.r - a.r) * clamped),
    g: Math.round(a.g + (b.g - a.g) * clamped),
    b: Math.round(a.b + (b.b - a.b) * clamped),
  };
}

function samplePalette(paletteId: ColorPaletteId, normPos: number): RGBColor {
  const [c0, c1, c2] = PALETTES[paletteId];
  const t = Math.max(0, Math.min(1, normPos));
  if (t < 0.62) {
    return lerpColor(c0, c1, t / 0.62);
  }
  return lerpColor(c1, c2, (t - 0.62) / 0.38);
}

export class MeterProcessor {
  private smoothLeft = 0;
  private smoothRight = 0;
  private smoothBands8 = new Float32Array(8);
  private smoothBands6 = new Float32Array(6);

  private leftPeakHold = 0;
  private leftPeakTime = 0;
  private rightPeakHold = 0;
  private rightPeakTime = 0;

  private bandPeaks8 = new Float32Array(8);
  private bandPeakTimes8 = new Float64Array(8);

  // Waterfall 8x8 history buffer (row 0 = newest, row 7 = oldest)
  private waterfallRows: number[][] = Array.from({ length: 8 }, () => new Array(8).fill(0));
  private lastWaterfallTick = 0;

  // Scope trail grid
  private scopeBuffer = new Float32Array(64);

  // Beat energy tracker
  private prevBass = 0;
  private beatPulse = 0;

  // Interactive pad ripple overlay
  private padRipples: { row: number; col: number; start: number }[] = [];

  public triggerPadRipple(row: number, col: number): void {
    this.padRipples.push({ row, col, start: performance.now() });
    if (this.padRipples.length > 12) {
      this.padRipples.shift();
    }
  }

  public clearPeaks(): void {
    this.leftPeakHold = 0;
    this.rightPeakHold = 0;
    this.bandPeaks8.fill(0);
  }

  public process(
    frame: RawAudioFrame,
    settings: MeterSettings,
    source: MeterTelemetry['source']
  ): { grid64: RGBColor[]; telemetry: MeterTelemetry } {
    const now = performance.now();
    const { attack, release } = BALLISTIC_COEFFS[settings.ballistics];
    const gainLinear = Math.pow(10, settings.gainDb / 20);

    // 1. Stereo RMS & Peak dBFS
    let sumSqL = 0;
    let sumSqR = 0;
    let peakLinL = 0;
    let peakLinR = 0;

    const len = frame.leftTime.length;
    for (let i = 0; i < len; i++) {
      const sl = frame.leftTime[i] * gainLinear;
      const sr = frame.rightTime[i] * gainLinear;
      sumSqL += sl * sl;
      sumSqR += sr * sr;
      const al = Math.abs(sl);
      const ar = Math.abs(sr);
      if (al > peakLinL) peakLinL = al;
      if (ar > peakLinR) peakLinR = ar;
    }

    const rmsL = Math.sqrt(sumSqL / len);
    const rmsR = Math.sqrt(sumSqR / len);
    const leftDbRaw = rmsL > 1e-6 ? 20 * Math.log10(rmsL) : -90;
    const rightDbRaw = rmsR > 1e-6 ? 20 * Math.log10(rmsR) : -90;
    const peakDbMax = Math.max(
      peakLinL > 1e-6 ? 20 * Math.log10(peakLinL) : -90,
      peakLinR > 1e-6 ? 20 * Math.log10(peakLinR) : -90
    );

    const dbSpan = Math.max(6, settings.ceilingDb - settings.floorDb);
    const normL = Math.max(0, Math.min(1, (leftDbRaw - settings.floorDb) / dbSpan));
    const normR = Math.max(0, Math.min(1, (rightDbRaw - settings.floorDb) / dbSpan));

    this.smoothLeft += (normL - this.smoothLeft) * (normL > this.smoothLeft ? attack : release);
    this.smoothRight += (normR - this.smoothRight) * (normR > this.smoothRight ? attack : release);

    // Update stereo peak holds
    if (this.smoothLeft >= this.leftPeakHold) {
      this.leftPeakHold = this.smoothLeft;
      this.leftPeakTime = now;
    } else if (settings.peakHoldMs === 0) {
      this.leftPeakHold = this.smoothLeft;
    } else if (settings.peakHoldMs > 0 && now - this.leftPeakTime > settings.peakHoldMs) {
      this.leftPeakHold = Math.max(this.smoothLeft, this.leftPeakHold - 0.025);
    }

    if (this.smoothRight >= this.rightPeakHold) {
      this.rightPeakHold = this.smoothRight;
      this.rightPeakTime = now;
    } else if (settings.peakHoldMs === 0) {
      this.rightPeakHold = this.smoothRight;
    } else if (settings.peakHoldMs > 0 && now - this.rightPeakTime > settings.peakHoldMs) {
      this.rightPeakHold = Math.max(this.smoothRight, this.rightPeakHold - 0.025);
    }

    // 2. FFT Band Extraction (8 bands & 6 bands + dominant frequency)
    const freqData = frame.freqData;
    const binHz = frame.sampleRate / frame.fftSize;
    const gainNormBoost = Math.max(0.25, Math.min(2.6, gainLinear));

    let maxBinVal = 0;
    let maxBinIdx = 0;
    for (let i = 1; i < freqData.length; i++) {
      if (freqData[i] > maxBinVal) {
        maxBinVal = freqData[i];
        maxBinIdx = i;
      }
    }
    const dominantHz = maxBinVal > 12 ? Math.round(maxBinIdx * binHz) : 0;

    for (let b = 0; b < 8; b++) {
      const fLow = BAND_EDGES_8[b];
      const fHigh = BAND_EDGES_8[b + 1];
      const binStart = Math.max(1, Math.floor(fLow / binHz));
      const binEnd = Math.min(freqData.length - 1, Math.ceil(fHigh / binHz));

      let peak = 0;
      let sum = 0;
      let count = 0;
      for (let k = binStart; k <= binEnd; k++) {
        const v = freqData[k] / 255;
        sum += v;
        if (v > peak) peak = v;
        count++;
      }
      const avg = count > 0 ? (sum / count) * 0.55 + peak * 0.45 : 0;
      // Subtle high-frequency perceptual tilt (+2.5% per band) + gain & floor scaling
      const tilt = 1 + b * 0.045;
      const rawVal = Math.max(0, Math.min(1, avg * gainNormBoost * tilt));
      const floorGate = Math.max(0, (settings.floorDb + 72) / 72) * 0.22;
      const gated = rawVal > floorGate ? (rawVal - floorGate) / (1 - floorGate) : 0;

      const coeff = gated > this.smoothBands8[b] ? attack : release;
      this.smoothBands8[b] += (gated - this.smoothBands8[b]) * coeff;

      if (this.smoothBands8[b] >= this.bandPeaks8[b]) {
        this.bandPeaks8[b] = this.smoothBands8[b];
        this.bandPeakTimes8[b] = now;
      } else if (settings.peakHoldMs === 0) {
        this.bandPeaks8[b] = this.smoothBands8[b];
      } else if (settings.peakHoldMs > 0 && now - this.bandPeakTimes8[b] > settings.peakHoldMs) {
        this.bandPeaks8[b] = Math.max(this.smoothBands8[b], this.bandPeaks8[b] - 0.022);
      }
    }

    for (let b = 0; b < 6; b++) {
      const fLow = BAND_EDGES_6[b];
      const fHigh = BAND_EDGES_6[b + 1];
      const binStart = Math.max(1, Math.floor(fLow / binHz));
      const binEnd = Math.min(freqData.length - 1, Math.ceil(fHigh / binHz));
      let peak = 0;
      let sum = 0;
      let count = 0;
      for (let k = binStart; k <= binEnd; k++) {
        const v = freqData[k] / 255;
        sum += v;
        if (v > peak) peak = v;
        count++;
      }
      const avg = count > 0 ? (sum / count) * 0.5 + peak * 0.5 : 0;
      const tilt = 1 + b * 0.055;
      const rawVal = Math.max(0, Math.min(1, avg * gainNormBoost * tilt));
      const coeff = rawVal > this.smoothBands6[b] ? attack : release;
      this.smoothBands6[b] += (rawVal - this.smoothBands6[b]) * coeff;
    }

    // Beat / transient detector on low bands
    const bassNow = (this.smoothBands8[0] + this.smoothBands8[1]) * 0.5;
    const bassDelta = bassNow - this.prevBass;
    this.prevBass = bassNow * 0.85 + this.prevBass * 0.15;
    if (bassDelta > 0.09) {
      this.beatPulse = Math.min(1, this.beatPulse + bassDelta * 3.5);
    } else {
      this.beatPulse *= 0.89;
    }

    // Waterfall scroll update (~20 Hz)
    if (now - this.lastWaterfallTick > 50) {
      this.lastWaterfallTick = now;
      this.waterfallRows.pop();
      this.waterfallRows.unshift(Array.from(this.smoothBands8));
    }

    // 3. Render 8x8 RGB Grid
    const grid64: RGBColor[] = Array.from({ length: 64 }, () => ({ r: 0, g: 0, b: 0 }));

    if (settings.mode === 'stereo-vu') {
      this.renderStereoVu(grid64, settings);
    } else if (settings.mode === 'rta-8') {
      this.renderRta8(grid64, settings);
    } else if (settings.mode === 'dual-split') {
      this.renderDualSplit(grid64, settings);
    } else if (settings.mode === 'waterfall') {
      this.renderWaterfall(grid64, settings);
    } else if (settings.mode === 'beat-matrix') {
      this.renderBeatMatrix(grid64, settings, now);
    } else if (settings.mode === 'scope') {
      this.renderScope(grid64, frame, settings);
    }

    // Apply interactive pad tap ripples on top
    this.padRipples = this.padRipples.filter((rp) => now - rp.start < 550);
    for (const rp of this.padRipples) {
      const age = (now - rp.start) / 550;
      const radius = age * 4.5;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const dist = Math.hypot(r - rp.row, c - rp.col);
          const ring = Math.max(0, 1 - Math.abs(dist - radius) * 1.35) * (1 - age);
          if (ring > 0.05) {
            const idx = r * 8 + c;
            grid64[idx] = {
              r: Math.min(255, grid64[idx].r + Math.round(255 * ring * 0.85)),
              g: Math.min(255, grid64[idx].g + Math.round(200 * ring * 0.85)),
              b: Math.min(255, grid64[idx].b + Math.round(90 * ring * 0.85)),
            };
          }
        }
      }
    }

    // Apply global brightness & gamma curve
    for (let i = 0; i < 64; i++) {
      const c = grid64[i];
      if (c.r === 0 && c.g === 0 && c.b === 0) continue;
      grid64[i] = {
        r: Math.min(255, Math.round(Math.pow(c.r / 255, settings.gamma) * 255 * settings.brightness)),
        g: Math.min(255, Math.round(Math.pow(c.g / 255, settings.gamma) * 255 * settings.brightness)),
        b: Math.min(255, Math.round(Math.pow(c.b / 255, settings.gamma) * 255 * settings.brightness)),
      };
    }

    // Prepare 64-bin spectrum & waveform for UI trace
    const spectrum64: number[] = new Array(64);
    for (let i = 0; i < 64; i++) {
      // Logarithmic bin mapping from 20Hz to 16kHz
      const frac = i / 63;
      const hz = 25 * Math.pow(16000 / 25, frac);
      const bin = Math.min(freqData.length - 1, Math.max(1, Math.round(hz / binHz)));
      spectrum64[i] = Math.min(1, (freqData[bin] / 255) * gainNormBoost);
    }

    const waveform64: number[] = new Array(64);
    const step = Math.floor(frame.leftTime.length / 64);
    for (let i = 0; i < 64; i++) {
      waveform64[i] = Math.max(-1, Math.min(1, frame.leftTime[i * step] * gainLinear));
    }

    const avgRmsDb = (leftDbRaw + rightDbRaw) * 0.5;
    const crestDb = frame.isActive && avgRmsDb > -75 ? Math.max(0, peakDbMax - avgRmsDb) : 0;

    return {
      grid64,
      telemetry: {
        active: frame.isActive,
        source,
        leftDb: Math.max(-90, leftDbRaw),
        rightDb: Math.max(-90, rightDbRaw),
        leftPeakDb: Math.max(-90, peakLinL > 1e-6 ? 20 * Math.log10(peakLinL) : -90),
        rightPeakDb: Math.max(-90, peakLinR > 1e-6 ? 20 * Math.log10(peakLinR) : -90),
        crestDb,
        dominantHz,
        clipping: peakDbMax >= -0.3,
        sampleRate: frame.sampleRate,
        fftSize: frame.fftSize,
        bands8: Array.from(this.smoothBands8),
        peaks8: Array.from(this.bandPeaks8),
        spectrum64,
        waveform64,
        beatEnergy: this.beatPulse,
      },
    };
  }

  private setOrientedPad(
    grid64: RGBColor[],
    bandIdx: number,
    levelIdx: number,
    color: RGBColor,
    orientation: MeterSettings['orientation']
  ): void {
    let row = 0;
    let col = 0;
    if (orientation === 'up') {
      col = bandIdx;
      row = 7 - levelIdx;
    } else if (orientation === 'down') {
      col = bandIdx;
      row = levelIdx;
    } else if (orientation === 'right') {
      row = bandIdx;
      col = levelIdx;
    } else {
      // center-out
      col = bandIdx;
      row = levelIdx;
    }
    if (row >= 0 && row < 8 && col >= 0 && col < 8) {
      grid64[row * 8 + col] = color;
    }
  }

  private renderBarColumn(
    grid64: RGBColor[],
    colIdx: number,
    value: number,
    peakVal: number,
    settings: MeterSettings
  ): void {
    if (settings.orientation === 'center') {
      const halfLevel = value * 4;
      for (let step = 0; step < 4; step++) {
        const fill = Math.max(0, Math.min(1, halfLevel - step));
        if (fill > 0.04) {
          const base = samplePalette(settings.palette, step / 3);
          const lit = {
            r: Math.round(base.r * fill),
            g: Math.round(base.g * fill),
            b: Math.round(base.b * fill),
          };
          grid64[(3 - step) * 8 + colIdx] = lit;
          grid64[(4 + step) * 8 + colIdx] = lit;
        }
      }
      if (settings.showPeaks && peakVal > 0.04) {
        const peakStep = Math.min(3, Math.floor(peakVal * 3.99));
        const peakColor = { r: 255, g: 245, b: 235 };
        grid64[(3 - peakStep) * 8 + colIdx] = peakColor;
        grid64[(4 + peakStep) * 8 + colIdx] = peakColor;
      }
      return;
    }

    const levelFloat = value * 8;
    for (let lvl = 0; lvl < 8; lvl++) {
      const fill = Math.max(0, Math.min(1, levelFloat - lvl));
      if (fill > 0.04) {
        const base = samplePalette(settings.palette, lvl / 7);
        const lit = {
          r: Math.round(base.r * (0.2 + 0.8 * fill)),
          g: Math.round(base.g * (0.2 + 0.8 * fill)),
          b: Math.round(base.b * (0.2 + 0.8 * fill)),
        };
        this.setOrientedPad(grid64, colIdx, lvl, lit, settings.orientation);
      }
    }

    if (settings.showPeaks && peakVal > 0.03) {
      const peakLvl = Math.min(7, Math.floor(peakVal * 7.99));
      const peakColor = peakVal > 0.88 ? { r: 255, g: 90, b: 90 } : { r: 248, g: 250, b: 252 };
      this.setOrientedPad(grid64, colIdx, peakLvl, peakColor, settings.orientation);
    }
  }

  private renderStereoVu(grid64: RGBColor[], settings: MeterSettings): void {
    // Left channel: cols 0..3, Right channel: cols 4..7 (with subtle inner brightness taper)
    for (let c = 0; c < 4; c++) {
      const valL = settings.mirrorStereo ? this.smoothLeft : this.smoothLeft * (1 - (3 - c) * 0.06);
      this.renderBarColumn(grid64, c, valL, this.leftPeakHold, settings);
    }
    for (let c = 4; c < 8; c++) {
      const valR = settings.mirrorStereo ? this.smoothRight : this.smoothRight * (1 - (c - 4) * 0.06);
      this.renderBarColumn(grid64, c, valR, this.rightPeakHold, settings);
    }
  }

  private renderRta8(grid64: RGBColor[], settings: MeterSettings): void {
    for (let b = 0; b < 8; b++) {
      this.renderBarColumn(grid64, b, this.smoothBands8[b], this.bandPeaks8[b], settings);
    }
  }

  private renderDualSplit(grid64: RGBColor[], settings: MeterSettings): void {
    // Col 0 = L VU, Col 1 = R VU, Cols 2..7 = 6-band RTA
    this.renderBarColumn(grid64, 0, this.smoothLeft, this.leftPeakHold, settings);
    this.renderBarColumn(grid64, 1, this.smoothRight, this.rightPeakHold, settings);
    for (let b = 0; b < 6; b++) {
      const val = this.smoothBands6[b];
      this.renderBarColumn(grid64, b + 2, val, val, settings);
    }
  }

  private renderWaterfall(grid64: RGBColor[], settings: MeterSettings): void {
    for (let r = 0; r < 8; r++) {
      const rowValues = this.waterfallRows[r];
      const targetRow = settings.orientation === 'down' ? r : 7 - r;
      for (let c = 0; c < 8; c++) {
        const val = rowValues[c];
        if (val > 0.04) {
          const base = samplePalette(settings.palette, val);
          const intensity = 0.15 + 0.85 * Math.min(1, val);
          grid64[targetRow * 8 + c] = {
            r: Math.round(base.r * intensity),
            g: Math.round(base.g * intensity),
            b: Math.round(base.b * intensity),
          };
        }
      }
    }
  }

  private renderBeatMatrix(grid64: RGBColor[], settings: MeterSettings, now: number): void {
    const bass = (this.smoothBands8[0] + this.smoothBands8[1]) * 0.5;
    const mid = (this.smoothBands8[3] + this.smoothBands8[4]) * 0.5;
    const high = (this.smoothBands8[6] + this.smoothBands8[7]) * 0.5;

    const pulseRadius = 0.8 + bass * 3.4 + this.beatPulse * 1.4;
    const phase = now * 0.004;

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const dist = Math.hypot(r - 3.5, c - 3.5);
        const core = Math.max(0, 1 - dist / Math.max(1.1, pulseRadius));
        const ring =
          Math.max(0, 1 - Math.abs(dist - (2.4 + Math.sin(phase) * 0.7)) * 1.2) *
          (mid * 0.85 + high * 0.65);

        const energy = Math.min(1, core * 0.9 + ring * 0.85);
        if (energy > 0.05) {
          const color = samplePalette(settings.palette, Math.min(1, dist / 4.8 + this.beatPulse * 0.25));
          grid64[r * 8 + c] = {
            r: Math.round(color.r * energy),
            g: Math.round(color.g * energy),
            b: Math.round(color.b * energy),
          };
        }
      }
    }
  }

  private renderScope(grid64: RGBColor[], frame: RawAudioFrame, settings: MeterSettings): void {
    // Decay afterglow
    for (let i = 0; i < 64; i++) {
      this.scopeBuffer[i] *= 0.68;
    }

    const gainLinear = Math.pow(10, settings.gainDb / 20);
    const step = Math.max(1, Math.floor(frame.leftTime.length / 64));

    for (let x = 0; x < 8; x++) {
      // Average 8 samples per column
      let sum = 0;
      for (let k = 0; k < 8; k++) {
        const sample = (frame.leftTime[(x * 8 + k) * step] + frame.rightTime[(x * 8 + k) * step]) * 0.5;
        sum += sample * gainLinear;
      }
      const avg = Math.max(-1, Math.min(1, (sum / 8) * 1.8));
      const y = Math.max(0, Math.min(7, Math.round((1 - (avg + 1) * 0.5) * 7)));
      this.scopeBuffer[y * 8 + x] = 1.0;
    }

    for (let i = 0; i < 64; i++) {
      const v = this.scopeBuffer[i];
      if (v > 0.06) {
        const r = Math.floor(i / 8);
        const distCenter = Math.abs(r - 3.5) / 3.5;
        const base = samplePalette(settings.palette, distCenter);
        grid64[i] = {
          r: Math.round(base.r * v),
          g: Math.round(base.g * v),
          b: Math.round(base.b * v),
        };
      }
    }
  }
}

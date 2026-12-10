export type AudioSourceType = 'demo' | 'tab' | 'mic' | 'file';

export type DemoPattern = 'groove' | 'ambient' | 'sweep' | 'pulse';

export type MeterMode =
  | 'stereo-vu'
  | 'rta-8'
  | 'dual-split'
  | 'waterfall'
  | 'beat-matrix'
  | 'scope';

export type MeterOrientation = 'up' | 'down' | 'right' | 'center';

export type BallisticsPreset = 'ppm' | 'vu' | 'snappy' | 'smooth';

export type PeakHoldDuration = 0 | 600 | 1500 | -1;

export type ColorPaletteId =
  | 'broadcast'
  | 'cyan-ice'
  | 'tungsten'
  | 'phosphor'
  | 'sunset';

export type LaunchpadModelId =
  | 'launchpad-x'
  | 'launchpad-mini-mk3'
  | 'launchpad-pro-mk3'
  | 'launchpad-mk2'
  | 'launchpad-s'
  | 'generic-note';

export interface RGBColor {
  r: number;
  g: number;
  b: number;
}

export interface MeterSettings {
  mode: MeterMode;
  orientation: MeterOrientation;
  palette: ColorPaletteId;
  ballistics: BallisticsPreset;
  peakHoldMs: PeakHoldDuration;
  gainDb: number; // -24 to +24
  floorDb: number; // -72 to -24
  ceilingDb: number; // -12 to 0
  brightness: number; // 0.15 to 1.0
  gamma: number; // 0.6 to 2.2
  showPeaks: boolean;
  mirrorStereo: boolean;
}

export interface MeterPreset {
  id: string;
  name: string;
  builtIn?: boolean;
  settings: MeterSettings;
}

export interface MeterTelemetry {
  active: boolean;
  source: AudioSourceType;
  leftDb: number;
  rightDb: number;
  leftPeakDb: number;
  rightPeakDb: number;
  crestDb: number;
  dominantHz: number;
  clipping: boolean;
  sampleRate: number;
  fftSize: number;
  bands8: number[]; // normalized 0..1
  peaks8: number[]; // normalized 0..1
  spectrum64: number[]; // normalized 0..1 for high-res trace
  waveform64: number[]; // -1..1
  beatEnergy: number; // 0..1
}

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: string;
  type: 'input' | 'output';
  detectedModel: LaunchpadModelId;
}

export interface MidiStats {
  supported: boolean;
  permissionState: 'idle' | 'granted' | 'denied' | 'unsupported';
  selectedOutputId: string | null;
  selectedInputId: string | null;
  model: LaunchpadModelId;
  targetFps: 15 | 30 | 60;
  actualFps: number;
  bytesPerSec: number;
  hardwareConnected: boolean;
  lastError: string | null;
}

export interface AudioInputDevice {
  deviceId: string;
  label: string;
}

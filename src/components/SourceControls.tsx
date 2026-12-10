import React, { useRef } from 'react';
import {
  AudioInputDevice,
  AudioSourceType,
  BallisticsPreset,
  ColorPaletteId,
  DemoPattern,
  MeterMode,
  MeterOrientation,
  MeterSettings,
  PeakHoldDuration,
} from '../types/meter';
import {
  FileAudio,
  Mic,
  MonitorSpeaker,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface SourceControlsProps {
  source: AudioSourceType;
  isDemoPlaying: boolean;
  demoPattern: DemoPattern;
  monitorMuted: boolean;
  audioError: string | null;
  micDevices: AudioInputDevice[];
  selectedMicId: string;
  loadedFileName: string | null;
  filePlaying: boolean;
  settings: MeterSettings;
  onStartDemo: (pattern?: DemoPattern) => void;
  onStopAudio: () => void;
  onStartTab: () => void;
  onStartMic: (deviceId?: string) => void;
  onSelectMicId: (id: string) => void;
  onLoadFile: (file: File) => void;
  onToggleFilePlay: () => void;
  onToggleMute: () => void;
  onUpdateSettings: (patch: Partial<MeterSettings>) => void;
  onClearPeaks: () => void;
}

const MODES: { id: MeterMode; label: string }[] = [
  { id: 'dual-split', label: 'Dual Split' },
  { id: 'rta-8', label: '8-Band RTA' },
  { id: 'stereo-vu', label: 'Stereo VU' },
  { id: 'waterfall', label: 'Waterfall' },
  { id: 'beat-matrix', label: 'Beat Matrix' },
  { id: 'scope', label: 'Oscilloscope' },
];

const PALETTES: { id: ColorPaletteId; label: string; stops: [string, string, string] }[] = [
  { id: 'broadcast', label: 'Broadcast', stops: ['#10B981', '#F59E0B', '#EF4444'] },
  { id: 'cyan-ice', label: 'Studio Ice', stops: ['#0E7490', '#06B6D4', '#E0F2FE'] },
  { id: 'tungsten', label: 'Tungsten', stops: ['#B45309', '#F59E0B', '#FEF3C7'] },
  { id: 'phosphor', label: 'Phosphor', stops: ['#059669', '#34D399', '#ECFDF5'] },
  { id: 'sunset', label: 'Sunset', stops: ['#6366F1', '#F43F5E', '#FBBF24'] },
];

const DEMO_PATTERNS: { id: DemoPattern; label: string }[] = [
  { id: 'groove', label: '122 BPM Groove' },
  { id: 'ambient', label: 'Stereo Pad' },
  { id: 'sweep', label: 'Log Sweep' },
  { id: 'pulse', label: 'L/R Pulse' },
];

export const SourceControls: React.FC<SourceControlsProps> = ({
  source,
  isDemoPlaying,
  demoPattern,
  monitorMuted,
  audioError,
  micDevices,
  selectedMicId,
  loadedFileName,
  filePlaying,
  settings,
  onStartDemo,
  onStopAudio,
  onStartTab,
  onStartMic,
  onSelectMicId,
  onLoadFile,
  onToggleFilePlay,
  onToggleMute,
  onUpdateSettings,
  onClearPeaks,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onLoadFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('audio/')) {
      onLoadFile(file);
    }
  };

  return (
    <aside className="rounded-xl bg-[#12151C] border border-[#242936] p-4 flex flex-col gap-5">
      {/* Section 1: Audio Input Source */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-[#F1F3F7]">Audio Input</h2>
          {(source === 'demo' || source === 'file') && (
            <button
              type="button"
              onClick={onToggleMute}
              title={monitorMuted ? 'Unmute speaker monitor' : 'Mute speaker monitor'}
              className="inline-flex items-center gap-1.5 text-xs text-[#9AA3B5] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {monitorMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{monitorMuted ? 'Muted' : 'Monitor On'}</span>
            </button>
          )}
        </div>

        {/* 2x2 Source Grid */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onStartTab}
            className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              source === 'tab'
                ? 'bg-amber-500/15 border-amber-500/60 text-amber-200'
                : 'bg-[#171B24] border-[#262C3B] text-[#C8CFDC] hover:border-[#394257] hover:text-white'
            }`}
          >
            <MonitorSpeaker className="w-3.5 h-3.5 shrink-0" />
            <span>Browser Tab</span>
          </button>

          <button
            type="button"
            onClick={() => onStartMic(selectedMicId || undefined)}
            className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              source === 'mic'
                ? 'bg-amber-500/15 border-amber-500/60 text-amber-200'
                : 'bg-[#171B24] border-[#262C3B] text-[#C8CFDC] hover:border-[#394257] hover:text-white'
            }`}
          >
            <Mic className="w-3.5 h-3.5 shrink-0" />
            <span>Mic / Line-In</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              source === 'file'
                ? 'bg-amber-500/15 border-amber-500/60 text-amber-200'
                : 'bg-[#171B24] border-[#262C3B] text-[#C8CFDC] hover:border-[#394257] hover:text-white'
            }`}
          >
            <FileAudio className="w-3.5 h-3.5 shrink-0" />
            <span>Audio File</span>
          </button>

          <button
            type="button"
            onClick={() => (source === 'demo' && isDemoPlaying ? onStopAudio() : onStartDemo())}
            className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              source === 'demo' && isDemoPlaying
                ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-200'
                : 'bg-[#171B24] border-[#262C3B] text-[#C8CFDC] hover:border-[#394257] hover:text-white'
            }`}
          >
            <Radio className="w-3.5 h-3.5 shrink-0" />
            <span>{source === 'demo' && isDemoPlaying ? 'Synth Active' : 'Built-In Synth'}</span>
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Contextual Source Details */}
        {source === 'demo' && (
          <div className="mt-3 pt-3 border-t border-[#1E232E] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#9AA3B5]">Synth Pattern</span>
              <button
                type="button"
                onClick={() => (isDemoPlaying ? onStopAudio() : onStartDemo(demoPattern))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#1D222E] hover:bg-[#262D3C] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isDemoPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>{isDemoPlaying ? 'Stop' : 'Play'}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {DEMO_PATTERNS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onStartDemo(p.id)}
                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium text-left transition-colors whitespace-nowrap truncate cursor-pointer ${
                    demoPattern === p.id && isDemoPlaying
                      ? 'bg-[#252B3B] text-amber-300 border border-amber-500/40'
                      : 'bg-[#0E1117] text-[#9AA3B5] border border-[#1E232E] hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {source === 'tab' && (
          <div className="mt-3 pt-3 border-t border-[#1E232E] flex items-center justify-between gap-2">
            <p className="text-xs text-[#9AA3B5] leading-relaxed">
              Select a browser tab in the picker and enable <span className="text-[#E2E6EE]">Share tab audio</span>.
            </p>
            <button
              type="button"
              onClick={onStartTab}
              className="px-2.5 py-1.5 rounded-md bg-[#1D222E] hover:bg-[#262D3C] text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reselect
            </button>
          </div>
        )}

        {source === 'mic' && (
          <div className="mt-3 pt-3 border-t border-[#1E232E] space-y-2">
            <label className="block text-xs text-[#9AA3B5]" htmlFor="mic-device-select">
              Input Interface
            </label>
            <select
              id="mic-device-select"
              value={selectedMicId}
              onChange={(e) => {
                onSelectMicId(e.target.value);
                onStartMic(e.target.value);
              }}
              className="w-full rounded-lg bg-[#0B0D11] border border-[#242936] px-2.5 py-2 text-xs text-[#E2E6EE] focus:outline-none focus:border-amber-500"
            >
              <option value="">Default Audio Input</option>
              {micDevices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {source === 'file' && (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            className="mt-3 pt-3 border-t border-[#1E232E] flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#E2E6EE] truncate">
                {loadedFileName || 'No file loaded'}
              </div>
              <div className="text-[11px] text-[#7F889B]">Drop MP3, WAV, FLAC, or OGG</div>
            </div>
            {loadedFileName && (
              <button
                type="button"
                onClick={onToggleFilePlay}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#1D222E] hover:bg-[#262D3C] text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                {filePlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>{filePlaying ? 'Pause' : 'Play'}</span>
              </button>
            )}
          </div>
        )}

        {audioError && (
          <div className="mt-3 rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-200">
            {audioError}
          </div>
        )}
      </div>

      {/* Section 2: Meter Mode & Palette */}
      <div className="pt-4 border-t border-[#202532]">
        <h2 className="text-sm font-semibold text-[#F1F3F7] mb-3">Meter Mode</h2>
        <div className="grid grid-cols-2 gap-1.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onUpdateSettings({ mode: m.id })}
              className={`px-3 py-2 rounded-lg text-xs font-medium text-left transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                settings.mode === m.id
                  ? 'bg-[#222836] text-amber-300 border border-amber-500/50'
                  : 'bg-[#0E1117] text-[#A2ABBD] border border-[#1E232E] hover:text-white hover:border-[#2E3647]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Palette Swatches */}
        <div className="mt-4">
          <span className="block text-xs text-[#9AA3B5] mb-2">LED Color Scale</span>
          <div className="grid grid-cols-5 gap-1.5">
            {PALETTES.map((p) => {
              const active = settings.palette === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onUpdateSettings({ palette: p.id })}
                  title={p.label}
                  className={`p-1.5 rounded-lg border transition-colors flex flex-col items-center gap-1 cursor-pointer ${
                    active
                      ? 'bg-[#202532] border-amber-400/70 text-white'
                      : 'bg-[#0E1117] border-[#1E232E] text-[#8E96A8] hover:border-[#30384A]'
                  }`}
                >
                  <div
                    className="w-full h-2.5 rounded-sm"
                    style={{
                      background: `linear-gradient(90deg, ${p.stops[0]}, ${p.stops[1]}, ${p.stops[2]})`,
                    }}
                  />
                  <span className="text-[10px] truncate w-full text-center">{p.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Section 3: Ballistics & Gain Calibration */}
      <div className="pt-4 border-t border-[#202532] space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#F1F3F7]">Calibration</h2>
          <button
            type="button"
            onClick={onClearPeaks}
            className="inline-flex items-center gap-1 text-xs text-[#9AA3B5] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Clear Peaks</span>
          </button>
        </div>

        {/* Gain Trim */}
        <div>
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-[#9AA3B5]">Input Gain Trim</span>
            <span className="font-mono text-[#E2E6EE]">
              {settings.gainDb > 0 ? `+${settings.gainDb}` : settings.gainDb} dB
            </span>
          </div>
          <input
            type="range"
            min={-24}
            max={24}
            step={1}
            value={settings.gainDb}
            onChange={(e) => onUpdateSettings({ gainDb: Number(e.target.value) })}
            className="studio-slider"
          />
        </div>

        {/* Noise Floor */}
        <div>
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-[#9AA3B5]">Noise Floor</span>
            <span className="font-mono text-[#E2E6EE]">{settings.floorDb} dBFS</span>
          </div>
          <input
            type="range"
            min={-72}
            max={-24}
            step={2}
            value={settings.floorDb}
            onChange={(e) => onUpdateSettings({ floorDb: Number(e.target.value) })}
            className="studio-slider"
          />
        </div>

        {/* Ballistics & Peak Hold */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <div>
            <label className="block text-[11px] text-[#9AA3B5] mb-1" htmlFor="ballistics-select">
              Ballistics
            </label>
            <select
              id="ballistics-select"
              value={settings.ballistics}
              onChange={(e) => onUpdateSettings({ ballistics: e.target.value as BallisticsPreset })}
              className="w-full rounded-lg bg-[#0B0D11] border border-[#242936] px-2.5 py-1.5 text-xs text-[#E2E6EE] focus:outline-none focus:border-amber-500"
            >
              <option value="ppm">Broadcast PPM</option>
              <option value="vu">Analog VU</option>
              <option value="snappy">Snappy LED</option>
              <option value="smooth">Smooth Decay</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-[#9AA3B5] mb-1" htmlFor="peakhold-select">
              Peak Hold
            </label>
            <select
              id="peakhold-select"
              value={settings.peakHoldMs}
              onChange={(e) =>
                onUpdateSettings({ peakHoldMs: Number(e.target.value) as PeakHoldDuration })
              }
              className="w-full rounded-lg bg-[#0B0D11] border border-[#242936] px-2.5 py-1.5 text-xs text-[#E2E6EE] focus:outline-none focus:border-amber-500"
            >
              <option value={0}>Off</option>
              <option value={600}>0.6 sec</option>
              <option value={1500}>1.5 sec</option>
              <option value={-1}>Infinite</option>
            </select>
          </div>
        </div>

        {/* Orientation */}
        <div>
          <span className="block text-[11px] text-[#9AA3B5] mb-1.5">Bar Direction</span>
          <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#0B0D11] border border-[#1E232E]">
            {(
              [
                { id: 'up', label: 'Up' },
                { id: 'down', label: 'Down' },
                { id: 'right', label: 'Side' },
                { id: 'center', label: 'Center' },
              ] as { id: MeterOrientation; label: string }[]
            ).map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => onUpdateSettings({ orientation: o.id })}
                className={`py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  settings.orientation === o.id
                    ? 'bg-[#1F2533] text-white'
                    : 'text-[#848D9F] hover:text-[#D1D6E0]'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
};

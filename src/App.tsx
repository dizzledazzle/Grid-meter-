import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioEngine } from './audio/AudioEngine';
import { CompatibilityGuideModal } from './components/CompatibilityGuideModal';
import { HardwareMidiPanel } from './components/HardwareMidiPanel';
import { LaunchpadSurface, LaunchpadSurfaceHandle } from './components/LaunchpadSurface';
import { SourceControls } from './components/SourceControls';
import { SpectrumTraceCanvas, SpectrumTraceHandle } from './components/SpectrumTraceCanvas';
import { TelemetryStrip } from './components/TelemetryStrip';
import { BUILTIN_PRESETS, DEFAULT_SETTINGS, MeterProcessor } from './engine/MeterProcessor';
import { MidiEngine } from './midi/MidiEngine';
import {
  AudioInputDevice,
  AudioSourceType,
  ColorPaletteId,
  DemoPattern,
  LaunchpadModelId,
  MeterMode,
  MeterPreset,
  MeterSettings,
  MeterTelemetry,
  MidiDeviceInfo,
  MidiStats,
} from './types/meter';

const STORAGE_PRESETS_KEY = 'dizzlemeters_custom_presets_v1';
const LEGACY_PRESETS_KEY = 'gridmeter_custom_presets_v1';

const INITIAL_TELEMETRY: MeterTelemetry = {
  active: false,
  source: 'demo',
  leftDb: -90,
  rightDb: -90,
  leftPeakDb: -90,
  rightPeakDb: -90,
  crestDb: 0,
  dominantHz: 0,
  clipping: false,
  sampleRate: 48000,
  fftSize: 2048,
  bands8: new Array(8).fill(0),
  peaks8: new Array(8).fill(0),
  spectrum64: new Array(64).fill(0),
  waveform64: new Array(64).fill(0),
  beatEnergy: 0,
};

const MODE_LABELS: Record<MeterMode, string> = {
  'dual-split': 'Dual Split (L/R VU + 6-Band RTA)',
  'rta-8': '8-Band Logarithmic RTA (63Hz–10kHz)',
  'stereo-vu': 'Stereo Broadcast VU',
  waterfall: 'Time-Frequency Waterfall',
  'beat-matrix': 'Radial Beat & Harmonic Matrix',
  scope: 'Time-Domain Oscilloscope',
};

const TOP_MODE_ORDER: MeterMode[] = [
  'dual-split',
  'rta-8',
  'stereo-vu',
  'waterfall',
  'beat-matrix',
  'scope',
];

const SIDE_PALETTE_ORDER: ColorPaletteId[] = [
  'broadcast',
  'cyan-ice',
  'tungsten',
  'phosphor',
  'sunset',
];

export default function App() {
  const audioEngineRef = useRef<AudioEngine | null>(null);
  const midiEngineRef = useRef<MidiEngine | null>(null);
  const processorRef = useRef<MeterProcessor | null>(null);
  const launchpadRef = useRef<LaunchpadSurfaceHandle | null>(null);
  const traceRef = useRef<SpectrumTraceHandle | null>(null);

  if (!audioEngineRef.current) audioEngineRef.current = new AudioEngine();
  if (!midiEngineRef.current) midiEngineRef.current = new MidiEngine();
  if (!processorRef.current) processorRef.current = new MeterProcessor();

  const [source, setSource] = useState<AudioSourceType>('demo');
  const [isDemoPlaying, setIsDemoPlaying] = useState(false);
  const [demoPattern, setDemoPattern] = useState<DemoPattern>('groove');
  const [monitorMuted, setMonitorMuted] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [micDevices, setMicDevices] = useState<AudioInputDevice[]>([]);
  const [selectedMicId, setSelectedMicId] = useState('');
  const [loadedFileName, setLoadedFileName] = useState<string | null>(null);
  const [filePlaying, setFilePlaying] = useState(false);

  const [settings, setSettings] = useState<MeterSettings>(DEFAULT_SETTINGS);
  const settingsRef = useRef<MeterSettings>(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const [telemetry, setTelemetry] = useState<MeterTelemetry>(INITIAL_TELEMETRY);
  const [midiDevices, setMidiDevices] = useState<MidiDeviceInfo[]>([]);
  const [midiStats, setMidiStats] = useState<MidiStats>(() => ({
    supported: midiEngineRef.current?.isSupported() ?? false,
    permissionState: 'idle',
    selectedOutputId: null,
    selectedInputId: null,
    model: 'launchpad-x',
    targetFps: 30,
    actualFps: 0,
    bytesPerSec: 0,
    hardwareConnected: false,
    lastError: null,
  }));

  const [customPresets, setCustomPresets] = useState<MeterPreset[]>(() => {
    try {
      const raw =
        localStorage.getItem(STORAGE_PRESETS_KEY) ??
        localStorage.getItem(LEGACY_PRESETS_KEY);
      return raw ? (JSON.parse(raw) as MeterPreset[]) : [];
    } catch {
      return [];
    }
  });
  const [activePresetId, setActivePresetId] = useState<string | null>('preset-dual-desk');
  const [guideOpen, setGuideOpen] = useState(false);

  const allPresets = [...BUILTIN_PRESETS, ...customPresets];

  const updateSettings = useCallback((patch: Partial<MeterSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    setActivePresetId(null);
  }, []);

  const handlePadPress = useCallback((row: number, col: number) => {
    audioEngineRef.current?.triggerPadTone(row, col);
    processorRef.current?.triggerPadRipple(row, col);
  }, []);

  const handleClearPeaks = useCallback(() => {
    processorRef.current?.clearPeaks();
  }, []);

  const handleRunSweep = useCallback(() => {
    midiEngineRef.current?.runDiagnosticSweep();
    for (let i = 0; i < 4; i++) {
      setTimeout(() => {
        processorRef.current?.triggerPadRipple(3 + (i % 2), i * 2);
      }, i * 65);
    }
  }, []);

  // Wire MIDI hardware input feedback callbacks
  useEffect(() => {
    const midi = midiEngineRef.current;
    if (!midi) return;

    midi.setCallbacks(
      (devices) => {
        setMidiDevices(devices);
        setMidiStats((prev) => ({
          ...prev,
          selectedOutputId: midi.getSelectedOutputId(),
          selectedInputId: midi.getSelectedInputId(),
          hardwareConnected: Boolean(midi.getSelectedOutputId()),
          model: midi.getModel(),
        }));
      },
      (kind, rowOrIdx, col) => {
        if (kind === 'grid' && typeof col === 'number') {
          handlePadPress(rowOrIdx, col);
        } else if (kind === 'top') {
          if (rowOrIdx < TOP_MODE_ORDER.length) {
            updateSettings({ mode: TOP_MODE_ORDER[rowOrIdx] });
          } else if (rowOrIdx === 6) {
            handleClearPeaks();
          } else if (rowOrIdx === 7) {
            handleRunSweep();
          }
        } else if (kind === 'side' && rowOrIdx < SIDE_PALETTE_ORDER.length) {
          updateSettings({ palette: SIDE_PALETTE_ORDER[rowOrIdx] });
        }
      }
    );
  }, [handleClearPeaks, handlePadPress, handleRunSweep, updateSettings]);

  // 60fps Audio -> DSP -> Launchpad Surface + MIDI Engine loop
  useEffect(() => {
    let rafId = 0;
    let lastUiUpdate = 0;

    const tick = (now: number) => {
      const audio = audioEngineRef.current;
      const proc = processorRef.current;
      const midi = midiEngineRef.current;

      if (audio && proc) {
        const rawFrame = audio.readFrame();
        const { grid64, telemetry: nextTelemetry } = proc.process(
          rawFrame,
          settingsRef.current,
          audio.getSource()
        );

        launchpadRef.current?.updateGrid(grid64);
        traceRef.current?.drawFrame(
          nextTelemetry.spectrum64,
          nextTelemetry.waveform64,
          nextTelemetry.active
        );

        midi?.sendFrame(grid64);

        // Throttle React numeric telemetry state updates to ~12 Hz for low CPU overhead
        if (now - lastUiUpdate > 80) {
          lastUiUpdate = now;
          setTelemetry(nextTelemetry);

          if (midi) {
            const live = midi.getLiveStats();
            setMidiStats((prev) => {
              if (
                prev.actualFps === live.actualFps &&
                prev.bytesPerSec === live.bytesPerSec
              ) {
                return prev;
              }
              return {
                ...prev,
                actualFps: live.actualFps,
                bytesPerSec: live.bytesPerSec,
              };
            });
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      midiEngineRef.current?.clearAllLeds();
      audioEngineRef.current?.dispose();
    };
  }, []);

  const handleStartDemo = (pattern?: DemoPattern) => {
    setAudioError(null);
    const chosen = pattern ?? demoPattern;
    setDemoPattern(chosen);
    audioEngineRef.current?.startDemo(chosen);
    setSource('demo');
    setIsDemoPlaying(true);
    setFilePlaying(false);
  };

  const handleStopAudio = () => {
    audioEngineRef.current?.stopAllSources();
    setIsDemoPlaying(false);
    setFilePlaying(false);
  };

  const handleStartTabCapture = async () => {
    setAudioError(null);
    const res = await audioEngineRef.current?.startTabCapture();
    if (!res?.ok) {
      setAudioError(res?.error || 'Could not capture browser tab audio.');
      return;
    }
    setSource('tab');
    setIsDemoPlaying(false);
    setFilePlaying(false);
  };

  const handleStartMic = async (deviceId?: string) => {
    setAudioError(null);
    const res = await audioEngineRef.current?.startMicCapture(deviceId);
    if (!res?.ok) {
      setAudioError(res?.error || 'Could not access microphone.');
      return;
    }
    setSource('mic');
    setIsDemoPlaying(false);
    setFilePlaying(false);
    const list = await audioEngineRef.current?.listInputDevices();
    if (list) setMicDevices(list);
  };

  const handleLoadFile = (file: File) => {
    setAudioError(null);
    const el = audioEngineRef.current?.loadAudioFile(file);
    setLoadedFileName(file.name);
    setSource('file');
    setIsDemoPlaying(false);
    setFilePlaying(true);
    if (el) {
      el.onended = () => setFilePlaying(false);
    }
  };

  const handleToggleFilePlay = () => {
    const el = audioEngineRef.current?.getAudioElement();
    if (!el) return;
    if (el.paused) {
      void el.play();
      setFilePlaying(true);
    } else {
      el.pause();
      setFilePlaying(false);
    }
  };

  const handleToggleMute = () => {
    const next = !monitorMuted;
    setMonitorMuted(next);
    audioEngineRef.current?.setMonitorMuted(next);
  };

  const handleConnectMidi = async () => {
    const midi = midiEngineRef.current;
    if (!midi) return;
    const res = await midi.requestAccess();
    if (!res.ok) {
      setMidiStats((prev) => ({
        ...prev,
        permissionState: 'denied',
        lastError: res.error || 'Web MIDI access denied.',
      }));
      return;
    }

    setMidiDevices(res.devices);
    setMidiStats((prev) => ({
      ...prev,
      permissionState: 'granted',
      selectedOutputId: midi.getSelectedOutputId(),
      selectedInputId: midi.getSelectedInputId(),
      model: midi.getModel(),
      hardwareConnected: Boolean(midi.getSelectedOutputId()),
      lastError: null,
    }));
  };

  const handleSelectOutput = (id: string | null) => {
    const midi = midiEngineRef.current;
    if (!midi) return;
    midi.selectOutput(id);
    setMidiStats((prev) => ({
      ...prev,
      selectedOutputId: id,
      model: midi.getModel(),
      hardwareConnected: Boolean(id),
    }));
  };

  const handleSelectInput = (id: string | null) => {
    const midi = midiEngineRef.current;
    if (!midi) return;
    midi.selectInput(id);
    setMidiStats((prev) => ({ ...prev, selectedInputId: id }));
  };

  const handleChangeModel = (model: LaunchpadModelId) => {
    midiEngineRef.current?.setModel(model);
    setMidiStats((prev) => ({ ...prev, model }));
  };

  const handleChangeTargetFps = (fps: 15 | 30 | 60) => {
    midiEngineRef.current?.setTargetFps(fps);
    setMidiStats((prev) => ({ ...prev, targetFps: fps }));
  };

  const handleApplyPreset = (preset: MeterPreset) => {
    setSettings({ ...preset.settings });
    setActivePresetId(preset.id);
  };

  const handleSavePreset = (name: string) => {
    const created: MeterPreset = {
      id: `custom-${Date.now()}`,
      name,
      settings: { ...settings },
    };
    const next = [...customPresets, created];
    setCustomPresets(next);
    setActivePresetId(created.id);
    try {
      localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleDeletePreset = (id: string) => {
    const next = customPresets.filter((p) => p.id !== id);
    setCustomPresets(next);
    if (activePresetId === id) setActivePresetId(null);
    try {
      localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0D11] text-[#F1F3F7] flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-[#1E232E] bg-[#0D1016]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark & Emblem */}
          <a
            href="#console"
            className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-lg border border-[#242936] bg-[#0B0E16] overflow-hidden flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/markup_291925_06e8d497.jpg"
                alt="DizzleMeters logo"
                referrerPolicy="no-referrer"
                className="h-full w-auto aspect-[4/5] object-cover object-[50%_52%] mix-blend-screen"
              />
            </span>
            <span>DizzleMeters</span>
          </a>

          {/* Zone 2: 4 Single-Line Text Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#9AA3B5]">
            <button
              type="button"
              onClick={() => handleStartDemo('groove')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Demo Synth
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ mode: 'rta-8' })}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              8-Band RTA
            </button>
            <button
              type="button"
              onClick={handleConnectMidi}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Hardware MIDI
            </button>
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Setup Guide
            </button>
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleStartTabCapture}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Capture Tab Audio
            </button>
          </div>
        </div>
      </header>

      {/* Main Studio Console */}
      <main id="console" className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-6">
        {/* Compact Intro Context Bar (above console, zero pills) */}
        <div className="relative overflow-hidden flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6 py-1 min-h-[116px] sm:min-h-0">
          <img
            src="/assets/aistudio/markup_291925_06e8d497.jpg"
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none select-none absolute right-0 top-0 sm:right-6 sm:top-1/2 sm:-translate-y-1/2 w-[132px] sm:w-[116px] aspect-[4/5] object-cover object-[50%_52%] opacity-40 mix-blend-screen"
          />
          <div className="relative z-10 max-w-2xl">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white text-balance [text-shadow:0_1px_12px_rgba(11,13,17,0.9)]">
              Launchpad &amp; Grid Audio Meter
            </h1>
            <p className="text-sm text-[#A5AEC0] mt-1 [text-shadow:0_1px_10px_rgba(11,13,17,0.95)]">
              Stream browser tab, mic, or local audio straight to Novation Launchpad LEDs or play the interactive hardware mirror below.
            </p>
          </div>

          {!telemetry.active && (
            <button
              type="button"
              onClick={() => handleStartDemo('groove')}
              className="relative z-10 self-start sm:self-auto px-4 py-2 rounded-lg bg-[#1A202C] border border-[#2D3548] hover:border-amber-500/60 text-xs font-medium text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start Built-In Groove Demo
            </button>
          )}
        </div>

        {/* 3-Column Studio Console */}
        <div className="grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)_300px] gap-5 items-start">
          {/* Left Column: Audio Source & Calibration */}
          <SourceControls
            source={source}
            isDemoPlaying={isDemoPlaying}
            demoPattern={demoPattern}
            monitorMuted={monitorMuted}
            audioError={audioError}
            micDevices={micDevices}
            selectedMicId={selectedMicId}
            loadedFileName={loadedFileName}
            filePlaying={filePlaying}
            settings={settings}
            onStartDemo={handleStartDemo}
            onStopAudio={handleStopAudio}
            onStartTab={handleStartTabCapture}
            onStartMic={handleStartMic}
            onSelectMicId={setSelectedMicId}
            onLoadFile={handleLoadFile}
            onToggleFilePlay={handleToggleFilePlay}
            onToggleMute={handleToggleMute}
            onUpdateSettings={updateSettings}
            onClearPeaks={handleClearPeaks}
          />

          {/* Center Stage: Telemetry + Virtual Hardware Twin + Reference Analyzer */}
          <section className="flex flex-col gap-4">
            <TelemetryStrip telemetry={telemetry} />

            <LaunchpadSurface
              ref={launchpadRef}
              model={midiStats.model}
              activeMode={settings.mode}
              activePalette={settings.palette}
              onPadPress={handlePadPress}
              onSelectMode={(mode) => updateSettings({ mode })}
              onSelectPalette={(palette) => updateSettings({ palette })}
              onClearPeaks={handleClearPeaks}
              onSweep={handleRunSweep}
            />

            <SpectrumTraceCanvas ref={traceRef} modeLabel={MODE_LABELS[settings.mode]} />
          </section>

          {/* Right Column: Hardware MIDI Output & Preset Bank */}
          <HardwareMidiPanel
            midiStats={midiStats}
            devices={midiDevices}
            settings={settings}
            presets={allPresets}
            activePresetId={activePresetId}
            onConnectMidi={handleConnectMidi}
            onSelectOutput={handleSelectOutput}
            onSelectInput={handleSelectInput}
            onChangeModel={handleChangeModel}
            onChangeTargetFps={handleChangeTargetFps}
            onUpdateSettings={updateSettings}
            onRunSweep={handleRunSweep}
            onClearLeds={() => midiEngineRef.current?.clearAllLeds()}
            onApplyPreset={handleApplyPreset}
            onSavePreset={handleSavePreset}
            onDeletePreset={handleDeletePreset}
          />
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#1A1E28] mt-8">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6B7487]">
          <span>DizzleMeters · Web Audio &amp; Web MIDI Hardware Visualizer</span>
          <div className="flex items-center gap-4">
            <a
              href="/dizzlemeters-source.zip"
              download="dizzlemeters-source.zip"
              className="hover:text-[#D1D6E0] transition-colors whitespace-nowrap shrink-0"
            >
              Download Source (.zip)
            </a>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="hover:text-[#D1D6E0] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Novation SysEx &amp; Browser Compatibility
            </button>
          </div>
        </div>
      </footer>

      <CompatibilityGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}

import React, { useState } from 'react';
import {
  LaunchpadModelId,
  MeterPreset,
  MeterSettings,
  MidiDeviceInfo,
  MidiStats,
} from '../types/meter';
import { BookmarkPlus, Cpu, RefreshCw, Sparkles, Trash2, Usb } from 'lucide-react';

interface HardwareMidiPanelProps {
  midiStats: MidiStats;
  devices: MidiDeviceInfo[];
  settings: MeterSettings;
  presets: MeterPreset[];
  activePresetId: string | null;
  onConnectMidi: () => void;
  onSelectOutput: (id: string | null) => void;
  onSelectInput: (id: string | null) => void;
  onChangeModel: (model: LaunchpadModelId) => void;
  onChangeTargetFps: (fps: 15 | 30 | 60) => void;
  onUpdateSettings: (patch: Partial<MeterSettings>) => void;
  onRunSweep: () => void;
  onClearLeds: () => void;
  onApplyPreset: (preset: MeterPreset) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
}

const MODELS: { id: LaunchpadModelId; label: string }[] = [
  { id: 'launchpad-x', label: 'Launchpad X' },
  { id: 'launchpad-mini-mk3', label: 'Launchpad Mini MK3' },
  { id: 'launchpad-pro-mk3', label: 'Launchpad Pro MK3' },
  { id: 'launchpad-mk2', label: 'Launchpad MK2' },
  { id: 'launchpad-s', label: 'Launchpad S / Mini' },
  { id: 'generic-note', label: 'Generic 8×8 MIDI Grid' },
];

export const HardwareMidiPanel: React.FC<HardwareMidiPanelProps> = ({
  midiStats,
  devices,
  settings,
  presets,
  activePresetId,
  onConnectMidi,
  onSelectOutput,
  onSelectInput,
  onChangeModel,
  onChangeTargetFps,
  onUpdateSettings,
  onRunSweep,
  onClearLeds,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
}) => {
  const [newPresetName, setNewPresetName] = useState('');
  const [savingOpen, setSavingOpen] = useState(false);

  const outputs = devices.filter((d) => d.type === 'output');
  const inputs = devices.filter((d) => d.type === 'input');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPresetName.trim();
    if (!trimmed) return;
    onSavePreset(trimmed);
    setNewPresetName('');
    setSavingOpen(false);
  };

  return (
    <aside className="rounded-xl bg-[#12151C] border border-[#242936] p-4 flex flex-col gap-5">
      {/* Section 1: Web MIDI Hardware Connection */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-[#F1F3F7]">Hardware MIDI</h2>
          <span className="font-mono text-[11px] text-[#9AA3B5]">
            {midiStats.hardwareConnected ? 'Linked' : 'Virtual Mode'}
          </span>
        </div>

        <button
          type="button"
          onClick={onConnectMidi}
          disabled={!midiStats.supported}
          className={`w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            midiStats.permissionState === 'granted'
              ? 'bg-[#1A202C] border border-[#2D3548] text-[#E2E6EE] hover:border-[#414C66]'
              : 'bg-amber-500 text-[#0B0D11] hover:bg-amber-400 font-semibold'
          } disabled:opacity-45 disabled:cursor-not-allowed`}
        >
          {midiStats.permissionState === 'granted' ? (
            <>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Rescan MIDI Devices</span>
            </>
          ) : (
            <>
              <Usb className="w-3.5 h-3.5" />
              <span>Enable Web MIDI</span>
            </>
          )}
        </button>

        {midiStats.lastError && (
          <div className="mt-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-200">
            {midiStats.lastError}
          </div>
        )}

        {/* Port Selectors */}
        <div className="mt-3 space-y-2.5">
          <div>
            <label className="block text-[11px] text-[#9AA3B5] mb-1" htmlFor="midi-out-select">
              MIDI Output Port
            </label>
            <select
              id="midi-out-select"
              value={midiStats.selectedOutputId || ''}
              onChange={(e) => onSelectOutput(e.target.value || null)}
              disabled={outputs.length === 0}
              className="w-full rounded-lg bg-[#0B0D11] border border-[#242936] px-2.5 py-2 text-xs text-[#E2E6EE] focus:outline-none focus:border-amber-500 disabled:opacity-50"
            >
              <option value="">
                {outputs.length === 0 ? 'No MIDI outputs detected' : 'Select MIDI output'}
              </option>
              {outputs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-[#9AA3B5] mb-1" htmlFor="midi-in-select">
              MIDI Input (Pad Feedback)
            </label>
            <select
              id="midi-in-select"
              value={midiStats.selectedInputId || ''}
              onChange={(e) => onSelectInput(e.target.value || null)}
              disabled={inputs.length === 0}
              className="w-full rounded-lg bg-[#0B0D11] border border-[#242936] px-2.5 py-2 text-xs text-[#E2E6EE] focus:outline-none focus:border-amber-500 disabled:opacity-50"
            >
              <option value="">
                {inputs.length === 0 ? 'No MIDI inputs detected' : 'None (Output only)'}
              </option>
              {inputs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-[#9AA3B5] mb-1" htmlFor="model-select">
              Controller Chassis / Protocol
            </label>
            <select
              id="model-select"
              value={midiStats.model}
              onChange={(e) => onChangeModel(e.target.value as LaunchpadModelId)}
              className="w-full rounded-lg bg-[#0B0D11] border border-[#242936] px-2.5 py-2 text-xs text-[#E2E6EE] focus:outline-none focus:border-amber-500"
            >
              {MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Section 2: LED Driver & Frame Cap */}
      <div className="pt-4 border-t border-[#202532] space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#F1F3F7]">LED Output</h2>
          <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#0B0D11] border border-[#1E232E]">
            {([15, 30, 60] as const).map((fps) => (
              <button
                key={fps}
                type="button"
                onClick={() => onChangeTargetFps(fps)}
                className={`px-2 py-0.5 text-[11px] font-mono rounded transition-colors cursor-pointer ${
                  midiStats.targetFps === fps
                    ? 'bg-[#212735] text-amber-300'
                    : 'text-[#848D9F] hover:text-white'
                }`}
              >
                {fps}Hz
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-[#9AA3B5]">Pad Brightness</span>
            <span className="font-mono text-[#E2E6EE]">{Math.round(settings.brightness * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.15}
            max={1}
            step={0.05}
            value={settings.brightness}
            onChange={(e) => onUpdateSettings({ brightness: Number(e.target.value) })}
            className="studio-slider"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-[#9AA3B5]">LED Gamma Curve</span>
            <span className="font-mono text-[#E2E6EE]">{settings.gamma.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0.6}
            max={2.2}
            step={0.05}
            value={settings.gamma}
            onChange={(e) => onUpdateSettings({ gamma: Number(e.target.value) })}
            className="studio-slider"
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onRunSweep}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#171B24] border border-[#262C3B] hover:border-[#394257] text-xs font-medium text-[#D1D6E0] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>LED Sweep</span>
          </button>
          <button
            type="button"
            onClick={onClearLeds}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#171B24] border border-[#262C3B] hover:border-[#394257] text-xs font-medium text-[#D1D6E0] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Clear Grid</span>
          </button>
        </div>

        {/* Real MIDI Output Telemetry */}
        <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
          <div className="rounded-lg bg-[#0B0D11] border border-[#1E232E] px-2.5 py-2">
            <div className="text-[11px] text-[#7F889B]">Hardware FPS</div>
            <div className="font-mono text-sm font-medium text-[#E2E6EE] mt-0.5">
              {midiStats.hardwareConnected ? `${midiStats.actualFps} fps` : '0 fps'}
            </div>
          </div>
          <div className="rounded-lg bg-[#0B0D11] border border-[#1E232E] px-2.5 py-2">
            <div className="text-[11px] text-[#7F889B]">MIDI Traffic</div>
            <div className="font-mono text-sm font-medium text-[#E2E6EE] mt-0.5">
              {midiStats.hardwareConnected ? `${midiStats.bytesPerSec} B/s` : '0 B/s'}
            </div>
          </div>
        </div>
      </div>

      {/* Section 3: Saved Presets */}
      <div className="pt-4 border-t border-[#202532]">
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-sm font-semibold text-[#F1F3F7]">Scene Presets</h2>
          <button
            type="button"
            onClick={() => setSavingOpen((v) => !v)}
            className="inline-flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Save Current</span>
          </button>
        </div>

        {savingOpen && (
          <form onSubmit={handleSave} className="mb-2.5 flex items-center gap-1.5">
            <input
              type="text"
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              placeholder="Preset name..."
              maxLength={28}
              className="flex-1 min-w-0 rounded-lg bg-[#0B0D11] border border-[#2C3344] px-2.5 py-1.5 text-xs text-white placeholder-[#687185] focus:outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-amber-500 text-[#0B0D11] text-xs font-semibold hover:bg-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Save
            </button>
          </form>
        )}

        <div className="space-y-1.5 max-h-[180px] overflow-y-auto pr-0.5">
          {presets.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <div
                key={preset.id}
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition-colors ${
                  active
                    ? 'bg-[#1D2330] border-amber-500/45 text-white'
                    : 'bg-[#0E1117] border-[#1E232E] text-[#B8C0CF] hover:border-[#2E3647]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onApplyPreset(preset)}
                  className="flex-1 min-w-0 text-left text-xs font-medium truncate cursor-pointer"
                >
                  {preset.name}
                </button>
                {!preset.builtIn && (
                  <button
                    type="button"
                    onClick={() => onDeletePreset(preset.id)}
                    aria-label={`Delete preset ${preset.name}`}
                    className="text-[#7F889B] hover:text-rose-400 transition-colors shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
};

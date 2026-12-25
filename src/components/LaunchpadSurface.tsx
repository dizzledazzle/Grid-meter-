import React, { useImperativeHandle, useRef } from 'react';
import {
  ColorPaletteId,
  LaunchpadModelId,
  MeterMode,
  RGBColor,
} from '../types/meter';

export interface LaunchpadSurfaceHandle {
  updateGrid: (grid64: RGBColor[]) => void;
}

interface LaunchpadSurfaceProps {
  model: LaunchpadModelId;
  activeMode: MeterMode;
  activePalette: ColorPaletteId;
  onPadPress: (row: number, col: number) => void;
  onSelectMode: (mode: MeterMode) => void;
  onSelectPalette: (palette: ColorPaletteId) => void;
  onClearPeaks: () => void;
  onSweep: () => void;
}

const TOP_BUTTONS: { label: string; mode?: MeterMode; action?: 'peaks' | 'sweep' }[] = [
  { label: 'DUAL', mode: 'dual-split' },
  { label: 'RTA', mode: 'rta-8' },
  { label: 'VU', mode: 'stereo-vu' },
  { label: 'FALL', mode: 'waterfall' },
  { label: 'BEAT', mode: 'beat-matrix' },
  { label: 'SCPE', mode: 'scope' },
  { label: 'CLR', action: 'peaks' },
  { label: 'TEST', action: 'sweep' },
];

const SIDE_BUTTONS: { label: string; palette?: ColorPaletteId }[] = [
  { label: 'BRD', palette: 'broadcast' },
  { label: 'ICE', palette: 'cyan-ice' },
  { label: 'TNG', palette: 'tungsten' },
  { label: 'PHS', palette: 'phosphor' },
  { label: 'SUN', palette: 'sunset' },
  { label: 'S6' },
  { label: 'S7' },
  { label: 'S8' },
];

const MODEL_LABELS: Record<LaunchpadModelId, string> = {
  'launchpad-x': 'NOVATION · LAUNCHPAD X',
  'launchpad-mini-mk3': 'NOVATION · LAUNCHPAD MINI MK3',
  'launchpad-pro-mk3': 'NOVATION · LAUNCHPAD PRO MK3',
  'launchpad-mk2': 'NOVATION · LAUNCHPAD MK2',
  'launchpad-s': 'NOVATION · LAUNCHPAD S',
  'generic-note': 'GENERIC · 8×8 MIDI GRID',
};

function getAxisLabels(mode: MeterMode): string[] {
  switch (mode) {
    case 'rta-8':
    case 'waterfall':
      return ['63Hz', '125', '250', '500', '1k', '2k', '4k', '10k+'];
    case 'dual-split':
      return ['L-VU', 'R-VU', '60Hz', '180', '500', '1.4k', '4k', '12k'];
    case 'stereo-vu':
      return ['L1', 'L2', 'L3', 'L4', 'R1', 'R2', 'R3', 'R4'];
    case 'beat-matrix':
      return ['SUB', 'LOW', 'L-MID', 'MID', 'MID', 'H-MID', 'HIGH', 'AIR'];
    case 'scope':
      return ['T0', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  }
}

export const LaunchpadSurface = React.forwardRef<LaunchpadSurfaceHandle, LaunchpadSurfaceProps>(
  (
    {
      model,
      activeMode,
      activePalette,
      onPadPress,
      onSelectMode,
      onSelectPalette,
      onClearPeaks,
      onSweep,
    },
    ref
  ) => {
    const padRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const isRoundScene = model === 'launchpad-s' || model === 'launchpad-mk2';

    useImperativeHandle(ref, () => ({
      updateGrid(grid64: RGBColor[]) {
        for (let i = 0; i < 64; i++) {
          const el = padRefs.current[i];
          if (!el) continue;
          const c = grid64[i];
          const lum = c.r + c.g + c.b;
          if (lum < 8) {
            el.style.backgroundColor = '#1E232E';
            el.style.boxShadow = 'inset 0 1px 2px rgba(255,255,255,0.06), inset 0 -2px 4px rgba(0,0,0,0.6)';
            el.style.borderColor = '#2A303E';
          } else {
            const bg = `rgb(${c.r}, ${c.g}, ${c.b})`;
            const glowAlpha = Math.min(0.65, (lum / 765) * 0.65);
            el.style.backgroundColor = bg;
            el.style.boxShadow = `0 0 16px rgba(${c.r}, ${c.g}, ${c.b}, ${glowAlpha.toFixed(2)}), inset 0 1px 2px rgba(255,255,255,0.35)`;
            el.style.borderColor = `rgba(${Math.min(255, c.r + 35)}, ${Math.min(255, c.g + 35)}, ${Math.min(255, c.b + 35)}, 0.7)`;
          }
        }
      },
    }));

    const axisLabels = getAxisLabels(activeMode);

    return (
      <div className="w-full max-w-[560px] mx-auto select-none">
        {/* Hardware Chassis */}
        <div className="rounded-2xl bg-[#13161E] border border-[#282E3D] p-4 sm:p-5 shadow-[0_24px_64px_rgba(0,0,0,0.65)]">
          {/* Chassis Header Engraved Mark */}
          <div className="flex items-center justify-between mb-3 px-0.5">
            <span className="font-mono text-[11px] tracking-[0.14em] text-[#7F889B]">
              {MODEL_LABELS[model]}
            </span>
            <span className="font-mono text-[11px] text-[#7F889B]">
              8×8 RGB MATRIX
            </span>
          </div>

          {/* 9x9 Launchpad Grid (Top row + 8x8 Pads + Right Scene Column) */}
          <div className="grid grid-cols-9 gap-1.5 sm:gap-2">
            {/* Top Row: 8 Function Buttons */}
            {TOP_BUTTONS.map((btn, idx) => {
              const isActive = btn.mode === activeMode;
              return (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() => {
                    if (btn.mode) onSelectMode(btn.mode);
                    else if (btn.action === 'peaks') onClearPeaks();
                    else if (btn.action === 'sweep') onSweep();
                  }}
                  title={btn.mode ? `Switch to ${btn.label}` : btn.label}
                  className={`aspect-square ${
                    isRoundScene ? 'rounded-full' : 'rounded-md'
                  } border text-[10px] font-mono font-medium transition-all duration-150 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 cursor-pointer ${
                    isActive
                      ? 'bg-amber-500/20 border-amber-400/70 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.28)]'
                      : 'bg-[#1C212C] border-[#2C3344] text-[#8E96A8] hover:text-white hover:border-[#3E475E]'
                  }`}
                >
                  <span className="whitespace-nowrap">{btn.label}</span>
                  <span className="sr-only">Top button {idx + 1}</span>
                </button>
              );
            })}

            {/* Top-Right Corner Brand Emblem Cell */}
            <div className="aspect-square rounded-md bg-[#0B0E16] border border-[#283145] overflow-hidden flex items-center justify-center p-0.5">
              <img
                src="/assets/aistudio/markup_291925_06e8d497.jpg"
                alt="DizzleMeters emblem"
                referrerPolicy="no-referrer"
                className="h-full w-auto aspect-[4/5] object-cover object-[50%_52%] mix-blend-screen"
              />
            </div>

            {/* 8 Rows of 8 Pads + 1 Side Scene Button */}
            {Array.from({ length: 8 }).map((_, row) => (
              <React.Fragment key={row}>
                {Array.from({ length: 8 }).map((__, col) => {
                  const idx = row * 8 + col;
                  return (
                    <button
                      key={idx}
                      ref={(el) => {
                        padRefs.current[idx] = el;
                      }}
                      type="button"
                      aria-label={`Pad row ${row + 1} column ${col + 1}`}
                      onMouseDown={() => onPadPress(row, col)}
                      className={`aspect-square ${
                        model === 'launchpad-s' ? 'rounded-lg' : 'rounded-[6px]'
                      } border border-[#2A303E] bg-[#1E232E] transition-transform duration-75 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 cursor-pointer`}
                      style={{
                        boxShadow:
                          'inset 0 1px 2px rgba(255,255,255,0.06), inset 0 -2px 4px rgba(0,0,0,0.6)',
                      }}
                    />
                  );
                })}

                {/* Side Column Scene Button */}
                {(() => {
                  const sBtn = SIDE_BUTTONS[row];
                  const isActive = sBtn.palette === activePalette;
                  const isInteractive = Boolean(sBtn.palette);
                  return (
                    <button
                      key={`side-${row}`}
                      type="button"
                      disabled={!isInteractive}
                      onClick={() => {
                        if (sBtn.palette) onSelectPalette(sBtn.palette);
                      }}
                      title={sBtn.palette ? `Palette: ${sBtn.palette}` : `Scene ${row + 1}`}
                      className={`aspect-square ${
                        isRoundScene ? 'rounded-full' : 'rounded-md'
                      } border text-[10px] font-mono font-medium transition-all duration-150 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                        isInteractive ? 'cursor-pointer' : 'cursor-default opacity-45'
                      } ${
                        isActive
                          ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.28)]'
                          : 'bg-[#1C212C] border-[#2C3344] text-[#8E96A8] hover:text-white hover:border-[#3E475E]'
                      }`}
                    >
                      <span className="whitespace-nowrap">{sBtn.label}</span>
                    </button>
                  );
                })()}
              </React.Fragment>
            ))}
          </div>

          {/* Engraved Column Calibration Axis */}
          <div className="grid grid-cols-9 gap-1.5 sm:gap-2 mt-2.5 pt-2 border-t border-[#202532]">
            {axisLabels.map((lbl, idx) => (
              <div
                key={`${lbl}-${idx}`}
                className="text-center font-mono text-[10px] text-[#6B7487] truncate"
              >
                {lbl}
              </div>
            ))}
            <div className="text-center font-mono text-[10px] text-[#565E70]">PAL</div>
          </div>
        </div>
      </div>
    );
  }
);

LaunchpadSurface.displayName = 'LaunchpadSurface';

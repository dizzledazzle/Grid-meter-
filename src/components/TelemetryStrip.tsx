import React from 'react';
import { MeterTelemetry } from '../types/meter';

interface TelemetryStripProps {
  telemetry: MeterTelemetry;
}

function formatDb(db: number): string {
  if (db <= -85) return '-∞';
  return `${db > -0.05 ? '0.0' : db.toFixed(1)}`;
}

function formatHz(hz: number): string {
  if (hz <= 0) return '—';
  if (hz >= 1000) return `${(hz / 1000).toFixed(2)} kHz`;
  return `${hz} Hz`;
}

export const TelemetryStrip: React.FC<TelemetryStripProps> = ({ telemetry }) => {
  return (
    <div className="w-full max-w-[560px] mx-auto rounded-xl bg-[#12151C] border border-[#242936] px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex-1 min-w-0 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-0 sm:divide-x sm:divide-[#202532]">
          <div className="sm:pr-3">
            <div className="text-[11px] text-[#848D9F]">Left Peak</div>
            <div className="font-mono text-base font-semibold text-[#F1F3F7] mt-0.5">
              {formatDb(telemetry.leftPeakDb)}
              <span className="text-[11px] font-normal text-[#6B7487] ml-1">dBFS</span>
            </div>
          </div>

          <div className="sm:px-3">
            <div className="text-[11px] text-[#848D9F]">Right Peak</div>
            <div className="font-mono text-base font-semibold text-[#F1F3F7] mt-0.5">
              {formatDb(telemetry.rightPeakDb)}
              <span className="text-[11px] font-normal text-[#6B7487] ml-1">dBFS</span>
            </div>
          </div>

          <div className="sm:px-3">
            <div className="text-[11px] text-[#848D9F]">Crest / Dominant</div>
            <div className="font-mono text-sm font-medium text-[#E2E6EE] mt-1 truncate">
              {telemetry.crestDb.toFixed(1)} dB · {formatHz(telemetry.dominantHz)}
            </div>
          </div>

          <div className="sm:pl-3 flex flex-col justify-between">
            <div className="text-[11px] text-[#848D9F]">Signal State</div>
            <div className="font-mono text-sm font-medium mt-0.5">
              {telemetry.clipping ? (
                <span className="text-rose-400">▲ Clipping</span>
              ) : telemetry.active ? (
                <span className="text-emerald-400">● Live {Math.round(telemetry.sampleRate / 1000)}k</span>
              ) : (
                <span className="text-[#7F889B]">○ Standby</span>
              )}
            </div>
          </div>
        </div>

        <div className="shrink-0 pl-2 sm:pl-3 border-l border-[#202532] flex items-center justify-center">
          <img
            src="/assets/aistudio/markup_291925_06e8d497.jpg"
            alt="DizzleMeters logo"
            referrerPolicy="no-referrer"
            className="w-16 sm:w-14 aspect-[4/5] object-cover object-[50%_52%] mix-blend-screen select-none"
          />
        </div>
      </div>
    </div>
  );
};

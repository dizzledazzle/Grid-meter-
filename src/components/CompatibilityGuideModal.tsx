import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface CompatibilityGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export const CompatibilityGuideModal: React.FC<CompatibilityGuideModalProps> = ({
  open,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-[#12151C] border border-[#282E3D] p-6 shadow-2xl max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-[#202532]">
          <div>
            <h2 id="guide-modal-title" className="text-lg font-semibold text-white">
              Hardware Setup &amp; MIDI Mapping
            </h2>
            <p className="text-xs text-[#9AA3B5] mt-0.5">
              Zero-driver Web MIDI &amp; Web Audio routing for Novation Launchpad controllers
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close hardware guide"
            className="p-2 rounded-lg text-[#8E96A8] hover:text-white hover:bg-[#1C212C] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5 text-sm text-[#C8CFDC] leading-relaxed">
          <div>
            <h3 className="text-sm font-semibold text-white mb-2">Supported Controllers</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#242936] text-[#8E96A8]">
                    <th className="py-2 pr-4 font-medium">Controller Model</th>
                    <th className="py-2 pr-4 font-medium">Protocol</th>
                    <th className="py-2 font-medium">Color Depth</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C202B] font-mono">
                  <tr>
                    <td className="py-2 pr-4 text-white font-sans">Launchpad X / Mini MK3 / Pro MK3</td>
                    <td className="py-2 pr-4">SysEx Programmer Mode (0x03)</td>
                    <td className="py-2 text-emerald-400">21-bit RGB</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 text-white font-sans">Launchpad MK2</td>
                    <td className="py-2 pr-4">SysEx RGB (0x0B)</td>
                    <td className="py-2 text-emerald-400">18-bit RGB</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 text-white font-sans">Launchpad S / Mini (Classic)</td>
                    <td className="py-2 pr-4">Note-On Velocity Matrix</td>
                    <td className="py-2 text-amber-400">Red / Amber / Green</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 text-white font-sans">Generic 8×8 MIDI Grid</td>
                    <td className="py-2 pr-4">Notes 36–99 (Ch 1)</td>
                    <td className="py-2 text-[#9AA3B5]">Velocity Scaled</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="pt-4 border-t border-[#202532]">
            <h3 className="text-sm font-semibold text-white mb-2">Browser Tab Audio Tips</h3>
            <ul className="space-y-1.5 text-xs text-[#A2ABBD] list-disc pl-4">
              <li>
                Use desktop Google Chrome, Microsoft Edge, or Brave for simultaneous Web MIDI SysEx and Tab Audio capture.
              </li>
              <li>
                When clicking <span className="text-white font-medium">Browser Tab</span>, select the Chrome Tab you want to visualize (e.g., Spotify Web, YouTube, SoundCloud) and make sure <span className="text-white font-medium">Share tab audio</span> is checked.
              </li>
              <li>
                For Windows/macOS Launchpad X or Mini MK3, select the <span className="font-mono text-[#E2E6EE]">LPX MIDI / DAW</span> port if multiple USB ports appear.
              </li>
            </ul>
          </div>

          <div className="pt-4 border-t border-[#202532]">
            <h3 className="text-sm font-semibold text-white mb-2">Bi-Directional Hardware Controls</h3>
            <p className="text-xs text-[#A2ABBD]">
              Pressing buttons on either the on-screen Launchpad twin or your physical hardware MIDI input performs live actions: Top Row buttons 1–6 switch meter modes, button 7 clears peak hold, button 8 runs an LED sweep, Right Column buttons 1–5 switch LED palettes, and the 8×8 pad grid plays harmonic synth notes with ripple feedback.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

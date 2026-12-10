import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';

export interface SpectrumTraceHandle {
  drawFrame: (spectrum64: number[], waveform64: number[], active: boolean) => void;
}

interface SpectrumTraceCanvasProps {
  modeLabel: string;
}

export const SpectrumTraceCanvas = React.forwardRef<SpectrumTraceHandle, SpectrumTraceCanvasProps>(
  ({ modeLabel }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [traceView, setTraceView] = useState<'spectrum' | 'waveform'>('spectrum');
    const [hoverInfo, setHoverInfo] = useState<string | null>(null);
    const traceViewRef = useRef(traceView);

    useEffect(() => {
      traceViewRef.current = traceView;
    }, [traceView]);

    useImperativeHandle(ref, () => ({
      drawFrame(spectrum64: number[], waveform64: number[], active: boolean) {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = window.devicePixelRatio || 1;
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (w === 0 || h === 0) return;

        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, w, h);

        // Background grid lines
        ctx.strokeStyle = 'rgba(255,255,255,0.05)';
        ctx.lineWidth = 1;
        for (let r = 1; r < 4; r++) {
          const y = (h / 4) * r;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
        for (let c = 1; c < 8; c++) {
          const x = (w / 8) * c;
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }

        if (traceViewRef.current === 'spectrum') {
          ctx.beginPath();
          const padBottom = 4;
          const usableH = h - 8;
          for (let i = 0; i < spectrum64.length; i++) {
            const x = (i / (spectrum64.length - 1)) * w;
            const y = h - padBottom - spectrum64[i] * usableH;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }

          ctx.strokeStyle = active ? '#F59E0B' : '#4B5563';
          ctx.lineWidth = 1.75;
          ctx.stroke();

          // Subtle gradient fill
          ctx.lineTo(w, h);
          ctx.lineTo(0, h);
          ctx.closePath();
          const grad = ctx.createLinearGradient(0, 0, 0, h);
          grad.addColorStop(0, active ? 'rgba(245, 158, 11, 0.24)' : 'rgba(75, 85, 99, 0.1)');
          grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.fillStyle = grad;
          ctx.fill();
        } else {
          // Oscilloscope waveform
          ctx.beginPath();
          const midY = h / 2;
          for (let i = 0; i < waveform64.length; i++) {
            const x = (i / (waveform64.length - 1)) * w;
            const y = midY - waveform64[i] * (h * 0.42);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = active ? '#10B981' : '#4B5563';
          ctx.lineWidth = 1.75;
          ctx.stroke();
        }

        ctx.restore();
      },
    }));

    const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      if (traceView === 'spectrum') {
        const hz = Math.round(25 * Math.pow(16000 / 25, frac));
        const hzLabel = hz >= 1000 ? `${(hz / 1000).toFixed(2)} kHz` : `${hz} Hz`;
        setHoverInfo(hzLabel);
      } else {
        const ms = ((frac - 0.5) * 42).toFixed(1);
        setHoverInfo(`${ms} ms`);
      }
    };

    return (
      <div className="w-full max-w-[560px] mx-auto rounded-xl bg-[#12151C] border border-[#242936] p-3">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2 text-xs text-[#9AA3B5]">
            <span className="font-medium text-[#E2E6EE]">Reference Analyzer</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px]">{hoverInfo ?? modeLabel}</span>
          </div>
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0B0D11] border border-[#202532]">
            <button
              type="button"
              onClick={() => setTraceView('spectrum')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                traceView === 'spectrum'
                  ? 'bg-[#1D222E] text-white'
                  : 'text-[#848D9F] hover:text-[#D1D6E0]'
              }`}
            >
              FFT Trace
            </button>
            <button
              type="button"
              onClick={() => setTraceView('waveform')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                traceView === 'waveform'
                  ? 'bg-[#1D222E] text-white'
                  : 'text-[#848D9F] hover:text-[#D1D6E0]'
              }`}
            >
              Waveform
            </button>
          </div>
        </div>

        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverInfo(null)}
          className="w-full h-[76px] rounded-lg bg-[#0B0D11] border border-[#1C202B] cursor-crosshair block"
        />
      </div>
    );
  }
);

SpectrumTraceCanvas.displayName = 'SpectrumTraceCanvas';

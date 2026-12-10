import { LaunchpadModelId, MidiDeviceInfo, RGBColor } from '../types/meter';

export type HardwareButtonCallback = (
  kind: 'grid' | 'top' | 'side',
  rowOrIndex: number,
  col?: number
) => void;

export class MidiEngine {
  private access: MIDIAccess | null = null;
  private selectedOutput: MIDIOutput | null = null;
  private selectedInput: MIDIInput | null = null;
  private model: LaunchpadModelId = 'launchpad-x';

  // Previous 64-pad RGB cache for delta compression (avoids saturating USB MIDI)
  private lastFrame: RGBColor[] = Array.from({ length: 64 }, () => ({ r: -1, g: -1, b: -1 }));
  private lastSendTime = 0;
  private targetFps: 15 | 30 | 60 = 30;

  // Bandwidth telemetry window
  private byteWindow: { time: number; bytes: number }[] = [];
  private frameTimestamps: number[] = [];

  private onDevicesChanged?: (devices: MidiDeviceInfo[]) => void;
  private onHardwareButton?: HardwareButtonCallback;

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  public setCallbacks(
    onDevicesChanged: (devices: MidiDeviceInfo[]) => void,
    onHardwareButton: HardwareButtonCallback
  ): void {
    this.onDevicesChanged = onDevicesChanged;
    this.onHardwareButton = onHardwareButton;
  }

  public setTargetFps(fps: 15 | 30 | 60): void {
    this.targetFps = fps;
  }

  public setModel(model: LaunchpadModelId): void {
    this.model = model;
    this.invalidateCache();
    this.enterProgrammerMode();
  }

  public getModel(): LaunchpadModelId {
    return this.model;
  }

  public invalidateCache(): void {
    this.lastFrame = Array.from({ length: 64 }, () => ({ r: -1, g: -1, b: -1 }));
  }

  public async requestAccess(): Promise<{ ok: boolean; error?: string; devices: MidiDeviceInfo[] }> {
    if (!this.isSupported()) {
      return {
        ok: false,
        error: 'Web MIDI API is not supported in this browser. Use desktop Chrome, Edge, or Opera.',
        devices: [],
      };
    }

    try {
      this.access = await navigator.requestMIDIAccess({ sysex: true });
    } catch {
      // Fallback without sysex if browser blocks sysex permission
      try {
        this.access = await navigator.requestMIDIAccess({ sysex: false });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'MIDI permission denied.';
        return { ok: false, error: msg, devices: [] };
      }
    }

    this.access.onstatechange = () => {
      const list = this.enumerateDevices();
      this.onDevicesChanged?.(list);
    };

    const devices = this.enumerateDevices();
    this.autoSelectLaunchpad(devices);
    return { ok: true, devices };
  }

  public enumerateDevices(): MidiDeviceInfo[] {
    if (!this.access) return [];
    const list: MidiDeviceInfo[] = [];

    this.access.outputs.forEach((out) => {
      list.push({
        id: out.id,
        name: out.name || 'MIDI Output',
        manufacturer: out.manufacturer || 'Unknown',
        state: out.state,
        type: 'output',
        detectedModel: MidiEngine.detectModelFromName(out.name || ''),
      });
    });

    this.access.inputs.forEach((inp) => {
      list.push({
        id: inp.id,
        name: inp.name || 'MIDI Input',
        manufacturer: inp.manufacturer || 'Unknown',
        state: inp.state,
        type: 'input',
        detectedModel: MidiEngine.detectModelFromName(inp.name || ''),
      });
    });

    return list;
  }

  public static detectModelFromName(name: string): LaunchpadModelId {
    const n = name.toLowerCase();
    if (n.includes('pro mk3') || n.includes('lppro')) return 'launchpad-pro-mk3';
    if (n.includes('mini mk3') || n.includes('lpmm3')) return 'launchpad-mini-mk3';
    if (n.includes('launchpad x') || n.includes('lpx')) return 'launchpad-x';
    if (n.includes('mk2')) return 'launchpad-mk2';
    if (n.includes('launchpad s') || n.includes('launchpad mini')) return 'launchpad-s';
    return 'generic-note';
  }

  private autoSelectLaunchpad(devices: MidiDeviceInfo[]): void {
    const outputs = devices.filter((d) => d.type === 'output' && d.state === 'connected');
    if (outputs.length === 0) return;

    // Prefer Novation Launchpad DAW/MIDI port
    const preferred =
      outputs.find((d) => {
        const lower = d.name.toLowerCase();
        return lower.includes('launchpad') && (lower.includes('midi') || lower.includes('daw') || !lower.includes('in'));
      }) ||
      outputs.find((d) => d.name.toLowerCase().includes('launchpad')) ||
      outputs[0];

    if (preferred) {
      this.selectOutput(preferred.id);
      this.model = preferred.detectedModel;
    }

    const inputs = devices.filter((d) => d.type === 'input' && d.state === 'connected');
    const matchingInput =
      inputs.find((d) => d.name.toLowerCase().includes('launchpad')) || inputs[0];
    if (matchingInput) {
      this.selectInput(matchingInput.id);
    }
  }

  public selectOutput(outputId: string | null): void {
    if (this.selectedOutput) {
      this.clearAllLeds();
    }
    if (!outputId || !this.access) {
      this.selectedOutput = null;
      return;
    }
    this.selectedOutput = this.access.outputs.get(outputId) || null;
    if (this.selectedOutput) {
      this.model = MidiEngine.detectModelFromName(this.selectedOutput.name || '');
      this.invalidateCache();
      this.enterProgrammerMode();
    }
  }

  public selectInput(inputId: string | null): void {
    if (this.selectedInput) {
      this.selectedInput.onmidimessage = null;
    }
    if (!inputId || !this.access) {
      this.selectedInput = null;
      return;
    }
    this.selectedInput = this.access.inputs.get(inputId) || null;
    if (this.selectedInput) {
      this.selectedInput.onmidimessage = (ev) => this.handleMidiMessage(ev);
    }
  }

  public getSelectedOutputId(): string | null {
    return this.selectedOutput?.id || null;
  }

  public getSelectedInputId(): string | null {
    return this.selectedInput?.id || null;
  }

  private handleMidiMessage(ev: MIDIMessageEvent): void {
    if (!ev.data || ev.data.length < 3 || !this.onHardwareButton) return;
    const [status, note, velocity] = ev.data;
    const type = status & 0xf0;
    if (velocity === 0) return; // Ignore note-off / release

    if (this.model === 'launchpad-s') {
      if (type === 0x90) {
        const row = Math.floor(note / 16);
        const col = note % 16;
        if (col === 8 && row >= 0 && row < 8) {
          this.onHardwareButton('side', row);
        } else if (row >= 0 && row < 8 && col >= 0 && col < 8) {
          this.onHardwareButton('grid', row, col);
        }
      } else if (type === 0xb0 && note >= 104 && note <= 111) {
        this.onHardwareButton('top', note - 104);
      }
      return;
    }

    // Modern Launchpads (X, Mini MK3, Pro MK3, MK2): 11..88 grid, 91..98 top, 19..89 side
    if (type === 0x90 || type === 0xb0) {
      if (note >= 91 && note <= 98) {
        this.onHardwareButton('top', note - 91);
        return;
      }
      const ones = note % 10;
      const tens = Math.floor(note / 10);
      if (ones === 9 && tens >= 1 && tens <= 8) {
        this.onHardwareButton('side', 8 - tens);
        return;
      }
      if (tens >= 1 && tens <= 8 && ones >= 1 && ones <= 8) {
        const row = 8 - tens; // 0 = top, 7 = bottom
        const col = ones - 1;
        this.onHardwareButton('grid', row, col);
      }
    }
  }

  public enterProgrammerMode(): void {
    if (!this.selectedOutput || !this.access?.sysexEnabled) return;

    let modelByte: number | null = null;
    if (this.model === 'launchpad-x') modelByte = 0x0c;
    else if (this.model === 'launchpad-mini-mk3') modelByte = 0x0d;
    else if (this.model === 'launchpad-pro-mk3') modelByte = 0x0e;

    if (modelByte !== null) {
      // Enter Programmer mode: F0 00 20 29 02 <model> 0E 01 F7
      this.sendBytes([0xf0, 0x00, 0x20, 0x29, 0x02, modelByte, 0x0e, 0x01, 0xf7]);
    } else if (this.model === 'launchpad-mk2') {
      // Layout Session/User mode
      this.sendBytes([0xf0, 0x00, 0x20, 0x29, 0x02, 0x18, 0x22, 0x00, 0xf7]);
    } else if (this.model === 'launchpad-s') {
      // Reset Launchpad S
      this.sendBytes([0xb0, 0x00, 0x00]);
    }
  }

  public clearAllLeds(): void {
    if (!this.selectedOutput) return;
    const black: RGBColor[] = Array.from({ length: 64 }, () => ({ r: 0, g: 0, b: 0 }));
    this.invalidateCache();
    this.sendFrame(black, true);
  }

  public runDiagnosticSweep(): void {
    if (!this.selectedOutput) return;
    const palette: RGBColor[] = [
      { r: 16, g: 185, b: 129 },
      { r: 245, g: 158, b: 11 },
      { r: 239, g: 68, b: 68 },
      { r: 6, g: 182, b: 212 },
    ];
    let step = 0;
    const interval = window.setInterval(() => {
      const frame: RGBColor[] = Array.from({ length: 64 }, (_, idx) => {
        const r = Math.floor(idx / 8);
        const c = idx % 8;
        if ((r + c) === step) {
          return palette[step % palette.length];
        }
        return { r: 0, g: 0, b: 0 };
      });
      this.sendFrame(frame, true);
      step++;
      if (step > 15) {
        clearInterval(interval);
        this.clearAllLeds();
      }
    }, 45);
  }

  public sendFrame(grid64: RGBColor[], force = false): void {
    if (!this.selectedOutput || this.selectedOutput.state !== 'connected') return;

    const now = performance.now();
    const minInterval = 1000 / this.targetFps;
    if (!force && now - this.lastSendTime < minInterval) {
      return;
    }

    // Collect changed pads
    const changedIndices: number[] = [];
    for (let i = 0; i < 64; i++) {
      const next = grid64[i];
      const prev = this.lastFrame[i];
      // Quantize slightly to reduce imperceptible SysEx churn
      const nr = next.r >> 2;
      const ng = next.g >> 2;
      const nb = next.b >> 2;
      const pr = prev.r >> 2;
      const pg = prev.g >> 2;
      const pb = prev.b >> 2;
      if (force || nr !== pr || ng !== pg || nb !== pb) {
        changedIndices.push(i);
        this.lastFrame[i] = { r: next.r, g: next.g, b: next.b };
      }
    }

    if (changedIndices.length === 0) return;
    this.lastSendTime = now;

    if (
      this.access?.sysexEnabled &&
      (this.model === 'launchpad-x' ||
        this.model === 'launchpad-mini-mk3' ||
        this.model === 'launchpad-pro-mk3')
    ) {
      const modelByte =
        this.model === 'launchpad-x' ? 0x0c : this.model === 'launchpad-mini-mk3' ? 0x0d : 0x0e;
      // Bulk RGB SysEx: F0 00 20 29 02 <model> 03 [03, led, r7, g7, b7]... F7
      const packet: number[] = [0xf0, 0x00, 0x20, 0x29, 0x02, modelByte, 0x03];
      for (const idx of changedIndices) {
        const row = Math.floor(idx / 8); // 0=top..7=bottom
        const col = idx % 8; // 0=left..7=right
        const led = (8 - row) * 10 + (col + 1);
        const c = grid64[idx];
        packet.push(0x03, led, c.r >> 1, c.g >> 1, c.b >> 1);
      }
      packet.push(0xf7);
      this.sendBytes(packet);
    } else if (this.access?.sysexEnabled && this.model === 'launchpad-mk2') {
      // MK2 RGB SysEx: F0 00 20 29 02 18 0B [led, r6, g6, b6]... F7
      const packet: number[] = [0xf0, 0x00, 0x20, 0x29, 0x02, 0x18, 0x0b];
      for (const idx of changedIndices) {
        const row = Math.floor(idx / 8);
        const col = idx % 8;
        const led = (8 - row) * 10 + (col + 1);
        const c = grid64[idx];
        packet.push(led, c.r >> 2, c.g >> 2, c.b >> 2);
      }
      packet.push(0xf7);
      this.sendBytes(packet);
    } else if (this.model === 'launchpad-s') {
      // Classic Launchpad S velocity mapping: Red + Green 2-bit channels
      for (const idx of changedIndices) {
        const row = Math.floor(idx / 8);
        const col = idx % 8;
        const note = row * 16 + col;
        const c = grid64[idx];
        const r2 = Math.min(3, Math.round((c.r / 255) * 3));
        const g2 = Math.min(3, Math.round((c.g / 255) * 3));
        const vel = r2 === 0 && g2 === 0 ? 0x0c : (g2 << 4) | r2 | 0x0c;
        this.sendBytes([0x90, note, vel]);
      }
    } else {
      // Generic MIDI Note fallback (or when SysEx is blocked)
      for (const idx of changedIndices) {
        const row = Math.floor(idx / 8);
        const col = idx % 8;
        const note =
          this.model === 'generic-note'
            ? 36 + (7 - row) * 8 + col
            : (8 - row) * 10 + (col + 1);
        const c = grid64[idx];
        const lum = Math.max(c.r, c.g, c.b);
        const vel = Math.min(127, Math.round((lum / 255) * 127));
        this.sendBytes([0x90, note, vel]);
      }
    }

    this.frameTimestamps.push(now);
  }

  private sendBytes(bytes: number[]): void {
    if (!this.selectedOutput) return;
    try {
      this.selectedOutput.send(bytes);
      const now = performance.now();
      this.byteWindow.push({ time: now, bytes: bytes.length });
    } catch {
      // Ignore transient disconnect
    }
  }

  public getLiveStats(): { actualFps: number; bytesPerSec: number } {
    const now = performance.now();
    this.byteWindow = this.byteWindow.filter((e) => now - e.time <= 1000);
    this.frameTimestamps = this.frameTimestamps.filter((t) => now - t <= 1000);

    const bytesPerSec = this.byteWindow.reduce((sum, e) => sum + e.bytes, 0);
    return {
      actualFps: this.frameTimestamps.length,
      bytesPerSec,
    };
  }
}

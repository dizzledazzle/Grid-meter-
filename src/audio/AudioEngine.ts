import { AudioInputDevice, AudioSourceType, DemoPattern } from '../types/meter';

export interface RawAudioFrame {
  leftTime: Float32Array<ArrayBuffer>;
  rightTime: Float32Array<ArrayBuffer>;
  freqData: Uint8Array<ArrayBuffer>;
  sampleRate: number;
  fftSize: number;
  isActive: boolean;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private splitter: ChannelSplitterNode | null = null;
  private leftAnalyser: AnalyserNode | null = null;
  private rightAnalyser: AnalyserNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private monitorGain: GainNode | null = null;
  private inputNode: GainNode | null = null;

  private activeSource: AudioSourceType = 'demo';
  private activeStream: MediaStream | null = null;
  private streamSourceNode: MediaStreamAudioSourceNode | null = null;

  private audioEl: HTMLAudioElement | null = null;
  private fileSourceNode: MediaElementAudioSourceNode | null = null;
  private fileObjectUrl: string | null = null;

  // Built-in demo synth state
  private demoRunning = false;
  private demoPattern: DemoPattern = 'groove';
  private demoTimer: number | null = null;
  private demoStep = 0;
  private demoSweepOsc: OscillatorNode | null = null;
  private demoSweepLfo: OscillatorNode | null = null;
  private demoAmbientNodes: AudioNode[] = [];
  private monitorMuted = false;

  // Reusable typed arrays for zero-GC 60fps reading
  private leftTimeBuf = new Float32Array(2048);
  private rightTimeBuf = new Float32Array(2048);
  private freqBuf = new Uint8Array(1024);

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });

      this.inputNode = this.ctx.createGain();
      this.inputNode.gain.value = 1.0;

      this.splitter = this.ctx.createChannelSplitter(2);
      this.leftAnalyser = this.ctx.createAnalyser();
      this.rightAnalyser = this.ctx.createAnalyser();
      this.masterAnalyser = this.ctx.createAnalyser();

      this.leftAnalyser.fftSize = 2048;
      this.rightAnalyser.fftSize = 2048;
      this.masterAnalyser.fftSize = 2048;
      this.masterAnalyser.smoothingTimeConstant = 0.55;

      this.monitorGain = this.ctx.createGain();
      this.monitorGain.gain.value = this.monitorMuted ? 0 : 0.65;

      this.inputNode.connect(this.splitter);
      this.inputNode.connect(this.masterAnalyser);
      this.splitter.connect(this.leftAnalyser, 0);
      this.splitter.connect(this.rightAnalyser, 1);
      this.inputNode.connect(this.monitorGain);
      this.monitorGain.connect(this.ctx.destination);

      this.leftTimeBuf = new Float32Array(this.leftAnalyser.fftSize);
      this.rightTimeBuf = new Float32Array(this.rightAnalyser.fftSize);
      this.freqBuf = new Uint8Array(this.masterAnalyser.frequencyBinCount);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public getSource(): AudioSourceType {
    return this.activeSource;
  }

  public isDemoPlaying(): boolean {
    return this.demoRunning;
  }

  public getDemoPattern(): DemoPattern {
    return this.demoPattern;
  }

  public setMonitorMuted(muted: boolean): void {
    this.monitorMuted = muted;
    if (this.monitorGain && this.ctx) {
      const shouldOutput = !muted && (this.activeSource === 'demo' || this.activeSource === 'file');
      this.monitorGain.gain.setTargetAtTime(shouldOutput ? 0.65 : 0, this.ctx.currentTime, 0.02);
    }
  }

  public isMonitorMuted(): boolean {
    return this.monitorMuted;
  }

  public async listInputDevices(): Promise<AudioInputDevice[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audioinput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Audio Input ${idx + 1}`,
      }));
  }

  public stopAllSources(): void {
    this.stopDemo();

    if (this.streamSourceNode) {
      try {
        this.streamSourceNode.disconnect();
      } catch {
        // ignore
      }
      this.streamSourceNode = null;
    }

    if (this.activeStream) {
      this.activeStream.getTracks().forEach((t) => t.stop());
      this.activeStream = null;
    }

    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
    }
  }

  public async startTabCapture(): Promise<{ ok: boolean; error?: string }> {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      return {
        ok: false,
        error: 'Tab audio capture requires a desktop Chromium or Edge browser.',
      };
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        stream.getTracks().forEach((t) => t.stop());
        return {
          ok: false,
          error: 'No audio track shared. Enable "Share tab audio" in the browser picker.',
        };
      }

      // Stop video track immediately to save CPU while keeping audio alive
      stream.getVideoTracks().forEach((vt) => vt.stop());

      this.stopAllSources();
      const ctx = this.ensureContext();
      this.activeSource = 'tab';
      this.activeStream = stream;
      this.streamSourceNode = ctx.createMediaStreamSource(stream);
      this.streamSourceNode.connect(this.inputNode!);

      // Mute speaker monitor for captured tab to avoid echo
      if (this.monitorGain) {
        this.monitorGain.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
      }

      audioTracks[0].addEventListener('ended', () => {
        if (this.activeSource === 'tab') {
          this.stopAllSources();
        }
      });

      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Tab capture cancelled.';
      return { ok: false, error: msg };
    }
  }

  public async startMicCapture(deviceId?: string): Promise<{ ok: boolean; error?: string }> {
    if (!navigator.mediaDevices?.getUserMedia) {
      return { ok: false, error: 'Microphone input is not supported in this browser.' };
    }

    try {
      const constraints: MediaStreamConstraints = {
        audio: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);

      this.stopAllSources();
      const ctx = this.ensureContext();
      this.activeSource = 'mic';
      this.activeStream = stream;
      this.streamSourceNode = ctx.createMediaStreamSource(stream);
      this.streamSourceNode.connect(this.inputNode!);

      // Mute mic monitor to prevent acoustic feedback loop
      if (this.monitorGain) {
        this.monitorGain.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
      }

      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microphone permission denied.';
      return { ok: false, error: msg };
    }
  }

  public loadAudioFile(file: File): HTMLAudioElement {
    this.stopAllSources();
    const ctx = this.ensureContext();
    this.activeSource = 'file';

    if (this.fileObjectUrl) {
      URL.revokeObjectURL(this.fileObjectUrl);
    }
    this.fileObjectUrl = URL.createObjectURL(file);

    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.crossOrigin = 'anonymous';
      this.audioEl.loop = true;
      this.fileSourceNode = ctx.createMediaElementSource(this.audioEl);
      this.fileSourceNode.connect(this.inputNode!);
    }

    this.audioEl.src = this.fileObjectUrl;
    if (this.monitorGain) {
      this.monitorGain.gain.setTargetAtTime(this.monitorMuted ? 0 : 0.75, ctx.currentTime, 0.02);
    }

    void this.audioEl.play();
    return this.audioEl;
  }

  public getAudioElement(): HTMLAudioElement | null {
    return this.audioEl;
  }

  public startDemo(pattern?: DemoPattern): void {
    if (pattern) {
      this.demoPattern = pattern;
    }
    this.stopAllSources();
    const ctx = this.ensureContext();
    this.activeSource = 'demo';
    this.demoRunning = true;
    this.demoStep = 0;

    if (this.monitorGain) {
      this.monitorGain.gain.setTargetAtTime(this.monitorMuted ? 0 : 0.6, ctx.currentTime, 0.02);
    }

    if (this.demoPattern === 'groove') {
      const stepMs = 123; // ~122 BPM 16th notes
      this.scheduleGrooveStep();
      this.demoTimer = window.setInterval(() => this.scheduleGrooveStep(), stepMs);
    } else if (this.demoPattern === 'pulse') {
      this.schedulePulseStep();
      this.demoTimer = window.setInterval(() => this.schedulePulseStep(), 360);
    } else if (this.demoPattern === 'sweep') {
      this.startSweepGenerator();
    } else if (this.demoPattern === 'ambient') {
      this.startAmbientGenerator();
    }
  }

  public stopDemo(): void {
    this.demoRunning = false;
    if (this.demoTimer !== null) {
      clearInterval(this.demoTimer);
      this.demoTimer = null;
    }
    if (this.demoSweepOsc) {
      try {
        this.demoSweepOsc.stop();
        this.demoSweepOsc.disconnect();
      } catch {
        // ignore
      }
      this.demoSweepOsc = null;
    }
    if (this.demoSweepLfo) {
      try {
        this.demoSweepLfo.stop();
        this.demoSweepLfo.disconnect();
      } catch {
        // ignore
      }
      this.demoSweepLfo = null;
    }
    for (const node of this.demoAmbientNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.demoAmbientNodes = [];
  }

  public triggerPadTone(row: number, col: number): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    // Ensure monitor outputs when triggering pad tones directly
    if (this.monitorGain && !this.monitorMuted && (this.activeSource === 'demo' || this.activeSource === 'file')) {
      this.monitorGain.gain.setTargetAtTime(0.65, now, 0.01);
    }

    // Minor pentatonic scale across the 8x8 pad grid
    const pentatonic = [0, 3, 5, 7, 10, 12, 15, 17];
    const baseMidi = 48 + (7 - row) * 3 + pentatonic[col % 8];
    const freq = 440 * Math.pow(2, (baseMidi - 69) / 12);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const pan = ctx.createStereoPanner();

    osc.type = row > 5 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now);

    pan.pan.setValueAtTime(((col / 7) * 2 - 1) * 0.75, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.32, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.42);

    osc.connect(gain);
    gain.connect(pan);
    pan.connect(this.inputNode!);

    osc.start(now);
    osc.stop(now + 0.45);
  }

  private scheduleGrooveStep(): void {
    if (!this.ctx || !this.inputNode || !this.demoRunning) return;
    const now = this.ctx.currentTime;
    const step = this.demoStep % 16;
    this.demoStep++;

    // Kick on 0, 4, 8, 12
    if (step % 4 === 0) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      gain.gain.setValueAtTime(0.85, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(this.inputNode);
      osc.start(now);
      osc.stop(now + 0.25);
    }

    // Snare/clap on 4, 12
    if (step === 4 || step === 12) {
      this.triggerNoiseBurst(now, 0.14, 1800, 0.42, (step === 4 ? -0.15 : 0.15));
    }

    // Crisp offbeat hi-hat
    if (step % 2 === 1) {
      this.triggerNoiseBurst(now, 0.05, 6800, step % 4 === 2 ? 0.22 : 0.14, step % 4 === 1 ? -0.35 : 0.35);
    }

    // Stereo bass & synth arp
    const bassNotes = [55, 55, 65.41, 55, 73.42, 65.41, 55, 82.41];
    if (step % 2 === 0) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(bassNotes[(step / 2) % bassNotes.length], now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(720, now);
      filter.frequency.exponentialRampToValueAtTime(190, now + 0.18);
      gain.gain.setValueAtTime(0.26, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.inputNode);
      osc.start(now);
      osc.stop(now + 0.21);
    }

    // Stereo shimmer lead
    const arpNotes = [220, 261.63, 329.63, 392, 523.25, 392, 329.63, 293.66];
    if (step % 3 === 0 || step === 14) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const pan = this.ctx.createStereoPanner();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(arpNotes[step % arpNotes.length], now);
      pan.pan.setValueAtTime(Math.sin(step * 0.9) * 0.75, now);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(gain);
      gain.connect(pan);
      pan.connect(this.inputNode);
      osc.start(now);
      osc.stop(now + 0.2);
    }
  }

  private schedulePulseStep(): void {
    if (!this.ctx || !this.inputNode || !this.demoRunning) return;
    const now = this.ctx.currentTime;
    const isLeft = this.demoStep % 2 === 0;
    this.demoStep++;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const pan = this.ctx.createStereoPanner();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(isLeft ? 440 : 660, now);
    pan.pan.setValueAtTime(isLeft ? -0.95 : 0.95, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.55, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(gain);
    gain.connect(pan);
    pan.connect(this.inputNode);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  private startSweepGenerator(): void {
    if (!this.ctx || !this.inputNode) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const masterGain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(1600, now);

    lfo.type = 'triangle';
    lfo.frequency.setValueAtTime(0.22, now);
    lfoGain.gain.setValueAtTime(1540, now);

    masterGain.gain.setValueAtTime(0.38, now);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    osc.connect(masterGain);
    masterGain.connect(this.inputNode);

    osc.start(now);
    lfo.start(now);

    this.demoSweepOsc = osc;
    this.demoSweepLfo = lfo;
    this.demoAmbientNodes.push(lfoGain, masterGain);
  }

  private startAmbientGenerator(): void {
    if (!this.ctx || !this.inputNode) return;
    const now = this.ctx.currentTime;
    const freqs = [110, 164.81, 220, 277.18, 329.63];

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.setValueAtTime(0.18, now);
    lfoGain.gain.setValueAtTime(650, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);

    const masterGain = this.ctx.createGain();
    masterGain.gain.setValueAtTime(0.18, now);
    filter.connect(masterGain);
    masterGain.connect(this.inputNode);

    this.demoAmbientNodes.push(filter, lfo, lfoGain, masterGain);

    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const pan = this.ctx.createStereoPanner();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.detune.setValueAtTime((idx - 2) * 7, now);
      pan.pan.setValueAtTime(((idx / (freqs.length - 1)) * 2 - 1) * 0.7, now);
      osc.connect(pan);
      pan.connect(filter);
      osc.start(now);
      this.demoAmbientNodes.push(osc, pan);
    });
  }

  private triggerNoiseBurst(
    startTime: number,
    duration: number,
    hpFreq: number,
    amp: number,
    panVal: number
  ): void {
    if (!this.ctx || !this.inputNode) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(hpFreq, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(amp, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    const pan = this.ctx.createStereoPanner();
    pan.pan.setValueAtTime(panVal, startTime);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(pan);
    pan.connect(this.inputNode);

    noise.start(startTime);
    noise.stop(startTime + duration);
  }

  public readFrame(): RawAudioFrame {
    if (!this.ctx || !this.leftAnalyser || !this.rightAnalyser || !this.masterAnalyser) {
      return {
        leftTime: this.leftTimeBuf,
        rightTime: this.rightTimeBuf,
        freqData: this.freqBuf,
        sampleRate: 48000,
        fftSize: 2048,
        isActive: false,
      };
    }

    this.leftAnalyser.getFloatTimeDomainData(this.leftTimeBuf);
    this.rightAnalyser.getFloatTimeDomainData(this.rightTimeBuf);
    this.masterAnalyser.getByteFrequencyData(this.freqBuf);

    const isActive =
      (this.activeSource === 'demo' && this.demoRunning) ||
      (this.activeSource === 'tab' && !!this.activeStream) ||
      (this.activeSource === 'mic' && !!this.activeStream) ||
      (this.activeSource === 'file' && !!this.audioEl && !this.audioEl.paused);

    return {
      leftTime: this.leftTimeBuf,
      rightTime: this.rightTimeBuf,
      freqData: this.freqBuf,
      sampleRate: this.ctx.sampleRate,
      fftSize: this.masterAnalyser.fftSize,
      isActive,
    };
  }

  public dispose(): void {
    this.stopAllSources();
    if (this.fileObjectUrl) {
      URL.revokeObjectURL(this.fileObjectUrl);
      this.fileObjectUrl = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

<div align="center">

<img src="public/assets/aistudio/markup_291925_06e8d497.jpg" alt="DizzleMeters logo" width="120">

# DizzleMeters

**Turn your MIDI grid into a real-time audio visualiser.**

Browser audio • Stereo metering • Spectrum analysis • Launchpad LED control

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Web Audio](https://img.shields.io/badge/Web_Audio-API-F59E0B)
![Web MIDI](https://img.shields.io/badge/Web_MIDI-API-10B981)

[Getting started](#getting-started) · [Display modes](#display-modes) · [Hardware setup](#hardware-setup) · [Architecture](#architecture)

</div>

## Overview

DizzleMeters is a browser-based audio metering and visualisation console built around the 8 × 8 MIDI pad grid. It turns a Novation Launchpad into a reactive LED display for music, DJ mixes, microphone signals and locally played audio.

Unlike a conventional software-only meter, DizzleMeters renders each visualisation on an interactive virtual Launchpad and can send the same LED frame to physical hardware over USB MIDI. A controller is optional: the virtual grid, spectrum trace, waveform, calibration controls and built-in test synthesiser work independently of MIDI hardware.

Designed for DJs, producers, audio enthusiasts and anyone looking to give an existing grid controller a new purpose, DizzleMeters processes audio directly in the browser.

![DizzleMeters studio console running the built-in demo](docs/screenshots/dual-split.png)

*The studio console combines audio routing, stereo telemetry, an interactive 64-pad surface, calibration and a hardware/preset panel. Screenshots were captured from the running application in virtual mode with its built-in synthesiser; no physical controller was connected.*

## Features

| Area | Capabilities |
| --- | --- |
| Audio sources | Shared browser tab, microphone or line-in, local audio file, built-in synthesiser |
| Metering | Stereo RMS levels, peak hold, crest factor, dominant frequency and clipping indication |
| Visualisation | Six grid modes, 64-point spectrum and waveform trace |
| Hardware | Web MIDI input and output, model detection, RGB SysEx and legacy velocity-based LEDs |
| Calibration | Input gain trim, noise floor, attack/release response, peak hold, direction and colour palettes |
| LED control | Brightness, gamma, 15/30/60 FPS output, diagnostic sweep and grid clear |
| Presets | Five built-in scenes plus custom presets saved in browser local storage |
| Interaction | Virtual pads and mapped physical buttons control modes, palettes and synth feedback |

## Display modes

| Mode | What it does |
| --- | --- |
| **Dual Split** | Combines left/right VU bars and a six-band real-time analyser on one grid. |
| **8-Band RTA** | Displays energy in eight frequency bands, from low bass to high frequencies. |
| **Stereo VU** | Splits the display between left and right amplitude meters. |
| **Waterfall** | Scrolls recent frequency-band activity through the grid. |
| **Beat Matrix** | Produces a radial visualisation driven by frequency energy and bass transients. |
| **Oscilloscope** | Draws a time-domain waveform with a fading trail. |

| Spectrum analyser | Waterfall |
| --- | --- |
| ![Eight-band RTA visualisation](docs/screenshots/rta.png) | ![Time-frequency waterfall visualisation](docs/screenshots/waterfall.png) |

The five LED palettes are Broadcast, Studio Ice, Tungsten, Phosphor and Sunset. Meter movement can be tuned with Broadcast PPM, Analog VU, Snappy LED and Smooth Decay response presets. These are visual response styles, not a claim of compliance with a certified broadcast metering standard.

## Getting started

### Prerequisites

- A recent Node.js release supported by Vite 8 (Node.js 20.19+ within the 20.x line, or 22.12+).
- npm.
- A desktop Chromium-based browser such as Google Chrome or Microsoft Edge for the broadest audio capture and hardware MIDI support.
- Optionally, a USB-connected Launchpad or compatible grid controller.

### Install

```bash
git clone https://github.com/dizzledazzle/Grid-meter-.git
cd Grid-meter-
npm install --legacy-peer-deps
npm run dev
```

Open **http://localhost:3000** in your browser.

The current package manifest can produce an npm peer-dependency conflict between Vite and esbuild. The installation command above uses npm's legacy peer-resolution mode as a temporary workaround.

Click **Start Built-In Groove Demo** to test the visualiser without a microphone, MIDI controller or music file.

No Docker container, database or external AI API key is required for the audio and MIDI features. The existing `.env.example` contains AI Studio-related placeholders, but the current visualisation code does not reference them.

### Audio inputs

| Input | How to use it |
| --- | --- |
| Browser Tab | Select **Browser Tab** or **Capture Tab Audio**, choose the tab playing audio, and tick **Share tab audio** in the browser picker. |
| Mic / Line-In | Allow microphone access and choose your available audio input device. |
| Audio File | Select a compatible local audio file. Use the playback controls to start or pause it. |
| Built-In Synth | Choose Groove, Stereo Pad, Log Sweep or L/R Pulse for testing the meter. |

Captured tab and microphone audio are not routed back through the app's speaker monitor, helping avoid echo or feedback. Demo and local-file monitoring can be muted independently of visualisation.

## Hardware setup

1. Connect your Launchpad by USB.
2. Open DizzleMeters in a supported desktop browser.
3. In **Hardware MIDI**, click **Enable Web MIDI** and grant the requested browser permissions.
4. Select the correct MIDI output port and, optionally, the input port for pad feedback.
5. Confirm the controller model. Run **LED Sweep** to check the mapping.
6. Start an audio source and select a display mode.

### Controller compatibility

| Controller profile | LED protocol |
| --- | --- |
| Launchpad X | RGB SysEx / Programmer mode |
| Launchpad Mini MK3 | RGB SysEx / Programmer mode |
| Launchpad Pro MK3 | RGB SysEx / Programmer mode |
| Launchpad MK2 | RGB SysEx (MK2-specific protocol) |
| Launchpad S / classic Launchpad Mini | Note-on velocity; red, amber and green |
| Generic 8 × 8 MIDI grid | Note-on velocity fallback, notes 36–99 |

These are controller profiles implemented in the source. Physical compatibility can vary by firmware, port selection and browser permissions. Generic output mapping does not guarantee bidirectional input support on every third-party controller.

### Pad controls

| Control | Action |
| --- | --- |
| Top buttons 1–6 | Dual Split, 8-Band RTA, Stereo VU, Waterfall, Beat Matrix, Oscilloscope |
| Top button 7 | Clear held peaks |
| Top button 8 | Run LED sweep |
| Right buttons 1–5 | Change colour palette |
| 8 × 8 pad surface | Trigger pitched synth feedback and visual ripples |

These controls are available on the virtual surface and on supported physical input mappings.

## Architecture

```mermaid
flowchart TD
    A[Shared browser tab] --> E[AudioEngine]
    B[Microphone / line-in] --> E
    C[Local audio file] --> E
    D[Built-in synth] --> E
    E --> F[Web Audio analysers and stereo samples]
    F --> G[MeterProcessor]
    H[Meter settings and presets] --> G
    G --> I[64-pad RGB frame]
    G --> J[Spectrum, waveform and telemetry]
    I --> K[Virtual Launchpad]
    I --> L[MidiEngine]
    L --> M[USB MIDI controller LEDs]
    M -. Pad and button input .-> N[App control callbacks]
    K -. Pad and button input .-> N
    N --> H
    N --> E
    J --> O[Canvas trace and telemetry strip]
```

- **AudioEngine** creates a Web Audio graph with separate stereo analysers and a master FFT analyser (2,048-point FFT). It handles capture, local audio playback and demo generation.
- **MeterProcessor** computes RMS and peak information, frequency bands, smoothed levels, beat energy and per-pad colours. It applies calibration, palettes, peak holds and brightness/gamma adjustments.
- **MidiEngine** translates RGB frames into controller-specific MIDI messages. It caches previous pad colours and limits output frequency to avoid unnecessary MIDI traffic.
- **App** connects the engines to the React interface using a requestAnimationFrame loop and throttled numeric telemetry updates.

Audio stays in the browser analysis graph. The application does not need to upload audio to a server for metering.

### Project structure

```text
Grid-meter-/
├── public/
│   ├── assets/aistudio/       # Branding artwork
│   └── dizzlemeters-source.zip
├── src/
│   ├── audio/
│   │   └── AudioEngine.ts    # Audio input and Web Audio graph
│   ├── engine/
│   │   └── MeterProcessor.ts # DSP, telemetry and grid rendering
│   ├── midi/
│   │   └── MidiEngine.ts     # Hardware mapping and MIDI output
│   ├── components/
│   │   ├── CompatibilityGuideModal.tsx
│   │   ├── HardwareMidiPanel.tsx
│   │   ├── LaunchpadSurface.tsx
│   │   ├── SourceControls.tsx
│   │   ├── SpectrumTraceCanvas.tsx
│   │   └── TelemetryStrip.tsx
│   ├── types/
│   │   └── meter.ts
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## Development and deployment

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server on port 3000. |
| `npm run build` | Produce the production bundle in `dist/`. |
| `npm run preview` | Preview the production build locally. |
| `npm run lint` | Run the TypeScript type check. |

For a self-hosted website, serve the contents of `dist/` through a static web server such as Nginx or OpenResty. Use HTTPS outside localhost: protected browser features such as microphone capture and Web MIDI require a secure context. A plain HTTP LAN address is not equivalent to localhost.

The existing configuration uses root-relative asset paths, so deploy at the root of a domain or configure the Vite base and asset paths before deploying to a subdirectory. The repository does not currently include a Dockerfile, native desktop installer or automated test suite. The production build and TypeScript check were verified when preparing this README.

## Troubleshooting

| Problem | Try this |
| --- | --- |
| Tab capture shows no audio | Choose a browser tab with active audio and enable **Share tab audio** in the picker. |
| Microphone is unavailable | Check browser permission, OS input settings and HTTPS/localhost. |
| MIDI is unavailable | Try a desktop Chromium browser, verify the USB connection and grant Web MIDI access. |
| Controller lights are wrong | Select the correct hardware profile and port; run LED Sweep. RGB profiles require SysEx permission for full colour output. |
| MIDI animation stutters | Reduce the hardware output rate to 30 or 15 FPS; background tabs may also be throttled by the browser. |
| Meter barely responds | Check source levels, raise input gain trim or adjust the noise floor. |
| Custom preset is missing | Presets are kept in local browser storage, so they are specific to that browser profile and origin. |

## Contributing

Bug reports, controller compatibility feedback and suggestions for new visualisations are welcome via [GitHub Issues](https://github.com/dizzledazzle/Grid-meter-/issues). For hardware reports, include your controller model, browser, operating system, selected MIDI port and the steps needed to reproduce the issue.

## Licence

A licence has not yet been specified in the repository. Contact the repository owner before redistributing or relicensing the code.

---

<div align="center">

**DizzleMeters** — Developed by [DizzleDazzle](https://github.com/dizzledazzle). 🎯

</div>

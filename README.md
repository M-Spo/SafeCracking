# SafeCracking — Harmonic Lock CRO Demo

A single-screen cathode-ray oscilloscope (CRO) puzzle interface designed as part of a competition safe mechanism.

## Overview

- **Target Wave (Green)**: A just-intonation major triad (`4 : 5 : 6` frequency ratio — `400 Hz`, `500 Hz`, `600 Hz` at `0.80 V`).
- **Composite Wave (Pink)**: The real-time sum of three user-controlled sine waves (`WAVE 1`, `WAVE 2`, `WAVE 3`) at a fixed `0.80 V` amplitude.
- **Controls**: Three detented `FREQ` rotary dials (`100–900 Hz` in `50 Hz` steps) — drag vertically, scroll, or use arrow keys to tune.
- **Audio Preview**: Optional Web Audio API synthesizer (`AUDIO: ON/OFF`) to hear the triad lock into consonance.
- **Unlock Condition**: Matching the composite waveform to the target triad (`≥ 98.5%` RMS sync) switches the status badge to `UNLOCKED // TRIAD MATCHED`.

## Running Locally

Open `index.html` directly in a browser, or serve the folder with any static HTTP server:

```bash
python3 -m http.server 8123
```

Then visit `http://localhost:8123`.

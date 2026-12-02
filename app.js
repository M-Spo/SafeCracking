(() => {
  'use strict';

  // --- Configuration ---
  const TIME_WINDOW_SEC = 0.01; // 10 ms total (10 divs * 1.0 ms/div)
  const VERT_MAX_VOLTS = 4.0;   // +/- 4.0 V (8 divs * 1.0 V/div)
  const GRID_COLS = 10;
  const GRID_ROWS = 8;

  const FIXED_AMP = 0.80;

  // Target: Simple Just-Intonation Major Triad (4 : 5 : 6 ratio)
  const TARGET_WAVES = [
    { amp: FIXED_AMP, freq: 400 },
    { amp: FIXED_AMP, freq: 500 },
    { amp: FIXED_AMP, freq: 600 },
  ];

  const INITIAL_USER_WAVES = [
    { amp: FIXED_AMP, freq: 200 },
    { amp: FIXED_AMP, freq: 300 },
    { amp: FIXED_AMP, freq: 700 },
  ];

  const PARAM_CONFIG = {
    freq: { min: 100, max: 900, step: 50, unit: 'Hz', decimals: 0 },
  };

  // --- State ---
  let userWaves = INITIAL_USER_WAVES.map((w) => ({ ...w }));
  let audioEnabled = false;
  let audioCtx = null;
  let oscillators = [];
  let gainNodes = [];
  let masterGain = null;

  // --- DOM Elements ---
  const canvas = document.getElementById('croCanvas');
  const ctx = canvas.getContext('2d');
  const matchReadout = document.getElementById('matchReadout');
  const lockBadge = document.getElementById('lockBadge');
  const audioToggle = document.getElementById('audioToggle');
  const resetBtn = document.getElementById('resetBtn');
  const dials = Array.from(document.querySelectorAll('.dial'));

  // --- Canvas Sizing ---
  let width = 0;
  let height = 0;
  let dpr = 1;

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, Math.floor(rect.width));
    height = Math.max(1, Math.floor(rect.height));
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    render();
  }

  window.addEventListener('resize', resizeCanvas);

  // --- Wave Math ---
  function evaluateWaves(waves, t) {
    let sum = 0;
    for (let i = 0; i < waves.length; i++) {
      sum += waves[i].amp * Math.sin(2 * Math.PI * waves[i].freq * t);
    }
    return sum;
  }

  function computeSyncPercent() {
    const samples = 400;
    let sqErr = 0;
    let sqTarget = 0;

    for (let i = 0; i < samples; i++) {
      const t = (i / (samples - 1)) * TIME_WINDOW_SEC;
      const targetVal = evaluateWaves(TARGET_WAVES, t);
      const userVal = evaluateWaves(userWaves, t);
      const diff = userVal - targetVal;
      sqErr += diff * diff;
      sqTarget += targetVal * targetVal;
    }

    const rmsErr = Math.sqrt(sqErr / samples);
    const rmsTarget = Math.sqrt(sqTarget / samples) || 1;
    const rawSync = Math.max(0, 1 - rmsErr / rmsTarget) * 100;
    return Math.min(100, rawSync);
  }

  // --- CRO Rendering ---
  function drawGraticule() {
    const stepX = width / GRID_COLS;
    const stepY = height / GRID_ROWS;
    const midX = width / 2;
    const midY = height / 2;

    // Subtle phosphor background glow
    const bgGrad = ctx.createRadialGradient(midX, midY, 10, midX, midY, Math.max(width, height) * 0.7);
    bgGrad.addColorStop(0, '#091810');
    bgGrad.addColorStop(1, '#040a07');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Major grid lines
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(45, 255, 114, 0.11)';
    ctx.beginPath();
    for (let c = 1; c < GRID_COLS; c++) {
      const x = Math.round(c * stepX) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let r = 1; r < GRID_ROWS; r++) {
      const y = Math.round(r * stepY) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    // Center axes
    ctx.strokeStyle = 'rgba(45, 255, 114, 0.26)';
    ctx.beginPath();
    ctx.moveTo(0, Math.round(midY) + 0.5);
    ctx.lineTo(width, Math.round(midY) + 0.5);
    ctx.moveTo(Math.round(midX) + 0.5, 0);
    ctx.lineTo(Math.round(midX) + 0.5, height);
    ctx.stroke();

    // Subdivision tick marks along center axes (5 ticks per division)
    ctx.strokeStyle = 'rgba(45, 255, 114, 0.28)';
    ctx.beginPath();
    const subX = stepX / 5;
    for (let i = 0; i <= GRID_COLS * 5; i++) {
      const x = Math.round(i * subX) + 0.5;
      ctx.moveTo(x, midY - 3);
      ctx.lineTo(x, midY + 3);
    }
    const subY = stepY / 5;
    for (let j = 0; j <= GRID_ROWS * 5; j++) {
      const y = Math.round(j * subY) + 0.5;
      ctx.moveTo(midX - 3, y);
      ctx.lineTo(midX + 3, y);
    }
    ctx.stroke();
  }

  function drawTrace(waves, color, glowColor, lineWidth, alpha) {
    const points = Math.max(400, width);
    const midY = height / 2;
    const scaleY = (height / 2) / VERT_MAX_VOLTS;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 10;

    ctx.beginPath();
    for (let px = 0; px <= points; px++) {
      const frac = px / points;
      const x = frac * width;
      const t = frac * TIME_WINDOW_SEC;
      const v = evaluateWaves(waves, t);
      const y = midY - v * scaleY;
      if (px === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  function updateStatus() {
    const sync = computeSyncPercent();
    matchReadout.textContent = `SYNC: ${sync.toFixed(1)}%`;

    const isUnlocked = sync >= 98.5;
    if (isUnlocked) {
      lockBadge.textContent = 'UNLOCKED // TRIAD MATCHED';
      lockBadge.classList.add('unlocked');
    } else {
      lockBadge.textContent = 'LOCKED // SEALED';
      lockBadge.classList.remove('unlocked');
    }
  }

  function render() {
    if (!width || !height) return;
    drawGraticule();

    // Background target triad wave in green
    drawTrace(TARGET_WAVES, '#2dff72', 'rgba(45, 255, 114, 0.7)', 2.2, 0.72);

    // Foreground user composite wave in pink
    drawTrace(userWaves, '#ff47a3', 'rgba(255, 71, 163, 0.85)', 2.6, 0.96);

    updateStatus();
  }

  // --- Dial UI & Interaction ---
  function valueToAngle(value, cfg) {
    const norm = (value - cfg.min) / (cfg.max - cfg.min);
    return -135 + norm * 270;
  }

  function clampAndStep(value, cfg) {
    const clamped = Math.min(cfg.max, Math.max(cfg.min, value));
    const stepped = Math.round((clamped - cfg.min) / cfg.step) * cfg.step + cfg.min;
    return Number(stepped.toFixed(4));
  }

  function syncDialUI(dial) {
    const waveIdx = Number(dial.dataset.wave);
    const param = dial.dataset.param;
    const cfg = PARAM_CONFIG[param];
    const val = userWaves[waveIdx][param];

    const angle = valueToAngle(val, cfg);
    dial.style.setProperty('--angle', `${angle.toFixed(1)}deg`);
    dial.setAttribute('aria-valuenow', String(val));

    const valEl = document.getElementById(`val-${param}-${waveIdx}`);
    if (valEl) {
      valEl.textContent = `${val.toFixed(cfg.decimals)} ${cfg.unit}`;
    }
  }

  function setWaveParam(waveIdx, param, nextValue) {
    const cfg = PARAM_CONFIG[param];
    const cleanVal = clampAndStep(nextValue, cfg);
    if (userWaves[waveIdx][param] === cleanVal) return;

    userWaves[waveIdx][param] = cleanVal;
    const dial = document.getElementById(`dial-${param}-${waveIdx}`);
    if (dial) syncDialUI(dial);

    updateAudioParams();
    render();
  }

  function attachDialEvents(dial) {
    const waveIdx = Number(dial.dataset.wave);
    const param = dial.dataset.param;
    const cfg = PARAM_CONFIG[param];

    let dragging = false;
    let startY = 0;
    let startVal = 0;

    dial.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dragging = true;
      startY = e.clientY;
      startVal = userWaves[waveIdx][param];
      dial.classList.add('active');
      dial.setPointerCapture(e.pointerId);
      dial.focus();
    });

    dial.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dy = startY - e.clientY; // drag up increases
      const sensitivity = 240; // pixels for full sweep
      const delta = (dy / sensitivity) * (cfg.max - cfg.min);
      setWaveParam(waveIdx, param, startVal + delta);
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      dial.classList.remove('active');
      if (dial.hasPointerCapture(e.pointerId)) {
        dial.releasePointerCapture(e.pointerId);
      }
    };

    dial.addEventListener('pointerup', endDrag);
    dial.addEventListener('pointercancel', endDrag);

    // Fine scroll wheel adjustment
    dial.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const dir = e.deltaY < 0 ? 1 : -1;
        setWaveParam(waveIdx, param, userWaves[waveIdx][param] + dir * cfg.step);
      },
      { passive: false }
    );

    // Keyboard accessibility
    dial.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
        e.preventDefault();
        setWaveParam(waveIdx, param, userWaves[waveIdx][param] + cfg.step);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
        e.preventDefault();
        setWaveParam(waveIdx, param, userWaves[waveIdx][param] - cfg.step);
      }
    });
  }

  // --- Optional Web Audio API Triad Synthesizer ---
  function initAudio() {
    if (audioCtx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    audioCtx = new AudioCtx();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(audioCtx.destination);

    for (let i = 0; i < 3; i++) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = userWaves[i].freq;
      gain.gain.value = userWaves[i].amp * 0.08;
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start();
      oscillators.push(osc);
      gainNodes.push(gain);
    }
  }

  function updateAudioParams() {
    if (!audioCtx || !audioEnabled) return;
    const now = audioCtx.currentTime;
    for (let i = 0; i < 3; i++) {
      oscillators[i].frequency.setTargetAtTime(userWaves[i].freq, now, 0.015);
      gainNodes[i].gain.setTargetAtTime(userWaves[i].amp * 0.08, now, 0.015);
    }
  }

  audioToggle.addEventListener('click', async () => {
    audioEnabled = !audioEnabled;
    audioToggle.setAttribute('aria-pressed', String(audioEnabled));
    audioToggle.textContent = audioEnabled ? 'AUDIO: ON' : 'AUDIO: OFF';

    if (audioEnabled) {
      initAudio();
      if (audioCtx && audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }
      if (masterGain && audioCtx) {
        updateAudioParams();
        masterGain.gain.setTargetAtTime(1, audioCtx.currentTime, 0.03);
      }
    } else if (masterGain && audioCtx) {
      masterGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.03);
    }
  });

  // --- Reset ---
  resetBtn.addEventListener('click', () => {
    userWaves = INITIAL_USER_WAVES.map((w) => ({ ...w }));
    dials.forEach(syncDialUI);
    updateAudioParams();
    render();
  });

  // --- Init ---
  dials.forEach((dial) => {
    syncDialUI(dial);
    attachDialEvents(dial);
  });

  resizeCanvas();
})();

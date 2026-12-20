let audioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(ctx, freq, startOffset, duration, gainPeak = 0.08, type = 'sine') {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime + startOffset;
  const end = start + duration;

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(end + 0.02);
}

function playSweep(ctx, startFreq, endFreq, startOffset, duration, gainPeak = 0.06, type = 'sine') {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime + startOffset;
  const end = start + duration;

  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), end);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(end + 0.02);
}

export function playSound(type, enabled = true) {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (type === 'click') {
      playTone(ctx, 560, 0, 0.05, 0.04, 'triangle');
    } else if (type === 'correct') {
      playTone(ctx, 523.25, 0, 0.09, 0.07, 'sine');
      playTone(ctx, 659.25, 0.08, 0.14, 0.08, 'sine');
    } else if (type === 'wrong') {
      playTone(ctx, 260, 0, 0.11, 0.07, 'triangle');
      playTone(ctx, 210, 0.1, 0.16, 0.07, 'triangle');
    } else if (type === 'victory' || type === 'stageComplete') {
      playTone(ctx, 523.25, 0, 0.1, 0.07, 'sine');
      playTone(ctx, 659.25, 0.09, 0.1, 0.07, 'sine');
      playTone(ctx, 783.99, 0.18, 0.12, 0.08, 'sine');
      playTone(ctx, 1046.5, 0.29, 0.24, 0.09, 'sine');
    } else if (type === 'paChime') {
      // Classic warm two-tone airport PA chime
      playTone(ctx, 659.25, 0, 0.34, 0.06, 'sine');
      playTone(ctx, 1318.5, 0, 0.22, 0.018, 'sine');
      playTone(ctx, 523.25, 0.22, 0.48, 0.065, 'sine');
      playTone(ctx, 1046.5, 0.22, 0.28, 0.018, 'sine');
    } else if (type === 'kioskBeep') {
      playTone(ctx, 880, 0, 0.065, 0.045, 'triangle');
      playTone(ctx, 1174.66, 0.08, 0.09, 0.045, 'sine');
    } else if (type === 'bellDing') {
      // Bright brass desk / cafe service bell
      playTone(ctx, 1567.98, 0, 0.55, 0.055, 'sine');
      playTone(ctx, 3135.96, 0, 0.28, 0.02, 'sine');
      playTone(ctx, 2349.32, 0, 0.32, 0.015, 'triangle');
    } else if (type === 'gateOpen') {
      playSweep(ctx, 330, 660, 0, 0.24, 0.045, 'sine');
      playTone(ctx, 783.99, 0.18, 0.22, 0.045, 'sine');
    } else if (type === 'jump') {
      playSweep(ctx, 210, 460, 0, 0.14, 0.035, 'sine');
    }
  } catch {
    // Audio playback is optional; ignore browser restrictions
  }
}

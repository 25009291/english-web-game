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
    } else if (type === 'victory') {
      playTone(ctx, 523.25, 0, 0.1, 0.07, 'sine');
      playTone(ctx, 659.25, 0.09, 0.1, 0.07, 'sine');
      playTone(ctx, 783.99, 0.18, 0.12, 0.08, 'sine');
      playTone(ctx, 1046.5, 0.29, 0.24, 0.09, 'sine');
    }
  } catch {
    // Audio playback is optional; ignore browser restrictions
  }
}

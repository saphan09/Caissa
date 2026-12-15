// Synthesised board sounds (WebAudio, no external files)
import { settings } from './store.js';

let ctx;
function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function knock(freq, dur, gain, type = 'triangle', delay = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 1800;
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq * 0.55, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export function playSound(kind) {
  if (!settings.get().sound) return;
  try {
    switch (kind) {
      case 'capture': knock(260, 0.09, 0.35); knock(180, 0.12, 0.3, 'square', 0.03); break;
      case 'check': knock(520, 0.08, 0.25); knock(700, 0.12, 0.2, 'sine', 0.07); break;
      case 'castle': knock(300, 0.07, 0.3); knock(300, 0.07, 0.3, 'triangle', 0.09); break;
      case 'success': knock(660, 0.12, 0.2, 'sine'); knock(880, 0.18, 0.2, 'sine', 0.1); break;
      case 'error': knock(200, 0.2, 0.25, 'sawtooth'); break;
      case 'end': knock(440, 0.2, 0.2, 'sine'); knock(330, 0.3, 0.2, 'sine', 0.15); break;
      default: knock(340, 0.07, 0.3);
    }
  } catch { /* ignore audio errors */ }
}

export function soundForMove(m) {
  if (!m) return;
  if (m.san?.includes('+') || m.san?.includes('#')) playSound('check');
  else if (m.captured) playSound('capture');
  else if (m.san?.startsWith('O-O')) playSound('castle');
  else playSound('move');
}

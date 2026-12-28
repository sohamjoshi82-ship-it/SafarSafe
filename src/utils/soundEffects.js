/**
 * Lightweight Web Audio synthesizer for RFID/biometric scan feedback
 * and safety alert chimes. Requires zero external audio files.
 */

let sharedCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playTone(ctx, { freq, startOffset = 0, duration = 0.14, gain = 0.08, type = 'sine' }) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  vol.gain.setValueAtTime(0.0001, now);
  vol.gain.exponentialRampToValueAtTime(gain, now + 0.015);
  vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(vol);
  vol.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playScanTapSound(enabled = true) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, { freq: 520, startOffset: 0, duration: 0.08, gain: 0.06, type: 'triangle' });
}

export function playScanSuccessSound(enabled = true) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, { freq: 784, startOffset: 0, duration: 0.12, gain: 0.09, type: 'sine' });
  playTone(ctx, { freq: 1046.5, startOffset: 0.11, duration: 0.22, gain: 0.1, type: 'sine' });
}

export function playScanRetrySound(enabled = true) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, { freq: 340, startOffset: 0, duration: 0.14, gain: 0.07, type: 'triangle' });
  playTone(ctx, { freq: 270, startOffset: 0.14, duration: 0.18, gain: 0.07, type: 'triangle' });
}

export function playAlertSound(alertType, enabled = true) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (alertType === 'sickness') {
    playTone(ctx, { freq: 587.3, startOffset: 0, duration: 0.18, gain: 0.08, type: 'sine' });
    playTone(ctx, { freq: 440, startOffset: 0.2, duration: 0.28, gain: 0.08, type: 'sine' });
    return;
  }

  // Urgent dual-pulse tone for SOS or Accident
  playTone(ctx, { freq: 880, startOffset: 0, duration: 0.15, gain: 0.09, type: 'sawtooth' });
  playTone(ctx, { freq: 660, startOffset: 0.17, duration: 0.15, gain: 0.09, type: 'sawtooth' });
  playTone(ctx, { freq: 880, startOffset: 0.34, duration: 0.18, gain: 0.09, type: 'sawtooth' });
}

export function playResolvedSound(enabled = true) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, { freq: 523.25, startOffset: 0, duration: 0.16, gain: 0.06, type: 'sine' });
  playTone(ctx, { freq: 659.25, startOffset: 0.09, duration: 0.18, gain: 0.06, type: 'sine' });
  playTone(ctx, { freq: 783.99, startOffset: 0.18, duration: 0.26, gain: 0.07, type: 'sine' });
}

let activeSiren = null;

function scheduleSirenSweep(ctx, osc, startTime) {
  const cycleSec = 1.25;
  osc.frequency.cancelScheduledValues(startTime);
  osc.frequency.setValueAtTime(640, startTime);
  osc.frequency.linearRampToValueAtTime(1180, startTime + cycleSec * 0.5);
  osc.frequency.linearRampToValueAtTime(640, startTime + cycleSec);
}

export function startAccidentSiren(enabled = true) {
  if (!enabled) {
    stopAccidentSiren();
    return false;
  }
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (activeSiren) return true;

  try {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, ctx.currentTime);
    filter.Q.setValueAtTime(2.5, ctx.currentTime);

    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.09, ctx.currentTime + 0.08);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    scheduleSirenSweep(ctx, osc, ctx.currentTime);
    osc.start(ctx.currentTime);

    const intervalId = window.setInterval(() => {
      if (!activeSiren) return;
      scheduleSirenSweep(ctx, osc, ctx.currentTime);
    }, 1250);

    activeSiren = { ctx, osc, gain, intervalId };
    return true;
  } catch {
    activeSiren = null;
    return false;
  }
}

export function stopAccidentSiren() {
  if (!activeSiren) return;
  const { ctx, osc, gain, intervalId } = activeSiren;
  activeSiren = null;
  window.clearInterval(intervalId);
  try {
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.stop(now + 0.1);
  } catch {
    // Ignore already-stopped oscillator errors
  }
}

export function isAccidentSirenActive() {
  return Boolean(activeSiren);
}

export function buildScanAnnouncementText(studentName, action = 'boarded') {
  const safeName = (studentName || 'Student').trim();
  return action === 'alighted' ? `${safeName} exited the bus.` : `${safeName} entered the bus.`;
}

function pickPreferredVoice(synth) {
  try {
    const voices = synth.getVoices ? synth.getVoices() : [];
    if (!voices || voices.length === 0) return null;
    return (
      voices.find((v) => /^en-IN/i.test(v.lang)) ||
      voices.find((v) => /^en-(GB|US)/i.test(v.lang)) ||
      voices.find((v) => /^en/i.test(v.lang)) ||
      null
    );
  } catch {
    return null;
  }
}

export function stopAnnouncement() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speech synthesis cancel errors
  }
}

export function announceStudentScan({ studentName, action = 'boarded', enabled = true } = {}) {
  const message = buildScanAnnouncementText(studentName, action);
  if (!enabled || typeof window === 'undefined' || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance === 'undefined') {
    return message;
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new window.SpeechSynthesisUtterance(message);
    utterance.lang = 'en-IN';
    utterance.rate = 0.98;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    const voice = pickPreferredVoice(synth);
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang || 'en-IN';
    }

    synth.speak(utterance);
  } catch {
    // Ignore browsers blocking autoplay speech synthesis
  }

  return message;
}



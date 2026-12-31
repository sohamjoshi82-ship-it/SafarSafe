/**
 * Lightweight Web Audio synthesizer for RFID/biometric scan feedback
 * and safety alert chimes. Requires zero external audio files.
 */

import { buildAlertAnnouncementText } from './transportLogic.js';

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

export function announceSafetyAlert({ type, routeCode, studentName, locationLabel, enabled = true } = {}) {
  const message = buildAlertAnnouncementText({ type, routeCode, studentName, locationLabel });
  if (!enabled || typeof window === 'undefined' || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance === 'undefined') {
    return message;
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new window.SpeechSynthesisUtterance(message);
    utterance.lang = 'en-IN';
    utterance.rate = type === 'accident' || type === 'sos' ? 0.96 : 0.98;
    utterance.pitch = type === 'accident' || type === 'sos' ? 1.05 : 1.0;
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

/* ---------- Procedural Intro Music (Zero External Audio) ---------- */

let activeIntroMusic = null;

// Warm, hopeful Cmaj9 → Am9 → Fmaj9 → G6sus4 chord progression (Hz)
const INTRO_CHORDS = [
  { bass: 130.81, pad: [261.63, 329.63, 392.0, 493.88, 587.33], arp: [523.25, 659.25, 783.99, 987.77, 783.99, 659.25] },
  { bass: 110.0, pad: [220.0, 261.63, 329.63, 392.0, 493.88], arp: [440.0, 523.25, 659.25, 783.99, 659.25, 523.25] },
  { bass: 87.31, pad: [174.61, 220.0, 261.63, 329.63, 392.0], arp: [349.23, 440.0, 523.25, 659.25, 523.25, 440.0] },
  { bass: 98.0, pad: [196.0, 261.63, 293.66, 392.0, 440.0], arp: [392.0, 493.88, 587.33, 783.99, 659.25, 587.33] },
];

function scheduleIntroBar(ctx, masterGain, barIndex) {
  const chord = INTRO_CHORDS[barIndex % INTRO_CHORDS.length];
  const now = ctx.currentTime;
  const barDur = 3.2;

  // Soft warm pad chord through lowpass
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.frequency.setValueAtTime(900, now);
  padFilter.frequency.linearRampToValueAtTime(1450, now + barDur * 0.5);
  padFilter.frequency.linearRampToValueAtTime(850, now + barDur);
  padFilter.connect(masterGain);

  chord.pad.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = i % 2 === 0 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.detune.setValueAtTime((i - 2) * 3.5, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.022, now + 0.55);
    g.gain.setValueAtTime(0.02, now + barDur - 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, now + barDur + 0.15);

    osc.connect(g);
    g.connect(padFilter);
    osc.start(now);
    osc.stop(now + barDur + 0.25);
  });

  // Gentle bass pulse
  const bassOsc = ctx.createOscillator();
  const bassGain = ctx.createGain();
  bassOsc.type = 'sine';
  bassOsc.frequency.setValueAtTime(chord.bass, now);
  bassGain.gain.setValueAtTime(0.0001, now);
  bassGain.gain.linearRampToValueAtTime(0.065, now + 0.08);
  bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
  bassOsc.connect(bassGain);
  bassGain.connect(masterGain);
  bassOsc.start(now);
  bassOsc.stop(now + 1.5);

  // Subtle crystalline arpeggio
  const step = barDur / chord.arp.length;
  chord.arp.forEach((freq, idx) => {
    const t = now + idx * step;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.028, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);

    osc.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.7);
  });
}

export function startIntroMusic(enabled = true) {
  if (!enabled) {
    stopIntroMusic();
    return false;
  }
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state !== 'running') {
    return false;
  }
  if (activeIntroMusic) {
    return true;
  }

  try {
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(0.85, ctx.currentTime + 0.45);
    masterGain.connect(ctx.destination);

    let bar = 0;
    scheduleIntroBar(ctx, masterGain, bar++);
    const intervalId = window.setInterval(() => {
      if (!activeIntroMusic || ctx.state !== 'running') return;
      scheduleIntroBar(ctx, masterGain, bar++);
    }, 3200);

    activeIntroMusic = { ctx, masterGain, intervalId };
    return true;
  } catch {
    activeIntroMusic = null;
    return false;
  }
}

export function stopIntroMusic() {
  if (!activeIntroMusic) return;
  const { ctx, masterGain, intervalId } = activeIntroMusic;
  activeIntroMusic = null;
  window.clearInterval(intervalId);
  try {
    const now = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(Math.max(masterGain.gain.value, 0.0001), now);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    window.setTimeout(() => {
      try {
        masterGain.disconnect();
      } catch {
        // Ignore already disconnected node
      }
    }, 420);
  } catch {
    // Ignore fade-out cleanup errors
  }
}

export function isIntroMusicActive() {
  return Boolean(activeIntroMusic);
}

export function playLaunchChime(enabled = true) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, { freq: 523.25, startOffset: 0, duration: 0.16, gain: 0.07, type: 'sine' });
  playTone(ctx, { freq: 659.25, startOffset: 0.07, duration: 0.2, gain: 0.07, type: 'sine' });
  playTone(ctx, { freq: 783.99, startOffset: 0.14, duration: 0.26, gain: 0.08, type: 'triangle' });
  playTone(ctx, { freq: 1046.5, startOffset: 0.22, duration: 0.42, gain: 0.09, type: 'sine' });
}

export function playForumChime(forumRole, enabled = true) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const notesByRole = {
    parents: [523.25, 659.25, 783.99],
    schools: [440.0, 554.37, 659.25],
    drivers: [493.88, 659.25, 880.0],
  };
  const notes = notesByRole[forumRole] ?? notesByRole.parents;
  notes.forEach((freq, idx) => {
    playTone(ctx, { freq, startOffset: idx * 0.07, duration: 0.18, gain: 0.05, type: 'sine' });
  });
}

export function playPushNotificationChime(stage = 'approaching', enabled = true) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (stage === 'delayed') {
    playTone(ctx, { freq: 523.25, startOffset: 0, duration: 0.14, gain: 0.07, type: 'triangle' });
    playTone(ctx, { freq: 392.0, startOffset: 0.16, duration: 0.22, gain: 0.07, type: 'triangle' });
    return;
  }

  if (stage === 'arrived') {
    playTone(ctx, { freq: 880, startOffset: 0, duration: 0.12, gain: 0.08, type: 'sine' });
    playTone(ctx, { freq: 1174.66, startOffset: 0.13, duration: 0.24, gain: 0.09, type: 'sine' });
    return;
  }

  if (stage === 'boarded') {
    playTone(ctx, { freq: 659.25, startOffset: 0, duration: 0.12, gain: 0.07, type: 'sine' });
    playTone(ctx, { freq: 987.77, startOffset: 0.11, duration: 0.24, gain: 0.08, type: 'sine' });
    return;
  }

  // Soft mobile double-ping for approaching bus arrival alert
  playTone(ctx, { freq: 740, startOffset: 0, duration: 0.1, gain: 0.06, type: 'sine' });
  playTone(ctx, { freq: 987.77, startOffset: 0.12, duration: 0.2, gain: 0.07, type: 'sine' });
}

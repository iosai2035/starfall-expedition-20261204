// Synthesized sound for the expedition: every blip and hum is made with the
// WebAudio API, so the game ships no audio files. The context is created lazily
// on the first user gesture; until then every call is a safe no-op.

export function createAudio() {
  let ctx = null;
  let hum = null;
  let humGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      ctx = new AudioContext();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function blip(frequency, seconds, type, volume) {
    if (muted) return;
    const audio = ensure();
    if (!audio) return;
    try {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type || 'sine';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(volume || 0.12, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + seconds);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start();
      osc.stop(audio.currentTime + seconds);
    } catch {
      // Sound is garnish; a failure here must never break the game.
    }
  }

  return {
    /** Call from a user gesture so the browser allows sound. */
    unlock() {
      const audio = ensure();
      if (audio && audio.state === 'suspended') audio.resume().catch(() => {});
    },
    thrust(on) {
      if (muted) {
        if (hum) humGain.gain.value = 0;
        return;
      }
      const audio = ensure();
      if (!audio) return;
      try {
        if (on && !hum) {
          hum = audio.createOscillator();
          humGain = audio.createGain();
          hum.type = 'sawtooth';
          hum.frequency.value = 52;
          humGain.gain.value = 0.0;
          hum.connect(humGain);
          humGain.connect(audio.destination);
          hum.start();
        }
        if (hum) humGain.gain.setTargetAtTime(on ? 0.05 : 0, audio.currentTime, 0.08);
      } catch {
        // Ignore audio failures.
      }
    },
    surveyDone() {
      blip(660, 0.18, 'sine', 0.14);
      setTimeout(() => blip(990, 0.28, 'sine', 0.14), 110);
    },
    /** A soft tick while a survey runs, rising in pitch as it nears completion. */
    surveyTick(progress) {
      blip(520 + progress * 420, 0.07, 'sine', 0.05);
    },
    damage() {
      blip(140, 0.22, 'square', 0.1);
    },
    win() {
      [523, 659, 784, 1047].forEach((freq, i) => setTimeout(() => blip(freq, 0.32, 'triangle', 0.13), i * 130));
    },
    lose() {
      [330, 262, 196].forEach((freq, i) => setTimeout(() => blip(freq, 0.4, 'triangle', 0.12), i * 160));
    },
    click() {
      blip(880, 0.06, 'sine', 0.08);
    },
    toggleMute() {
      muted = !muted;
      if (hum) humGain.gain.value = 0;
      return muted;
    },
    get isMuted() {
      return muted;
    },
  };
}

// Synthesised sound: every effect and the match-day music are built with WebAudio
// oscillators and filtered noise, so the game ships no audio files at all. The
// context is created on the first user gesture; until then the game is silent.
const MUSIC_NOTES = [220.0, 261.63, 329.63, 392.0, 329.63, 261.63, 196.0, 246.94];
const BASS_NOTES = [110.0, 110.0, 130.81, 98.0, 110.0, 130.81, 98.0, 123.47];

export function createAudio() {
  let ctx = null;
  let master = null;
  let musicTimer = null;
  let musicStep = 0;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  /** Call from any user gesture so the browser lets sound start. */
  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, filterFreq, when = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
    src.stop(t0 + dur);
  }

  return {
    unlock,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    /** Short thump when a foot meets the ball. */
    kick(power = 1) {
      if (!ensure()) return;
      tone(150, 0.09, 'sine', 0.5 * power, 0, 55);
      noise(0.05, 0.25 * power, 900);
    },
    /** A soft click for menu moves. */
    click() {
      if (!ensure()) return;
      tone(660, 0.06, 'triangle', 0.2);
    },
    /** Referee's whistle: one blast, or three for full time. */
    whistle(blasts = 1) {
      if (!ensure()) return;
      for (let i = 0; i < blasts; i += 1) {
        const last = i === blasts - 1 && blasts > 1;
        tone(2350, last ? 0.55 : 0.28, 'square', 0.12, i * 0.35);
        tone(2480, last ? 0.55 : 0.28, 'square', 0.08, i * 0.35);
      }
    },
    /** The crowd roars when the ball crosses the line. */
    cheer() {
      if (!ensure()) return;
      noise(1.8, 0.5, 700);
      noise(1.2, 0.35, 1400, 0.1);
      tone(523.25, 0.5, 'triangle', 0.15, 0, 0);
      tone(659.25, 0.5, 'triangle', 0.15, 0.08);
      tone(783.99, 0.7, 'triangle', 0.18, 0.16);
    },
    /** A low groan when a shot goes wide. */
    groan() {
      if (!ensure()) return;
      noise(0.7, 0.22, 350);
      tone(180, 0.4, 'sawtooth', 0.06, 0, 120);
    },
    /** Start the gentle match-day loop (bass + arpeggio, original tune). */
    startMusic() {
      if (!ensure() || musicTimer) return;
      musicTimer = window.setInterval(() => {
        if (muted || !ctx) return;
        const i = musicStep % 8;
        tone(BASS_NOTES[i], 0.22, 'sine', 0.22);
        tone(MUSIC_NOTES[i], 0.16, 'triangle', 0.1);
        if (i % 4 === 0) tone(MUSIC_NOTES[i] * 2, 0.12, 'triangle', 0.05);
        musicStep += 1;
      }, 240);
    },
    stopMusic() {
      if (musicTimer) {
        window.clearInterval(musicTimer);
        musicTimer = null;
      }
    },
  };
}

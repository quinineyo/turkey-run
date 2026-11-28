// All sound is synthesised with WebAudio: no audio files, no network. A tiny square-wave
// melody loops under play (a cheerful autumn jig in A minor), and short blips mark jumps,
// pickups, stumbles, alarms and the two endings. The context is created on the first user
// gesture, so the page stays silent until the player starts; M toggles mute.

const MELODY = [
  // [note (Hz), beats] — a bouncy little jig. 0 means a rest.
  [440, 1], [523, 1], [659, 1], [523, 1], [587, 1], [659, 1], [784, 2],
  [659, 1], [587, 1], [523, 1], [440, 1], [392, 1], [440, 2],
  [440, 1], [523, 1], [659, 1], [880, 1], [784, 1], [659, 1], [587, 2],
  [659, 1], [587, 1], [523, 1], [440, 1], [392, 1], [330, 2], [0, 1],
];
const BEAT_SECONDS = 0.16;
const MELODY_SECONDS = MELODY.reduce((sum, [, beats]) => sum + beats * BEAT_SECONDS, 0);

function noteFrequency(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function createAudio() {
  let context = null;
  let master = null;
  let musicGain = null;
  let muted = false;
  let musicTimer = 0;
  let melodyStep = 0;
  let stepTime = 0;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      musicGain = context.createGain();
      musicGain.gain.value = 0.16;
      musicGain.connect(master);
      return true;
    } catch {
      return false;
    }
  }

  /** A short oscillator blip: frequency slides from `from` to `to` over `seconds`. */
  function blip(from, to, seconds, type, volume, when = 0) {
    if (!context || muted) return;
    const start = context.currentTime + when;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  /** A short burst of filtered noise, for thuds and rustles. */
  function noise(seconds, volume, frequency) {
    if (!context || muted) return;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
  }

  function playMelodyStep(dt) {
    if (!context || muted) return;
    stepTime += dt;
    while (stepTime >= BEAT_SECONDS) {
      stepTime -= BEAT_SECONDS;
      const [frequency, beats] = MELODY[melodyStep];
      if (frequency > 0) {
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = 'triangle';
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(0.9, context.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + beats * BEAT_SECONDS * 0.95);
        osc.connect(gain);
        gain.connect(musicGain);
        osc.start();
        osc.stop(context.currentTime + beats * BEAT_SECONDS);
      }
      melodyStep = (melodyStep + 1) % MELODY.length;
    }
  }

  return {
    /** Call from a user gesture: creates the context and resumes it if suspended. */
    unlock() {
      if (!ensure()) return;
      if (context.state === 'suspended') context.resume().catch(() => {});
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    isMuted() {
      return muted;
    },
    /** Advance the music loop; call once per frame with the frame's delta. */
    update(dt, playing) {
      if (!context || !playing) return;
      musicTimer += dt;
      if (musicTimer > MELODY_SECONDS) musicTimer = 0;
      playMelodyStep(dt);
    },
    jump() {
      blip(280, 620, 0.14, 'square', 0.16);
    },
    land() {
      noise(0.06, 0.1, 500);
    },
    pickup(kind) {
      // Corn pops a bright two-note chirp; pumpkin a warmer third; feather a sparkle.
      const base = kind === 2 ? 1180 : kind === 1 ? 720 : 880;
      blip(base, base * 1.5, 0.09, 'sine', 0.22);
      blip(base * 1.5, base * 2, 0.12, 'sine', 0.18, 0.07);
    },
    stumble() {
      noise(0.18, 0.3, 320);
      blip(180, 70, 0.22, 'sawtooth', 0.2);
    },
    spotted() {
      blip(660, 660, 0.11, 'square', 0.2);
      blip(880, 880, 0.11, 'square', 0.2, 0.13);
    },
    hide() {
      noise(0.25, 0.12, 900);
    },
    escape() {
      // A rising arpeggio: A C E A, then a high sparkle.
      [69, 72, 76, 81].forEach((midi, index) => {
        blip(noteFrequency(midi), noteFrequency(midi), 0.22, 'triangle', 0.22, index * 0.13);
      });
      blip(noteFrequency(88), noteFrequency(88), 0.5, 'sine', 0.16, 0.55);
    },
    caught() {
      // A slow descending sting.
      [64, 60, 57, 52].forEach((midi, index) => {
        blip(noteFrequency(midi), noteFrequency(midi) * 0.94, 0.3, 'sawtooth', 0.16, index * 0.2);
      });
      noise(0.4, 0.2, 240);
    },
    stage() {
      blip(523, 523, 0.1, 'triangle', 0.18);
      blip(784, 784, 0.16, 'triangle', 0.18, 0.11);
    },
  };
}

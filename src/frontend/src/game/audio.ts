// Sound effects are synthesized with the Web Audio API. The background music
// is the uploaded MP3 served same-origin from the app's own assets.

type Ctx = AudioContext;

let ctx: Ctx | null = null;
let master: GainNode | null = null;
let sfxBus: GainNode | null = null;

let musicOn = true;
let soundOn = true;

const SFX_GAIN = 0.9;

// ---- Background music (uploaded MP3) ----

const MUSIC_SRC = "/assets/audio/background-music.mp3";
const MUSIC_VOLUME = 0.35;
// Restart this many seconds before the end to avoid the audible loop gap some
// browsers insert between iterations of a plain `loop = true` element.
const LOOP_GUARD = 0.25;

let musicEl: HTMLAudioElement | null = null;
/** True while the game is paused: the track is held, not stopped. */
let paused = false;
/** True when the track was playing at the moment it was paused. */
let wasPlayingBeforePause = false;

function ensureMusicEl(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!musicEl) {
    const el = new Audio(MUSIC_SRC);
    el.loop = true;
    el.preload = "auto";
    el.volume = MUSIC_VOLUME;
    el.addEventListener("timeupdate", () => {
      const d = el.duration;
      if (
        Number.isFinite(d) &&
        d > LOOP_GUARD &&
        el.currentTime >= d - LOOP_GUARD
      ) {
        el.currentTime = 0;
      }
    });
    musicEl = el;
  }
  return musicEl;
}

function playMusicEl(): void {
  const el = ensureMusicEl();
  if (!el) return;
  const p = el.play();
  if (p && typeof p.catch === "function") p.catch(() => undefined);
}

function ensureCtx(): Ctx | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = soundOn ? SFX_GAIN : 0;
    sfxBus.connect(master);
  }
  return ctx;
}

/** Must be called from a user gesture to unlock audio. */
export function unlockAudio(): void {
  const c = ensureCtx();
  if (c && c.state === "suspended") void c.resume();
  // Also try to start the background track if the player wants music.
  if (musicOn && !paused) playMusicEl();
}

/** True when the context exists and is running (audio actually audible). */
export function isAudioRunning(): boolean {
  return !!ctx && ctx.state === "running";
}

export function setMusicEnabled(on: boolean): void {
  musicOn = on;
  if (on) startMusic();
  else stopMusic();
}

export function setSoundEnabled(on: boolean): void {
  soundOn = on;
  if (sfxBus && ctx) {
    sfxBus.gain.setTargetAtTime(on ? SFX_GAIN : 0, ctx.currentTime, 0.03);
  }
  // Turning sound off mid-jingle stops it and restores the music volume.
  if (!on) stopCheatJingle();
}

function tone(
  freq: number,
  start: number,
  dur: number,
  type: OscillatorType,
  peak: number,
  bus: GainNode | null,
  glideTo?: number,
): void {
  if (!ctx || !bus) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (glideTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, glideTo),
      start + dur,
    );
  }
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain);
  gain.connect(bus);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

function noiseBurst(
  start: number,
  dur: number,
  peak: number,
  filterFreq: number,
  bus: GainNode | null,
): void {
  if (!ctx || !bus) return;
  const frames = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = filterFreq;
  filter.Q.value = 0.8;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(peak, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(bus);
  src.start(start);
  src.stop(start + dur);
}

function sfx(): GainNode | null {
  ensureCtx();
  return sfxBus;
}

export function playMunch(): void {
  const c = ensureCtx();
  const bus = sfx();
  if (!c || !bus) return;
  const t = c.currentTime;
  noiseBurst(t, 0.09, 0.5, 1400, bus);
  noiseBurst(t + 0.07, 0.08, 0.35, 900, bus);
  tone(320, t, 0.08, "square", 0.12, bus, 180);
}

export function playGulp(): void {
  const c = ensureCtx();
  const bus = sfx();
  if (!c || !bus) return;
  const t = c.currentTime;
  tone(420, t, 0.14, "sine", 0.35, bus, 160);
  tone(300, t + 0.12, 0.16, "sine", 0.3, bus, 120);
}

export function playCombo(): void {
  const c = ensureCtx();
  const bus = sfx();
  if (!c || !bus) return;
  const t = c.currentTime;
  const notes = [1046.5, 1318.5, 1568, 2093];
  notes.forEach((f, i) => {
    tone(f, t + i * 0.07, 0.5, "triangle", 0.22, bus);
    tone(f * 2, t + i * 0.07, 0.35, "sine", 0.08, bus);
  });
}

export function playThud(): void {
  const c = ensureCtx();
  const bus = sfx();
  if (!c || !bus) return;
  const t = c.currentTime;
  tone(120, t, 0.28, "sawtooth", 0.4, bus, 45);
  noiseBurst(t, 0.18, 0.4, 220, bus);
}

export function playLevelUp(): void {
  const c = ensureCtx();
  const bus = sfx();
  if (!c || !bus) return;
  const t = c.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  notes.forEach((f, i) => {
    tone(f, t + i * 0.1, 0.32, "square", 0.16, bus);
    tone(f, t + i * 0.1, 0.32, "triangle", 0.12, bus);
  });
}

export function playGameOver(): void {
  const c = ensureCtx();
  const bus = sfx();
  if (!c || !bus) return;
  const t = c.currentTime;
  const notes = [523.25, 466.16, 415.3, 349.23];
  notes.forEach((f, i) => {
    tone(f, t + i * 0.22, 0.4, "triangle", 0.22, bus);
  });
  tone(261.63, t + 0.88, 0.9, "sine", 0.2, bus, 196);
}

/** Bright bell chime for catching a star or present in Sleigh Dash. */
export function playBell(): void {
  const c = ensureCtx();
  const bus = sfx();
  if (!c || !bus) return;
  const t = c.currentTime;
  tone(1568, t, 0.4, "sine", 0.22, bus);
  tone(2093, t, 0.3, "sine", 0.12, bus);
  noiseBurst(t, 0.05, 0.08, 6400, bus);
}

/** Soft puff when Santa bumps a chimney smoke cloud. */
export function playPuff(): void {
  const c = ensureCtx();
  const bus = sfx();
  if (!c || !bus) return;
  const t = c.currentTime;
  noiseBurst(t, 0.22, 0.28, 700, bus);
  tone(180, t, 0.18, "sine", 0.18, bus, 90);
}

/** Airy whoosh as the Coal Monster hurls a lump of coal. */
export function playWhoosh(): void {
  const c = ensureCtx();
  const bus = sfx();
  if (!c || !bus) return;
  const t = c.currentTime;
  // A filtered noise sweep: bright attack that falls away fast.
  noiseBurst(t, 0.25, 0.3, 2600, bus);
  noiseBurst(t + 0.04, 0.2, 0.18, 1400, bus);
  tone(900, t, 0.22, "sine", 0.06, bus, 320);
}

/** Short harsh cackle when a thrown coal connects. */
export function playCackle(): void {
  const c = ensureCtx();
  const bus = sfx();
  if (!c || !bus) return;
  const t = c.currentTime;
  // A few quick blips that dip and rise, with a buzzy square timbre.
  const blips = [620, 520, 700, 560, 760];
  blips.forEach((f, i) => {
    const at = t + i * 0.09;
    tone(f, at, 0.08, "square", 0.14, bus, f * 0.7);
    tone(f * 1.5, at, 0.06, "sawtooth", 0.05, bus);
  });
  noiseBurst(t, 0.12, 0.1, 1800, bus);
}

/** Low grumble when a thrown coal misses and puffs soot. */
export function playGrumble(): void {
  const c = ensureCtx();
  const bus = sfx();
  if (!c || !bus) return;
  const t = c.currentTime;
  // A slow wobble: low tone that sags, plus a muffled low noise bed.
  tone(110, t, 0.5, "sawtooth", 0.22, bus, 70);
  tone(82, t + 0.06, 0.44, "triangle", 0.16, bus, 58);
  noiseBurst(t, 0.5, 0.16, 260, bus);
}

// ---- Background music controls ----

export function startMusic(): void {
  if (!musicOn) return;
  paused = false;
  playMusicEl();
}

export function stopMusic(): void {
  paused = false;
  wasPlayingBeforePause = false;
  const el = musicEl;
  if (!el) return;
  el.pause();
  try {
    el.currentTime = 0;
  } catch {
    // Seeking can throw before metadata loads; ignore.
  }
}

export function isMusicPlaying(): boolean {
  return musicOn && !!musicEl && !musicEl.paused;
}

/** Pause the track without losing its place. */
export function pauseMusic(): void {
  if (paused) return;
  paused = true;
  const el = musicEl;
  wasPlayingBeforePause = !!el && !el.paused;
  if (el) el.pause();
}

/** Resume the track from where it was paused. */
export function resumeMusic(): void {
  if (!paused) return;
  paused = false;
  if (!musicOn) return;
  if (wasPlayingBeforePause) playMusicEl();
}

// ---- Music ducking while a cheat jingle plays ----

/** Fraction of the normal music volume kept while a jingle plays. */
const JINGLE_DUCK_FACTOR = 0.3;
let musicDucked = false;

/**
 * Lower the background music to ~30% of its normal level while a jingle plays.
 * Idempotent and safe when music is not playing or is muted.
 */
export function duckMusicForJingle(): void {
  if (musicDucked) return;
  musicDucked = true;
  const el = musicEl;
  if (!el) return;
  el.volume = MUSIC_VOLUME * JINGLE_DUCK_FACTOR;
}

/**
 * Restore the background music to its normal level after a jingle. Idempotent
 * and safe when music is not playing or is muted.
 */
export function restoreMusicAfterJingle(): void {
  if (!musicDucked) return;
  musicDucked = false;
  const el = musicEl;
  if (!el) return;
  el.volume = MUSIC_VOLUME;
}

/** No-op kept for API compatibility: the uploaded track has a fixed tempo. */
export function setMusicTempo(_multiplier: number): void {
  // The background track is a fixed recording; tempo changes do not apply.
}

/** No-op kept for API compatibility: the uploaded track has no bell mode. */
export function setBellMode(_on: boolean): void {
  // The background track is a fixed recording; bell mode does not apply.
}

// ---- Cheat pop-out voices (sung jingles + optional clips + Web Speech) ----

export type CheatCharacter = "monster" | "santa" | "elf";

interface CheatVoice {
  line: string;
  /** Sung jingle loaded at runtime from its CDN WAV URL (highest priority). */
  jingle: string;
  /** Optional recorded clip served from the app's own assets (fallback). */
  clip: string;
  pitch: number;
  rate: number;
}

const CHEAT_VOICES: Record<CheatCharacter, CheatVoice> = {
  monster: {
    line: "Nice try! Santa saw that. Enjoy your coal!",
    jingle:
      "https://cdn.openart.ai/openart-ai/production/2026-12/create-audio/user_2rgwx5FhHQr9nSA3Kp96bFk1tis/audio_1796731106713_39087c38_1796731106734_458f9923.wav",
    clip: "/assets/audio/cheat-monster.mp3",
    pitch: 0.4,
    rate: 0.85,
  },
  santa: {
    line: "Your name has been moved to the Naughty List. Score: one lump of coal.",
    jingle:
      "https://cdn.openart.ai/openart-ai/production/2026-12/create-audio/user_2rgwx5FhHQr9nSA3Kp96bFk1tis/audio_1796731112231_b178835e_1796731112259_b68a32b6.wav",
    clip: "/assets/audio/cheat-santa.mp3",
    pitch: 0.6,
    rate: 1.0,
  },
  elf: {
    line: "The elves checked your math. The elves are not impressed.",
    jingle:
      "https://cdn.openart.ai/openart-ai/production/2026-12/create-audio/user_2rgwx5FhHQr9nSA3Kp96bFk1tis/audio_1796731118775_e68cbf29_1796731118790_00018153.wav",
    clip: "/assets/audio/cheat-elf.mp3",
    pitch: 1.8,
    rate: 1.15,
  },
};

/** The exact spoken line for a cheat character. */
export function cheatLine(character: CheatCharacter): string {
  return CHEAT_VOICES[character].line;
}

// ---- Jingle preload cache (one element per character, reused for playback) ----

const jingleCache = new Map<CheatCharacter, HTMLAudioElement>();

function getJingleEl(character: CheatCharacter): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  const cached = jingleCache.get(character);
  if (cached) return cached;
  const el = new Audio(CHEAT_VOICES[character].jingle);
  el.preload = "auto";
  jingleCache.set(character, el);
  return el;
}

/**
 * Start loading the three jingles in the background so they play instantly
 * when needed. Never throws and never blocks the caller.
 */
export function preloadCheatJingles(): void {
  if (typeof window === "undefined") return;
  for (const character of ["monster", "santa", "elf"] as const) {
    try {
      const el = getJingleEl(character);
      if (el) el.load();
    } catch {
      // Preloading is best-effort; playback falls back if it fails.
    }
  }
}

/** Pick an English voice, preferring one that matches the character's gender. */
function pickVoice(character: CheatCharacter): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const pool = english.length ? english : voices;
  const wantFemale = character === "elf";
  const femaleHint =
    /female|samantha|victoria|karen|zira|susan|google uk english female/i;
  const maleHint = /male|daniel|alex|fred|david|google uk english male/i;
  const hint = wantFemale ? femaleHint : maleHint;
  return pool.find((v) => hint.test(v.name)) ?? pool[0] ?? null;
}

/** Speak a cheat line with the browser's built-in voice. */
function speakWithSynth(character: CheatCharacter): void {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  const synth = window.speechSynthesis;
  const voice = CHEAT_VOICES[character];
  const utter = new SpeechSynthesisUtterance(voice.line);
  utter.pitch = voice.pitch;
  utter.rate = voice.rate;
  utter.volume = 1;
  const chosen = pickVoice(character);
  if (chosen) {
    utter.voice = chosen;
    utter.lang = chosen.lang;
  } else {
    utter.lang = "en-US";
  }
  synth.cancel();
  synth.speak(utter);
}

// ---- Cheat jingle playback ----

/** How long to wait for a jingle to start before falling back. */
const JINGLE_LOAD_TIMEOUT_MS = 4000;

/** The element currently playing a jingle (or null). */
let activeJingle: HTMLAudioElement | null = null;
/** Cleanup for the active jingle's listeners/timers. */
let activeJingleCleanup: (() => void) | null = null;

function clearActiveJingle(): void {
  if (activeJingleCleanup) {
    activeJingleCleanup();
    activeJingleCleanup = null;
  }
  activeJingle = null;
}

/**
 * Stop any in-progress cheat jingle and restore the music volume. Safe to call
 * at any time.
 */
export function stopCheatJingle(): void {
  const el = activeJingle;
  clearActiveJingle();
  if (el) {
    try {
      el.pause();
      el.currentTime = 0;
    } catch {
      // Seeking can throw before metadata loads; ignore.
    }
  }
  restoreMusicAfterJingle();
}

/**
 * Play the sung jingle for a cheat character. Respects the Sound toggle (silent
 * when off). Priority: jingle URL → optional cheat mp3 → Web Speech. Calls
 * `onEnd` exactly once when the audio finishes, errors, or is stopped. Returns
 * a stop function that halts playback and restores the music volume.
 */
export function playCheatJingle(
  character: CheatCharacter,
  onEnd?: () => void,
): () => void {
  if (!soundOn || typeof window === "undefined") {
    // Sound off: stay silent. The pop-out still dismisses on its own 10 s cap.
    return () => undefined;
  }

  // Stop any previous jingle before starting a new one.
  stopCheatJingle();

  const voice = CHEAT_VOICES[character];
  let finished = false;
  let loadTimer = 0;
  let started = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    if (loadTimer) window.clearTimeout(loadTimer);
    restoreMusicAfterJingle();
    onEnd?.();
  };

  const cleanup = () => {
    if (loadTimer) window.clearTimeout(loadTimer);
    loadTimer = 0;
  };

  // Fallback chain: optional cheat mp3 → Web Speech. The Coal Monster cackles
  // first, then speaks after a short beat, matching the original timing.
  const fallbackToClip = () => {
    if (finished) return;
    cleanup();
    const clipEl = new Audio(voice.clip);
    clipEl.volume = 1;
    let clipFellBack = false;
    const toSynth = () => {
      if (clipFellBack) return;
      clipFellBack = true;
      if (character === "monster") {
        playCackle();
        window.setTimeout(() => speakWithSynth(character), 650);
      } else {
        window.setTimeout(() => speakWithSynth(character), 450);
      }
    };
    clipEl.addEventListener("error", toSynth, { once: true });
    const p = clipEl.play();
    if (p && typeof p.catch === "function") p.catch(toSynth);
  };

  const el = getJingleEl(character);
  if (!el) {
    fallbackToClip();
    return () => {
      finish();
    };
  }

  // Reset any prior playback state on the cached element.
  try {
    el.currentTime = 0;
  } catch {
    // Ignore: seeking before metadata is fine to skip.
  }

  const onEnded = () => finish();
  const onError = () => {
    if (started) {
      finish();
    } else {
      fallbackToClip();
    }
  };
  el.addEventListener("ended", onEnded);
  el.addEventListener("error", onError);

  activeJingle = el;
  activeJingleCleanup = () => {
    el.removeEventListener("ended", onEnded);
    el.removeEventListener("error", onError);
    cleanup();
  };

  // Duck the music while the jingle plays.
  duckMusicForJingle();

  // Hard timeout: if the jingle never starts, fall back to the clip/synth.
  loadTimer = window.setTimeout(() => {
    if (!started && !finished) fallbackToClip();
  }, JINGLE_LOAD_TIMEOUT_MS);

  const p = el.play();
  if (p && typeof p.then === "function") {
    p.then(() => {
      started = true;
      if (loadTimer) {
        window.clearTimeout(loadTimer);
        loadTimer = 0;
      }
    }).catch(() => {
      if (!started) fallbackToClip();
    });
  } else {
    started = true;
  }

  return () => {
    if (finished) return;
    finish();
    try {
      el.pause();
      el.currentTime = 0;
    } catch {
      // Ignore.
    }
  };
}

/**
 * Speak a cheat line for the given character. Respects the Sound toggle (silent
 * when off). Tries the optional recorded clip first; if it is missing or fails
 * to play, falls back to the built-in Web Speech voice. Call only after the
 * pop-out has appeared.
 */
export function speakCheatLine(character: CheatCharacter): void {
  if (!soundOn) return;
  if (typeof window === "undefined") return;
  const voice = CHEAT_VOICES[character];
  const el = new Audio(voice.clip);
  el.volume = 1;
  let fellBack = false;
  const fallback = () => {
    if (fellBack) return;
    fellBack = true;
    speakWithSynth(character);
  };
  el.addEventListener("error", fallback, { once: true });
  const p = el.play();
  if (p && typeof p.catch === "function") p.catch(fallback);
}

/** Stop any in-progress cheat speech (e.g. when leaving the Game Over screen). */
export function stopCheatSpeech(): void {
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}

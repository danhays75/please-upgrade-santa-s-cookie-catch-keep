const BEST_KEY = "santa-cookie-catch:best";
const MUSIC_KEY = "santa-cookie-catch:music";
const SOUND_KEY = "santa-cookie-catch:sound";

function readBool(key: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return raw === "1";
  } catch {
    return fallback;
  }
}

function writeBool(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, value ? "1" : "0");
  } catch {
    /* storage unavailable — ignore */
  }
}

export function loadBest(): number {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    const n = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function saveBest(score: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(Math.max(0, Math.floor(score))));
  } catch {
    /* ignore */
  }
}

export function loadMusicOn(): boolean {
  return readBool(MUSIC_KEY, true);
}

export function saveMusicOn(on: boolean): void {
  writeBool(MUSIC_KEY, on);
}

export function loadSoundOn(): boolean {
  return readBool(SOUND_KEY, true);
}

export function saveSoundOn(on: boolean): void {
  writeBool(SOUND_KEY, on);
}

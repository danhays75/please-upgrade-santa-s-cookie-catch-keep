/**
 * Supplied illustration manifest.
 *
 * The ten PNG illustrations are loaded at runtime straight from their
 * cdn.openart.ai web addresses (never bundled, never hot-linked in markup).
 * When an image is absent, fails to load, or times out, the game falls back to
 * its existing procedural canvas art unchanged.
 *
 * The loader is a small observable store: it preloads every image once, tracks
 * progress ("3/10"), and exposes the decoded images to the renderer. A per-image
 * timeout guarantees the loading indicator never hangs when the network is
 * blocked (e.g. the build sandbox).
 */

export interface ArtAsset {
  /** Stable key used by the renderer. */
  key: string;
  /** Runtime URL (cdn.openart.ai). */
  src: string;
  /** Human-readable description of the supplied illustration. */
  label: string;
}

export const ART_ASSETS: readonly ArtAsset[] = [
  {
    key: "santaPoses",
    src: "https://cdn.openart.ai/openart-ai/production/2026-12/create-image/user_2rgwx5FhHQr9nSA3Kp96bFk1tis/0217964997600691f48ceb9aa55112abbdf6fec19339eb3fd6c30_1796499783826_13aaf3e8.png",
    label: "Santa pose sheet (six poses)",
  },
  {
    key: "santaHero",
    src: "https://cdn.openart.ai/openart-ai/production/2026-12/create-image/user_2rgwx5FhHQr9nSA3Kp96bFk1tis/02179649976202311300f35b2a874e35aceb4d35afb57b834f4f0_1796499784631_dedec268.png",
    label: "Title hero Santa",
  },
  {
    key: "treats",
    src: "https://cdn.openart.ai/openart-ai/production/2026-12/create-image/user_2rgwx5FhHQr9nSA3Kp96bFk1tis/021796499762643a262ecc6d4c5ad12813924c87f6f247f953c1f_1796499773346_513181d0.png",
    label: "Treats sheet (cookie, golden cookie, milk, coal)",
  },
  {
    key: "powerUps",
    src: "https://cdn.openart.ai/openart-ai/production/2026-12/create-image/user_2rgwx5FhHQr9nSA3Kp96bFk1tis/02179649976312861de39c93fac111732577779cd3179892a0904_1796499787778_ec4c7ebf.png",
    label: "Power-ups sheet (four)",
  },
  {
    key: "bgRooftopPortrait",
    src: "https://cdn.openart.ai/openart-ai/production/2026-12/create-image/user_2rgwx5FhHQr9nSA3Kp96bFk1tis/021796499763844c95e3350f28d4e5f7ad155450ef541a32d85ad_1796499784476_1a486b36.png",
    label: "Rooftop background (portrait)",
  },
  {
    key: "bgRooftopWide",
    src: "https://cdn.openart.ai/openart-ai/production/2026-12/create-image/user_2rgwx5FhHQr9nSA3Kp96bFk1tis/021796499765385023ef2751affb9822ae18449966cb6b995e9b9_1796499784178_b2612329.png",
    label: "Rooftop background (wide)",
  },
  {
    key: "bgSleighPortrait",
    src: "https://cdn.openart.ai/openart-ai/production/2026-12/create-image/user_2rgwx5FhHQr9nSA3Kp96bFk1tis/0217964997659049ded32e803badef81244c2c5f5c7f1be42eb8c_1796499786572_482cc5ae.png",
    label: "Sleigh Dash northern-lights background",
  },
  {
    key: "elf",
    src: "https://cdn.openart.ai/openart-ai/production/2026-12/create-image/user_2rgwx5FhHQr9nSA3Kp96bFk1tis/02179649976692477dd13f2098096eba9569e39b59e750cf4d2b3_1796499791162_c1e5e0e8.png",
    label: "Sneaky Elf",
  },
  {
    key: "logo",
    src: "https://cdn.openart.ai/openart-ai/production/2026-12/create-image/user_2rgwx5FhHQr9nSA3Kp96bFk1tis/021796499768088ef9a07adf34cf0fac1320e81624057e0e31510_1796499791344_54d95b8e.png",
    label: "Title logo",
  },
  {
    key: "sleigh",
    src: "https://cdn.openart.ai/openart-ai/production/2026-12/create-image/user_2rgwx5FhHQr9nSA3Kp96bFk1tis/021796499769895dc50f194675e1cbc6bc0c2210aaea0b0c01275_1796499794175_a0e9aaee.png",
    label: "Santa in his sleigh",
  },
  {
    key: "villainPoses",
    src: "https://cdn.openart.ai/openart-ai/production/2026-12/create-image/user_2rgwx5FhHQr9nSA3Kp96bFk1tis/021796708051254fd2e0ebdb3eb064cbe39fbfe58bf7263f91cc3_1796708071836_9f73f9e9.png",
    label: "Coal Monster poses",
  },
  {
    key: "villainAction",
    src: "https://cdn.openart.ai/openart-ai/production/2026-12/create-image/user_2rgwx5FhHQr9nSA3Kp96bFk1tis/02179670805389534cb6184a92ddd9ae87302c189a666e588988a_1796708071615_1cdbb4aa.png",
    label: "Coal Monster action",
  },
  {
    key: "santaNaughtyList",
    src: "https://cdn.openart.ai/openart-ai/production/2026-12/create-image/user_2rgwx5FhHQr9nSA3Kp96bFk1tis/02179673048171215b33ccaa151d3ed7feaaa761bc71c37cf3fd8_1796730499117_4c8325e7.png",
    label: "Santa with the Naughty List",
  },
  {
    key: "elfAuditor",
    src: "https://cdn.openart.ai/openart-ai/production/2026-12/create-image/user_2rgwx5FhHQr9nSA3Kp96bFk1tis/02179673048068682fba1344a9ed2fba97aa536d307b6cf67c3df_1796730507444_a74a5950.png",
    label: "Elf auditor with a clipboard",
  },
] as const;

export type ArtAssetKey = (typeof ART_ASSETS)[number]["key"];

/**
 * Plain, human-readable names for the artwork report on the title screen.
 * Deliberately short and jargon-free so a player can tell at a glance which
 * supplied illustrations are showing.
 */
export const ART_DISPLAY_NAMES: Record<ArtAssetKey, string> = {
  santaPoses: "Santa poses",
  santaHero: "Santa hero",
  treats: "Treats",
  powerUps: "Power-ups",
  bgRooftopPortrait: "Rooftop background (portrait)",
  bgRooftopWide: "Rooftop background (wide)",
  bgSleighPortrait: "Sleigh background",
  elf: "Elf",
  logo: "Logo",
  sleigh: "Sleigh",
  villainPoses: "Coal Monster poses",
  villainAction: "Coal Monster action",
  santaNaughtyList: "Santa's Naughty List",
  elfAuditor: "Elf auditor",
};

export interface ArtAvailability {
  /** Keys whose images loaded successfully. */
  available: Set<ArtAssetKey>;
  /** Keys whose images are missing or failed to load. */
  missing: Set<ArtAssetKey>;
  /** Loaded images, keyed by asset key. */
  images: Partial<Record<ArtAssetKey, HTMLImageElement>>;
}

/** Per-image load timeout (ms). A timeout counts as "not showing". */
const LOAD_TIMEOUT_MS = 8000;

/** Observable snapshot consumed by React via useSyncExternalStore. */
export interface ArtStatus {
  /** Number of images that have settled (loaded or failed). */
  settled: number;
  /** Total images in the manifest. */
  total: number;
  /** True once every image has settled. */
  done: boolean;
  /** Keys that loaded successfully. */
  available: readonly ArtAssetKey[];
  /** Keys that failed or timed out. */
  missing: readonly ArtAssetKey[];
}

const EMPTY_STATUS: ArtStatus = {
  settled: 0,
  total: ART_ASSETS.length,
  done: false,
  available: [],
  missing: [],
};

let status: ArtStatus = EMPTY_STATUS;
let images: Partial<Record<ArtAssetKey, HTMLImageElement>> = {};
let started = false;
let startPromise: Promise<ArtAvailability> | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of listeners) fn();
}

/** Subscribe to art-loading progress. Returns an unsubscribe function. */
export function subscribeArt(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Current immutable snapshot (stable reference until it changes). */
export function getArtStatus(): ArtStatus {
  return status;
}

/** Loaded images for the renderer (empty until images settle). */
export function getArtImages(): Partial<Record<ArtAssetKey, HTMLImageElement>> {
  return images;
}

function loadOne(
  asset: ArtAsset,
): Promise<[ArtAssetKey, HTMLImageElement | null]> {
  return new Promise((resolve) => {
    if (typeof Image === "undefined") {
      resolve([asset.key as ArtAssetKey, null]);
      return;
    }
    const img = new Image();
    img.decoding = "async";
    let settled = false;
    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve([asset.key as ArtAssetKey, result]);
    };
    const timer = window.setTimeout(() => finish(null), LOAD_TIMEOUT_MS);
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = asset.src;
  });
}

/**
 * Preload every illustration once. Resolves once all images have loaded, failed
 * or timed out. Never throws; a missing image simply reports as unavailable so
 * the procedural fallback keeps rendering exactly as before.
 */
export function loadArtAssets(): Promise<ArtAvailability> {
  if (startPromise) return startPromise;
  started = true;
  const available = new Set<ArtAssetKey>();
  const missing = new Set<ArtAssetKey>();
  const loaded: Partial<Record<ArtAssetKey, HTMLImageElement>> = {};
  let settled = 0;

  startPromise = Promise.all(
    ART_ASSETS.map(async (asset) => {
      const [key, img] = await loadOne(asset);
      if (img) {
        available.add(key);
        loaded[key] = img;
      } else {
        missing.add(key);
      }
      settled += 1;
      images = { ...loaded };
      status = {
        settled,
        total: ART_ASSETS.length,
        done: settled >= ART_ASSETS.length,
        available: [...available],
        missing: [...missing],
      };
      emit();
      return [key, img] as const;
    }),
  ).then(() => ({ available, missing, images: loaded }));

  return startPromise;
}

/** True once the loader has been kicked off. */
export function artLoadStarted(): boolean {
  return started;
}

/**
 * True when the Coal Monster pose sheet has loaded and is usable. The engine
 * uses this to decide between the supplied sprite sheet and the procedural
 * green placeholder. The title-screen action image is optional on its own.
 */
export function villainArtReady(): boolean {
  const img = images.villainPoses;
  return !!img && img.complete && img.naturalWidth > 0;
}

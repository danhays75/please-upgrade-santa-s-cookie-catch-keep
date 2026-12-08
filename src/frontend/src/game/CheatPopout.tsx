import { getArtImages } from "@/game/artAssets";
import {
  type CheatCharacter,
  cheatLine,
  playCheatJingle,
  stopCheatJingle,
  stopCheatSpeech,
} from "@/game/audio";
import {
  drawElfFallback,
  drawKeyedImage,
  drawSantaListFallback,
  drawVillainCackle,
  drawVillainPlaceholder,
} from "@/game/sprites";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/** The three cheat characters, in the order they are picked at random. */
const CHARACTERS: readonly CheatCharacter[] = ["monster", "santa", "elf"];

/** Hard cap: the pop-out dismisses after this long even if audio never ends. */
const DISMISS_CAP_MS = 10000;

/** Coal lumps that tumble around the score area for the Coal Monster variant. */
const COAL_LUMPS = [
  { left: "8%", delay: "0s", size: 22 },
  { left: "24%", delay: "0.25s", size: 16 },
  { left: "46%", delay: "0.1s", size: 26 },
  { left: "68%", delay: "0.4s", size: 18 },
  { left: "86%", delay: "0.2s", size: 24 },
] as const;

/** Draw the character artwork onto a canvas, with a drawn fallback. */
function drawCharacter(
  canvas: HTMLCanvasElement,
  character: CheatCharacter,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = canvas.clientWidth || 220;
  const cssH = canvas.clientHeight || 220;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  const cx = cssW / 2;
  const cy = cssH / 2;
  const size = Math.min(cssW, cssH) * 0.92;
  const images = getArtImages();

  if (character === "monster") {
    const drew = drawVillainCackle(
      ctx,
      images.villainPoses,
      cx,
      cy,
      size,
      true,
    );
    if (!drew) drawVillainPlaceholder(ctx, 4, cx, cy, size, true);
    return;
  }
  if (character === "santa") {
    const drew = drawKeyedImage(ctx, images.santaNaughtyList, cx, cy, size);
    if (!drew) drawSantaListFallback(ctx, cx, cy, size);
    return;
  }
  const drew = drawKeyedImage(ctx, images.elfAuditor, cx, cy, size);
  if (!drew) drawElfFallback(ctx, cx, cy, size);
}

/**
 * A talking cheat pop-out shown in place of the score when the backend refuses
 * a round. Picks one of the three characters at random, springs up from the
 * bottom with a bounce, shows a speech bubble with its line, and plays its sung
 * jingle (falling back to the built-in voice). The Coal Monster variant cackles
 * first and tumbles coal around the score. The pop-out slides away when the
 * jingle ends (capped at 10 s) or when the player taps or presses a key.
 *
 * When a refusal reason is supplied, a small grey diagnostic line is shown
 * directly under the pop-out: `code: <reasonCode>` plus ` at catch <n>` when
 * the refusal concerns a specific catch.
 */
export function CheatPopout({
  show,
  seed,
  onDismiss,
  reasonCode,
  catchIndex,
}: {
  /** Render the pop-out (true once the round has been refused). */
  show: boolean;
  /** Optional stable seed so the same refusal keeps the same character. */
  seed?: number;
  /** Called once when the pop-out should slide away. */
  onDismiss?: () => void;
  /** The backend RejectReason code (camelCase variant name), if known. */
  reasonCode?: string | null;
  /** The 1-based catch index the refusal concerns, when it concerns one. */
  catchIndex?: number | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dismissing, setDismissing] = useState(false);
  const dismissedRef = useRef(false);

  // Pick the character once per mount (random, or seeded for stability).
  const character = useMemo<CheatCharacter>(() => {
    const r =
      seed !== undefined ? Math.abs(Math.sin(seed) * 10000) % 1 : Math.random();
    return CHARACTERS[Math.floor(r * CHARACTERS.length)] ?? "monster";
  }, [seed]);

  // Draw the artwork once the canvas is laid out.
  useEffect(() => {
    if (!show) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawCharacter(canvas, character);
    const onResize = () => drawCharacter(canvas, character);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [show, character]);

  // Dismiss: mark the pop-out as sliding away, then notify the parent after the
  // exit transition so the slide-away is actually visible.
  const dismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    setDismissing(true);
    stopCheatJingle();
    stopCheatSpeech();
    window.setTimeout(() => onDismiss?.(), 500);
  }, [onDismiss]);

  // Play the jingle (or fall back to the built-in voice) once the pop-out shows.
  useEffect(() => {
    if (!show) return;
    dismissedRef.current = false;
    setDismissing(false);

    let stopJingle: (() => void) | null = null;

    // Primary path: the sung jingle. If it cannot play, the audio module falls
    // back to the optional clip then Web Speech (with the monster cackle timing
    // applied there via speakCheatLine).
    stopJingle = playCheatJingle(character, () => {
      // Jingle ended (or failed): slide away.
      dismiss();
    });

    // Hard cap: dismiss after 10 s even if the audio never reports ended.
    const capTimer = window.setTimeout(() => dismiss(), DISMISS_CAP_MS);

    return () => {
      window.clearTimeout(capTimer);
      if (stopJingle) stopJingle();
      stopCheatJingle();
      stopCheatSpeech();
    };
  }, [show, character, dismiss]);

  // A tap anywhere on the pop-out or any key dismisses it.
  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab" || e.key === "Shift" || e.key === "Control") return;
      dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [show, dismiss]);

  if (!show) return null;

  const line = cheatLine(character);
  const hasReason = typeof reasonCode === "string" && reasonCode.length > 0;
  const reasonText = hasReason
    ? catchIndex !== null && catchIndex !== undefined
      ? `code: ${reasonCode} at catch ${catchIndex}`
      : `code: ${reasonCode}`
    : null;

  return (
    <div
      className={`relative mt-3 flex w-full flex-col items-center transition-all duration-500 ease-in ${
        dismissing
          ? "pointer-events-none translate-y-6 scale-95 opacity-0"
          : "translate-y-0 scale-100 opacity-100"
      }`}
      data-ocid="game.cheat_popout"
      data-character={character}
      data-dismissing={dismissing ? "true" : "false"}
      onPointerDown={dismiss}
    >
      {character === "monster" && (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-40 overflow-hidden"
          aria-hidden="true"
        >
          {COAL_LUMPS.map((lump) => (
            <span
              key={lump.left}
              className="absolute top-0 block animate-coal-tumble rounded-[40%] bg-[oklch(var(--coal))] shadow-subtle"
              style={{
                left: lump.left,
                width: lump.size,
                height: lump.size,
                animationDelay: lump.delay,
              }}
            />
          ))}
        </div>
      )}

      <div className="relative flex animate-cheat-pop flex-col items-center">
        <div
          className="relative mb-2 max-w-[18rem] animate-cheat-bubble rounded-2xl bg-card px-4 py-3 text-center font-display text-sm font-extrabold leading-snug text-card-foreground shadow-elevated md:text-base"
          data-ocid="game.cheat_bubble"
        >
          {line}
          <span className="absolute -bottom-2 left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 bg-card" />
        </div>
        <canvas
          ref={canvasRef}
          className="h-40 w-40 md:h-52 md:w-52"
          aria-label={
            character === "monster"
              ? "The Coal Monster cackling"
              : character === "santa"
                ? "Santa holding the Naughty List"
                : "An elf auditor with a clipboard"
          }
          data-ocid="game.cheat_character"
        />
      </div>

      {reasonText && (
        <p
          className="mt-1 max-w-[18rem] text-center font-mono text-xs text-muted-foreground"
          data-ocid="game.refusal_reason"
        >
          {reasonText}
        </p>
      )}
    </div>
  );
}

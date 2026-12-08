import type { HudState } from "@/game/types";

function SantaHat({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 32 28"
      className="h-6 w-7 md:h-7 md:w-8"
      aria-hidden="true"
      style={{
        opacity: filled ? 1 : 0.22,
        filter: filled ? "none" : "grayscale(1)",
      }}
    >
      <path
        d="M4 22 Q6 6 22 4 Q18 12 28 20 Z"
        fill="#d23b34"
        stroke="#9e2622"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <rect x="2" y="20" width="28" height="6" rx="3" fill="#fbfdff" />
      <circle cx="24" cy="5" r="4" fill="#fbfdff" />
    </svg>
  );
}

function MusicIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M9 18V6l10-2v12"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="6.5" cy="18" r="2.5" fill="currentColor" />
      <circle cx="16.5" cy="16" r="2.5" fill="currentColor" />
      {!on && (
        <line
          x1="3"
          y1="3"
          x2="21"
          y2="21"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M4 9v6h4l5 4V5L8 9H4z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {on ? (
        <>
          <path
            d="M16 8.5a5 5 0 0 1 0 7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M18.5 6a8.5 8.5 0 0 1 0 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      ) : (
        <line
          x1="16"
          y1="9"
          x2="21"
          y2="15"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

interface HudProps {
  hud: HudState;
  musicOn: boolean;
  soundOn: boolean;
  onPause: () => void;
  onToggleMusic: () => void;
  onToggleSound: () => void;
}

export function Hud({
  hud,
  musicOn,
  soundOn,
  onPause,
  onToggleMusic,
  onToggleSound,
}: HudProps) {
  const comboText = hud.combo >= 1 ? `x${hud.combo + 1}` : "—";
  const comboHot = hud.combo >= 5;
  const paused = hud.phase === "paused";
  const inSleigh = hud.phase === "sleigh" || hud.phase === "bonus";

  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 z-20 px-2 pt-[max(8px,env(safe-area-inset-top))] md:px-4"
      data-ocid="game.hud"
    >
      <div className="candy-bar mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-1.5 rounded-2xl px-2 py-1.5 md:gap-2 md:px-3 md:py-2">
        <div className="hud-panel flex flex-col items-center px-3 py-1 md:px-4">
          <span className="text-[10px] font-bold uppercase tracking-widest text-foreground/70 md:text-xs">
            Score
          </span>
          <span
            className="font-display text-lg font-extrabold leading-tight text-foreground md:text-2xl"
            data-ocid="game.score"
          >
            {hud.score}
          </span>
        </div>

        <div className="hud-panel flex flex-col items-center px-3 py-1 md:px-4">
          <span className="text-[10px] font-bold uppercase tracking-widest text-foreground/70 md:text-xs">
            Level
          </span>
          <span
            className="font-display text-lg font-extrabold leading-tight text-foreground md:text-2xl"
            data-ocid="game.level"
          >
            {hud.level}
          </span>
        </div>

        <div
          className={`hud-panel flex flex-col items-center px-3 py-1 transition-colors md:px-4 ${
            hud.comboFlash ? "ring-2 ring-accent" : ""
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-widest text-foreground/70 md:text-xs">
            Combo
          </span>
          <span
            className={`font-display text-lg font-extrabold leading-tight md:text-2xl ${
              hud.combo >= 1 ? "text-accent" : "text-foreground/60"
            } ${comboHot ? "animate-combo-pulse" : ""}`}
            data-ocid="game.combo"
          >
            {comboText}
          </span>
        </div>

        <div
          className="hud-panel flex items-center gap-0.5 px-2 py-1.5 md:gap-1 md:px-3"
          aria-label={`Lives: ${hud.lives} of 5`}
          data-ocid="game.lives"
        >
          {Array.from(
            { length: Math.max(3, hud.lives) },
            (_, i) => `hat-${i}`,
          ).map((id, i) => (
            <SantaHat key={id} filled={i < hud.lives} />
          ))}
        </div>

        {inSleigh && (
          <div
            className="hud-panel flex flex-col items-center px-3 py-1 md:px-4"
            data-ocid="game.sleigh_panel"
          >
            <span className="text-[10px] font-bold uppercase tracking-widest text-foreground/70 md:text-xs">
              Sleigh Dash
            </span>
            <span className="font-display text-sm font-extrabold leading-tight text-accent md:text-base">
              <span data-ocid="game.sleigh_timer">{hud.sleighTime ?? 0}s</span>
              {" · "}
              <span data-ocid="game.sleigh_bonus">+{hud.sleighBonus ?? 0}</span>
            </span>
          </div>
        )}

        <div className="pointer-events-auto flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleMusic}
            className={`hud-icon-btn ${musicOn ? "text-success" : "text-foreground/50"}`}
            aria-pressed={musicOn}
            aria-label={`Music: ${musicOn ? "On" : "Off"}`}
            data-ocid="game.music_toggle"
          >
            <MusicIcon on={musicOn} />
            <span className="sr-only">Music: {musicOn ? "On" : "Off"}</span>
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            className={`hud-icon-btn ${soundOn ? "text-success" : "text-foreground/50"}`}
            aria-pressed={soundOn}
            aria-label={`Sound: ${soundOn ? "On" : "Off"}`}
            data-ocid="game.sound_toggle"
          >
            <SpeakerIcon on={soundOn} />
            <span className="sr-only">Sound: {soundOn ? "On" : "Off"}</span>
          </button>
          <button
            type="button"
            onClick={onPause}
            aria-label={paused ? "Resume" : "Pause"}
            className="hud-icon-btn text-foreground"
            data-ocid="game.pause_button"
          >
            {paused ? (
              <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                <path d="M8 5l11 7-11 7z" fill="currentColor" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                <rect
                  x="6"
                  y="5"
                  width="4"
                  height="14"
                  rx="1.5"
                  fill="currentColor"
                />
                <rect
                  x="14"
                  y="5"
                  width="4"
                  height="14"
                  rx="1.5"
                  fill="currentColor"
                />
              </svg>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

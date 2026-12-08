import { CheatPopout } from "@/game/CheatPopout";
import {
  ART_ASSETS,
  ART_DISPLAY_NAMES,
  type ArtAssetKey,
  type ArtStatus,
  getArtImages,
  getArtStatus,
  subscribeArt,
} from "@/game/artAssets";
import { type ScoreBoardEntry, formatScoreDate } from "@/game/board";
import type { ReactNode } from "react";
import { useSyncExternalStore } from "react";

/** Subscribe to the art-loading store (progress + which images loaded). */
function useArtStatus(): ArtStatus {
  return useSyncExternalStore(subscribeArt, getArtStatus, getArtStatus);
}

/** A supplied illustration as an <img>, or null when it failed to load. */
function ArtImage({
  assetKey,
  className,
  alt,
  ocid,
}: {
  assetKey: ArtAssetKey;
  className: string;
  alt: string;
  ocid: string;
}) {
  const images = getArtImages();
  const img = images[assetKey];
  if (!img || !img.complete || img.naturalWidth === 0) return null;
  return (
    <img
      src={img.src}
      alt={alt}
      className={className}
      data-ocid={ocid}
      draggable={false}
    />
  );
}

function SignCard({ children }: { children: ReactNode }) {
  return (
    <div className="sign-card relative w-[88vw] max-w-[460px] animate-overlay-in px-7 pb-7 pt-9 md:px-10 md:pb-10 md:pt-11">
      {/* snow cap */}
      <div className="pointer-events-none absolute -top-3 left-1/2 h-6 w-[70%] -translate-x-1/2 rounded-full bg-foreground shadow-subtle" />
      {children}
    </div>
  );
}

function PrimaryButton({
  children,
  onClick,
  ocid,
  glow,
}: {
  children: ReactNode;
  onClick: () => void;
  ocid: string;
  glow?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`btn-cartoon min-h-[52px] w-full bg-primary px-8 text-lg text-primary-foreground md:w-auto md:text-xl ${
        glow ? "btn-glow" : ""
      }`}
      data-ocid={ocid}
    >
      {children}
    </button>
  );
}

function SecondaryButton({
  children,
  onClick,
  ocid,
}: {
  children: ReactNode;
  onClick: () => void;
  ocid: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="btn-cartoon min-h-[52px] w-full bg-muted px-8 text-lg text-foreground md:w-auto md:text-xl"
      data-ocid={ocid}
    >
      {children}
    </button>
  );
}

function OverlayShell({ children }: { children: ReactNode }) {
  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 px-4"
      data-ocid="game.overlay"
    >
      <SignCard>{children}</SignCard>
    </div>
  );
}
export function StartScreen({
  best,
  onPlay,
  scores,
  boardLoading,
  boardUnavailable,
  highlightId,
}: {
  best: number;
  onPlay: () => void;
  scores: ScoreBoardEntry[];
  boardLoading: boolean;
  boardUnavailable: boolean;
  highlightId: bigint | null;
}) {
  const art = useArtStatus();
  const images = getArtImages();
  const hasLogo = !!images.logo;
  const hasHero = !!images.santaHero;
  const hasVillain = !!images.villainAction;
  return (
    <OverlayShell>
      {hasLogo ? (
        <ArtImage
          assetKey="logo"
          alt="Santa's Cookie Catch"
          className="mx-auto block w-[78%] max-w-[340px] drop-shadow-[0_6px_16px_rgba(20,26,60,0.45)]"
          ocid="game.title_logo"
        />
      ) : (
        <h1 className="mt-2 text-center font-display text-3xl font-extrabold leading-tight tracking-tight text-primary md:text-4xl">
          Santa&apos;s Cookie Catch
        </h1>
      )}
      <div className="mt-2 flex items-end justify-center gap-2 md:gap-4">
        {hasHero && (
          <ArtImage
            assetKey="santaHero"
            alt="Santa holding a cookie and a glass of milk"
            className="block h-36 w-auto shrink-0 md:h-56"
            ocid="game.title_hero"
          />
        )}
        {hasVillain && (
          <ArtImage
            assetKey="villainAction"
            alt="The Coal Monster winding up to throw a lump of coal"
            className="block h-28 w-auto shrink-0 md:h-44"
            ocid="game.title_villain"
          />
        )}
      </div>
      {hasVillain && (
        <p className="mt-2 text-center font-display text-sm font-bold text-destructive md:text-base">
          Watch out for the Coal Monster!
        </p>
      )}
      <p className="mt-3 text-center font-display text-lg font-bold text-card-foreground md:text-xl">
        Tap or press Enter to play
      </p>
      <p className="mt-2 text-center text-sm text-card-foreground/80 md:text-base">
        Drag to move, or hold a side. Arrow keys or A / D also work.
      </p>
      <p className="mt-4 text-center font-display text-base font-bold text-card-foreground md:text-lg">
        Best Score: {best}
      </p>
      <div className="mt-5 flex justify-center">
        <PrimaryButton onClick={onPlay} ocid="game.play_button" glow>
          Play
        </PrimaryButton>
      </div>
      <ArtLoadingIndicator art={art} />
      <TopScoresBoard
        scores={scores}
        loading={boardLoading}
        unavailable={boardUnavailable}
        highlightId={highlightId}
      />
      <ArtReport art={art} />
    </OverlayShell>
  );
}

/** Small, unobtrusive "Loading artwork… 3/10" pill while images preload. */
function ArtLoadingIndicator({ art }: { art: ArtStatus }) {
  if (art.done) return null;
  return (
    <p
      className="mt-3 flex items-center justify-center gap-2 text-center text-xs font-bold uppercase tracking-widest text-card-foreground/60"
      data-ocid="game.art_loading"
      aria-live="polite"
    >
      <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-card-foreground/30 border-t-primary" />
      Loading artwork… {art.settled}/{art.total}
    </p>
  );
}

/**
 * Plainly lists which supplied images are showing and which are not.
 *
 * Driven entirely by the real load results in the art store — an image that
 * failed or timed out is reported as "Not showing", never as showing. Rendered
 * as a compact, collapsible panel under the start card so it never covers the
 * title, Start button or Top 20 board.
 */
function ArtReport({ art }: { art: ArtStatus }) {
  if (!art.done) return null;
  const showingCount = art.available.length;
  const allShowing = showingCount === art.total;
  const summary = allShowing
    ? `${showingCount} of ${art.total} images showing`
    : `${showingCount} of ${art.total} images showing — some artwork is not showing.`;
  return (
    <details
      className="mt-4 w-full rounded-xl bg-background/60 px-3 py-2 text-xs text-card-foreground/80"
      data-ocid="game.art_report"
    >
      <summary className="cursor-pointer select-none font-bold marker:text-card-foreground/50">
        Artwork: {summary}
      </summary>
      <ul className="mt-2 space-y-1">
        {ART_ASSETS.map((asset) => {
          const isShowing = art.available.includes(asset.key);
          return (
            <li
              key={asset.key}
              className="flex items-center justify-between gap-3"
              data-ocid={`game.art_row.${asset.key}`}
            >
              <span className="min-w-0 truncate text-card-foreground/80">
                {ART_DISPLAY_NAMES[asset.key]}
              </span>
              <span
                className={`shrink-0 font-bold ${
                  isShowing ? "text-success" : "text-card-foreground/50"
                }`}
              >
                {isShowing ? "Showing" : "Not showing"}
              </span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/** Ranked Top 20 board shared by the Start and Game Over screens. */
export function TopScoresBoard({
  scores,
  loading,
  unavailable,
  highlightId,
}: {
  scores: ScoreBoardEntry[];
  loading: boolean;
  unavailable: boolean;
  highlightId: bigint | null;
}) {
  const rows = scores.slice(0, 20);
  return (
    <section className="mt-6 w-full" data-ocid="game.board_section">
      <h2 className="text-center font-display text-lg font-extrabold uppercase tracking-widest text-card-foreground/80">
        Top 20
      </h2>
      {unavailable ? (
        <p
          className="mt-2 text-center text-sm text-card-foreground/60"
          data-ocid="game.board_unavailable"
        >
          Board unavailable
        </p>
      ) : loading && rows.length === 0 ? (
        <p
          className="mt-2 text-center text-sm text-card-foreground/60"
          data-ocid="game.board_loading"
        >
          Loading scores…
        </p>
      ) : rows.length === 0 ? (
        <p
          className="mt-2 text-center text-sm text-card-foreground/70"
          data-ocid="game.board_empty_state"
        >
          No scores yet — be the first!
        </p>
      ) : (
        <ol className="mt-2 max-h-52 overflow-y-auto rounded-xl bg-background/60 p-1">
          {rows.map((entry) => {
            const isNew = highlightId !== null && entry.id === highlightId;
            return (
              <li
                key={entry.id.toString()}
                className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm ${
                  isNew
                    ? "bg-primary/15 font-bold text-primary"
                    : "text-card-foreground/90"
                }`}
                data-ocid={`game.board_row.${Number(entry.rank)}`}
              >
                <span className="w-6 shrink-0 text-right font-mono tabular-nums text-card-foreground/60">
                  {Number(entry.rank)}
                </span>
                <span className="min-w-0 flex-1 truncate font-display font-bold">
                  {entry.name}
                  {isNew && (
                    <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-primary-foreground">
                      New
                    </span>
                  )}
                </span>
                <span className="shrink-0 font-mono tabular-nums">
                  {Number(entry.score)}
                </span>
                <span className="hidden w-24 shrink-0 text-right text-xs text-card-foreground/60 sm:block">
                  {formatScoreDate(entry.timestamp)}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

export function PauseScreen({
  onResume,
  onRestart,
}: {
  onResume: () => void;
  onRestart: () => void;
}) {
  return (
    <OverlayShell>
      <h2 className="text-center font-display text-3xl font-extrabold text-primary md:text-4xl">
        Paused
      </h2>
      <div className="mt-6 flex flex-col gap-3 md:flex-row md:justify-center">
        <PrimaryButton onClick={onResume} ocid="game.resume_button">
          Resume
        </PrimaryButton>
        <SecondaryButton onClick={onRestart} ocid="game.restart_button">
          Restart
        </SecondaryButton>
      </div>
    </OverlayShell>
  );
}

export function GameOverScreen({
  score,
  officialScore,
  best,
  onPlayAgain,
  scores,
  boardLoading,
  boardUnavailable,
  highlightId,
  tampered,
  refused,
  refusalReason,
  refusalCatchIndex,
  onDismissCheat,
  name,
  onNameChange,
  onSave,
  saving,
  saved,
  saveError,
  canSave,
}: {
  score: number;
  officialScore: number | null;
  best: number;
  onPlayAgain: () => void;
  scores: ScoreBoardEntry[];
  boardLoading: boolean;
  boardUnavailable: boolean;
  highlightId: bigint | null;
  tampered: boolean;
  refused: boolean;
  refusalReason: string | null;
  refusalCatchIndex: number | null;
  onDismissCheat: () => void;
  name: string;
  onNameChange: (value: string) => void;
  onSave: () => void;
  saving: boolean;
  saved: boolean;
  saveError: string | null;
  canSave: boolean;
}) {
  const stopKeys = (e: React.KeyboardEvent) => e.stopPropagation();
  return (
    <OverlayShell>
      <h2 className="text-center font-display text-3xl font-extrabold text-primary md:text-4xl">
        Game Over
      </h2>
      {refused ? (
        <CheatPopout
          show
          onDismiss={onDismissCheat}
          reasonCode={refusalReason}
          catchIndex={refusalCatchIndex}
        />
      ) : (
        <p
          className="mt-4 text-center font-display text-lg font-bold text-card-foreground md:text-xl"
          data-ocid="game.official_score"
        >
          Official Score: {officialScore ?? score}
        </p>
      )}
      <p className="mt-1 text-center font-display text-base font-bold text-card-foreground md:text-lg">
        Best Score: {best}
      </p>

      {tampered ? (
        <p
          className="mt-4 rounded-xl bg-destructive/15 px-4 py-3 text-center font-display text-base font-extrabold text-destructive"
          data-ocid="game.tamper_banner"
        >
          Nice try! 🎅 Santa saw that.
        </p>
      ) : (
        <div className="mt-4 flex flex-col items-center gap-1">
          <label
            htmlFor="game-player-name"
            className="text-xs font-bold uppercase tracking-widest text-card-foreground/70"
          >
            Your name
          </label>
          <input
            id="game-player-name"
            type="text"
            maxLength={12}
            autoComplete="off"
            placeholder="Your name"
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            onKeyDown={stopKeys}
            onKeyUp={stopKeys}
            onKeyPress={stopKeys}
            disabled={saved}
            className="w-48 rounded-xl border border-input bg-background px-3 py-2 text-center font-display text-base font-bold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            data-ocid="game.name_input"
          />
          <button
            type="button"
            onClick={onSave}
            disabled={saving || saved || !canSave}
            className="btn-cartoon mt-2 min-h-[44px] w-48 bg-primary px-6 text-base text-primary-foreground disabled:opacity-60"
            data-ocid="game.save_score_button"
          >
            {saving ? "Saving…" : saved ? "Saved!" : "Save Score"}
          </button>
          {saveError && (
            <p
              className="mt-1 max-w-[16rem] text-center text-sm font-bold text-destructive"
              data-ocid="game.save_error"
            >
              {saveError}
            </p>
          )}
          {saved && (
            <p
              className="mt-1 text-center text-sm font-bold text-primary"
              data-ocid="game.save_success"
            >
              Score saved to the board!
            </p>
          )}
        </div>
      )}

      <TopScoresBoard
        scores={scores}
        loading={boardLoading}
        unavailable={boardUnavailable}
        highlightId={highlightId}
      />

      <div className="mt-5 flex justify-center">
        <PrimaryButton onClick={onPlayAgain} ocid="game.play_again_button" glow>
          Play Again
        </PrimaryButton>
      </div>
    </OverlayShell>
  );
}

/** "Sleigh Dash Bonus: +N" summary shown for a couple of seconds after the stage. */
export function SleighBonusBanner({ total }: { total: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
      <div
        className="animate-banner-pop rounded-3xl bg-primary px-8 py-5 text-center font-display text-2xl font-extrabold text-primary-foreground shadow-elevated md:text-4xl"
        data-ocid="game.sleigh_bonus_banner"
      >
        Sleigh Dash Bonus: +{total}
      </div>
    </div>
  );
}

export function LevelBanner({ text }: { text: string }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-1/3 z-20 flex justify-center">
      <div
        className="animate-banner-pop rounded-full bg-primary px-8 py-3 font-display text-2xl font-extrabold text-primary-foreground shadow-elevated md:text-3xl"
        data-ocid="game.level_banner"
      >
        {text}
      </div>
    </div>
  );
}

export function ComboFlash() {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[42%] z-20 flex justify-center">
      <div
        className="animate-banner-pop rounded-full bg-accent px-6 py-2 font-display text-xl font-extrabold text-accent-foreground shadow-elevated md:text-2xl"
        data-ocid="game.combo_flash"
      >
        Milk &amp; Cookies!
      </div>
    </div>
  );
}

/** Golden banner that flashes when a Cookie Storm begins. */
export function StormBanner() {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[30%] z-20 flex justify-center">
      <div
        className="animate-banner-pop rounded-full bg-primary px-8 py-3 font-display text-2xl font-extrabold tracking-wide text-primary-foreground shadow-elevated md:text-4xl"
        data-ocid="game.storm_banner"
      >
        COOKIE STORM!
      </div>
    </div>
  );
}

export function MusicHint() {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-[max(16px,env(safe-area-inset-bottom))] z-20 flex justify-center">
      <div
        className="animate-float-soft rounded-full bg-card/90 px-4 py-2 font-display text-sm font-bold text-card-foreground shadow-elevated"
        data-ocid="game.music_hint"
      >
        Tap for music 🎵
      </div>
    </div>
  );
}

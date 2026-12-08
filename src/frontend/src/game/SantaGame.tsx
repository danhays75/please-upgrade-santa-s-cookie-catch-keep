import { createActor } from "@/backend";
import { Hud } from "@/game/Hud";
import {
  ComboFlash,
  GameOverScreen,
  LevelBanner,
  MusicHint,
  PauseScreen,
  SleighBonusBanner,
  StartScreen,
} from "@/game/Overlays";
import {
  isAudioRunning,
  pauseMusic,
  playBell,
  playCackle,
  playCombo,
  playGameOver,
  playGrumble,
  playGulp,
  playLevelUp,
  playMunch,
  playPuff,
  playThud,
  playWhoosh,
  preloadCheatJingles,
  resumeMusic,
  setBellMode,
  setMusicEnabled,
  setMusicTempo,
  setSoundEnabled,
  startMusic,
  stopMusic,
  unlockAudio,
} from "@/game/audio";
import {
  beginRound,
  clearRound,
  ensureRound,
  isRoundDead,
  rejectMessage,
  useSubmitRound,
  useTopScores,
  validateName,
} from "@/game/board";
import { GameEngine } from "@/game/engine";
import {
  loadBest,
  loadMusicOn,
  loadSoundOn,
  saveBest,
  saveMusicOn,
  saveSoundOn,
} from "@/game/storage";
import type { HudState } from "@/game/types";
import { useActor } from "@caffeineai/core-infrastructure";
import { useCallback, useEffect, useRef, useState } from "react";

const INITIAL_HUD: HudState = {
  phase: "start",
  mode: "rooftop",
  score: 0,
  level: 1,
  lives: 3,
  combo: 0,
  best: 0,
  banner: null,
  comboFlash: false,
  flash: 0,
};

/** True when a key event originates from a text-entry control. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === "input" ||
    tag === "textarea" ||
    tag === "select" ||
    target.isContentEditable
  );
}

export default function SantaGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [musicOn, setMusicOn] = useState<boolean>(() => loadMusicOn());
  const [soundOn, setSoundOn] = useState<boolean>(() => loadSoundOn());
  const [best, setBest] = useState<number>(() => loadBest());
  const [finalScore, setFinalScore] = useState(0);
  const [officialScore, setOfficialScore] = useState<number | null>(null);
  const [audioBlocked, setAudioBlocked] = useState(false);

  // High-score board state
  const topScores = useTopScores();
  const submitRound = useSubmitRound();
  const [playerName, setPlayerName] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [highlightId, setHighlightId] = useState<bigint | null>(null);
  const [tampered, setTampered] = useState(false);
  const [refused, setRefused] = useState(false);
  const [refusalReason, setRefusalReason] = useState<string | null>(null);
  const [refusalCatchIndex, setRefusalCatchIndex] = useState<number | null>(
    null,
  );
  const scores = topScores.data ?? [];
  const boardLoading = topScores.isLoading;
  const boardUnavailable = topScores.isError;

  const musicRef = useRef(musicOn);
  const soundRef = useRef(soundOn);
  musicRef.current = musicOn;
  soundRef.current = soundOn;

  // Actor for opening game sessions (board queries/mutations use their own).
  const { actor } = useActor(createActor);
  const actorRef = useRef<typeof actor>(null);
  actorRef.current = actor;

  // Engine setup
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new GameEngine(canvas, {
      onHud: (state) => setHud(state),
      onGameOver: (score, bestScore) => {
        setFinalScore(score);
        setBest(bestScore);
        saveBest(bestScore);
        const summary = engine.getRunSummary();
        setTampered(summary.tampered);
        playGameOver();
      },
      onLevelUp: () => playLevelUp(),
      onCatch: (kind) => {
        if (kind === "cookie") playMunch();
        else if (kind === "milk") playGulp();
      },
      onMiss: () => undefined,
      onCoal: () => playThud(),
      onCombo: () => playCombo(),
      onNewBest: () => undefined,
      onSleighStart: () => {
        setBellMode(true);
        playBell();
      },
      onSleighEnd: () => {
        setBellMode(false);
        playLevelUp();
      },
      onStormStart: () => setMusicTempo(1.18),
      onStormEnd: () => setMusicTempo(1),
      onVillainThrow: () => playWhoosh(),
      onVillainCackle: () => playCackle(),
      onVillainGrumble: () => playGrumble(),
    });
    engineRef.current = engine;
    engine.setBest(loadBest());

    const onResize = () => engine.resize();
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  // Unlock audio on the very first gesture anywhere (incl. Start screen),
  // then start music if enabled. Listeners are passive and never call
  // preventDefault, so they cannot swallow the Play / Pause / Resume clicks.
  useEffect(() => {
    let unlocked = false;
    const tryUnlock = () => {
      unlockAudio();
      if (musicRef.current) startMusic();
      // give the context a tick to resume, then check
      window.setTimeout(() => {
        const running = isAudioRunning();
        setAudioBlocked(!running);
        if (running && !unlocked) {
          unlocked = true;
          cleanup();
        }
      }, 120);
    };
    const cleanup = () => {
      window.removeEventListener("pointerdown", tryUnlock);
      window.removeEventListener("keydown", tryUnlock);
      window.removeEventListener("touchstart", tryUnlock);
    };
    window.addEventListener("pointerdown", tryUnlock, { passive: true });
    window.addEventListener("keydown", tryUnlock);
    window.addEventListener("touchstart", tryUnlock, { passive: true });

    return cleanup;
  }, []);

  const startGame = useCallback(() => {
    unlockAudio();
    // Warm the cheat jingles in the background so they play instantly later.
    preloadCheatJingles();
    setBellMode(false);
    setMusicTempo(1);
    if (musicRef.current) {
      resumeMusic();
      startMusic();
    }
    // Fresh run: clear the save UI and open a backend round at level 1.
    setSaved(false);
    setSaveError(null);
    setHighlightId(null);
    setTampered(false);
    setRefused(false);
    setRefusalReason(null);
    setRefusalCatchIndex(null);
    setPlayerName("");
    setOfficialScore(null);
    // Open the round now; board.ts keeps the promise so a fast game over can
    // await it before submitting (the backend validates against this start).
    // If it fails the run still plays — saving will then be refused.
    // Start the engine immediately with a local origin; once the backend round
    // resolves we re-anchor the event clock to the backend's own start time and
    // build the seeded drop schedule from the round's seed.
    engineRef.current?.start(Date.now());
    void beginRound(actorRef.current, 1).then((round) => {
      if (round) {
        engineRef.current?.setRoundOrigin(round.startedAtMs);
        engineRef.current?.setSeed(round.seed);
      }
    });
  }, []);

  // Submit the finished run's events to the backend (no sign-in required).
  const handleSaveScore = useCallback(async () => {
    if (saved || submitRound.isPending) return;
    const engine = engineRef.current;
    if (!engine) return;
    const summary = engine.getRunSummary();
    // Tampered runs never count — refuse locally.
    if (summary.tampered) {
      setTampered(true);
      setRefused(true);
      setRefusalReason("tampered");
      setRefusalCatchIndex(null);
      return;
    }
    const name = validateName(playerName);
    if (!name) {
      setSaveError("Use 2–12 letters, numbers or spaces.");
      return;
    }
    setSaveError(null);
    // Await the round opened at run start (or issue one now if it never
    // settled). This closes the race between a fast game over and the request.
    const round = await ensureRound(actorRef.current, 1);
    if (!round) {
      setSaveError("Board unavailable — try again later.");
      return;
    }
    const events = engine.getRunEvents();
    submitRound.mutate(
      { roundId: round.roundId, name, events },
      {
        onSuccess: (outcome) => {
          if (outcome.kind === "ok") {
            clearRound();
            setSaved(true);
            setHighlightId(outcome.entryId);
            // The backend's computed score is the official score.
            setOfficialScore(outcome.score);
            setBest(outcome.best);
            saveBest(outcome.best);
            engineRef.current?.setBest(outcome.best);
          } else if (outcome.kind === "rejected") {
            // Only drop the round when it can no longer be used; keep it for
            // rateLimited so the player can retry the same run.
            if (isRoundDead(outcome.reason)) clearRound();
            setSaveError(rejectMessage(outcome.reason));
            // A refused round shows a talking cheat pop-out in place of the
            // score (name/format errors are not refusals).
            if (
              outcome.reason !== "invalidName" &&
              outcome.reason !== "rateLimited"
            ) {
              setRefused(true);
              setRefusalReason(outcome.reason);
              // The backend reports a 1-based catch index for refusals that
              // concern a specific catch; other refusals show just the code.
              const catchCount = events.catches.length;
              const concernsCatch =
                outcome.reason === "impossibleCatchPosition" ||
                outcome.reason === "impossibleCatchHeight" ||
                outcome.reason === "duplicateCatch" ||
                outcome.reason === "impossibleItem" ||
                outcome.reason === "tooFast" ||
                outcome.reason === "unknownScheduleItem";
              setRefusalCatchIndex(
                concernsCatch && catchCount > 0 ? catchCount : null,
              );
            }
          } else {
            setSaveError("Board unavailable — try again later.");
          }
        },
        onError: () => setSaveError("Board unavailable — try again later."),
      },
    );
  }, [playerName, saved, submitRound]);

  // Restart from the Paused overlay starts a fresh run immediately (new
  // session, score 0, level 1, full lives, running, no overlay) — the same
  // fresh-run path as Play, so the previous backend session is never reused.
  const restartGame = useCallback(() => {
    startGame();
  }, [startGame]);

  // Pause is authoritative on the engine's own phase; music follows.
  const togglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const wasRunning = engine.isRunning();
    const next = engine.togglePause();
    if (wasRunning && next === "paused") pauseMusic();
    else if (next === "playing" || next === "sleigh") resumeMusic();
  }, []);

  const toggleMusic = useCallback(() => {
    setMusicOn((prev) => {
      const next = !prev;
      saveMusicOn(next);
      setMusicEnabled(next);
      if (next) {
        unlockAudio();
        startMusic();
      }
      return next;
    });
  }, []);

  const toggleSound = useCallback(() => {
    setSoundOn((prev) => {
      const next = !prev;
      saveSoundOn(next);
      setSoundEnabled(next);
      return next;
    });
  }, []);

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Never hijack keys while the player is typing (e.g. the name box).
      if (isTypingTarget(e.target)) return;
      const engine = engineRef.current;
      if (!engine) return;
      const key = e.key.toLowerCase();
      if (key === "arrowleft" || key === "a") {
        engine.setKey("left", true);
        e.preventDefault();
      } else if (key === "arrowright" || key === "d") {
        engine.setKey("right", true);
        e.preventDefault();
      } else if (key === " " || key === "p") {
        e.preventDefault();
        unlockAudio();
        togglePause();
      } else if (key === "enter") {
        e.preventDefault();
        if (hud.phase === "start" || hud.phase === "over") startGame();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      const key = e.key.toLowerCase();
      if (key === "arrowleft" || key === "a") engine.setKey("left", false);
      else if (key === "arrowright" || key === "d")
        engine.setKey("right", false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [hud.phase, startGame, togglePause]);

  // Pointer / touch controls on the play area
  const pointerToX = (clientX: number): number => {
    const canvas = canvasRef.current;
    if (!canvas) return 0;
    const rect = canvas.getBoundingClientRect();
    return clientX - rect.left;
  };

  const isPlaying = hud.phase === "playing" || hud.phase === "sleigh";

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPlaying) return;
    unlockAudio();
    e.currentTarget.setPointerCapture(e.pointerId);
    engineRef.current?.setPointer(pointerToX(e.clientX));
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPlaying) return;
    if (e.buttons === 0 && e.pointerType === "mouse") return;
    engineRef.current?.setPointer(pointerToX(e.clientX));
  };
  const onPointerUp = () => {
    engineRef.current?.setPointer(null);
  };

  // Prevent page scroll / zoom while playing
  useEffect(() => {
    const prevent = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };
    document.addEventListener("touchmove", prevent, { passive: false });
    return () => document.removeEventListener("touchmove", prevent);
  }, []);

  // Stop music when leaving the page
  useEffect(() => {
    return () => stopMusic();
  }, []);

  const showHud = hud.phase !== "start";

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-background"
      style={{ touchAction: "none" }}
      data-ocid="game.page"
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
        data-ocid="game.canvas_target"
      />

      <div
        className="absolute inset-0 z-0"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={onPointerUp}
      />

      {showHud && (
        <Hud
          hud={hud}
          musicOn={musicOn}
          soundOn={soundOn}
          onPause={togglePause}
          onToggleMusic={toggleMusic}
          onToggleSound={toggleSound}
        />
      )}

      {hud.banner && <LevelBanner text={hud.banner} />}
      {hud.comboFlash && isPlaying && <ComboFlash />}
      {hud.phase === "bonus" && (
        <SleighBonusBanner total={hud.sleighTotal ?? 0} />
      )}

      {hud.phase === "start" && (
        <StartScreen
          best={best}
          onPlay={startGame}
          scores={scores}
          boardLoading={boardLoading}
          boardUnavailable={boardUnavailable}
          highlightId={highlightId}
        />
      )}
      {hud.phase === "paused" && (
        <PauseScreen onResume={togglePause} onRestart={restartGame} />
      )}
      {hud.phase === "over" && (
        <GameOverScreen
          score={finalScore}
          officialScore={officialScore}
          best={best}
          onPlayAgain={startGame}
          scores={scores}
          boardLoading={boardLoading}
          boardUnavailable={boardUnavailable}
          highlightId={highlightId}
          tampered={tampered}
          refused={refused}
          refusalReason={refusalReason}
          refusalCatchIndex={refusalCatchIndex}
          onDismissCheat={() => setRefused(false)}
          name={playerName}
          onNameChange={setPlayerName}
          onSave={handleSaveScore}
          saving={submitRound.isPending}
          saved={saved}
          saveError={saveError}
          canSave={validateName(playerName) !== null}
        />
      )}

      {audioBlocked && musicOn && <MusicHint />}
    </div>
  );
}

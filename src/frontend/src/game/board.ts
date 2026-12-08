/**
 * Online family high-score board: round lifecycle, submission, and the React
 * Query hooks the game shell uses. Every backend call fails soft — if the
 * canister is unreachable the game still plays and the board shows a quiet
 * "Board unavailable" line.
 *
 * Scoring is backend-authoritative: the front end opens a round with
 * `startRound`, records only event types + times, and submits them with
 * `submitRound`. It never sends a score, total or multiplier.
 */
import { createActor } from "@/backend";
import type {
  Backend,
  CatchKind,
  CoalHit,
  PowerUpEvent,
  PowerUpKind,
  RejectReason,
  RoundSubmission,
  SantaSample,
  ScoreBoardEntry,
} from "@/backend";
import { idlFactory } from "@/declarations/backend.did";
import type { EncodedCatchEvent, RunEvents } from "@/game/types";
import { useActor } from "@caffeineai/core-infrastructure";
import { Actor } from "@icp-sdk/core/agent";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export type { ScoreBoardEntry };

export const TOP_SCORES_KEY = ["topScores"] as const;

/** A run's backend round, held in module state (never a window global). */
interface ActiveRound {
  roundId: string;
  /** Backend start time in epoch ms (from `startedAt` nanoseconds). */
  startedAtMs: number;
  level: number;
  /** The round's random seed (drives the shared drop schedule). */
  seed: bigint;
}

let activeRound: ActiveRound | null = null;

/**
 * The in-flight round request for the current run. The save handler awaits
 * this so a fast game over cannot race a not-yet-issued round.
 */
let pendingRound: Promise<ActiveRound | null> | null = null;

type BackendActor = ReturnType<typeof createActor> | null;

/** Convert a backend nanosecond timestamp to epoch milliseconds. */
function nsToMs(ns: bigint): number {
  return Number(ns / 1_000_000n);
}

/** Issue one round, retrying a couple of times on transient failure. */
async function issueRound(
  actor: BackendActor,
  level: number,
): Promise<ActiveRound | null> {
  if (!actor) return null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const round = await actor.startRound(BigInt(level));
      if (round.roundId) {
        activeRound = {
          roundId: round.roundId,
          startedAtMs: nsToMs(round.startedAt),
          level: Number(round.level),
          seed: round.seed,
        };
        return activeRound;
      }
    } catch {
      // fall through to retry
    }
    if (attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
    }
  }
  return null;
}

/**
 * Open a backend round for a run that is starting at `level`. Returns the
 * round (or null). The promise is also kept so the save handler can await it
 * even if the run ends before the request settles.
 */
export function beginRound(
  actor: BackendActor,
  level: number,
): Promise<ActiveRound | null> {
  activeRound = null;
  const promise = issueRound(actor, level);
  pendingRound = promise;
  return promise;
}

/**
 * Resolve the round for the current run, awaiting any in-flight request.
 * Returns null only when no round could be issued.
 */
export async function ensureRound(
  actor: BackendActor,
  level: number,
): Promise<ActiveRound | null> {
  if (activeRound?.roundId) return activeRound;
  if (pendingRound) {
    const round = await pendingRound;
    if (round) return round;
  }
  // No round was ever issued (actor was not ready at start): try once now.
  return beginRound(actor, level);
}

/** The round for the current run, or null when none was issued. */
export function currentRound(): ActiveRound | null {
  return activeRound;
}

/** Clear the stored round (after a save that consumed it). */
export function clearRound(): void {
  activeRound = null;
  pendingRound = null;
}

/** Trim + validate a player name: 2–12 letters, digits and spaces. */
export function validateName(raw: string): string | null {
  const name = raw.trim();
  if (name.length < 2 || name.length > 12) return null;
  if (!/^[A-Za-z0-9 ]+$/.test(name)) return null;
  return name;
}

/** Format a nanosecond backend timestamp as e.g. "Dec 5, 2026". */
export function formatScoreDate(timestamp: bigint): string {
  const date = new Date(Number(timestamp / 1_000_000n));
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** The single tamper message shown for any refused submission. */
export const TAMPER_MESSAGE = "Nice try! 🎅 Santa saw that.";

/** A specific, honest message for each backend rejection reason. */
export function rejectMessage(reason: RejectReason): string {
  switch (reason) {
    case "invalidName":
      return "Use 2–12 letters, numbers or spaces.";
    case "rateLimited":
      return "Too many saves just now — wait a minute and try again.";
    default:
      // Unknown/used round, second submit, impossible timing/items/rate and
      // the points-per-second cap all read as tampering.
      return TAMPER_MESSAGE;
  }
}

/** True when a rejection means the round is gone and must be cleared. */
export function isRoundDead(reason: RejectReason): boolean {
  return (
    reason === "unknownRound" ||
    reason === "roundUsed" ||
    reason === "unknownSession" ||
    reason === "sessionUsed"
  );
}

export function useTopScores() {
  const { actor, isFetching } = useActor(createActor);
  return useQuery({
    queryKey: TOP_SCORES_KEY,
    queryFn: async (): Promise<ScoreBoardEntry[]> => {
      if (!actor) return [];
      return actor.getTopScores();
    },
    enabled: !!actor && !isFetching,
    staleTime: 15_000,
    retry: 1,
  });
}

export interface SubmitRoundInput {
  roundId: string;
  name: string;
  events: RunEvents;
}

export type SubmitRoundOutcome =
  | {
      kind: "ok";
      score: number;
      rank: number;
      best: number;
      isPersonalBest: boolean;
      entryId: bigint;
    }
  | { kind: "rejected"; reason: RejectReason }
  | { kind: "unavailable" };

/**
 * The Candid-encoded `RoundSubmission` the generated IDL expects on the wire:
 * `catches` carry the explicit `[] | [bigint]` option so a real schedule index
 * of 0 is sent as `[0n]` (the generated wrapper's truthiness test drops `0n`).
 */
interface EncodedRoundSubmission extends Omit<RoundSubmission, "catches"> {
  catches: EncodedCatchEvent[];
}

/**
 * Map the recorded event log to the backend's Candid event shapes. Catches are
 * encoded with an explicit `[] | [bigint]` option so a real schedule index of 0
 * is sent as `[0n]`; the generated wrapper's truthiness test would drop `0n`.
 */
function toSubmission(input: SubmitRoundInput): EncodedRoundSubmission {
  const catches: EncodedCatchEvent[] = input.events.catches.map((c) => ({
    kind: { [c.kind]: null } as unknown as CatchKind,
    atMs: BigInt(Math.max(0, Math.round(c.atMs))),
    scheduleIndex:
      c.scheduleIndex !== null && c.scheduleIndex !== undefined
        ? [BigInt(Math.max(0, Math.round(c.scheduleIndex)))]
        : [],
  }));
  const coalHits: CoalHit[] = input.events.coalHits.map((h) => ({
    atMs: BigInt(Math.max(0, Math.round(h.atMs))),
  }));
  const powerUps: PowerUpEvent[] = input.events.powerUps.map((p) => ({
    kind: p.kind as PowerUpKind,
    atMs: BigInt(Math.max(0, Math.round(p.atMs))),
  }));
  const xSamples: SantaSample[] = input.events.xSamples.map((s) => ({
    atMs: BigInt(Math.max(0, Math.round(s.atMs))),
    x: BigInt(Math.max(0, Math.round(s.x))),
  }));
  return {
    roundId: input.roundId,
    name: input.name,
    catches,
    coalHits,
    powerUps,
    xSamples,
  };
}

/**
 * The generated `Backend` wrapper keeps its raw `ActorSubclass` in a private
 * field. `Actor.agentOf` / `Actor.canisterIdOf` need that raw actor, so read it
 * through a narrow structural view (never a cast of the actor's method surface).
 */
interface BackendWithRawActor {
  actor: Parameters<typeof Actor.agentOf>[0];
}

/**
 * Build an actor from the generated IDL factory so `submitRound` receives the
 * already-encoded `[] | [bigint]` option (the generated wrapper would drop 0n).
 * The IDL is generated, so this is not a hand-written canister surface; the
 * agent and canister id come from the generated actor's public accessors.
 */
function createIdlActor(backend: NonNullable<BackendActor>): Backend {
  const raw = (backend as unknown as BackendWithRawActor).actor;
  const agent = Actor.agentOf(raw);
  const canisterId = Actor.canisterIdOf(raw);
  return Actor.createActor<Backend>(idlFactory, { agent, canisterId });
}

/**
 * Submit through the IDL actor. The generated `Backend.submitRound` types its
 * argument as `RoundSubmission`; the IDL actor accepts the wire-encoded shape,
 * so this helper widens only that one argument (never the actor itself).
 */
function submitEncoded(
  idlActor: Backend,
  submission: EncodedRoundSubmission,
): ReturnType<Backend["submitRound"]> {
  const submit = idlActor.submitRound as unknown as (
    s: EncodedRoundSubmission,
  ) => ReturnType<Backend["submitRound"]>;
  return submit(submission);
}

/**
 * Build the typed submission. `scheduleIndex` is set only when the recorded
 * index is a real number (0 included), so schedule index 0 is sent as `?0` and
 * an index-less catch omits the field (Candid `null`).
 */
export function useSubmitRound() {
  const { actor } = useActor(createActor);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      input: SubmitRoundInput,
    ): Promise<SubmitRoundOutcome> => {
      if (!actor) return { kind: "unavailable" };
      try {
        const result = await submitEncoded(
          createIdlActor(actor),
          toSubmission(input),
        );
        if (result.__kind__ === "ok") {
          return {
            kind: "ok",
            score: Number(result.ok.entry.score),
            rank: Number(result.ok.rank),
            best: Number(result.ok.best),
            isPersonalBest: result.ok.isPersonalBest,
            entryId: result.ok.entry.id,
          };
        }
        return { kind: "rejected", reason: result.rejected };
      } catch {
        return { kind: "unavailable" };
      }
    },
    onSuccess: (outcome) => {
      if (outcome.kind === "ok") {
        void queryClient.invalidateQueries({ queryKey: TOP_SCORES_KEY });
      }
    },
  });
}

import { createActor } from "@/backend";
import type { GameSettings, RefusalEntry } from "@/backend";
import { useActor } from "@caffeineai/core-infrastructure";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, LogOut, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

const SETTINGS_KEY = ["gameSettings"] as const;
const TOP_SCORES_KEY = ["topScores"] as const;
const REFUSALS_KEY = ["recentRefusals"] as const;

/** Format a backend nanosecond timestamp as a short local time. */
function formatRefusalTime(atMs: bigint): string {
  const date = new Date(Number(atMs / 1_000_000n));
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

interface SettingsDraft {
  pointsPerSecondCap: string;
  maxSubmissionsPerMinute: string;
  maxSessionsPerMinute: string;
  maxScoreEntries: string;
  topScoresLimit: string;
}

const EMPTY_DRAFT: SettingsDraft = {
  pointsPerSecondCap: "",
  maxSubmissionsPerMinute: "",
  maxSessionsPerMinute: "",
  maxScoreEntries: "",
  topScoresLimit: "",
};

function toDraft(settings: GameSettings): SettingsDraft {
  return {
    pointsPerSecondCap: settings.pointsPerSecondCap.toString(),
    maxSubmissionsPerMinute: settings.maxSubmissionsPerMinute.toString(),
    maxSessionsPerMinute: settings.maxSessionsPerMinute.toString(),
    maxScoreEntries: settings.maxScoreEntries.toString(),
    topScoresLimit: settings.topScoresLimit.toString(),
  };
}

const FIELDS: Array<{ key: keyof SettingsDraft; label: string }> = [
  { key: "pointsPerSecondCap", label: "Points per second cap" },
  { key: "maxSubmissionsPerMinute", label: "Max submissions / minute" },
  { key: "maxSessionsPerMinute", label: "Max sessions / minute" },
  { key: "maxScoreEntries", label: "Max score entries" },
  { key: "topScoresLimit", label: "Top scores limit" },
];

/**
 * Owner-only controls. Rendered only when the signed-in caller is the admin.
 * Compact and collapsible so it never disturbs the game layout.
 */
export function AdminPanel({ onSignOut }: { onSignOut: () => void }) {
  const { actor, isFetching } = useActor(createActor);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<SettingsDraft>(EMPTY_DRAFT);
  const [clearMessage, setClearMessage] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const settingsQuery = useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: async (): Promise<GameSettings | null> => {
      if (!actor) return null;
      return actor.getGameSettings();
    },
    enabled: !!actor && !isFetching,
    staleTime: 30_000,
    retry: 1,
  });

  // Seed the editable draft once from the loaded settings (never overwrite typing).
  useEffect(() => {
    if (settingsQuery.data) setDraft(toDraft(settingsQuery.data));
  }, [settingsQuery.data]);

  // Recent refusals: admin-only query, refreshed whenever the panel opens.
  const refusalsQuery = useQuery({
    queryKey: REFUSALS_KEY,
    queryFn: async (): Promise<RefusalEntry[]> => {
      if (!actor) return [];
      return actor.getRecentRefusals();
    },
    enabled: !!actor && !isFetching && open,
    staleTime: 0,
    retry: 1,
  });

  useEffect(() => {
    if (open) void queryClient.invalidateQueries({ queryKey: REFUSALS_KEY });
  }, [open, queryClient]);

  const clearScores = useMutation({
    mutationFn: async () => {
      if (!actor) throw new Error("Backend is not ready");
      return actor.clearScores();
    },
    onSuccess: (result) => {
      if (result.__kind__ === "ok") {
        setClearMessage("Board cleared");
        void queryClient.invalidateQueries({ queryKey: TOP_SCORES_KEY });
      } else {
        setClearMessage("Only the owner can do that");
      }
    },
    onError: () => setClearMessage("Only the owner can do that"),
  });

  const saveSettings = useMutation({
    mutationFn: async (settings: GameSettings) => {
      if (!actor) throw new Error("Backend is not ready");
      return actor.setGameSettings(settings);
    },
    onSuccess: (result) => {
      if (result.__kind__ === "ok") {
        setSaveMessage("Settings saved");
        setSaveError(null);
        void queryClient.invalidateQueries({ queryKey: SETTINGS_KEY });
      } else if (result.__kind__ === "invalidSettings") {
        setSaveMessage(null);
        setSaveError(result.invalidSettings);
      } else {
        setSaveMessage(null);
        setSaveError("Only the owner can do that");
      }
    },
    onError: () => {
      setSaveMessage(null);
      setSaveError("Could not save settings. Please try again.");
    },
  });

  const handleSave = () => {
    setSaveMessage(null);
    setSaveError(null);
    const parsed: GameSettings = {
      pointsPerSecondCap: BigInt(draft.pointsPerSecondCap || "0"),
      maxSubmissionsPerMinute: BigInt(draft.maxSubmissionsPerMinute || "0"),
      maxSessionsPerMinute: BigInt(draft.maxSessionsPerMinute || "0"),
      maxScoreEntries: BigInt(draft.maxScoreEntries || "0"),
      topScoresLimit: BigInt(draft.topScoresLimit || "0"),
    };
    saveSettings.mutate(parsed);
  };

  return (
    <section
      className="hud-panel pointer-events-auto w-[min(92vw,20rem)] overflow-hidden text-foreground shadow-elevated"
      data-ocid="admin.panel"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-4 py-2.5 font-display text-sm font-extrabold uppercase tracking-widest text-accent transition-smooth hover:bg-secondary/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        data-ocid="admin.toggle"
      >
        <span>Admin</span>
        {open ? (
          <ChevronUp className="h-4 w-4" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="space-y-4 border-t border-border/60 px-4 pb-4 pt-3">
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                setClearMessage(null);
                clearScores.mutate();
              }}
              disabled={clearScores.isPending}
              className="btn-cartoon flex min-h-[40px] w-full items-center justify-center gap-2 bg-destructive px-4 text-sm text-destructive-foreground disabled:opacity-60"
              data-ocid="admin.clear_button"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {clearScores.isPending ? "Clearing…" : "Clear board"}
            </button>
            {clearMessage && (
              <p
                className={`text-center text-xs font-bold ${
                  clearMessage === "Board cleared"
                    ? "text-success"
                    : "text-destructive"
                }`}
                data-ocid="admin.clear_message"
              >
                {clearMessage}
              </p>
            )}
          </div>

          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              handleSave();
            }}
          >
            <h3 className="font-display text-xs font-extrabold uppercase tracking-widest text-muted-foreground">
              Game settings
            </h3>
            {FIELDS.map((field) => (
              <label
                key={field.key}
                className="flex items-center justify-between gap-2 text-xs font-bold text-foreground/90"
              >
                <span className="min-w-0 flex-1">{field.label}</span>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={draft[field.key]}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      [field.key]: e.target.value,
                    }))
                  }
                  className="w-20 rounded-lg border border-input bg-background px-2 py-1 text-right font-mono text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  data-ocid={`admin.settings_input.${field.key}`}
                />
              </label>
            ))}
            <button
              type="submit"
              disabled={saveSettings.isPending}
              className="btn-cartoon min-h-[40px] w-full bg-primary px-4 text-sm text-primary-foreground disabled:opacity-60"
              data-ocid="admin.save_button"
            >
              {saveSettings.isPending ? "Saving…" : "Save settings"}
            </button>
            {saveMessage && (
              <p
                className="text-center text-xs font-bold text-success"
                data-ocid="admin.save_success"
              >
                {saveMessage}
              </p>
            )}
            {saveError && (
              <p
                className="text-center text-xs font-bold text-destructive"
                data-ocid="admin.save_error"
              >
                {saveError}
              </p>
            )}
          </form>

          <section className="space-y-2" data-ocid="admin.refusals_section">
            <h3 className="font-display text-xs font-extrabold uppercase tracking-widest text-muted-foreground">
              Recent refusals
            </h3>
            {refusalsQuery.isLoading ? (
              <p
                className="text-center text-xs text-muted-foreground"
                data-ocid="admin.refusals_loading"
              >
                Loading refusals…
              </p>
            ) : refusalsQuery.isError ? (
              <p
                className="text-center text-xs font-bold text-destructive"
                data-ocid="admin.refusals_error"
              >
                Could not load refusals.
              </p>
            ) : (refusalsQuery.data ?? []).length === 0 ? (
              <p
                className="text-center text-xs text-muted-foreground"
                data-ocid="admin.refusals_empty_state"
              >
                No refusals yet.
              </p>
            ) : (
              <ul
                className="max-h-56 space-y-1 overflow-y-auto rounded-lg bg-background/60 p-1"
                data-ocid="admin.refusals_list"
              >
                {(refusalsQuery.data ?? []).slice(0, 20).map((entry, i) => (
                  <li
                    key={`${entry.atMs.toString()}-${i}`}
                    className="rounded-md px-2 py-1 text-xs text-foreground/90"
                    data-ocid={`admin.refusal_row.${i + 1}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate font-mono font-bold text-foreground">
                        {entry.reason}
                      </span>
                      <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                        {formatRefusalTime(entry.atMs)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-muted-foreground">
                      <span>
                        Index:{" "}
                        {entry.index !== undefined && entry.index !== null
                          ? Number(entry.index)
                          : "—"}
                      </span>
                      <span>Catches: {Number(entry.catches)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <button
            type="button"
            onClick={onSignOut}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-border bg-secondary/40 px-4 text-sm font-bold text-foreground transition-smooth hover:bg-secondary/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            data-ocid="admin.sign_out_button"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign out
          </button>
        </div>
      )}
    </section>
  );
}

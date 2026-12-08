import { createActor } from "@/backend";
import { AdminPanel } from "@/components/AdminPanel";
import SantaGame from "@/game/SantaGame";
import { useActor } from "@caffeineai/core-infrastructure";
import { useInternetIdentity } from "@caffeineai/core-infrastructure";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LogIn } from "lucide-react";
import { useEffect, useState } from "react";

const ADMIN_KEY = ["callerIsAdmin"] as const;

/**
 * Small, unobtrusive owner entry point. Everyone plays signed out; only the
 * owner signs in with Internet Identity to reach the admin panel.
 */
function OwnerAccess() {
  const { identity, login, clear, isInitializing, isLoggingIn, isLoginError } =
    useInternetIdentity();
  const { actor, isFetching } = useActor(createActor);
  const queryClient = useQueryClient();
  const [initDone, setInitDone] = useState(false);

  const authenticated = !!identity && !identity.getPrincipal().isAnonymous();

  // Once signed in, initialize access control (idempotent) then read admin status.
  useEffect(() => {
    if (!authenticated || !actor || isFetching || initDone) return;
    let cancelled = false;
    void (async () => {
      try {
        await actor._initialize_access_control();
      } catch {
        // Idempotent init may already be done; continue to the admin check.
      }
      if (!cancelled) setInitDone(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [authenticated, actor, isFetching, initDone]);

  const adminQuery = useQuery({
    queryKey: ADMIN_KEY,
    queryFn: async (): Promise<boolean> => {
      if (!actor) return false;
      return actor.isCallerAdmin();
    },
    enabled: authenticated && !!actor && !isFetching && initDone,
    staleTime: 30_000,
    retry: 1,
  });

  const isAdmin = adminQuery.data === true;

  const handleSignOut = () => {
    void queryClient.cancelQueries();
    queryClient.clear();
    setInitDone(false);
    clear();
  };

  if (!authenticated) {
    return (
      <div className="pointer-events-auto">
        <button
          type="button"
          onClick={() => login()}
          disabled={isInitializing || isLoggingIn}
          className="flex min-h-[36px] items-center gap-1.5 rounded-full border border-border/60 bg-secondary/50 px-3 py-1.5 text-xs font-bold text-foreground/80 backdrop-blur transition-smooth hover:bg-secondary/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
          data-ocid="owner.sign_in_button"
        >
          <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
          {isLoggingIn ? "Signing in…" : "Owner sign in"}
        </button>
        {isLoginError && (
          <p
            className="mt-1 max-w-[12rem] text-right text-[11px] font-bold text-destructive"
            data-ocid="owner.sign_in_error"
          >
            Sign-in did not complete. Please try again.
          </p>
        )}
      </div>
    );
  }

  if (adminQuery.isLoading || !initDone) {
    return (
      <output
        className="pointer-events-auto rounded-full border border-border/60 bg-secondary/50 px-3 py-1.5 text-xs font-bold text-foreground/80 backdrop-blur"
        data-ocid="owner.loading_state"
      >
        Checking owner…
      </output>
    );
  }

  if (isAdmin) {
    return <AdminPanel onSignOut={handleSignOut} />;
  }

  return (
    <div
      className="hud-panel pointer-events-auto flex items-center gap-3 px-3 py-2 text-xs font-bold text-foreground"
      data-ocid="owner.not_admin"
    >
      <span>Not the owner</span>
      <button
        type="button"
        onClick={handleSignOut}
        className="rounded-lg border border-border bg-secondary/40 px-2.5 py-1 font-bold text-foreground transition-smooth hover:bg-secondary/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        data-ocid="owner.sign_out_button"
      >
        Sign out
      </button>
    </div>
  );
}

export default function App() {
  return (
    <div className="relative h-full w-full">
      <SantaGame />
      <div className="pointer-events-none absolute right-3 top-3 z-40 flex justify-end">
        <OwnerAccess />
      </div>
    </div>
  );
}

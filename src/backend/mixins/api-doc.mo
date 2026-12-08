mixin () {
  public query func getApiDoc() : async Text {
    "# Santa's Cookie Catch — Backend API\n" #
    "\n" #
    "## Purpose\n" #
    "\n" #
    "This canister is the backend for **Santa's Cookie Catch**, a client-side canvas game. The game itself (rendering, controls, artwork, music, sound, the Coal Monster, power-ups, Cookie Storm, Sleigh Dash, pause/resume) runs in the browser. The backend is the **authority for scoring**: it issues each round with a random seed, the game builds its whole drop schedule from that seed, and at round end the browser sends only a record of what happened. The backend replays the seeded schedule, validates the record, computes the official score from its own point table, and keeps the online high-score board.\n" #
    "\n" #
    "- **Round lifecycle** — `startRound` issues a single-use round id, a random seed and records the backend's own start time.\n" #
    "- **Seeded schedule** — the drop schedule (item kind, spawn time, spawn x, fall speed by level, Coal Monster throws) is generated from the seed by a deterministic PRNG shared by front end and backend, so the backend regenerates exactly what was dropped.\n" #
    "- **Event-only submission** — `submitRound` accepts only the round id, the player name, Santa's x samples, the ordered catches (schedule index + ms since start), coal hits, and the power-up/bonus entries with their times. It never accepts points, totals or multipliers.\n" #
    "- **Backend scoring** — all point values and combo/bonus rules live in the backend; the frontend's running score is a display-only estimate.\n" #
    "- **Replay + validation** — impossible or inconsistent submissions are rejected without saving.\n" #
    "- **Owner admin** — only the owner signed in with Internet Identity as admin can change game settings or clear the board.\n" #
    "- **OQL data exposure** — `schema()` and `execute()` query endpoints over the score board.\n" #
    "- **API documentation** — `getApiDoc()` returns this document.\n" #
    "\n" #
    "## Authentication\n" #
    "\n" #
    "- **Playing and saving scores needs no sign-in.** `startRound`, `submitRound`, `getTopScores` and `getGameSettings` are callable by any caller, including anonymous ones.\n" #
    "- **Admin methods require sign-in.** `setGameSettings` and `clearScores` require the caller to be the admin principal; everyone else receives `#unauthorized`.\n" #
    "- Sign-in uses **Internet Identity**. The frontend pins a derivation origin; an agent that already holds the user's Internet Identity authorization derives the correct per-app principal against that origin (for example `icp identity link web <name> --app <host>`). Such a delegation acts with the user's full authority in this app until it expires.\n" #
    "- A principal that never signed in through this app's frontend is **unregistered**, even if it belongs to the app owner. A principal derived against a different origin is a different principal than the one the frontend registered.\n" #
    "\n" #
    "## Authorization\n" #
    "\n" #
    "- `_initialize_access_control()` — call once as a signed-in caller to bootstrap the role system. The **first** caller to initialize becomes the **admin**; subsequent callers receive the default `user` role. Call it before any role-guarded call.\n" #
    "- `getCallerUserRole()` — returns the caller's role (`#admin`, `#user`, or `#guest` for anonymous/unregistered callers).\n" #
    "- `isCallerAdmin()` — returns `true` only for the admin principal.\n" #
    "- `assignCallerUserRole(user, role)` — admin-only; assigns a role to another principal. Non-admin callers are rejected.\n" #
    "- `_internet_identity_sign_in_start()` / `_internet_identity_sign_in_finish(...)` — Internet Identity sign-in flow helpers used by the frontend.\n" #
    "\n" #
    "## Round lifecycle and scoring endpoints\n" #
    "\n" #
    "- `startRound(level : Nat) : StartRoundResult` — starts a round. Returns `{ roundId : Text; startedAt : Int; level : Nat; seed : Nat64 }`. `startedAt` is the backend's own `Time.now()` in nanoseconds; the backend measures elapsed time from it. `seed` is a random `Nat64` the whole drop schedule is derived from. Each call issues a fresh single-use round id.\n" #
    "- `submitRound(submission : RoundSubmission) : SubmitRoundResult` — submits a finished round. `RoundSubmission` is `{ roundId : Text; name : Text; catches : [CatchEvent]; coalHits : [CoalHit]; powerUps : [PowerUpEvent]; xSamples : [SantaSample] }`. `CatchEvent` is `{ scheduleIndex : ?Nat; kind : CatchKind; atMs : Nat }`; `CoalHit` is `{ atMs : Nat }`; `PowerUpEvent` is `{ kind : PowerUpKind; atMs : Nat }`; `SantaSample` is `{ atMs : Nat; x : Nat }`. `atMs` is milliseconds since the round start. `scheduleIndex` is **optional**: rooftop catches (cookie, milk, goldenCookie, coal) carry the schedule index of the seeded item they caught; zipline-elf sacks and Sleigh Dash star/present treats carry `null` (they are not part of the rooftop schedule). The backend validates the submission, replays the seeded schedule, computes the official score and saves it. On success returns `#ok { entry; rank; best; isPersonalBest }`; on failure returns `#rejected` with a reason and saves nothing.\n" #
    "- `getRecentRefusals() : [RefusalEntry]` — admin-only query; the last 20 refused rounds, newest first. Returns `[]` for non-admins. `RefusalEntry` is `{ atMs : Nat; reason : Text; index : ?Nat; catches : Nat }`: `atMs` is the backend `Time.now()` (nanoseconds) at refusal, `reason` is the reject reason's tag name (for example `\"unknownScheduleItem\"`), `index` is the first catch's `scheduleIndex` when one was present, and `catches` is the number of catches in the refused submission.\n" #
    "- `getTopScores() : [ScoreBoardEntry]` — query; the best `topScoresLimit` (20) ranked entries `{ rank; id; name; score; level; timestamp }`, rank starting at 1.\n" #
    "- `getGameSettings() : GameSettings` — query; the current tunable settings.\n" #
    "- `setGameSettings(settings : GameSettings) : AdminResult` — admin only; replaces the tunable settings. Returns `#unauthorized` for non-admins and `#invalidSettings(msg)` for invalid values.\n" #
    "- `clearScores() : AdminResult` — admin only; clears the board. Returns `#unauthorized` for non-admins.\n" #
    "\n" #
    "## Seeded schedule and PRNG\n" #
    "\n" #
    "The drop schedule is generated from the round seed with a mulberry32 PRNG over 32-bit unsigned integers. The initial state is `s0 = (low32(seed) XOR high32(seed))`, or `0x9E3779B9` when that is 0. Each `next()` adds `0x6D2B79F5`, then applies the standard mulberry32 mixing. The stream is consumed strictly in generation order: for each entry a kind roll, a spawn-x draw, and (for a Coal Monster throw) a throw-offset draw and a sign draw. Spawn cadence is `max(380, 1100 - (level-1)*90)` ms, multiplied by 1.6 while a Snow Globe is active and 0.45 while a Cookie Storm is active (windows derived from the schedule's own power-up entries). Fall speed is fixed by level. The frontend implements the identical PRNG and order, so the backend regenerates exactly what was dropped.\n" #
    "\n" #
    "## Backend scoring rules\n" #
    "\n" #
    "The official score is computed from the ordered catch list and the bonus-stage entries:\n" #
    "\n" #
    "- **Cookie** = 10 points, **Milk** = 15 points.\n" #
    "- **Combo doubling** — a catch that alternates the previous treat kind (cookie then milk, or milk then cookie) raises the combo; while the combo is at least 1 the base is doubled (x2). Catching the same kind again, or catching coal, resets the combo.\n" #
    "- **Golden cookie** = a flat 50 points, never doubled. Scheduled golden cookies are allowed at any time (not only during a Cookie Storm).\n" #
    "- **Elf sack** = a flat 100 points; accepted from level 3 by game clock, no closer than 15 seconds apart.\n" #
    "- **Coal** = 0 points and resets the combo.\n" #
    "- **Cookie Storm** — entered when the combo reaches 10; lasts 8 seconds.\n" #
    "- **Sleigh Dash** — entered at every 4th level; lasts 20 seconds; sleigh stars score 25 and sleigh presents 50, summed and added when the dash ends. Sleigh star/present treats are accepted only inside a recorded Sleigh Dash window, at most 4 per second.\n" #
    "- **Level** = floor(elapsedSeconds / 30) + 1.\n" #
    "- **Rooftop kinds** — the seeded rooftop schedule produces only cookie, milk, goldenCookie and coal. Elf sacks and Sleigh Dash treats are not rooftop items and carry no `scheduleIndex`.\n" #
    "\n" #
    "## Validation and replay rules\n" #
    "\n" #
    "A submission is rejected (and nothing is saved) when:\n" #
    "\n" #
    "- the round id is unknown (`#unknownRound`) or already used (`#roundUsed`, which also covers a second submit for the same round);\n" #
    "- any catch, coal hit, power-up or sample time exceeds the backend-measured elapsed time since `startRound` plus 5 seconds of slack (`#impossibleTiming`);\n" #
    "- the total catch count exceeds the physical maximum for the elapsed time, or any rolling 5-second window exceeds the physical maximum, each with about 1.5x headroom (`#impossibleRate`);\n" #
    "- an item, power-up or bonus stage cannot occur at that time — for example an elf sack before level 3 or closer than 15 seconds to the previous elf sack, a sleigh star/present outside a recorded Sleigh Dash window, or a power-up before its first delay (`#impossibleItem`);\n" #
    "- a claimed rooftop catch is not a real schedule item of the claimed kind (`#unknownScheduleItem`), or the same schedule item is caught twice (`#duplicateCatch`);\n" #
    "- the item could not be at Santa's catch band at that time (`#impossibleCatchHeight`), or Santa's x was outside his catch width of the item (`#impossibleCatchPosition`);\n" #
    "- the x-sample record is absent (`#missingSamples`), or any sample x is outside the 0..960 reference space (`#impossibleCatchPosition`);\n" #
    "- the computed points-per-second exceeds the realistic cap `pointsPerSecondCap` (default 200, with the start-level factor) (`#pointsPerSecondCap`);\n" #
    "- the name is invalid (`#invalidName`);\n" #
    "- the caller exceeds the per-minute submission rate limit (`#rateLimited`).\n" #
    "\n" #
    "Every rejection maps to the same user-facing message: \"Nice try! 🎅 Santa saw that.\"\n" #
    "\n" #
    "## Units and encoding\n" #
    "\n" #
    "- **Score** is a `Nat` in game points.\n" #
    "- **Timestamps** (`startedAt`, `timestamp`) are nanoseconds since the Unix epoch from `Time.now()`, signed `Int`.\n" #
    "- **Event times** (`atMs`) are milliseconds since the round start, `Nat`.\n" #
    "- **Seed** is a `Nat64`.\n" #
    "- **Santa x** (`xSamples[].x`) is Santa's center x in whole CSS pixels.\n" #
    "- **Level** is a `Nat`.\n" #
    "- **CatchKind** is a Candid variant: `#cookie`, `#milk`, `#goldenCookie`, `#elfSack`, `#sleighStar`, `#sleighPresent`, `#coal`.\n" #
    "- **CatchEvent.scheduleIndex** is `?Nat`: present for rooftop catches (cookie, milk, goldenCookie, coal), `null` for elf sacks and sleigh treats.\n" #
    "- **PowerUpKind** is a Candid variant: `#present`, `#nose`, `#globe`, `#cookieStorm`, `#sleighDash`.\n" #
    "- **RejectReason** is a Candid variant: `#invalidName`, `#unknownSession`, `#sessionUsed`, `#tooFast`, `#rateLimited`, `#unknownRound`, `#roundUsed`, `#impossibleTiming`, `#impossibleItem`, `#impossibleRate`, `#pointsPerSecondCap`, `#unknownScheduleItem`, `#duplicateCatch`, `#impossibleCatchHeight`, `#impossibleCatchPosition`, `#impossibleSpeed`, `#missingSamples`. (`#impossibleSpeed` is retained in the variant for compatibility but is no longer produced: there is no speed check.)\n" #
    "- **SubmitRoundResult** is `#ok { entry : ScoreEntry; rank : Nat; best : Nat; isPersonalBest : Bool }` or `#rejected : RejectReason`.\n" #
    "- **AdminResult** is `#ok`, `#unauthorized`, or `#invalidSettings : Text`.\n" #
    "- **GameSettings** is `{ pointsPerSecondCap; maxSubmissionsPerMinute; maxSessionsPerMinute; maxScoreEntries; topScoresLimit }`, all `Nat`.\n" #
    "- `getApiDoc()` returns a UTF-8 `text` (Markdown). `schema()` returns a JSON `text`; `execute(query)` takes and returns JSON `text`.\n" #
    "\n" #
    "## Lifecycle and polling\n" #
    "\n" #
    "- A round is issued once by `startRound` and is valid until consumed by a single successful `submitRound` call. Reusing a consumed round is rejected.\n" #
    "- There is no long-running work or job to poll; every call returns synchronously with its result.\n" #
    "- `getTopScores`, `getGameSettings`, `schema`, `execute`, `getApiDoc`, `getCallerUserRole` and `isCallerAdmin` are `query` calls. Round, score, settings and role mutations are update calls.\n" #
    "\n" #
    "## Mutation retry safety\n" #
    "\n" #
    "- `startRound` is not idempotent: each call issues a new round id and seed.\n" #
    "- `submitRound` consumes its round on the first successful call; retrying the same `roundId` is rejected (`#roundUsed`) and does not double-save.\n" #
    "- `setGameSettings` overwrites the settings; repeating the same call is safe. `clearScores` is destructive and removes all stored scores.\n" #
    "- The legacy `saveScore(sessionId, name, score, level)` endpoint always rejects (`#tooFast`); a browser-supplied score can never be saved. Use `submitRound`.\n" #
    "- `_initialize_access_control()` only assigns the admin role on the first call; later calls do not change existing roles. `assignCallerUserRole()` overwrites the target's role.\n" #
    "- No endpoint moves funds, sends cycles, or performs destructive deletes other than `clearScores`.\n" #
    "\n" #
    "## Errors and gotchas\n" #
    "\n" #
    "- Rejected submissions are never saved; the player sees \"Nice try! 🎅 Santa saw that.\" in the UI.\n" #
    "- The official score is the backend-computed one; the frontend's running score is only a display estimate and is never sent.\n" #
    "- A score of 0, or one exceeding the points-per-second cap for the elapsed time at the round's start level, is rejected as `#pointsPerSecondCap`.\n" #
    "- The submission must include Santa's x samples (about every 100 ms); without them the replay cannot run and the round is rejected as `#missingSamples`. Every sample x must be within 0..960 (the reference space); there is no speed check, so touch play that jumps Santa toward the finger is accepted.\n" #
    "- Calling a role-guarded endpoint (for example `assignCallerUserRole`) as a non-admin traps with an authorization error; `setGameSettings` and `clearScores` instead return `#unauthorized`.\n" #
    "- The default `pointsPerSecondCap` is 200 and is tunable by the admin via `setGameSettings`.\n" #
    "- `execute()` with a malformed JSON query returns an error result rather than trapping where possible."
  };
};

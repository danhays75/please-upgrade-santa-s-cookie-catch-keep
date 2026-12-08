# Project Guidance

## User Preferences

- Bright, friendly cartoon style drawn with simple original shapes; no copyrighted characters or art.
- All audio generated in code with the Web Audio API; no outside music or audio files.
- Preview only: do not publish the app live.
- Preview only: never publish this app live unless the user asks.
- No copyrighted characters or art; use simple original shapes.
- No outside music or audio files; all sound generated in code.
- Keep everything that already works working when adding new features.
- Preview only: never publish the app live.
- Keep everything that works now, including the animated Santa.
- Preview only: never publish this app live.
- No copyrighted characters or art beyond the supplied images; use simple original shapes otherwise.
- No outside music or audio files; all sound is generated in code.
- Do not hot-link images; save them in the app's own front-end assets.
- If the supplied images cannot be downloaded, tell the user plainly instead of drawing substitutes.
- Load the supplied artwork at runtime from its cdn.openart.ai URLs (do not download or bundle it); keep the drawn art only as a fallback when an image fails to load.
- Santa is drawn only from the supplied Santa artwork images; never render a code-drawn or rigged Santa, not even as a fallback.
- Background music is the user's uploaded MP3 served from the app's own assets and looped seamlessly; sound effects stay code-generated.
- Preview drafts only unless the user asks to go live.
- Keep existing game behavior, artwork loading, music, power-ups, board, cheat protection and controls intact when adding features.
- Preview draft only unless the user asks to go live.
- Keep existing game behavior unchanged when only one element is being adjusted.
- Test on keyboard and phone touch.
- Preview draft only: never go live or publish to production unless the user asks.
- Keep version 16 gameplay, artwork, music and the Coal Monster unchanged when making security fixes.
- Preview drafts only unless the user explicitly asks to go live.
- Keep the backend as the only source of points; never accept faked catches or faked point values.

## Accepted Requirements

[Filled after each deployed build — what the user asked for and the build delivered]

## Verified Commands

- **typecheck**: `mops check --fix && pnpm typecheck`
- **fix**: `mops check --fix && pnpm fix`
- **build**: `mops build && pnpm build`

## Learnings

- Santa width is derived from santaSize() (engine.ts ~L535); the coal hit test uses santaSize()*0.34 and must stay unchanged when retuning aim.
- The game needs no sign-in to play; only the owner signs in with Internet Identity for the admin panel.
- Sandbox has no outbound network, so CDN artwork does not load locally and procedural placeholders are drawn instead.
- Backend replay computes item y as SPAWN_Y + fallSpeed*elapsedMs/1000 in a 960x540 reference space; the canvas engine must spawn at refYToCanvas(SPAWN_Y) and fall at the schedule entry's fallSpeed, with the catch band mapped from SANTA_TOP±CATCH_BAND, or honest catches are rejected as #impossibleCatchHeight.
- A UI-local type named like a generated binding (e.g. SantaSample) fails the caffeine-bindings check; rename it (SantaXSample) and import the backend type from @/backend.
- Adding a field to a stable Motoko record type requires updating the pending migration's inlined type too, or the upgrade is blocked.
- The pause overlay offers only Resume and Restart; there is no Quit control, so e2e flows must use Restart to leave a paused game.
- The title-screen artwork report is a single status line ('Artwork: N of M images showing'); individual asset names are not rendered as text, so checks must target that line.
- Cheat pop-out audio priority is jingle CDN URL -> optional /assets/audio/cheat-{monster,santa,elf}.mp3 -> Web Speech, all inside playCheatJingle in game/audio.ts.
- Jingle preload happens in SantaGame startGame via preloadCheatJingles; music ducking uses duckMusicForJingle/restoreMusicAfterJingle and must be restored on end, dismissal, error and unmount.
- CheatPopout dismissal sets a dismissing state then notifies the parent after ~500ms so the slide-away transition is visible before unmount; the 10 s cap is a hard timer.
- The build sandbox has no outbound network, so CDN-hosted audio and images never load locally; the fallback path must stay robust.
- Backend replay compares Santa x to the schedule's reference-space spawnX: record samples with canvasXToRef, never canvas px, or wide viewports fail #impossibleCatchPosition.
- Record catch atMs from the item's reference-space y via the backend fall model (spawnAtMs + elapsed), not the wall clock, so frame drift or the magnet power-up never breaks #impossibleCatchHeight.
- The game has no Play button once a round is running; the start screen's Play only exists before the first round, so e2e flows must not press Play mid-round.
- Backend tests live in src/backend/test/*.test.mo and run with `mops test`; the `test` package is a dev-dependency in mops.toml.
- Both schedule generators (src/frontend/src/game/schedule.ts and src/backend/lib/schedule.mo) must keep identical PRNG draw order (kindRoll, spawnX, coal throwOffset+sign) or the replay rejects honest catches.
- CatchEvent.scheduleIndex is optional (?Nat / scheduleIndex?: bigint); omit the field for elf sacks and Sleigh Dash treats, never send -1 or 0 as a stand-in.
- The game runs on one play clock (engine elapsed, frozen on pause); items fall by y = refYToCanvas(SPAWN_Y + fallSpeed * (gameMs - spawnAtMs) / 1000).
- Refused rounds are logged to stable refusalState (last 20) and read by the admin-only getRecentRefusals query; migration 00000004 adds the state.
- src/frontend/src/backend.ts is a protected generated bindgen wrapper: edit/write is denied and it encodes optional Nat with a truthiness test, dropping BigInt 0n. To send schedule index 0, build a typed IDL actor from the generated idlFactory in src/frontend/src/declarations/backend.did.js (reusing Actor.agentOf/Actor.canisterIdOf of the useActor actor) and encode the option as [] | [bigint] with an explicit null/undefined check.
- The generated-bindings check rejects hand-written canister method surfaces and `as unknown` casts of the useActor actor; widen only the single method argument instead.
- During the sleigh/bonus phases the rooftop play clock (this.elapsed / atMs()) is frozen, so Sleigh Dash catch times must be dashStartAtMs + (SLEIGH.duration - sleighTimer) * 1000, clamped inside [start, start + 20000).
- Backend replay refuses rooftop-kind catches (#cookie/#milk/#goldenCookie/#coal) with scheduleIndex = null as #unknownScheduleItem; only #elfSack/#sleighStar/#sleighPresent may omit the index.
- Rounds.validate exercises replay/checkItems only; pointsPerSecondCap lives in scores-api submitRound, so backend round tests must not expect that check.

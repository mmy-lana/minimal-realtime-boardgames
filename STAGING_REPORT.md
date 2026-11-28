# Staging Verification Report — Realtime Online Half (BATCH-03)

**Date:** 2026-10-31
**Scope:** `.full-review.md` §13 BATCH-03 / §14 row "Online multiplayer (rooms/invites/replay/OCC/epoch)"
**Goal:** run the online half against the Supabase backend — replay-integrity gate adversarial test, OCC conflicts, epoch resets, invite lifecycle — or, with staging credentials unavailable, verify everything that IS possible (mocked paths, code contracts, the deep-link shape) and scope the rest to console-only with documented evidence.

**Verdict:** every offline-verifiable contract is now **runtime-verified** (not merely static), the **invite deep-link shape is resolved (INFO-002 closed)**, one latent provisioning defect was found and fixed (**STG-001**), and the genuinely network-dependent half is **honestly scoped to console-only** with a concrete staging script (§7).

---

## 1. Staging credentials status — console-only scoping

| Check | State | Method |
|---|---|---|
| `.env` / `.env.local` with Supabase credentials | **absent** | file listing (only `.env.example`) |
| `.env.example` values | localhost placeholder (`http://127.0.0.1:54321`, empty anon key) | read |
| `SUPABASE_DB_URL` / Supabase CLI / `psql` | **not available** in this environment | `which` probe |
| Live deployment backend (`minimal-realtime-boardgames.vercel.app`) | reachable, but it is **production**, not staging | read-only HTTP probes |

No staging credentials exist in the workspace. The only reachable Supabase project is the live production deployment's; writing adversarial test data (forged moves, OCC spam, reset churn) into production is **out of scope and unauthorized**. Per the batch's fallback instruction, the online half is scoped **console-only**, and everything verifiable without a live backend was verified below. **No writes were made to any live backend** — the live probes were read-only `GET`s.

## 2. Verification methods (state methods)

| ID | Method | State |
|---|---|---|
| M1 | Live HTTP probe (read-only) against the deployed site | executed |
| M2 | Mocked unit suites (`pnpm run test`, vitest) | executed, 383/383 |
| M3 | **Scratch-PostgreSQL runtime contract run**: `supabase/schema.sql` applied to a throwaway `postgres:16-alpine` container exactly as documented (`psql -f supabase/schema.sql`), with Supabase-mirroring roles (`anon`, `authenticated`) and the `supabase_realtime` publication; every RPC probe executed as role `anon` — the browser's role | executed; scratch in `/tmp/batch03-staging/` (`probes.sql`, `probes.out`) |
| M4 | Static code-contract reading (client `src/lib/sync.ts`, `src/hooks/useSupabaseRealtime.ts`, `src/components/game/RealtimeGameRoute.tsx`, `src/lib/seatStorage.ts` ↔ `supabase/schema.sql`) | executed |

M3 is a real runtime execution of the SQL/RPC half of the backend (seat authorization, OCC, epoch, RLS). It is **not** Supabase Realtime: the channel delivery and PostgREST layers cannot run outside a Supabase project and remain console-only (§7).

## 3. INFO-002 resolved — the invite deep-link shape

The review recorded `GET /room/abc` → Next 404 and could not confirm the URL scheme. It is now verified:

| Probe | Result | Method |
|---|---|---|
| Code contract | invite URL is `/{gameKind}/{roomId}` — route `src/app/[gameKind]/[roomId]/page.tsx`; lobby mints and navigates via `` router.push(`/${kind}/${roomId}`) `` (`src/components/lobby/GameLobby.tsx`) | M4 |
| `GET /tictactoe/batch03probe` (live) | **200**, renders the realtime join UI ("Joining the room…") | M1 |
| `GET /room/abc` (live) | **404** (app-level) | M1 |
| `GET /` (live) | 200 | M1 |

**Conclusion:** `/room/:id` was never the shape; the correct deep-link shape is `/{gameKind}/{roomId}` and it is live-verified end-to-end. INFO-002 is closed.

## 4. Area results

### 4.1 Invite lifecycle — **VERIFIED (runtime)** · two-browser E2E console-only

Probes (M3, all as `anon`); every observed value matched the client contract:

| Probe | Expected | Observed |
|---|---|---|
| `join_room` guest token on waiting room | `seated_white` + room activates + version bump | `seated_white`; `status=active`, `version=2` |
| Idempotent re-join, same token | `seated_white`, no state change | `seated_white` |
| Host opens own invite link (host token) | `seated_black` (the `seatStorage.ts` documented edge) | `seated_black` |
| Third token on active room | refused | `room_closed` |
| Third token on waiting room with white pre-seated | refused | `room_full` |
| Join nonexistent room | `room_not_found` | `room_not_found` |
| Join finished room (`won_black`) | `room_closed` | `room_closed` |

Mocked coverage (M2): `seat-storage.test.ts` (seat-token custody, host-own-link edge), `schema-audit.test.ts` (`join_room` exists with SECURITY DEFINER), `RealtimeGameRoute` join-code → user-facing message mapping (`room_full` / `room_not_found` / `room_closed`). **Console-only:** two browsers sharing a real invite URL over Supabase.

### 4.2 OCC conflicts — **VERIFIED (runtime)** · concurrent two-client race console-only

| Probe | Expected | Observed |
|---|---|---|
| Move with stale `p_expected_version` | `version_conflict` | `version_conflict` |
| Move with wrong seat token (correct version) | `unauthorized` | `unauthorized` |
| Legal move at current version | `success` + `version+1` + turn hand-off | `success`; `version 2→3`, `current_turn black→white` |
| Out-of-turn move | `unauthorized` | `unauthorized` |
| Ply submitted with the opponent's seat token | `unauthorized` | `unauthorized` |
| Reset RPC with stale version / non-seat token | `version_conflict` / `unauthorized` | both as expected |
| Lost-response retry of an already-landed move at the adopted version | no ply duplication; terminal refusal | `unauthorized`; move rows stayed 2 |

Code contracts (M4): both RPCs take the row `for update`, so concurrent submitters serialize and the loser sees `version_conflict`; the client conflict ladder (adopt version → backoff → retry → abandon + conflict flag after `SYNC_MAX_ATTEMPTS`) is mocked in `sync.test.ts` ("optimistic concurrency control", "conflict backoff" — incl. "sends the retry with the version it just adopted"). Note recorded for staging: the retry of an already-landed move terminates at `unauthorized` server-side (turn check precedes the idempotent insert); the client treats it as "a refusal rather than a race" and abandons the item with a banner reason — end-to-end behavior under induced packet loss is console-only (§7).

### 4.3 Epoch resets — **VERIFIED (runtime)** · realtime delivery console-only

| Probe | Expected | Observed |
|---|---|---|
| `submit_terminal_update(p_clear_history => true)` | `success`, `reset_epoch 0→1` | `success`; `reset_epoch=1`, `version=5` |
| Old move rows after reset | retained (append-only) | 2 rows untouched |
| First move after reset | stamped with new epoch, ply restarts | row `epoch=1, ply=1` |
| Per-epoch log shape | epoch 0: ply 1–2; epoch 1: ply 1 | exactly that |
| Reset claiming a winner (transition legitimacy) | `invalid_status` | `invalid_status` |
| Resign: loser declares winner | `success` | `success` (`won_black`, `winner=black`) |
| Resign declaring own win | `unauthorized` | `unauthorized` |
| Move on finished room | `room_inactive` | `room_inactive` |

Mocked coverage (M2): `realtime-epoch.test.ts` — "drops the proven baseline when a reset advances the epoch", "re-verifies against the new epoch and ignores the abandoned game's plies", "treats a move from a superseded epoch as not present"; `schema-audit.test.ts` — epoch columns, epoch stamping, reset advances epoch instead of clearing the log. **Console-only:** the `game_rooms` UPDATE Realtime event triggering client re-verification on a live channel.

### 4.4 Replay-integrity gate — envelope contracts **VERIFIED (runtime)** · adversarial session console-only

Server-side gate contracts (M3):

| Probe | Expected | Observed |
|---|---|---|
| Snapshot `kind` ≠ room kind | `invalid_payload_kind` | `invalid_payload_kind` |
| Snapshot > 8192 bytes | `payload_too_large` | `payload_too_large` |
| Move payload > 1024 bytes | `payload_too_large` | `payload_too_large` |
| Invented `p_passes_turn` on Tic-Tac-Toe (turn hijack) | `invalid_payload_kind` | `invalid_payload_kind` |
| Direct `INSERT` into `game_moves` (external forgery) | RLS-blocked | `ERROR: new row violates row-level security policy` |
| Board-rule-violating move from a **seated** client | accepted (client-authoritative by documented trust model) | `success` |

This yields the adversarial-surface analysis: **an outside forger cannot inject moves at all** (no `INSERT` policy on `game_moves` — proven at runtime). The only remaining adversary is a *seated* client submitting rule-violating but well-formed moves; the RPC layer deliberately does not check rules (schema trust model), so detection belongs to the receiving client's integrity gate — `verifyHistory` (snapshot vs replayed log divergence) and `replayMoves` (engine-rejected ply, wrong-mover line), whose adversarial cases are mocked in `factory.test.ts` ("reports a divergence when the snapshot does not match the move list", "throws, naming the ply, when the engine rejects a move", "throws when a recorded mover does not match the turn order") and folded correctly per `realtime-epoch.test.ts`. **Console-only:** a live two-client session with one seated attacker demonstrating the conflict dialog end-to-end.

### 4.5 Ledger enforcement (bonus) — **VERIFIED (runtime)**

The README's "Zero UPDATE Policies" claim was previously **static**-only; it is now runtime-proven: direct `UPDATE` on `game_rooms` and `UPDATE`/`DELETE` on `game_moves` as `anon` land nothing (state re-read unchanged: room `status=active` intact, ply values 1/2/1 intact), and direct `INSERT` into `game_moves` raises an RLS error. All mutations truly funnel through the three SECURITY DEFINER RPCs.

## 5. Defect found and fixed — STG-001 (schema fresh-install path)

**Finding (M3, discovered while provisioning the scratch backend):** `supabase/schema.sql`'s enum-rename migration block claims three "already correct" outcomes on re-run, but on a **fresh install** `ALTER TYPE … RENAME VALUE 'chess' TO 'hex'` raises SQLSTATE **22023 `invalid_parameter_value`** ("chess" is not an existing enum label) — not `undefined_object` as the comment claimed — which the exception handler did not catch. Consequence: applying the file with `ON_ERROR_STOP` or under transactional migration tooling aborts **before any table, policy, or RPC exists** (observed exit 3 on PG 16.15; same failure on PG 15.x — Supabase's major versions). Plain `psql -f` continued past it noisily, which is why the deployed project works.

**Fix (minimal):** also catch `invalid_parameter_value` in that block; the comment now states the real SQLSTATE. **Re-verified:** fresh DB apply under `ON_ERROR_STOP=1` → exit 0, zero errors; documented re-run (idempotency claim) → exit 0, zero errors; `schema-audit.test.ts` and the full suite stay green (383/383).

## 6. Summary state table (acceptance: documented evidence / state methods)

| BATCH-03 target | State | Method(s) |
|---|---|---|
| Invite lifecycle | VERIFIED (runtime, mocked) · 2-browser E2E console-only | M3, M2, M4 |
| OCC conflicts | VERIFIED (runtime, mocked) · concurrent race console-only | M3, M2, M4 |
| Epoch resets | VERIFIED (runtime, mocked) · realtime delivery console-only | M3, M2, M4 |
| Replay-integrity gate (adversarial) | envelope + forgery surface VERIFIED (runtime) · seated-attacker session console-only | M3, M2, M4 |
| Deep-link shape (INFO-002) | **VERIFIED live — resolved** | M1, M4 |
| Ledger/RLS claims (README) | VERIFIED (runtime, upgraded from static) | M3 |
| Supabase Realtime delivery half | **CONSOLE-ONLY** (no staging credentials) | — |

## 7. Console-only residual — what a staging run must still do

When staging credentials exist, run (against staging, never production):

1. **Two-browser invite lifecycle:** host creates a room in browser A, shares `/{gameKind}/{roomId}`; browser B joins via the link; verify seat colors, `seated_*` codes, and the `room_full` / `room_closed` user messages.
2. **Replay-gate adversarial session:** as a seated client, submit rule-violating moves (e.g. out-of-turn board writes via crafted payloads at the app layer); the receiving client must set `syncState='conflict'` and raise the invalid-state dialog.
3. **Lost-response retry race:** drop/delay the response of a successful `submit_turn_move` (proxy or DevTools) and confirm the queue's adopt→backoff→retry→abandon path converges without wedging the room (server-side terminal codes are now known: `version_conflict` → `unauthorized`).
4. **Concurrent OCC race:** both clients move simultaneously; exactly one `success`, the loser retries via the ladder.
5. **Epoch reset on a live channel:** RESET in one client; the other must drop its baseline, re-verify the new epoch, and ignore the abandoned game's plies via the `game_rooms` UPDATE event.
6. **Deployment config:** confirm the Supabase project's `supabase_realtime` publication contains `game_rooms` + `game_moves` and RLS is active via PostgREST (schema-side provisioning is now proven reproducible after STG-001).

## 8. Evidence

- Scratch harness: `/tmp/batch03-staging/` — `probes.sql` (33 labeled probes), `probes.out` (full transcript), `apply1.out` / `apply2.out` (clean fresh apply + idempotent re-run).
- Environment: `PostgreSQL 16.15` (alpine, Docker) for probes; `postgres:15-alpine` for STG-001 parity; roles `anon`/`authenticated` + publication `supabase_realtime` created before apply (the only Supabase-mirroring shims).
- Live probes (2026-10-31, read-only): `/` → 200; `/tictactoe/batch03probe` → 200 + "Joining the room…"; `/room/abc` → 404.
- Mocked suites: `pnpm run test` → 10 files, 383/383, exit 0 (before and after the STG-001 fix).

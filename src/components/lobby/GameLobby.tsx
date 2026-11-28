"use client";

/**
 * Phase 5.1 — the six-game selector matrix with the mode toggle.
 *
 * The mode control sits above the grid, not per card, because it is a
 * statement about the whole session: one device, one seat, either played
 * offline against nothing or joined to a room. Putting it on each card would
 * imply six independent choices when there is only one.
 *
 * Choosing a game navigates rather than starting work here, so the lobby owns
 * no session state at all. `offline_local` goes to `/[gameKind]`, where the
 * session is auto-instantiated in Dexie; `online_realtime` goes to
 * `/[gameKind]/[roomId]`, where a room id is minted once and shared.
 */

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";

import {
  GameKind,
  SessionMode,
  getGameMetadata,
  isGameKind,
  type GameMetadata,
} from "@/engine/types";
import { listSessionsByRecentActivity } from "@/lib/db";
import { seatColorKey, seatTokenKey, writeSessionValue } from "@/lib/seatStorage";
import { createId, createSeatToken, formatRelativeTime } from "@/lib/utils";
import { Badge } from "@/components/primitives/Badge";
import { ErrorBoundary } from "@/components/primitives/ErrorBoundary";
import { SegmentedControl } from "@/components/primitives/SegmentedControl";
import { NetworkIndicator } from "@/components/primitives/NetworkIndicator";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { useSyncQueue } from "@/hooks/useSyncQueue";

export interface GameLobbyProps {
  readonly games: readonly GameMetadata[];
  readonly initialMode: SessionMode;
}

const MODE_OPTIONS = [
  { value: "offline_local", label: "Local" },
  { value: "online_realtime", label: "Realtime" },
] as const satisfies readonly { value: SessionMode; label: string }[];

export function GameLobby({ games, initialMode }: GameLobbyProps): React.ReactElement {
  const router = useRouter();
  const [mode, setMode] = useState<SessionMode>(initialMode);
  const [pendingKind, setPendingKind] = useState<GameKind | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { isOnline, status } = useNetworkStatus();
  // A local session never reaches for the network, so the queue is drained
  // only while the lobby is actually offering realtime rooms.
  const { pendingCount, lastError: queueError } = useSyncQueue({ autoDrain: mode === "online_realtime" });

  const start = useCallback(
    (kind: GameKind) => {
      setError(null);
      if (mode === "offline_local") {
        setPendingKind(kind);
        router.push(`/${kind}`);
        return;
      }
      if (!isOnline) {
        setError("Realtime rooms need a connection. Reconnect, or switch to Local.");
        return;
      }
      setPendingKind(kind);
      const roomId = createId();
      const seat = createSeatToken();
      writeSessionValue(seatTokenKey(roomId), seat);
      writeSessionValue(seatColorKey(roomId), "black");

      // The room id and seat token are minted here but the `game_rooms` row is
      // written later, on the route's first load. Seeding the local session in
      // Dexie now closes that gap: without it the host navigates to a room
      // whose local record does not exist yet, and the route falls back to
      // building an empty session from scratch — which loses the host's own
      // seat token and, with it, the seat claim.
      //
      // Deliberately fire-and-forget and deliberately not awaited: the
      // navigation below is the player's action and must not be held hostage
      // to an IndexedDB write. A failure here costs a re-fetch, not a wrong
      // board, because the route treats the local record as a cache and
      // re-derives it from the server regardless.
      void (async () => {
        const { createGameSession } = await import("@/hooks/useGameSession");
        const { isLocalDbAvailable, putSession } = await import("@/lib/db");
        if (!isLocalDbAvailable()) return;
        const session = createGameSession({
          id: roomId,
          gameKind: kind,
          mode: "online_realtime",
          playerBlackToken: seat,
          playerWhiteToken: null,
          localSeat: "black",
        });
        await putSession(session);
      })();

      router.push(`/${kind}/${roomId}`);
    },
    [isOnline, mode, router]
  );

  const canStart = pendingKind === null;

  return (
    <div className="shell">
      {/* The club masthead. One oxblood rule, the house name, and the state of
          the table — nothing else belongs up here. */}
      <header className="masthead">
        <div className="measure flex items-center gap-3 py-3">
          <span className="brand-mark" aria-hidden="true">
            <BoardMark />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="brand-word">Minimal Board Games</h1>
            <span className="brand-note">Six rulesets · one device or one room</span>
          </div>
          <NetworkIndicator
            connection="idle"
            isOnline={isOnline}
            pendingCount={pendingCount}
            syncState="synced"
            className="shrink-0"
          />
        </div>
      </header>

      <main className="measure flex flex-1 flex-col gap-6 py-8 md:py-10">
        {/* The sheet's own title block: what this page is on the left, the one
            decision it asks for (where the match is played) on the right. The
            mode control is not per game because it is a statement about the
            whole session. */}
        <div className="flex flex-col gap-5 border-b border-rule pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 max-w-prose">
            <p className="label">The club sheet</p>
            <h2 className="mt-1 text-figure font-semibold tracking-tight text-ink">
              Pick a table
            </h2>
            <p className="lede mt-2 max-w-xl">
              Six classic rulesets, played hot-seat on this device or in a room you share with one
              opponent. Everything you play is saved locally first.
            </p>
          </div>

          <div className="w-full shrink-0 lg:max-w-xs">
            <SegmentedControl
              name="session-mode"
              label="Where to play"
              value={mode}
              onChange={(next) => {
                setMode(next);
                setError(null);
              }}
              options={MODE_OPTIONS}
              hint={
                mode === "offline_local"
                  ? "Played on this device. Moves are written to IndexedDB and never leave it."
                  : "Creates a room and subscribes to its Supabase Realtime channel. Share the link to invite an opponent."
              }
            />
          </div>
        </div>

        {mode === "online_realtime" && !isOnline ? (
          <p role="status" className="notice notice--caution">
            <span className="mono text-micro uppercase tracking-[0.12em]">Offline</span>
            {status === "checking" ? "Checking the connection…" : "You are offline."} Realtime rooms
            are unavailable until the connection returns; Local games are unaffected.
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="notice notice--alert">
            {error}
          </p>
        ) : null}

        {queueError && mode === "online_realtime" ? (
          <p role="status" className="notice">
            {queueError} Your {pendingCount === 1 ? "move is" : "moves are"} queued locally and will
            be sent when the connection recovers.
          </p>
        ) : null}

        {/* The six tables, numbered like a printed fixture list. */}
        <section aria-labelledby="tables-heading" className="flex flex-col gap-3">
          <div className="section-head">
            <h2 id="tables-heading" className="label label-ink">
              Tables
            </h2>
            <span className="section-head-rule" aria-hidden="true" />
            <span className="card-meta">{games.length} games</span>
          </div>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {games.map((game, index) => (
              <li key={game.kind}>
                <button
                  type="button"
                  onClick={() => start(game.kind)}
                  disabled={!canStart}
                  className="entry group"
                >
                  <div className="min-w-0">
                    <span className="card-index">{String(index + 1).padStart(2, "0")}</span>
                    {/* The accessible name is the card's own text with a verb
                        tucked in beside it, so it still opens with the game's
                        name. An `aria-label` that summarised the card instead
                        would break WCAG 2.5.3: a speech user saying
                        "Tic-Tac-Toe" cannot reach a control whose name is
                        "Play Tic-Tac-Toe locally". */}
                    <span className="sr-only">Play </span>
                    <h3 className="mt-1 text-lead font-semibold leading-tight tracking-tight text-ink">
                      {game.name}
                    </h3>
                    <p className="mt-1.5 text-meta leading-relaxed text-ink-muted">
                      {game.description}
                    </p>
                  </div>
                  <div className="entry-foot">
                    <span className="label">
                      {game.gridLabel} · {game.players} players
                    </span>
                    <span className="flex items-center gap-1.5 font-mono text-micro uppercase tracking-[0.12em] text-ink">
                      {mode === "offline_local" ? "Local" : "Realtime"}
                      <span
                        aria-hidden="true"
                        className="transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                      >
                        &rarr;
                      </span>
                    </span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <RecentSessionsBoundary />

        <footer className="mt-auto border-t border-rule pt-3">
          <p className="label">
            Sessions persist in IndexedDB · nothing is sent anywhere in Local mode
          </p>
        </footer>
      </main>
    </div>
  );
}

/** A four-square board mark, drawn rather than typed. */
function BoardMark(): React.ReactElement {
  return (
    <span aria-hidden="true" className="grid grid-cols-2 gap-px">
      <span className="size-1.5 bg-paper" />
      <span className="size-1.5 border border-paper" />
      <span className="size-1.5 border border-paper" />
      <span className="size-1.5 bg-paper" />
    </span>
  );
}

/**
 * The resume list, straight from Dexie.
 *
 * This is deliberately a live query rather than a cached array: a session
 * opened in another tab writes to the same table, and the lobby should show it
 * without a refresh. An empty table is a normal state here — a first-time
 * visitor has no history — so it renders one quiet line, not an error.
 */
function RecentSessions(): React.ReactElement | null {
  const sessions = useLiveQuery(
    () => listSessionsByRecentActivity().then((rows) => rows.slice(0, 4)),
    [],
    undefined
  );

  // Rows whose `gameKind` is not in the catalog are dropped here rather than
  // rendered. A recent-sessions entry is a *link into a game*, and a session
  // for a kind this build no longer has is not reachable — linking to it
  // produces a dead route, and rendering it is exactly what crashed this page
  // before. The database migration in `lib/db.ts` removes the cause; this is
  // the same rule applied to whatever the live query hands back.
  const validSessions = (sessions ?? []).filter((session) => isGameKind(session.gameKind));

  if (validSessions.length === 0) {
    return (
      <section aria-label="Recent sessions" className="flex flex-col gap-3">
        <div className="section-head">
          <h2 className="label label-ink">Recent</h2>
          <span className="section-head-rule" aria-hidden="true" />
          <span className="card-meta">none saved</span>
        </div>
        <p className="text-meta text-ink-muted">
          No saved sessions yet. Pick a game above to start one.
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Recent sessions" className="flex flex-col gap-3">
      <div className="section-head">
        <h2 className="label label-ink">Recent</h2>
        <span className="section-head-rule" aria-hidden="true" />
        <span className="card-meta">{validSessions.length} saved</span>
      </div>
      <ul className="border-t border-rule">
        {validSessions.map((session) => {
          // Narrowed by the filter above, so this is a catalog lookup, not a
          // speculative one. `getGameMetadata` is total, which is what keeps a
          // future retired kind from turning this line back into a crash.
          const meta = getGameMetadata(session.gameKind);
          const href =
            session.mode === "online_realtime"
              ? `/${session.gameKind}/${session.id}`
              : `/${session.gameKind}?session=${session.id}`;
          return (
            <li key={session.id} className="border-b border-rule">
              <Link
                href={href}
                className="row-link focus-visible:-outline-offset-2"
              >
                <span className="min-w-0 flex-1 truncate text-body text-ink">{meta.name}</span>
                <span className="mono shrink-0 text-micro text-ink-muted">
                  {formatRelativeTime(session.updatedAt)}
                </span>
                <Badge tone={session.status === "active" ? "pending" : "neutral"}>
                  {session.status === "active" ? "In play" : "Finished"}
                </Badge>
                <Badge tone={session.syncState === "conflict" ? "error" : "neutral"}>
                  {session.syncState === "conflict"
                    ? "Conflict"
                    : session.syncState === "pending_upload"
                      ? "Queued"
                      : "Synced"}
                </Badge>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * The saved-games list, behind its own boundary.
 *
 * This section is the one part of the lobby that reads persisted rows, so it
 * is the one part that can fail on data the player never chose — a row from a
 * retired build, a database written by an interrupted write. Confining the
 * boundary here means a fault in that list costs the history list and nothing
 * else: the game grid, which is what the visitor came for, stays on screen.
 */
function RecentSessionsBoundary(): React.ReactElement {
  return (
    <ErrorBoundary fallbackTitle="Could not load recent games">
      <RecentSessions />
    </ErrorBoundary>
  );
}

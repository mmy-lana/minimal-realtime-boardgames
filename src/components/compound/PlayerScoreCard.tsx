"use client";

/**
 * Section 3.7 — the per-seat panel.
 *
 * One card per player. The card is the only place that says whose turn it is,
 * so the "to move" treatment is deliberately loud — a filled dot, a ring, and
 * a text label rather than colour alone — and the idle state stays quiet
 * enough that the two cards read as a set.
 */

import { Badge } from "@/components/primitives/Badge";
import type { GameKind, MatchStatus, PlayerColor, SessionMode } from "@/engine/types";
import { winnerFromStatus } from "@/engine/types";

export interface PlayerScoreCardProps {
  readonly color: PlayerColor;
  /** `true` when this seat is the one held by this browser. */
  readonly isLocalSeat: boolean;
  /** `true` when it is this seat's turn to move. */
  readonly isToMove: boolean;
  readonly status: MatchStatus;
  /** Piece counts for the games that have them; omitted where they do not. */
  readonly pieceCounts?: Readonly<Record<PlayerColor, number>>;
  /** Wall-clock or move count, shown as the secondary line. */
  readonly detail?: string;
  /** `false` when the seat is still open, e.g. a room nobody has joined. */
  readonly isSeated: boolean;
  /**
   * Kept in the props even though the card no longer branches on it: the card
   * is rendered from a game-agnostic list, and passing the kind lets a caller
   * ask "which game is this seat in" without the card re-deriving it. The
   * unused-parameter warning that made this awkward was about the *parameter*,
   * so the field stays and the destructuring goes.
   */
  readonly gameKind: GameKind;
  readonly mode: SessionMode;
}

/**
 * Seats are named by colour everywhere in the product — the schema columns are
 * `player_black_token`/`player_white_token` and the sync payloads say `black`
 * and `white` — so an online card uses the same two names rather than
 * inventing a per-game vocabulary that would not match anything the player sees
 * elsewhere.
 *
 * A local match is the exception, and it is the exception that matters. Nobody
 * is "Black" on a shared phone: both players are sitting there, and "Black" /
 * "White" alone left the card unable to answer the only question a hot-seat
 * player has, which is *whose turn am I*. So the offline label names the
 * player and the colour together — "Player 1 (Black)" — and the secondary line
 * says which player is being waited for.
 */
function seatLabel(color: PlayerColor, mode: SessionMode): string {
  if (mode !== "offline_local") return color === "black" ? "Black" : "White";
  return color === "black" ? "Player 1 (Black)" : "Player 2 (White)";
}

export function PlayerScoreCard({
  color,
  isLocalSeat,
  isToMove,
  status,
  pieceCounts,
  detail,
  isSeated,
  mode,
}: PlayerScoreCardProps): React.ReactElement {
  const winner = winnerFromStatus(status);
  const isWinner = winner !== null && winner === color;
  const isLoser = winner !== null && winner !== color;
  const isFinished = winner !== null || status === "draw";

  const statusLabel = isToMove
    ? "To move"
    : isWinner
      ? "Won"
      : isLoser
        ? "Lost"
        : isFinished
          ? "Draw"
          : "Waiting";

  const badgeTone = isWinner ? "live" : isToMove ? "pending" : isFinished ? "error" : "neutral";

  // In a hot-seat match the card has to name the person being waited for, not
  // the colour: "Waiting for Player 2" is an instruction, "Waiting" is not.
  const turnLine = isToMove
    ? "Playing now"
    : `Waiting for Player ${color === "black" ? 2 : 1}`;

  return (
    <div
      data-seat={color}
      data-to-move={isToMove ? "true" : undefined}
      data-local={isLocalSeat ? "true" : undefined}
      data-winner={isWinner ? "true" : undefined}
      className="seat"
    >
      {/* The seat marker is a printed disc: the black seat is ink on paper, the
          white seat is paper with an ink ring. It carries the letter rather than
          a dot so the two seats stay distinguishable in greyscale and to a
          player who cannot see the board's fill colours at all. */}
      <span
        aria-hidden="true"
        data-color={color}
        data-to-move={isToMove ? "true" : undefined}
        className="seat-piece"
      >
        {color === "black" ? "B" : "W"}
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-body font-semibold text-ink">
          {seatLabel(color, mode)}
          {/* "(you)" is only true of an online match. In a hot-seat game both
              players are "you", so the tag there would be a lie. */}
          {mode === "online_realtime" && isLocalSeat ? (
            <span className="ml-1.5 font-mono text-micro font-normal uppercase tracking-[0.1em] text-ink-muted">
              you
            </span>
          ) : null}
        </p>
        <p className="truncate text-meta text-ink-muted">
          {mode === "offline_local" && status === "active"
            ? turnLine
            : !isSeated
              ? mode === "online_realtime"
                ? "Waiting for an opponent"
                : "No seat taken"
              : (detail ?? statusLabel)}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {/* The score, in the mono face at figure size. It is the one number on
            the sheet big enough to read from across the table. */}
        {pieceCounts ? (
          <span
            className="num text-title font-medium leading-none text-ink"
            role="img"
            aria-label={`${pieceCounts[color]} pieces`}
          >
            {pieceCounts[color]}
          </span>
        ) : null}
        <Badge tone={badgeTone} withDot={isToMove} dotMotion={isToMove ? "pulse" : "none"}>
          {isToMove ? "Turn" : isWinner ? "Won" : isFinished ? "Done" : "Wait"}
        </Badge>
      </div>
    </div>
  );
}

"use client";

/**
 * Section 3.7 — the match-resolution dialog.
 *
 * One modal serves every way a match can end, and it distinguishes three
 * situations that a naive implementation would merge into "game over":
 *
 *  - a completed match, where the result is a fact and the actions are
 *    "play again" and "back to the lobby";
 *  - a match abandoned with no result;
 *  - a `syncState: "conflict"` match, where the local board and the server's
 *    move log disagree. That is not a loss and not a win, so this variant
 *    never offers "play again" — replaying from a board nobody can verify is
 *    exactly what the plan forbids. It offers a re-verify action instead, and
 *    the copy says plainly that the match is paused rather than finished.
 *
 * The dialog is never dismissible by Escape or by a backdrop click: a result
 * that can be swiped away by accident is a result players will miss.
 *
 * **The result is named, not implied.** "You win" is true of both seats, so
 * it identifies nothing: a hot-seat player reading "You win" has to work out
 * from the colour of the last move whether they were the one who won, and
 * that is a question the result dialog exists to answer. So the local copy
 * names the seat — "Player 1 (Black) Wins!" — and the online copy names both
 * the seat and the colour, since across a network the colour is the only
 * thing the two sides are certain to agree on. The online body then names
 * *both* seats again, so "who won" and "was that me" are both answered in
 * text rather than one being left for the player to recall.
 *
 * **No variant of this dialog reports a draw for Hex.** Not because the copy
 * is suppressed for that one kind, but because the Hex engine has no draw to
 * report: every position resolves to a winner, so `isDraw` cannot be true.
 * Branching on the kind here would be a way of hiding a bug rather than
 * fixing it.
 *
 * Player numbers are the same in both modes: Black is always Player 1. That
 * is the mapping the score cards and the lobby already use, and a result
 * dialog that numbered players differently from the rest of the app would
 * introduce a second, conflicting numbering at the exact moment a player is
 * trying to remember which one they were.
 */

import { GameKind, getGameMetadata, PlayerColor, SessionMode } from "@/engine/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";

export type GameOverReason =
  | { readonly kind: "win"; readonly winner: PlayerColor }
  | { readonly kind: "draw" }
  | { readonly kind: "abandoned" }
  | { readonly kind: "conflict"; readonly detail: string };

export interface GameOverDialogProps {
  /** `null` keeps the dialog closed. */
  readonly outcome: GameOverReason | null;
  /**
   * Closes the dialog without ending the match.
   *
   * A result dialog is modal by design, but a finished board is the one thing
   * in the app worth looking at properly — the winning line is drawn on it, and
   * a dialog that covers the board to announce a result the board is already
   * showing hides the better half of the news. So the dialog is closable, and
   * the shell offers the same result again as a banner. Omitted, the dialog is
   * permanent, which is the right behaviour for a conflict and the historical
   * one everywhere else.
   */
  readonly open?: boolean;
  /** Offers "Inspect Board" and the Escape/backdrop exits. */
  readonly onClose?: () => void;
  readonly gameKind: GameKind;
  /**
   * Which mode the result is being reported in. It changes the copy, not the
   * facts: an online player has an opponent to distinguish themselves from, a
   * local one has a hot seat to name.
   */
  readonly mode: SessionMode;
  readonly localSeat: PlayerColor;
  /** Re-runs the history replay against the server copy. */
  readonly onRevalidate?: () => void;
  /** True while a re-verify is on the wire. */
  readonly isRevalidating?: boolean;
  readonly onPlayAgain: () => void;
  readonly onBackToLobby: () => void;
  /** Shown under the headline on a conflict, from the integrity gate. */
  readonly conflictDetail?: string | null;
}

const COLOR_NAME: Record<PlayerColor, string> = { black: "Black", white: "White" };

/** Black is Player 1 everywhere in the app; see the note at the top. */
const PLAYER_NUMBER: Record<PlayerColor, string> = { black: "1", white: "2" };

/** "Player 1 (Black)" — the form the score cards use. */
function seatLabel(color: PlayerColor): string {
  return `Player ${PLAYER_NUMBER[color]} (${COLOR_NAME[color]})`;
}

function headline(outcome: GameOverReason, mode: SessionMode, localSeat: PlayerColor): string {
  const local = mode === "offline_local";
  switch (outcome.kind) {
    case "win":
      // Locally there is no "you" to speak to, so the seat itself is named.
      // Online, the person reading is the subject.
      return local
        ? `${seatLabel(outcome.winner)} Wins!`
        : outcome.winner === localSeat
          ? `Victory! You won as ${COLOR_NAME[localSeat]} (Player ${PLAYER_NUMBER[localSeat]})`
          : `Defeat. Opponent won as ${COLOR_NAME[outcome.winner]} (Player ${PLAYER_NUMBER[outcome.winner]})`;
    case "draw":
      return local ? "Match Drawn!" : "Draw. The match ended in a tie.";
    case "abandoned":
      return "Match abandoned";
    case "conflict":
      return "This match is out of sync";
  }
}

function body(
  outcome: GameOverReason,
  gameKind: GameKind,
  mode: SessionMode,
  localSeat: PlayerColor
): string {
  const name = getGameMetadata(gameKind).name;
  switch (outcome.kind) {
    case "win": {
      // Both the headline and the body name the winner, and the online body
      // names *both* seats. The headline answers "who won"; the body answers
      // "and was that me", which a headline that only names the winner leaves
      // a player to work out from memory of the last move.
      if (mode === "offline_local") {
        return `${seatLabel(outcome.winner)} has won the game.`;
      }
      // Two facts and no third: who won, and which seat the reader held. A
      // further clause naming "the seat you did not hold" reads as a
      // contradiction the moment the reader is the loser, and adds nothing the
      // two sentences above do not already say.
      return (
        `${COLOR_NAME[outcome.winner]} (Player ${PLAYER_NUMBER[outcome.winner]}) has won ` +
        `the ${name}. You played ${COLOR_NAME[localSeat]} (Player ${PLAYER_NUMBER[localSeat]}).`
      );
    }
    case "draw":
      return mode === "offline_local"
        ? "Neither player can claim victory."
        : "The match ended in a tie.";
    case "abandoned":
      return `The ${name} was ended before a result was reached.`;
    case "conflict":
      return (
        `The board on this device and the move log on the server no longer agree, so the ${name} ` +
        "is paused. Nothing has been scored and nothing has been lost — the two copies simply " +
        "need to be reconciled before anyone moves again."
      );
  }
}

/**
 * A disc in the winner's colour, so the result is legible before a word of the
 * copy is read. On a draw or an abandoned match there is nobody to colour it
 * for, and the badge is omitted rather than shown in a neutral grey that would
 * look like a result nobody won.
 */
function WinnerBadge({ winner }: { winner: PlayerColor }): React.ReactElement {
  const isBlack = winner === "black";
  return (
    <span
      data-winner-badge={winner}
      className="inline-flex items-center gap-1.5 border border-rule-strong bg-paper py-0.5 pl-0.5 pr-2"
    >
      {/* The same printed disc the scoreboard seats use: a flat fill and a
          hairline ring, never a gradient. A result screen and a mid-game board
          then speak one visual language. */}
      <span
        aria-hidden="true"
        className={cn(
          "seat-piece size-5",
          isBlack ? "bg-ink text-paper" : "bg-paper text-ink",
        )}
        data-color={winner}
      >
        {isBlack ? "B" : "W"}
      </span>
      <span className="font-mono text-micro uppercase tracking-[0.1em] text-ink">
        {COLOR_NAME[winner]} · P{PLAYER_NUMBER[winner]}
      </span>
    </span>
  );
}

export function GameOverDialog({
  outcome,
  open = true,
  onClose,
  gameKind,
  mode,
  localSeat,
  onRevalidate,
  isRevalidating = false,
  onPlayAgain,
  onBackToLobby,
  conflictDetail,
}: GameOverDialogProps): React.ReactElement | null {
  if (!outcome || !open) return null;
  const isConflict = outcome.kind === "conflict";
  // A conflict is never dismissible into a state where the player believes the
  // result stands, so it has no Escape or backdrop exit and no "play again" —
  // the only way forward is an explicit reconciliation. A finished match, by
  // contrast, can be put away with the actions below, or with Escape once
  // there is somewhere to put it back to.

  return (
    <Modal
      open
      // A result screen rather than a piece of ambient UI — with two exceptions,
      // and both are "there is nowhere to put it": a conflict, which is not a
      // result at all but a question about whether the result can be trusted and
      // must not be swiped aside, and a caller that gave no `onClose`, which is
      // asking for the permanent result screen this used to be. Handing `Modal`
      // a function either way would light a close button that closes nothing.
      dismissible={!isConflict && onClose !== undefined}
      onClose={onClose}
      title={headline(outcome, mode, localSeat)}
      headerAccessory={outcome.kind === "win" ? <WinnerBadge winner={outcome.winner} /> : undefined}
      panelClassName="max-w-md"
    >
      <div className="space-y-5">
        <p className="text-meta leading-relaxed text-ink-soft">
          {body(outcome, gameKind, mode, localSeat)}
        </p>

        {isConflict && conflictDetail ? (
          <p role="status" className="notice notice--alert">
            {conflictDetail}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onBackToLobby}>
            Back to games
          </Button>
          {onClose && !isConflict ? (
            // The middle option, and the only one that is not about the match:
            // it says the board is worth looking at, and makes sure a player
            // who never noticed the winning line can still find it.
            <Button variant="secondary" onClick={onClose}>
              Inspect board
            </Button>
          ) : null}
          {isConflict ? (
            <Button
              variant="primary"
              onClick={onRevalidate}
              loading={isRevalidating}
              loadingLabel="Re-checking"
              disabled={!onRevalidate}
            >
              Re-check against server
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={onPlayAgain}
              className={cn(outcome.kind === "win" && "btn--win")}
            >
              Play again
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

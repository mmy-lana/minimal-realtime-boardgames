"use client";

/**
 * Section 3.6 — Checkers.
 *
 * A two-tone cell grid, not an intersection board. Only the dark squares are
 * playable, and the off-play squares are rendered as recessed wells rather than
 * being left blank, so the board reads as a checkerboard at a glance and the
 * piece count is legible at a glance.
 *
 * **Kings are marked by a crown, not by a ring.** A king used to be a disc with
 * a dashed inner ring and a man a disc with a solid pip — the same shape at two
 * opacities, which is a distinction that disappears under a glare, a projector,
 * or a tired eye at the end of a long game. A crown is a different shape, and
 * draughts players have read them at a glance for two centuries. The pip stays,
 * so the man keeps its centre of visual weight.
 *
 * Selection is an inset ring, not a fill. Changing a tile's background is fine
 * (it is a paint operation, not a layout one), but the earlier treatment also
 * swapped the square for a solid emerald block, which erased the checkerboard
 * under the piece and made it briefly unclear where the piece had been.
 */

import { useMemo } from "react";
import { BoardTile } from "@/components/primitives/BoardTile";
import { CHECKERS_SIZE, isPlayableSquare } from "@/engine/rules/checkers";
import { assertBoardSnapshot, type CheckersPiece, type Coordinates } from "@/engine/types";
import { cn, formatGridSquare } from "@/lib/utils";
import type { BoardViewProps } from "./boardViewTypes";
import { coordKey, isLastMove, lastMoveWash, type SquareRole, squareRole } from "./boardViewTypes";

function Checker({ piece }: { piece: CheckersPiece }): React.ReactElement {
  const isKing = piece.type === "king";
  const isBlack = piece.color === "black";

  return (
    <span
      aria-hidden="true"
      // Flat pieces with a rim in the opposite ink — the ink piece carries a
      // paper rim so it separates from the ink square it stands on, the paper
      // piece an ink one so it separates from the paper squares beside it.
      className={cn(
        "relative flex w-full items-center justify-center rounded-full border-2",
        isBlack ? "border-paper bg-ink" : "border-ink bg-paper"
      )}
      style={{ aspectRatio: "1 / 1" }}
    >
      {isKing ? (
        // The crown is struck in the opposite ink to its disc: paper on the ink
        // piece, ink on the paper one. Both are the disc's own rim colour, so a
        // crowned piece reads as one object rather than a badge stuck on it.
        //
        // The crown is drawn, not typed. It used to be a chess-king character,
        // which names a *chess* piece rather than a checkers crown and is
        // resolved by whichever font the device happens to have — a different
        // mark per platform, or a colour-emoji piece on the ones that carry
        // those. One path is the same mark everywhere and costs one node.
        <span
          className={cn(
            "flex w-[68%] items-center justify-center",
            isBlack ? "text-paper" : "text-ink"
          )}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="size-[62%]">
            <path
              d="M3.5 16.5 5 8.5 9 11.5 12 5.5 15 11.5 19 8.5 20.5 16.5z"
              fill="currentColor"
              stroke="currentColor"
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
            <path
              d="M3.5 19.5h17"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
            />
          </svg>
        </span>
      ) : (
        <span
          // A plain piece is a disc with a single pip in its rim colour, so the
          // two ranks differ by one mark rather than by hue.
          className={cn("block size-[26%] rounded-full", isBlack ? "bg-paper" : "bg-ink")}
        />
      )}
    </span>
  );
}

export function CheckersBoardView({
  board,
  selected,
  legalSquares,
  selectableSquares,
  destinations,
  lastMove,
  disabled,
  onSquareActivate,
  label,
  size = "md",
}: BoardViewProps): React.ReactElement {
  const state = useMemo(() => assertBoardSnapshot(board, "checkers").state, [board]);

  const roles = useMemo(() => {
    const map = new Map<string, SquareRole>();
    for (let y = 0; y < CHECKERS_SIZE; y += 1) {
      for (let x = 0; x < CHECKERS_SIZE; x += 1) {
        const coord: Coordinates = { x, y };
        map.set(
          coordKey(coord),
          squareRole(coord, { selected, legalSquares, selectableSquares, destinations, lastMove })
        );
      }
    }
    return map;
  }, [selected, legalSquares, selectableSquares, destinations, lastMove]);

  return (
    <div
      role="group"
      aria-label={label}
      aria-disabled={disabled || undefined}
      className="grid w-full max-w-[min(92vw,560px)] gap-0 border border-ink"
      style={{
        aspectRatio: "1 / 1",
        gridTemplateColumns: `repeat(${CHECKERS_SIZE}, minmax(0, 1fr))`,
        // The playable squares are ink and the off-play squares paper, so the
        // checkerboard survives even before a piece lands on it. The two used
        // to be the same near-white as the page.
        backgroundColor: "var(--color-ink)",
        // Contained units so the crown glyph can size itself against the board
        // rather than against the viewport.
        containerType: "inline-size",
      }}
    >
      {state.map((row, y) =>
        row.map((cell, x) => {
          const coord: Coordinates = { x, y };
          const key = coordKey(coord);
          const playable = isPlayableSquare(x, y);
          const role = roles.get(key) ?? "plain";
          const target = role === "target";

          return (
            <BoardTile
              key={key}
              label={`Square ${formatGridSquare(x, y, CHECKERS_SIZE)}${
                cell ? `, ${cell.color} ${cell.type}` : playable ? ", empty" : ", not in play"
              }`}
              size={size}
              shape="circle"
              disabled={disabled || !playable}
              selected={role === "selected"}
              // An inset ring: it paints inside the square, so it cannot take a
              // pixel from its neighbour and the checkerboard stays visible
              // under the lifted piece.
              selectedRingClass="ring-4 ring-inset ring-paper"
              isLegalTarget={target && !disabled}
              // One marker, drawn by the tile. The view used to render a ghost
              // disc of its own *and* accept BoardTile's dot underneath it, so
              // every destination carried two overlapping rings; a single
              // dashed disc is the truer preview, since it is the shape the
              // square will take.
              targetDotClass="after:animate-pulse after:border after:border-dashed after:border-paper after:bg-paper/15"
              isLastMove={isLastMove(lastMove, coord)}
              onClick={() => onSquareActivate(coord)}
              className={cn(
                "p-[9%]",
                playable ? "bg-ink hover:bg-ink-soft disabled:hover:bg-ink" : "bg-paper",
                "disabled:cursor-not-allowed",
                lastMoveWash(role),
                role === "selectable" && !disabled && "hover:bg-ink-soft"
                // No `after:` marker and no last-move ring here: BoardTile owns
                // both, and a view painting its own leaves two competing sets
                // of utilities on one element.
              )}
            >
              {cell ? <Checker piece={cell} /> : null}
            </BoardTile>
          );
        })
      )}
    </div>
  );
}

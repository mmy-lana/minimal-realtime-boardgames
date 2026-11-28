"use client";

/**
 * Section 3.5 — Reversi.
 *
 * Legal placements are shown as a hollow dot rather than a tinted square: the
 * dot matches the disc it will become, so the board previews the result of the
 * move instead of just marking the square. A filled disc on a legal square is
 * never possible, so the two states cannot be confused.
 *
 * The board is printed rather than felted: chalk-paper cells separated by the
 * page ink, which is the same grid the other printed boards use. Both discs are
 * flat and rimmed — the ink disc sits on paper, the paper disc carries an ink
 * rim — so each colour is legible at 16:1 and 21:1 against the cell it lies on,
 * with no shadow and no felt to tune.
 */

import { useMemo } from "react";

import { assertBoardSnapshot, Coordinates } from "@/engine/types";
import { REVERSI_SIZE } from "@/engine/rules/reversi";
import { cn } from "@/lib/utils";
import { BoardTile } from "@/components/primitives/BoardTile";
import type { BoardViewProps } from "./boardViewTypes";
import { coordKey, isLastMove, lastMoveWash, SquareRole, squareRole } from "./boardViewTypes";

function Disc({ color }: { color: "black" | "white" }): React.ReactElement {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block w-full rounded-full border",
        color === "black" ? "border-ink bg-ink" : "border-ink bg-paper"
      )}
      style={{ aspectRatio: "1 / 1" }}
    />
  );
}

export function ReversiBoardView({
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
  const state = useMemo(() => assertBoardSnapshot(board, "reversi").state, [board]);

  const roles = useMemo(() => {
    const map = new Map<string, SquareRole>();
    for (let y = 0; y < REVERSI_SIZE; y += 1) {
      for (let x = 0; x < REVERSI_SIZE; x += 1) {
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
      className="grid w-full gap-[2px] border border-ink bg-ink p-[2px]"
      style={{
        gridTemplateColumns: `repeat(${REVERSI_SIZE}, minmax(0, 1fr))`,
      }}
    >
      {state.map((row, y) =>
        row.map((cell, x) => {
          const coord: Coordinates = { x, y };
          const key = coordKey(coord);
          const role = roles.get(key) ?? "plain";
          const target = role === "target";

          return (
            <BoardTile
              key={key}
              label={`Column ${x + 1}, row ${y + 1}${cell ? `, ${cell} disc` : ", empty"}`}
              size={size}
              shape="circle"
              disabled={disabled}
              selected={role === "selected"}
              // A disabled board must stop advertising moves: the marker is
              // the one thing on a tile that survives `disabled`, since it is
              // painted by a pseudo-element and not by the button's own state.
              isLegalTarget={target && !disabled}
              // The default selection ring is the accent, which on a paper cell
              // is exactly right; a paper ring would vanish here.
              selectedRingClass="ring-2 ring-inset ring-accent"
              // One marker, drawn by the tile. The view used to paint a ghost
              // disc of its own *and* let BoardTile paint a dot underneath it,
              // so every legal square carried two overlapping rings; a single
              // hollow disc is also the truer preview, since it is the shape
              // the square will take rather than a dot in the middle of it.
              targetDotClass="after:animate-pulse after:border after:border-dashed after:border-accent/80 after:bg-accent/10"
              isLastMove={isLastMove(lastMove, coord)}
              onClick={() => onSquareActivate(coord)}
              className={cn(
                "rounded-full",
                "bg-paper",
                "hover:bg-fill",
                "disabled:hover:bg-paper",
                lastMoveWash(role),
                // No last-move ring here: BoardTile already draws one, and two
                // `ring-*` utilities on an element are a conflict resolved by
                // stylesheet order rather than by intent.
                target && "bg-fill"
              )}
            >
              {cell !== null ? <Disc color={cell} /> : null}
            </BoardTile>
          );
        })
      )}
    </div>
  );
}

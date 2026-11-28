"use client";

/**
 * Section 3.3 — Connect Four.
 *
 * The board is built from columns rather than cells, because that is the only
 * shape that makes the drop target honest: one control spans all six slots of a
 * column and the engine reports where the disc will actually land. Hovering a
 * column previews the landing slot, and the whole column is one tab stop with
 * its own label for screen readers.
 *
 * **Why the playfield has its own `aspect-[7/6]` and the frame does not.**
 * Connect Four is 7 wide and 6 tall, and the board was supposed to be 7:6. It
 * wasn't, and it wasn't close. The frame carried the padding, the border and
 * the `aspect-square` all at once, so the 7 columns and 6 rows were laid out
 * in a box that had already lost 20px of width and height to chrome — and a
 * box of `(W-20) x (W*6/7 - 20)` is not 7:6 at any width. Every cell then had
 * `aspect-square` forcing it back to a square, so the rows silently overflowed
 * the frame they were supposed to fill.
 *
 * The fix is to put the ratio on a box with no chrome of its own. The frame
 * (padding and border) is an outer wrapper; the playfield inside it is
 * exactly 7:6 with no gap. That makes every cell exactly square — the columns
 * are `W/7` and the rows are `(W*6/7)/6`, which is the same number — and the
 * separation between sockets comes from per-cell padding instead of a gap that
 * would have made the cells non-square. The board is now 7:6 to the pixel, and
 * the discs are round.
 *
 * Colour is a contrast decision, and it follows the player names. The score
 * cards and the result dialog call the players Black and White, so the discs
 * are black and white too: the ink disc carries a paper rim, and the paper disc
 * an ink one. Painting them red and amber would have been a livelier
 * board and a worse product — a red disc labelled "Black" in the move list is
 * the kind of detail that makes players stop trusting the interface.
 */

import { useMemo, useState } from "react";

import { assertBoardSnapshot, Coordinates, PlayerColor } from "@/engine/types";
import {
  CONNECT4_COLS,
  CONNECT4_ROWS,
  getConnect4LowestAvailableRow,
} from "@/engine/rules/connect4";
import { cn } from "@/lib/utils";
import { coordKey, isLastMove, type BoardViewProps } from "./boardViewTypes";

/** Clearance between neighbouring sockets, as a share of the cell. */
const SOCKET_INSET = "p-[6%]";

function Disc({ color }: { color: PlayerColor }): React.ReactElement {
  return (
    <span
      aria-hidden="true"
      className="relative block w-full"
      style={{ aspectRatio: "1 / 1" }}
    >
      {/* Flat discs, not spheres. Each one carries a rim in the *other* ink:
          that is what separates an ink disc from the ink plate it is dropped
          into, and a paper disc from the paper hole it rests in — without
          either depending on a highlight or a shadow to exist. */}
      <span
        className={cn(
          "absolute inset-0 rounded-full border-2",
          color === "black" ? "border-paper bg-ink" : "border-ink bg-paper"
        )}
      />
    </span>
  );
}

export function ConnectFourBoardView({
  board,
  legalSquares,
  destinations,
  lastMove,
  winningSquares,
  disabled,
  onSquareActivate,
  label,
}: BoardViewProps): React.ReactElement {
  const state = useMemo(() => assertBoardSnapshot(board, "connect4").state, [board]);
  const [hoveredColumn, setHoveredColumn] = useState<number | null>(null);

  // The column the player is currently pointing at, from a pointer or from
  // keyboard focus, previews the disc's destination.
  const landingRow = useMemo(
    () => (hoveredColumn === null ? null : getConnect4LowestAvailableRow(state, hoveredColumn)),
    [hoveredColumn, state]
  );

  return (
    <div
      role="group"
      aria-label={label}
      aria-disabled={disabled || undefined}
      className={cn(
        // The plate. Struck in the page ink, with the paper holes punched
        // through it — so both inks of disc have something to sit against and
        // the gutters between the holes read as the plate's own grid. The cap
        // matches the other boards: the stage hands out at most 620px minus its
        // own padding, so a larger number here would be a ceiling that could
        // never be reached.
        "w-full max-w-[min(92vw,560px)] border border-ink bg-ink p-2"
      )}
    >
      <div
        // The playfield. Exactly 7:6, with no padding, border or gap of its
        // own — that is what keeps the cells square. See the note above.
        className="grid w-full overflow-hidden"
        data-c4-playfield=""
        style={{
          aspectRatio: `${CONNECT4_COLS} / ${CONNECT4_ROWS}`,
          // One row, seven equal columns. Each column is a grid item that
          // carries its own six rows; declaring six rows *here* instead would
          // place all seven columns in the first row and leave five empty.
          gridTemplateColumns: `repeat(${CONNECT4_COLS}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: CONNECT4_COLS }, (_, x) => {
          const row = getConnect4LowestAvailableRow(state, x);
          const landingKey = row >= 0 ? `${x},${row}` : null;
          // A column is a drop target only when the engine lists its landing
          // slot; a full column is not a control the player can act on.
          const playable =
            !disabled &&
            landingKey !== null &&
            (legalSquares.has(landingKey) || destinations.has(landingKey));

          return (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed CONNECT4 grid — the index is the immutable column coordinate (x); columns never reorder or disappear
              key={`column-${x}`}
              // No `role="row"`: the column is a layout wrapper, not an ARIA
              // row. Each socket below is a button and names its own row and
              // column, which is what a screen reader reads out.
              className="relative grid"
              style={{
                gridTemplateRows: `repeat(${CONNECT4_ROWS}, minmax(0, 1fr))`,
              }}
            >
              {Array.from({ length: CONNECT4_ROWS }, (_, y) => {
                const coord: Coordinates = { x, y };
                const cell = state[y]?.[x] ?? null;
                // A preview belongs to the column being pointed at. Matching on
                // the row alone lit up the landing slot of *every* column whose
                // disc happened to fall on the same row, so hovering one column
                // drew up to six ghosts at once.
                const isPreview = playable && hoveredColumn === x && landingRow === y;
                const latest = isLastMove(lastMove, coord);
                const isWinning = winningSquares?.has(coordKey(coord)) ?? false;

                return (
                  <div
                    key={coordKey(coord)}
                    className={cn(
                      "flex aspect-square w-full items-center justify-center",
                      SOCKET_INSET,
                      latest && "bg-fill/25"
                    )}
                  >
                    {/* The socket: the empty hole, cut into the frame. */}
                    <div
                      data-c4-socket=""
                      className={cn(
                        "relative w-full rounded-full bg-paper",
                        // The last move is marked on the socket, because the
                        // socket is the one part of a cell with room to glow.
                        //
                        // One ring, chosen here for the same reason BoardTile
                        // chooses its own: a second `ring-*` utility on one
                        // element is settled by stylesheet order rather than by
                        // intent. The winning four take precedence, because the
                        // last disc dropped is almost always one of them.
                        isWinning ? "ring-4 ring-win" : latest && "ring-2 ring-accent"
                      )}
                      style={{ aspectRatio: "1 / 1" }}
                    >
                      {isWinning ? (
                        // Under the disc, not behind it: an opaque disc would
                        // hide a wash on the cell behind it, and the ring alone
                        // on a dark socket is easy to miss. Absolute, so it
                        // claims no layout space and the disc cannot shift.
                        <span
                          aria-hidden="true"
                          data-winning-cell=""
                          className="pointer-events-none absolute inset-0 rounded-full bg-win-wash"
                        />
                      ) : null}
                      {cell !== null ? (
                        <Disc color={cell} />
                      ) : isPreview ? (
                        // A translucent disc sitting in the slot the disc will
                        // actually land in, rather than an outline in the middle
                        // of an empty column: the point of the preview is to
                        // show *where it falls*, and the landing slot is the
                        // one place that is genuinely in question.
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 animate-pulse rounded-full border-2 border-ink/50 bg-ink/20"
                        />
                      ) : null}
                    </div>
                  </div>
                );
              })}

              {/* One control per column, stretched over all six slots. This is
                the hit area the game actually has: you aim at a column, not
                at one of its rows, and on touch the whole column is the target
                rather than a 22px cell. */}
              <button
                type="button"
                className={cn(
                  "absolute inset-0 z-10 min-h-[44px]",
                  "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent",
                  playable && !disabled && "cursor-pointer hover:bg-paper/10"
                )}
                aria-label={
                  playable
                    ? `Column ${x + 1}, drop a disc in row ${CONNECT4_ROWS - row} from the top. Press Enter or Space to drop.`
                    : `Column ${x + 1}, full`
                }
                disabled={!playable}
                data-board-surface=""
                onClick={() => {
                  if (playable) onSquareActivate({ x, y: row });
                }}
                onMouseEnter={() => setHoveredColumn(x)}
                onMouseLeave={() =>
                  setHoveredColumn((current) => (current === x ? null : current))
                }
                onFocus={() => setHoveredColumn(x)}
                onBlur={() => setHoveredColumn((current) => (current === x ? null : current))}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

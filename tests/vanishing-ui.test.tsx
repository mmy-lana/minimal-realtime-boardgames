/**
 * @vitest-environment jsdom
 *
 * BATCH-05 — the vanishing-rule UI scenario probe.
 *
 * §14 of the review lists exactly one rule-level check as NOT VERIFIED: the
 * vanishing-rule UI sequence. The live local-match probe verified the turn
 * wiring but its marker metric — counting `X`/`O` letters in the page — was
 * invalid for this app, whose marks are Black and White SVG discs; the letters
 * collide with body text, so the marks could not be counted that way at all,
 * and the check was recorded as unverified rather than failed.
 *
 * This is the scenario probe that closes that gap, and every assertion is
 * taken from the DOM contract the board already publishes rather than from
 * rendered text: the square buttons' aria labels ("Square 0,0, black mark"),
 * the `data-vanishing-mark` ring the view draws on the mark the next placement
 * will lift, and `data-mark="vanishing"` on the doomed mark itself. The
 * sequence is a real four-mark game played through `GameScreen` — the exact
 * screen `/<gameKind>` serves after the route resolves a session — by clicking
 * squares, so the hint is computed by `useGameSession` through the same
 * `getTicTacToeVanishingIndex` call the rule itself uses. If the highlighted
 * mark and the mark that disappears ever disagree, these tests fail.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createGameSession } from "@/hooks/useGameSession";
import { GameScreen } from "@/components/game/GameScreen";

/**
 * `GameScreen` reaches for the app router (back-to-lobby navigation). There is
 * no app router in a unit test and the real `useRouter` throws without one,
 * so it is replaced with the same inert stub the lobby suite uses.
 */
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

afterEach(cleanup);

/**
 * The scenario the live probe played, as placements only — Black first,
 * alternating. The geometry is chosen so neither side ever completes a line
 * before the sequence ends: this file is about the vanishing rule, and a win
 * mid-sequence would put a dialog over the board and test something else.
 */
const SEQUENCE = [
  { x: 0, y: 0 }, // Black — oldest black mark: the one the fourth lifts
  { x: 1, y: 1 }, // White
  { x: 2, y: 0 }, // Black
  { x: 1, y: 0 }, // White
  { x: 0, y: 2 }, // Black — Black now holds three; no line on the board
  { x: 0, y: 1 }, // White — White now holds three; no line on the board
  { x: 2, y: 2 }, // Black — the fourth placement, which lifts (0,0)
] as const;

type Coord = (typeof SEQUENCE)[number];

/** The square button, located by its stable aria-label prefix. */
function square({ x, y }: Coord): HTMLButtonElement {
  return screen.getByRole("button", { name: new RegExp(`Square ${x},${y},`) }) as HTMLButtonElement;
}

function labelOf(coord: Coord): string {
  return square(coord).getAttribute("aria-label") ?? "";
}

/** Every occupied square's label — the DOM-level stand-in for counting marks. */
function markLabels(): string[] {
  return [...document.querySelectorAll<HTMLButtonElement>("[data-board-surface]")]
    .map((tile) => tile.getAttribute("aria-label") ?? "")
    .filter((label) => /, (?:black|white) mark/.test(label));
}

/** The seat card the shell currently marks as on move. */
function seatToMove(): string {
  const card = document.querySelector("[data-to-move]");
  if (!card) throw new Error("No seat card is marked as on move");
  return card.getAttribute("data-seat") ?? "";
}

function vanishingRings(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>("[data-vanishing-mark]")];
}

/** The board squares the rings sit on, in document order. */
function ringedSquares(): HTMLButtonElement[] {
  return vanishingRings().map(
    (ring) => ring.closest("[data-board-surface]") as HTMLButtonElement
  );
}

function renderLocalMatch(): void {
  render(
    <GameScreen
      gameKind="tictactoe"
      roomId={null}
      initialSession={createGameSession({
        gameKind: "tictactoe",
        mode: "offline_local",
        playerBlackToken: "vanishing-scenario-token",
        localSeat: "black",
      })}
    />
  );
}

/** Plays the first `count` plies of the sequence by clicking squares. */
async function playPlies(count: number): Promise<void> {
  for (let ply = 0; ply < count; ply += 1) {
    const coord = SEQUENCE[ply] as Coord;
    await act(async () => {
      fireEvent.click(square(coord));
    });
  }
}

describe("Vanishing-rule UI scenario (local Tic-Tac-Toe match)", () => {
  it("alternates the seat to move across the placements", async () => {
    renderLocalMatch();
    expect(seatToMove()).toBe("black");
    expect(markLabels()).toHaveLength(0);

    // One assertion per ply: the turn state must advance on every placement,
    // not merely at the ends of the sequence.
    for (const [ply, coord] of SEQUENCE.entries()) {
      await act(async () => {
        fireEvent.click(square(coord));
      });
      const mover = ply % 2 === 0 ? "black" : "white";
      const next = ply % 2 === 0 ? "white" : "black";
      expect(labelOf(coord), `ply ${ply + 1}`).toContain(`${mover} mark`);
      expect(seatToMove(), `ply ${ply + 1}`).toBe(next);
    }
    // Never more marks than the rule allows: three per player even after a
    // fourth placement, which is the invariant the whole variant rests on.
    expect(markLabels()).toHaveLength(6);
  });

  it("rings the one mark the fourth placement will lift, before lifting it", async () => {
    renderLocalMatch();
    // Six plies: both players hold three marks and Black is about to place
    // their fourth.
    await playPlies(6);
    expect(seatToMove()).toBe("black");

    // Exactly one ring — the mark named by the session, and no other.
    const rings = vanishingRings();
    expect(rings).toHaveLength(1);
    const ringed = ringedSquares()[0] as HTMLButtonElement;
    expect(ringed.getAttribute("aria-label")).toContain("Square 0,0, black mark");
    // Said in words on the tile itself, for a player who cannot see the dash.
    expect(ringed.getAttribute("aria-label")).toContain("lifts off the board");
    // And on the mark in machine-readable form.
    expect(ringed.querySelector('[data-mark="vanishing"]')).not.toBeNull();

    // The other two black marks are not at stake and must not be ringed.
    expect(labelOf({ x: 2, y: 0 })).not.toContain("lifts off the board");
    expect(labelOf({ x: 0, y: 2 })).not.toContain("lifts off the board");
    expect(markLabels()).toHaveLength(6);
  });

  it("lifts the ringed mark on the fourth placement and re-arms the hint for the opponent", async () => {
    renderLocalMatch();
    await playPlies(7);

    // The mark the ring named is gone: the square reads as empty again.
    expect(labelOf({ x: 0, y: 0 })).toContain("Square 0,0, empty");
    // The fourth mark took the empty square instead of growing the set.
    expect(labelOf({ x: 2, y: 2 })).toContain("black mark");
    // Three marks per player still — the rule's invariant, read off the DOM.
    const labels = markLabels();
    expect(labels.filter((label) => label.includes("black mark"))).toHaveLength(3);
    expect(labels.filter((label) => label.includes("white mark"))).toHaveLength(3);

    // The hint re-arms for the player now on move: White holds three marks,
    // and their oldest — the first they played, not the lowest-indexed one —
    // is what the next white placement will lift.
    expect(seatToMove()).toBe("white");
    const rings = vanishingRings();
    expect(rings).toHaveLength(1);
    const ringed = ringedSquares()[0] as HTMLButtonElement;
    expect(ringed.getAttribute("aria-label")).toContain("Square 1,1, white mark");
    expect(ringed.getAttribute("aria-label")).toContain("lifts off the board");
  });
});

# Minimal Realtime Board Games

Zero-asset, offline-first turn-based board games powered by Next.js, Supabase Realtime, and IndexedDB.

- Live Demo: https://minimal-realtime-boardgames.vercel.app
- Repository: https://github.com/mmy-lana/minimal-realtime-boardgames

---

## Overview

A chalk-and-ink multiplayer game suite featuring six deterministic rulesets, printed like a
club scorecard. It requires zero audio assets, no external icon libraries, and no client-side database UPDATE privileges.

Matches can be played locally on a single device or online via ephemeral URL invitations. Every action persists immediately to IndexedDB and synchronizes across clients with per-seat capability tokens (unguessable, but **not authentication**), conflict-resistant optimistic concurrency control, and deterministic history replay.

> **What is verified, and what is not.** The **local hot-seat path is verified end to end**:
> the six deterministic rulesets, turn alternation, win detection (`aria-label` marks the winning
> line), keyboard and pointer play, and the 386-test suite. **The online synchronisation path is
> implemented but has not been exercised**: it requires a Supabase project (Postgres + RLS +
> Realtime) with `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` configured, and this
> build ships without them — so the app runs in **LOCAL** mode ("this game runs entirely on this
> device") and **two browser tabs do not sync**. There is no `BroadcastChannel` fallback; sync is
> Supabase-only. Treat the realtime claims below as design intent until a Supabase instance is
> wired up and a two-client session is recorded.

---

## Architecture Highlights

- Client-Authoritative Replay Integrity Gate: Clients never blindly accept remote board snapshots. Every incoming move is replayed from ply 1 through deterministic micro-engines. Discrepancies halt play into an explicit conflict state.
- Append-Only PostgreSQL Move Ledger: Room resets advance an epoch counter rather than deleting historical rows, preserving an immutable audit log across matches.
- Zero UPDATE Policies: All remote state mutations are gated behind `SECURITY DEFINER` PostgreSQL functions enforcing turn ownership, OCC version matching, and payload bounds.
- Offline-First Write-Through Storage: Mutations commit to local IndexedDB via Dexie before reaching the wire. Unsent moves queue automatically and drain with exponential backoff on reconnection.
- Procedural Audio Engine: Dynamic sound effects synthesized directly in-browser via the Web Audio API with zero external media files.

---

## Implemented Games

| Game | Grid Size | Mechanic & Ruleset Features | Win Condition |
| :--- | :--- | :--- | :--- |
| Tic-Tac-Toe | 3 x 3 | 3-mark vanishing rule (4th mark lifts oldest mark) | 3-in-a-row (No draws) |
| Connect Four | 7 x 6 | Column gravity drop with landing slot preview | 4-in-a-row |
| Gomoku | 15 x 15 | Intersection placement with snapping and hoshi marks | 5-in-a-row |
| Reversi | 8 x 8 | Multi-directional flanking flips with pass tracking | Majority disc count |
| Checkers | 8 x 8 | Mandatory capture priority, jump midpoints, crowning | Elimination or stalemate |
| Hex | 7 x 7 | Rhombic topology with 6-directional breadth-first flood | Unbroken edge connection |

---

## Design: the club scorecard

The interface is one idea: a printed scorecard from a games club, laid on a chalk-grey table.
Chalk paper, near-black ink, hairline rules, monospaced numerals and a single oxblood accent for
the marks that matter. No gradients, no shadows, no stock Tailwind palette, and two radii — 0 and
2px — so every edge in the product is either square or barely rounded.

| Role | Token | Value | Used for |
| :--- | :--- | :--- | :--- |
| Table | `--color-canvas` | `#e5e0d3` | the page behind every sheet |
| Sheet | `--color-paper` | `#f6f3ea` | cards, the board plate, dialog panels |
| Fill | `--color-fill` | `#ebe6d8` | hovered rows, filled strips, empty board cells |
| Ink | `--color-ink` | `#17150f` | body copy, rules, the X mark, the black piece |
| Ink soft | `--color-ink-soft` | `#38332a` | secondary copy |
| Ink muted | `--color-ink-muted` | `#5c5647` | labels, meta lines, coordinates |
| Hairline | `--color-rule` | `#cbc5b3` | dividers *inside* a surface (decorative only) |
| Boundary | `--color-rule-strong` | `#857f6d` | card edges, plate edges, control outlines |
| Accent | `--color-accent` | `#7b2a32` | oxblood: the O mark, selection, the masthead rule |
| Live | `--color-live` | `#1e5b45` | a live connection, a won match |
| Pending | `--color-pending` | `#6d500f` | a move waiting to be sent |
| Alert | `--color-alert` | `#8b2a1f` | conflicts, errors, the vanishing mark |

Two self-hosted variable fonts carry the whole interface — **Chivo** for text and **Martian Mono**
for anything that is a number, a code or a label. They are vendored into `public/fonts/`, so
nothing is fetched at runtime and the type never reflows on load. Both are licensed under the SIL
Open Font License 1.1, which permits bundling: Chivo by Omnibus-Type
(<https://github.com/Omnibus-Type/Chivo>), Martian Mono by Evil Martians
(<https://github.com/evilmartians/mono>). The type scale is six steps
(`micro`, `meta`, `body`, `lead`, `title`, `figure`) declared as tokens; no component invents its
own font size.

The six boards are one family, not six widgets. Paper is the field, ink is the rule: Tic-Tac-Toe and
Reversi get their grid from an ink gutter, Gomoku's 15x15 lines are struck on paper, Checkers is an
ink-and-paper checkerboard, Connect Four is an ink plate with paper holes punched through it, and Hex
cells are bounded hairlines on a paper sheet. A piece is always a flat disc with a rim in the
opposite ink — never a sphere with a highlight and a drop shadow.

### Colour and contrast

`pnpm contrast` reads the palette straight out of the `@theme` block in `src/app/globals.css`
(no second copy of the values), composites every translucent wash and hairline the way the browser
paints it, and measures 49 foreground/background pairs the interface actually renders — including
the board pieces, because a stone is not decoration. It exits non-zero when a pair misses WCAG 2.2
AA.

```
49 measurements (31 text, 18 non-text)
lowest text      5.54:1  ink-muted on canvas            (needs 4.5:1)
lowest non-text  3.03:1  rule-strong on canvas          (needs 3:1)
```

Every pair clears its minimum. The two facts that matter most: body copy is **13.9:1** on the table
and **16.5:1** on a sheet, and the two tic-tac-toe marks — printed ink and oxblood — measure
**16.5:1** and **8.5:1** against the paper cell they sit in, so a mark never depends on a wash or a
theme to be legible. Motion is limited to a 120ms fade, a 160ms slide and the optional breathing
mark that announces which piece a move is about to lift; all three are disabled under
`prefers-reduced-motion`.

---

## Technical Stack

- Frontend: Next.js (App Router), React, TypeScript
- Styling: Tailwind CSS v4 with one `@theme` token palette, self-hosted variable fonts, hairline rules and zero-layout-shift focus rings
- Persistence: IndexedDB via Dexie.js (`dexie-react-hooks`)
- Realtime & Backend: Supabase (PostgreSQL, Row-Level Security, Realtime broadcast channels)
- Audio: Web Audio API (Synthesized sine and triangle wave envelopes)
- Testing: Vitest, jsdom, `@testing-library/react`, `fake-indexeddb`

---

## Security & Concurrency Model

### 1. Database Privilege Hardening
Direct `UPDATE` operations on `game_rooms` and direct `INSERT` operations on `game_moves` are prohibited by Row-Level Security. State mutations funnel through three PostgreSQL functions:
- `submit_turn_move`: Enforces token validity, turn order, version matching, and game-specific turn passing.
- `join_room`: Atomically claims open seats and prevents duplicate assignments.
- `submit_terminal_update`: Manages legitimate resignations and epoch-advancing match resets.

### 2. Optimistic Concurrency Control (OCC)
Each room contains a monotonic `version` integer. When concurrent moves collide:
1. The server rejects stale writes with `version_conflict`.
2. The client pauses execution using exponential backoff: `delay = 300ms * 2^retryCount`.
3. The client fetches the remote version and turn state into local storage.
4. The transaction retries without re-prompting the user.

### 3. Replay Verification Gate
When joining or reconnecting to an active game:
1. The client queries the room's current `reset_epoch` and loads all associated moves.
2. The engine executes the complete sequence from the initial board state.
3. The recomputed state is compared against `game_rooms.board_snapshot`.
4. Play unlocks only when states match. Any divergence locks inputs and triggers a reconciliation dialog.

---

## Local Development

### Prerequisites
- Node.js >=22.22.2 (enforced via `engines` in `package.json`)
- pnpm (repo tracks `pnpm-lock.yaml`; no `package-lock.json`)
- Optional — **online sync only**: Supabase CLI or a hosted Supabase project. Local hot-seat play runs without Supabase.

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/mmy-lana/minimal-realtime-boardgames.git
   cd minimal-realtime-boardgames
   ```

2. Install dependencies:
   ```bash
   pnpm install
   ```

3. Configure environment variables (**optional — online sync only**):
   ```bash
   cp .env.example .env.local
   ```
   Add your Supabase project parameters:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```
   Skip this and steps 4–5 to use local mode; the six games run entirely on this device.

4. Apply the database schema (online sync only):
   Execute the migration SQL file in the Supabase SQL Editor:
   ```bash
   supabase/schema.sql
   ```

5. Run the local development server:
   ```bash
   pnpm dev
   ```
   Access the application at `http://localhost:3000`.

---

## Verification & Testing

The project maintains comprehensive unit, integration, and security audit suites:

```bash
# Run complete test suite
pnpm test

# Type check TypeScript definitions
pnpm typecheck

# Lint source files
pnpm lint

# Measure every colour pair in the palette (WCAG 2.2 AA gate)
pnpm contrast

# Build production bundle
pnpm build
```

Key test suites:
- `tests/schema-audit.test.ts`: Verifies append-only invariants, turn-pass whitelisting, and SQL grant revocations.
- `tests/realtime-epoch.test.ts`: Asserts move isolation across match reset epochs.
- `tests/sync.test.ts`: Tests write-through Dexie transactions, retry backoff, and OCC recovery.
- `tests/engines.test.ts`: Validates deterministic game rules, edge alignments, and topological win paths.

## License

This project is released under the MIT License (SPDX identifier: `MIT`). See [LICENSE](LICENSE) for the full text.

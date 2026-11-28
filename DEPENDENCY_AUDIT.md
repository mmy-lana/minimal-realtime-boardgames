# Dependency Audit Capture — `pnpm audit` (BATCH-05)

**Date:** 2026-10-31
**Scope:** `.full-review.md` §13 BATCH-05 / §14 row "Dependency audit (`pnpm audit`) — not captured in completed passes"
**Goal:** capture the dependency audit state honestly. This batch is a capture, not a remediation: no dependency was upgraded, added, or removed (Remediation Protocol rule 7 — upgrades only when explicitly mandated).

## 1. Commands and exit codes

| Command | Exit | Result |
|---|---|---|
| `pnpm audit` | **1** | 6 vulnerabilities found — `Severity: 1 low \| 4 moderate \| 1 high` |
| `pnpm audit --prod` | **0** | `No known vulnerabilities found` |

Run from the project root against the committed `pnpm-lock.yaml` (audit is lockfile-based; it performs no install).

## 2. Findings — all six advisories are on one transitive dev-only package

Every advisory is against **`vite`**, locked at **8.3.1**, reachable only through the test runner (`.>vitest>vite`, `.>vitest>@vitest/mocker>vite`). `vite` is not a direct dependency; it enters the tree via `vitest` 5.0.5, a `devDependency`. It is not in the production graph — which is exactly what `pnpm audit --prod` confirms — and it is never shipped to a browser or the Next.js server.

| # | Severity | Advisory | GHSA | Vulnerable | Patched |
|---|---|---|---|---|---|
| 1 | **high** | launch-editor: `fs.existsSync()` existence check can be bypassed on Windows | [GHSA-587h-7wmj-h5pm](https://github.com/advisories/GHSA-587h-7wmj-h5pm) | vite `>=8.3.0 <=8.3.2` | `>=8.3.3` |
| 2 | moderate | launch-editor: escapeCmdArgs() omits `%` escaping on Windows | [GHSA-698v-4r3x-3vcv](https://github.com/advisories/GHSA-698v-4r3x-3vcv) | vite `>=8.3.0 <=8.3.2` | `>=8.3.3` |
| 3 | moderate | launch-editor: Editor CLI flag misinterpretation | [GHSA-r825-w8mm-5pxw](https://github.com/advisories/GHSA-r825-w8mm-5pxw) | vite `>=8.3.0 <=8.3.2` | `>=8.3.3` |
| 4 | moderate | Vite: Files outside `server.fs.allow` could be served | [GHSA-rq7h-c2jc-7f22](https://github.com/advisories/GHSA-rq7h-c2jc-7f22) | vite `>=8.3.0 <=8.3.2` | `>=8.3.3` |
| 5 | moderate | Vite: First 4 bytes of files outside of `server.fs` restrictions can be read | [GHSA-vfpm-58rq-9qcg](https://github.com/advisories/GHSA-vfpm-58rq-9qcg) | vite `>=8.3.0 <=8.3.2` | `>=8.3.3` |
| 6 | low | Vite: Cross origin script execution through Vite | [GHSA-9jrq-w75r-8gcw](https://github.com/advisories/GHSA-9jrq-w75r-8gcw) | vite `>=8.3.0 <=8.3.2` | `>=8.3.3` |

Titles severities 1–3 concern `vite`'s bundled `launch-editor` helper (editor auto-open on the dev machine); 4–6 concern the dev server's file-serving boundaries. All require the **vite dev server** to be running on a developer machine, which this project never does in production (`next dev`/`next build`/`next start` do not use vite).

## 3. Honest state (as of 2026-10-31 — superseded by §4)

- **Not clean:** the full audit reports 6 advisories (exit 1). This is recorded, not hidden.
- **Production surface was clean on that date:** `pnpm audit --prod` exited 0. It no
  longer does — seven `next` advisories landed in the database since, and §4
  measures them, maps each one to the code path it would need, and explains why
  the patch bump could not be applied here.
- **Exposure is developer-machine only:** the vulnerable code is the vitest toolchain (dev server / editor-launch helpers), invoked only while running tests locally.
- **Remediation path (not applied in this batch):** `vite >=8.3.3` is the patched floor for all six; a lockfile refresh of the `vitest` → `vite` chain (e.g. `pnpm update vite`) clears the audit. Deliberately left to a dependency-maintenance change so this batch stays a capture.

## 4. Re-measured on 2026-11-28 — the §1 numbers are stale

The capture above is kept as the record of what was true on 2026-10-31. The
advisory database has since gained entries, so the same two commands now report
different numbers against the same unchanged `pnpm-lock.yaml`. Measured today:

| Command | Exit | Result |
|---|---|---|
| `pnpm audit` | **1** | **13** vulnerabilities — `1 low \| 11 moderate \| 1 high` |
| `pnpm audit --prod` | **1** | **7** vulnerabilities — `7 moderate` (was 0) |

**New since the capture: seven `next` advisories**, all `moderate`, all against
`next >=16.0.0 <=16.4.4`, all patched in **`next >=16.4.5`** (installed: `16.4.3`).

| Ghsa | Subject | Reachable here? |
|---|---|---|
| GHSA-mfr8-8qww-v76h | info disclosure across root params in a `use cache` function | no — the app never uses `use cache` |
| GHSA-vc7v-qv4w-wrv8 | cache leak across root params in nested `use cache` | no — same |
| GHSA-vvgp-ww4w-46vf | cache poisoning of shared fallback shells in Cache Components | no — no `cacheComponents` config, no `use cache` |
| GHSA-rhh4-g77r-r9qj | cross-user cache disclosure with binary cache arguments | no — same |
| GHSA-7qx7-33qx-rqx2 | SVG rejection bypass in the image optimizer | no — `next/image` is never imported and no `images` config exists |
| GHSA-f3mh-rxg3-f5g2 | HttpOnly cookie exposure via internal header on the Edge runtime | no — no `runtime = "edge"` export, no middleware, no cookies set by the server |
| GHSA-pc58-hwjq-p385 | cross-client response injection in a self-hosted app | not used as a proxy/multi-tenant host: three static-ish routes, no `route.ts`, no server actions, all state in the browser |

The exposure claim is a measurement, not a guess: `grep -rn "next/image" src/`,
`grep -rn '"use cache"' src/ next.config.ts`, `grep -rn 'runtime = "edge"' src/`,
`find src/app -name "route.ts"` and `grep -rln '"use server"' src/` all return
nothing, and `next.config.ts` is three lines (no `images`, no `cacheComponents`).

**Not remediated, on purpose.** The fix is a patch bump — `next@16.4.5` and
`vite@8.3.3` — and this change is a visual/layout pass that touches no
dependency. The bump is also not mechanically possible in this environment:
`pnpm add` and `pnpm update` abort with `[ERR_SQLITE_ERROR] unable to open
database file`, so the lockfile cannot be rewritten here, and hand-editing
`pnpm-lock.yaml` would leave the installed tree disagreeing with it — a worse
failure than the advisories. It belongs in a dependency-maintenance change run
where the package store works.

## 5. Re-running this capture

```sh
pnpm audit          # full tree; today: 13 advisories (1 low, 11 moderate, 1 high)
pnpm audit --prod   # production graph; today: 7 moderate, all on next 16.4.3
```

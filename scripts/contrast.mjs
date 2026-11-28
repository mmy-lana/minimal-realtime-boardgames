#!/usr/bin/env node
/**
 * Contrast gate.
 *
 * Every colour in this app comes from one place: the `@theme` block at the top
 * of `src/app/globals.css`. This script reads those tokens straight out of the
 * stylesheet — it keeps no second copy of the palette — and measures the
 * foreground/background pairs the interface actually paints, with real alpha
 * compositing for the washes, rules and hairlines.
 *
 * The board suite is included, because a game board is where colour carries
 * the most meaning: a stone is not decoration, it is the piece you play, and a
 * disc that cannot be seen is a move that cannot be made.
 *
 *   node scripts/contrast.mjs      # exits 1 when any pair misses its target
 *
 * Targets: WCAG 2.2 AA. Text needs 4.5:1 (3:1 for large text, which this
 * interface does not use for anything load-bearing); non-text UI — control
 * boundaries, focus rings, state marks, game pieces — needs 3:1.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "src/app/globals.css"), "utf8");

const themeStart = css.indexOf("@theme {");
if (themeStart === -1) throw new Error("Missing @theme block in src/app/globals.css");
const themeBody = css.slice(css.indexOf("{", themeStart) + 1, css.indexOf("\n}", themeStart));

/** `--color-ink-muted: #5c5647;` → `{"ink-muted": "#5c5647"}` */
const tokens = {};
for (const line of themeBody.split("\n")) {
  const match = /--color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/.exec(line);
  if (match) tokens[match[1]] = match[2].toLowerCase();
}
if (Object.keys(tokens).length < 15) {
  throw new Error(`Only ${Object.keys(tokens).length} palette tokens parsed — the @theme block moved`);
}

/** Resolves `paper`, `ink-muted`, `live-wash`… to a hex string. */
const resolve = (name) => {
  const value = tokens[name];
  if (!value) throw new Error(`Unknown colour token: ${name}`);
  return value;
};

const hexToRgb = (hex) => {
  const clean = hex.replace("#", "");
  return [0, 2, 4].map((index) => Number.parseInt(clean.slice(index, index + 2), 16));
};

/** Composites `fg` at `alpha` over `bg`, the way the browser paints a tint. */
const over = (fg, bg, alpha) => {
  const front = hexToRgb(fg);
  const back = hexToRgb(bg);
  const mixed = front.map((value, index) => Math.round(value * alpha + back[index] * (1 - alpha)));
  return `#${mixed.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
};

const luminance = (hex) => {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (fg, bg) => {
  const a = luminance(fg);
  const b = luminance(bg);
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
};

const TEXT = 4.5;
const UI = 3;

/**
 * [foreground, background, minimum, where it is used]
 *
 * A token may carry an `@alpha` suffix (`ink@0.55`), which is composited over
 * the background first — that is how a translucent hairline or wash actually
 * lands on screen.
 */
const PAIRS = [
  // ── type on the three surfaces ─────────────────────────────────────────────
  ["ink", "canvas", TEXT, "body copy on the table"],
  ["ink", "paper", TEXT, "body copy on a card or the plate"],
  ["ink", "fill", TEXT, "body copy on a filled strip"],
  ["ink-soft", "canvas", TEXT, "secondary copy on the table"],
  ["ink-soft", "paper", TEXT, "secondary copy on a card"],
  ["ink-soft", "fill", TEXT, "secondary copy on a filled strip"],
  ["ink-muted", "canvas", TEXT, "labels and meta on the table"],
  ["ink-muted", "paper", TEXT, "labels and meta on a card"],
  ["ink-muted", "fill", TEXT, "labels and meta on a filled strip"],

  // ── accent as type and as ink ──────────────────────────────────────────────
  ["accent", "canvas", TEXT, "link and index numerals on the table"],
  ["accent", "paper", TEXT, "the O mark on a tic-tac-toe cell; card accents"],
  ["accent", "fill", TEXT, "accent text on a filled row"],
  ["accent", "accent-wash", TEXT, "accent text inside its own wash"],

  // ── filled controls (paper on ink, paper on accent, paper on live) ─────────
  ["paper", "ink", TEXT, "primary button, live badge, black seat piece"],
  ["paper", "accent", TEXT, "primary button hover, oxblood rule"],
  ["paper", "accent-strong", TEXT, "oxblood hover pair"],
  ["paper", "live", TEXT, "the win button and the winning seat"],
  ["ink", "paper", TEXT, "the black mark and the paper stone"],
  ["ink", "live-wash", TEXT, "the winning seat's own wash"],

  // ── state inks, as text and on their own wash ──────────────────────────────
  ["live", "paper", TEXT, "a live status on a card"],
  ["live", "canvas", TEXT, "a live status on the table"],
  ["live", "live-wash", TEXT, "a confirmed notice"],
  ["pending", "paper", TEXT, "a queued move on a card"],
  ["pending", "canvas", TEXT, "a queued move on the table"],
  ["pending", "pending-wash", TEXT, "a caution notice"],
  ["alert", "paper", TEXT, "an error on a card"],
  ["alert", "canvas", TEXT, "an error on the table"],
  ["alert", "alert-wash", TEXT, "an alert notice"],
  ["ink-soft", "alert-wash", TEXT, "notice body beside an alert label"],
  ["ink-soft", "pending-wash", TEXT, "notice body beside a caution label"],
  ["ink-soft", "live-wash", TEXT, "notice body beside a confirm label"],

  // ── non-text UI: focus, boundaries, controls (3:1) ─────────────────────────
  ["accent", "canvas", UI, "the focus ring on the table"],
  ["accent", "paper", UI, "the focus ring on a card; the selected tile ring"],
  ["accent", "fill", UI, "the selected ring inside a filled cell"],
  ["ink", "paper", UI, "every printed rule and plate edge; the X stroke"],
  ["ink", "fill", UI, "the ink rule against a filled cell"],
  ["rule-strong", "paper", UI, "secondary button border, plate edge"],
  ["rule-strong", "canvas", UI, "a card edge on the table"],
  ["rule-strong", "fill", UI, "a card edge on a filled strip"],
  ["live", "paper", UI, "the winning ring on a socket"],
  ["paper", "ink", UI, "the paper rim on an ink disc"],
  ["alert", "paper", UI, "the alert rule on a card"],

  // ── board pieces: the pairs that decide whether a game is playable ────────
  ["ink", "paper", UI, "an ink stone on a paper cell"],
  ["accent", "paper", UI, "the O mark on a paper cell"],
  ["paper", "ink", UI, "a paper stone on the ink plate"],
  // The paper stone's own fill on a winning wash is pale-on-pale (1.14:1), and
  // that is why it carries an ink rim: the rim, not the fill, is the boundary
  // that has to be perceivable, and it measures 14.4:1 below.
  ["ink", "live-wash", UI, "a paper stone's rim on a winning wash"],
  ["accent", "fill", UI, "a hollow legal marker on a filled cell"],
  ["ink@0.55", "paper", UI, "the hairline that bounds a Hex cell"],
  ["ink@0.55", "paper", UI, "the legal-target dot on a paper cell"],
];

const results = [];
for (const [fgToken, bgToken, min, usage] of PAIRS) {
  const [fgBase, fgAlpha] = fgToken.split("@");
  const [bgBase, bgAlpha] = bgToken.split("@");
  const bg = bgAlpha
    ? over(resolve(bgBase), resolve("paper"), Number(bgAlpha))
    : resolve(bgBase);
  const fg = fgAlpha ? over(resolve(fgBase), bg, Number(fgAlpha)) : resolve(fgBase);
  results.push({ fgToken, bgToken, min, usage, ratio: contrast(fg, bg) });
}

results.sort((a, b) => a.ratio - b.ratio);

const failures = results.filter((result) => result.ratio < result.min);
for (const result of results) {
  const flag = result.ratio < result.min ? "FAIL" : "ok  ";
  const pair = `${result.fgToken} on ${result.bgToken}`.padEnd(26);
  console.log(
    `${flag} ${pair} ${result.ratio.toFixed(2).padStart(6)}:1  (min ${result.min})  ${result.usage}`,
  );
}

const text = results.filter((result) => result.min === TEXT);
const ui = results.filter((result) => result.min === UI);
console.log(
  `\n${results.length} measurements (${text.length} text, ${ui.length} non-text) · ` +
    `lowest text ${text[0].ratio.toFixed(2)}:1 (${text[0].fgToken} on ${text[0].bgToken}) · ` +
    `lowest non-text ${ui[0].ratio.toFixed(2)}:1 (${ui[0].fgToken} on ${ui[0].bgToken})`,
);

if (failures.length > 0) {
  console.error(`\n${failures.length} pair(s) below the WCAG AA minimum:`);
  for (const result of failures) {
    console.error(
      `  ${result.fgToken} on ${result.bgToken} = ${result.ratio.toFixed(2)}:1, needs ${result.min}:1 — ${result.usage}`,
    );
  }
  process.exit(1);
}

console.log("Every measured pair clears its WCAG AA minimum.");

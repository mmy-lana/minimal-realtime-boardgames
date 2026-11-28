"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/** Semantic tone of a {@link Badge}. */
export type BadgeTone = "neutral" | "live" | "pending" | "error" | "outline";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Defaults to `"neutral"`. */
  tone?: BadgeTone;
  /** Renders a small filled dot before the label. */
  withDot?: boolean;
  /**
   * Dot animation. Only meaningful together with `withDot`. Use `"pulse"` for
   * a live/pending state and `"none"` for everything static.
   */
  dotMotion?: "none" | "pulse";
  children: React.ReactNode;
}

/* Tones are painted by `.badge--*` in `globals.css`. A live badge inverts to
   ink-on-paper — the printed "filled" mark on the scorecard — while pending and
   error carry their own wash so a queued move never reads as a lost one. */
const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "",
  live: "badge--live",
  pending: "badge--pending",
  error: "badge--error",
  outline: "badge--outline",
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-ink-muted",
  live: "bg-status-live",
  pending: "bg-status-pending",
  error: "bg-status-error",
  outline: "bg-ink",
};

/**
 * Compact, non-interactive status label. Badges are never buttons: if a badge
 * needs to be actionable, render a {@link Button} or a link instead so it is
 * reachable by keyboard.
 */
export function Badge({
  tone = "neutral",
  withDot = false,
  dotMotion = "none",
  className,
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      {...rest}
      className={cn("badge", TONE_CLASSES[tone], className)}
    >
      {withDot ? (
        <span
          aria-hidden="true"
          className={cn(
            "badge-dot",
            DOT_CLASSES[tone],
            dotMotion === "pulse" && "animate-pulse",
          )}
        />
      ) : null}
      {children}
    </span>
  );
}

export default Badge;

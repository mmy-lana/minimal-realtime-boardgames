"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface SegmentedControlOption<TValue extends string> {
  value: TValue;
  /** Visible label. */
  label: string;
  /**
   * Longer explanation surfaced under the control as help text when this
   * option is selected.
   */
  description?: string;
  /** Explains, to assistive tech, why the option cannot be chosen. */
  disabledReason?: string;
  disabled?: boolean;
}

export interface SegmentedControlProps<TValue extends string> {
  /**
   * Stable `name` for the underlying radio group. Two controls with the same
   * name would share state, so every instance must pass a distinct value.
   */
  name: string;
  /** Visible group label. */
  label: string;
  /** Associates the group with a visible or visually hidden element. */
  labelHidden?: boolean;
  value: TValue;
  onChange: (value: TValue) => void;
  options: readonly SegmentedControlOption<TValue>[];
  /** Static help text rendered under the control. */
  hint?: string;
  size?: "sm" | "md";
  disabled?: boolean;
  className?: string;
  /** Test-friendly id for the container. */
  id?: string;
}

/* The track and its items are printed in `globals.css` (`.seg`, `.seg-item`),
   including the selected, hover, disabled and focus states. The component only
   reports state through `data-*`, so there is exactly one place where a
   selected segment gets its ink. */
const TRACK_CLASSES = "seg";
const SIZE_CLASSES = {
  sm: { track: "seg--sm", item: "" },
  md: { track: "", item: "" },
} as const;

/**
 * Radio-group styled as the monochrome segmented control described in
 * Section 2.3. Used for the Local / Realtime mode switch and the join-code
 * room picker.
 *
 * Built on real `<input type="radio">` elements rather than `div`s with
 * `role="radio"`, so arrow-key navigation, form association and screen-reader
 * semantics come from the platform and cannot drift.
 */
export function SegmentedControl<TValue extends string>({
  name,
  label,
  labelHidden = false,
  value,
  onChange,
  options,
  hint,
  size = "md",
  disabled = false,
  className,
  id,
}: SegmentedControlProps<TValue>) {
  const reactId = React.useId();
  const baseId = id ?? `segmented-${reactId}`;
  const hintId = `${baseId}-hint`;
  const selectedOption = options.find((option) => option.value === value);
  const resolvedHint = selectedOption?.description ?? hint;
  const isEmpty = options.length === 0;

  return (
    <div className={cn("w-full", className)}>
      <label
        id={`${baseId}-label`}
        htmlFor={`${baseId}-input-${value}`}
        className={cn("label mb-1.5 block", labelHidden && "sr-only")}
      >
        {label}
      </label>

      {isEmpty ? (
        <div
          role="status"
          className={cn(TRACK_CLASSES, "items-center justify-center text-meta text-ink-muted")}
        >
          No options available
        </div>
      ) : (
        <div
          role="radiogroup"
          aria-labelledby={`${baseId}-label`}
          aria-describedby={resolvedHint ? hintId : undefined}
          aria-disabled={disabled || undefined}
          className={cn(TRACK_CLASSES, SIZE_CLASSES[size].track)}
        >
          {options.map((option) => {
            const inputId = `${baseId}-input-${option.value}`;
            const isSelected = option.value === value;
            const isDisabled = disabled || option.disabled === true;

            return (
              <label
                key={option.value}
                htmlFor={inputId}
                title={isDisabled ? option.disabledReason : undefined}
                // A radio input is the accessible control; the label is the
                // painted surface. The paint lives in `.seg-item`, keyed on the
                // data attributes below, so a selected segment cannot end up
                // with two competing background utilities.
                data-selected={isSelected}
                data-disabled={isDisabled}
                className={cn("seg-item", SIZE_CLASSES[size].item)}
              >
                <input
                  id={inputId}
                  type="radio"
                  name={name}
                  value={option.value}
                  checked={isSelected}
                  disabled={isDisabled}
                  aria-describedby={
                    isDisabled && option.disabledReason ? `${baseId}-${option.value}-reason` : undefined
                  }
                  onChange={() => {
                    if (!isDisabled && option.value !== value) onChange(option.value);
                  }}
                  className="sr-only"
                />
                {option.label}
                {isDisabled && option.disabledReason ? (
                  <span id={`${baseId}-${option.value}-reason`} className="sr-only">
                    {option.disabledReason}
                  </span>
                ) : null}
              </label>
            );
          })}
        </div>
      )}

      {resolvedHint ? (
        <p id={hintId} className="fine mt-1.5">
          {resolvedHint}
        </p>
      ) : null}
    </div>
  );
}

export default SegmentedControl;

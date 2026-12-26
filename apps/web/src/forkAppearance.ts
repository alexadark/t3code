// Fork customization: global layout preferences that themes never override.
// Stored in localStorage so the official desktop's settings schema stays untouched.
import * as Schema from "effect/Schema";

import { readLocalStorageValue } from "./hooks/useLocalStorage";
import "./forkAppearance.css";

/** Vertical padding, in px, above and below each sidebar thread row. Null keeps the default. */
export const FORK_THREAD_ROW_SPACING_STORAGE_KEY = "t3code:fork-thread-row-spacing";
export const FORK_THREAD_ROW_SPACING_MIN = 0;
export const FORK_THREAD_ROW_SPACING_MAX = 12;
export const ForkThreadRowSpacing = Schema.NullOr(Schema.Number);

export function applyForkThreadRowSpacing(root: HTMLElement, spacing: number | null): void {
  if (spacing === null || !Number.isFinite(spacing)) {
    delete root.dataset.forkThreadRowSpacing;
    root.style.removeProperty("--fork-thread-row-spacing");
    return;
  }
  const px = Math.min(FORK_THREAD_ROW_SPACING_MAX, Math.max(FORK_THREAD_ROW_SPACING_MIN, spacing));
  root.dataset.forkThreadRowSpacing = "";
  root.style.setProperty("--fork-thread-row-spacing", `${px}px`);
}

export function startForkAppearance(root: HTMLElement): void {
  applyForkThreadRowSpacing(
    root,
    readLocalStorageValue(FORK_THREAD_ROW_SPACING_STORAGE_KEY, null, ForkThreadRowSpacing),
  );
}

// Fork customization: the thread's context usage, shown under the model name in the composer.
// Kept in its own file so upstream rebases only touch the few lines that pass the usage down.
import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import type { ReactNode } from "react";
import { useFormattingLocale } from "../../i18n/I18nProvider";
import { formatContextWindowTokens } from "../../lib/contextWindow";
import { cn } from "../../lib/utils";

/** Stacks the context usage under `children` (the model name) when the thread has a reading. */
export function ComposerModelLabelWithContext({
  usage,
  children,
}: {
  readonly usage: ContextWindowSnapshot | null;
  readonly children: ReactNode;
}) {
  const locale = useFormattingLocale();
  if (usage === null) return children;
  const windowTokens = usage.maxTokens != null && usage.maxTokens > 0 ? usage.maxTokens : null;
  // When auto-compact is set, the useful limit is where compaction fires, not the full window.
  const threshold = usage.autoCompactThreshold;
  const maxTokens =
    threshold != null && threshold > 0 && (windowTokens === null || threshold < windowTokens)
      ? threshold
      : windowTokens;
  const used =
    maxTokens !== null
      ? Math.round(Math.max(0, Math.min(100, (usage.usedTokens / maxTokens) * 100)))
      : null;
  const tokens = formatContextWindowTokens(usage.usedTokens, locale);
  const text =
    maxTokens !== null
      ? `${tokens} / ${formatContextWindowTokens(maxTokens, locale)}${used !== null ? ` · ${used}%` : ""}`
      : tokens;
  return (
    <span className="flex min-w-0 flex-1 flex-col items-start leading-tight">
      {children}
      <span
        data-composer-context-usage
        className={cn(
          "max-w-full truncate text-3xs tabular-nums",
          used !== null && used >= 90
            ? "text-destructive-foreground"
            : used !== null && used >= 80
              ? "text-warning-foreground"
              : "text-muted-foreground",
        )}
      >
        {text}
      </span>
    </span>
  );
}

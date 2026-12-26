// Fork customization: the subscription limits on one line under the composer.
// Reuses the thread details readings so the numbers match the details panel exactly.
import type {
  EnvironmentId,
  ProviderInstanceId,
  UsageLimitSourceSnapshots,
} from "@t3tools/contracts";
import { resolveProvidersForCwd } from "@t3tools/client-runtime/providerSkills";
import { formatDuration, limitsNotice } from "@t3tools/shared/usageLimitsCopy";
import { useAtomValue } from "@effect/atom-react";
import { Link } from "@tanstack/react-router";
import { useGT, useMessages } from "gt-react";

import { useClientSettings } from "../../hooks/useSettings";
import { useNowMinute } from "../../hooks/useNowMinute";
import { cn } from "../../lib/utils";
import { EMPTY_SERVER_PROVIDERS, serverEnvironment } from "../../state/server";
import { limitReading, limitValueColor } from "./ThreadDetailsUsage";
import { resolveThreadDetailsLimits, resolveThreadHttpQuotas } from "./ThreadDetailsUsage.logic";

export function ComposerUsageLimitsLine({
  environmentId,
  providerInstanceId,
  model,
  sources,
  cwd,
}: {
  readonly environmentId: EnvironmentId;
  readonly providerInstanceId: ProviderInstanceId | null;
  readonly model: string | null;
  readonly sources: UsageLimitSourceSnapshots;
  readonly cwd: string | null;
}) {
  const gt = useGT();
  const m = useMessages();
  const providers = resolveProvidersForCwd(
    useAtomValue(serverEnvironment.providersValueAtom(environmentId)) ?? EMPTY_SERVER_PROVIDERS,
    cwd,
  );
  const showUsed = useClientSettings((settings) => settings.usageLimitsShowUsed);
  const nowMinute = useNowMinute();
  const now = Date.parse(`${nowMinute}:00Z`);
  const resolved = resolveThreadDetailsLimits(providerInstanceId, model, providers, sources, now);
  const quotas = resolveThreadHttpQuotas(providerInstanceId, sources);
  const limits = resolved?.kind === "instance" ? resolved.limits : undefined;
  if (limits?.needsUsageAccess) return null;
  const notice = limits && limitsNotice(limits, m);
  const windows =
    resolved?.kind === "pool" ? resolved.windows : notice ? [] : (limits?.windows ?? []);
  const readings = [
    ...windows.map((window) => ({
      key: `${window.kind}:${window.id}`,
      reading: limitReading(window, now, showUsed),
    })),
    ...quotas.map((quota) => ({
      key: quota.key,
      reading: limitReading(quota.window, now, showUsed),
    })),
  ];
  if (readings.length === 0) return null;

  return (
    <div
      data-composer-usage-limits
      className="flex min-w-0 items-center overflow-hidden px-2.5 pt-1.5 pb-0.5 text-xs whitespace-nowrap text-muted-foreground tabular-nums"
    >
      <Link
        to="/usage"
        className="flex min-w-0 items-center gap-x-4 truncate rounded-md outline-none hover:text-foreground focus-visible:underline"
      >
        {readings.map(({ key, reading: { window, displayed, left, tone, next } }) => {
          const resetsAt = "members" in window ? next?.member.window.resetsAt : window.resetsAt;
          const resetAt = resetsAt ? Date.parse(resetsAt) : Number.NaN;
          const reset = resetAt > now ? formatDuration(resetAt - now, m) : null;
          return (
            <span key={key} className="inline-flex items-center gap-1.5">
              <span>{window.label}</span>
              <span
                aria-hidden
                className="relative h-1.5 w-10 overflow-hidden rounded-full bg-foreground/10"
              >
                <span
                  className={cn(
                    "absolute inset-y-0 start-0 rounded-full",
                    tone === "error"
                      ? "bg-error"
                      : tone === "warning"
                        ? "bg-warning"
                        : "bg-primary",
                  )}
                  style={{ width: `${Math.max(0, Math.min(100, left))}%` }}
                />
              </span>
              <span
                className={cn("font-medium", tone ? limitValueColor(tone) : "text-foreground/90")}
              >
                {displayed}%
              </span>
              {reset ? <span className="opacity-70">↻ {reset}</span> : null}
            </span>
          );
        })}
        <span className="opacity-60">
          {showUsed
            ? gt({ context: "consumed usage" })`Used`
            : gt({ context: "remaining usage" })`Left`}
        </span>
      </Link>
    </div>
  );
}

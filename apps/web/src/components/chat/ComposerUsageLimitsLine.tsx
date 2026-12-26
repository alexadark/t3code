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
import { ComposerMachineLoad, ComposerMeter } from "./ComposerMachineLoad";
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
  const notice = limits && limitsNotice(limits, m);
  const windows =
    resolved?.kind === "pool"
      ? resolved.windows
      : notice || limits?.needsUsageAccess
        ? []
        : (limits?.windows ?? []);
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

  return (
    <div
      data-composer-usage-limits
      className="flex min-w-0 items-center gap-x-3 overflow-hidden px-2.5 pt-1.5 pb-0.5 text-xs whitespace-nowrap text-muted-foreground tabular-nums empty:hidden"
    >
      {readings.length > 0 ? (
        <Link
          to="/usage"
          className="flex min-w-0 items-center gap-x-3 truncate rounded-md outline-none hover:text-foreground focus-visible:underline"
        >
          {readings.map(({ key, reading: { window, displayed, left, tone, next } }) => {
            const resetsAt = "members" in window ? next?.member.window.resetsAt : window.resetsAt;
            const resetAt = resetsAt ? Date.parse(resetsAt) : Number.NaN;
            const reset = resetAt > now ? formatDuration(resetAt - now, m) : null;
            return (
              <span key={key} className="inline-flex items-center gap-1.5">
                <span>{window.label}</span>
                <ComposerMeter fill={left} tone={tone} />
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
      ) : null}
      <ComposerMachineLoad environmentId={environmentId} className="ms-auto shrink-0" />
    </div>
  );
}

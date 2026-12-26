// Fork customization: CPU and memory of the thread's machine, beside the limits under the composer.
// Reads the same live host resources query as the thread details panel, so both share one stream.
import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, HostPressureLevel, HostResourcesSnapshot } from "@t3tools/contracts";
import { AsyncResult, Atom } from "effect/reactivity";
import { useGT } from "gt-react";
import { use, useSyncExternalStore } from "react";

import { formatBytes } from "../../lib/formatBytes";
import { cn } from "../../lib/utils";
import { environmentHostPressureAtom, environmentPresentations } from "../../state/presentation";
import { serverEnvironment } from "../../state/server";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { HiddenThreadContext } from "./backgroundThread";
import { percentOf } from "./ThreadDetailsMachineLoad.logic";
import { limitValueColor, type UsageTone } from "./ThreadDetailsUsage";

const IDLE_HOST_RESOURCES_ATOM = Atom.make(
  AsyncResult.initial<HostResourcesSnapshot, never>(),
).pipe(Atom.withLabel("composer:machine-load:idle"));

function subscribeDocumentVisibility(onStoreChange: () => void): () => void {
  document.addEventListener("visibilitychange", onStoreChange);
  return () => document.removeEventListener("visibilitychange", onStoreChange);
}
const readDocumentVisible = () => document.visibilityState !== "hidden";
const readServerDocumentVisible = () => true;

const toneOf = (level: HostPressureLevel | undefined): UsageTone =>
  level === "severe" ? "error" : level === "elevated" ? "warning" : null;

export function ComposerMeter({ fill, tone }: { readonly fill: number; readonly tone: UsageTone }) {
  return (
    <span aria-hidden className="relative h-1.5 w-10 overflow-hidden rounded-full bg-foreground/10">
      <span
        className={cn(
          "absolute inset-y-0 start-0 rounded-full",
          tone === "error" ? "bg-error" : tone === "warning" ? "bg-warning" : "bg-primary",
        )}
        style={{ width: `${Math.max(0, Math.min(100, fill))}%` }}
      />
    </span>
  );
}

function Reading({
  label,
  fill,
  tone,
  value,
  title,
}: {
  readonly label: string;
  readonly fill: number;
  readonly tone: UsageTone;
  readonly value: string;
  readonly title: string;
}) {
  return (
    <SharedTooltipTrigger
      render={<span className="inline-flex items-center gap-1.5" />}
      label={title}
    >
      <span>{label}</span>
      <ComposerMeter fill={fill} tone={tone} />
      <span className={cn("font-medium", tone ? limitValueColor(tone) : "text-foreground/90")}>
        {value}
      </span>
    </SharedTooltipTrigger>
  );
}

export function ComposerMachineLoad({
  environmentId,
  className,
}: {
  readonly environmentId: EnvironmentId;
  readonly className?: string;
}) {
  const gt = useGT();
  const hiddenThread = use(HiddenThreadContext);
  const documentVisible = useSyncExternalStore(
    subscribeDocumentVisibility,
    readDocumentVisible,
    readServerDocumentVisible,
  );
  const result = useAtomValue(
    !hiddenThread && documentVisible
      ? serverEnvironment.liveHostResources({ environmentId, input: {} })
      : IDLE_HOST_RESOURCES_ATOM,
  );
  const pressure = useAtomValue(environmentHostPressureAtom, (pressures) =>
    pressures.get(environmentId),
  );
  const connected = useAtomValue(
    environmentPresentations.presentationsAtom,
    (presentations) => presentations.get(environmentId)?.connection.phase === "connected",
  );
  if (!connected || result._tag !== "Success") return null;
  const snapshot = result.value;
  const usedMemory = snapshot.totalMemoryBytes - snapshot.availableMemoryBytes;
  const cpu = snapshot.cpuUtilization === null ? null : percentOf(snapshot.cpuUtilization);
  const memory =
    snapshot.totalMemoryBytes > 0 ? percentOf(usedMemory / snapshot.totalMemoryBytes) : null;
  if (cpu === null && memory === null) return null;

  return (
    <span className={cn("inline-flex items-center gap-x-3", className)}>
      {cpu !== null ? (
        <Reading
          label={gt({ context: "machine load label" })`CPU`}
          fill={cpu}
          tone={toneOf(pressure?.cpu)}
          value={`${cpu}%`}
          title={gt`${{ count: snapshot.cpuCount }} CPUs`}
        />
      ) : null}
      {memory !== null ? (
        <Reading
          label={gt({ context: "machine load label" })`RAM`}
          fill={memory}
          tone={toneOf(pressure?.memory)}
          value={`${memory}%`}
          title={gt`${{ used: formatBytes(usedMemory) }} / ${{ total: formatBytes(snapshot.totalMemoryBytes) }} used`}
        />
      ) : null}
    </span>
  );
}

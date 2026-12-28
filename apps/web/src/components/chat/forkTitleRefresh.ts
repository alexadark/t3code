// Fork customization: a generated title follows the conversation. Every third finished run of
// the open thread asks the server to regenerate it, so a thread whose subject moved gets a title
// for what it is about now. The official server only titles a thread from its first message.
import type { OrchestrationV2ThreadProjection, ScopedThreadRef } from "@t3tools/contracts";
import { CommandId } from "@t3tools/contracts";
import { useAtomValue } from "@effect/atom-react";
import * as Option from "effect/Option";
import { AsyncResult, Atom } from "effect/reactivity";
import { useEffect } from "react";

import { isFocusThread } from "../focus/forkFocus.logic";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { environmentThreadStateAtom, threadEnvironment } from "../../state/threads";

const REFRESH_EVERY_RUNS = 3;
const NO_THREAD = Atom.make(null).pipe(Atom.withLabel("fork-title-refresh:no-thread"));
const requested = new Set<string>();

/** The finished run whose completion is due a title refresh, or null when none is. */
function forkTitleRefreshRunId(
  projection: Pick<OrchestrationV2ThreadProjection, "thread" | "runs">,
): string | null {
  const { thread } = projection;
  if (
    // A title the user or a launch chose stays until they regenerate it themselves.
    thread.titleRenamed === true ||
    thread.titleRegeneration != null ||
    thread.archivedAt !== null ||
    thread.settledOverride === "settled" ||
    thread.lineage.parentThreadId !== null ||
    isFocusThread(thread)
  ) {
    return null;
  }
  const finished = projection.runs.filter(
    (run) => run.status === "completed" && run.delegatedTaskId === undefined,
  );
  const latest = Math.max(0, ...finished.map((run) => run.ordinal));
  if (latest < REFRESH_EVERY_RUNS) return null;
  const due = latest - (latest % REFRESH_EVERY_RUNS);
  return finished.find((run) => run.ordinal === due)?.id ?? null;
}

export function useForkTitleRefresh(threadRef: ScopedThreadRef | null): void {
  const runId = useAtomValue(
    threadRef === null
      ? NO_THREAD
      : environmentThreadStateAtom(threadRef.environmentId, threadRef.threadId),
    (result) => {
      if (result === null) return null;
      const projection = AsyncResult.isSuccess(result) ? result.value.data : Option.none();
      return Option.isSome(projection) ? forkTitleRefreshRunId(projection.value) : null;
    },
  );
  const regenerate = useOrchestrationCommand(threadEnvironment.updateMetadata, {
    label: "fork title refresh",
    reportFailure: false,
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- asks the server for a title once the synced thread reaches a refresh point
  useEffect(() => {
    if (threadRef === null || runId === null || requested.has(runId)) return;
    requested.add(runId);
    // Every open client derives the same id, so the server runs one regeneration per run.
    void regenerate({
      environmentId: threadRef.environmentId,
      input: {
        threadId: threadRef.threadId,
        regenerateTitle: true,
        commandId: CommandId.make(`fork:title-refresh:${runId}`),
      },
    });
  }, [threadRef, runId, regenerate]);
}

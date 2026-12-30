// Fork customization: which threads get a tab beside the open one.
import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";

export const threadTabKey = (thread: EnvironmentThreadShell) =>
  scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));

/**
 * The open thread's group when it has one, else its project: the live threads of either, oldest
 * first so a tab keeps its place. The open thread is always listed.
 */
export function threadTabsFor(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  activeKey: string,
  closed: ReadonlySet<string>,
  now: string,
): EnvironmentThreadShell[] {
  const active = threads.find((thread) => threadTabKey(thread) === activeKey);
  if (active === undefined) return [];
  const groupId = active.group?.id;
  return threads
    .filter((thread) => {
      const sameScope =
        groupId === undefined
          ? thread.environmentId === active.environmentId && thread.projectId === active.projectId
          : thread.group?.id === groupId;
      if (threadTabKey(thread) === activeKey) return true;
      if (!sameScope || closed.has(threadTabKey(thread))) return false;
      if (thread.archivedAt !== null || thread.deletedAt != null) return false;
      if (thread.lineage.sideChat === true) return false;
      if (thread.lineage.relationshipToParent === "subagent") return false;
      if (isThreadWorking(thread)) return true;
      return thread.settledOverride !== "settled" && !effectiveSnoozed(thread, { now });
    })
    .toSorted((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

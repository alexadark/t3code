// Fork customization: which threads get a tab beside the open one.
import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";

import type { ThreadTabsScope } from "./threadTabsStore";

export const threadTabKey = (thread: EnvironmentThreadShell) =>
  scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));

/** The open thread's group when it has one, else its project. */
export function threadTabsScopeOf(thread: EnvironmentThreadShell): ThreadTabsScope {
  return thread.group
    ? { kind: "group", groupId: thread.group.id }
    : {
        kind: "project",
        projects: [{ environmentId: thread.environmentId, projectId: thread.projectId }],
      };
}

export function inThreadTabsScope(thread: EnvironmentThreadShell, scope: ThreadTabsScope): boolean {
  return scope.kind === "group"
    ? thread.group?.id === scope.groupId
    : scope.projects.some(
        (project) =>
          project.environmentId === thread.environmentId && project.projectId === thread.projectId,
      );
}

/**
 * The live threads of the scope a sidebar click chose, else of the open thread's group or project,
 * oldest first so a tab keeps its place. The open thread is listed when it is in that scope.
 */
export function threadTabsFor(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  activeKey: string,
  chosenScope: ThreadTabsScope | null,
  closed: ReadonlySet<string>,
  now: string,
): EnvironmentThreadShell[] {
  const active = threads.find((thread) => threadTabKey(thread) === activeKey);
  const scope = chosenScope ?? (active === undefined ? null : threadTabsScopeOf(active));
  if (scope === null) return [];
  return threads
    .filter((thread) => {
      const sameScope = inThreadTabsScope(thread, scope);
      if (threadTabKey(thread) === activeKey) return sameScope;
      if (!sameScope || closed.has(threadTabKey(thread))) return false;
      if (thread.archivedAt !== null || thread.deletedAt != null) return false;
      if (thread.lineage.sideChat === true) return false;
      if (thread.lineage.relationshipToParent === "subagent") return false;
      if (isThreadWorking(thread)) return true;
      return thread.settledOverride !== "settled" && !effectiveSnoozed(thread, { now });
    })
    .toSorted((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { type ThreadGroup, isThreadInProgress } from "@t3tools/contracts";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
  resolveThreadRequest,
} from "@t3tools/client-runtime/state/thread-status";

export type AgentColumn = "needsYou" | "working" | "inProgress" | "done" | "failed";

export const AGENT_COLUMNS: readonly AgentColumn[] = [
  "needsYou",
  "working",
  "inProgress",
  "done",
  "failed",
];

/** How long a finished run stays on the dashboard once the user has opened it. */
const DONE_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface AgentEntry {
  readonly thread: EnvironmentThreadShell;
  readonly lastVisitedAt: string | undefined;
  /** A result the user has not opened yet. */
  readonly unseen: boolean;
  /** Orders the column, newest first. */
  readonly sortAt: string;
}

export function resolveAgentColumn(
  thread: EnvironmentThreadShell,
  lastVisitedAt: string | undefined,
  nowMs: number,
): AgentColumn | null {
  if (thread.archivedAt !== null) return null;
  if (resolveThreadRequest(thread) !== null) return "needsYou";
  const working = isThreadWorking(thread);
  if (!working && thread.interactionMode === "plan" && thread.hasActionableProposedPlan) {
    return "needsYou";
  }
  if (working) return "working";
  // A settled thread was put away by the user; only live work brings it back.
  if (thread.settledOverride === "settled") return null;
  if (isThreadInProgress(thread)) return "inProgress";
  const status = resolveThreadListRowStatus({ ...thread, lastVisitedAt });
  if (status === "failed" || status === "limited") return "failed";
  const run = thread.latestRun;
  if (run?.status !== "completed" || !run.completedAt) return null;
  if (hasUnseenCompletion({ ...thread, lastVisitedAt })) return "done";
  const completedAtMs = Date.parse(run.completedAt);
  return nowMs - completedAtMs <= DONE_WINDOW_MS ? "done" : null;
}

export function groupAgents(
  threads: readonly EnvironmentThreadShell[],
  lastVisitedAtOf: (thread: EnvironmentThreadShell) => string | undefined,
  nowMs: number,
): Record<AgentColumn, AgentEntry[]> {
  const columns: Record<AgentColumn, AgentEntry[]> = {
    needsYou: [],
    working: [],
    inProgress: [],
    done: [],
    failed: [],
  };
  for (const thread of threads) {
    const lastVisitedAt = lastVisitedAtOf(thread);
    const column = resolveAgentColumn(thread, lastVisitedAt, nowMs);
    if (column === null) continue;
    columns[column].push({
      thread,
      lastVisitedAt,
      unseen: column === "done" && hasUnseenCompletion({ ...thread, lastVisitedAt }),
      sortAt:
        (column === "done" ? thread.latestRun?.completedAt : null) ??
        thread.latestRun?.startedAt ??
        thread.updatedAt,
    });
  }
  for (const column of AGENT_COLUMNS) {
    columns[column].sort((a, b) => b.sortAt.localeCompare(a.sortAt));
  }
  return columns;
}

export type AgentColumns = Record<AgentColumn, AgentEntry[]>;

export interface AgentFilter {
  /** `environmentId:projectId`, or null for every project. */
  readonly projectKey: string | null;
  readonly groupId: string | null;
}

export const agentProjectKey = (thread: EnvironmentThreadShell) =>
  `${thread.environmentId}:${thread.projectId}`;

export function filterAgentColumns(columns: AgentColumns, filter: AgentFilter): AgentColumns {
  if (filter.projectKey === null && filter.groupId === null) return columns;
  return Object.fromEntries(
    AGENT_COLUMNS.map((column) => [
      column,
      columns[column].filter(
        ({ thread }) =>
          (filter.projectKey === null || agentProjectKey(thread) === filter.projectKey) &&
          (filter.groupId === null || thread.group?.id === filter.groupId),
      ),
    ]),
  ) as AgentColumns;
}

export function dashboardProjects(columns: AgentColumns) {
  const counts = new Map<string, number>();
  for (const column of AGENT_COLUMNS) {
    for (const { thread } of columns[column]) {
      const key = agentProjectKey(thread);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return [...counts].map(([key, count]) => ({ key, count })).toSorted((a, b) => b.count - a.count);
}

export function dashboardGroups(columns: AgentColumns) {
  const byId = new Map<string, { group: ThreadGroup; count: number }>();
  for (const column of AGENT_COLUMNS) {
    for (const { thread } of columns[column]) {
      if (!thread.group) continue;
      const known = byId.get(thread.group.id);
      if (known) {
        known.count += 1;
        // One member may carry the icon the others lack.
        if (!known.group.icon && thread.group.icon) known.group = thread.group;
      } else {
        byId.set(thread.group.id, { group: thread.group, count: 1 });
      }
    }
  }
  return [...byId.values()].toSorted(
    (a, b) => b.count - a.count || a.group.name.localeCompare(b.group.name),
  );
}

/** What "Next" walks through: agents waiting for the user, then the threads kept in progress. */
export function attentionQueue(columns: AgentColumns): AgentEntry[] {
  return [...columns.needsYou, ...columns.inProgress];
}

/** The entry after the open thread, wrapping around; null when nothing else waits. */
export function nextAttentionEntry(
  queue: readonly AgentEntry[],
  openThreadKey: string | null,
): AgentEntry | null {
  const keyOf = (entry: AgentEntry) =>
    scopedThreadKey(scopeThreadRef(entry.thread.environmentId, entry.thread.id));
  const index = queue.findIndex((entry) => keyOf(entry) === openThreadKey);
  const next = queue[(index + 1) % queue.length];
  return next === undefined || keyOf(next) === openThreadKey ? null : next;
}

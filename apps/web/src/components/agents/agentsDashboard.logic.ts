import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { isThreadInProgress } from "@t3tools/contracts";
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

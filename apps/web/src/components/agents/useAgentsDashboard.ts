// Fork customization: state shared by the agents dashboard page and its sidebar view.
import {
  type AtomCommandResult,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useGT, useMessages } from "gt-react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useThreadActions } from "../../hooks/useThreadActions";
import { useQuietThreadShells } from "../../state/entities";
import { useUiStateStore } from "../../uiStateStore";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { dashboardGroups, filterAgentColumns, type AgentColumn } from "./agentsDashboard.logic";
import {
  FORK_AGENTS_GROUP_FILTER_STORAGE_KEY,
  ForkAgentsGroupFilter,
  resolveAgentColumns,
} from "./forkAttention";

export function useAgentsDashboard() {
  const threads = useQuietThreadShells();
  const localVisits = useUiStateStore((state) => state.threadLastVisitedAtById);
  const nowMinute = useNowMinute();
  const [groupFilterRaw, setGroupFilter] = useLocalStorage(
    FORK_AGENTS_GROUP_FILTER_STORAGE_KEY,
    null,
    ForkAgentsGroupFilter,
  );
  const allColumns = resolveAgentColumns(threads, localVisits, Date.parse(`${nowMinute}:00.000Z`));
  const groups = dashboardGroups(allColumns);
  // A filter on a group that left the dashboard falls back to everything.
  const groupFilter = groups.some((entry) => entry.group.id === groupFilterRaw)
    ? groupFilterRaw
    : null;
  return {
    threads,
    allColumns,
    columns: filterAgentColumns(allColumns, groupFilter),
    groups,
    groupFilter,
    setGroupFilter,
  };
}

export function useAgentColumnLabels() {
  const gt = useGT();
  const columnLabel: Record<AgentColumn, string> = {
    needsYou: gt({ context: "agents dashboard column: agents waiting for the user" })`Needs you`,
    working: gt({ context: "agents dashboard column" })`Working`,
    inProgress: gt({
      context: "agents dashboard column: threads the user keeps to work on next",
    })`In progress`,
    done: gt({ context: "agents dashboard column: agents that finished" })`Finished`,
    failed: gt({ context: "agents dashboard column" })`Failed`,
  };
  return columnLabel;
}

export function useAgentCardActions() {
  const gt = useGT();
  const m = useMessages();
  const { settleThread, setThreadInProgress, confirmAndDeleteThread } = useThreadActions();
  const reportFailure = (result: AtomCommandResult<unknown, unknown>, title: string) => {
    if (result._tag !== "Failure" || isAtomCommandInterrupted(result)) return;
    const error = squashAtomCommandFailure(result);
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title,
        description:
          error instanceof Error
            ? (thrownErrorMessage(error, m) ?? error.message)
            : gt`An error occurred.`,
      }),
    );
  };
  return {
    // Settling clears the In progress marker too, as the Focus Done box does.
    settle: async (target: ScopedThreadRef, inProgress: boolean) => {
      if (inProgress) await setThreadInProgress(target, false);
      reportFailure(await settleThread(target), gt`Failed to settle thread`);
    },
    remove: async (target: ScopedThreadRef, title: string) => {
      reportFailure(await confirmAndDeleteThread(target, title), gt`Failed to delete thread`);
    },
  };
}

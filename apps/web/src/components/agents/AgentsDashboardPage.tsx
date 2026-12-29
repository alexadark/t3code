import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  type AtomCommandResult,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import {
  type ProjectIconColor,
  type ScopedThreadRef,
  type ThreadGroup,
  isThreadInProgress,
} from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";
import { CheckIcon, CornerDownRightIcon, Trash2Icon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { useThreadActions } from "../../hooks/useThreadActions";
import { cn } from "../../lib/utils";
import {
  projectIconColorClassName,
  projectIconSwatchClassName,
  threadGroupColor,
} from "../../projectIconColors";
import { useEnvironmentIdentities } from "../../state/environments";
import { useProjects, useQuietThreadShells } from "../../state/entities";
import { buildThreadRouteParams } from "../../threadRoutes";
import { useUiStateStore } from "../../uiStateStore";
import { AppRouteModal, AppRouteModalClose } from "../AppRouteModal";
import {
  resolveThreadLastVisitedAt,
  resolveThreadStatusPill,
  resolveWorkingStartedAt,
} from "../Sidebar.logic";
import { RelativeTimeLabel } from "../sidebar/SidebarThreadRow";
import { ScrollArea } from "../ui/scroll-area";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import {
  AGENT_COLUMNS,
  groupAgents,
  type AgentColumn,
  type AgentEntry,
} from "./agentsDashboard.logic";

const COLUMN_DOT_CLASS: Record<AgentColumn, string> = {
  needsYou: "bg-indigo-500 dark:bg-indigo-300/90",
  working: "bg-sky-500 dark:bg-sky-300/80",
  inProgress: "bg-in-progress",
  done: "bg-emerald-500 dark:bg-emerald-300/90",
  failed: "bg-red-500 dark:bg-red-300/90",
};

export function AgentsDashboardPage() {
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const threads = useQuietThreadShells();
  const projects = useProjects();
  const environments = useEnvironmentIdentities();
  const localVisits = useUiStateStore((state) => state.threadLastVisitedAtById);
  const nowMinute = useNowMinute();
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
  // Settling clears the In progress marker too, as the Focus Done box does.
  const settle = async (target: ScopedThreadRef, inProgress: boolean) => {
    if (inProgress) await setThreadInProgress(target, false);
    reportFailure(await settleThread(target), gt`Failed to settle thread`);
  };
  const remove = async (target: ScopedThreadRef, title: string) => {
    reportFailure(await confirmAndDeleteThread(target, title), gt`Failed to delete thread`);
  };

  const [groupFilterRaw, setGroupFilter] = useState<string | null>(null);
  const allColumns = groupAgents(
    threads,
    (thread) =>
      resolveThreadLastVisitedAt(
        thread.lastVisitedAt,
        localVisits[scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))],
      ),
    Date.parse(`${nowMinute}:00.000Z`),
  );
  const groups = dashboardGroups(allColumns);
  // A filter on a group that left the dashboard falls back to everything.
  const groupFilter = groups.some((entry) => entry.group.id === groupFilterRaw)
    ? groupFilterRaw
    : null;
  const columns =
    groupFilter === null
      ? allColumns
      : (Object.fromEntries(
          AGENT_COLUMNS.map((column) => [
            column,
            allColumns[column].filter((entry) => entry.thread.group?.id === groupFilter),
          ]),
        ) as typeof allColumns);
  const projectTitleByKey = new Map(
    projects.map((project) => [`${project.environmentId}:${project.id}`, project.title] as const),
  );
  const environmentLabelById = new Map(
    environments.map((environment) => [environment.environmentId, environment.label] as const),
  );
  const titleByThreadKey = new Map(
    threads.map((thread) => [`${thread.environmentId}:${thread.id}`, thread.title] as const),
  );
  const columnLabel: Record<AgentColumn, string> = {
    needsYou: gt({ context: "agents dashboard column: agents waiting for the user" })`Needs you`,
    working: gt({ context: "agents dashboard column" })`Working`,
    inProgress: gt({
      context: "agents dashboard column: threads the user keeps to work on next",
    })`In progress`,
    done: gt({ context: "agents dashboard column: agents that finished" })`Finished`,
    failed: gt({ context: "agents dashboard column" })`Failed`,
  };
  const fallbackStatus: Record<AgentColumn, string> = {
    needsYou: columnLabel.needsYou,
    working: columnLabel.working,
    inProgress: columnLabel.inProgress,
    done: gt({ context: "agent status: finished and already seen" })`Done`,
    failed: columnLabel.failed,
  };

  const settleLabel = gt`Settle thread`;
  const deleteLabel = gt`Delete thread`;

  const renderEntry = (column: AgentColumn, entry: AgentEntry) => {
    const { thread } = entry;
    const target = scopeThreadRef(thread.environmentId, thread.id);
    const pill = resolveThreadStatusPill({
      thread: { ...thread, lastVisitedAt: entry.lastVisitedAt },
    });
    const parentTitle =
      thread.lineage.parentThreadId === null
        ? undefined
        : titleByThreadKey.get(`${thread.environmentId}:${thread.lineage.parentThreadId}`);
    const place = [
      projectTitleByKey.get(`${thread.environmentId}:${thread.projectId}`),
      environments.length > 1 ? environmentLabelById.get(thread.environmentId) : undefined,
    ].filter((part) => part !== undefined && part !== "");
    return (
      <li key={`${thread.environmentId}:${thread.id}`} className="group/agent relative">
        <button
          type="button"
          onClick={() =>
            void navigate({
              to: "/$environmentId/$threadId",
              params: buildThreadRouteParams(target),
              // The dashboard is a stop on the way to the thread, not a page to go back to.
              replace: true,
            })
          }
          className="flex w-full cursor-pointer flex-col gap-1 rounded-lg border bg-card px-3 py-2 text-left transition-colors hover:bg-accent/60 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span className="flex items-start gap-2">
            <span
              className={cn(
                "line-clamp-2 min-w-0 flex-1 text-sm",
                column === "done" && !entry.unseen
                  ? "text-muted-foreground"
                  : "font-medium text-foreground",
              )}
            >
              {thread.title}
            </span>
            <span className="shrink-0 pt-0.5 text-xs text-muted-foreground tabular-nums">
              <RelativeTimeLabel
                timestamp={
                  column === "working"
                    ? (resolveWorkingStartedAt(thread) ?? entry.sortAt)
                    : entry.sortAt
                }
              />
            </span>
          </span>
          {thread.group ? <GroupTag group={thread.group} /> : null}
          {parentTitle ? (
            <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
              <CornerDownRightIcon aria-hidden className="size-3 shrink-0" />
              <span className="truncate">{parentTitle}</span>
            </span>
          ) : null}
          <span className="flex min-w-0 items-center gap-1.5 text-xs">
            <span
              aria-hidden
              className={cn(
                "size-1.5 shrink-0 rounded-full",
                pill?.dotClass ??
                  (column === "inProgress" ? "bg-in-progress" : "bg-muted-foreground/50"),
                pill?.pulse && "motion-safe:animate-status-pulse",
              )}
            />
            <span
              className={cn(
                "shrink-0",
                pill?.colorClass ??
                  (column === "inProgress" ? "text-in-progress" : "text-muted-foreground"),
              )}
            >
              {pill ? m(pill.label) : fallbackStatus[column]}
            </span>
            {place.length > 0 ? (
              <span className="truncate text-muted-foreground">· {place.join(" · ")}</span>
            ) : null}
          </span>
        </button>
        <span className="absolute end-1.5 bottom-1.5 flex gap-0.5 rounded-md bg-card opacity-0 transition-opacity group-focus-within/agent:opacity-100 group-hover/agent:opacity-100 pointer-coarse:opacity-100">
          {column === "working" ? null : (
            <CardAction
              label={settleLabel}
              onClick={() => void settle(target, isThreadInProgress(thread))}
            >
              <CheckIcon className="size-3.5" />
            </CardAction>
          )}
          <CardAction
            label={deleteLabel}
            destructive
            onClick={() => void remove(target, thread.title)}
          >
            <Trash2Icon className="size-3.5" />
          </CardAction>
        </span>
      </li>
    );
  };

  return (
    <AppRouteModal label={gt`Agents`}>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex min-h-12 shrink-0 items-center gap-1 border-b ps-5 pe-2">
          <h1 className="min-w-0 flex-1 truncate text-sm font-medium">
            <T>Agents</T>
          </h1>
          <AppRouteModalClose />
        </header>
        {groups.length > 0 ? (
          <div
            role="group"
            aria-label={gt`Filter by group`}
            className="flex shrink-0 flex-wrap items-center gap-1.5 border-b px-5 py-2.5"
          >
            <FilterChip
              pressed={groupFilter === null}
              onClick={() => setGroupFilter(null)}
              label={gt({ context: "agents dashboard filter: every group" })`All`}
            />
            {groups.map(({ group, count }) => (
              <FilterChip
                key={group.id}
                pressed={groupFilter === group.id}
                onClick={() => setGroupFilter(groupFilter === group.id ? null : group.id)}
                label={group.name}
                count={count}
                color={threadGroupColor(group)}
              />
            ))}
          </div>
        ) : null}
        <ScrollArea className="min-h-0 flex-1" observeContent>
          <div className="grid gap-x-4 gap-y-6 p-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {AGENT_COLUMNS.map((column) => (
              <section key={column} className="flex min-w-0 flex-col gap-2">
                <h2 className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <span
                    aria-hidden
                    className={cn("size-2 rounded-full", COLUMN_DOT_CLASS[column])}
                  />
                  <span className="text-foreground">{columnLabel[column]}</span>
                  <span className="tabular-nums">{columns[column].length}</span>
                </h2>
                {columns[column].length === 0 ? (
                  <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground/70">
                    <T>No agents</T>
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {columns[column].map((entry) => renderEntry(column, entry))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </ScrollArea>
      </div>
    </AppRouteModal>
  );
}

function CardAction(props: {
  readonly label: string;
  readonly destructive?: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        delay={300}
        render={
          <button
            type="button"
            aria-label={props.label}
            onClick={props.onClick}
            className={cn(
              "inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent",
              props.destructive ? "hover:text-destructive" : "hover:text-foreground",
            )}
          />
        }
      >
        {props.children}
      </TooltipTrigger>
      <TooltipPopup side="top">{props.label}</TooltipPopup>
    </Tooltip>
  );
}

function GroupTag(props: { readonly group: ThreadGroup }) {
  const color = threadGroupColor(props.group);
  return (
    <span className="flex min-w-0">
      <span
        className={cn(
          "inline-flex min-w-0 items-center gap-1 rounded-full border px-1.5 py-px text-2xs leading-4",
          projectIconColorClassName(color),
        )}
      >
        <span
          aria-hidden
          className={cn("size-1.5 shrink-0 rounded-full", projectIconSwatchClassName(color))}
        />
        <span className="truncate">{props.group.name}</span>
      </span>
    </span>
  );
}

function dashboardGroups(columns: Record<AgentColumn, AgentEntry[]>) {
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

function FilterChip(props: {
  readonly pressed: boolean;
  readonly onClick: () => void;
  readonly label: string;
  readonly count?: number;
  readonly color?: ProjectIconColor;
}) {
  return (
    <button
      type="button"
      aria-pressed={props.pressed}
      onClick={props.onClick}
      className={cn(
        "inline-flex max-w-56 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs transition-colors",
        props.pressed
          ? "border-foreground/30 bg-accent text-foreground"
          : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
      )}
    >
      {props.color ? (
        <span
          aria-hidden
          className={cn("size-2 shrink-0 rounded-full", projectIconSwatchClassName(props.color))}
        />
      ) : null}
      <span className={cn("truncate", props.color && projectIconColorClassName(props.color))}>
        {props.label}
      </span>
      {props.count === undefined ? null : (
        <span className="tabular-nums text-muted-foreground">{props.count}</span>
      )}
    </button>
  );
}

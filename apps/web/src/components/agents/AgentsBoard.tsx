// Fork customization: the agents board. It shares the main area with the open thread, so a card
// opens beside the columns instead of replacing them.
import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { type ProjectIconColor, type ThreadGroup, isThreadInProgress } from "@t3tools/contracts";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";
import {
  CheckIcon,
  CircleDotIcon,
  CornerDownRightIcon,
  FolderIcon,
  Maximize2Icon,
  SkipForwardIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../../lib/utils";
import {
  projectIconColorClassName,
  projectIconSwatchClassName,
  threadGroupColor,
} from "../../projectIconColors";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { useEnvironmentIdentities } from "../../state/environments";
import { useProjects } from "../../state/entities";
import { buildThreadRouteParams } from "../../threadRoutes";
import { CircleDotFilledIcon } from "../Icons";
import { resolveThreadStatusPill, resolveWorkingStartedAt } from "../Sidebar.logic";
import { RelativeTimeLabel } from "../sidebar/SidebarThreadRow";
import { Button } from "../ui/button";
import { ScrollArea } from "../ui/scroll-area";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { AgentCardGroupMenu } from "./AgentCardGroupMenu";
import {
  AGENTS_BOARD_MIN_WIDTH,
  AGENTS_THREAD_MIN_WIDTH,
  useAgentsBoardStore,
} from "./agentsBoardStore";
import {
  AGENT_COLUMNS,
  agentProjectKey,
  type AgentColumn,
  type AgentEntry,
} from "./agentsDashboard.logic";
import { NEXT_ATTENTION_SHORTCUT_LABEL, openNextAttention } from "./forkAttention";
import {
  useAgentCardActions,
  useAgentColumnLabels,
  useAgentsDashboard,
} from "./useAgentsDashboard";

const COLUMN_DOT_CLASS: Record<AgentColumn, string> = {
  needsYou: "bg-indigo-500 dark:bg-indigo-300/90",
  working: "bg-sky-500 dark:bg-sky-300/80",
  inProgress: "bg-in-progress",
  done: "bg-emerald-500 dark:bg-emerald-300/90",
  failed: "bg-red-500 dark:bg-red-300/90",
};

export function AgentsBoard() {
  const open = useAgentsBoardStore((state) => state.open);
  return open ? <OpenAgentsBoard /> : null;
}

function OpenAgentsBoard() {
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const router = useRouter();
  const paneKey = useAgentsBoardStore((state) => state.paneKey);
  const setPaneKey = useAgentsBoardStore((state) => state.setPaneKey);
  const setOpen = useAgentsBoardStore((state) => state.setOpen);
  const width = useAgentsBoardStore((state) => state.width);
  const projects = useProjects();
  const environments = useEnvironmentIdentities();
  const {
    threads,
    columns,
    projects: projectCounts,
    projectFilter,
    setProjectFilter,
    groups,
    groupFilter,
    setGroupFilter,
  } = useAgentsDashboard();
  const { settle, remove, setInProgress } = useAgentCardActions();
  const noProjectLabel = gt`No project`;
  const projectTitleByKey = new Map<string, string>(
    projects.map(
      (project) =>
        [
          `${project.environmentId}:${project.id}`,
          project.isScratch ? noProjectLabel : project.title,
        ] as const,
    ),
  );
  const environmentLabelById = new Map(
    environments.map((environment) => [environment.environmentId, environment.label] as const),
  );
  const titleByThreadKey = new Map(
    threads.map((thread) => [`${thread.environmentId}:${thread.id}`, thread.title] as const),
  );
  const columnLabel = useAgentColumnLabels();
  const fallbackStatus: Record<AgentColumn, string> = {
    needsYou: columnLabel.needsYou,
    working: columnLabel.working,
    inProgress: columnLabel.inProgress,
    done: gt({ context: "agent status: finished and already seen" })`Done`,
    failed: columnLabel.failed,
  };

  const settleLabel = gt`Settle thread`;
  const deleteLabel = gt`Delete thread`;
  const markInProgressLabel = gt`Mark In progress`;
  const removeInProgressLabel = gt`Remove In progress`;
  const nextLabel = gt`Next thread that needs you (${{ shortcut: NEXT_ATTENTION_SHORTCUT_LABEL }})`;
  const wholeBoardLabel = gt`Show the whole board`;
  const closeLabel = gt`Close the board`;
  const split = paneKey !== null;
  // Empty columns give their room to the thread beside the board.
  const shown = AGENT_COLUMNS.filter((column) => columns[column].length > 0);

  const renderEntry = (column: AgentColumn, entry: AgentEntry) => {
    const { thread } = entry;
    const target = scopeThreadRef(thread.environmentId, thread.id);
    const threadKey = scopedThreadKey(target);
    const inProgress = isThreadInProgress(thread);
    const pill = resolveThreadStatusPill({
      thread: { ...thread, lastVisitedAt: entry.lastVisitedAt },
    });
    const parentTitle =
      thread.lineage.parentThreadId === null
        ? undefined
        : titleByThreadKey.get(`${thread.environmentId}:${thread.lineage.parentThreadId}`);
    const projectTitle = projectTitleByKey.get(agentProjectKey(thread));
    const environmentLabel =
      environments.length > 1 ? environmentLabelById.get(thread.environmentId) : undefined;
    return (
      <li key={threadKey} className="group/agent relative">
        <button
          type="button"
          aria-current={paneKey === threadKey ? "true" : undefined}
          onClick={() => {
            // The route may already be on this thread, behind the whole board.
            setPaneKey(threadKey);
            void navigate({
              to: "/$environmentId/$threadId",
              params: buildThreadRouteParams(target),
            });
          }}
          className={cn(
            "flex w-full cursor-pointer flex-col gap-1 rounded-lg border bg-card px-3 py-2 text-left transition-colors hover:bg-accent/60 focus-visible:outline-2 focus-visible:outline-ring",
            paneKey === threadKey && "border-foreground/40 bg-accent/60",
          )}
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
          {projectTitle || thread.group ? (
            <span className="flex min-w-0 flex-wrap items-center gap-1">
              {projectTitle ? <ProjectTag title={projectTitle} /> : null}
              {thread.group ? <GroupTag group={thread.group} /> : null}
            </span>
          ) : null}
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
            {environmentLabel ? (
              <span className="truncate text-muted-foreground">· {environmentLabel}</span>
            ) : null}
          </span>
        </button>
        <span className="absolute end-1.5 bottom-1.5 flex gap-0.5 rounded-md bg-card opacity-0 transition-opacity group-focus-within/agent:opacity-100 group-hover/agent:opacity-100 has-data-popup-open:opacity-100 pointer-coarse:opacity-100">
          <CardAction
            label={inProgress ? removeInProgressLabel : markInProgressLabel}
            onClick={() => void setInProgress(target, !inProgress)}
          >
            {inProgress ? (
              <CircleDotFilledIcon className="size-3.5 text-in-progress" />
            ) : (
              <CircleDotIcon className="size-3.5" />
            )}
          </CardAction>
          <AgentCardGroupMenu thread={thread} />
          {column === "working" ? null : (
            <CardAction label={settleLabel} onClick={() => void settle(target, inProgress)}>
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
    <section
      aria-label={gt`Agents`}
      style={split ? { width } : undefined}
      className={cn(
        "relative flex h-dvh min-w-0 flex-col bg-background",
        // Alone the board takes the main area and the thread stays mounted, hidden, behind it.
        // The thread keeps a workable width however wide the board was left.
        split ? "border-e max-md:hidden [&+main]:min-w-104" : "flex-1 [&+main]:hidden",
      )}
    >
      {split ? <BoardResizeHandle label={gt`Resize the board`} /> : null}
      <header className="flex min-h-[52px] shrink-0 items-center gap-1 border-b ps-5 pe-2 [[data-state=collapsed]~&]:ps-14">
        <h1 className="min-w-0 flex-1 truncate text-sm font-medium">
          <T>Dashboard</T>
        </h1>
        <HeaderAction
          label={nextLabel}
          onClick={() => void openNextAttention(appAtomRegistry, router)}
        >
          <SkipForwardIcon />
        </HeaderAction>
        {split ? (
          <HeaderAction label={wholeBoardLabel} onClick={() => setPaneKey(null)}>
            <Maximize2Icon />
          </HeaderAction>
        ) : null}
        <HeaderAction label={closeLabel} onClick={() => setOpen(false)}>
          <XIcon />
        </HeaderAction>
      </header>
      {projectCounts.length > 1 || groups.length > 0 ? (
        <div className="flex shrink-0 flex-col gap-1.5 border-b px-5 py-2.5">
          {projectCounts.length > 1 ? (
            <div
              role="group"
              aria-label={gt`Filter by project`}
              className="flex flex-wrap items-center gap-1.5"
            >
              <FilterChip
                pressed={projectFilter === null}
                onClick={() => setProjectFilter(null)}
                label={gt({ context: "agents dashboard filter: every project" })`All projects`}
              />
              {projectCounts.map(({ key, count }) => (
                <FilterChip
                  key={key}
                  pressed={projectFilter === key}
                  onClick={() => setProjectFilter(projectFilter === key ? null : key)}
                  label={projectTitleByKey.get(key) ?? noProjectLabel}
                  count={count}
                  icon={<FolderIcon aria-hidden className="size-3 shrink-0" />}
                />
              ))}
            </div>
          ) : null}
          {groups.length > 0 ? (
            <div
              role="group"
              aria-label={gt`Filter by group`}
              className="flex flex-wrap items-center gap-1.5"
            >
              <FilterChip
                pressed={groupFilter === null}
                onClick={() => setGroupFilter(null)}
                label={gt({ context: "agents dashboard filter: every group" })`All groups`}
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
        </div>
      ) : null}
      <ScrollArea className="min-h-0 flex-1" observeContent>
        {shown.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            <T>No agents</T>
          </p>
        ) : (
          <div
            className={cn(
              "grid gap-x-4 gap-y-6 p-5",
              // Beside a thread the columns wrap to the board's width.
              split
                ? "grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]"
                : "sm:grid-flow-col sm:auto-cols-[minmax(15rem,22rem)]",
            )}
          >
            {shown.map((column) => (
              <section key={column} className="flex min-w-0 flex-col gap-2">
                <h2 className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <span
                    aria-hidden
                    className={cn("size-2 rounded-full", COLUMN_DOT_CLASS[column])}
                  />
                  <span className="text-foreground">{columnLabel[column]}</span>
                  <span className="tabular-nums">{columns[column].length}</span>
                </h2>
                <ul className="flex flex-col gap-1.5">
                  {columns[column].map((entry) => renderEntry(column, entry))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </ScrollArea>
    </section>
  );
}

function BoardResizeHandle(props: { readonly label: string }) {
  const resize = (clientX: number, handle: HTMLElement) => {
    const board = handle.parentElement;
    const shell = board?.parentElement;
    if (!board || !shell) return;
    const left = board.getBoundingClientRect().left;
    const max = shell.getBoundingClientRect().right - AGENTS_THREAD_MIN_WIDTH - left;
    const next = Math.min(max, Math.round(clientX - left));
    useAgentsBoardStore.getState().setWidth(Math.max(AGENTS_BOARD_MIN_WIDTH, next));
  };
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={props.label}
      className="absolute inset-y-0 -end-1 z-10 w-2 cursor-col-resize touch-none hover:bg-border active:bg-border"
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          resize(event.clientX, event.currentTarget);
      }}
      onPointerUp={() => useAgentsBoardStore.getState().saveWidth()}
    />
  );
}

function HeaderAction(props: {
  readonly label: string;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <SharedTooltipTrigger
      render={
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={props.label}
          onClick={props.onClick}
        />
      }
      label={props.label}
      side="bottom"
    >
      {props.children}
    </SharedTooltipTrigger>
  );
}

function ProjectTag(props: { readonly title: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1 rounded-full border px-1.5 py-px text-2xs leading-4 text-muted-foreground">
      <FolderIcon aria-hidden className="size-2.5 shrink-0" />
      <span className="truncate">{props.title}</span>
    </span>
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

function FilterChip(props: {
  readonly pressed: boolean;
  readonly onClick: () => void;
  readonly label: string;
  readonly count?: number;
  readonly color?: ProjectIconColor;
  readonly icon?: ReactNode;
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
      {props.icon}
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

// Fork customization: the agents dashboard as a view of the sidebar, so it stays beside the chat.
import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { isThreadInProgress } from "@t3tools/contracts";
import { useNavigate, useParams, useRouter } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { CheckIcon, SkipForwardIcon, Trash2Icon } from "lucide-react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { cn } from "../../lib/utils";
import { projectIconSwatchClassName, threadGroupColor } from "../../projectIconColors";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { useProjects } from "../../state/entities";
import { buildThreadRouteParams, resolveThreadRouteRef } from "../../threadRoutes";
import { resolveWorkingStartedAt } from "../Sidebar.logic";
import { RelativeTimeLabel } from "../sidebar/SidebarThreadRow";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { SidebarGroup, useSidebarMobile } from "../ui/sidebar";
import { CardAction, COLUMN_DOT_CLASS, FilterChip } from "./AgentsDashboardPage";
import { AGENT_COLUMNS, type AgentColumn, type AgentEntry } from "./agentsDashboard.logic";
import {
  FORK_SIDEBAR_VIEW_STORAGE_KEY,
  ForkSidebarView,
  NEXT_ATTENTION_SHORTCUT_LABEL,
  openNextAttention,
} from "./forkAttention";
import {
  useAgentCardActions,
  useAgentColumnLabels,
  useAgentsDashboard,
} from "./useAgentsDashboard";

export function useForkSidebarView() {
  return useLocalStorage(FORK_SIDEBAR_VIEW_STORAGE_KEY, "projects", ForkSidebarView);
}

export function AgentsSidebarToggle() {
  const gt = useGT();
  const router = useRouter();
  const [view, setView] = useForkSidebarView();
  const { allColumns } = useAgentsDashboard();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const needsYou = allColumns.needsYou.length;
  const nextLabel = gt`Next thread that needs you (${{ shortcut: NEXT_ATTENTION_SHORTCUT_LABEL }})`;
  const tabClass = (active: boolean) =>
    cn(
      "flex h-6 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-sm px-2 text-xs font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring/70",
      active
        ? "bg-sidebar-row-active text-sidebar-foreground"
        : "text-sidebar-muted-foreground hover:text-sidebar-foreground",
    );

  return (
    <div className="flex items-center gap-1 pb-1">
      <div
        role="group"
        aria-label={gt`Sidebar view`}
        className="flex min-w-0 flex-1 gap-0.5 rounded-md bg-sidebar-row-hover p-0.5"
      >
        <button
          type="button"
          aria-pressed={view === "projects"}
          onClick={() => setView("projects")}
          className={tabClass(view === "projects")}
        >
          <span className="truncate">
            <T>Projects</T>
          </span>
        </button>
        <button
          type="button"
          aria-pressed={view === "agents"}
          onClick={() => setView("agents")}
          className={tabClass(view === "agents")}
        >
          <span className="truncate">
            <T>Dashboard</T>
          </span>
          {needsYou > 0 ? (
            <span
              aria-label={gt`${{ count: needsYou }} need you`}
              className="rounded-full bg-primary px-1.5 text-2xs leading-4 text-primary-foreground tabular-nums"
            >
              {needsYou}
            </span>
          ) : null}
        </button>
      </div>
      <SharedTooltipTrigger
        render={
          <Button
            type="button"
            size="icon-micro"
            variant="ghost-muted"
            className="shrink-0"
            aria-label={nextLabel}
            onClick={() => {
              if (isMobile) setOpenMobile(false);
              void openNextAttention(appAtomRegistry, router);
            }}
          />
        }
        label={nextLabel}
      >
        <SkipForwardIcon className="size-3" />
      </SharedTooltipTrigger>
    </div>
  );
}

export function AgentsSidebarList() {
  const gt = useGT();
  const navigate = useNavigate();
  const projects = useProjects();
  const { columns, groups, groupFilter, setGroupFilter } = useAgentsDashboard();
  const { settle, remove } = useAgentCardActions();
  const columnLabel = useAgentColumnLabels();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const openRef = resolveThreadRouteRef(useParams({ strict: false }));
  const openKey = openRef === null ? null : scopedThreadKey(openRef);
  const projectTitleByKey = new Map(
    projects.map((project) => [`${project.environmentId}:${project.id}`, project.title] as const),
  );
  const settleLabel = gt`Settle thread`;
  const deleteLabel = gt`Delete thread`;
  const shown = AGENT_COLUMNS.filter((column) => columns[column].length > 0);

  const renderEntry = (column: AgentColumn, entry: AgentEntry) => {
    const { thread } = entry;
    const target = scopeThreadRef(thread.environmentId, thread.id);
    const active = scopedThreadKey(target) === openKey;
    const project = projectTitleByKey.get(`${thread.environmentId}:${thread.projectId}`);
    const place = [thread.group?.name, project].filter((part) => part !== undefined && part !== "");
    return (
      <li key={scopedThreadKey(target)} className="group/agent relative">
        <button
          type="button"
          aria-current={active ? "page" : undefined}
          onClick={() => {
            if (isMobile) setOpenMobile(false);
            void navigate({
              to: "/$environmentId/$threadId",
              params: buildThreadRouteParams(target),
            });
          }}
          className={cn(
            "flex w-full cursor-pointer flex-col gap-0.5 rounded-md px-2 py-1.5 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring/70",
            active
              ? "bg-sidebar-row-active text-sidebar-foreground"
              : "text-sidebar-foreground hover:bg-sidebar-row-hover",
          )}
        >
          <span className="flex items-start gap-2">
            <span
              className={cn(
                "line-clamp-2 min-w-0 flex-1 text-sm",
                column === "done" && !entry.unseen && "text-sidebar-muted-foreground",
                (column === "needsYou" || entry.unseen) && "font-medium",
              )}
            >
              {thread.title}
            </span>
            <span className="shrink-0 pt-0.5 text-xs text-sidebar-muted-foreground tabular-nums">
              <RelativeTimeLabel
                timestamp={
                  column === "working"
                    ? (resolveWorkingStartedAt(thread) ?? entry.sortAt)
                    : entry.sortAt
                }
              />
            </span>
          </span>
          {place.length > 0 ? (
            <span className="flex min-w-0 items-center gap-1.5 text-xs text-sidebar-muted-foreground">
              {thread.group ? (
                <span
                  aria-hidden
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    projectIconSwatchClassName(threadGroupColor(thread.group)),
                  )}
                />
              ) : null}
              <span className="truncate">{place.join(" · ")}</span>
            </span>
          ) : null}
        </button>
        <span className="absolute end-1 bottom-1 flex gap-0.5 rounded-md bg-sidebar opacity-0 transition-opacity group-focus-within/agent:opacity-100 group-hover/agent:opacity-100">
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
    <SidebarGroup className="flex-1">
      <div className="flex flex-col gap-3">
        {groups.length > 0 ? (
          <div role="group" aria-label={gt`Filter by group`} className="flex flex-wrap gap-1">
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
        {shown.length === 0 ? (
          <p className="px-2 py-4 text-center text-xs text-sidebar-muted-foreground">
            <T>No agents</T>
          </p>
        ) : (
          shown.map((column) => (
            <section key={column} className="flex min-w-0 flex-col gap-0.5">
              <h2 className="flex items-center gap-2 px-2 pb-0.5 text-xs font-medium text-sidebar-muted-foreground">
                <span aria-hidden className={cn("size-2 rounded-full", COLUMN_DOT_CLASS[column])} />
                <span className="text-sidebar-foreground">{columnLabel[column]}</span>
                <span className="tabular-nums">{columns[column].length}</span>
              </h2>
              <ul className="flex flex-col gap-px">
                {columns[column].map((entry) => renderEntry(column, entry))}
              </ul>
            </section>
          ))
        )}
      </div>
    </SidebarGroup>
  );
}

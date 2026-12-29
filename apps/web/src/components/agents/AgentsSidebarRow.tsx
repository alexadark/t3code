// Fork customization: the board's row at the top of the sidebar.
import { useRouter } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { LayoutDashboardIcon, SkipForwardIcon } from "lucide-react";

import { cn } from "../../lib/utils";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { useSidebarMobile } from "../ui/sidebar";
import { toggleAgentsBoard, useAgentsBoardStore } from "./agentsBoardStore";
import { NEXT_ATTENTION_SHORTCUT_LABEL, openNextAttention } from "./forkAttention";
import { useAgentsDashboard } from "./useAgentsDashboard";

export function AgentsSidebarRow() {
  const gt = useGT();
  const router = useRouter();
  const open = useAgentsBoardStore((state) => state.open);
  const { allColumns } = useAgentsDashboard();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const needsYou = allColumns.needsYou.length;
  const nextLabel = gt`Next thread that needs you (${{ shortcut: NEXT_ATTENTION_SHORTCUT_LABEL }})`;

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        aria-pressed={open}
        onClick={() => {
          if (isMobile) setOpenMobile(false);
          toggleAgentsBoard();
        }}
        className={cn(
          "flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium text-sidebar-foreground hover:bg-sidebar-row-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring/70",
          open && "bg-sidebar-row-active",
        )}
      >
        <LayoutDashboardIcon className="size-4 shrink-0 text-(--sidebar-icon-color)" />
        <span className="min-w-0 flex-1 truncate text-start">{gt`Dashboard`}</span>
        {needsYou > 0 ? (
          <span
            aria-label={gt`${{ count: needsYou }} need you`}
            className="rounded-full bg-primary px-1.5 text-2xs leading-4 text-primary-foreground tabular-nums"
          >
            {needsYou}
          </span>
        ) : null}
      </button>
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

// Fork customization: the pinned Focus row at the top of the sidebar.
import { useGT } from "gt-react";
import { CrosshairIcon, RefreshCwIcon } from "lucide-react";

import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { useSidebarMobile } from "../ui/sidebar";
import { useForkFocus } from "./useForkFocus";

export function FocusSidebarRow() {
  const gt = useGT();
  const { activeCount, open } = useForkFocus();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const run = (refresh: boolean) => {
    if (isMobile) setOpenMobile(false);
    void open(refresh);
  };

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => run(false)}
        className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium text-sidebar-foreground hover:bg-sidebar-row-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring/70"
      >
        <CrosshairIcon className="size-4 shrink-0 text-(--sidebar-icon-color)" />
        <span className="min-w-0 flex-1 truncate text-start">{gt`Focus`}</span>
        {activeCount > 0 ? (
          <span
            className="text-xs tabular-nums text-sidebar-muted-foreground"
            aria-label={gt`Threads active in the last 3 hours`}
          >
            {activeCount}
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
            aria-label={gt`Refresh the Focus brief`}
            onClick={() => run(true)}
          />
        }
        label={gt`Refresh the Focus brief`}
      >
        <RefreshCwIcon className="size-3" />
      </SharedTooltipTrigger>
    </div>
  );
}

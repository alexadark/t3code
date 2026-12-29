// Fork customization: closes the thread shown beside the agents board, from the thread's header.
import { useGT } from "gt-react";
import { XIcon } from "lucide-react";

import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { useAgentsBoardStore } from "./agentsBoardStore";

export function AgentsPaneClose() {
  const gt = useGT();
  const beside = useAgentsBoardStore((state) => state.open && state.paneKey !== null);
  const setPaneKey = useAgentsBoardStore((state) => state.setPaneKey);
  if (!beside) return null;
  const label = gt`Close this thread and show the whole board`;
  return (
    <SharedTooltipTrigger
      render={
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={label}
          onClick={() => setPaneKey(null)}
        />
      }
      label={label}
      side="bottom"
    >
      <XIcon />
    </SharedTooltipTrigger>
  );
}

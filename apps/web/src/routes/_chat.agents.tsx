import { createFileRoute, redirect } from "@tanstack/react-router";

import { useAgentsBoardStore } from "../components/agents/agentsBoardStore";

// Fork: the board lives in the main area, not on a page; an old link opens it there.
export const Route = createFileRoute("/_chat/agents")({
  beforeLoad: () => {
    useAgentsBoardStore.getState().setOpen(true);
    throw redirect({ to: "/", replace: true });
  },
});

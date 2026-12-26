import { createFileRoute } from "@tanstack/react-router";

import { AgentsDashboardPage } from "../components/agents/AgentsDashboardPage";

export const Route = createFileRoute("/_chat/agents")({
  component: AgentsDashboardPage,
});

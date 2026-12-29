// Fork customization: the dashboard's sidebar view, the "Next" jump and the Needs you count.
import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { AnyRouter } from "@tanstack/react-router";
import type { AtomRegistry } from "effect/reactivity";
import * as Schema from "effect/Schema";
import { getMessages, msg } from "gt-react";

import { readLocalStorageValue } from "../../hooks/useLocalStorage";
import { isMacPlatform } from "../../lib/utils";
import { environmentThreadShells } from "../../state/threads";
import { setForkAttentionCount } from "../../threadNotifications";
import { buildThreadRouteParams, resolveThreadRouteRef } from "../../threadRoutes";
import { useUiStateStore } from "../../uiStateStore";
import { isFocusThread } from "../focus/forkFocus.logic";
import { resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { toastManager } from "../ui/toast";
import {
  attentionQueue,
  filterAgentColumns,
  groupAgents,
  nextAttentionEntry,
  type AgentColumns,
} from "./agentsDashboard.logic";

export const FORK_SIDEBAR_VIEW_STORAGE_KEY = "t3code:fork-sidebar-view";
export const ForkSidebarView = Schema.Literals(["projects", "agents"]);
export const FORK_AGENTS_GROUP_FILTER_STORAGE_KEY = "t3code:fork-agents-group-filter";
export const ForkAgentsGroupFilter = Schema.NullOr(Schema.String);

export function resolveAgentColumns(
  threads: readonly EnvironmentThreadShell[],
  localVisits: Record<string, string>,
  nowMs: number,
): AgentColumns {
  return groupAgents(
    // The Focus brief has its own row; its refreshes are not results to read.
    threads.filter((thread) => !isFocusThread(thread)),
    (thread) =>
      resolveThreadLastVisitedAt(
        thread.lastVisitedAt,
        localVisits[scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))],
      ),
    nowMs,
  );
}

function readAgentColumns(registry: AtomRegistry.AtomRegistry): AgentColumns {
  return resolveAgentColumns(
    registry.get(environmentThreadShells.quietThreadShellsAtom),
    useUiStateStore.getState().threadLastVisitedAtById,
    Date.now(),
  );
}

/** Opens the next thread that waits for the user. The sidebar's group filter narrows it. */
export async function openNextAttention(
  registry: AtomRegistry.AtomRegistry,
  router: AnyRouter,
): Promise<void> {
  const filtered =
    readLocalStorageValue(FORK_SIDEBAR_VIEW_STORAGE_KEY, "projects", ForkSidebarView) === "agents"
      ? readLocalStorageValue(FORK_AGENTS_GROUP_FILTER_STORAGE_KEY, null, ForkAgentsGroupFilter)
      : null;
  const all = readAgentColumns(registry);
  const narrowed = attentionQueue(filterAgentColumns(all, filtered));
  // A filter on a group that left the dashboard falls back to everything.
  const queue = narrowed.length > 0 ? narrowed : attentionQueue(all);
  const openRef = resolveThreadRouteRef(router.state.matches.at(-1)?.params ?? {});
  const next = nextAttentionEntry(queue, openRef === null ? null : scopedThreadKey(openRef));
  if (next === null) {
    const m = await getMessages();
    toastManager.add({
      type: "info",
      title: queue.length > 0 ? m(msg("Nothing else needs you")) : m(msg("Nothing needs you")),
    });
    return;
  }
  await router.navigate({
    to: "/$environmentId/$threadId",
    params: buildThreadRouteParams(scopeThreadRef(next.thread.environmentId, next.thread.id)),
  });
}

/** Cmd+E (Ctrl+E off macOS). Fixed here: the official server rejects commands it does not know. */
export const NEXT_ATTENTION_SHORTCUT_LABEL = isMacPlatform(navigator.platform) ? "⌘E" : "Ctrl+E";

export function startForkAttention(registry: AtomRegistry.AtomRegistry, router: AnyRouter): void {
  const mac = isMacPlatform(navigator.platform);
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key.toLowerCase() !== "e" || event.shiftKey || event.altKey || event.repeat) return;
      if (mac ? !event.metaKey || event.ctrlKey : !event.ctrlKey || event.metaKey) return;
      // Ctrl+E is end-of-line in a shell.
      if (!mac && event.target instanceof Element && event.target.closest(".xterm")) return;
      event.preventDefault();
      event.stopPropagation();
      void openNextAttention(registry, router);
    },
    { capture: true },
  );
  const updateCount = () => setForkAttentionCount(readAgentColumns(registry).needsYou.length);
  registry.subscribe(environmentThreadShells.quietThreadShellsAtom, updateCount);
  updateCount();
}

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
import {
  buildThreadRouteParams,
  resolveThreadRouteRef,
  resolveThreadRouteTarget,
} from "../../threadRoutes";
import { useUiStateStore } from "../../uiStateStore";
import { isFocusThread } from "../focus/forkFocus.logic";
import { resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { isAppModalPage } from "../sidebar/mainAppLocation";
import { toastManager } from "../ui/toast";
import { useAgentsBoardStore } from "./agentsBoardStore";
import {
  attentionQueue,
  filterAgentColumns,
  groupAgents,
  nextAttentionEntry,
  type AgentColumns,
} from "./agentsDashboard.logic";

export const FORK_AGENTS_PROJECT_FILTER_STORAGE_KEY = "t3code:fork-agents-project-filter";
export const FORK_AGENTS_GROUP_FILTER_STORAGE_KEY = "t3code:fork-agents-group-filter";
export const ForkAgentsFilter = Schema.NullOr(Schema.String);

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

/** Opens the next thread that waits for the user. An open board's filters narrow it. */
export async function openNextAttention(
  registry: AtomRegistry.AtomRegistry,
  router: AnyRouter,
): Promise<void> {
  const all = readAgentColumns(registry);
  const narrowed = useAgentsBoardStore.getState().open
    ? attentionQueue(
        filterAgentColumns(all, {
          projectKey: readLocalStorageValue(
            FORK_AGENTS_PROJECT_FILTER_STORAGE_KEY,
            null,
            ForkAgentsFilter,
          ),
          groupId: readLocalStorageValue(
            FORK_AGENTS_GROUP_FILTER_STORAGE_KEY,
            null,
            ForkAgentsFilter,
          ),
        }),
      )
    : [];
  // A filter on a project or group that left the dashboard falls back to everything.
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
  // With the board up, a thread opened from anywhere shows beside it. Settings and Usage open
  // over the thread and are not a change of thread.
  const readRouteKey = () => {
    const target = resolveThreadRouteTarget(router.state.matches.at(-1)?.params ?? {});
    if (target === null) return null;
    return target.kind === "server" ? scopedThreadKey(target.threadRef) : target.draftId;
  };
  let routeKey = readRouteKey();
  router.subscribe("onResolved", () => {
    if (isAppModalPage(router.state.location.pathname)) return;
    const next = readRouteKey();
    if (next === routeKey) return;
    routeKey = next;
    const board = useAgentsBoardStore.getState();
    if (board.open) board.setPaneKey(next);
  });
  const updateCount = () => setForkAttentionCount(readAgentColumns(registry).needsYou.length);
  registry.subscribe(environmentThreadShells.quietThreadShellsAtom, updateCount);
  updateCount();
}

// Fork customization: horizontal tabs for open threads, and the split view beside the current one.
import { parseScopedThreadKey, scopedThreadKey } from "@t3tools/client-runtime/environment";
import {
  type EnvironmentThreadShell,
  threadRuntimeIsActive,
} from "@t3tools/client-runtime/state/models";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useGT } from "gt-react";
import { Columns2Icon, XIcon } from "lucide-react";
import { type MouseEvent, useEffect } from "react";

import { writeLocalStorageValue } from "../../hooks/useLocalStorage";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useClientSettings } from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import { readLocalApi } from "../../localApi";
import {
  isRightPanelOpen,
  selectThreadRightPanelState,
  useRightPanelStore,
} from "../../rightPanelStore";
import { useQuietThreadShells } from "../../state/entities";
import { textDirection } from "../../textDirection";
import { buildThreadRouteParams } from "../../threadRoutes";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { isFocusThread } from "../focus/forkFocus.logic";
import { threadTabKey, threadTabsFor } from "./threadTabs.logic";
import { useThreadTabsStore } from "./threadTabsStore";

export function ThreadTabs({ activeRef }: { readonly activeRef: ScopedThreadRef }) {
  const activeKey = scopedThreadKey(activeRef);
  const threads = useQuietThreadShells();
  const closed = useThreadTabsStore((state) => state.closed);
  const closeTabs = useThreadTabsStore((state) => state.close);
  const reopen = useThreadTabsStore((state) => state.reopen);
  const scope = useThreadTabsStore((state) => state.scope);
  const sharedPanelWidth = useClientSettings((settings) => settings.sharedPanelWidth);
  // The thread shown in the split, if any.
  const splitThreadId = useRightPanelStore((state) => {
    const panel = selectThreadRightPanelState(state.byThreadKey, activeRef);
    const surface = panel.surfaces.find((entry) => entry.id === panel.activeSurfaceId);
    return panel.isOpen && surface?.kind === "thread" ? surface.threadId : null;
  });
  const navigate = useNavigate();
  const nowMinute = useNowMinute();
  // Focus has its own pinned row.
  const tabs = threadTabsFor(
    threads.filter((thread) => !isFocusThread(thread)),
    activeKey,
    scope,
    new Set(closed),
    `${nowMinute}:00.000Z`,
  );
  const keys = tabs.map(threadTabKey);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a thread the router shows gets its closed tab back in persisted storage
  useEffect(() => {
    reopen(activeKey);
    // A thread opened from anywhere but a tab brings back its own group or project.
    const store = useThreadTabsStore.getState();
    if (store.keepScopeFor !== activeKey) store.setScope(null);
  }, [activeKey, reopen]);

  const open = (key: string) => {
    const ref = parseScopedThreadKey(key);
    if (ref === null) return;
    void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(ref) });
  };

  const close = (key: string) => {
    if (key === activeKey) {
      const index = keys.indexOf(key);
      const next = keys[index + 1] ?? keys[index - 1];
      if (next === undefined) void navigate({ to: "/" });
      else open(next);
    }
    closeTabs([key]);
  };

  /** `fraction` is the panel's share of the row; `keep` leaves an open split's width as it is. */
  const split = (ref: ScopedThreadRef, origin: HTMLElement, fraction: number | "keep") => {
    const panelOpen = isRightPanelOpen(activeRef);
    const share = fraction === "keep" ? (panelOpen ? null : 1 / 2) : fraction;
    const row = origin.closest("[data-chat-column]")?.parentElement;
    if (row && share !== null) {
      writeLocalStorageValue(
        sharedPanelWidth ? "t3code:preview-panel-width" : `t3code:preview-panel-width:${activeKey}`,
        Math.round(row.clientWidth * share),
        null,
        Schema.NullOr(Schema.Finite),
      );
    }
    useRightPanelStore.getState().openThread(activeRef, ref.threadId);
  };

  const toggleSplit = (ref: ScopedThreadRef, origin: HTMLElement, fraction: number | "keep") => {
    if (ref.threadId === splitThreadId) {
      useRightPanelStore.getState().closeSurface(activeRef, `thread:${ref.threadId}`);
    } else split(ref, origin, fraction);
  };

  return (
    <div
      role="tablist"
      // Above the timeline minimap, which reaches up under the header.
      className="relative z-50 flex h-8 shrink-0 items-stretch overflow-x-auto border-b border-border/60 bg-background px-2"
    >
      {tabs.map((thread, index) => (
        <ThreadTab
          key={keys[index]}
          tabKey={keys[index]!}
          shell={thread}
          activeRef={activeRef}
          onOpen={() => {
            useThreadTabsStore.getState().keepScopeOnOpen(keys[index]!);
            open(keys[index]!);
          }}
          onClose={() => close(keys[index]!)}
          onCloseOthers={() => {
            const key = keys[index]!;
            closeTabs(keys.filter((other) => other !== key));
            if (key !== activeKey) open(key);
          }}
          inSplit={parseScopedThreadKey(keys[index]!)?.threadId === splitThreadId}
          onSplit={split}
          onToggleSplit={toggleSplit}
        />
      ))}
    </div>
  );
}

function ThreadTab(props: {
  readonly tabKey: string;
  readonly shell: EnvironmentThreadShell;
  readonly activeRef: ScopedThreadRef;
  readonly onOpen: () => void;
  readonly onClose: () => void;
  readonly onCloseOthers: () => void;
  readonly inSplit: boolean;
  readonly onSplit: (ref: ScopedThreadRef, origin: HTMLElement, fraction: number | "keep") => void;
  readonly onToggleSplit: (
    ref: ScopedThreadRef,
    origin: HTMLElement,
    fraction: number | "keep",
  ) => void;
}) {
  const gt = useGT();
  const ref = parseScopedThreadKey(props.tabKey);
  const { shell } = props;
  if (ref === null) return null;
  const active = props.tabKey === scopedThreadKey(props.activeRef);
  // The panel shows threads of its own environment only.
  const canSplit = !active && ref.environmentId === props.activeRef.environmentId;
  const needsUser = shell.hasPendingApprovals || shell.hasPendingUserInput;
  const running = threadRuntimeIsActive(shell.runtime);

  const showMenu = async (event: MouseEvent<HTMLElement>) => {
    const api = readLocalApi();
    if (!api) return;
    event.preventDefault();
    const origin = event.currentTarget;
    const clicked = await api.contextMenu.show(
      [
        ...(canSplit
          ? ([
              { id: "split", label: gt`Open in split view` },
              { id: "split-half", label: gt`Open in split view, half width` },
              { id: "split-quarter", label: gt`Open in split view, quarter width` },
            ] as const)
          : []),
        { id: "close", label: gt`Close tab` },
        { id: "close-others", label: gt`Close other tabs` },
      ] as const,
      { x: event.clientX, y: event.clientY },
    );
    if (clicked === "split") props.onSplit(ref, origin, "keep");
    else if (clicked === "split-half") props.onSplit(ref, origin, 1 / 2);
    else if (clicked === "split-quarter") props.onSplit(ref, origin, 1 / 4);
    else if (clicked === "close") props.onClose();
    else if (clicked === "close-others") props.onCloseOthers();
  };

  return (
    <div
      className={cn(
        "group flex max-w-52 min-w-28 shrink-0 items-center gap-1 border-b-2 px-2 text-xs",
        active
          ? "border-foreground text-foreground"
          : "border-transparent text-muted-foreground hover:text-foreground",
      )}
      onContextMenu={(event) => void showMenu(event)}
      onAuxClick={(event) => {
        if (event.button === 1) props.onClose();
      }}
    >
      {needsUser || running ? (
        <span
          aria-hidden
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            needsUser ? "bg-info" : "bg-muted-foreground",
          )}
        />
      ) : null}
      <button
        type="button"
        role="tab"
        aria-selected={active}
        dir={textDirection(shell.title)}
        className="min-w-0 flex-1 truncate text-start"
        onClick={props.onOpen}
      >
        {shell.title}
      </button>
      {canSplit ? (
        <SharedTooltipTrigger
          render={
            <button
              type="button"
              aria-label={props.inSplit ? gt`Close split view` : gt`Open in split view`}
              aria-pressed={props.inSplit}
              className={cn(
                "shrink-0 focus-visible:opacity-100",
                props.inSplit ? "text-foreground" : "opacity-0 group-hover:opacity-100",
              )}
              onClick={(event) =>
                props.onToggleSplit(ref, event.currentTarget, event.altKey ? 1 / 4 : "keep")
              }
            >
              <Columns2Icon className="size-3" />
            </button>
          }
          label={
            props.inSplit
              ? gt`Close split view`
              : gt`Open in split view. Option-click for a quarter width.`
          }
          side="bottom"
        />
      ) : null}
      <button
        type="button"
        aria-label={gt`Close tab`}
        className="shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
        onClick={props.onClose}
      >
        <XIcon className="size-3" />
      </button>
    </div>
  );
}

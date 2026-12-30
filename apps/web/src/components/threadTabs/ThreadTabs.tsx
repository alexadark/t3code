// Fork customization: horizontal tabs for open threads, and the split view beside the current one.
import { parseScopedThreadKey, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { threadRuntimeIsActive } from "@t3tools/client-runtime/state/models";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useGT } from "gt-react";
import { Columns2Icon, XIcon } from "lucide-react";
import { type MouseEvent, useEffect } from "react";

import { writeLocalStorageValue } from "../../hooks/useLocalStorage";
import { useClientSettings } from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import { readLocalApi } from "../../localApi";
import { useRightPanelStore } from "../../rightPanelStore";
import { useQuietThreadShell } from "../../state/entities";
import { textDirection } from "../../textDirection";
import { buildThreadRouteParams } from "../../threadRoutes";
import { useThreadTabsStore } from "./threadTabsStore";

export function ThreadTabs({ activeRef }: { readonly activeRef: ScopedThreadRef }) {
  const activeKey = scopedThreadKey(activeRef);
  const keys = useThreadTabsStore((state) => state.keys);
  const setKeys = useThreadTabsStore((state) => state.setKeys);
  const add = useThreadTabsStore((state) => state.add);
  const sharedPanelWidth = useClientSettings((settings) => settings.sharedPanelWidth);
  const navigate = useNavigate();

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- records the thread the router shows in the persisted tab list
  useEffect(() => add(activeKey), [activeKey, add]);

  const open = (key: string) => {
    const ref = parseScopedThreadKey(key);
    if (ref === null) return;
    void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(ref) });
  };

  const close = (key: string) => {
    const index = keys.indexOf(key);
    const rest = keys.filter((other) => other !== key);
    setKeys(rest);
    if (key !== activeKey) return;
    const next = rest[index] ?? rest[index - 1];
    if (next === undefined) void navigate({ to: "/" });
    else open(next);
  };

  const split = (ref: ScopedThreadRef, origin: HTMLElement) => {
    // Halves the row the chat and the panel share; the divider still drags.
    const row = origin.closest("[data-chat-column]")?.parentElement;
    if (row) {
      writeLocalStorageValue(
        sharedPanelWidth ? "t3code:preview-panel-width" : `t3code:preview-panel-width:${activeKey}`,
        Math.round(row.clientWidth / 2),
        null,
        Schema.NullOr(Schema.Finite),
      );
    }
    useRightPanelStore.getState().openThread(activeRef, ref.threadId);
  };

  return (
    <div
      role="tablist"
      // Above the timeline minimap, which reaches up under the header.
      className="relative z-50 flex h-8 shrink-0 items-stretch overflow-x-auto border-b border-border/60 bg-background px-2"
    >
      {keys.map((key) => (
        <ThreadTab
          key={key}
          tabKey={key}
          activeRef={activeRef}
          onOpen={() => open(key)}
          onClose={() => close(key)}
          onCloseOthers={() => {
            setKeys([key]);
            if (key !== activeKey) open(key);
          }}
          onSplit={split}
        />
      ))}
    </div>
  );
}

function ThreadTab(props: {
  readonly tabKey: string;
  readonly activeRef: ScopedThreadRef;
  readonly onOpen: () => void;
  readonly onClose: () => void;
  readonly onCloseOthers: () => void;
  readonly onSplit: (ref: ScopedThreadRef, origin: HTMLElement) => void;
}) {
  const gt = useGT();
  const ref = parseScopedThreadKey(props.tabKey);
  const shell = useQuietThreadShell(ref);
  // Not listed yet, or deleted: the tab comes back once the thread does.
  if (ref === null || shell === null || shell.deletedAt != null) return null;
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
        ...(canSplit ? [{ id: "split", label: gt`Open in split view` } as const] : []),
        { id: "close", label: gt`Close tab` },
        { id: "close-others", label: gt`Close other tabs` },
      ] as const,
      { x: event.clientX, y: event.clientY },
    );
    if (clicked === "split") props.onSplit(ref, origin);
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
        <button
          type="button"
          aria-label={gt`Open in split view`}
          className="shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          onClick={(event) => props.onSplit(ref, event.currentTarget)}
        >
          <Columns2Icon className="size-3" />
        </button>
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

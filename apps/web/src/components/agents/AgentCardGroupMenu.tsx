// Fork customization: moves a board card's thread into a group, or out of its group.
import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { T, useGT } from "gt-react";
import { CheckIcon, ListTreeIcon } from "lucide-react";

import { cn } from "../../lib/utils";
import { projectIconSwatchClassName, threadGroupColor } from "../../projectIconColors";
import { readEnvironmentThreadGroupsEnabled } from "../../state/entities";
import { environmentThreadShells } from "../../state/threads";
import { openThreadGroupDialog, ungrouped, useSetThreadGroups } from "../ThreadGroupDialog";
import { Button } from "../ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "../ui/menu";

export function AgentCardGroupMenu(props: { readonly thread: EnvironmentThreadShell }) {
  const { thread } = props;
  const gt = useGT();
  const groups = useAtomValue(environmentThreadShells.listedThreadGroupsAtom);
  const setThreadGroups = useSetThreadGroups();
  if (!readEnvironmentThreadGroupsEnabled(thread.environmentId)) return null;
  const label = thread.group ? gt`Change group` : gt`Add to a group`;
  return (
    <Menu>
      <MenuTrigger
        render={<Button type="button" size="icon-xs" variant="ghost-muted" />}
        aria-label={label}
        title={label}
      >
        <ListTreeIcon className="size-3.5" />
      </MenuTrigger>
      <MenuPopup align="end" side="bottom">
        {groups.map((group) => {
          const current = thread.group?.id === group.id;
          return (
            <MenuItem
              key={group.id}
              disabled={current}
              onClick={() => void setThreadGroups([{ thread, group }])}
            >
              <span
                aria-hidden
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  projectIconSwatchClassName(threadGroupColor(group)),
                )}
              />
              <span className="min-w-0 flex-1 truncate">{group.name}</span>
              {current ? <CheckIcon aria-hidden className="size-3.5" /> : null}
            </MenuItem>
          );
        })}
        {groups.length > 0 ? <MenuSeparator /> : null}
        <MenuItem onClick={() => openThreadGroupDialog({ kind: "add", threads: [thread] })}>
          <T>New group…</T>
        </MenuItem>
        {thread.group ? (
          <MenuItem onClick={() => void setThreadGroups(ungrouped([thread]))}>
            <T>Remove from group</T>
          </MenuItem>
        ) : null}
      </MenuPopup>
    </Menu>
  );
}

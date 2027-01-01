// Fork customization: a Done box on each Focus brief line. Checking it settles the linked thread
// and clears its In progress marker, so the next brief lists it once under Done; unchecking reopens it.
import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { isThreadInProgress } from "@t3tools/contracts";
import { Atom } from "effect/reactivity";
import { useGT } from "gt-react";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "~/lib/utils";

import { useThreadActions } from "../../hooks/useThreadActions";
import { readThreadShell } from "../../state/entities";
import { environmentThreadShells } from "../../state/threads";
import { Checkbox } from "../ui/checkbox";
import { isFocusThread } from "./forkFocus.logic";

const NO_SHELL = Atom.make<EnvironmentThreadShell | null>(null);
const selectIsFocus = (shell: EnvironmentThreadShell | null) =>
  shell !== null && isFocusThread(shell);
const selectSettled = (shell: EnvironmentThreadShell | null) =>
  shell?.settledOverride === "settled";

/** A list item that starts with a thread link; outside a Focus thread it renders as is. */
export function FocusBriefItem({
  hostRef,
  target,
  children,
  ...props
}: ComponentProps<"li"> & {
  readonly hostRef: ScopedThreadRef | undefined;
  readonly target: ScopedThreadRef;
}) {
  const isFocus = useAtomValue(
    hostRef ? environmentThreadShells.quietThreadShellAtom(hostRef) : NO_SHELL,
    selectIsFocus,
  );
  if (!isFocus) return <li {...props}>{children}</li>;
  return (
    <li {...props} className={cn(props.className, "list-none")}>
      <FocusDoneRow target={target}>{children}</FocusDoneRow>
    </li>
  );
}

function FocusDoneRow(props: { readonly target: ScopedThreadRef; readonly children: ReactNode }) {
  const gt = useGT();
  const settled = useAtomValue(
    environmentThreadShells.quietThreadShellAtom(props.target),
    selectSettled,
  );
  const { settleThread, unsettleThread, setThreadInProgress } = useThreadActions();
  const toggle = async (done: boolean) => {
    if (!done) {
      await unsettleThread(props.target);
      return;
    }
    if (isThreadInProgress(readThreadShell(props.target) ?? {})) {
      await setThreadInProgress(props.target, false);
    }
    await settleThread(props.target);
  };

  return (
    <div className="flex items-start gap-2">
      <Checkbox
        className="mt-[0.2em]"
        checked={settled}
        aria-label={gt`Mark this thread done`}
        onCheckedChange={(checked) => void toggle(checked === true)}
      />
      <div className={cn("min-w-0", settled && "opacity-50")}>{props.children}</div>
    </div>
  );
}

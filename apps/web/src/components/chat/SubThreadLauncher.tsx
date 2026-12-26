import { createModelSelection } from "@t3tools/shared/model";
import {
  CommandId,
  type EnvironmentId,
  type ModelSelection,
  type NodeId,
  type ProjectId,
  type ProviderInstanceId,
  type RunId,
  type RuntimeMode,
  type ServerProvider,
  type ThreadId,
} from "@t3tools/contracts";
import type { UnifiedSettings } from "@t3tools/contracts/settings";
import type { ResolvedKeybindingsConfig } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { GitBranchPlusIcon } from "lucide-react";
import { useState } from "react";

import { randomUUID } from "~/lib/utils";
import { getAppModelOptionsForInstance } from "../../modelSelection";
import { providerInstanceEntriesFor } from "../../providerInstances";
import { orchestrationEnvironment } from "../../state/orchestration";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { toastManager } from "../ui/toast";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Textarea } from "../ui/textarea";
import { Toggle } from "../ui/toggle";
import { ProviderModelPicker } from "./ProviderModelPicker";

/** The parent's turn in progress; the server accepts a delegated task only under one. */
export interface SubThreadParentRun {
  readonly runId: RunId;
  readonly rootNodeId: NodeId;
}

/**
 * Fork: starts a sub-thread (a delegated child thread) with a chosen model. While the parent
 * works it dispatches `delegated_task.request` directly; otherwise it asks the parent agent
 * to call `delegate_task`, which costs the parent one short turn.
 */
export function SubThreadLauncher(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly projectId: ProjectId | null;
  readonly providerStatuses: ReadonlyArray<ServerProvider>;
  readonly settings: UnifiedSettings;
  readonly keybindings: ResolvedKeybindingsConfig;
  readonly readDefaultModelSelection: () => ModelSelection | null;
  readonly runtimeMode: RuntimeMode;
  readonly parentRun: SubThreadParentRun | null;
  readonly askAgent: (text: string) => Promise<void>;
}) {
  const gt = useGT();
  const dispatch = useOrchestrationCommand(orchestrationEnvironment.v2.dispatchCommand, {
    reportFailure: false,
  });
  const [open, setOpen] = useState(false);
  const [task, setTask] = useState("");
  const [pick, setPick] = useState<{ instanceId: ProviderInstanceId; model: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const entries = providerInstanceEntriesFor(
    props.providerStatuses,
    props.settings,
    props.projectId,
  );
  const selected =
    pick ??
    (entries[0]?.models[0]
      ? { instanceId: entries[0].instanceId, model: entries[0].models[0].slug }
      : null);
  const modelOptionsByInstance = new Map(
    entries.map((entry) => [
      entry.instanceId,
      getAppModelOptionsForInstance(
        props.settings,
        entry,
        entry.instanceId === selected?.instanceId ? selected.model : null,
      ),
    ]),
  );

  const launch = async () => {
    const text = task.trim();
    if (!selected || text.length === 0 || busy) return;
    setBusy(true);
    try {
      if (props.parentRun) {
        const result = await dispatch({
          environmentId: props.environmentId,
          input: {
            type: "delegated_task.request",
            createdBy: "user",
            creationSource: "web",
            commandId: CommandId.make(randomUUID()),
            parentThreadId: props.threadId,
            parentRunId: props.parentRun.runId,
            parentNodeId: props.parentRun.rootNodeId,
            task: text,
            modelSelection: createModelSelection(selected.instanceId, selected.model, []),
            runtimeMode: props.runtimeMode,
            interactionMode: "default",
            completionWake: "always",
          },
        });
        if (result._tag === "Failure") throw new Error(gt`Could not start the sub-thread.`);
      } else {
        const prompt = `Create a sub-thread with the delegate_task tool. Provider instance: ${selected.instanceId}. Model: ${selected.model}. Launch it right away without asking anything. Task for the sub-thread:\n\n${text}`;
        await props.askAgent(prompt);
      }
      setTask("");
      setPick(null);
      setOpen(false);
    } catch (error) {
      toastManager.add({
        type: "error",
        title: gt`Could not start the sub-thread.`,
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next && pick === null) {
          const current = props.readDefaultModelSelection();
          if (current) setPick({ instanceId: current.instanceId, model: current.model });
        }
        setOpen(next);
      }}
    >
      <SharedTooltipTrigger
        render={<span className="flex shrink-0" />}
        label={gt`Start a sub-thread`}
        side="bottom"
      >
        <PopoverTrigger
          render={
            <Toggle
              className="shrink-0 [-webkit-app-region:no-drag]"
              pressed={open}
              aria-label={gt`Start a sub-thread`}
              variant="ghost"
              size="sm"
            />
          }
        >
          <GitBranchPlusIcon className="size-4" />
        </PopoverTrigger>
      </SharedTooltipTrigger>
      <PopoverPopup side="bottom" align="end" width="md">
        <div className="flex flex-col gap-2">
          {selected ? (
            <ProviderModelPicker
              environmentId={props.environmentId}
              activeInstanceId={selected.instanceId}
              model={selected.model}
              lockedProvider={null}
              instanceEntries={entries}
              keybindings={props.keybindings}
              modelOptionsByInstance={modelOptionsByInstance}
              onInstanceModelChange={(instanceId, model) => setPick({ instanceId, model })}
            />
          ) : null}
          <Textarea
            value={task}
            onChange={(event) => setTask(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                void launch();
              }
            }}
            placeholder={gt`Task for the sub-thread`}
            rows={4}
            autoFocus
          />
          <p className="text-xs text-muted-foreground">
            {props.parentRun
              ? gt`Starts now, while this thread is working.`
              : gt`This thread's agent will start it, in a short turn.`}
          </p>
          <Button
            size="sm"
            disabled={!selected || task.trim().length === 0 || busy}
            onClick={() => void launch()}
          >
            {gt`Start sub-thread`}
          </Button>
        </div>
      </PopoverPopup>
    </Popover>
  );
}

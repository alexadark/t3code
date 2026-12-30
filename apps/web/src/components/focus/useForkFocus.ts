// Fork customization: opens the Focus thread, creating it on first use, and keeps the scheduled
// task that rewrites its brief in the background. Everything goes through commands the official
// server knows.
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import {
  DEFAULT_TEXT_GENERATION_MODEL_BY_PROVIDER,
  ProviderDriverKind,
  ProviderInstanceId,
  ScheduledTaskId,
  type EnvironmentId,
  type ModelSelection,
  type ProjectId,
  type ThreadId,
} from "@t3tools/contracts";
import { createModelSelection } from "@t3tools/shared/model";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { useScratchProject } from "../../hooks/useScratchProject";
import { newMessageId, newThreadId } from "../../lib/utils";
import { readEnvironmentProviders, usePrimaryEnvironmentId } from "../../state/environments";
import { useProjects, useQuietThreadShells } from "../../state/entities";
import { serverEnvironment } from "../../state/server";
import { threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { buildThreadRouteParams } from "../../threadRoutes";
import { DEFAULT_INTERACTION_MODE, DEFAULT_RUNTIME_MODE } from "../../types";
import { toastManager } from "../ui/toast";
import {
  FOCUS_BRIEF_PROMPT,
  FOCUS_GATE_SCRIPT,
  FOCUS_REFRESH_MS,
  FOCUS_THREAD_TAG,
  FOCUS_THREAD_TITLE,
  isFocusThread,
  selectFocusThreads,
} from "./forkFocus.logic";

const CLAUDE_DRIVER = ProviderDriverKind.make("claudeAgent");
// The sidebar row and the command palette can both open Focus; only one may create it.
let pendingOpen: Promise<void> | null = null;

const COMMANDCODE_INSTANCE_ID = ProviderInstanceId.make("commandcode");
// One task per server: saving it again with this id updates it in place.
const FOCUS_TASK_ID = ScheduledTaskId.make("fork-focus");
const taskSavedFor = new Set<string>();

/** DeepSeek V4.1 Flash through Command Code when it is there, else Claude Haiku. */
function briefModelSelection(environmentId: EnvironmentId): ModelSelection | null {
  const usable = (readEnvironmentProviders(environmentId) ?? []).filter(
    (provider) => provider.enabled && provider.installed,
  );
  for (const provider of usable) {
    if (provider.instanceId !== COMMANDCODE_INSTANCE_ID) continue;
    const flash =
      provider.models.find((entry) => entry.slug === "deepseek/deepseek-v4.1-flash") ??
      provider.models.find(
        (entry) => entry.slug.includes("deepseek") && entry.slug.includes("flash"),
      );
    if (flash) return createModelSelection(provider.instanceId, flash.slug, []);
  }
  const claude = usable.find((provider) => provider.driver === CLAUDE_DRIVER);
  if (!claude) return null;
  const model =
    claude.models.find((entry) => entry.slug.includes("haiku"))?.slug ??
    DEFAULT_TEXT_GENERATION_MODEL_BY_PROVIDER[CLAUDE_DRIVER] ??
    claude.models[0]?.slug;
  return model ? createModelSelection(claude.instanceId, model, []) : null;
}

export function useForkFocus() {
  const gt = useGT();
  const navigate = useNavigate();
  const threads = useQuietThreadShells();
  const projects = useProjects();
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const { openScratchProject } = useScratchProject();
  const nowMinute = useNowMinute();
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn, {
    label: "focus brief",
    reportFailure: false,
  });
  const setTag = useOrchestrationCommand(threadEnvironment.setTag, {
    label: "focus thread",
    reportFailure: false,
  });

  const upsertTask = useAtomCommand(serverEnvironment.upsertScheduledTask, {
    label: "focus task",
    reportFailure: false,
  });
  const runTaskNow = useAtomCommand(serverEnvironment.runScheduledTaskNow, {
    label: "focus brief",
    reportFailure: false,
  });

  const nowMs = Date.parse(`${nowMinute}:00.000Z`);
  const covered = selectFocusThreads(threads, nowMs);
  // Focus lives where the work is: its agent and its gate only see their own server's threads.
  const homeEnvironmentId = busiestEnvironment(threads) ?? primaryEnvironmentId;
  const focusThread = threads.find(
    (thread) =>
      isFocusThread(thread) &&
      thread.archivedAt === null &&
      thread.environmentId === homeEnvironmentId,
  );

  const fail = (description?: string) => {
    toastManager.add({ type: "error", title: gt`Could not open Focus.`, description });
  };

  const goTo = (environmentId: EnvironmentId, threadId: ThreadId) =>
    navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(scopeThreadRef(environmentId, threadId)),
    });

  const create = async () => {
    const environmentId = homeEnvironmentId;
    if (environmentId === null) return fail();
    const modelSelection = briefModelSelection(environmentId);
    if (modelSelection === null) return fail(gt`Focus needs the Claude provider.`);
    // The server's "No project" folder: no project instructions or hooks reach the Focus agent.
    const homeProject =
      (await openScratchProject(environmentId, gt`Could not open Focus.`)) ??
      projects.find((project) => project.environmentId === environmentId);
    if (!homeProject) return fail();
    const threadId = newThreadId();
    const createdAt = new Date().toISOString();
    const started = await startTurn({
      environmentId,
      input: {
        threadId,
        message: {
          messageId: newMessageId(),
          role: "user",
          text: FOCUS_BRIEF_PROMPT,
          attachments: [],
        },
        modelSelection,
        runtimeMode: DEFAULT_RUNTIME_MODE,
        interactionMode: DEFAULT_INTERACTION_MODE,
        bootstrap: {
          createThread: {
            projectId: homeProject.id,
            title: FOCUS_THREAD_TITLE,
            modelSelection,
            runtimeMode: DEFAULT_RUNTIME_MODE,
            interactionMode: DEFAULT_INTERACTION_MODE,
            branch: null,
            worktreePath: null,
            createdAt,
          },
        },
        createdAt,
      },
    });
    if (started._tag === "Failure") return fail();
    await setTag({
      environmentId,
      input: { threadId, tag: FOCUS_THREAD_TAG, tagged: true },
    });
    await saveTask(environmentId, homeProject.id, threadId);
    await goTo(environmentId, threadId);
  };

  // Saved once per page load: the task then carries this build's prompt, model and gate.
  const saveTask = async (
    environmentId: EnvironmentId,
    projectId: ProjectId,
    threadId: ThreadId,
  ) => {
    const key = `${environmentId}:${threadId}`;
    if (taskSavedFor.has(key)) return true;
    const modelSelection = briefModelSelection(environmentId);
    if (modelSelection === null) {
      fail(gt`Focus needs the Claude provider.`);
      return false;
    }
    const saved = await upsertTask({
      environmentId,
      input: {
        id: FOCUS_TASK_ID,
        title: FOCUS_THREAD_TITLE,
        prompt: FOCUS_BRIEF_PROMPT,
        enabled: true,
        schedule: { type: "interval", everyMs: FOCUS_REFRESH_MS },
        projectId,
        threadId,
        threadMode: "fresh_session",
        workspaceStrategy: { type: "root" },
        modelSelection,
        runtimeMode: DEFAULT_RUNTIME_MODE,
        interactionMode: DEFAULT_INTERACTION_MODE,
        gateScript: FOCUS_GATE_SCRIPT,
        creationSource: "web",
      },
    });
    if (saved._tag === "Failure") {
      fail(gt`The background refresh could not be set up.`);
      return false;
    }
    taskSavedFor.add(key);
    return true;
  };

  const reopen = async (thread: EnvironmentThreadShell, refresh: boolean) => {
    await goTo(thread.environmentId, thread.id);
    const ready = await saveTask(thread.environmentId, thread.projectId, thread.id);
    if (refresh && ready) {
      const ran = await runTaskNow({
        environmentId: thread.environmentId,
        input: { id: FOCUS_TASK_ID },
      });
      if (ran._tag === "Failure") fail();
    }
  };

  const open = (refresh = false) => {
    if (pendingOpen) return pendingOpen;
    pendingOpen = (focusThread ? reopen(focusThread, refresh) : create()).finally(() => {
      pendingOpen = null;
    });
    return pendingOpen;
  };

  return { activeCount: covered.length, open };
}

function busiestEnvironment(threads: readonly EnvironmentThreadShell[]): EnvironmentId | null {
  const counts = new Map<EnvironmentId, number>();
  for (const thread of threads) {
    if (thread.archivedAt !== null || isFocusThread(thread)) continue;
    counts.set(thread.environmentId, (counts.get(thread.environmentId) ?? 0) + 1);
  }
  let busiest: EnvironmentId | null = null;
  for (const [environmentId, count] of counts) {
    if (busiest === null || count > (counts.get(busiest) ?? 0)) busiest = environmentId;
  }
  return busiest;
}

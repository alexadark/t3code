// Fork customization: opens the Focus thread, creating it on first use, and asks it for a fresh
// brief when the last one is stale. Everything goes through commands the official server knows.
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import {
  DEFAULT_TEXT_GENERATION_MODEL_BY_PROVIDER,
  ProviderDriverKind,
  type EnvironmentId,
  type ThreadId,
} from "@t3tools/contracts";
import { createModelSelection } from "@t3tools/shared/model";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { newMessageId, newThreadId } from "../../lib/utils";
import {
  readEnvironmentProviders,
  useEnvironmentIdentities,
  usePrimaryEnvironmentId,
} from "../../state/environments";
import { useProjects, useQuietThreadShells } from "../../state/entities";
import { threadEnvironment } from "../../state/threads";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { buildThreadRouteParams } from "../../threadRoutes";
import { DEFAULT_INTERACTION_MODE, DEFAULT_RUNTIME_MODE } from "../../types";
import { toastManager } from "../ui/toast";
import {
  BRIEF_STALE_MS,
  FOCUS_THREAD_TAG,
  FOCUS_THREAD_TITLE,
  buildFocusBriefPrompt,
  isFocusThread,
  lastActivityMs,
  selectFocusThreads,
} from "./forkFocus.logic";

const CLAUDE_DRIVER = ProviderDriverKind.make("claudeAgent");
// The sidebar row and the command palette can both open Focus; only one may create it.
let pendingOpen: Promise<void> | null = null;

function haikuSelection(environmentId: EnvironmentId) {
  const claude = (readEnvironmentProviders(environmentId) ?? []).find(
    (provider) => provider.driver === CLAUDE_DRIVER && provider.enabled && provider.installed,
  );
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
  const environments = useEnvironmentIdentities();
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const nowMinute = useNowMinute();
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn, {
    label: "focus brief",
    reportFailure: false,
  });
  const setTag = useOrchestrationCommand(threadEnvironment.setTag, {
    label: "focus thread",
    reportFailure: false,
  });

  const nowMs = Date.parse(`${nowMinute}:00.000Z`);
  const covered = selectFocusThreads(threads, nowMs);
  const focusThread =
    threads.find(
      (thread) =>
        isFocusThread(thread) &&
        thread.archivedAt === null &&
        thread.environmentId === primaryEnvironmentId,
    ) ?? threads.find((thread) => isFocusThread(thread) && thread.archivedAt === null);

  const briefPrompt = () => {
    const projectTitleByKey = new Map(
      projects.map((project) => [`${project.environmentId}:${project.id}`, project.title]),
    );
    const labelById = new Map(environments.map((env) => [env.environmentId, env.label]));
    return buildFocusBriefPrompt({
      threads: selectFocusThreads(threads, Date.now()),
      projectTitleOf: (thread) =>
        projectTitleByKey.get(`${thread.environmentId}:${thread.projectId}`) ?? "?",
      environmentLabelOf: (thread) =>
        environments.length > 1 ? (labelById.get(thread.environmentId) ?? null) : null,
      nowMs: Date.now(),
    });
  };

  const fail = (description?: string) => {
    toastManager.add({ type: "error", title: gt`Could not open Focus.`, description });
  };

  const goTo = (environmentId: EnvironmentId, threadId: ThreadId) =>
    navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(scopeThreadRef(environmentId, threadId)),
    });

  const create = async () => {
    if (primaryEnvironmentId === null) return fail();
    const modelSelection = haikuSelection(primaryEnvironmentId);
    if (modelSelection === null) return fail(gt`Focus needs the Claude provider.`);
    const homeProject =
      projects.find(
        (project) =>
          project.environmentId === primaryEnvironmentId &&
          project.id === newestThreadIn(threads, primaryEnvironmentId)?.projectId,
      ) ?? projects.find((project) => project.environmentId === primaryEnvironmentId);
    if (!homeProject) return fail();
    const threadId = newThreadId();
    const createdAt = new Date().toISOString();
    const started = await startTurn({
      environmentId: primaryEnvironmentId,
      input: {
        threadId,
        message: { messageId: newMessageId(), role: "user", text: briefPrompt(), attachments: [] },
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
      environmentId: primaryEnvironmentId,
      input: { threadId, tag: FOCUS_THREAD_TAG, tagged: true },
    });
    await goTo(primaryEnvironmentId, threadId);
  };

  const reopen = async (thread: EnvironmentThreadShell, refresh: boolean) => {
    const stale =
      thread.latestUserMessageAt === null ||
      Date.now() - Date.parse(thread.latestUserMessageAt) > BRIEF_STALE_MS;
    await goTo(thread.environmentId, thread.id);
    if ((refresh || stale) && !isThreadWorking(thread)) {
      const sent = await startTurn({
        environmentId: thread.environmentId,
        input: {
          threadId: thread.id,
          message: {
            messageId: newMessageId(),
            role: "user",
            text: briefPrompt(),
            attachments: [],
          },
          runtimeMode: thread.runtimeMode,
          interactionMode: thread.interactionMode,
        },
      });
      if (sent._tag === "Failure") fail();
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

function newestThreadIn(threads: readonly EnvironmentThreadShell[], environmentId: EnvironmentId) {
  let newest: EnvironmentThreadShell | undefined;
  for (const thread of threads) {
    if (thread.environmentId !== environmentId || isFocusThread(thread)) continue;
    if (!newest || lastActivityMs(thread) > lastActivityMs(newest)) newest = thread;
  }
  return newest;
}

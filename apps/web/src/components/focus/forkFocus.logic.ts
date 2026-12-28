// Fork customization: Focus is one tagged thread that sums up what Alexandra has been working on
// lately, so she can see where she stands across parallel threads and ask about it.
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import { resolveThreadRequest } from "@t3tools/client-runtime/state/thread-status";
import { isThreadInProgress } from "@t3tools/contracts";
import { formatThreadLink } from "@t3tools/shared/threadLinks";

export const FOCUS_THREAD_TAG = "focus";
export const FOCUS_THREAD_TITLE = "Focus";

const ACTIVITY_WINDOW_MS = 3 * 60 * 60 * 1000;
/** A brief younger than this is shown as is when Focus opens. */
export const BRIEF_STALE_MS = 15 * 60 * 1000;
const MAX_BRIEF_THREADS = 40;

export const isFocusThread = (thread: { readonly tags?: ReadonlyArray<string> | undefined }) =>
  thread.tags?.includes(FOCUS_THREAD_TAG) === true;

export function lastActivityMs(thread: EnvironmentThreadShell): number {
  const times = [
    thread.latestUserMessageAt,
    thread.latestRun?.startedAt,
    thread.latestRun?.completedAt,
  ].flatMap((value) => (value ? [Date.parse(value)] : []));
  return times.length === 0 ? 0 : Math.max(...times);
}

/** Threads the brief covers: recent activity or the In progress marker, newest first. */
export function selectFocusThreads(
  threads: readonly EnvironmentThreadShell[],
  nowMs: number,
): EnvironmentThreadShell[] {
  return threads
    .filter(
      (thread) =>
        thread.archivedAt === null &&
        thread.lineage.parentThreadId === null &&
        !isFocusThread(thread) &&
        (isThreadInProgress(thread) ||
          isThreadWorking(thread) ||
          nowMs - lastActivityMs(thread) <= ACTIVITY_WINDOW_MS),
    )
    .sort((a, b) => lastActivityMs(b) - lastActivityMs(a))
    .slice(0, MAX_BRIEF_THREADS);
}

function statusOf(thread: EnvironmentThreadShell): string {
  if (resolveThreadRequest(thread) !== null) return "needs you";
  if (isThreadWorking(thread)) return "working";
  return "idle";
}

function clockOf(ms: number): string {
  return ms === 0
    ? "unknown"
    : new Date(ms).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

export function buildFocusBriefPrompt(input: {
  readonly threads: readonly EnvironmentThreadShell[];
  readonly projectTitleOf: (thread: EnvironmentThreadShell) => string;
  readonly environmentLabelOf: (thread: EnvironmentThreadShell) => string | null;
  readonly nowMs: number;
}): string {
  const lines = input.threads.map((thread) => {
    const environment = input.environmentLabelOf(thread);
    return [
      `- ${formatThreadLink({ environmentId: thread.environmentId, threadId: thread.id }, thread.title)}`,
      `project: ${input.projectTitleOf(thread)}${environment ? ` (${environment})` : ""}`,
      `status: ${statusOf(thread)}`,
      ...(isThreadInProgress(thread) ? ["marked In progress"] : []),
      `last activity: ${clockOf(lastActivityMs(thread))}`,
      `environmentId: ${thread.environmentId}`,
      `threadId: ${thread.id}`,
    ].join(" · ");
  });
  // oxlint-disable-next-line t3code/no-untranslated-copy -- prompt sent to the Focus agent, not UI copy
  return `You are Focus, Alexandra's overview of her own work in T3 Code. She runs many threads in parallel and loses track; your job is to lower her cognitive load.

Below are her threads with activity in the last 3 hours, plus the ones she marked In progress. Current time: ${clockOf(input.nowMs)}.

For each thread, read its last few messages with t3_thread_read (pass its environmentId and threadId, messages view, a small limit) to learn what was done there. Read only: never send to, change or start any thread, and never touch files.

Answer in French, informal "tu", short and concrete, in this structure:

## <subject>
<1–2 sentences: where she stands on this subject>
- <thread link exactly as given below> · <project>: <what was done there, 12 words max>. <"Ensuite : …" only when the next step is clear>

Group threads by real subject, not by project; a subject can span projects. Inside a group, threads waiting on her (status "needs you") come first and say so. Leave no listed thread out. End with one line: **Prochaine chose à faire :** one recommendation with its thread link. No preamble, no closing summary.${lines.length === 0 ? "\n\nThere are no such threads: say in one line that nothing is under way in the last 3 hours." : `\n\nThreads:\n${lines.join("\n")}`}

Afterwards she may ask follow-up questions (where am I, what next, what is still open). Answer them from these threads, reading more with t3_thread_read or t3_thread_list when needed, always naming threads by their link.`;
}

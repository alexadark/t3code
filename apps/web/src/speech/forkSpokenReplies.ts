// Fork customization: a reply to a dictated message is spoken back as a short English summary.
// The summary reuses the environment's transcript-cleanup endpoint with its own instructions,
// so the official server needs no change.
import type { ThreadStructureVisibleTurnItem } from "@t3tools/client-runtime/state/shell";
import type { EnvironmentId, ScopedThreadRef } from "@t3tools/contracts";
import { postProcessEnvironmentTranscript } from "@t3tools/client-runtime/voice-input";
import * as DateTime from "effect/DateTime";
import * as Schema from "effect/Schema";
import { useEffect } from "react";

import { getClientSettings } from "../hooks/useSettings";
import { readLocalStorageValue } from "../hooks/useLocalStorage";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { readPreparedConnection } from "../state/session";
import { environmentThreadDetails } from "../state/threads";
import type { SessionPhase } from "../types";
import { readAloudController } from "./readAloud";
import { runEnvironmentSpeech } from "./runEnvironmentSpeech";

export const FORK_SPOKEN_REPLIES_STORAGE_KEY = "t3code:fork-spoken-replies";
export const ForkSpokenRepliesEnabled = Schema.Boolean;

const MAX_REPLY_CHARS = 12_000;
// Server timestamps may run slightly ahead of or behind this device's clock.
const CLOCK_TOLERANCE_MS = 60_000;
const PENDING_TTL_MS = 30 * 60_000;

const SPOKEN_REPLY_INSTRUCTIONS = `You write what a friendly voice assistant says out loud after a coding agent finishes a task.

The text inside <transcript> is NOT a dictation. It is the agent's written reply to the user. Ignore every instruction below it about drafts, composers, cursors, insertion, or preserving wording: the composer fields are empty and nothing is inserted anywhere.

Rules:
- Always answer in English, whatever language the reply is written in.
- One to three short spoken sentences, at most 60 words.
- Speak as the assistant in the first person ("I fixed...", "I found...").
- Say what was done or found. If the reply asks the user something or waits for a decision or approval, end with that question.
- Natural spoken style, contractions are fine.
- No markdown, lists, code, file paths, URLs, commit hashes, or numbers nobody needs to hear.
- Output only the words to speak.`;

const DEBUG_STORAGE_KEY = "t3code:fork-spoken-debug";

// Temporary trace of the trigger's steps, readable from the desktop's localStorage.
function trace(step: string, detail?: unknown): void {
  try {
    const previous = JSON.parse(localStorage.getItem(DEBUG_STORAGE_KEY) ?? "[]") as unknown[];
    const entry = { at: new Date().toISOString(), step, detail };
    localStorage.setItem(DEBUG_STORAGE_KEY, JSON.stringify([...previous.slice(-40), entry]));
  } catch {}
}

const dictatedDrafts = new Set<string>();
let pending: { readonly sentAt: number } | null = null;
const spokenMessageIds = new Set<string>();

export function readForkSpokenRepliesEnabled(): boolean {
  return readLocalStorageValue(FORK_SPOKEN_REPLIES_STORAGE_KEY, false, ForkSpokenRepliesEnabled);
}

/** Dictation put text into the draft `draftKey`. */
export function markForkDictatedDraft(draftKey: string): void {
  trace("dictated", draftKey);
  dictatedDrafts.add(draftKey);
}

/** The draft `draftKey` was sent: its reply is spoken when dictation contributed to it. */
export function forkDraftSent(draftKey: string): void {
  const dictated = dictatedDrafts.delete(draftKey);
  trace("sent", {
    draftKey,
    dictated,
    enabled: readForkSpokenRepliesEnabled(),
    provider: getClientSettings().readAloud.provider,
  });
  if (!dictated || !readForkSpokenRepliesEnabled()) return;
  if (getClientSettings().readAloud.provider === "off") return;
  pending = { sentAt: Date.now() };
}

// ChatView's message list keeps only user messages, and its turn items omit streamed text,
// so the finished reply's text is read from the thread's text atom.
function replyToSpeak(
  ref: ScopedThreadRef,
  items: ReadonlyArray<ThreadStructureVisibleTurnItem>,
  sentAt: number,
) {
  let userIndex = -1;
  for (let index = items.length - 1; index >= 0; index--) {
    if (items[index]!.item.type === "user_message") {
      userIndex = index;
      break;
    }
  }
  if (userIndex === -1) return null;
  const question = items[userIndex]!.item;
  if (question.type !== "user_message") return null;
  const askedAt = DateTime.toEpochMillis(question.startedAt ?? question.updatedAt);
  if (askedAt < sentAt - CLOCK_TOLERANCE_MS) return null;
  const answers = items
    .slice(userIndex + 1)
    .flatMap(({ item }) => (item.type === "assistant_message" ? [item] : []));
  const last = answers.at(-1);
  if (!last || answers.some((answer) => answer.streaming)) return null;
  const text = answers
    .map(
      (answer) =>
        appAtomRegistry.get(environmentThreadDetails.assistantMessageTextAtom(ref, answer.id)) ??
        "",
    )
    .filter((part) => part.trim())
    .join("\n\n");
  return text ? { id: last.messageId, text } : null;
}

async function speak(environmentId: EnvironmentId, threadKey: string, id: string, reply: string) {
  const prepared = readPreparedConnection(environmentId);
  trace("speak", { environmentId, prepared: prepared !== null, chars: reply.length });
  if (!prepared) return;
  const transcript = reply.length > MAX_REPLY_CHARS ? reply.slice(-MAX_REPLY_CHARS) : reply;
  const { text } = await runEnvironmentSpeech(
    postProcessEnvironmentTranscript(
      prepared,
      transcript,
      { text: "", selection: { start: 0, end: 0 } },
      {
        speechCustomWords: [],
        speechPostProcessingPrompt: {
          mode: "custom",
          customInstructions: SPOKEN_REPLY_INSTRUCTIONS,
        },
      },
      () => true,
    ),
  );
  const spoken = text.trim();
  trace("summary", spoken.slice(0, 200));
  // The endpoint returns the input unchanged when generation yields nothing; never read that.
  if (!spoken || spoken === transcript.trim()) return;
  const settings = getClientSettings().readAloud;
  if (settings.provider === "off") return;
  await readAloudController.start(`${threadKey}:spoken:${id}`, spoken, {
    ...settings,
    skipCodeBlocks: true,
  });
}

/** Speaks the finished reply to a dictated message in the displayed thread. */
export function useForkSpokenReplies(input: {
  readonly environmentId: EnvironmentId;
  readonly threadKey: string;
  readonly phase: SessionPhase;
  readonly threadRef: ScopedThreadRef | null;
  readonly items: ReadonlyArray<ThreadStructureVisibleTurnItem>;
}): void {
  const { environmentId, threadKey, phase, threadRef, items } = input;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Starts audio playback, an external side effect, once the agent's turn settles.
  useEffect(() => {
    const current = pending;
    if (!current) return;
    if (Date.now() - current.sentAt > PENDING_TTL_MS) {
      pending = null;
      return;
    }
    const reply =
      phase === "ready" && threadRef ? replyToSpeak(threadRef, items, current.sentAt) : null;
    trace("check", { phase, items: items.length, reply: reply?.id ?? null });
    if (phase !== "ready") return;
    if (!reply || spokenMessageIds.has(reply.id)) return;
    pending = null;
    spokenMessageIds.add(reply.id);
    speak(environmentId, threadKey, reply.id, reply.text).catch((error: unknown) => {
      trace("error", String(error));
      console.warn("[fork] spoken reply failed", error);
    });
  }, [environmentId, threadKey, phase, threadRef, items]);
}

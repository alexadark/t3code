// Fork customization: a message opening with "voice" or "concise" sets its thread's reply mode
// until "normal". Each mode appends a style note to every message, so it works with any provider;
// voice also speaks each finished reply. The note is hidden from the message bubble.
import * as Schema from "effect/Schema";

import { readLocalStorageValue, writeLocalStorageValue } from "../../hooks/useLocalStorage";

export type ForkReplyMode = "voice" | "concise";

const STORAGE_KEY = "t3code:fork-reply-modes";
const ForkReplyModes = Schema.Record(Schema.String, Schema.Literals(["voice", "concise"]));

const NOTE_OPEN = "<fork_reply_style>";
const NOTE_CLOSE = "</fork_reply_style>";
const CONCISE_NOTE = `${NOTE_OPEN}
Reply concisely: keep every result, decision, caveat and action the user needs, in their language, but cut restatement, process narration, hedging and filler. Short paragraphs or bullets, about half your usual length. This style holds until a message opens with "normal". The work itself does not change.
${NOTE_CLOSE}`;
const VOICE_NOTE = `${NOTE_OPEN}
Voice mode: the user listens to your reply read aloud. Reply in spoken, conversational English, as you would say it to them: short sentences, no headings, tables, code blocks, file paths or long lists. Lead with the answer, keep only what they need to decide or do next, and stay brief, a few sentences when possible. Put anything long or technical in one plain line saying where it is. This style holds until a message opens with "normal". The work itself does not change.
${NOTE_CLOSE}`;
const NOTE = /\n*<fork_reply_style>[\s\S]*?<\/fork_reply_style>\s*$/;

// Any message opening with the word counts: dictation often drops the comma after it.
const COMMAND = /^\s*(stop voice|stop concise|stop vocal|voice|concise|concis|normal)\b/i;

const readModes = () => readLocalStorageValue(STORAGE_KEY, {}, ForkReplyModes);

export function forkReplyMode(threadId: string): ForkReplyMode | null {
  return readModes()[threadId] ?? null;
}

export function forkVoiceModeActive(): boolean {
  return Object.values(readModes()).includes("voice");
}

/** Applies a leading mode word to the thread, then returns the text to send. */
export function forkTextForSend(threadId: string, text: string): string {
  const word = COMMAND.exec(text)?.[1]?.toLowerCase();
  if (word !== undefined) {
    const mode: ForkReplyMode | null =
      word === "voice" ? "voice" : word === "concise" || word === "concis" ? "concise" : null;
    writeLocalStorageValue(
      STORAGE_KEY,
      (modes) => {
        const { [threadId]: _previous, ...rest } = modes;
        return mode === null ? rest : { ...rest, [threadId]: mode };
      },
      {},
      ForkReplyModes,
    );
  }
  const mode = forkReplyMode(threadId);
  if (mode === null || text.trimStart().startsWith("/")) return text;
  return `${text.replace(NOTE, "")}\n\n${mode === "voice" ? VOICE_NOTE : CONCISE_NOTE}`;
}

/** The message as the user wrote it, without the style note. */
export function forkTextForDisplay(text: string): string {
  return text.includes(NOTE_OPEN) ? text.replace(NOTE, "") : text;
}

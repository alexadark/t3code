// Fork customization: a message opening with "voice" sets its thread's reply mode until "normal".
// It appends a style note to every message, so it works with any provider, and speaks each
// finished reply. The note is hidden from the message bubble.
import * as Schema from "effect/Schema";

import { readLocalStorageValue, writeLocalStorageValue } from "../../hooks/useLocalStorage";

export type ForkReplyMode = "voice";

const STORAGE_KEY = "t3code:fork-reply-modes";
// Values stay plain strings so modes saved by the retired "concise" mode still decode.
const ForkReplyModes = Schema.Record(Schema.String, Schema.String);

const NOTE_OPEN = "<fork_reply_style>";
const NOTE_CLOSE = "</fork_reply_style>";
const VOICE_NOTE = `${NOTE_OPEN}
Voice mode: the user listens to your reply read aloud. Reply in spoken, conversational English, as you would say it to them: short sentences, no headings, tables, code blocks, file paths or long lists. Lead with the answer, keep only what they need to decide or do next, and stay brief, a few sentences when possible. Put anything long or technical in one plain line saying where it is. This style holds until a message opens with "normal". The work itself does not change.
${NOTE_CLOSE}`;
const NOTE = /\n*<fork_reply_style>[\s\S]*?<\/fork_reply_style>\s*$/;

// Any message opening with the word counts: dictation often drops the comma after it.
const COMMAND = /^\s*(stop voice|stop vocal|voice|normal)\b/i;

const readModes = () => readLocalStorageValue(STORAGE_KEY, {}, ForkReplyModes);

export function forkReplyMode(threadId: string): ForkReplyMode | null {
  return readModes()[threadId] === "voice" ? "voice" : null;
}

export function forkVoiceModeActive(): boolean {
  return Object.values(readModes()).includes("voice");
}

/** Applies a leading mode word to the thread, then returns the text to send. */
export function forkTextForSend(threadId: string, text: string): string {
  const word = COMMAND.exec(text)?.[1]?.toLowerCase();
  if (word !== undefined) {
    const mode: ForkReplyMode | null = word === "voice" ? "voice" : null;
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
  return `${text.replace(NOTE, "")}\n\n${VOICE_NOTE}`;
}

/** The message as the user wrote it, without the style note. */
export function forkTextForDisplay(text: string): string {
  return text.includes(NOTE_OPEN) ? text.replace(NOTE, "") : text;
}

// Fork customization: toggle for spoken summaries of replies to dictated messages.
/* oxlint-disable t3code/no-untranslated-copy -- fork-only labels stay plain English so rebases never touch upstream translation catalogs */
import { useLocalStorage } from "../../hooks/useLocalStorage";
import {
  FORK_SPOKEN_REPLIES_STORAGE_KEY,
  ForkSpokenRepliesEnabled,
} from "../../speech/forkSpokenReplies";
import { Switch } from "../ui/switch";
import { SettingsRow } from "./settingsLayout";

export function ForkSpokenRepliesRow() {
  const [enabled, setEnabled] = useLocalStorage(
    FORK_SPOKEN_REPLIES_STORAGE_KEY,
    false,
    ForkSpokenRepliesEnabled,
  );
  return (
    <SettingsRow
      title={"Speak replies to dictated messages"}
      description={
        "When you dictate a message, the agent's reply is summarized in a few spoken English sentences and played automatically on this device."
      }
      control={
        <Switch
          aria-label={"Speak replies to dictated messages"}
          checked={enabled}
          onCheckedChange={setEnabled}
        />
      }
    />
  );
}

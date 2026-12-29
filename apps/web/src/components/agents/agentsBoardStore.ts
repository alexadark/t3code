// Fork customization: whether the agents board is shown, and the thread open beside it.
import * as Schema from "effect/Schema";
import { create } from "zustand";

import { readLocalStorageValue, writeLocalStorageValue } from "../../hooks/useLocalStorage";

const OPEN_STORAGE_KEY = "t3code:fork-agents-board-open";

interface AgentsBoardState {
  readonly open: boolean;
  /** The thread or draft shown beside the board; null shows the board alone. */
  readonly paneKey: string | null;
  readonly setOpen: (open: boolean) => void;
  readonly setPaneKey: (paneKey: string | null) => void;
}

export const useAgentsBoardStore = create<AgentsBoardState>((set) => ({
  open: readLocalStorageValue(OPEN_STORAGE_KEY, false, Schema.Boolean),
  paneKey: null,
  setOpen: (open) => {
    writeLocalStorageValue(OPEN_STORAGE_KEY, open, false, Schema.Boolean);
    set({ open, paneKey: null });
  },
  setPaneKey: (paneKey) => set({ paneKey }),
}));

/** The sidebar row and the command palette: show the whole board, or put it away when it is. */
export function toggleAgentsBoard(): void {
  const { open, paneKey, setOpen, setPaneKey } = useAgentsBoardStore.getState();
  if (!open) setOpen(true);
  else if (paneKey !== null) setPaneKey(null);
  else setOpen(false);
}

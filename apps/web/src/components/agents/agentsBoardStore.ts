// Fork customization: whether the agents board is shown, and the thread open beside it.
import * as Schema from "effect/Schema";
import { create } from "zustand";

import { readLocalStorageValue, writeLocalStorageValue } from "../../hooks/useLocalStorage";

const OPEN_STORAGE_KEY = "t3code:fork-agents-board-open";
const WIDTH_STORAGE_KEY = "t3code:fork-agents-board-width";
export const AGENTS_BOARD_MIN_WIDTH = 240;
/** Matches the `min-w-104` the board gives the thread beside it. */
export const AGENTS_THREAD_MIN_WIDTH = 416;
const DEFAULT_WIDTH = 320;

interface AgentsBoardState {
  readonly open: boolean;
  /** The thread or draft shown beside the board; null shows the board alone. */
  readonly paneKey: string | null;
  /** The board's width in pixels while a thread is beside it. */
  readonly width: number;
  readonly setOpen: (open: boolean) => void;
  readonly setWidth: (width: number) => void;
  readonly saveWidth: () => void;
  readonly setPaneKey: (paneKey: string | null) => void;
}

export const useAgentsBoardStore = create<AgentsBoardState>((set, get) => ({
  open: readLocalStorageValue(OPEN_STORAGE_KEY, false, Schema.Boolean),
  paneKey: null,
  width: readLocalStorageValue(WIDTH_STORAGE_KEY, DEFAULT_WIDTH, Schema.Number),
  setWidth: (width) => set({ width }),
  saveWidth: () =>
    writeLocalStorageValue(WIDTH_STORAGE_KEY, get().width, DEFAULT_WIDTH, Schema.Number),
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

// Fork customization: the threads kept open as tabs, in the order they were opened.
import * as Schema from "effect/Schema";
import { create } from "zustand";

import { readLocalStorageValue, writeLocalStorageValue } from "../../hooks/useLocalStorage";

const STORAGE_KEY = "t3code:fork-thread-tabs";
const MAX_TABS = 20;
const Tabs = Schema.Array(Schema.String);

interface ThreadTabsState {
  /** Scoped thread keys. */
  readonly keys: ReadonlyArray<string>;
  readonly setKeys: (keys: ReadonlyArray<string>) => void;
  readonly add: (key: string) => void;
}

export const useThreadTabsStore = create<ThreadTabsState>((set, get) => ({
  keys: readLocalStorageValue(STORAGE_KEY, [], Tabs),
  setKeys: (keys) => {
    writeLocalStorageValue(STORAGE_KEY, keys, [], Tabs);
    set({ keys });
  },
  add: (key) => {
    const { keys, setKeys } = get();
    if (!keys.includes(key)) setKeys([...keys, key].slice(-MAX_TABS));
  },
}));

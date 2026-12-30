// Fork customization: the tabs the user closed; opening the thread again brings one back.
import * as Schema from "effect/Schema";
import { create } from "zustand";

import { readLocalStorageValue, writeLocalStorageValue } from "../../hooks/useLocalStorage";

const STORAGE_KEY = "t3code:fork-thread-tabs-closed";
const MAX_CLOSED = 500;
const Keys = Schema.Array(Schema.String);

/** A group or project chosen in the sidebar, which the tabs list instead of the open thread's. */
export type ThreadTabsScope =
  | { readonly kind: "group"; readonly groupId: string }
  | {
      readonly kind: "project";
      readonly projects: ReadonlyArray<{
        readonly environmentId: string;
        readonly projectId: string;
      }>;
    };

interface ThreadTabsState {
  readonly scope: ThreadTabsScope | null;
  /** The tab being opened, which keeps the scope; any other thread opened clears it. */
  readonly keepScopeFor: string | null;
  readonly setScope: (scope: ThreadTabsScope | null) => void;
  readonly keepScopeOnOpen: (key: string) => void;
  /** Scoped thread keys. */
  readonly closed: ReadonlyArray<string>;
  readonly close: (keys: ReadonlyArray<string>) => void;
  readonly reopen: (key: string) => void;
}

export const useThreadTabsStore = create<ThreadTabsState>((set, get) => {
  const save = (closed: ReadonlyArray<string>) => {
    writeLocalStorageValue(STORAGE_KEY, closed, [], Keys);
    set({ closed });
  };
  return {
    scope: null,
    keepScopeFor: null,
    setScope: (scope) => set({ scope, keepScopeFor: null }),
    keepScopeOnOpen: (key) => set({ keepScopeFor: key }),
    closed: readLocalStorageValue(STORAGE_KEY, [], Keys),
    close: (keys) => save([...new Set([...get().closed, ...keys])].slice(-MAX_CLOSED)),
    reopen: (key) => {
      const { closed } = get();
      if (closed.includes(key)) save(closed.filter((other) => other !== key));
    },
  };
});

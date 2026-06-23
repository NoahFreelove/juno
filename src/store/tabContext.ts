import { createContext, useContext, type Accessor } from 'solid-js';
import type { TabState } from './tab';
import { tabsStore, setTabsStore } from './tab';

/** Per-tab reactive context. Provider binds to a specific tab id. */
export interface TabContextValue {
  /** Reactive accessor for THIS tab's state (not the active one — the bound one). */
  tab: Accessor<TabState>;
  /** This tab's id (stable; useful as a dependency key). */
  tabId: Accessor<string>;
  /**
   * Mutator scoped to THIS tab. Same shape as createStore setter:
   *   setField('url', 'https://...')
   *   setField('params', i => i === 0, 'value', 'v')
   *   setField(produce(s => { s.headers.push(...) }))
   */
  setField: (...args: any[]) => void;
}

export const TabContext = createContext<TabContextValue>();

/** Throws if called outside a TabContext.Provider. */
export function useTab(): TabContextValue {
  const ctx = useContext(TabContext);
  if (!ctx) throw new Error('useTab() must be used within <TabContext.Provider>');
  return ctx;
}

/** Build a TabContextValue bound to a specific tab id. Used by Layout's <For>. */
export function makeTabContext(tabId: string): TabContextValue {
  const findIdx = () => tabsStore.tabs.findIndex(t => t.id === tabId);
  return {
    tab: () => tabsStore.tabs[findIdx()] ?? tabsStore.tabs[0],
    tabId: () => tabId,
    setField: (...args: any[]) => {
      // Resolve the index at call time so reordering doesn't stale.
      const i = findIdx();
      if (i === -1) return;
      (setTabsStore as any)('tabs', i, ...args);
    },
  };
}

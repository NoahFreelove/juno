import { createStore, produce } from 'solid-js/store';
import type { ExecuteResponse, RequestSpec } from '../types';

// Re-exported types for use by section components.
export interface HeaderRow { name: string; value: string; }
export interface ParamRow  { key: string; value: string; }
export interface MultipartRow { name: string; valueType: 'text' | 'file'; value: string; }

export type BodyType = 'none' | 'json' | 'form-data' | 'url-encoded' | 'raw';
export type AuthType = 'none' | 'bearer' | 'basic' | 'api-key';

export interface TabState {
  // ── Phase 3 additions ────────────────────────────────────────────────────
  id: string;                              // UUID v4 — internal only, never persisted
  originSavedId: string | null;            // UUID of saved request loaded into this tab (D-12)
  lastFocusedSelector: string | null;      // CSS selector for focus restore on Cmd+1-4 (D-19/D-20)
  // ── Phase 2 fields (unchanged) ───────────────────────────────────────────
  method: string;
  url: string;
  params: ParamRow[];         // synced bidirectionally with URL query string (D-06)
  bodyType: BodyType;
  // Per-type body storage — last value preserved on type switch (D-08)
  bodies: {
    json: string;
    raw: string;
    urlEncoded: ParamRow[];
    formData: MultipartRow[];
  };
  headers: HeaderRow[];
  authType: AuthType;
  auth: {
    bearer: { token: string };
    basic: { username: string; password: string };
    apiKey: { header: string; value: string };
  };
  allowInsecureTls: boolean;  // default false per D-18
  // Section collapse state — session-only, not persisted (D-02)
  sections: {
    params: boolean;   // false = collapsed
    body: boolean;     // true = expanded by default
    headers: boolean;  // false = collapsed
    auth: boolean;     // false = collapsed
  };
  // ── Response ─────────────────────────────────────────────────────────────
  response: ExecuteResponse | null;
  isLoading: boolean;
  error: string | null;
  // The request spec that produced the current response — needed for "Copy as curl".
  lastRequestSpec: RequestSpec | null;
}

interface TabsStore {
  tabs: TabState[];
  activeTabId: string;
}

export function defaultTabState(): TabState {
  return {
    id: crypto.randomUUID(),
    originSavedId: null,
    lastFocusedSelector: null,
    method: 'GET',
    url: '',
    params: [],
    bodyType: 'none',
    bodies: { json: '', raw: '', urlEncoded: [], formData: [] },
    headers: [],
    authType: 'none',
    auth: {
      bearer: { token: '' },
      basic: { username: '', password: '' },
      apiKey: { header: '', value: '' },
    },
    allowInsecureTls: false,
    sections: { params: false, body: true, headers: false, auth: false },
    response: null,
    isLoading: false,
    error: null,
    lastRequestSpec: null,
  };
}

const initial = defaultTabState();
export const [tabsStore, setTabsStore] = createStore<TabsStore>({
  tabs: [initial],
  activeTabId: initial.id,
});

/** Reactive accessor for the currently-active tab's full state. */
export const activeTab = (): TabState =>
  tabsStore.tabs.find(t => t.id === tabsStore.activeTabId) ?? tabsStore.tabs[0];

/** Index of the currently-active tab in the tabs array. */
export const activeTabIndex = (): number => {
  const i = tabsStore.tabs.findIndex(t => t.id === tabsStore.activeTabId);
  return i === -1 ? 0 : i;
};

// ── Tab actions ────────────────────────────────────────────────────────────

/** Open a new blank tab (max 4). Returns the new tab's id, or null if cap reached. */
export function addTab(): string | null {
  if (tabsStore.tabs.length >= 4) return null;
  const t = defaultTabState();
  setTabsStore(produce((s) => {
    s.tabs.push(t);
    s.activeTabId = t.id;
  }));
  return t.id;
}

/**
 * Close a tab by id. If it was the active tab, advances activeTabId
 * to the next tab (or previous, falling back to spawning a fresh blank
 * tab if the array becomes empty per D-07).
 */
export function closeTab(id: string): void {
  const idx = tabsStore.tabs.findIndex(t => t.id === id);
  if (idx === -1) return;
  setTabsStore(produce((s) => {
    s.tabs.splice(idx, 1);
    if (s.tabs.length === 0) {
      // Last tab closed: spawn a fresh blank one (D-07, TABS-04).
      const blank = defaultTabState();
      s.tabs.push(blank);
      s.activeTabId = blank.id;
      return;
    }
    if (s.activeTabId === id) {
      // Advance to next tab; fall back to previous if we removed the last.
      const newIdx = Math.min(idx, s.tabs.length - 1);
      s.activeTabId = s.tabs[newIdx].id;
    }
  }));
}

/** Switch active tab by id. No-op if id is unknown. */
export function setActiveTabId(id: string): boolean {
  if (!tabsStore.tabs.some(t => t.id === id)) return false;
  setTabsStore('activeTabId', id);
  return true;
}

/** Switch active tab by 1-based index (Cmd+1..4). No-op if out of range. */
export function setActiveTabIndex(oneBased: number): boolean {
  const idx = oneBased - 1;
  if (idx < 0 || idx >= tabsStore.tabs.length) return false;
  setTabsStore('activeTabId', tabsStore.tabs[idx].id);
  return true;
}

/** Update the active tab's lastFocusedSelector for focus restore on tab switch (D-20). */
export function updateActiveTabFocusSelector(sel: string | null): void {
  setTabsStore('tabs', t => t.id === tabsStore.activeTabId, 'lastFocusedSelector', sel);
}

/**
 * Strictly-empty tab predicate (D-13). Used by Sidebar (03-03) to decide
 * whether opening a saved entry clobbers the active tab vs spawning a new one.
 */
export function isTabStrictlyEmpty(t: TabState): boolean {
  return (
    t.url === '' &&
    t.method === 'GET' &&
    t.params.length === 0 &&
    t.bodyType === 'none' &&
    t.bodies.json === '' &&
    t.bodies.raw === '' &&
    t.bodies.urlEncoded.length === 0 &&
    t.bodies.formData.length === 0 &&
    t.headers.length === 0 &&
    t.authType === 'none' &&
    t.allowInsecureTls === false &&
    t.lastRequestSpec === null &&
    t.originSavedId === null
    // sections, response, isLoading, error, lastFocusedSelector intentionally
    // NOT checked — D-13 enumerates the fields that define "empty".
  );
}

export { produce };

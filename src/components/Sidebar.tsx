// Sidebar — Saved + History stacked sections, single shared scroll. Phase 3 D-01.
//
// Owns:
//   - createResource for both lists (refetched on tauri 'history-updated' /
//     'saved-updated' events emitted by the writer task in Plan 03-01).
//   - Top-level keyboard dispatcher for sidebar-scoped keys: ↑ ↓ Enter F2
//     Delete 'd' Esc + the y/n keys when delete-confirm is active.
//   - Open semantics: Enter on either history or saved row clobbers the
//     currently-active tab. Tab creation is reserved for Cmd+T.
//   - F2 rename + Delete-confirm state lives in src/store/sidebarSelection.ts;
//     this component wires keystrokes into that state.
//   - Publishes window.__juno_savedNameById and window.__juno_savedCreatedAtById
//     on every saved refetch, so App.tsx's saveCurrentTab handler (Plan 03-02
//     D-12) preserves the user's chosen name when overwriting a tracked saved
//     entry.

import { createResource, onCleanup, onMount, createEffect } from 'solid-js';
import { listen } from '@tauri-apps/api/event';
import type { HistoryEntry, SavedRequest, RequestSpec } from '../types';
import { loadHistory, loadSaved, deleteSaved } from '../ipc/commands';
import {
  tabsStore, setTabsStore, produce,
} from '../store/tab';
import {
  sidebarSelection, setSidebarSelection,
  setRenameMode,
  deleteConfirmMode, setDeleteConfirmMode,
} from '../store/sidebarSelection';
import { SavedSection } from './sidebar/SavedSection';
import { HistorySection } from './sidebar/HistorySection';

export function Sidebar() {
  // ── Resources ───────────────────────────────────────────────────────────
  // initialValue: [] avoids the Solid resource undefined-on-first-render
  // flash. Errors swallow to [] — the sidebar should never crash if disk
  // is briefly unreadable; user retries via app restart or by saving again.

  const [history, { refetch: refetchHistory }] = createResource<HistoryEntry[]>(
    () => loadHistory().catch((err) => {
      console.error('loadHistory failed:', err);
      return [];
    }),
    { initialValue: [] }
  );

  const [saved, { refetch: refetchSaved }] = createResource<SavedRequest[]>(
    () => loadSaved().catch((err) => {
      console.error('loadSaved failed:', err);
      return [];
    }),
    { initialValue: [] }
  );

  // ── Cross-component bridge for D-12 name preservation ────────────────────
  // App.tsx's saveCurrentTab needs the user's chosen name when overwriting
  // an existing saved entry. Sidebar.tsx is the canonical owner of the saved
  // resource, so it publishes lookup tables on every refetch.

  createEffect(() => {
    const list = saved();
    const nameMap: Record<string, string> = {};
    const createdMap: Record<string, number> = {};
    for (const s of list) {
      nameMap[s.id] = s.name;
      createdMap[s.id] = s.createdAt;
    }
    (window as any).__juno_savedNameById = nameMap;
    (window as any).__juno_savedCreatedAtById = createdMap;
  });

  // ── Tauri event subscriptions + window events ────────────────────────────
  // Pattern from RESEARCH §Pattern 4 + Pitfall 8: register listeners early
  // (in onMount, not lazy in a handler) so we don't miss bursty cold-start
  // emits. The listen() promise is unwrapped into the unlisten function,
  // which is wired to onCleanup.

  onMount(() => {
    let unlistenHist: (() => void) | undefined;
    let unlistenSaved: (() => void) | undefined;
    listen('history-updated', () => refetchHistory()).then((fn) => {
      unlistenHist = fn;
    });
    listen('saved-updated', () => refetchSaved()).then((fn) => {
      unlistenSaved = fn;
    });
    onCleanup(() => unlistenHist?.());
    onCleanup(() => unlistenSaved?.());

    // Listen for App.tsx's F2-when-sidebar-focused custom event (03-02 wired
    // the dispatcher; we are the consumer).
    const onRename = () => {
      const sel = sidebarSelection();
      if (sel.kind !== 'saved' || !sel.id) return;
      setRenameMode(sel.id);
    };
    window.addEventListener('juno:rename-saved', onRename);
    onCleanup(() => window.removeEventListener('juno:rename-saved', onRename));
  });

  // ── Open semantics ───────────────────────────────────────────────────────

  /**
   * D-10: replay a history entry by clobbering the active tab with its
   * RequestSpec. Does NOT auto-fire — user presses Cmd+Enter to send.
   * Clears the prior response (it belonged to the old request).
   */
  const openHistory = (entry: HistoryEntry) => {
    applySpecToActiveTab(entry.request, /* clearOriginSavedId */ true);
  };

  /**
   * Open a saved entry by clobbering the currently-active tab. Tab creation
   * is reserved for Cmd+T — the sidebar never opens new tabs (carries forward
   * D-10's history-replay convention to saved entries for consistency).
   */
  const openSaved = (entry: SavedRequest) => {
    const id = tabsStore.activeTabId;
    applySpecToActiveTab(entry.request, /* clearOriginSavedId */ false);
    setTabsStore('tabs', tab => tab.id === id, 'originSavedId', entry.id);
  };

  /**
   * Apply a RequestSpec to the currently-active tab (clobber). Resets
   * response/error/lastRequestSpec. Optionally clears originSavedId (history
   * replay = un-track; saved load = caller sets origin separately AFTER this
   * call so the field isn't nulled out by `clearOriginSavedId=true`).
   */
  function applySpecToActiveTab(spec: RequestSpec, clearOriginSavedId: boolean): void {
    const id = tabsStore.activeTabId;
    setTabsStore('tabs', tab => tab.id === id, produce((t) => {
      t.url = spec.url;
      t.method = spec.method;
      // Hydrate query params from RequestSpec tuples back to ParamRow objects.
      t.params = spec.query_params.map(([key, value]) => ({ key, value }));
      // Hydrate body — convert tagged-union BodySpec back to per-type bodies +
      // bodyType (the inverse of buildRequestSpec in App.tsx).
      switch (spec.body.type) {
        case 'none':
          t.bodyType = 'none';
          break;
        case 'json':
          t.bodyType = 'json';
          t.bodies.json = spec.body.text;
          break;
        case 'raw':
          t.bodyType = 'raw';
          t.bodies.raw = spec.body.text;
          break;
        case 'url_encoded':
          t.bodyType = 'url-encoded';
          t.bodies.urlEncoded = spec.body.fields.map(([key, value]) => ({ key, value }));
          break;
        case 'multipart':
          t.bodyType = 'form-data';
          t.bodies.formData = spec.body.fields.map((f) => ({
            name: f.name,
            valueType: f.value.type === 'file' ? ('file' as const) : ('text' as const),
            value: f.value.type === 'file' ? f.value.path : f.value.text,
          }));
          break;
      }
      // Hydrate headers (tuples -> { name, value } objects).
      t.headers = spec.headers.map(([name, value]) => ({ name, value }));
      // Hydrate auth (tagged-union -> typed sub-objects).
      switch (spec.auth.type) {
        case 'none':
          t.authType = 'none';
          break;
        case 'bearer':
          t.authType = 'bearer';
          t.auth.bearer.token = spec.auth.token;
          break;
        case 'basic':
          t.authType = 'basic';
          t.auth.basic.username = spec.auth.username;
          t.auth.basic.password = spec.auth.password;
          break;
        case 'api_key':
          t.authType = 'api-key';
          t.auth.apiKey.header = spec.auth.header;
          t.auth.apiKey.value = spec.auth.value;
          break;
      }
      t.allowInsecureTls = spec.allow_insecure_tls;
      // Reset response/error on replay — they belonged to the prior request.
      t.response = null;
      t.error = null;
      t.lastRequestSpec = null;
      if (clearOriginSavedId) {
        t.originSavedId = null;
      }
    }));
  }

  // ── Sidebar-scoped keyboard handler ──────────────────────────────────────
  //
  // Fires on the <aside>'s onKeyDown. Only acts when focus is on a sidebar
  // row (not on the rename input — the rename input has its own handler with
  // stopPropagation; we also early-return if focus is on any input/textarea
  // for defense in depth).

  const handleSidebarKeyDown = (e: KeyboardEvent) => {
    if (e.isComposing || e.keyCode === 229) return; // IME guard (CLAUDE.md)

    // If focus is inside an embedded input (rename), defer to that input's
    // handler. RenameInput stopPropagation prevents this anyway, but checking
    // here also handles native browser focus drift inside the section.
    const ae = document.activeElement;
    if (ae instanceof HTMLInputElement || ae instanceof HTMLTextAreaElement) return;

    const sel = sidebarSelection();
    const savedList = saved();
    const histList = history();

    // ── Delete-confirm modal interception ────────────────────────────────
    // When the overlay is showing, the row's keydown handler intercepts
    // everything: 'y' confirms, anything else cancels.
    if (deleteConfirmMode()) {
      e.preventDefault();
      const id = deleteConfirmMode()!;
      if (e.key === 'y' || e.key === 'Y') {
        deleteSaved(id).catch((err) => console.error('delete_saved failed:', err));
      }
      // Any other key = cancel (any modifier, escape, n, arrows, etc.).
      setDeleteConfirmMode(null);
      return;
    }

    // ── Arrow navigation ─────────────────────────────────────────────────
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      moveSelection(e.key === 'ArrowDown' ? 1 : -1, savedList, histList);
      return;
    }

    // ── Enter — open ─────────────────────────────────────────────────────
    if (e.key === 'Enter') {
      if (!sel.id) return;
      e.preventDefault();
      if (sel.kind === 'history') {
        const entry = histList.find((h) => h.id === sel.id);
        if (entry) openHistory(entry);
      } else if (sel.kind === 'saved') {
        const entry = savedList.find((s) => s.id === sel.id);
        if (entry) openSaved(entry);
      }
      return;
    }

    // ── F2 — rename (saved only; history is auto-rotating, no rename) ────
    if (e.key === 'F2') {
      if (sel.kind === 'saved' && sel.id) {
        e.preventDefault();
        setRenameMode(sel.id);
      }
      return;
    }

    // ── Delete or 'd' — delete-confirm (saved only) ──────────────────────
    if (e.key === 'Delete' || e.key === 'd') {
      if (sel.kind === 'saved' && sel.id) {
        e.preventDefault();
        setDeleteConfirmMode(sel.id);
      }
      return;
    }

    // ── Esc — return focus to active tab's URL bar ───────────────────────
    if (e.key === 'Escape') {
      e.preventDefault();
      const aId = tabsStore.activeTabId;
      const urlEl = document.querySelector<HTMLElement>(
        `[data-tab-id="${aId}"] [data-url-input]`
      );
      urlEl?.focus();
    }
  };

  /**
   * Move sidebar selection by `delta` (+1 down, -1 up). Crosses the Saved↔
   * History boundary (D-04). No wrap at edges. After updating the selection
   * signal, focus the newly-selected row in a microtask so tabindex/aria
   * tracking and the focus ring stay in sync.
   */
  function moveSelection(
    delta: number,
    savedList: SavedRequest[],
    histList: HistoryEntry[],
  ): void {
    // Build a flat ordered list: all saved rows first, then all history rows.
    // Mirrors visual ordering: Saved on top, History below (D-01).
    const flat: { kind: 'saved' | 'history'; id: string }[] = [
      ...savedList.map((s) => ({ kind: 'saved' as const, id: s.id })),
      ...histList.map((h) => ({ kind: 'history' as const, id: h.id })),
    ];
    if (flat.length === 0) return;
    const sel = sidebarSelection();
    let idx = sel.id ? flat.findIndex((r) => r.kind === sel.kind && r.id === sel.id) : -1;
    if (idx === -1) {
      // No prior selection: ↓ picks first row, ↑ picks last row.
      idx = delta > 0 ? 0 : flat.length - 1;
    } else {
      idx = Math.max(0, Math.min(flat.length - 1, idx + delta));
    }
    setSidebarSelection({ kind: flat[idx].kind, id: flat[idx].id });
    // After the next paint, focus the newly-selected row so the focus ring +
    // tabindex roving works.
    requestAnimationFrame(() => {
      const attr = flat[idx].kind === 'saved' ? 'data-saved-id' : 'data-history-id';
      const el = document.querySelector<HTMLElement>(`[${attr}="${flat[idx].id}"]`);
      el?.focus();
    });
  }

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <aside
      class="w-full h-full min-h-0 flex flex-col
             bg-bg-elevated border-r border-border overflow-hidden
             focus-within:outline focus-within:outline-2 focus-within:outline-offset-[-2px] focus-within:outline-accent"
      role="navigation"
      aria-label="Saved requests and history"
      data-sidebar
      tabindex="-1"
      onKeyDown={handleSidebarKeyDown}
    >
      <div class="flex-1 overflow-y-auto">
        <SavedSection saved={saved()} onOpen={openSaved} />
        <HistorySection history={history()} onOpen={openHistory} />
      </div>
    </aside>
  );
}

export default Sidebar;

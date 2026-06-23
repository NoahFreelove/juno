// App.tsx — Phase 3 multi-tab. Owns:
//   - tinykeys map: 16 shortcuts (14 prior + Cmd+B + Cmd+Shift+S = D-30)
//   - sendRequest: per-active-tab build + executeRequest + recordHistory (success AND error)
//   - Cmd+S / Cmd+Shift+S: silent saveRequest with auto-name on first save (D-12, D-15)
//   - Cmd+1-4 focus restore via lastFocusedSelector + requestAnimationFrame (D-19/D-20)
//   - Auto-activate on focus: clicking/typing into any panel makes it the active tab,
//     so Cmd+W always closes the panel the user is currently working in
//   - All keydown handlers IME-guarded (CLAUDE.md, D-09 Phase 1)
//   - Tauri #12888 dual-layer Cmd+W safety + 3-layer webview focus carry-forward

import { Component, onMount, onCleanup } from 'solid-js';
import { tinykeys } from 'tinykeys';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import {
  ensureDataDir, loadConfig, saveConfig, quitApp, executeRequest,
  recordHistory, saveRequest,
} from './ipc/commands';
import { Layout } from './components/Layout';
import {
  tabsStore, setTabsStore, activeTab, addTab, closeTab, setActiveTabId,
  setActiveTabIndex, updateActiveTabFocusSelector, produce,
} from './store/tab';
import type { TabState } from './store/tab';
import type {
  RequestSpec, BodySpec, AuthSpec, ExecuteResponse,
  HistoryEntry, SavedRequest, ResponseSummary,
} from './types';

let responseViewerRef: { openSearch: () => void } | null = null;

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Focus the active tab's URL input via requestAnimationFrame (post-paint). */
function focusActiveUrlBar(): void {
  requestAnimationFrame(() => {
    const id = tabsStore.activeTabId;
    const el = document.querySelector<HTMLElement>(`[data-tab-id="${id}"] [data-url-input]`);
    el?.focus();
  });
}

/** Cmd+B handler — toggle focus between sidebar and active URL bar (D-03). */
function toggleSidebarFocus(): void {
  const sidebar = document.querySelector<HTMLElement>('[data-sidebar]');
  const sidebarHasFocus = sidebar?.contains(document.activeElement) ?? false;
  if (sidebarHasFocus) {
    focusActiveUrlBar();
  } else {
    // Focus the currently-selected sidebar row, or the first row, or sidebar itself.
    const selected = sidebar?.querySelector<HTMLElement>('[role="option"][aria-selected="true"]');
    const first = sidebar?.querySelector<HTMLElement>('[role="option"]');
    (selected ?? first ?? sidebar)?.focus();
  }
}

/**
 * Auto-name format per D-15. Verbatim with all edge cases.
 * Note: SolidJS escapes JSX text by default, so any special characters in the URL
 * that flow into a saved name cannot inject markup (T-03-09 mitigation).
 */
function autoName(spec: RequestSpec): string {
  const method = spec.method;
  const url = spec.url.trim();
  if (!url) return `${method} (untitled)`;
  let host = '';
  let path = '';
  try {
    const full = url.startsWith('http') ? url : `https://${url}`;
    const u = new URL(full);
    host = u.host;
    path = u.pathname;
  } catch {
    // No host — fall back to raw URL truncated to 60 chars.
    return `${method} ${url}`.slice(0, 60);
  }
  if (!host) return `${method} ${url}`.slice(0, 60);
  if (!path || path === '/') return `${method} ${host}`;
  return `${method} ${host}${path}`;
}

/** Build a RequestSpec from a given TabState (per-tab, no module-level reads). */
function buildRequestSpec(s: TabState): RequestSpec {
  let body: BodySpec;
  switch (s.bodyType) {
    case 'json':
      body = { type: 'json', text: s.bodies.json };
      break;
    case 'raw':
      body = { type: 'raw', text: s.bodies.raw };
      break;
    case 'url-encoded':
      body = {
        type: 'url_encoded',
        fields: s.bodies.urlEncoded.map(r => [r.key, r.value] as [string, string]),
      };
      break;
    case 'form-data':
      body = {
        type: 'multipart',
        fields: s.bodies.formData.map(r => ({
          name: r.name,
          value: r.valueType === 'file'
            ? { type: 'file' as const, path: r.value }
            : { type: 'text' as const, text: r.value },
        })),
      };
      break;
    default:
      body = { type: 'none' };
  }

  let auth: AuthSpec;
  switch (s.authType) {
    case 'bearer':
      auth = { type: 'bearer', token: s.auth.bearer.token };
      break;
    case 'basic':
      auth = { type: 'basic', username: s.auth.basic.username, password: s.auth.basic.password };
      break;
    case 'api-key':
      auth = { type: 'api_key', header: s.auth.apiKey.header, value: s.auth.apiKey.value };
      break;
    default:
      auth = { type: 'none' };
  }

  return {
    url: s.url,
    method: s.method,
    query_params: s.params.filter(p => p.key).map(p => [p.key, p.value] as [string, string]),
    headers: s.headers.filter(h => h.name).map(h => [h.name, h.value] as [string, string]),
    body,
    auth,
    allow_insecure_tls: s.allowInsecureTls,
  };
}

/** Build a HistoryEntry from a request spec and either a result or an error message (Pitfall 7). */
function buildHistoryEntry(
  spec: RequestSpec,
  result: ExecuteResponse | null,
  errMsg: string | null,
): HistoryEntry {
  const summary: ResponseSummary = result
    ? {
        status: result.status,
        latencyMs: result.latency_ms,
        bodySizeBytes: new TextEncoder().encode(result.body).length,
        contentType: extractContentType(result.headers),
        redirectCount: result.redirects.length,
        methodDemoted: result.method_demoted,
        errorMessage: null,
      }
    : {
        status: 0,
        latencyMs: 0,
        bodySizeBytes: 0,
        contentType: null,
        redirectCount: 0,
        methodDemoted: false,
        errorMessage: errMsg,
      };
  return {
    id: shortRandomId(),
    createdAt: Date.now(),
    request: spec,
    response: summary,
  };
}

function extractContentType(headers: [string, string][]): string | null {
  const ct = headers.find(([n]) => n.toLowerCase() === 'content-type')?.[1];
  return ct ? ct.toLowerCase() : null;
}

/** 6-char hex id matching the Rust `short_random_id()` shape. */
function shortRandomId(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 6);
}

// ── App component ───────────────────────────────────────────────────────────

export const App: Component = () => {
  /** Send the active tab's request. Records to history on BOTH success and error paths. */
  const sendRequest = async () => {
    const t = activeTab();
    const url = t.url.trim();
    if (!url) return;
    const tabId = t.id;
    setTabsStore('tabs', tab => tab.id === tabId, produce((s) => {
      s.isLoading = true;
      s.error = null;
      // Do NOT clear s.response here — clearing causes a blank flash.
      // The dim-during-loading affordance (opacity-50) handles in-flight state;
      // the new response (or error) replaces it atomically on arrival.
    }));
    const spec = buildRequestSpec(t);
    setTabsStore('tabs', tab => tab.id === tabId, 'lastRequestSpec', spec);
    let result: ExecuteResponse | null = null;
    let errMsg: string | null = null;
    try {
      result = await executeRequest(spec);
      setTabsStore('tabs', tab => tab.id === tabId, 'response', result);
    } catch (err) {
      errMsg = String(err);
      setTabsStore('tabs', tab => tab.id === tabId, 'error', errMsg);
    } finally {
      setTabsStore('tabs', tab => tab.id === tabId, 'isLoading', false);
    }
    // Record to history regardless of success/error (Pitfall 7, HIST-01).
    recordHistory(buildHistoryEntry(spec, result, errMsg))
      .catch((e) => console.error('history write failed:', e));
  };

  /** Cmd+S — overwrite originSavedId file silently, OR write a new file with auto-name. */
  const saveCurrentTab = async () => {
    const t = activeTab();
    const spec = buildRequestSpec(t);
    const now = Date.now();
    const tabId = t.id;
    if (t.originSavedId) {
      // Overwrite — preserve user's chosen name (D-12 "auto-name is NOT regenerated").
      // Plan 03-03 will populate window.__juno_savedNameById from the saved-resource;
      // here we fall back to autoName when 03-03 hasn't yet shipped. The file is still
      // overwritten by UUID, so the rename works once 03-03 lands.
      const existingName =
        (window as any).__juno_savedNameById?.[t.originSavedId] ?? autoName(spec);
      const existingCreatedAt =
        (window as any).__juno_savedCreatedAtById?.[t.originSavedId] ?? now;
      const saved: SavedRequest = {
        id: t.originSavedId,
        name: existingName,
        createdAt: existingCreatedAt,
        updatedAt: now,
        request: spec,
      };
      await saveRequest(saved).catch((e) => console.error('save_request failed:', e));
    } else {
      // First save — generate UUID, auto-name, persist, point originSavedId.
      const newId = crypto.randomUUID();
      const saved: SavedRequest = {
        id: newId,
        name: autoName(spec),
        createdAt: now,
        updatedAt: now,
        request: spec,
      };
      await saveRequest(saved).catch((e) => console.error('save_request failed:', e));
      setTabsStore('tabs', tab => tab.id === tabId, 'originSavedId', newId);
    }
  };

  /** Cmd+Shift+S — always create a new saved entry and re-point originSavedId. */
  const saveAsNew = async () => {
    const t = activeTab();
    const spec = buildRequestSpec(t);
    const now = Date.now();
    const newId = crypto.randomUUID();
    const tabId = t.id;
    const saved: SavedRequest = {
      id: newId,
      name: autoName(spec),
      createdAt: now,
      updatedAt: now,
      request: spec,
    };
    await saveRequest(saved).catch((e) => console.error('save_request failed:', e));
    setTabsStore('tabs', tab => tab.id === tabId, 'originSavedId', newId);
  };

  /** Cmd+T — open new tab if < 4, else silent no-op (4-tab cap). */
  const handleNewTab = () => {
    const newId = addTab();
    if (newId === null) return;
    focusActiveUrlBar();
  };

  /** Cmd+W — close active tab silently (D-07). closeTab() handles last-tab→blank. */
  const handleCloseTab = () => {
    closeTab(tabsStore.activeTabId);
    focusActiveUrlBar();
  };

  /** Cmd+1-4 — switch active tab and restore focus to its lastFocusedSelector. */
  const handleSwitchTab = (oneBased: number) => {
    if (!setActiveTabIndex(oneBased)) return; // out of range — no-op
    requestAnimationFrame(() => {
      const t = activeTab();
      const sel = t.lastFocusedSelector;
      if (sel) {
        try {
          const el = document.querySelector<HTMLElement>(`[data-tab-id="${t.id}"] ${sel}`);
          if (el) {
            el.focus();
            return;
          }
        } catch {
          // Malformed selector — fall through to URL-bar fallback.
        }
      }
      // Fallback: focus URL bar of activated tab.
      document.querySelector<HTMLElement>(`[data-tab-id="${t.id}"] [data-url-input]`)?.focus();
    });
  };

  /** Capture the focused element's stable selector for focus-restore (D-19/D-20).
   *  T-03-10 mitigation: only fall back to aria-label when the value contains no
   *  characters that need CSS escaping (alphanumeric + space + hyphen + colon). */
  const handleFocusIn = (e: FocusEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    // Walk up to find the [data-tab-id] ancestor; if focus is OUTSIDE any tab panel, ignore.
    const panel = target.closest<HTMLElement>('[data-tab-id]');
    if (!panel) return;
    const panelTabId = panel.dataset.tabId;
    if (!panelTabId) return;
    // Auto-activate: focus inside a different panel promotes that tab to active so
    // Cmd+W closes whichever tab the user is currently working in.
    if (panelTabId !== tabsStore.activeTabId) {
      setActiveTabId(panelTabId);
    }
    let selector: string | null = null;
    if (target.dataset.urlInput !== undefined) {
      selector = '[data-url-input]';
    } else if (target.id) {
      selector = `#${target.id}`;
    } else if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') {
      const al = target.getAttribute('aria-label');
      // T-03-10: refuse aria-labels that would break the attribute selector.
      if (al && /^[\w\s\-:]+$/.test(al)) {
        selector = `[aria-label="${al}"]`;
      }
    }
    if (selector) {
      updateActiveTabFocusSelector(selector);
    }
  };

  onMount(async () => {
    const appWindow = getCurrentWebviewWindow();

    // -----------------------------------------------------------------------
    // STEP 1: Register onCloseRequested FIRST — before tinykeys (Landmine 3).
    //
    // Dual-layer Cmd+W fix for Tauri #12888 (carry-forward from Phase 1):
    //   Layer 1 (this): JS onCloseRequested preventDefault stops the native
    //                   macOS close event from propagating to tao's handler.
    //   Layer 2 (tinykeys below): '$mod+w' handler with e.preventDefault()
    //                   and silent close-active-tab logic (Phase 3 D-07).
    //   Layer 3 (Rust lib.rs): RunEvent::ExitRequested api.prevent_exit().
    // -----------------------------------------------------------------------
    let unlistenClose: (() => void) | undefined;
    appWindow.onCloseRequested((event) => {
      event.preventDefault();
      quitApp().catch((err) => console.error('quit_app failed', err));
    }).then(fn => { unlistenClose = fn; });
    onCleanup(() => unlistenClose?.());

    // -----------------------------------------------------------------------
    // STEP 2: Tinykeys — 16 shortcuts, every handler IME-guarded.
    // -----------------------------------------------------------------------
    const unsub = tinykeys(window, {
      // Send active request
      '$mod+Enter': (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        sendRequest();
      },
      // Focus URL bar of active tab
      '$mod+l': (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        focusActiveUrlBar();
      },
      // Close active tab silently (D-07)
      '$mod+w': (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        handleCloseTab();
      },
      // New tab (D-06: shake on 5th)
      '$mod+t': (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        handleNewTab();
      },
      // Save (D-12 overwrite-or-create)
      '$mod+s': (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        saveCurrentTab();
      },
      // Save as new (D-30)
      '$mod+Shift+s': (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        saveAsNew();
      },
      // Focus sidebar / toggle back (D-30)
      '$mod+b': (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        toggleSidebarFocus();
      },
      // Find in response
      '$mod+f': (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        responseViewerRef?.openSearch();
      },
      // Tab switch (1-4)
      '$mod+1': (e) => { if (e.isComposing || e.keyCode === 229) return; e.preventDefault(); handleSwitchTab(1); },
      '$mod+2': (e) => { if (e.isComposing || e.keyCode === 229) return; e.preventDefault(); handleSwitchTab(2); },
      '$mod+3': (e) => { if (e.isComposing || e.keyCode === 229) return; e.preventDefault(); handleSwitchTab(3); },
      '$mod+4': (e) => { if (e.isComposing || e.keyCode === 229) return; e.preventDefault(); handleSwitchTab(4); },
      // Re-send
      '$mod+r': (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        sendRequest();
      },
      // Preferences (deferred)
      '$mod+,': (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
      },
      // Help overlay (deferred)
      '$mod+/': (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
      },
      // Quit
      '$mod+q': (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        quitApp().catch((err) => console.error('quit_app failed', err));
      },
      // F2 — sidebar rename trigger. Only fires if the sidebar has focus AND the
      // current focus is on a saved row. Plan 03-03 owns the rename UX state machine;
      // App.tsx merely surfaces a custom event the Sidebar listens for.
      'F2': (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        const sidebar = document.querySelector<HTMLElement>('[data-sidebar]');
        if (!sidebar?.contains(document.activeElement)) return;
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('juno:rename-saved'));
      },
    });
    onCleanup(unsub);

    // -----------------------------------------------------------------------
    // STEP 3: Focus URL bar (Layer 2 of 3-layer focus).
    // -----------------------------------------------------------------------
    focusActiveUrlBar();

    let unlistenFocus: (() => void) | undefined;
    appWindow.onFocusChanged(({ payload: focused }) => {
      if (focused) focusActiveUrlBar();
    }).then(fn => { unlistenFocus = fn; });
    onCleanup(() => unlistenFocus?.());

    // -----------------------------------------------------------------------
    // STEP 4: Capture focus for last-focused selector restore (D-19/D-20).
    // -----------------------------------------------------------------------
    document.addEventListener('focusin', handleFocusIn);
    onCleanup(() => document.removeEventListener('focusin', handleFocusIn));

    // -----------------------------------------------------------------------
    // STEP 5: First-run config sequence (Q15, D-03, SHELL-03).
    // -----------------------------------------------------------------------
    await ensureDataDir().catch(console.error);
    const config = await loadConfig().catch(() => ({
      first_run_complete: false,
      theme_preference: 'system' as const,
    }));
    if (!config.first_run_complete) {
      await saveConfig({
        first_run_complete: true,
        theme_preference: 'system',
      }).catch(console.error);
    }
  });

  return (
    <Layout
      onSend={sendRequest}
      onViewerRef={(h) => { responseViewerRef = h; }}
    />
  );
};

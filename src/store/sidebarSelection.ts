// Sidebar selection state — session-only (D-05). Not persisted to disk.
//
// Tracks:
//   - which row in the unified Saved+History list is currently selected
//   - which saved row (if any) is in inline rename mode
//   - which saved row (if any) is showing the Delete? y/n overlay
//   - sidebar scroll offset (so Cmd+B re-focus restores the user's position)
//
// All state survives sidebar blur/focus cycles within the same session
// (D-05). Cleared on app restart.

import { createSignal } from 'solid-js';

export type SelectionKind = 'saved' | 'history' | null;

export interface SidebarSelection {
  kind: SelectionKind;
  /** UUID for saved rows; 6-char hex id for history rows. null = no selection. */
  id: string | null;
}

export const [sidebarSelection, setSidebarSelection] = createSignal<SidebarSelection>({
  kind: null,
  id: null,
});

/** When non-null, the saved row with this UUID is in inline rename mode. */
export const [renameMode, setRenameMode] = createSignal<string | null>(null);

/** When non-null, the saved row with this UUID is showing the Delete? y/n overlay. */
export const [deleteConfirmMode, setDeleteConfirmMode] = createSignal<string | null>(null);

/** Sidebar scroll offset — restored on Cmd+B refocus so the user lands where they were. */
export const [sidebarScrollTop, setSidebarScrollTop] = createSignal(0);

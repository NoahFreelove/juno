// SavedRow — two-line clickable row in the Saved section.
//
// Line 1: MethodChip + URL tail (host + first path segment).
// Line 2: user's saved name, optionally followed by a dirty dot (•) when
//         the active tab is loaded from this saved entry AND has divergent
//         edits (D-12).
//
// In rename mode (renameMode() === entry.id) line 2 swaps to a focused
// RenameInput. In delete-confirm mode (deleteConfirmMode() === entry.id)
// the row is overlaid by a DeleteConfirm.
//
// The row owns no keyboard handlers of its own — all keys flow through
// Sidebar.tsx's top-level dispatcher (which knows about cross-section
// navigation and modal state). Click + dblclick are local affordances.
//
// Threat model T-03-17: rename input commits sanitize control chars and
// cap length at 200 to prevent malformed names degrading sidebar render.

import { Show } from 'solid-js';
import type { SavedRequest } from '../../types';
import type { TabState } from '../../store/tab';
import { activeTab } from '../../store/tab';
import {
  sidebarSelection, setSidebarSelection,
  renameMode, setRenameMode,
  deleteConfirmMode,
} from '../../store/sidebarSelection';
import { saveRequest } from '../../ipc/commands';
import { MethodChip } from './MethodChip';
import { RenameInput } from './RenameInput';
import { DeleteConfirm } from './DeleteConfirm';
import { urlTail } from './urlTail';

/**
 * Compare a tab's normalized request shape against the saved entry's
 * RequestSpec. Returns true if any user-visible field differs (drives the
 * dirty-dot indicator per D-12).
 *
 * Headers and params are normalized to the same `[string, string][]` shape
 * before comparison (same shape as RequestSpec), so we can JSON.stringify
 * round-trip and compare. Empty rows (no key/name) are filtered out to
 * mirror buildRequestSpec's behavior in App.tsx.
 *
 * Body / auth deep-comparison is intentionally omitted — body and auth are
 * tagged unions where the existing serialization in tab.ts vs RequestSpec
 * differ in field naming (camelCase vs snake_case). The "shallow" check on
 * url/method/headers/params/insecure-tls catches the overwhelming majority
 * of edit cases users will care about. Adding deep body/auth checks is a
 * v2 polish item.
 */
function tabDiffersFromSaved(tab: TabState, saved: SavedRequest): boolean {
  const s = saved.request;
  if (tab.url !== s.url) return true;
  if (tab.method !== s.method) return true;
  if (tab.allowInsecureTls !== s.allow_insecure_tls) return true;
  const tHeaders = tab.headers.filter(h => h.name).map(h => [h.name, h.value]);
  if (JSON.stringify(tHeaders) !== JSON.stringify(s.headers)) return true;
  const tParams = tab.params.filter(p => p.key).map(p => [p.key, p.value]);
  if (JSON.stringify(tParams) !== JSON.stringify(s.query_params)) return true;
  return false;
}

export function SavedRow(props: {
  entry: SavedRequest;
  onOpen: (entry: SavedRequest) => void;
}) {
  const isSelected = () =>
    sidebarSelection().kind === 'saved' && sidebarSelection().id === props.entry.id;
  const isRenaming = () => renameMode() === props.entry.id;
  const isConfirmingDelete = () => deleteConfirmMode() === props.entry.id;
  const isLoadedAndDirty = () => {
    const t = activeTab();
    if (t.originSavedId !== props.entry.id) return false;
    return tabDiffersFromSaved(t, props.entry);
  };

  /**
   * F2/Enter rename commit. T-03-17 mitigation: strip control chars (\x00-\x1f)
   * and cap at 200 chars before persisting. Empty result cancels instead of
   * writing a blank name.
   */
  const handleCommit = async (newName: string) => {
    // eslint-disable-next-line no-control-regex
    const sanitized = newName.replace(/[\x00-\x1f]/g, '').trim().slice(0, 200);
    if (!sanitized) {
      setRenameMode(null);
      return;
    }
    const updated: SavedRequest = {
      ...props.entry,
      name: sanitized,
      updatedAt: Date.now(),
    };
    await saveRequest(updated).catch((e) => console.error('rename save failed:', e));
    setRenameMode(null);
  };

  return (
    <li
      role="option"
      aria-selected={isSelected()}
      aria-label={`Saved request: ${props.entry.request.method} ${props.entry.request.url}`}
      tabindex={isSelected() ? 0 : -1}
      data-saved-id={props.entry.id}
      data-row="saved"
      class={`relative flex items-start gap-2 h-8 px-3 cursor-pointer select-none
              group
              ${isSelected() ? 'bg-bg-raised' : 'hover:bg-bg-raised/60'}
              focus:outline-none focus:bg-bg-raised
              focus:ring-1 focus:ring-accent focus:ring-inset`}
      onClick={() => {
        setSidebarSelection({ kind: 'saved', id: props.entry.id });
        props.onOpen(props.entry);
      }}
      onDblClick={(e) => {
        e.preventDefault();
        setSidebarSelection({ kind: 'saved', id: props.entry.id });
        setRenameMode(props.entry.id);
      }}
    >
      <div class="flex flex-col flex-1 min-w-0 py-1">
        <div class="flex items-center gap-1 min-w-0">
          <MethodChip method={props.entry.request.method} />
          <span class="text-[13px] font-mono truncate text-text-primary">
            {urlTail(props.entry.request.url)}
          </span>
        </div>
        <div class="flex items-center gap-1 min-w-0 mt-px">
          <Show
            when={isRenaming()}
            fallback={
              <span class="text-[11px] text-text-muted truncate">
                {props.entry.name}
                <Show when={isLoadedAndDirty()}>
                  <span class="ml-1" aria-label="unsaved changes">•</span>
                </Show>
              </span>
            }
          >
            <RenameInput
              initial={props.entry.name}
              onCommit={handleCommit}
              onCancel={() => setRenameMode(null)}
            />
          </Show>
        </div>
      </div>
      <Show when={isConfirmingDelete()}>
        <DeleteConfirm />
      </Show>
    </li>
  );
}

export default SavedRow;

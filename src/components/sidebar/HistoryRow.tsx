// HistoryRow — two-line clickable row in the History section.
//
// Line 1: MethodChip + URL tail (host + first path segment).
// Line 2: relative-time string + status dot (color-coded per HTTP code).
//
// History rows are read-only — no rename, no delete (history auto-rotates,
// per D-04). All keyboard handling lives in Sidebar.tsx's dispatcher.

import type { HistoryEntry } from '../../types';
import { sidebarSelection, setSidebarSelection } from '../../store/sidebarSelection';
import { MethodChip } from './MethodChip';
import { urlTail } from './urlTail';
import { relativeTime } from './relativeTime';

/**
 * Status dot color from response status code.
 * Mirrors src/components/response/StatusBar.statusDotClass (Phase 2 D-29 palette):
 *   2xx -> bg-success    (green)
 *   3xx -> bg-warn       (amber)
 *   4xx -> bg-danger     (red)
 *   5xx -> bg-danger     (red)
 *   1xx -> bg-text-muted (informational, rare for HTTP responses)
 *   0   -> bg-text-muted (network error / DNS failure / timeout)
 */
function statusDotClass(status: number): string {
  if (status >= 500) return 'bg-danger';
  if (status >= 400) return 'bg-danger';
  if (status >= 300) return 'bg-warn';
  if (status >= 200) return 'bg-success';
  return 'bg-text-muted';
}

export function HistoryRow(props: {
  entry: HistoryEntry;
  onOpen: (entry: HistoryEntry) => void;
}) {
  const isSelected = () =>
    sidebarSelection().kind === 'history' && sidebarSelection().id === props.entry.id;

  return (
    <li
      role="option"
      aria-selected={isSelected()}
      aria-label={`History entry: ${props.entry.request.method} ${props.entry.request.url}, status ${props.entry.response.status}, ${relativeTime(props.entry.createdAt)}`}
      tabindex={isSelected() ? 0 : -1}
      data-history-id={props.entry.id}
      data-row="history"
      class={`flex items-start gap-2 h-8 px-3 cursor-pointer select-none
              ${isSelected() ? 'bg-bg-raised' : 'hover:bg-bg-raised/60'}
              focus:outline-none focus:bg-bg-raised
              focus:ring-1 focus:ring-accent focus:ring-inset`}
      onClick={() => {
        setSidebarSelection({ kind: 'history', id: props.entry.id });
        props.onOpen(props.entry);
      }}
    >
      <div class="flex flex-col flex-1 min-w-0 py-1">
        <div class="flex items-center gap-1 min-w-0">
          <MethodChip method={props.entry.request.method} />
          <span class="text-[13px] font-mono truncate text-text-primary">
            {urlTail(props.entry.request.url)}
          </span>
        </div>
        <div class="flex items-center gap-1 mt-px">
          <span class="text-[11px] text-text-muted">{relativeTime(props.entry.createdAt)}</span>
          <span
            class={`inline-block w-2 h-2 rounded-full ml-auto mr-1 ${statusDotClass(props.entry.response.status)}`}
            aria-hidden="true"
          />
        </div>
      </div>
    </li>
  );
}

export default HistoryRow;

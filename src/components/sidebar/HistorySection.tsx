// HistorySection — sticky-headed list of history entries below the Saved section.
//
// UI-SPEC §HistorySection:
//   - Sticky header (z-10) with "History" + "(n)" counter. Has a top border too
//     (sits below the Saved section, separates the two when scrolled).
//   - Empty fallback: italic muted "No requests yet." (verbatim copy).
//   - Body is a <ul role="list"> of HistoryRow.
//
// The shared scroll container is owned by Sidebar.tsx; this section is just
// a vertical stack within it.

import { For, Show } from 'solid-js';
import type { HistoryEntry } from '../../types';
import { HistoryRow } from './HistoryRow';

export function HistorySection(props: {
  history: HistoryEntry[];
  onOpen: (entry: HistoryEntry) => void;
}) {
  const count = () => props.history.length;

  return (
    <section aria-label={`History (${count()})`} data-section="history">
      <header
        class="sticky top-0 z-10 flex items-center justify-between
               h-7 px-3 bg-bg-elevated border-t border-b border-border
               text-[13px] font-medium text-text-primary select-none"
      >
        <span>History</span>
        <Show when={count() > 0}>
          <span class="text-[11px] font-medium text-text-muted">({count()})</span>
        </Show>
      </header>
      <Show
        when={props.history.length > 0}
        fallback={
          <div class="px-3 py-2 text-[13px] text-text-muted italic select-none">
            No requests yet.
          </div>
        }
      >
        <ul role="list" class="py-1">
          <For each={props.history}>
            {(entry) => <HistoryRow entry={entry} onOpen={props.onOpen} />}
          </For>
        </ul>
      </Show>
    </section>
  );
}

export default HistorySection;

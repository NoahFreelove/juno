// SavedSection — sticky-headed list of saved requests at the top of the sidebar.
//
// UI-SPEC §SavedSection:
//   - Sticky header (z-10) with "Saved" + "(n)" counter.
//   - Empty fallback: italic muted "Cmd+S to save." (verbatim copy).
//   - Body is a <ul role="list"> of SavedRow.
//
// The shared scroll container is owned by Sidebar.tsx; this section is just
// a vertical stack within it.

import { For, Show } from 'solid-js';
import type { SavedRequest } from '../../types';
import { SavedRow } from './SavedRow';

export function SavedSection(props: {
  saved: SavedRequest[];
  onOpen: (entry: SavedRequest) => void;
}) {
  const count = () => props.saved.length;

  return (
    <section aria-label={`Saved (${count()})`} data-section="saved">
      <header
        class="sticky top-0 z-10 flex items-center justify-between
               h-7 px-3 bg-bg-elevated border-b border-border
               text-[13px] font-medium text-text-primary select-none"
      >
        <span>Saved</span>
        <Show when={count() > 0}>
          <span class="text-[11px] font-medium text-text-muted">({count()})</span>
        </Show>
      </header>
      <Show
        when={props.saved.length > 0}
        fallback={
          <div class="px-3 py-2 text-[13px] text-text-muted italic select-none">
            Cmd+S to save.
          </div>
        }
      >
        <ul role="list" class="py-1">
          <For each={props.saved}>
            {(entry) => <SavedRow entry={entry} onOpen={props.onOpen} />}
          </For>
        </ul>
      </Show>
    </section>
  );
}

export default SavedSection;

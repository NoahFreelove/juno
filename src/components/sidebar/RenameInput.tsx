// Inline rename input — replaces line 2 of a SavedRow during F2 / dblclick rename mode.
//
// UX contract (UI-SPEC §RenameInput, RESEARCH Pattern 7):
//   - Auto-focus + select-all on mount so the user can immediately type
//     to replace, or arrow to edit.
//   - Enter commits via onCommit. stopPropagation prevents bubbling to the
//     sidebar's Enter handler (which would re-trigger row open).
//   - Escape cancels via onCancel. stopPropagation prevents the sidebar's
//     own Esc handler from refocusing the URL bar prematurely.
//   - Blur cancels (D-04: blur is NOT implicit commit — explicit Enter only).
//   - IME guard at the top of every keydown handler (CLAUDE.md, D-09 Phase 1).
//
// Trim/sanitize logic lives in the parent SavedRow's onCommit handler so this
// component stays a pure controlled-input.

import { onMount } from 'solid-js';

export function RenameInput(props: {
  initial: string;
  onCommit: (value: string) => void;
  onCancel: () => void;
}) {
  let ref!: HTMLInputElement;

  onMount(() => {
    ref.focus();
    ref.select();
  });

  return (
    <input
      ref={ref}
      type="text"
      value={props.initial}
      aria-label="Rename saved request"
      class="flex-1 min-w-0 px-1 py-0
             text-[11px] font-normal text-text-primary
             bg-bg-base border border-accent rounded-sm
             outline-none"
      onKeyDown={(e) => {
        if (e.isComposing || e.keyCode === 229) return; // IME guard (CLAUDE.md)
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          props.onCommit(e.currentTarget.value);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          props.onCancel();
        }
      }}
      onBlur={() => props.onCancel()}
    />
  );
}

export default RenameInput;

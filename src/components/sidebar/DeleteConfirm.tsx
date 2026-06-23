// Inline delete confirmation overlay — covers a SavedRow during delete-confirm mode.
//
// UX contract (UI-SPEC §DeleteConfirm):
//   - role="alertdialog" with aria-label="Confirm delete" for screen readers.
//   - 2px outline in --danger color signals destructive intent.
//   - Body: "Delete?" with "y" (danger) and "/n" (muted).
//
// Keyboard handling LIVES IN THE PARENT SIDEBAR'S keydown dispatcher, not here.
// The row owns keyboard focus; the overlay is a visual indicator only. This
// avoids focus-stealing on overlay show — the focused row never moves; the
// y/n keystrokes are intercepted by the sidebar's top-level handler before
// any default action occurs.
//
// "any other key" cancels (per D-04). Pressing 'y' confirms. The decision
// logic is owned by Sidebar.tsx so this component remains a pure visual layer.

export function DeleteConfirm() {
  return (
    <div
      role="alertdialog"
      aria-label="Confirm delete"
      class="absolute inset-0 flex items-center justify-end gap-2 px-3
             bg-bg-raised
             outline outline-2 outline-danger outline-offset-[-2px]
             text-[11px] font-medium text-text-primary"
    >
      <span>Delete?</span>
      <span class="text-danger">y</span>
      <span class="text-text-muted">/n</span>
    </div>
  );
}

export default DeleteConfirm;

import { createEffect, onMount, onCleanup } from 'solid-js';
import { EditorView, keymap, lineNumbers } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { json } from '@codemirror/lang-json';
import { search, searchKeymap, openSearchPanel } from '@codemirror/search';
import { defaultKeymap } from '@codemirror/commands';
import { junoTheme } from './theme';

interface ResponseViewerProps {
  body: string | null;
  isJson: boolean;
  /** Called with ref-like object so App.tsx $mod+f can trigger search. */
  onRef?: (handle: { openSearch: () => void }) => void;
}

/**
 * Read-only CM6 response body viewer.
 * Uses EditorState.readOnly.of(true) — NOT EditorView.editable.of(false).
 * readOnly preserves focusability so Cmd+F search still works (D-25).
 *
 * Web Worker for large-body pretty-print is initiated outside this component
 * (in ResponseBody.tsx) and feeds back via the body prop after parsing.
 */
export function ResponseViewer(props: ResponseViewerProps) {
  let containerEl!: HTMLDivElement;
  let view: EditorView | undefined;

  onMount(() => {
    view = new EditorView({
      parent: containerEl,
      state: EditorState.create({
        doc: props.body ?? '',
        extensions: buildExtensions(props.isJson),
      }),
    });

    // Expose openSearch handle to parent (App.tsx $mod+f wires to this — D-40).
    props.onRef?.({
      openSearch: () => {
        if (!view) return;
        view.focus();
        openSearchPanel(view);
      },
    });
  });

  // Replace document content when new response arrives — dispatch preserves extensions (Pattern 3).
  // Do NOT use view.setState() — it drops all extensions.
  createEffect(() => {
    const body = props.body;
    if (!view || body === null) return;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: body },
    });
  });

  onCleanup(() => view?.destroy());

  return (
    <div
      ref={containerEl}
      class="cm-host flex-1 overflow-hidden"
      aria-label="Response body"
    />
  );
}

function buildExtensions(isJson: boolean) {
  return [
    EditorState.readOnly.of(true),
    search({ top: false }),  // search panel anchors to bottom (D-25)
    lineNumbers(),
    keymap.of([...defaultKeymap, ...searchKeymap]),
    ...(isJson ? [json()] : []),
    junoTheme(),
  ];
}

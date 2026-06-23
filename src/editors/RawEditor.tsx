import { onMount, onCleanup } from 'solid-js';
import { EditorView, keymap } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { search, searchKeymap } from '@codemirror/search';
import { defaultKeymap } from '@codemirror/commands';
import { junoTheme } from './theme';

interface RawEditorProps {
  value: string;
  onChange: (v: string) => void;
}

/**
 * Editable plain-text body editor — no language, no lint (D-12).
 * User sets Content-Type header manually for XML or other payloads.
 */
export function RawEditor(props: RawEditorProps) {
  let containerEl!: HTMLDivElement;
  let view: EditorView | undefined;

  onMount(() => {
    view = new EditorView({
      parent: containerEl,
      state: EditorState.create({
        doc: props.value,
        extensions: [
          search(),
          keymap.of([...defaultKeymap, ...searchKeymap]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) props.onChange(update.state.doc.toString());
          }),
          junoTheme(),
        ],
      }),
    });
  });

  onCleanup(() => view?.destroy());

  return (
    <div
      ref={containerEl}
      class="cm-host min-h-[120px]"
      aria-label="Request body (raw)"
    />
  );
}

import { onMount, onCleanup } from 'solid-js';
import { EditorView, keymap } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { json, jsonParseLinter } from '@codemirror/lang-json';
import { linter } from '@codemirror/lint';
import { bracketMatching } from '@codemirror/language';
import { search, searchKeymap } from '@codemirror/search';
import { defaultKeymap } from '@codemirror/commands';
import { junoTheme } from './theme';

interface JsonEditorProps {
  value: string;
  onChange: (v: string) => void;
}

/**
 * Editable JSON body editor with syntax highlighting, lint squiggles,
 * bracket matching, search panel, and Shift+Alt+F formatter (D-09).
 * Mount: onMount. Destroy: onCleanup (required — prevents memory leaks on tab cycles).
 */
export function JsonEditor(props: JsonEditorProps) {
  let containerEl!: HTMLDivElement;
  let view: EditorView | undefined;

  onMount(() => {
    view = new EditorView({
      parent: containerEl,
      state: EditorState.create({
        doc: props.value,
        extensions: [
          json(),
          linter(jsonParseLinter()),
          bracketMatching(),
          search(),
          keymap.of([
            ...defaultKeymap,
            ...searchKeymap,
            {
              // D-09: Shift+Alt+F formats the JSON body
              key: 'Shift-Alt-f',
              run(view) {
                const text = view.state.doc.toString();
                try {
                  const formatted = JSON.stringify(JSON.parse(text), null, 2);
                  view.dispatch({
                    changes: { from: 0, to: view.state.doc.length, insert: formatted },
                  });
                } catch {
                  // Invalid JSON — do nothing; linter already shows squiggles.
                }
                return true;
              },
            },
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) props.onChange(update.state.doc.toString());
          }),
          junoTheme(),
        ],
      }),
    });
  });

  onCleanup(() => view?.destroy()); // REQUIRED — memory leak on tab open/close without this

  return (
    <div
      ref={containerEl}
      class="cm-host min-h-[120px]"
      aria-label="Request body (JSON)"
    />
  );
}

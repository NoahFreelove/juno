import { EditorView } from '@codemirror/view';
import type { Extension } from '@codemirror/state';

/**
 * junoTheme — CM6 theme extension using CSS variable references.
 * CSS vars flip automatically on prefers-color-scheme: dark.
 * No JS event listener needed — the browser handles it.
 */
export function junoTheme(): Extension {
  return EditorView.theme({
    '&': {
      backgroundColor: 'var(--bg-elevated)',
      color: 'var(--text-primary)',
      fontSize: '13px',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, "Cascadia Mono", monospace',
      height: '100%',
    },
    '.cm-editor': {
      height: '100%',
    },
    '.cm-scroller': {
      fontFamily: 'inherit',
      lineHeight: '1.5',
      overflow: 'auto',   // mouse wheel scroll (Bugfix #3)
    },
    '.cm-content': {
      caretColor: 'var(--accent)',
    },
    '.cm-activeLine': {
      backgroundColor: 'var(--bg-raised)',
    },
    '.cm-selectionBackground, ::selection': {
      backgroundColor: 'color-mix(in srgb, var(--accent) 25%, transparent) !important',
    },
    '.cm-focused': {
      outline: 'none',
    },
    '.cm-gutters': {
      backgroundColor: 'var(--bg-elevated)',
      color: 'var(--text-muted)',
      border: 'none',
      borderRight: '1px solid var(--border)',
      paddingRight: '8px',
      minWidth: '36px',
    },
    '.cm-lineNumbers .cm-gutterElement': {
      fontSize: '11px',
    },
    '.cm-cursor': {
      borderLeftColor: 'var(--accent)',
    },
    '.cm-panels': {
      backgroundColor: 'var(--bg-elevated)',
      color: 'var(--text-primary)',
      borderTop: '1px solid var(--border)',
    },
    '.cm-panel.cm-search': {
      padding: '4px 8px',
      fontSize: '12px',
    },
    '.cm-searchMatch': {
      backgroundColor: 'color-mix(in srgb, var(--warn) 35%, transparent)',
      outline: '1px solid var(--warn)',
      borderRadius: '2px',
    },
    '.cm-searchMatch.cm-searchMatch-selected': {
      backgroundColor: 'color-mix(in srgb, var(--accent) 35%, transparent)',
    },
    // JSON token colors — warm amber/brown palette
    '.cm-string':       { color: '#C4894F' },
    '.cm-number':       { color: 'var(--text-muted)' },
    '.cm-keyword':      { color: 'var(--accent)' },   // true/false/null
    '.cm-punctuation':  { color: 'var(--text-muted)' },
    '.cm-propertyName': { color: 'var(--text-primary)' },
    // Lint error underline
    '.cm-lintRange-error': {
      backgroundImage: 'none',
      borderBottom: '2px solid var(--danger)',
    },
  });
}

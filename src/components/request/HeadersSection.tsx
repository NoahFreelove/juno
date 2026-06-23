import { For, Show, createEffect } from 'solid-js';
import ChevronRight from 'lucide-solid/icons/chevron-right';
import Lock from 'lucide-solid/icons/lock';
import X from 'lucide-solid/icons/x';
import { useTab } from '../../store/tabContext';
import type { HeaderRow } from '../../store/tab';

/**
 * Headers section: key/value table with auth-injected read-only rows (D-16, REQ-11).
 *
 * Focus-preserving row model: tab().headers always ends with one empty row.
 * User types into the trailing empty row directly; a new empty row is appended
 * by the effect when the last row becomes non-empty. (Bugfix #2)
 */
export function HeadersSection() {
  const { tab, setField } = useTab();
  const isOpen = () => tab().sections.headers;
  const rows = () => tab().headers;
  const count = () => rows().filter(r => r.name).length;

  // Ensure a trailing empty row exists on mount and after every change.
  createEffect(() => {
    const r = rows();
    if (r.length === 0 || r[r.length - 1].name !== '' || r[r.length - 1].value !== '') {
      setField('headers', (h: HeaderRow[]) => [...h, { name: '', value: '' }]);
    }
  });

  const isTrailingEmpty = (i: number) => {
    const r = rows();
    return i === r.length - 1 && r[i].name === '' && r[i].value === '';
  };

  // Derive auth-injected header name(s) for the lock-icon display row.
  const authHeaderName = (): string | null => {
    switch (tab().authType) {
      case 'bearer':
      case 'basic': return 'Authorization';
      case 'api-key': return tab().auth.apiKey.header || null;
      default: return null;
    }
  };

  const authHeaderValue = (): string => {
    switch (tab().authType) {
      case 'bearer': return `Bearer ${tab().auth.bearer.token}`;
      case 'basic': return `Basic <base64(${tab().auth.basic.username}:...)>`;
      case 'api-key': return tab().auth.apiKey.value;
      default: return '';
    }
  };

  return (
    <div class="border-b border-border">
      <button
        class="w-full flex items-center gap-2 px-3 py-2 cursor-pointer select-none
               bg-bg-elevated hover:bg-bg-raised
               focus:outline-none focus:ring-1 focus:ring-accent focus:ring-inset"
        aria-expanded={isOpen()}
        onClick={() => setField('sections', 'headers', (v: boolean) => !v)}
        onKeyDown={(e) => {
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setField('sections', 'headers', (v: boolean) => !v);
          }
        }}
      >
        <ChevronRight
          size={12} stroke-width={2}
          class="text-text-muted transition-transform duration-100"
          style={{ transform: isOpen() ? 'rotate(90deg)' : 'rotate(0deg)' }}
        />
        <span class="text-[13px] font-medium text-text-primary">Headers</span>
        <Show when={count() > 0}>
          <span class="text-[11px] font-medium text-text-muted">({count()})</span>
        </Show>
      </button>

      <Show when={isOpen()}>
        <div class="px-2 py-1 bg-bg-base">
          {/* User-editable headers (including the trailing empty row) */}
          <For each={rows()}>
            {(row, i) => {
              const overrides = () => authHeaderName() !== null &&
                row.name.toLowerCase() === authHeaderName()!.toLowerCase();
              return (
                <div class="flex items-center gap-1 py-1 group">
                  <input type="text" placeholder="Header-Name" value={row.name}
                    class="flex-1 min-w-0 px-2 py-1 text-[13px] font-mono bg-transparent border border-border rounded focus:outline-none focus:border-accent placeholder:text-text-muted text-text-primary"
                    onInput={(e) => setField('headers', i(), 'name', e.currentTarget.value)} />
                  <input type="text" placeholder="value" value={row.value}
                    class="flex-1 min-w-0 px-2 py-1 text-[13px] font-mono bg-transparent border border-border rounded focus:outline-none focus:border-accent placeholder:text-text-muted text-text-primary"
                    onInput={(e) => setField('headers', i(), 'value', e.currentTarget.value)} />
                  <Show when={overrides()}>
                    <span class="text-[11px] text-text-muted italic">overrides auth preset</span>
                  </Show>
                  <Show when={!isTrailingEmpty(i())} fallback={<div class="w-6 h-6 flex-shrink-0" />}>
                    <button aria-label="Remove row"
                      class="flex-shrink-0 w-6 h-6 flex items-center justify-center text-text-muted hover:text-danger rounded opacity-0 group-hover:opacity-100 focus-within:opacity-100 focus:outline-none focus:ring-1 focus:ring-accent"
                      onClick={() => setField('headers', (h: HeaderRow[]) => h.filter((_, idx) => idx !== i()))}>
                      <X size={12} stroke-width={2} />
                    </button>
                  </Show>
                </div>
              );
            }}
          </For>
          {/* Auth-injected read-only row (D-16) */}
          <Show when={authHeaderName() !== null && tab().authType !== 'none'}>
            <div class="flex items-center gap-1 py-1 opacity-60">
              <Lock size={12} stroke-width={2} class="text-text-muted flex-shrink-0" />
              <input disabled value={authHeaderName()!}
                class="flex-1 min-w-0 px-2 py-1 text-[13px] font-mono bg-transparent border border-border rounded cursor-not-allowed text-text-muted" />
              <input disabled value={authHeaderValue()}
                class="flex-1 min-w-0 px-2 py-1 text-[13px] font-mono bg-transparent border border-border rounded cursor-not-allowed text-text-muted" />
              <div class="w-6 h-6 flex-shrink-0" />
            </div>
          </Show>
        </div>
      </Show>
    </div>
  );
}

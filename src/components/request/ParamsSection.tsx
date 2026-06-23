import { For, Show, createEffect } from 'solid-js';
import ChevronRight from 'lucide-solid/icons/chevron-right';
import X from 'lucide-solid/icons/x';
import { useTab } from '../../store/tabContext';
import type { ParamRow } from '../../store/tab';

/**
 * Params section: key/value table with bidirectional URL↔Params sync (D-05, D-06, REQ-03).
 *
 * Focus-preserving row model: tab().params always ends with one empty row.
 * User types directly into the trailing empty row — when its key becomes non-empty,
 * an effect appends a new empty row AFTER it. The input the user is typing in
 * never unmounts, so focus stays put (Bugfix #2).
 * Empty keys are filtered out at send time and during URL sync (D-07).
 */
export function ParamsSection() {
  const { tab, setField } = useTab();
  const isOpen = () => tab().sections.params;
  const rows = () => tab().params;
  const count = () => rows().filter(r => r.key).length;

  // Ensure a trailing empty row exists on mount and whenever last row becomes non-empty.
  createEffect(() => {
    const r = rows();
    if (r.length === 0 || r[r.length - 1].key !== '' || r[r.length - 1].value !== '') {
      setField('params', (p: ParamRow[]) => [...p, { key: '', value: '' }]);
    }
  });

  const isTrailingEmpty = (i: number) => {
    const r = rows();
    return i === r.length - 1 && r[i].key === '' && r[i].value === '';
  };

  const updateRow = (i: number, field: keyof ParamRow, val: string) => {
    setField('params', i, field, val);
    syncParamsToUrl(tab().params);
  };

  const removeRow = (i: number) => {
    const next = tab().params.filter((_, idx) => idx !== i);
    setField('params', next);
    syncParamsToUrl(next);
  };

  function syncParamsToUrl(updated: ParamRow[]) {
    try {
      const base = tab().url.split('?')[0];
      const full = base.startsWith('http') ? base : `https://${base}`;
      const u = new URL(full);
      u.search = '';
      updated.forEach(({ key, value }) => { if (key) u.searchParams.append(key, value); });
      setField('url', base + u.search);
    } catch { /* ignore */ }
  }

  return (
    <div class="border-b border-border">
      {/* Section header */}
      <button
        class="w-full flex items-center gap-2 px-3 py-2 cursor-pointer select-none
               bg-bg-elevated hover:bg-bg-raised
               focus:outline-none focus:ring-1 focus:ring-accent focus:ring-inset"
        aria-expanded={isOpen()}
        onClick={() => setField('sections', 'params', (v: boolean) => !v)}
        onKeyDown={(e) => {
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setField('sections', 'params', (v: boolean) => !v);
          }
        }}
      >
        <ChevronRight
          size={12} stroke-width={2}
          class="text-text-muted transition-transform duration-100"
          style={{ transform: isOpen() ? 'rotate(90deg)' : 'rotate(0deg)' }}
        />
        <span class="text-[13px] font-medium text-text-primary">Params</span>
        <Show when={count() > 0}>
          <span class="text-[11px] font-medium text-text-muted">({count()})</span>
        </Show>
      </button>

      {/* Table */}
      <Show when={isOpen()}>
        <div class="px-2 py-1 bg-bg-base">
          <For each={rows()}>
            {(row, i) => (
              <div class="flex items-center gap-1 py-1 group">
                <input
                  type="text"
                  placeholder="key"
                  value={row.key}
                  class="flex-1 min-w-0 px-2 py-1 text-[13px] font-mono
                         bg-transparent border border-border rounded
                         focus:outline-none focus:border-accent
                         placeholder:text-text-muted text-text-primary"
                  onInput={(e) => updateRow(i(), 'key', e.currentTarget.value)}
                />
                <input
                  type="text"
                  placeholder="value"
                  value={row.value}
                  class="flex-1 min-w-0 px-2 py-1 text-[13px] font-mono
                         bg-transparent border border-border rounded
                         focus:outline-none focus:border-accent
                         placeholder:text-text-muted text-text-primary"
                  onInput={(e) => updateRow(i(), 'value', e.currentTarget.value)}
                />
                <Show when={!isTrailingEmpty(i())} fallback={<div class="w-6 h-6 flex-shrink-0" />}>
                  <button
                    aria-label="Remove row"
                    class="flex-shrink-0 w-6 h-6 flex items-center justify-center
                           text-text-muted hover:text-danger rounded
                           opacity-0 group-hover:opacity-100 focus-within:opacity-100
                           focus:outline-none focus:ring-1 focus:ring-accent"
                    onClick={() => removeRow(i())}
                  >
                    <X size={12} stroke-width={2} />
                  </button>
                </Show>
              </div>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}

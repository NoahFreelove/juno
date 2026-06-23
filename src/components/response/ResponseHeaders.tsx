import { Show, For, createSignal } from 'solid-js';
import ChevronRight from 'lucide-solid/icons/chevron-right';
import { useTab } from '../../store/tabContext';

/**
 * Collapsible response headers section (D-23, RES-02).
 * Default: collapsed, shows count badge.
 * Expanded: two-column monospace name:value list; duplicates preserved in order.
 */
export function ResponseHeaders() {
  const { tab } = useTab();
  const [expanded, setExpanded] = createSignal(false);
  const headers = () => tab().response?.headers ?? [];

  return (
    <Show when={(tab().response?.headers?.length ?? 0) > 0}>
      {/* Section header */}
      <button
        class="w-full flex items-center gap-2 px-3 py-2 cursor-pointer select-none
               bg-bg-elevated border-b border-border
               hover:bg-bg-raised
               focus:outline-none focus:ring-1 focus:ring-accent focus:ring-inset"
        aria-expanded={expanded()}
        onClick={() => setExpanded(v => !v)}
        onKeyDown={(e) => {
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setExpanded(v => !v);
          }
        }}
      >
        <ChevronRight
          size={12} stroke-width={2}
          class="text-text-muted transition-transform duration-100"
          style={{ transform: expanded() ? 'rotate(90deg)' : 'rotate(0deg)' }}
        />
        <span class="text-[13px] font-medium text-text-primary">Headers</span>
        <span class="text-[11px] font-medium text-text-muted">({headers().length})</span>
      </button>

      {/* Expanded header rows */}
      <Show when={expanded()}>
        <div class="border-b border-border bg-bg-elevated">
          <For each={headers()}>
            {([name, value]) => (
              <div class="flex items-start gap-2 px-3 py-1 text-[11px] font-mono border-b border-border last:border-none">
                <span class="text-text-muted flex-shrink-0 select-all">{name}:</span>
                <span class="text-text-primary break-all select-all">{value}</span>
              </div>
            )}
          </For>
        </div>
      </Show>
    </Show>
  );
}

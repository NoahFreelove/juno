import { Show, For, createSignal } from 'solid-js';
import ArrowLeftRight from 'lucide-solid/icons/arrow-left-right';
import TriangleAlert from 'lucide-solid/icons/triangle-alert';
import { useTab } from '../../store/tabContext';

/**
 * Status bar: method pill, URL-tail, status dot, latency, size, content-type pill,
 * redirect chip (D-22). POST→GET demotion banner above (D-21).
 * Hidden entirely when no response exists (D-27).
 */
export function StatusBar() {
  const { tab } = useTab();
  const [redirectExpanded, setRedirectExpanded] = createSignal(false);
  const response = () => tab().response;

  return (
    <Show when={response() !== null}>
      {/* POST→GET demotion warning banner (D-21) */}
      <Show when={response()!.method_demoted}>
        <div
          role="alert"
          class="flex items-center gap-2 px-3 py-2 border-b border-border text-[13px] text-text-primary"
          style={{ background: 'color-mix(in srgb, var(--warn) 15%, var(--bg-elevated))' }}
        >
          <TriangleAlert size={16} stroke-width={2} class="text-warn flex-shrink-0" />
          <span>POST was demoted to GET by a redirect. Request body was dropped.</span>
        </div>
      </Show>

      {/* Main status row */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        class="flex items-center gap-3 px-3 py-1 border-b border-border
               bg-bg-elevated text-[13px] select-none overflow-hidden"
      >
        {/* Method */}
        <span class="font-mono font-medium text-text-muted flex-shrink-0">
          {tab().lastRequestSpec?.method ?? tab().method}
        </span>

        {/* URL tail (last 40 chars, ellipsis-prefix) */}
        <span
          class="font-mono text-text-muted truncate max-w-[180px] flex-shrink-0"
          title={tab().lastRequestSpec?.url ?? ''}
        >
          {urlTail(tab().lastRequestSpec?.url ?? '')}
        </span>

        {/* Status dot + code */}
        <span class="flex items-center gap-1 flex-shrink-0">
          <span
            class={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${statusDotClass(response()!.status)}`}
          />
          <span class="font-medium text-text-primary">{response()!.status}</span>
        </span>

        {/* Latency */}
        <span class="text-text-muted flex-shrink-0">
          {formatLatency(response()!.latency_ms)}
        </span>

        {/* Size */}
        <span class="text-text-muted flex-shrink-0">
          {formatSize(new TextEncoder().encode(response()!.body).length)}
        </span>

        {/* Content-type pill */}
        <Show when={getContentType(response()!.headers)}>
          <span class="text-[11px] font-medium px-1 py-1 rounded bg-bg-raised text-text-muted flex-shrink-0">
            {getContentType(response()!.headers)}
          </span>
        </Show>

        {/* Redirect chip (D-20) */}
        <Show when={response()!.redirects.length > 0}>
          <button
            class="flex items-center gap-1 text-[11px] font-medium px-1 py-1 rounded
                   bg-bg-raised text-text-muted
                   hover:text-text-primary
                   focus:outline-none focus:ring-1 focus:ring-accent flex-shrink-0"
            aria-expanded={redirectExpanded()}
            aria-label={`${response()!.redirects.length} redirect${response()!.redirects.length !== 1 ? 's' : ''} — click to expand`}
            onClick={() => setRedirectExpanded(v => !v)}
          >
            <ArrowLeftRight size={12} stroke-width={2} />
            {response()!.redirects.length} redirect{response()!.redirects.length !== 1 ? 's' : ''}
          </button>
        </Show>
      </div>

      {/* Expanded redirect chain */}
      <Show when={redirectExpanded() && response()!.redirects.length > 0}>
        <div class="px-3 py-2 border-b border-border bg-bg-elevated">
          <For each={response()!.redirects}>
            {(hop) => (
              <div class="flex items-center gap-2 py-1 font-mono text-[11px] text-text-muted">
                <span class="font-medium text-text-primary w-14 flex-shrink-0">{hop.method}</span>
                <span class="flex-1 truncate" title={hop.url}>{hop.url}</span>
                <span
                  class={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${statusDotClass(hop.status)}`}
                />
                <span class="w-8 text-right">{hop.status}</span>
              </div>
            )}
          </For>
        </div>
      </Show>
    </Show>
  );
}

function statusDotClass(code: number): string {
  if (code >= 500) return 'bg-danger';
  if (code >= 400) return 'bg-danger';
  if (code >= 300) return 'bg-warn';
  if (code >= 200) return 'bg-success';
  if (code >= 100) return 'bg-text-muted';
  return 'bg-text-muted';
}

function urlTail(url: string): string {
  if (url.length <= 40) return url;
  return '…' + url.slice(-40);
}

function formatLatency(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getContentType(headers: [string, string][]): string {
  const ct = headers.find(([name]) => name.toLowerCase() === 'content-type')?.[1] ?? '';
  // Strip parameters (;charset=utf-8 etc) and vendor prefixes (application/, text/)
  const base = ct.split(';')[0].trim();
  const subtypeMatch = base.match(/^(?:application|text)\/(.+)$/);
  if (subtypeMatch) return subtypeMatch[1];
  return base;
}

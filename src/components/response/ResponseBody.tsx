import { Show, createSignal, createEffect } from 'solid-js';
import Copy from 'lucide-solid/icons/copy';
import Check from 'lucide-solid/icons/check';
import Sparkles from 'lucide-solid/icons/sparkles';
import LoaderCircle from 'lucide-solid/icons/loader-circle';
import TriangleAlert from 'lucide-solid/icons/triangle-alert';
import Loader2 from 'lucide-solid/icons/loader-2';
import { useTab } from '../../store/tabContext';
import { ResponseViewer } from '../../editors/ResponseViewer';
import { buildCurlCommand } from '../../utils/curl';

/** Called by App.tsx to pass the openSearch handle down. */
interface ResponseBodyProps {
  onViewerRef: (handle: { openSearch: () => void } | null) => void;
}

/** Lazy singleton Web Worker — reused across requests (never recreated). */
let prettyWorker: Worker | null = null;
function getPrettyWorker(): Worker {
  if (!prettyWorker) {
    prettyWorker = new Worker(
      new URL('../../workers/json-pretty.worker.ts', import.meta.url),
      { type: 'module' }
    );
  }
  return prettyWorker;
}

const LARGE_BODY_THRESHOLD = 100 * 1024; // 100 KB

/**
 * Response body area: CodeMirror read-only viewer + Pretty Print + copy buttons (D-24–D-27).
 * Auto pretty-prints JSON ≤100 KB. Pretty Print button + Web Worker for >100 KB (RES-08).
 */
export function ResponseBody(props: ResponseBodyProps) {
  const { tab } = useTab();
  const [copyBodyLabel, setCopyBodyLabel] = createSignal<'Copy body' | 'Copied'>('Copy body');
  const [copyCurlLabel, setCopyCurlLabel] = createSignal<'Copy as curl' | 'Copied'>('Copy as curl');
  const [prettyState, setPrettyState] = createSignal<'idle' | 'loading' | 'done'>('idle');
  const [prettyLineCount, setPrettyLineCount] = createSignal(0);
  // The body text dispatched to the viewer (may be raw or formatted).
  const [viewerBody, setViewerBody] = createSignal<string | null>(null);
  // RES-05: raw/pretty toggle. Default 'pretty' for JSON ≤100 KB; 'raw' for >100 KB or non-JSON.
  const [bodyView, setBodyView] = createSignal<'raw' | 'pretty'>('pretty');

  // Derive viewer state from tab().response
  const response = () => tab().response;
  const isJson = () => {
    const ct = response()?.headers.find(([n]) => n.toLowerCase() === 'content-type')?.[1] ?? '';
    return ct.includes('json');
  };
  const bodySize = () => new TextEncoder().encode(response()?.body ?? '').length;
  const isLarge = () => bodySize() > LARGE_BODY_THRESHOLD;
  const showPrettyButton = () => response() !== null && isJson() && isLarge() && prettyState() === 'idle';

  // Update viewer body reactively when response changes (no polling).
  // For ≤100 KB JSON: auto pretty-print immediately on main thread (small payload).
  // For >100 KB: show raw until user clicks Pretty Print.
  createEffect(() => {
    const r = response();
    setPrettyState('idle');
    if (!r) {
      setViewerBody(null);
      setBodyView('pretty'); // reset to default
      return;
    }
    // RES-05: set default bodyView based on content type and size
    if (isJson() && !isLarge()) {
      setBodyView('pretty'); // auto-pretty for small JSON
    } else {
      setBodyView('raw'); // raw for large or non-JSON
    }
    if (isJson() && !isLarge()) {
      try {
        setViewerBody(JSON.stringify(JSON.parse(r.body), null, 2));
      } catch {
        setViewerBody(r.body);
      }
    } else {
      setViewerBody(r.body);
    }
  });

  // RES-05: when bodyView toggles to 'raw', override viewerBody with raw body text.
  createEffect(() => {
    if (bodyView() === 'raw') {
      const r = response();
      if (r) setViewerBody(r.body);
    }
    // 'pretty' → Pretty Print button or auto-pretty (already handled above)
  });

  const handlePrettyPrint = () => {
    const raw = response()?.body;
    if (!raw) return;
    setPrettyState('loading');
    const id = crypto.randomUUID();
    const worker = getPrettyWorker();
    const handler = (e: MessageEvent) => {
      if (e.data.id !== id) return;
      worker.removeEventListener('message', handler);
      if (e.data.result) {
        setViewerBody(e.data.result);
        setPrettyLineCount(e.data.result.split('\n').length);
        setPrettyState('done');
      } else {
        setPrettyState('idle'); // Parse failed — show raw, no retry needed
      }
    };
    worker.addEventListener('message', handler);
    worker.postMessage({ id, text: raw });
  };

  const handleCopyBody = async () => {
    const text = response()?.body ?? '';
    await navigator.clipboard.writeText(text);
    setCopyBodyLabel('Copied');
    setTimeout(() => setCopyBodyLabel('Copy body'), 1500);
  };

  const handleCopyCurl = async () => {
    if (!tab().lastRequestSpec) return;
    const cmd = buildCurlCommand(tab().lastRequestSpec!);
    await navigator.clipboard.writeText(cmd);
    setCopyCurlLabel('Copied');
    setTimeout(() => setCopyCurlLabel('Copy as curl'), 1500);
  };

  return (
    <div class="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Empty state — before any request fires (D-27) */}
      <Show when={response() === null && !tab().isLoading && !tab().error}>
        <div class="flex-1 flex flex-col items-center justify-center text-text-muted select-none pointer-events-none">
          <p class="text-[13px]">No response yet.</p>
          <p class="text-[11px] mt-1">Cmd+Enter to send.</p>
        </div>
      </Show>

      {/* Loading state — first request */}
      <Show when={tab().isLoading && response() === null}>
        <div class="flex-1 flex flex-col items-center justify-center text-text-muted select-none pointer-events-none">
          <Loader2 size={20} stroke-width={2} class="animate-spin mb-2 text-text-muted" />
          <p class="text-[13px]">Sending...</p>
        </div>
      </Show>

      {/* Error state */}
      <Show when={tab().error !== null && !tab().isLoading}>
        <div class="flex-1 p-4">
          <div
            role="alert"
            class="flex items-start gap-2 p-3 rounded border border-danger"
            style={{ background: 'color-mix(in srgb, var(--danger) 8%, var(--bg-elevated))' }}
          >
            <TriangleAlert size={16} stroke-width={2} class="text-danger flex-shrink-0 mt-1" />
            <div>
              <p class="text-[13px] font-medium text-text-primary mb-1">Request failed</p>
              <p class="text-[13px] text-text-muted font-mono whitespace-pre-wrap break-all">
                {tab().error}
              </p>
            </div>
          </div>
        </div>
      </Show>

      {/* Response body — shown after first response; dims during re-send */}
      <Show when={response() !== null}>
        <div class={`flex-1 flex flex-col min-h-0 overflow-hidden ${tab().isLoading ? 'opacity-50 pointer-events-none' : ''}`}>
          {/* Toolbar: Pretty Print (left) + Copy buttons (right) */}
          <div class="flex items-center justify-between px-2 py-1 border-b border-border bg-bg-elevated flex-shrink-0">
            <div class="flex items-center gap-1">
              {/* RES-05(a): >100 KB JSON — Pretty Print button; toggles to View Raw after formatting */}
              <Show when={showPrettyButton() && bodyView() === 'raw'}>
                <button
                  class="flex items-center gap-1 px-2 py-1 text-[13px] font-medium
                         text-accent border border-accent rounded
                         hover:bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]
                         focus:outline-none focus:ring-1 focus:ring-accent"
                  onClick={handlePrettyPrint}
                >
                  <Sparkles size={12} stroke-width={2} />
                  Pretty Print
                </button>
              </Show>
              <Show when={prettyState() === 'loading'}>
                <button disabled
                  class="flex items-center gap-1 px-2 py-1 text-[13px] font-medium
                         text-accent border border-accent rounded opacity-50 cursor-not-allowed">
                  <LoaderCircle size={12} stroke-width={2} class="animate-spin" />
                  Formatting...
                </button>
              </Show>
              <Show when={prettyState() === 'done'}>
                <span class="flex items-center gap-1 px-2 py-1 text-[13px] font-medium text-success">
                  <Check size={12} stroke-width={2} />
                  Formatted ({prettyLineCount().toLocaleString()} lines)
                </span>
              </Show>
              {/* RES-05(b): ≤100 KB JSON — auto-pretty is default; show View Raw toggle */}
              <Show when={response() !== null && isJson() && !isLarge() && bodyView() === 'pretty'}>
                <button
                  class="flex items-center gap-1 px-2 py-1 text-[13px]
                         text-text-muted rounded
                         hover:text-text-primary hover:bg-bg-raised
                         focus:outline-none focus:ring-1 focus:ring-accent"
                  onClick={() => setBodyView('raw')}
                >
                  View Raw
                </button>
              </Show>
              {/* RES-05(b): when viewing raw on a ≤100 KB JSON, show Pretty button to go back */}
              <Show when={response() !== null && isJson() && !isLarge() && bodyView() === 'raw'}>
                <button
                  class="flex items-center gap-1 px-2 py-1 text-[13px] font-medium
                         text-accent border border-accent rounded
                         hover:bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]
                         focus:outline-none focus:ring-1 focus:ring-accent"
                  onClick={() => {
                    const r = response();
                    if (!r) return;
                    try {
                      setViewerBody(JSON.stringify(JSON.parse(r.body), null, 2));
                    } catch {
                      setViewerBody(r.body);
                    }
                    setBodyView('pretty');
                  }}
                >
                  <Sparkles size={12} stroke-width={2} />
                  Pretty
                </button>
              </Show>
            </div>
            <div class="flex items-center gap-1">
              <button
                aria-label="Copy response body"
                class="flex items-center gap-1 px-2 py-1 text-[13px]
                       text-text-muted rounded
                       hover:text-text-primary hover:bg-bg-raised
                       focus:outline-none focus:ring-1 focus:ring-accent"
                onClick={handleCopyBody}
              >
                <Show when={copyBodyLabel() === 'Copied'} fallback={<Copy size={12} stroke-width={2} />}>
                  <Check size={12} stroke-width={2} class="text-success" />
                </Show>
                {copyBodyLabel()}
              </button>
              <button
                aria-label="Copy request as curl command"
                class="flex items-center gap-1 px-2 py-1 text-[13px]
                       text-text-muted rounded
                       hover:text-text-primary hover:bg-bg-raised
                       focus:outline-none focus:ring-1 focus:ring-accent"
                onClick={handleCopyCurl}
              >
                <Show when={copyCurlLabel() === 'Copied'} fallback={<Copy size={12} stroke-width={2} />}>
                  <Check size={12} stroke-width={2} class="text-success" />
                </Show>
                {copyCurlLabel()}
              </button>
            </div>
          </div>

          {/* CM6 response viewer */}
          <ResponseViewer
            body={viewerBody()}
            isJson={isJson() && (prettyState() !== 'idle' || !isLarge())}
            onRef={props.onViewerRef}
          />
        </div>
      </Show>
    </div>
  );
}

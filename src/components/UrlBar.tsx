import { Show } from 'solid-js';
import ShieldCheck from 'lucide-solid/icons/shield-check';
import ShieldAlert from 'lucide-solid/icons/shield-alert';
import LoaderCircle from 'lucide-solid/icons/loader-circle';
import { useTab } from '../store/tabContext';

/**
 * Composer row: [Method ▾][URL ................................][TLS toggle][Send]
 * D-01: Method dropdown on left, URL stretches to fill, TLS toggle before Send.
 * D-18: TLS toggle is per-tab, default OFF, builds per-request client in Rust when ON.
 * Phase 3: reads its tab's slice via useTab() (not the global singleton).
 */
export function UrlBar(props: { onSend: () => void }) {
  const { tab, setField } = useTab();
  return (
    <div class="flex items-center gap-2 p-2 border-b border-border bg-bg-elevated">
      {/* Method picker (D-03: native <select>, 5 methods only) */}
      <select
        aria-label="HTTP method"
        class="px-2 py-1 text-[13px] font-medium font-mono
               text-text-primary bg-bg-elevated
               border border-border rounded
               focus:outline-none focus:ring-1 focus:ring-accent
               cursor-pointer"
        value={tab().method}
        onChange={(e) => setField('method', e.currentTarget.value)}
      >
        <option value="GET">GET</option>
        <option value="POST">POST</option>
        <option value="PUT">PUT</option>
        <option value="PATCH">PATCH</option>
        <option value="DELETE">DELETE</option>
      </select>

      {/* URL input — data-url-input is the per-tab focus-restore selector (D-19/D-20). */}
      <input
        id="url-input"
        data-url-input
        type="text"
        aria-label="Request URL"
        placeholder="https://api.example.com/endpoint"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        spellcheck={false}
        class="flex-1 px-2 py-1 text-[13px] font-mono
               bg-transparent border border-border rounded
               focus:outline-none focus:border-accent
               placeholder:text-text-muted text-text-primary"
        value={tab().url}
        onInput={(e) => {
          const newUrl = e.currentTarget.value;
          setField('url', newUrl);
          // Bidirectional URL↔Params sync (D-06): URL change updates params table.
          try {
            const full = newUrl.startsWith('http') ? newUrl : `https://${newUrl}`;
            const u = new URL(full);
            const parsed: { key: string; value: string }[] = [];
            u.searchParams.forEach((val, key) => {
              if (key) parsed.push({ key, value: val }); // D-07: skip empty keys
            });
            setField('params', parsed);
          } catch {
            // User still typing — don't clear params
          }
        }}
        onKeyDown={(e) => {
          if (e.isComposing || e.keyCode === 229) return; // IME guard (D-41)
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            props.onSend();
          }
        }}
      />

      {/* TLS toggle (D-18): labeled pill — click to flip between verify / insecure */}
      <button
        type="button"
        aria-label={tab().allowInsecureTls ? 'TLS insecure — click to verify certificates' : 'TLS verify — click to allow insecure certificates'}
        aria-pressed={tab().allowInsecureTls}
        title={tab().allowInsecureTls
          ? 'Insecure: invalid certificates will be accepted. Click to re-enable verification.'
          : 'Verifying TLS certificates. Click to allow self-signed / expired certs.'}
        class={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border
                focus:outline-none focus:ring-1 focus:ring-accent
                transition-colors duration-100
                ${tab().allowInsecureTls
                  ? 'border-warn text-warn hover:bg-[color-mix(in_srgb,var(--warn)_10%,transparent)]'
                  : 'border-border text-text-muted hover:text-text-primary hover:bg-bg-raised'}`}
        onClick={() => setField('allowInsecureTls', (v: boolean) => !v)}
      >
        <Show
          when={tab().allowInsecureTls}
          fallback={<ShieldCheck size={12} stroke-width={2} />}
        >
          <ShieldAlert size={12} stroke-width={2} />
        </Show>
        <span>{tab().allowInsecureTls ? 'TLS insecure' : 'TLS verify'}</span>
      </button>

      {/* Send button — the one visually loud element (D-30) */}
      <button
        aria-label="Send request (Cmd+Enter)"
        aria-busy={tab().isLoading}
        disabled={tab().isLoading}
        class="flex items-center justify-center px-3 py-2 text-[13px] font-medium
               bg-accent text-white rounded
               hover:bg-accent-hover
               active:opacity-90
               disabled:opacity-40 disabled:cursor-not-allowed
               focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg-base
               transition-colors duration-100 min-w-[52px]"
        onClick={props.onSend}
        onKeyDown={(e) => {
          if (e.isComposing || e.keyCode === 229) return; // IME guard
          // Tab from Send loops back to URL input (Landmine 6 — Linux focus escape fix)
          if (e.key === 'Tab' && !e.shiftKey) {
            e.preventDefault();
            document.getElementById('url-input')?.focus();
          }
        }}
      >
        <Show
          when={tab().isLoading}
          fallback={<span>Send</span>}
        >
          <LoaderCircle size={12} stroke-width={2} class="animate-spin text-white" />
        </Show>
      </button>
    </div>
  );
}

export default UrlBar;

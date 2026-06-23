import { Show, createSignal } from 'solid-js';
import ChevronRight from 'lucide-solid/icons/chevron-right';
import Eye from 'lucide-solid/icons/eye';
import EyeOff from 'lucide-solid/icons/eye-off';
import { produce } from '../../store/tab';
import { useTab } from '../../store/tabContext';
import type { AuthType, TabState } from '../../store/tab';

/**
 * Auth section: None/Bearer/Basic/API Key dropdown + per-type fields (D-13, REQ-08–10).
 * Bearer and Basic password fields have visibility toggle (eye/eye-off).
 * Note: D-14 — auth fields are NOT persisted to disk in Phase 2.
 * Custom headers (Cookie, etc.) go in Headers section, not here (D-15).
 */
export function AuthSection() {
  const { tab, setField } = useTab();
  const isOpen = () => tab().sections.auth;
  const [showBearerToken, setShowBearerToken] = createSignal(false);
  const [showPassword, setShowPassword] = createSignal(false);

  return (
    <div class="border-b border-border">
      <button
        class="w-full flex items-center gap-2 px-3 py-2 cursor-pointer select-none
               bg-bg-elevated hover:bg-bg-raised
               focus:outline-none focus:ring-1 focus:ring-accent focus:ring-inset"
        aria-expanded={isOpen()}
        onClick={() => setField('sections', 'auth', (v: boolean) => !v)}
        onKeyDown={(e) => {
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setField('sections', 'auth', (v: boolean) => !v);
          }
        }}
      >
        <ChevronRight
          size={12} stroke-width={2}
          class="text-text-muted transition-transform duration-100"
          style={{ transform: isOpen() ? 'rotate(90deg)' : 'rotate(0deg)' }}
        />
        <span class="text-[13px] font-medium text-text-primary">Auth</span>
        <Show when={tab().authType !== 'none'}>
          <span class="text-[11px] font-medium text-text-muted capitalize">({tab().authType})</span>
        </Show>
      </button>

      <Show when={isOpen()}>
        <div class="px-3 py-2 bg-bg-base space-y-2">
          {/* Auth type dropdown */}
          <select
            class="text-[13px] text-text-primary bg-bg-elevated
                   border border-border rounded px-2 py-1
                   focus:outline-none focus:ring-1 focus:ring-accent"
            value={tab().authType}
            onChange={(e) => setField(produce((s: TabState) => {
              s.authType = e.currentTarget.value as AuthType;
            }))}
          >
            <option value="none">None</option>
            <option value="bearer">Bearer</option>
            <option value="basic">Basic</option>
            <option value="api-key">API Key</option>
          </select>

          {/* None */}
          <Show when={tab().authType === 'none'}>
            <p class="text-[13px] text-text-muted select-none italic">
              No authentication will be added.
            </p>
          </Show>

          {/* Bearer token */}
          <Show when={tab().authType === 'bearer'}>
            <label class="block text-[11px] font-medium text-text-muted mb-1">Token</label>
            <div class="flex items-center gap-1">
              <input
                type={showBearerToken() ? 'text' : 'password'}
                value={tab().auth.bearer.token}
                class="flex-1 px-2 py-1 text-[13px] font-mono bg-transparent border border-border rounded focus:outline-none focus:border-accent text-text-primary"
                onInput={(e) => setField('auth', 'bearer', 'token', e.currentTarget.value)}
              />
              <button
                aria-label={showBearerToken() ? 'Hide token' : 'Show token'}
                class="w-6 h-6 flex items-center justify-center text-text-muted hover:text-text-primary focus:outline-none focus:ring-1 focus:ring-accent rounded"
                onClick={() => setShowBearerToken(v => !v)}
              >
                <Show when={showBearerToken()} fallback={<Eye size={12} stroke-width={2} />}>
                  <EyeOff size={12} stroke-width={2} />
                </Show>
              </button>
            </div>
          </Show>

          {/* Basic auth */}
          <Show when={tab().authType === 'basic'}>
            <div class="space-y-1">
              <div>
                <label class="block text-[11px] font-medium text-text-muted mb-1">Username</label>
                <input type="text"
                  value={tab().auth.basic.username}
                  class="w-full px-2 py-1 text-[13px] font-mono bg-transparent border border-border rounded focus:outline-none focus:border-accent text-text-primary"
                  onInput={(e) => setField('auth', 'basic', 'username', e.currentTarget.value)} />
              </div>
              <div>
                <label class="block text-[11px] font-medium text-text-muted mb-1">Password</label>
                <div class="flex items-center gap-1">
                  <input
                    type={showPassword() ? 'text' : 'password'}
                    value={tab().auth.basic.password}
                    class="flex-1 px-2 py-1 text-[13px] font-mono bg-transparent border border-border rounded focus:outline-none focus:border-accent text-text-primary"
                    onInput={(e) => setField('auth', 'basic', 'password', e.currentTarget.value)}
                  />
                  <button
                    aria-label={showPassword() ? 'Hide password' : 'Show password'}
                    class="w-6 h-6 flex items-center justify-center text-text-muted hover:text-text-primary focus:outline-none focus:ring-1 focus:ring-accent rounded"
                    onClick={() => setShowPassword(v => !v)}
                  >
                    <Show when={showPassword()} fallback={<Eye size={12} stroke-width={2} />}>
                      <EyeOff size={12} stroke-width={2} />
                    </Show>
                  </button>
                </div>
              </div>
            </div>
          </Show>

          {/* API Key */}
          <Show when={tab().authType === 'api-key'}>
            <div class="space-y-1">
              <div>
                <label class="block text-[11px] font-medium text-text-muted mb-1">Header name</label>
                <input type="text"
                  value={tab().auth.apiKey.header}
                  class="w-full px-2 py-1 text-[13px] font-mono bg-transparent border border-border rounded focus:outline-none focus:border-accent text-text-primary"
                  onInput={(e) => setField('auth', 'apiKey', 'header', e.currentTarget.value)} />
              </div>
              <div>
                <label class="block text-[11px] font-medium text-text-muted mb-1">Value</label>
                <input type="text"
                  value={tab().auth.apiKey.value}
                  class="w-full px-2 py-1 text-[13px] font-mono bg-transparent border border-border rounded focus:outline-none focus:border-accent text-text-primary"
                  onInput={(e) => setField('auth', 'apiKey', 'value', e.currentTarget.value)} />
              </div>
            </div>
          </Show>
        </div>
      </Show>
    </div>
  );
}

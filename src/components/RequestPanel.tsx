import type { TabState } from '../store/tab';
import { TabContext, makeTabContext } from '../store/tabContext';
import { ParamsSection } from './request/ParamsSection';
import { BodySection } from './request/BodySection';
import { HeadersSection } from './request/HeadersSection';
import { AuthSection } from './request/AuthSection';
import { UrlBar } from './UrlBar';
import { ResponsePane } from './ResponsePane';

/**
 * Per-tab request composer + response panel. Per UI-SPEC §RequestPanel:
 * - 2px outline: --accent when active, --border when inactive (D-23).
 * - data-tab-id on the wrapper for focus-restore selector targeting (D-19/D-20).
 * - role="tabpanel" + aria-label.
 *
 * Provides a TabContext bound to THIS tab so child sections (UrlBar,
 * ParamsSection, etc.) read/write the correct tab's slice via useTab().
 */
export function RequestPanel(props: {
  tab: TabState;
  active: boolean;
  /** Optional: parent (App.tsx) wires onSend; otherwise UrlBar uses a no-op. */
  onSend?: () => void;
  /** Optional: response viewer ref hook for Cmd+F search wiring. */
  onViewerRef?: (h: { openSearch: () => void } | null) => void;
}) {
  const ctx = makeTabContext(props.tab.id);
  return (
    <TabContext.Provider value={ctx}>
      <div
        class={`relative h-full flex flex-col overflow-hidden rounded-sm bg-bg-base
                outline outline-2 outline-offset-[-2px]
                ${props.active ? 'outline-accent' : 'outline-border'}`}
        data-tab-id={props.tab.id}
        role="tabpanel"
        aria-label={`Request panel for tab ${props.tab.id}`}
      >
        {/* URL bar — sticky at top of the scroll region */}
        <div class="flex-shrink-0 sticky top-0 z-10 bg-bg-base">
          <UrlBar onSend={props.onSend ?? (() => {})} />
        </div>

        <div class="flex-1 min-h-0 overflow-y-auto flex flex-col">
          <ParamsSection />
          <BodySection />
          <HeadersSection />
          <AuthSection />
          <div class="flex flex-col min-h-[320px]">
            <ResponsePane onViewerRef={props.onViewerRef ?? (() => {})} />
          </div>
        </div>
      </div>
    </TabContext.Provider>
  );
}

export default RequestPanel;

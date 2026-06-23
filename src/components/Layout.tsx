// Layout — CSS Grid app shell. Two columns: sidebar (240px) + main (1fr).
// Single row: workspace fills full height (no tab strip — tabs are managed
// exclusively by Cmd+T / Cmd+W; the active panel is indicated by the accent outline).

import type { JSX } from 'solid-js';
import { For } from 'solid-js';
import { Sidebar } from './Sidebar';
import { RequestPanel } from './RequestPanel';
import { tabsStore } from '../store/tab';

interface LayoutProps {
  /** Optional onSend callback wired by App.tsx for keyboard Cmd+Enter from UrlBar. */
  onSend?: () => void;
  /** Optional response-viewer ref hook for Cmd+F search wiring. */
  onViewerRef?: (h: { openSearch: () => void } | null) => void;
  /** Legacy prop — accepted for backwards compatibility, ignored when tabs are rendered. */
  children?: JSX.Element;
}

export function Layout(props: LayoutProps) {
  return (
    <div class="h-screen overflow-hidden grid grid-cols-[240px_1fr] grid-rows-[1fr]">
      <Sidebar />

      <div class="flex flex-col overflow-hidden min-h-0">
        <div
          class="workspace flex-1 overflow-hidden gap-1 p-1"
          data-tabs={tabsStore.tabs.length}
          aria-label="Tab workspace"
        >
          <For each={tabsStore.tabs}>
            {(tab) => (
              <RequestPanel
                tab={tab}
                active={tab.id === tabsStore.activeTabId}
                onSend={props.onSend}
                onViewerRef={props.onViewerRef}
              />
            )}
          </For>
        </div>
      </div>
    </div>
  );
}

export default Layout;

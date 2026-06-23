import { useTab } from '../store/tabContext';
import { StatusBar } from './response/StatusBar';
import { ResponseHeaders } from './response/ResponseHeaders';
import { ResponseBody } from './response/ResponseBody';

interface ResponsePaneProps {
  onViewerRef: (handle: { openSearch: () => void } | null) => void;
}

/**
 * Response pane: StatusBar + ResponseHeaders + ResponseBody.
 * Passes the ResponseViewer search handle up to App.tsx for $mod+f wiring (D-40).
 *
 * Phase 3: must be rendered inside a TabContext.Provider (every child component
 * consumes useTab()). The useTab() call here is a runtime assertion — it throws
 * if accidentally rendered outside a provider, preventing silent breakage.
 */
export function ResponsePane(props: ResponsePaneProps) {
  // Assert we're inside a TabContext.Provider — children depend on it.
  useTab();
  return (
    <div class="flex-1 flex flex-col min-h-0 overflow-hidden bg-bg-base">
      <StatusBar />
      <ResponseHeaders />
      <ResponseBody onViewerRef={props.onViewerRef} />
    </div>
  );
}

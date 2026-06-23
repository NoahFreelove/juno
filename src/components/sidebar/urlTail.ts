// Pure-function URL truncation for sidebar row line 1.
// Implements the UI-SPEC §SavedRow / §HistoryRow URL-tail formula:
// host + first-path-segment, truncated with an ellipsis to fit 240px column.
//
// Distinct from src/components/response/StatusBar.tsx's urlTail() which keeps
// the LAST 40 chars of the full URL (different visual goal — that one shows
// the request that was sent, this one is a list-row affordance).

/**
 * Truncate a URL to host + first-path-segment, ellipsized to ~22 chars.
 *
 * Examples:
 *   "https://api.example.com/users/123" -> "api.example.com/users"
 *   "https://api.example.com"           -> "api.example.com"
 *   ""                                   -> ""
 *   "not a url"                          -> "not a url" (truncated to maxLen)
 */
export function urlTail(url: string, maxLen: number = 22): string {
  if (!url) return '';
  let host = '';
  let firstSeg = '';
  try {
    // Match the auto-prepend behavior used elsewhere in Juno when the user
    // types a bare host. Without this, "api.example.com" doesn't parse as a URL.
    const full = url.startsWith('http') ? url : `https://${url}`;
    const u = new URL(full);
    host = u.host;
    const segs = u.pathname.split('/').filter(Boolean);
    firstSeg = segs.length > 0 ? `/${segs[0]}` : '';
  } catch {
    // Not a parseable URL — show raw input truncated.
    return url.length <= maxLen ? url : url.slice(0, maxLen - 1) + '…';
  }
  const out = `${host}${firstSeg}`;
  return out.length <= maxLen ? out : out.slice(0, maxLen - 1) + '…';
}

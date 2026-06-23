// Pure-function timestamp humanization for sidebar HistoryRow and SavedRow.
// Implements the UI-SPEC §Relative-time table verbatim. No I/O, no side effects.
//
// Breakpoints (D-02):
//   < 60s          -> "just now"
//   1-59 minutes   -> "{n}m ago"
//   1-23 hours     -> "{n}h ago"
//   1 day          -> "yesterday"
//   2-6 days       -> "{n}d ago"
//   7+ days        -> YYYY-MM-DD (absolute date)
//
// Negative diffs (clock skew, timestamps in the future) clamp to "just now".

/**
 * Humanize a unix-ms timestamp to a relative string per UI-SPEC.
 * @param unixMs absolute time in unix milliseconds
 * @param now    optional override for "now" (defaults to Date.now()); useful for testing
 */
export function relativeTime(unixMs: number, now: number = Date.now()): string {
  const diffMs = now - unixMs;
  if (diffMs < 0) return 'just now';
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return 'yesterday';
  if (diffDay < 7) return `${diffDay}d ago`;
  // 7+ days: absolute date YYYY-MM-DD (local time — matches user's mental model).
  const d = new Date(unixMs);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

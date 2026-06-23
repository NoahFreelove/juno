// MethodChip — small color-coded pill used by SavedRow + HistoryRow line 1.
// Color mapping per D-02 / UI-SPEC §MethodChip:
//
//   GET    -> bg-success
//   POST   -> bg-warn
//   PUT    -> bg-warn
//   PATCH  -> bg-warn opacity-70  (visually distinct from POST/PUT)
//   DELETE -> bg-danger
//   other  -> bg-bg-raised (neutral)
//
// Foreground uses an explicit hex pair for AA contrast in both themes;
// the chip backgrounds (success/warn/danger) are deeply saturated so the
// default text color (text-text-primary in light mode is brown, in dark mode
// is cream) doesn't always meet AA against them. The hex pair locks contrast.

export function MethodChip(props: { method: string }) {
  const cls = () => {
    switch (props.method.toUpperCase()) {
      case 'GET':    return 'bg-success';
      case 'POST':   return 'bg-warn';
      case 'PUT':    return 'bg-warn';
      case 'PATCH':  return 'bg-warn opacity-70';
      case 'DELETE': return 'bg-danger';
      default:       return 'bg-bg-raised text-text-muted';
    }
  };
  const isStandard = () =>
    ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(props.method.toUpperCase());
  return (
    <span
      class={`flex-shrink-0 h-4 px-1 rounded
              text-[11px] font-mono font-medium leading-4
              ${isStandard() ? 'text-[#1A0F06] dark:text-[#F0E6D8]' : ''}
              ${cls()}`}
    >
      {props.method.toUpperCase()}
    </span>
  );
}

export default MethodChip;

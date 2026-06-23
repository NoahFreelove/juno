import { Show, createEffect, For } from 'solid-js';
import ChevronRight from 'lucide-solid/icons/chevron-right';
import X from 'lucide-solid/icons/x';
import { useTab } from '../../store/tabContext';
import type { BodyType, ParamRow, MultipartRow, HeaderRow } from '../../store/tab';
import { JsonEditor } from '../../editors/JsonEditor';
import { RawEditor } from '../../editors/RawEditor';

/**
 * Body section: type dropdown + appropriate editor (D-08 through D-12, REQ-04–07).
 * Content-Type auto-set on type change (D-08). GET/DELETE shows hint (D-04).
 * Per-type bodies preserved on type switch within session (D-08).
 */
export function BodySection() {
  const { tab, setField } = useTab();
  const isOpen = () => tab().sections.body;
  const bodyType = () => tab().bodyType;

  // Auto-set Content-Type header when body type changes (D-08, D-17: user can override).
  createEffect(() => {
    const type = bodyType();
    const ctMap: Partial<Record<BodyType, string>> = {
      'json': 'application/json',
      'form-data': 'multipart/form-data',
      'url-encoded': 'application/x-www-form-urlencoded',
    };
    const ct = ctMap[type];
    if (!ct) return;
    setField('headers', (headers: HeaderRow[]) => {
      const existing = headers.findIndex(
        (h) => h.name.toLowerCase() === 'content-type'
      );
      if (existing >= 0) {
        // Already set — update in place only if it was set by a previous auto-set
        // (user may have manually changed it; we still update to match new type per D-17)
        const updated = [...headers];
        updated[existing] = { ...updated[existing], value: ct };
        return updated;
      }
      return [...headers, { name: 'Content-Type', value: ct }];
    });
  });

  // Auto-collapse body section when method is GET/DELETE (D-04).
  // Nothing prevents the user from re-expanding (per D-04 "nothing stops them").
  createEffect(() => {
    if (['GET', 'DELETE'].includes(tab().method)) {
      setField('sections', 'body', false);
    }
  });

  return (
    <div class="border-b border-border">
      {/* Section header with body type dropdown on the right */}
      <div class="flex items-center bg-bg-elevated border-b border-border">
        <button
          class="flex-1 flex items-center gap-2 px-3 py-2 cursor-pointer select-none
                 hover:bg-bg-raised
                 focus:outline-none focus:ring-1 focus:ring-accent focus:ring-inset"
          aria-expanded={isOpen()}
          onClick={() => setField('sections', 'body', (v: boolean) => !v)}
          onKeyDown={(e) => {
            if (e.isComposing || e.keyCode === 229) return;
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setField('sections', 'body', (v: boolean) => !v);
            }
          }}
        >
          <ChevronRight
            size={12} stroke-width={2}
            class="text-text-muted transition-transform duration-100"
            style={{ transform: isOpen() ? 'rotate(90deg)' : 'rotate(0deg)' }}
          />
          <span class="text-[13px] font-medium text-text-primary">Body</span>
        </button>
        {/* Body type dropdown (right side of section header) */}
        <select
          class="text-[13px] text-text-muted bg-transparent border-none outline-none
                 cursor-pointer hover:text-text-primary mr-3 py-2"
          value={bodyType()}
          onChange={(e) => setField('bodyType', e.currentTarget.value as BodyType)}
          onClick={(e) => e.stopPropagation()} // don't toggle section on dropdown click
        >
          <option value="none">None</option>
          <option value="json">JSON</option>
          <option value="form-data">form-data</option>
          <option value="url-encoded">URL-encoded</option>
          <option value="raw">raw</option>
        </select>
      </div>

      <Show when={isOpen()}>
        <div class="bg-bg-base">
          {/* GET/DELETE hint (D-04) */}
          <Show when={['GET', 'DELETE'].includes(tab().method) && bodyType() !== 'none'}>
            <p class="px-3 py-1 text-[13px] text-text-muted select-none italic">
              Body is typically ignored for {tab().method} requests.
            </p>
          </Show>

          {/* Body type editor */}
          <Show when={bodyType() === 'none'}>
            <p class="px-3 py-2 text-[13px] text-text-muted select-none italic">
              No body will be sent.
            </p>
          </Show>

          <Show when={bodyType() === 'json'}>
            <JsonEditor
              value={tab().bodies.json}
              onChange={(v) => setField('bodies', 'json', v)}
            />
          </Show>

          <Show when={bodyType() === 'raw'}>
            <RawEditor
              value={tab().bodies.raw}
              onChange={(v) => setField('bodies', 'raw', v)}
            />
          </Show>

          <Show when={bodyType() === 'url-encoded'}>
            <KeyValueTable
              rows={tab().bodies.urlEncoded}
              onUpdate={(rows) => setField('bodies', 'urlEncoded', rows)}
            />
          </Show>

          <Show when={bodyType() === 'form-data'}>
            <FormDataTable
              rows={tab().bodies.formData}
              onUpdate={(rows) => setField('bodies', 'formData', rows)}
            />
          </Show>
        </div>
      </Show>
    </div>
  );
}

function KeyValueTable(props: { rows: ParamRow[]; onUpdate: (rows: ParamRow[]) => void }) {
  // Keep a trailing empty row. Focus-preserving pattern: user types into the last row directly
  // and a new empty row is appended when that row becomes non-empty. (Bugfix #2)
  createEffect(() => {
    const r = props.rows;
    if (r.length === 0 || r[r.length - 1].key !== '' || r[r.length - 1].value !== '') {
      props.onUpdate([...r, { key: '', value: '' }]);
    }
  });
  const isTrailingEmpty = (i: number) => {
    const r = props.rows;
    return i === r.length - 1 && r[i].key === '' && r[i].value === '';
  };
  return (
    <div class="px-2 py-1">
      <For each={props.rows}>
        {(row, i) => (
          <div class="flex items-center gap-1 py-1 group">
            <input type="text" placeholder="key" value={row.key}
              class="flex-1 min-w-0 px-2 py-1 text-[13px] font-mono bg-transparent border border-border rounded focus:outline-none focus:border-accent placeholder:text-text-muted text-text-primary"
              onInput={(e) => {
                const updated = [...props.rows];
                updated[i()] = { ...updated[i()], key: e.currentTarget.value };
                props.onUpdate(updated);
              }} />
            <input type="text" placeholder="value" value={row.value}
              class="flex-1 min-w-0 px-2 py-1 text-[13px] font-mono bg-transparent border border-border rounded focus:outline-none focus:border-accent placeholder:text-text-muted text-text-primary"
              onInput={(e) => {
                const updated = [...props.rows];
                updated[i()] = { ...updated[i()], value: e.currentTarget.value };
                props.onUpdate(updated);
              }} />
            <Show when={!isTrailingEmpty(i())} fallback={<div class="w-6 h-6 flex-shrink-0" />}>
              <button aria-label="Remove row"
                class="flex-shrink-0 w-6 h-6 flex items-center justify-center text-text-muted hover:text-danger rounded opacity-0 group-hover:opacity-100 focus-within:opacity-100 focus:outline-none focus:ring-1 focus:ring-accent"
                onClick={() => props.onUpdate(props.rows.filter((_, idx) => idx !== i()))}>
                <X size={12} stroke-width={2} />
              </button>
            </Show>
          </div>
        )}
      </For>
    </div>
  );
}

function FormDataTable(props: { rows: MultipartRow[]; onUpdate: (rows: MultipartRow[]) => void }) {
  // Keep a trailing empty row (same focus-preserving pattern as KeyValueTable).
  createEffect(() => {
    const r = props.rows;
    if (r.length === 0 || r[r.length - 1].name !== '' || r[r.length - 1].value !== '') {
      props.onUpdate([...r, { name: '', valueType: 'text', value: '' }]);
    }
  });
  const isTrailingEmpty = (i: number) => {
    const r = props.rows;
    return i === r.length - 1 && r[i].name === '' && r[i].value === '';
  };
  return (
    <div class="px-2 py-1">
      <For each={props.rows}>
        {(row, i) => (
          <div class="flex items-center gap-1 py-1 group">
            <input type="text" placeholder="name" value={row.name}
              class="flex-1 min-w-0 px-2 py-1 text-[13px] font-mono bg-transparent border border-border rounded focus:outline-none focus:border-accent placeholder:text-text-muted text-text-primary"
              onInput={(e) => {
                const updated = [...props.rows];
                updated[i()] = { ...updated[i()], name: e.currentTarget.value };
                props.onUpdate(updated);
              }} />
            <select
              class="text-[11px] text-text-muted bg-transparent border-none outline-none mr-1 cursor-pointer"
              value={row.valueType}
              onChange={(e) => {
                const updated = [...props.rows];
                updated[i()] = { ...updated[i()], valueType: e.currentTarget.value as 'text' | 'file' };
                props.onUpdate(updated);
              }}>
              <option value="text">text</option>
              <option value="file">file</option>
            </select>
            <input type="text"
              placeholder={row.valueType === 'file' ? '/absolute/path/to/file' : 'value'}
              value={row.value}
              class="flex-1 min-w-0 px-2 py-1 text-[13px] font-mono bg-transparent border border-border rounded focus:outline-none focus:border-accent placeholder:text-text-muted text-text-primary"
              onInput={(e) => {
                const updated = [...props.rows];
                updated[i()] = { ...updated[i()], value: e.currentTarget.value };
                props.onUpdate(updated);
              }} />
            <Show when={!isTrailingEmpty(i())} fallback={<div class="w-6 h-6 flex-shrink-0" />}>
              <button aria-label="Remove row"
                class="flex-shrink-0 w-6 h-6 flex items-center justify-center text-text-muted hover:text-danger rounded opacity-0 group-hover:opacity-100 focus-within:opacity-100 focus:outline-none focus:ring-1 focus:ring-accent"
                onClick={() => props.onUpdate(props.rows.filter((_, idx) => idx !== i()))}>
                <X size={12} stroke-width={2} />
              </button>
            </Show>
          </div>
        )}
      </For>
    </div>
  );
}

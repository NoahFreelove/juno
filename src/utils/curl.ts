import type { RequestSpec, AuthSpec } from '../types';

/**
 * Generates a multi-line curl command from the current RequestSpec.
 * Uses backslash line continuations — one -H per header, body as -d '...' (D-26, RES-07).
 * Single-quote escape: replace ' with '\'' (canonical bash pattern).
 */
export function buildCurlCommand(spec: RequestSpec): string {
  const lines: string[] = [];

  const url = buildFinalUrl(spec.url, spec.query_params);
  lines.push(`curl -X ${spec.method} '${esc(url)}'`);

  // Merge user headers + auth-injected header for display (auth is injected by Rust at send
  // time, but for the curl export we reconstruct it in JS using btoa — display only).
  const allHeaders: [string, string][] = [...spec.headers, ...authHeaders(spec.auth)];
  for (const [name, value] of allHeaders) {
    lines.push(`  -H '${esc(name)}: ${esc(value)}'`);
  }

  // Body
  switch (spec.body.type) {
    case 'json':
      lines.push(`  -d '${esc(spec.body.text)}'`);
      break;
    case 'raw':
      if (spec.body.content_type) {
        lines.push(`  -H 'Content-Type: ${esc(spec.body.content_type)}'`);
      }
      lines.push(`  -d '${esc(spec.body.text)}'`);
      break;
    case 'url_encoded':
      for (const [k, v] of spec.body.fields) {
        lines.push(`  --data-urlencode '${esc(k)}=${esc(v)}'`);
      }
      break;
    case 'multipart':
      for (const field of spec.body.fields) {
        if (field.value.type === 'file') {
          lines.push(`  -F '${esc(field.name)}=@${esc(field.value.path)}'`);
        } else {
          lines.push(`  -F '${esc(field.name)}=${esc(field.value.text)}'`);
        }
      }
      break;
    case 'none':
    default:
      break;
  }

  if (spec.allow_insecure_tls) lines.push('  -k');

  return lines.join(' \\\n');
}

/** The canonical bash single-quote escape: ' → '\'' */
function esc(s: string): string {
  return s.replace(/'/g, "'\\''");
}

function buildFinalUrl(url: string, params: [string, string][]): string {
  const base = url.startsWith('http') ? url : `https://${url}`;
  try {
    const u = new URL(base);
    params.filter(([k]) => k).forEach(([k, v]) => u.searchParams.append(k, v));
    return u.toString();
  } catch {
    return url;
  }
}

/** Reconstruct auth header for curl export (display-only; actual encoding happens in Rust). */
function authHeaders(auth: AuthSpec): [string, string][] {
  switch (auth.type) {
    case 'bearer':
      return [['Authorization', `Bearer ${auth.token}`]];
    case 'basic': {
      const encoded = btoa(`${auth.username}:${auth.password}`);
      return [['Authorization', `Basic ${encoded}`]];
    }
    case 'api_key':
      return [[auth.header, auth.value]];
    case 'none':
    default:
      return [];
  }
}

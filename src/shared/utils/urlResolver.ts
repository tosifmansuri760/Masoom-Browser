import { SEARCH_ENGINES, TRACKING_PARAMS_TO_STRIP } from '../constants';
import type { BrowserSettings } from '../types';

export type ResolvedInputKind = 'internal' | 'url' | 'search' | 'blocked';

export interface UrlResolutionResult {
  url: string;
  kind: ResolvedInputKind;
  blockedReason?: string;
}

const BLOCKED_SCHEMES = ['javascript:', 'vbscript:', 'data:text/html'];

export function stripTrackingParameters(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return rawUrl;
    let changed = false;
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (TRACKING_PARAMS_TO_STRIP.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
        changed = true;
      }
    }
    return changed ? parsed.toString() : rawUrl;
  } catch {
    return rawUrl;
  }
}

export function isValidIpv4(host: string): boolean {
  const parts = host.split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => {
    if (!/^\d{1,3}$/.test(p)) return false;
    const n = Number(p);
    return n >= 0 && n <= 255;
  });
}

export function resolveUserInput(rawInput: string, settings: BrowserSettings): UrlResolutionResult {
  const input = rawInput.trim();
  if (!input) {
    return { url: 'masoom://newtab', kind: 'internal' };
  }

  const lower = input.toLowerCase();
  for (const dangerous of BLOCKED_SCHEMES) {
    if (lower.startsWith(dangerous)) {
      return {
        url: 'masoom://newtab',
        kind: 'blocked',
        blockedReason: `Blocked dangerous scheme: ${dangerous}`
      };
    }
  }

  if (lower.startsWith('masoom://') || lower === 'about:blank') {
    return { url: input, kind: 'internal' };
  }

  // Explicit http(s) or other non-blocked scheme
  const schemeMatch = input.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme !== 'http' && scheme !== 'https' && scheme !== 'file') {
      return {
        url: 'masoom://newtab',
        kind: 'blocked',
        blockedReason: `Unsupported scheme in address bar: ${scheme}:`
      };
    }
    const clean = settings.privacy.stripTrackingParams ? stripTrackingParameters(input) : input;
    return { url: clean, kind: 'url' };
  }

  // localhost with optional port/path/query
  if (/^localhost(:\d+)?(\/.*|\?.*)?$/i.test(input)) {
    return { url: `http://${input}`, kind: 'url' };
  }

  // IPv4 address with optional port/path
  const ipMatch = input.match(/^(\d{1,3}(?:\.\d{1,3}){3})(:\d+)?(\/.*|\?.*)?$/);
  if (ipMatch && isValidIpv4(ipMatch[1])) {
    return { url: `http://${input}`, kind: 'url' };
  }

  // Bare domain (HTTPS-first by default)
  if (!/\s/.test(input) && /^[^\s./]+\.[a-zA-Z]{2,}(:\d+)?(\/.*|\?.*)?$/.test(input)) {
    const scheme = settings.privacy.httpsFirst ? 'https' : 'http';
    const candidate = `${scheme}://${input}`;
    const clean = settings.privacy.stripTrackingParams ? stripTrackingParameters(candidate) : candidate;
    return { url: clean, kind: 'url' };
  }

  // Search query fallback
  if (settings.general.searchEngine === 'custom') {
    const selectedCustom = settings.general.customSearchEngines?.find(
      (e) => e.id === settings.general.customSearchEngineId
    );
    const tmpl = selectedCustom?.queryUrl || settings.general.customSearchUrl;
    if (tmpl) {
      const url = tmpl.includes('%s')
        ? tmpl.replace('%s', encodeURIComponent(input))
        : tmpl + encodeURIComponent(input);
      return { url, kind: 'search' };
    }
  }

  const engine = SEARCH_ENGINES[settings.general.searchEngine] || SEARCH_ENGINES.duckduckgo;
  return { url: engine.queryUrl + encodeURIComponent(input), kind: 'search' };
}

export function getSecurityState(url: string): 'internal' | 'secure' | 'insecure' {
  if (!url || url.startsWith('masoom://') || url === 'about:blank') return 'internal';
  if (url.startsWith('https://')) return 'secure';
  return 'insecure';
}

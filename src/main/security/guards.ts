import type { ZodSchema } from 'zod';
import type { ErrorPageInfo } from '../../shared/types';

export function validatePayload<T>(schema: ZodSchema<T>, payload: unknown): T {
  const result = schema.safeParse(payload);
  if (!result.success) {
    throw new Error(`Invalid IPC payload: ${result.error.issues.map((i) => i.message).join(', ')}`);
  }
  return result.data;
}

const ALLOWED_WEB_SCHEMES = new Set(['http:', 'https:', 'about:', 'masoom:']);
const EXTERNAL_PROTOCOLS = new Set(['mailto:', 'magnet:', 'tel:', 'sms:']);

export function isRemoteOrigin(url: string): boolean {
  return url.startsWith('http://') || url.startsWith('https://');
}

export function isSafeNavigationUrl(targetUrl: string, openerUrl = ''): boolean {
  if (!targetUrl) return false;
  if (targetUrl === 'about:blank' || targetUrl.startsWith('masoom://')) return true;

  try {
    const parsed = new URL(targetUrl);
    // Block unauthorized file:// access initiated from remote web origins
    if (parsed.protocol === 'file:') {
      return !isRemoteOrigin(openerUrl);
    }
    return ALLOWED_WEB_SCHEMES.has(parsed.protocol);
  } catch {
    return false;
  }
}

export function isExternalProtocol(targetUrl: string): boolean {
  try {
    const parsed = new URL(targetUrl);
    return EXTERNAL_PROTOCOLS.has(parsed.protocol);
  } catch {
    return false;
  }
}

export function classifyNetworkError(
  tabId: string,
  errorCode: number,
  errorDescription: string,
  url: string,
  isTorMode: boolean
): ErrorPageInfo {
  const desc = errorDescription || '';
  if (isTorMode && (errorCode === -130 || errorCode === -120 || desc.includes('PROXY'))) {
    return {
      tabId,
      errorCode,
      errorType: 'tor',
      description: 'Tor circuit is unavailable. Masoom blocked this request to prevent leaking your IP address.',
      url
    };
  }
  if (errorCode === -106 || desc.includes('INTERNET_DISCONNECTED')) {
    return {
      tabId,
      errorCode,
      errorType: 'offline',
      description: 'You appear to be offline. Check your network connection and try again.',
      url
    };
  }
  if (errorCode === -105 || desc.includes('NAME_NOT_RESOLVED')) {
    return {
      tabId,
      errorCode,
      errorType: 'dns',
      description: 'The server address could not be resolved (DNS lookup failed).',
      url
    };
  }
  if (errorCode === -300 || desc.includes('INVALID_URL')) {
    return {
      tabId,
      errorCode,
      errorType: 'invalid_url',
      description: 'The web address is not valid.',
      url
    };
  }
  if ((errorCode <= -200 && errorCode >= -219) || desc.includes('CERT')) {
    return {
      tabId,
      errorCode,
      errorType: 'ssl',
      description: 'The site security certificate could not be verified. Masoom will not auto-bypass SSL errors.',
      url
    };
  }
  if (errorCode === -118 || errorCode === -7 || desc.includes('TIMED_OUT')) {
    return {
      tabId,
      errorCode,
      errorType: 'timeout',
      description: 'The connection timed out while waiting for a response.',
      url
    };
  }
  if (errorCode === -130 || desc.includes('PROXY')) {
    return {
      tabId,
      errorCode,
      errorType: 'proxy',
      description: 'Unable to connect through the configured proxy server.',
      url
    };
  }
  return {
    tabId,
    errorCode,
    errorType: 'unknown',
    description: desc || 'The page could not be loaded.',
    url
  };
}

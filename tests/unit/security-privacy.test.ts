import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../src/shared/constants';
import { TabNavigateSchema } from '../../src/shared/schemas';
import {
  classifyNetworkError,
  isExternalProtocol,
  isSafeNavigationUrl,
  validatePayload
} from '../../src/main/security/guards';
import {
  RequestHardener,
  stripTrackingParams
} from '../../src/main/privacy/RequestHardener';
import { resolveUserInput } from '../../src/shared/utils/urlResolver';

describe('Security Guards & IPC Validation', () => {
  it('validates IPC payloads with Zod and rejects malformed inputs', () => {
    const valid = validatePayload(TabNavigateSchema, { windowId: 1, input: 'https://example.com' });
    expect(valid.windowId).toBe(1);

    expect(() => validatePayload(TabNavigateSchema, { windowId: -5, input: 'x' })).toThrow();
    expect(() => validatePayload(TabNavigateSchema, { windowId: 1 })).toThrow();
  });

  it('blocks unauthorized file:// access from remote origins', () => {
    expect(isSafeNavigationUrl('file:///etc/passwd', 'https://evil.example')).toBe(false);
    expect(isSafeNavigationUrl('file:///home/user/doc.pdf', 'masoom://browser')).toBe(true);
    expect(isSafeNavigationUrl('https://example.com', 'https://other.example')).toBe(true);
    expect(isSafeNavigationUrl('javascript:alert(1)', 'https://example.com')).toBe(false);
  });

  it('detects external protocol handoffs', () => {
    expect(isExternalProtocol('mailto:user@example.com')).toBe(true);
    expect(isExternalProtocol('magnet:?xt=urn:btih:123')).toBe(true);
    expect(isExternalProtocol('https://example.com')).toBe(false);
  });

  it('classifies Tor and SSL errors cleanly without raw stack traces', () => {
    const torErr = classifyNetworkError('tab-1', -130, 'ERR_PROXY_CONNECTION_FAILED', 'https://example.com', true);
    expect(torErr.errorType).toBe('tor');

    const sslErr = classifyNetworkError('tab-1', -202, 'ERR_CERT_AUTHORITY_INVALID', 'https://badssl.com', false);
    expect(sslErr.errorType).toBe('ssl');
  });
});

describe('Privacy URL & HTTPS-First Controls', () => {
  it('strips tracking parameters while preserving legitimate query params', () => {
    const cleaned = stripTrackingParams('https://example.com/post?id=42&utm_source=x&fbclid=abc&gclid=xyz');
    expect(cleaned).toBe('https://example.com/post?id=42');
  });

  it('upgrades HTTP to HTTPS when httpsFirst is enabled, exempting localhost and .onion', () => {
    const hardener = new RequestHardener();
    expect(hardener.hardenTopLevelRequest('http://example.com/test', DEFAULT_SETTINGS)?.redirectURL).toBe(
      'https://example.com/test'
    );
    expect(hardener.hardenTopLevelRequest('http://localhost:3000/app', DEFAULT_SETTINGS)).toBeNull();
    expect(
      hardener.hardenTopLevelRequest(
        'http://duckduckgogg42xjoc72x3sjasowoarfbgcmvfimaftt6twagswzczad.onion/',
        DEFAULT_SETTINGS
      )
    ).toBeNull();
  });

  it('resolves omnibox input into URLs or search queries', () => {
    expect(resolveUserInput('example.org', DEFAULT_SETTINGS).url).toBe('https://example.org');
    expect(resolveUserInput('privacy browser', DEFAULT_SETTINGS).url).toBe(
      'https://duckduckgo.com/?q=privacy%20browser'
    );
  });
});

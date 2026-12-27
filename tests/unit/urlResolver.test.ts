import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../src/shared/constants';
import { getSecurityState, resolveUserInput } from '../../src/shared/utils/urlResolver';

describe('urlResolver edge cases', () => {
  it('resolves empty input and masoom:// internal URLs', () => {
    expect(resolveUserInput('', DEFAULT_SETTINGS)).toEqual({ url: 'masoom://newtab', kind: 'internal' });
    expect(resolveUserInput('masoom://settings', DEFAULT_SETTINGS)).toEqual({
      url: 'masoom://settings',
      kind: 'internal'
    });
    expect(resolveUserInput('about:blank', DEFAULT_SETTINGS)).toEqual({ url: 'about:blank', kind: 'internal' });
  });

  it('resolves localhost and valid IPv4 addresses with HTTP', () => {
    expect(resolveUserInput('localhost:3000/api', DEFAULT_SETTINGS)).toEqual({
      url: 'http://localhost:3000/api',
      kind: 'url'
    });
    expect(resolveUserInput('192.168.1.1:8080/admin', DEFAULT_SETTINGS)).toEqual({
      url: 'http://192.168.1.1:8080/admin',
      kind: 'url'
    });
    // Invalid IPv4 octets fall back to search
    expect(resolveUserInput('999.999.1.1', DEFAULT_SETTINGS).kind).toBe('search');
  });

  it('defaults bare domains to HTTPS-first and strips tracking params', () => {
    expect(resolveUserInput('example.com/news?id=1&utm_source=x', DEFAULT_SETTINGS)).toEqual({
      url: 'https://example.com/news?id=1',
      kind: 'url'
    });

    const httpSettings = {
      ...DEFAULT_SETTINGS,
      privacy: { ...DEFAULT_SETTINGS.privacy, httpsFirst: false }
    };
    expect(resolveUserInput('example.com', httpSettings)).toEqual({
      url: 'http://example.com',
      kind: 'url'
    });
  });

  it('resolves search queries using configured engine', () => {
    expect(resolveUserInput('masoom privacy browser', DEFAULT_SETTINGS)).toEqual({
      url: 'https://duckduckgo.com/?q=masoom%20privacy%20browser',
      kind: 'search'
    });
  });

  it('blocks dangerous schemes typed into the address bar', () => {
    const js = resolveUserInput('javascript:alert(1)', DEFAULT_SETTINGS);
    expect(js.kind).toBe('blocked');
    expect(js.url).toBe('masoom://newtab');

    const vbs = resolveUserInput('vbscript:msgbox(1)', DEFAULT_SETTINGS);
    expect(vbs.kind).toBe('blocked');

    const dataHtml = resolveUserInput('data:text/html,<script>alert(1)</script>', DEFAULT_SETTINGS);
    expect(dataHtml.kind).toBe('blocked');
  });

  it('computes security state accurately', () => {
    expect(getSecurityState('masoom://newtab')).toBe('internal');
    expect(getSecurityState('https://example.com')).toBe('secure');
    expect(getSecurityState('http://example.com')).toBe('insecure');
  });
});

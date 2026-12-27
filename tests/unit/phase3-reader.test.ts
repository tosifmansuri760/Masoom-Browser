import { describe, expect, it } from 'vitest';
import { extractAndSanitizeArticle } from '../../src/main/reader/ReaderExtractor';

describe('ReaderExtractor & DOMPurify sanitization', () => {
  it('extracts readable article and strips script/event-handler XSS payloads', () => {
    const dirtyHtml = `
      <!doctype html>
      <html>
        <head><title>Privacy Engineering</title></head>
        <body>
          <article>
            <h1>Privacy Engineering in Modern Browsers</h1>
            <p>Modern browsers isolate untrusted web content in sandboxed processes and enforce strict content security policies across every navigation boundary to protect users from malicious scripts and cross-site leaks.</p>
            <p>Reader mode extracts clean typography while removing ads, trackers, and dangerous inline scripts before rendering.</p>
            <script>window.__xss = true;</script>
            <img src="x" onerror="alert(1)" />
          </article>
        </body>
      </html>
    `;

    const article = extractAndSanitizeArticle(dirtyHtml, 'https://example.com/article', 'Fallback');
    expect(article).not.toBeNull();
    expect(article?.title).toContain('Privacy Engineering');
    expect(article?.content).not.toContain('<script');
    expect(article?.content).not.toContain('onerror');
    expect(article?.content).toContain('sandboxed processes');
  });
});

import { Readability } from '@mozilla/readability';
import createDOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';
import type { ReaderArticle } from '../../shared/types';

export function extractAndSanitizeArticle(html: string, url: string, fallbackTitle = ''): ReaderArticle | null {
  try {
    const dom = new JSDOM(html, { url });
    const parsed = new Readability(dom.window.document).parse();
    if (!parsed || !parsed.content) return null;

    const purifyWindow = new JSDOM('').window;
    const DOMPurify = createDOMPurify(purifyWindow as unknown as Parameters<typeof createDOMPurify>[0]);
    const sanitizedHtml = DOMPurify.sanitize(parsed.content, {
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
      FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover']
    });

    return {
      title: parsed.title || fallbackTitle,
      byline: parsed.byline || '',
      siteName: parsed.siteName || '',
      content: sanitizedHtml,
      textContent: parsed.textContent || '',
      excerpt: parsed.excerpt || ''
    };
  } catch {
    return null;
  }
}

import type { WebContents } from 'electron';
import type { CosmeticRuleRecord } from '../../shared/types';
import type { MasoomDatabase } from '../database/db';
import type { AdBlockEngine } from './AdBlockEngine';

export class CosmeticInjector {
  constructor(
    private readonly database: MasoomDatabase,
    private readonly adBlockEngine: AdBlockEngine
  ) {}

  async injectForPage(wc: WebContents, pageUrl: string): Promise<void> {
    if (!pageUrl.startsWith('http://') && !pageUrl.startsWith('https://')) return;
    if (this.adBlockEngine.isSiteAllowlisted(pageUrl)) return;

    const engineCss = this.adBlockEngine.getCosmeticCssForUrl(pageUrl);
    let customCss = '';
    try {
      const host = new URL(pageUrl).hostname.toLowerCase();
      const customRules = this.database.getCosmeticRules(host);
      if (customRules.length > 0) {
        customCss = customRules.map((r) => `${r.selector} { display: none !important; }`).join('\n');
      }
    } catch {
      // ignore
    }

    const combined = [engineCss, customCss].filter(Boolean).join('\n');
    if (combined.trim()) {
      try {
        await wc.insertCSS(combined);
      } catch {
        // ignore if navigation changed
      }
    }
  }

  /**
   * Injects a completely isolated DOM element picker overlay into the webpage.
   * Exposes zero Electron or Node APIs; resolves with the generated CSS selector or null.
   */
  async pickElement(wc: WebContents): Promise<string | null> {
    const script = `
      new Promise((resolve) => {
        if (window.__masoomPickerActive) { resolve(null); return; }
        window.__masoomPickerActive = true;
        const overlay = document.createElement('div');
        overlay.setAttribute('data-masoom-picker', '1');
        overlay.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;border:2px solid #8b5cf6;background:rgba(139,92,246,0.18);border-radius:4px;transition:all 60ms ease;';
        document.documentElement.appendChild(overlay);
        let currentEl = null;

        function buildSelector(el) {
          if (el.id) return '#' + CSS.escape(el.id);
          const parts = [];
          let cur = el;
          while (cur && cur.nodeType === 1 && cur !== document.body && parts.length < 4) {
            let sel = cur.tagName.toLowerCase();
            if (cur.classList && cur.classList.length > 0) {
              sel += '.' + Array.from(cur.classList).slice(0, 2).map((c) => CSS.escape(c)).join('.');
            }
            parts.unshift(sel);
            cur = cur.parentElement;
          }
          return parts.join(' > ');
        }

        const onMove = (e) => {
          const el = document.elementFromPoint(e.clientX, e.clientY);
          if (!el || el === overlay || el === document.documentElement || el === document.body) return;
          currentEl = el;
          const r = el.getBoundingClientRect();
          overlay.style.top = r.top + 'px';
          overlay.style.left = r.left + 'px';
          overlay.style.width = r.width + 'px';
          overlay.style.height = r.height + 'px';
        };

        const cleanup = () => {
          window.__masoomPickerActive = false;
          document.removeEventListener('mousemove', onMove, true);
          document.removeEventListener('click', onClick, true);
          document.removeEventListener('keydown', onKey, true);
          overlay.remove();
        };

        const onClick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          const sel = currentEl ? buildSelector(currentEl) : null;
          if (currentEl && sel) {
            currentEl.style.setProperty('display', 'none', 'important');
          }
          cleanup();
          resolve(sel);
        };

        const onKey = (e) => {
          if (e.key === 'Escape') {
            cleanup();
            resolve(null);
          }
        };

        document.addEventListener('mousemove', onMove, true);
        document.addEventListener('click', onClick, true);
        document.addEventListener('keydown', onKey, true);
      })
    `;

    try {
      const result = (await wc.executeJavaScript(script, true)) as string | null;
      return typeof result === 'string' && result.trim() ? result.trim() : null;
    } catch {
      return null;
    }
  }

  addRule(hostname: string, selector: string): CosmeticRuleRecord[] {
    return this.database.addCosmeticRule(hostname, selector);
  }

  getRules(hostname?: string): CosmeticRuleRecord[] {
    return this.database.getCosmeticRules(hostname);
  }

  deleteRule(id: number): CosmeticRuleRecord[] {
    return this.database.deleteCosmeticRule(id);
  }
}

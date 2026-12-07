// The sweep's collector: one `evaluate` in the page that reads an element and every open shadow root under it, and returns the visible texts and the visible cards, with the tag of the custom element each sits in.
// Pattern: Humble Object (Meszaros, xUnit Test Patterns): it judges nothing, so everything it returns is a rule's to weigh (rules.ts, proven with literal data in Vitest) and the page is read the one way.
// A text is a non-empty trimmed text node whose parent passes `checkVisibility({checkOpacity, checkVisibilityCSS})`. It does not see an element clipped by `overflow: hidden` or one behind another pane,
// so it is handed one pane (`#pane-<tab>`) or the header, never the whole panel. A closed shadow root is not read: the panel has none.
// Must not: import a rule, decide that anything is garbage, or change the page.
import type {Locator} from '@playwright/test';
import type {Collected} from './rules';

/** Reads `pane` and everything under it, through every open shadow root. */
export function collect(pane: Locator): Promise<Collected> {
  return pane.evaluate((root): Collected => {
    const texts: Collected['texts'] = [];
    const cards: Collected['cards'] = [];
    const skipped = new Set(['STYLE', 'SCRIPT', 'TEMPLATE', 'NOSCRIPT']);
    const visible = (el: Element) => el.checkVisibility({checkOpacity: true, checkVisibilityCSS: true});
    // the tag of the nearest ancestor with a hyphen in it, crossing a shadow root through its host
    const customOf = (el: Element | null): string => {
      for (let e = el; e;) {
        if (e.tagName.includes('-')) return e.tagName.toLowerCase();
        const up: Element | null = e.parentElement;
        e = up ?? (e.getRootNode() instanceof ShadowRoot ? (e.getRootNode() as ShadowRoot).host : null);
      }
      return '(page)';
    };
    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = (node.textContent ?? '').trim();
        const parent = node.parentElement;
        if (text && parent && !skipped.has(parent.tagName) && visible(parent))
          texts.push({text, element: customOf(parent)});
        return;
      }
      if (node instanceof Element && skipped.has(node.tagName)) return;
      // the shadow tree first, then the light children a slot shows
      if (node instanceof Element && node.shadowRoot) for (const child of node.shadowRoot.childNodes) walk(child);
      for (const child of node.childNodes) walk(child);
    };
    walk(root);
    return {texts, cards};
  });
}

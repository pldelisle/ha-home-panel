// The sweep's collector: one `evaluate` in the page that reads an element and every open shadow root under it, and returns the visible texts and the visible cards, with the tag of the custom element each sits in.
// Pattern: Humble Object (Meszaros, xUnit Test Patterns): it judges nothing, so everything it returns is a rule's to weigh (rules.ts, proven with literal data in Vitest) and the page is read the one way.
// A text is a non-empty trimmed text node whose parent passes `checkVisibility({checkOpacity, checkVisibilityCSS})`. It does not see an element clipped by `overflow: hidden` or one behind another pane,
// so it is handed one pane (`#pane-<tab>`) or the header, never the whole panel. A closed shadow root is not read: the panel has none.
// A card is an element that is visible and has a tag ending in `-card` (the kit's `hp-hero-card`, `hp-row-card`, `hp-room-card` and `hp-chart-card`, the features' `hp-water-card` and `hp-sensor-card`), or carries the frame's `.card` class
// (src/shell/frame/base.css, glass.css: the box Home and the legacy panes still draw), or is an item of a page grid (`<hp-page-grid> > [role="listitem"]`, src/ui/page-grid.ts: v3's dashboards place a device tile, a group or a feature's card there,
// and the grid sets the role on each child). The three are the ways a box the household sees as "a card" is made; an element that is several of them is one card. A card holds text when any visible text node is inside it,
// and a drawing when a visible `svg`, `canvas`, `img`, `video` or `hp-chart` is, or a computed `background-image` that is an image (`url(` or `image-set(`) is on it or on a visible descendant. A gradient is not one: the glass recipe (`.hp-glass`, src/ui/styles/glass.css) draws a sheen on every box, empty or not, so `none` would make every glass card drawn.
// What a card holds is read through every open shadow root and through an element with `display: contents` (it has no box, so `checkVisibility` says no, but what it holds is seen).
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
    const drawn = new Set(['SVG', 'CANVAS', 'IMG', 'VIDEO', 'HP-CHART']);
    const isCard = (el: Element) =>
      el.tagName.toLowerCase().endsWith('-card') ||
      el.classList.contains('card') ||
      (el.getAttribute('role') === 'listitem' && el.parentElement?.tagName === 'HP-PAGE-GRID');
    // what a visible element holds, through its shadow tree and its light children
    const contents = (el: Element): {hasText: boolean; hasDrawing: boolean} => {
      const found = {hasText: false, hasDrawing: false};
      const look = (node: Node) => {
        if (found.hasText && found.hasDrawing) return;
        if (node.nodeType === Node.TEXT_NODE) {
          const parent = node.parentElement;
          if ((node.textContent ?? '').trim() && parent && !skipped.has(parent.tagName) && visible(parent))
            found.hasText = true;
          return;
        }
        if (!(node instanceof Element) || skipped.has(node.tagName)) return;
        // an element with `display: contents` has no box and is never "visible" to checkVisibility, yet what it holds is: so the walk goes through it, and each leaf is asked for itself
        if (
          visible(node) &&
          (drawn.has(node.tagName.toUpperCase()) || /url\(|image-set\(/.test(getComputedStyle(node).backgroundImage))
        )
          found.hasDrawing = true;
        if (node.shadowRoot) for (const child of node.shadowRoot.childNodes) look(child);
        for (const child of node.childNodes) look(child);
      };
      look(el);
      return found;
    };
    const walk = (node: Node) => {
      if (node instanceof Element && !skipped.has(node.tagName) && isCard(node) && visible(node)) {
        const box = node.getBoundingClientRect();
        cards.push({
          element: customOf(node),
          width: Math.round(box.width),
          height: Math.round(box.height),
          ...contents(node),
        });
      }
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

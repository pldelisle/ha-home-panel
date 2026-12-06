// TEMPORARY PROBE for #1001: removed before the pull request lands.
import {test, expect, tabletOnly} from './fixtures';
import {FULL_CFG} from './houses';

test.describe('order', () => {
  test.use({houseOpts: {cfg: FULL_CFG, design: 'material'}});
  test('the tab order over time', async ({house}) => {
    tabletOnly();
    const t0 = Date.now();
    await expect(house.root().locator('[data-unsettled]')).toHaveCount(0);
    const waited = Date.now() - t0;
    const log = await house.page.evaluate(
      () =>
        new Promise<string[]>(resolve => {
          const start = performance.now();
          const out: string[] = [];
          let last = '';
          const stops = (): string[] => {
            const list: string[] = [];
            const visit = (root: ParentNode) => {
              for (const el of root.querySelectorAll('*')) {
                if (el.shadowRoot) visit(el.shadowRoot);
                const e = el as HTMLElement;
                if (!e.matches('button, a[href], input, select, textarea, [tabindex]')) continue;
                if (e.getAttribute('tabindex') === '-1' || (e as HTMLButtonElement).disabled) continue;
                if (!e.checkVisibility({checkVisibilityCSS: true})) continue;
                const host = (e.getRootNode() as ShadowRoot).host;
                list.push(
                  `${host ? host.tagName.toLowerCase() : ''}>${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}.${typeof e.className === 'string' ? e.className.split(' ').join('.') : ''}`,
                );
              }
            };
            const hp = document.querySelector('home-panel');
            if (hp?.shadowRoot) visit(hp.shadowRoot);
            return list;
          };
          let prev: string[] = [];
          const tick = () => {
            const now = stops();
            const sig = now.join('|');
            if (sig !== last) {
              const added = now.filter(s => !prev.includes(s)).length;
              const removed = prev.filter(s => !now.includes(s)).length;
              const rail = now.filter(s => s.includes('rtab')).length;
              out.push(
                `@${Math.round(performance.now() - start)}ms stops=${now.length} rail=${rail} +${added} -${removed} first-non-rail=${now.find(s => !s.includes('rtab') && !s.includes('icon') && !s.includes('chip')) ?? ''}`,
              );
              last = sig;
              prev = now;
            }
            if (performance.now() - start > 3000) resolve(out);
            else setTimeout(tick, 5);
          };
          tick();
        }),
    );
    console.log(`PROBE order waited=${waited}ms: ${log.join(' ;; ')}`);
    expect(1).toBe(1);
  });
});

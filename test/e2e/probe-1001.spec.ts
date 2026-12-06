// TEMPORARY PROBE for #1001: removed before the pull request lands.
import {test, expect, tabletOnly} from './fixtures';
import {FULL_CFG} from './houses';

for (const design of ['material', 'apple'] as const) {
  test.describe(`rail ${design}`, () => {
    test.use({houseOpts: {cfg: FULL_CFG, design}});
    test('timeline', async ({house}) => {
      tabletOnly();
      const log = await house.page.evaluate(
        () =>
          new Promise<string[]>(resolve => {
            const t0 = performance.now();
            const seen = new Map<string, number>();
            const deep = (root: ParentNode, sel: string): boolean => {
              if (root.querySelector(sel)) return true;
              for (const el of root.querySelectorAll('*')) if (el.shadowRoot && deep(el.shadowRoot, sel)) return true;
              return false;
            };
            const things: Record<string, string> = {
              rail: '#rail .rtab',
              hroom: 'button.hroom',
              glanceTile: 'hp-glance-tile',
              glanceTap: 'hp-glance-tile',
              stackCard: 'hp-stack-card .scgo, hp-stack-card button.sc, hp-stack-card .sc',
              hsen: 'hp-security-card button.hsen',
            };
            const tick = () => {
              const hp = document.querySelector('home-panel')!;
              const root = hp.shadowRoot;
              for (const [name, sel] of Object.entries(things)) {
                if (seen.has(name)) continue;
                let hit = root ? deep(root, sel) : false;
                if (name === 'glanceTap' && root)
                  hit = [...root.querySelectorAll('hp-glance-tile')].some(
                    g => g.shadowRoot && deep(g.shadowRoot, 'button.tap'),
                  );
                if (name === 'stackCard' && root)
                  hit = [...root.querySelectorAll('hp-smart-stack')].some(
                    g => g.shadowRoot && deep(g.shadowRoot, 'button.scgo, button.sc, .sc'),
                  );
                if (hit) seen.set(name, Math.round(performance.now() - t0));
              }
              const out = [
                `fonts=${document.fonts.status}`,
                `ready=${document.readyState}`,
                ...[...seen].map(([k, v]) => `${k}@${v}ms`),
              ];
              if (seen.size === Object.keys(things).length || performance.now() - t0 > 6000) resolve(out);
              else setTimeout(tick, 10);
            };
            tick();
          }),
      );
      console.log(`PROBE ${design} timeline: ${log.join(' ')}`);
      expect(1).toBe(1);
    });
  });
}

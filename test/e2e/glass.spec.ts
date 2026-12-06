// The glass recipe of the content layer (src/ui/styles/glass.css, ADR 0042, spec 30's ticket A2) on the kit's test page, test/e2e/glass.html: a tinted
// surface inside a tinted surface does not take the outer one's tone, a surface inside a surface does not blur again (in one root and across roots),
// Reduce Transparency and More Contrast give solid surfaces, glass off and Material draw the solid card, and axe finds nothing in light or dark.
// It reads computed styles and no pixel: the recipe's baselines are the visual project's, recorded in the container.
import AxeBuilder from '@axe-core/playwright';
import type {Page} from '@playwright/test';
import {test, expect, chromiumOnly} from './fixtures';

const FILTER = 'blur(28px) saturate(1.8)';

test.beforeEach(async ({page}) => {
  await page.goto('/glass.html');
  await expect(page.locator('#cross')).toHaveAttribute('data-ready', '1');
});

const style = (page: Page, selector: string, property: string, inShadow = false) =>
  page.evaluate(
    ([selector, property, inShadow]) => {
      const el = inShadow
        ? document.querySelector('#cross')!.shadowRoot!.querySelector(selector)!
        : document.querySelector(selector)!;
      return getComputedStyle(el).getPropertyValue(property).trim();
    },
    [selector, property, inShadow] as const,
  );

const filter = async (page: Page, selector: string, inShadow = false) =>
  (await style(page, selector, 'backdrop-filter', inShadow)) || 'none';

test.describe('the knobs do not inherit', () => {
  test('the knobs are registered with the document, none inherited', async ({page}) => {
    const defined = await page.evaluate(() => {
      const probe = document.createElement('i');
      document.body.append(probe);
      const names = ['--hp-tone', '--hp-wash', '--hp-rim', '--hp-lift'];
      // a registered property that does not inherit reads its resting value on an element nobody tuned
      probe.style.setProperty('--hp-wash', '40%');
      const child = document.createElement('b');
      probe.append(child);
      const inherited = getComputedStyle(child).getPropertyValue('--hp-wash').trim();
      probe.remove();
      return {names, inherited};
    });
    expect(defined.inherited).toBe('0%');
  });

  test('an inner surface does not take the outer one’s tone, its mirror and its wash', async ({page}) => {
    const outer = await style(page, '#outer', '--hp-tone');
    const inner = await style(page, '#inner', '--hp-tone');
    const plain = await style(page, '#inner-plain', '--hp-tone');
    expect(outer).not.toBe(inner);
    expect(plain).toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/);
    expect(await style(page, '#outer', '--hp-wash')).toBe('100%');
    expect(await style(page, '#inner-plain', '--hp-wash')).toBe('0%');
    // the mirror inherits, and each surface sets its own: the bar of the inner at rest is clear, the bar of the outer is amber
    const bar = (id: string) => style(page, id, 'background-color');
    expect(await bar('#outer-mirror')).toBe(outer);
    expect(await bar('#inner-mirror')).toBe(inner);
    expect(await bar('#inner-plain-mirror')).toBe(plain);
  });

  test('an inner surface at rest shows no wash, a tinted one shows its own', async ({page}) => {
    const image = (id: string) => style(page, id, 'background-image');
    expect(await image('#outer')).toContain('linear-gradient');
    expect(await image('#inner')).not.toBe(await image('#outer'));
    // at rest the two stops of the wash are both clear: the same gradient on any surface at rest, whatever sits around it
    expect(await image('#inner-plain')).toBe(await image('#alone'));
  });

  test('a surface inside an element’s own root does not take the outer tone either', async ({page}) => {
    expect(await style(page, '#cross-inner', '--hp-tone', true)).toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/);
  });
});

test.describe('one blur per stack', () => {
  test('a card blurs, a surface inside it does not, and a surface alone does', async ({page}) => {
    expect(await filter(page, '#outer')).toBe(FILTER);
    expect(await filter(page, '#alone')).toBe(FILTER);
    expect(await filter(page, '#inner')).toBe('none');
    expect(await filter(page, '#inner-plain')).toBe('none');
  });

  test('a surface in an element’s own root, inside a card of the page, does not blur again', async ({page}) => {
    expect(await filter(page, '#cross-inner', true)).toBe('none');
  });

  test('the same element on the page by itself does blur (the check above is not vacuous)', async ({page}) => {
    await page.evaluate(() => document.querySelector('#alone')!.append(document.createElement('glass-host')));
    await expect(page.locator('#alone glass-host')).toHaveAttribute('data-ready', '1');
    const alone = await page.evaluate(() => {
      const inner = document.querySelector('#alone glass-host')!.shadowRoot!.querySelector('.hp-glass')!;
      return getComputedStyle(inner).getPropertyValue('backdrop-filter');
    });
    // the page's `#alone` card is itself glass, so the element inside it sits in a stack: it must not blur either
    expect(alone).toBe('none');
    await page.evaluate(() => {
      document.querySelector('#light')!.append(document.createElement('glass-host'));
    });
    await expect(page.locator('#light > glass-host')).toHaveAttribute('data-ready', '1');
    const free = await page.evaluate(() => {
      const inner = document.querySelector('#light > glass-host')!.shadowRoot!.querySelector('.hp-glass')!;
      return getComputedStyle(inner).getPropertyValue('backdrop-filter');
    });
    expect(free).toBe(FILTER);
  });

  test('a well never blurs', async ({page}) => {
    expect(await filter(page, '#well')).toBe('none');
  });
});

test.describe('where the glass does not apply', () => {
  test('glass off draws the solid card with the wash over it: no blur', async ({page}) => {
    expect(await filter(page, '#outer-off')).toBe('none');
    expect(await style(page, '#outer-off', 'background-image')).toContain('linear-gradient'); // the tone's wash
    expect(await style(page, '#outer-off', 'background-color')).not.toMatch(/rgba\(/); // opaque
  });

  test('Material draws the solid card: no blur, no wash', async ({page}) => {
    expect(await filter(page, '#outer-material')).toBe('none');
    expect(await style(page, '#outer-material', 'background-image')).toBe('none');
    expect(await style(page, '#outer-material', 'background-color')).not.toMatch(/rgba\(/);
  });
});

test.describe('solid surfaces', () => {
  test('Reduce Transparency: the card is opaque and does not blur', async ({page}) => {
    // Playwright's emulateMedia has no reducedTransparency: ask Chromium directly (as live-pill.spec.ts does)
    chromiumOnly('Playwright has no reduced transparency in any engine, so the test asks Chromium through CDP');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-transparency', value: 'reduce'}]});
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-transparency: reduce)').matches)).toBe(true);
    for (const id of ['#outer', '#alone', '#inner']) {
      expect(await filter(page, id), id).toBe('none');
      expect(await style(page, id, 'background-color'), id).toMatch(/^rgb\(/);
    }
    expect(await style(page, '#well', 'background-color')).toMatch(/^rgb\(/);
  });

  test('More Contrast: the card is opaque, does not blur and has a visible edge', async ({page}) => {
    await page.emulateMedia({contrast: 'more'});
    for (const id of ['#outer', '#alone', '#inner']) {
      expect(await filter(page, id), id).toBe('none');
      expect(await style(page, id, 'background-color'), id).toMatch(/^rgb\(/);
    }
    expect(await style(page, '#alone', 'box-shadow')).toMatch(/\/ 0\.4\) 0px 0px 0px 1px inset/);
  });
});

test.describe('Paper, the third Surface (spec 41, D6)', () => {
  test('is an opaque warm card: no blur, no rim light, a flat tint and a two-layer shadow', async ({page}) => {
    expect(await filter(page, '#outer-paper')).toBe('none');
    expect(await style(page, '#outer-paper', 'background-color')).toBe('rgb(255, 252, 247)');
    // the tone is one flat colour: the gradient's two stops are the same
    const image = await style(page, '#outer-paper', 'background-image');
    const stops = image.match(/(?:color\(srgb [^)]*\)|rgba?\([^)]*\))/g) ?? [];
    expect(stops).toHaveLength(2);
    expect(stops[0]).toBe(stops[1]);
    const shadow = await style(page, '#outer-paper', 'box-shadow');
    expect(shadow.split(/,(?![^(]*\))/)).toHaveLength(3); // the ring (none at rest), the tight shadow and the wide one
    expect(shadow).not.toContain('rgba(255, 255, 255, 0.95)'); // no rim light
    expect(await style(page, '#well-paper', 'background-color')).toBe('rgb(244, 239, 231)');
  });

  test('under More Contrast it has a 1 px edge in the text colour', async ({page}) => {
    await page.emulateMedia({contrast: 'more'});
    expect(await style(page, '#outer-paper', 'background-color')).toBe('rgb(255, 252, 247)');
    expect(await style(page, '#outer-paper', 'box-shadow')).toMatch(/\/ 0\.4\) 0px 0px 0px 1px inset/);
  });
});

test.describe('light and dark', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`axe finds nothing serious or critical in ${theme}`, async ({page}) => {
      const {violations} = await new AxeBuilder({page}).include(`#${theme}`).analyze();
      expect(
        violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${v.id}: ${v.help}`),
      ).toEqual([]);
    });
  }

  test('the dark card is dark glass and the text is light', async ({page}) => {
    expect(await style(page, '#outer-dark', '--glass-fill')).toBe('rgba(28, 30, 40, 0.42)');
    expect(await style(page, '#outer-dark', 'color')).toBe('rgb(245, 242, 236)');
  });
});

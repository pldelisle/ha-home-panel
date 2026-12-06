// TEMPORARY probe for #996 (to be deleted): what does the browser answer at the picker's box, and does a real tap work?
import type {Locator, Page} from '@playwright/test';
import {test, expect, type House} from './fixtures';
import {LINK_CFG} from './houses';

const PROBE = (el: Element) => {
  const pv = (n: Element | null): string =>
    n
      ? n.localName +
        (n.id ? `#${n.id}` : '') +
        (typeof n.className === 'string' && n.className ? `.${n.className.trim().split(/\s+/).join('.')}` : '')
      : 'null';
  const r = el.getBoundingClientRect();
  const x = r.x + r.width / 2;
  const y = r.y + r.height / 2;
  const roots: (Document | ShadowRoot)[] = [];
  let p: Element | null = el;
  while (p) {
    const root = p.getRootNode() as Document | ShadowRoot;
    roots.push(root);
    if (root.nodeType === 9) break;
    p = (root as ShadowRoot).host;
  }
  const levels = [];
  for (let i = roots.length - 1; i >= 0; i--) {
    const root = roots[i]!;
    levels.push({
      scope: root.nodeType === 9 ? 'document' : `shadow of ${pv((root as ShadowRoot).host)}`,
      elementsFromPoint: root.elementsFromPoint(x, y).slice(0, 8).map(pv),
      elementFromPoint: pv(root.elementFromPoint(x, y)),
    });
  }
  // Playwright's own hit-target check (injectedScript.expectHitTarget, 1.63), run here on the same roots
  const parentOrHost = (n: Element): Element | null =>
    n.parentElement ?? (n.parentNode as ShadowRoot | null)?.host ?? null;
  let hitElement: Element | undefined;
  for (let index = roots.length - 1; index >= 0; index--) {
    const root = roots[index]!;
    const elements = root.elementsFromPoint(x, y);
    const single = root.elementFromPoint(x, y);
    if (
      single &&
      elements[0] &&
      parentOrHost(single) === elements[0] &&
      getComputedStyle(single).display === 'contents'
    )
      elements.unshift(single);
    if (elements[0] && elements[0].shadowRoot === root && elements[1] === single) elements.shift();
    const inner = elements[0];
    if (!inner) break;
    hitElement = inner;
    if (index && inner !== (roots[index - 1] as ShadowRoot).host) break;
  }
  const hitParents: Element[] = [];
  while (hitElement && hitElement !== el) {
    hitParents.push(hitElement);
    hitElement = (hitElement.assignedSlot as Element | null) ?? parentOrHost(hitElement) ?? undefined;
  }
  const playwrightVerdict = hitElement === el ? 'done' : `intercepted by ${pv(hitParents[0] ?? null)}`;
  return {
    playwrightVerdict,
    point: [Math.round(x), Math.round(y)],
    viewport: [innerWidth, innerHeight],
    rect: [r.x, r.y, r.width, r.height].map(Math.round),
    levels,
  };
};

async function probe(name: string, target: Locator, page: Page, mouse = true): Promise<void> {
  const out: Record<string, unknown> = {name};
  await target.scrollIntoViewIfNeeded({timeout: 3000}).catch(() => undefined);
  try {
    out.probe = await target.evaluate(PROBE);
  } catch (e) {
    out.probeError = String(e).slice(0, 200);
  }
  try {
    await target.click({timeout: 4000});
    out.playwrightClick = 'ok';
  } catch (e) {
    out.playwrightClick = String(e)
      .split('\n')
      .filter(l => /intercepts|Timeout|Error/.test(l))
      .slice(0, 3)
      .join(' | ');
  }
  // a real tap at the centre, with the page's own hit test (what a finger does)
  const box = mouse ? await target.boundingBox({timeout: 3000}).catch(() => null) : null;
  if (box) {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    out.afterMouseClick = await target.evaluate(el => ({
      focused: (el.getRootNode() as Document | ShadowRoot).activeElement === el,
      expanded: el.getAttribute('aria-expanded'),
    }));
  }
  console.log(`DIAG996 ${page.viewportSize()?.width}x${page.viewportSize()?.height} ${JSON.stringify(out)}`);
}

test('diag: the kit', async ({house}: {house: House}) => {
  const url = new URL(house.page.url());
  url.searchParams.set('house', 'bare');
  url.searchParams.set('kit', 'form');
  await house.page.goto(url.pathname + url.search);
  const kit = house.root().locator('#kit');
  await expect(kit.locator('hp-config-form')).toHaveCount(4);
  await probe(
    'picker Clear button',
    kit.locator('#picker-open').getByRole('button', {name: 'Clear'}),
    house.page,
    false,
  );
  await probe('picker combobox', kit.locator('#picker').getByRole('combobox'), house.page);
  await probe('plain text box (Name)', kit.locator('#form-empty').getByRole('textbox', {name: 'Name'}), house.page);
  await probe(
    'number box (Idle time)',
    kit.locator('#form-empty').getByRole('spinbutton', {name: 'Idle time'}),
    house.page,
  );
});

const VARIANTS: Record<string, string> = {
  baseline: '',
  'popup removed': "s.querySelector('.popup').remove()",
  'sr span removed': "s.querySelector('.sr').remove()",
  'label removed': "s.querySelector('label').remove()",
  'combo position static': "s.querySelector('.combo').style.position='static'",
  'input aria attributes removed':
    "const b=s.querySelector('#box'); for (const a of [...b.attributes]) if (a.name.startsWith('aria-')||a.name==='role') b.removeAttribute(a.name)",
  'input styles reset (no min-height, no padding, no border)':
    "const b=s.querySelector('#box'); b.style.cssText='min-height:0;padding:0;border:1px solid;width:100%'",
  'input autocomplete/spellcheck/autocapitalize removed':
    "const b=s.querySelector('#box'); for (const a of ['autocomplete','spellcheck','autocapitalize']) b.removeAttribute(a)",
  'input appearance none': "s.querySelector('#box').style.cssText='-webkit-appearance:none;appearance:none'",
  'input border-radius 0': "s.querySelector('#box').style.borderRadius='0'",
  'no adopted style sheets at all': 's.adoptedStyleSheets=[]',
  'only the first adopted sheet': 's.adoptedStyleSheets=[s.adoptedStyleSheets[0]]',
  'only the last adopted sheet': 's.adoptedStyleSheets=[s.adoptedStyleSheets[s.adoptedStyleSheets.length-1]]',
  'a plain input added in the picker root':
    "const i=document.createElement('input'); i.id='plain'; s.querySelector('.field').append(i)",
};

for (const [name, code] of Object.entries(VARIANTS)) {
  test(`diag: variant ${name}`, async ({house}: {house: House}) => {
    const url = new URL(house.page.url());
    url.searchParams.set('house', 'bare');
    url.searchParams.set('kit', 'form');
    await house.page.goto(url.pathname + url.search);
    const kit = house.root().locator('#kit');
    await expect(kit.locator('hp-config-form')).toHaveCount(4);
    await house.page.evaluate((c: string) => {
      const s = document.querySelector('home-panel')!.shadowRoot!.querySelector('#picker')!.shadowRoot!;
      new Function('s', c)(s);
    }, code);
    const target = kit.locator('#picker').locator(name.startsWith('a plain') ? '#plain' : '#box');
    let result = 'ok';
    await target.scrollIntoViewIfNeeded({timeout: 3000}).catch(() => undefined);
    await target.click({timeout: 3000}).catch((e: Error) => {
      result =
        String(e)
          .split('\n')
          .filter(l => /intercepts/.test(l))
          .slice(0, 1)
          .join('') || 'failed';
    });
    console.log(`DIAG996V ${house.page.viewportSize()?.width} ${name}: ${result}`);
  });
}

test.describe('diag: Lights', () => {
  test.use({houseOpts: {cfg: {}, sysdata: {home_panel_config: {version: 1, config: LINK_CFG}}}});
  test('diag: Lights in House settings', async ({house}: {house: House}) => {
    const settings = house.root().locator('hp-house-settings');
    await house.root().locator('#gear').click();
    await house.root().locator('#setpop [data-house-settings]').click();
    await expect(settings.locator('hp-sheet .sheet')).toBeVisible();
    const select = settings.locator('select.secselect');
    if (await select.isVisible()) await select.selectOption('lights');
    else await settings.locator('.sec[data-section="lights"]').click();
    const al = settings.locator('hp-adaptive-lighting-field');
    await al.getByRole('button', {name: 'Add an area'}).click();
    await al.getByRole('combobox', {name: 'Area'}).selectOption('office');
    await probe('Lights picker combobox', al.locator('hp-entity-picker').getByRole('combobox'), house.page);
    await probe('Lights Remove button', al.getByRole('button', {name: /Remove/}), house.page, false);
  });
});

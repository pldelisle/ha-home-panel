// 44 pt hit areas (HIG, Buttons; #1020, audit 2026-12-06 new finding 4): on every shown tab and in the main sheets and popups, on the
// tablet and the phone, no control has a hit area under 44 in either direction. A control's hit area is its box, or an absolutely
// positioned `::before` / `::after` that reaches past it (the way the timeline dots, the switch and the kit's buttons take a touch).
// A control that stays under 44 by design is in ALLOWED, each with its reason. Spec: docs/design.md, "Hit areas".
import {test, expect, eachShownTab, isPhone, type House} from './fixtures';
import {FULL_CFG, PHONE_TABS} from './houses';
import {openOfficeSheet} from './lights';
import {openSettings, popup} from './settings-controls';

const MIN = 44;

/**
 * The reviewed allow-list: a control that stays under 44 by design. `match` is a selector tested with `matches` on the control
 * (in its own shadow root), `reason` says why it is no problem. Keep it short; a new entry needs a reviewer.
 */
const ALLOWED: {match: string; reason: string}[] = [
  // none: the scan finds every control at 44 or more, once the kit's `::after` is in (button.css, seg.css). An entry needs a selector and a reason.
];

type Small = {control: string; box: string; hit: string};

/** the controls under 44 in either direction, in every shadow root of the open panel, as lines a report reads */
const tooSmall = (house: House): Promise<Small[]> =>
  house.page.evaluate(
    ({min, allowed}) => {
      const CONTROLS =
        'button, a[href], [role=button], [role=switch], [role=tab], [role=slider], [role=radio], [role=checkbox]';
      const found: Small[] = [];
      const px = (v: string) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : 0);
      const describe = (e: Element) => {
        const parts: string[] = [];
        for (
          let n: Element | null = e;
          n && parts.length < 3;
          n = n.parentElement ?? (n.getRootNode() as ShadowRoot).host ?? null
        )
          parts.unshift(
            n.localName +
              (n.className && typeof n.className === 'string' ? `.${n.className.trim().split(/\s+/).join('.')}` : '') +
              (n.getAttribute('role') ? `[role=${n.getAttribute('role')}]` : ''),
          );
        return parts.join(' > ');
      };
      const walk = (root: Document | ShadowRoot) => {
        for (const e of root.querySelectorAll('*')) {
          if (e.shadowRoot) walk(e.shadowRoot);
          if (!e.matches(CONTROLS)) continue;
          if (!(e as HTMLElement).checkVisibility({visibilityProperty: true, opacityProperty: false})) continue;
          const r = e.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          let w = r.width;
          let h = r.height;
          for (const pseudo of ['::before', '::after'] as const) {
            const s = getComputedStyle(e, pseudo);
            if (s.content === 'none' || s.content === 'normal' || s.position !== 'absolute' || s.display === 'none')
              continue;
            w = Math.max(w, px(s.width));
            h = Math.max(h, px(s.height));
          }
          // a slider's knob is moved by the rail around it (`.sl-rail`, whose ::before is 44 tall): the rail's hit area is the knob's
          // (test/e2e/media.spec.ts probes it with elementFromPoint)
          const rail = e.matches('[role=slider]') ? e.closest('.sl-rail') : null;
          if (rail) {
            const rr = rail.getBoundingClientRect();
            const s = getComputedStyle(rail, '::before');
            w = Math.max(w, rr.width);
            h = Math.max(h, rr.height, s.content === 'none' ? 0 : px(s.height));
          }
          if (w >= min - 0.5 && h >= min - 0.5) continue;
          if (allowed.some(a => e.matches(a))) continue;
          found.push({
            control: describe(e),
            box: `${Math.round(r.width)}x${Math.round(r.height)}`,
            hit: `${Math.round(w)}x${Math.round(h)}`,
          });
        }
      };
      walk(document);
      return found;
    },
    {min: MIN, allowed: ALLOWED.map(a => a.match)},
  );

const expectNoneSmall = async (house: House, where: string) => {
  const small = await tooSmall(house);
  // soft: one run lists every state's findings
  expect
    .soft(
      [...new Set(small.map(s => `${s.control} box ${s.box}, hit ${s.hit}`))],
      `controls under ${MIN} in a direction, on ${where}`,
    )
    .toEqual([]);
};

test.describe('hit areas', () => {
  test.use({houseOpts: {cfg: FULL_CFG}});

  test('every shown tab has no control under 44 pt', async ({house}) => {
    test.slow();
    await eachShownTab(house, tab => expectNoneSmall(house, `the ${tab} tab`));
    if (!isPhone(house)) return;
    await house.root().locator('#moretab').click();
    const held = await house
      .root()
      .locator('#morelist hp-stat-tile')
      .evaluateAll(l => l.map(e => e.getAttribute('key')!));
    await house.page.keyboard.press('Escape');
    for (const tab of held) {
      if (!PHONE_TABS.includes(tab)) {
        await house.root().locator('#moretab').click();
        await house.root().locator(`#morelist hp-stat-tile[key="${tab}"] button`).click();
        await expect(house.root().locator(`#pane-${tab}`)).toBeVisible();
      } else await house.tab(tab);
      await expectNoneSmall(house, `the ${tab} tab (from More)`);
    }
  });

  test('the light sheet, the settings popup and the sheets of the shell have no control under 44 pt', async ({
    house,
  }) => {
    await openOfficeSheet(house);
    await expectNoneSmall(house, 'the light sheet');
    await house.page.keyboard.press('Escape');
    await openSettings(house);
    await expect(popup(house)).toBeVisible();
    await expectNoneSmall(house, 'the settings popup');
    await house.page.keyboard.press('Escape');
    await house.tab('home');
    await house.root().locator('#gear').click();
    await house.root().locator('#setpop [data-house-settings]').click();
    await expect(house.root().locator('hp-house-settings .sec[data-section="people"]')).toBeVisible();
    await expectNoneSmall(house, 'House settings, the list');
    await house.root().locator('hp-house-settings .sec[data-section="people"]').click();
    await expect(house.root().locator('hp-house-settings hp-people-field')).toBeVisible();
    await expectNoneSmall(house, 'House settings');
    await house.page.keyboard.press('Escape');
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await house.root().locator('.editadd').click();
    await expect(house.root().locator('hp-library-sheet .sheet')).toBeVisible();
    await expectNoneSmall(house, 'the library');
    await house.page.keyboard.press('Escape');
    await house.root().locator('#moretab').click();
    await expectNoneSmall(house, 'the More page');
  });
});

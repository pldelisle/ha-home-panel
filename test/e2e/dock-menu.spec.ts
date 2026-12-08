// <hp-dock-menu> (spec 50, ticket 3, ADR 0071): the small menu a dock button opens, mounted here by itself and anchored to the Lights dock button with two literal actions (nothing opens it yet: the hold is ticket 4's).
// What is checked, as a person meets it: the focus on the first entry, the arrow keys, Home and End, Enter sending the entry's call and the toast saying so, Escape with the focus back on the button, the place above a bottom dock
// and beside a vertical one, Material's 48 px rows, no transition under Reduce Motion, and axe.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, fontsLoaded, panelSettled, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.beforeEach(({house}) => fontsLoaded(house));

// the menu is drawn once by the frame; this opens it for the Lights button with two actions whose commands are literal
const open = async (house: House) => {
  await panelSettled(house);
  await house.page.evaluate(() => {
    const root = document.querySelector('home-panel')!.shadowRoot!;
    const menu = root.querySelector('hp-dock-menu') as unknown as {
      openFor(anchor: HTMLElement, name: string, actions: unknown[]): void;
    };
    menu.openFor(root.querySelector<HTMLElement>('#tab-lights')!, 'Lights', [
      {
        id: 'lights.allOff',
        label: 'All off',
        icon: 'lpow',
        commands: [{domain: 'light', service: 'turn_off', data: {entity_id: ['light.kitchen_island']}}],
      },
      {
        id: 'scene.scene.dinner',
        label: 'Dinner',
        icon: 'dinner',
        commands: [
          {
            domain: 'scene',
            service: 'turn_on',
            data: {entity_id: 'scene.dinner'},
            done: {key: 'media.sceneOn', values: {name: 'Dinner'}},
          },
        ],
      },
    ]);
  });
  await expect(menuOf(house)).toBeVisible();
};
const menuOf = (house: House) => house.root().locator('hp-dock-menu').getByRole('menu', {name: 'Lights quick actions'});
const entries = (house: House) => menuOf(house).getByRole('menuitem');
const anchor = (house: House) => house.root().locator('#tab-lights');
const focused = (house: House) =>
  house.page.evaluate(() => {
    let el: Element | null = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el?.getAttribute('data-action') ?? el?.id ?? el?.tagName;
  });

test.describe('the dock menu on the bottom dock', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('opens with the focus on the first entry, and the arrows, End and Home move it', async ({house}) => {
    await open(house);
    await expect(entries(house)).toHaveText([/All off/, /Dinner/]);
    expect(await focused(house)).toBe('lights.allOff');
    await house.page.keyboard.press('ArrowDown');
    expect(await focused(house)).toBe('scene.scene.dinner');
    await house.page.keyboard.press('Home');
    expect(await focused(house)).toBe('lights.allOff');
    await house.page.keyboard.press('End');
    expect(await focused(house)).toBe('scene.scene.dinner');
  });

  test('Enter on the second entry sends its call, says it in a toast and closes, with the focus on the button', async ({
    house,
  }) => {
    await open(house);
    await house.page.keyboard.press('ArrowDown');
    await house.page.keyboard.press('Enter');
    await expect.poll(() => house.calls).toContainEqual(expect.stringMatching(/^scene\.turn_on .*scene\.dinner/));
    await expect(house.root().locator('#toast')).toContainText('Dinner on');
    await expect(menuOf(house)).toBeHidden();
    await expect(anchor(house)).toBeFocused();
  });

  test('Escape closes it with nothing sent and the focus on the button', async ({house}) => {
    await open(house);
    await house.page.keyboard.press('Escape');
    await expect(menuOf(house)).toBeHidden();
    await expect(anchor(house)).toBeFocused();
    expect(house.calls.filter(c => /^(scene|light)\./.test(c))).toEqual([]);
  });

  test('hangs above the button where the dock is at the bottom', async ({house}) => {
    await open(house);
    const menu = (await menuOf(house).boundingBox())!;
    const button = (await anchor(house).boundingBox())!;
    expect(menu.y + menu.height).toBeLessThanOrEqual(button.y);
  });

  test('has no serious accessibility finding', async ({house}) => {
    await open(house);
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

test.describe('the dock menu beside a vertical tablist', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, dock: 'side'}});

  test("its left edge is right of the button's right edge", async ({house}) => {
    test.skip(test.info().project.name.startsWith('phone'), 'the phone keeps its bottom bar');
    await open(house);
    const menu = (await menuOf(house).boundingBox())!;
    const button = (await anchor(house).boundingBox())!;
    expect(menu.x).toBeGreaterThanOrEqual(button.x + button.width);
  });
});

test.describe('the dock menu under Material', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, design: 'material'}});

  test('has rows 48 px high', async ({house}) => {
    await open(house);
    expect((await entries(house).first().boundingBox())!.height).toBe(48);
  });
});

test.describe('the dock menu with Reduce Motion', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('has no transition', async ({house}) => {
    await house.page.emulateMedia({reducedMotion: 'reduce'});
    await open(house);
    expect(await menuOf(house).evaluate(el => getComputedStyle(el).transitionDuration)).toBe('0s');
  });
});

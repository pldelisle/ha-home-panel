// Copy diagnostics (spec 42, Install 17): the button at the foot of Settings, beside the version. On a desktop it writes the text to the clipboard and a toast says Copied; where the clipboard is
// refused or absent the text is in a box to select inside the popup; on a phone or tablet with a share sheet it shares. The house is the made-up full house; the clipboard and the share function are
// replaced in the page, as they are in the unit tests (test/unit/shell/diagnostics.test.ts, which holds what the text says and leaves out).
import {test, expect, type House} from './fixtures';
import {FULL_CFG} from './houses';

const popup = (house: House) => house.root().locator('hp-settings-popup');
const button = (house: House) => popup(house).getByRole('button', {name: 'Copy diagnostics'});

const openSettings = async (house: House) => {
  await house.root().locator('#gear').click();
  await expect(button(house)).toBeVisible();
};

/** the clipboard takes the text into `window.COPIED`, or refuses */
const clipboard = (house: House, mode: 'takes' | 'refuses' | 'none') =>
  house.page.evaluate(m => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value:
        m === 'none'
          ? undefined
          : {
              writeText: (text: string) => {
                if (m === 'refuses') return Promise.reject(new DOMException('blocked', 'NotAllowedError'));
                (window as unknown as {COPIED: string}).COPIED = text;
                return Promise.resolve();
              },
            },
    });
  }, mode);

test.describe('Copy diagnostics', () => {
  test.use({houseOpts: {cfg: FULL_CFG}});

  test('copies text that starts with the version, and the toast says Copied', async ({house}) => {
    await clipboard(house, 'takes');
    await openSettings(house);
    const version = /Home panel v(\S+)/.exec((await popup(house).locator('.ccfoot .ccv').textContent()) ?? '')?.[1];
    expect(version).toMatch(/^\d+\.\d+\.\d+/);
    await button(house).click();
    await expect(house.root().locator('hp-toast #toast')).toContainText('Copied');
    const text = await house.page.evaluate(() => (window as unknown as {COPIED: string}).COPIED);
    expect(text.startsWith(`panel: ${version}\n`)).toBe(true);
    expect(text).toContain('\ninstall: ');
    expect(text).toContain('\nconfig-source: yaml\n');
    expect(text).toContain('\nsubject.home: shown\n');
    // nothing the house is called
    expect(text).not.toMatch(/Maple|Alex|Example|light\.|sensor\./i);
    await expect(popup(house).locator('[data-diagnostics-text]')).toHaveCount(0);
  });

  test('with the clipboard refused, the text is in a box to select inside the popup', async ({house}) => {
    await clipboard(house, 'refuses');
    await openSettings(house);
    await button(house).click();
    const box = popup(house).getByRole('textbox', {name: /select the text below/});
    await expect(box).toBeVisible();
    await expect(box).toBeFocused();
    await expect(box).toHaveValue(/^panel: \d+\.\d+\.\d+/);
    await expect(house.root().locator('hp-toast #toast')).not.toContainText('Copied');
    // the box is gone with the popup
    await house.root().locator('#gear').click();
    await house.root().locator('#gear').click();
    await expect(popup(house).locator('[data-diagnostics-text]')).toHaveCount(0);
  });

  test('with no clipboard at all (a plain http address), the text is in the box too', async ({house}) => {
    await clipboard(house, 'none');
    await openSettings(house);
    await button(house).click();
    await expect(popup(house).locator('[data-diagnostics-text]')).toHaveValue(/\nconfig-source: yaml\n/);
  });

  test('on a phone or tablet with a share sheet, it shares the text and copies nothing', async ({house}) => {
    await clipboard(house, 'takes');
    await house.page.evaluate(() => {
      const w = window as unknown as {SHARED: unknown};
      Object.defineProperty(navigator, 'userAgent', {
        configurable: true,
        value: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
      });
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: (data: unknown) => {
          w.SHARED = data;
          return Promise.resolve();
        },
      });
    });
    await openSettings(house);
    await button(house).click();
    await expect
      .poll(() => house.page.evaluate(() => (window as unknown as {SHARED?: {text: string}}).SHARED))
      .toBeTruthy();
    const shared = await house.page.evaluate(() => (window as unknown as {SHARED: {text: string}}).SHARED.text);
    expect(shared).toMatch(/^panel: \d+\.\d+\.\d+\n/);
    expect(await house.page.evaluate(() => (window as unknown as {COPIED?: string}).COPIED)).toBeUndefined();
    await expect(house.root().locator('hp-toast #toast')).not.toContainText('Copied');
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr'}});

  test('the button and the toast are in French, and the text says the language', async ({house}) => {
    await clipboard(house, 'takes');
    await house.root().locator('#gear').click();
    await popup(house).getByRole('button', {name: 'Copier les diagnostics'}).click();
    await expect(house.root().locator('hp-toast #toast')).toContainText('Copié');
    const text = await house.page.evaluate(() => (window as unknown as {COPIED: string}).COPIED);
    expect(text).toContain('\nlanguage: fr');
  });
});

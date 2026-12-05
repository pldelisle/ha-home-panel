// Your own colour (spec 41, D8): under Liquid Glass the picked colour is the accent, moved only as far as it must be to stay readable; under Material it is the
// seed of a Custom swatch; the hex field takes the same value, and refuses what is not a colour.
import {test, expect, type House} from './fixtures';
import {FULL_CFG} from './houses';
import {openSettings, openSubmenu, popup, setDesign} from './settings-controls';

test.use({houseOpts: {cfg: FULL_CFG}});

test.afterEach(async ({house}) => {
  if (await house.root().locator('#setpop').isVisible()) await house.page.keyboard.press('Escape');
});

const app = (house: House) => house.root().locator('.app');
const inline = (house: House, name: string) =>
  app(house).evaluate((el, prop) => (el as HTMLElement).style.getPropertyValue(prop), name);
const hexField = (house: House) => popup(house).getByRole('textbox', {name: 'Hex value'});
const lastLook = (house: House) =>
  (
    house.ws.filter(m => m.type === 'frontend/set_user_data').at(-1)?.value as
      {look?: Record<string, unknown>} | undefined
  )?.look;

test.describe('your colour under Liquid Glass', () => {
  test('a readable colour is the accent as it is, it follows the person, and the panel’s own takes it away', async ({
    house,
  }) => {
    await openSettings(house);
    await openSubmenu(house, 'glass');
    await expect(popup(house).getByText('Your colour')).toBeVisible();
    await hexField(house).fill('#1a4f8b');
    await hexField(house).press('Enter');
    await expect.poll(() => inline(house, '--c-home')).toBe('#1a4f8b');
    expect(await inline(house, '--on-accent')).toBe('#ffffff');
    await expect.poll(() => lastLook(house)?.accent).toBe('#1a4f8b');
    await expect(popup(house).getByText('Adjusted to stay readable')).toBeHidden();
    await popup(house).getByRole('button', {name: "The panel's own"}).click();
    await expect.poll(() => inline(house, '--c-home')).toBe('');
  });

  test('a colour too light for the card is moved, and says so', async ({house}) => {
    await openSettings(house);
    await openSubmenu(house, 'glass');
    await hexField(house).fill('ffff00');
    await hexField(house).press('Enter');
    await expect.poll(() => inline(house, '--c-home')).not.toBe('');
    expect(await inline(house, '--c-home')).not.toBe('#ffff00');
    await expect(popup(house).getByText('Adjusted to stay readable')).toBeVisible();
  });

  test('what is not a colour is refused, and the look keeps its last', async ({house}) => {
    await openSettings(house);
    await openSubmenu(house, 'glass');
    await hexField(house).fill('#12345');
    await hexField(house).press('Enter');
    await expect(hexField(house)).toHaveAttribute('aria-invalid', 'true');
    expect(await inline(house, '--c-home')).toBe('');
  });
});

test.describe('your colour under Material', () => {
  test('Custom is the seed: the scheme is built from the colour', async ({house}) => {
    await openSettings(house);
    await setDesign(house, 'material');
    await openSubmenu(house, 'glass');
    const before = await inline(house, '--md-primary');
    await popup(house).getByRole('radio', {name: 'Custom'}).click();
    await expect(hexField(house)).toBeVisible();
    await hexField(house).fill('#c2185b');
    await hexField(house).press('Enter');
    await expect.poll(() => inline(house, '--md-primary')).not.toBe(before);
    expect(await house.page.evaluate(() => localStorage.getItem('home-panel-seed'))).toBe('custom');
  });
});

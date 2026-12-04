// Your own photo as the wallpaper (spec 41, D9): a person chooses a picture in the Glass submenu, the panel brings it down to 2560 px on its long side and uploads it
// to Home Assistant's image upload (the harness's `fetchWithAuth` measures it), the look's wallpaper becomes `image:<id>` in the person's user data, and the frame draws
// it as it draws the house picture. Remove gives the wallpaper back and deletes nothing. A file that is not a picture changes nothing and says so.
// The pictures are made up: drawn on a canvas here, or the SVGs of test/e2e/wallpapers/ the test server serves for an upload's id.
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openSubmenu, popup} from './settings-controls';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

const app = (house: House) => house.root().locator('.app');
const lastLook = (house: House) =>
  (
    house.ws.filter(m => m.type === 'frontend/set_user_data').at(-1)?.value as
      {look?: Record<string, unknown>} | undefined
  )?.look;
const wall = (house: House) => app(house).evaluate(el => el.style.getPropertyValue('--hp-wall'));

/** a made-up 4000 × 3000 photo: a gradient drawn on a canvas in the page, as a PNG */
async function bigPhoto(house: House): Promise<Buffer> {
  const data = await house.page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 4000;
    canvas.height = 3000;
    const context = canvas.getContext('2d')!;
    const gradient = context.createLinearGradient(0, 0, 4000, 3000);
    gradient.addColorStop(0, '#3b4a8c');
    gradient.addColorStop(1, '#f2c38a');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 4000, 3000);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  return Buffer.from(data, 'base64');
}

test('a photo chosen is brought down to 2560 px, uploaded, and becomes the wallpaper; Remove gives it back', async ({
  house,
}) => {
  const photo = await bigPhoto(house);
  await openSubmenu(house, 'glass');
  const choose = popup(house).getByRole('button', {name: 'Choose a photo'});
  await expect(choose).toBeVisible();
  await expect(popup(house)).toContainText("Photos you upload are kept in Home Assistant's media");
  await popup(house)
    .locator('[data-photo-file]')
    .setInputFiles({name: 'made-up.png', mimeType: 'image/png', buffer: photo});

  await expect.poll(() => house.page.evaluate(() => window.house.uploads.length)).toBe(1);
  const [upload] = await house.page.evaluate(() => window.house.uploads);
  expect(upload).toMatchObject({id: 'photo-1', type: 'image/jpeg', width: 2560, height: 1920});
  await expect.poll(() => lastLook(house)?.wallpaper).toBe('image:photo-1');

  // drawn as the house picture is: the picture, its frosted copy and the veil read from it
  await expect.poll(() => wall(house)).toContain('/api/image/serve/photo-1/original');
  await expect(app(house)).toHaveAttribute('data-house', '');
  await expect.poll(() => app(house).evaluate(el => el.style.getPropertyValue('--wall-veil-alpha'))).not.toBe('');
  await expect(popup(house).getByRole('img', {name: 'Your photo'})).toBeVisible();

  await popup(house).getByRole('button', {name: 'Remove'}).click();
  await expect.poll(() => wall(house)).toBe('');
  await expect.poll(() => lastLook(house)?.wallpaper ?? null).toBeNull();
  await expect(popup(house).getByRole('img', {name: 'Your photo'})).toHaveCount(0);
  // the upload stays in Home Assistant: nothing asked to delete it
  expect(house.ws.filter(m => m.type.startsWith('image/'))).toHaveLength(0);
});

test('a file that is not a picture says so and changes nothing', async ({house}) => {
  await openSubmenu(house, 'glass');
  const writes = house.ws.filter(m => m.type === 'frontend/set_user_data').length;
  await popup(house)
    .locator('[data-photo-file]')
    .setInputFiles({name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a picture')});
  await expect(house.root().locator('hp-toast')).toContainText("That file isn't a picture the panel can read");
  expect(await house.page.evaluate(() => window.house.uploads.length)).toBe(0);
  expect(house.ws.filter(m => m.type === 'frontend/set_user_data')).toHaveLength(writes);
  await expect.poll(() => wall(house)).toBe('');
});

test.describe('a photo the person chose on another device', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, userdata: {home_panel: {look: {wallpaper: 'image:darkest'}}}}});

  test('is the wallpaper here too', async ({house}) => {
    await expect.poll(() => wall(house)).toContain('/api/image/serve/darkest/original');
  });
});

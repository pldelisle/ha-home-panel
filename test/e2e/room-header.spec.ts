// A room view's bar (spec 30, A13; spec 44, Dashboards 13): the room's picture behind a scrim with white text when the room has one, the glass bar when it has none or the picture does not load. The pictures
// are made up (an inline SVG drawn here, never a photograph); the tiles under the bar are the rooms.spec's and room-dashboard.spec's.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, tabletOnly, phoneOnly, fontsLoaded, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openRoom} from './rooms-nav';
import {openSettings, setTextSize} from './settings-controls';

test.beforeEach(({house}) => fontsLoaded(house));

// a made-up picture: a flat sky over a flat floor, as an SVG data URL
const PICTURE = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#e8d9b8"/><rect y="250" width="640" height="150" fill="#b98f5e"/><rect x="60" y="70" width="160" height="110" fill="#8fb6e0"/></svg>',
)}`;
// the Office has a picture in the config; the Kitchen has none
const WITH_PICTURE = {...FULL_CFG, rooms: [{climate: 'climate.office', image: PICTURE}]};

const pane = (house: House) => house.root().locator('#pane-room');
const bar = (house: House) => pane(house).locator('hp-header-bar');
const photo = (house: House) => bar(house).locator('img.photo');
const veil = (house: House) => bar(house).locator('.veil');

test.describe('a room with a picture', () => {
  test.use({houseOpts: {cfg: WITH_PICTURE, time: AFTERNOON, frozen: true}});

  test('draws it to cover the bar, as decoration, under white text on a dark scrim', async ({house}) => {
    await openRoom(house, 'office');
    await expect(bar(house)).toBeVisible();
    await expect(photo(house)).toHaveAttribute('alt', '');
    await expect(photo(house)).toHaveCSS('object-fit', 'cover');
    await expect.poll(() => photo(house).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(640);
    await expect(bar(house).getByRole('heading', {level: 1})).toHaveText('Office');
    await expect(bar(house).locator('h1')).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(bar(house).locator('.chip').first()).toHaveCSS('color', 'rgb(255, 255, 255)');
    // one flat scrim over the whole bar: the texts are on it, never on the picture
    await expect(veil(house)).toHaveCSS('background-color', 'rgba(8, 9, 12, 0.55)');
    const [scrim, whole] = await Promise.all([veil(house).boundingBox(), bar(house).locator('.bar').boundingBox()]);
    expect(scrim).toEqual(whole);
    // what the shell folds into the bar takes the white ink on the room card's dark capsule, not its near-white fill
    const gear = pane(house).locator('#gear');
    await expect(gear).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(gear).toHaveCSS('background-color', 'rgba(20, 20, 24, 0.45)');
    // the tiles come under it
    await expect(pane(house).locator('#hroom > [data-key]').first()).toBeVisible();
  });

  test('says the readings the room’s subjects give, as chips of the bar', async ({house}) => {
    await openRoom(house, 'office');
    await expect(bar(house).locator('.chip')).toHaveText([/^20\.4°/, /^38 %/]);
  });

  test('blurs nothing: the picture is the surface', async ({house}) => {
    await openRoom(house, 'office');
    await expect(bar(house).locator('.bar')).toHaveCSS('backdrop-filter', 'none');
  });

  test('keeps the focus on its heading when a room opens', async ({house}) => {
    await openRoom(house, 'office');
    await expect(bar(house).locator('h1')).toBeFocused();
  });

  test('has no serious or critical accessibility finding', async ({house}) => {
    await openRoom(house, 'office');
    await expect(photo(house)).toBeVisible();
    const found = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(found.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  });

  test('a room with no picture of its own keeps the glass bar', async ({house}) => {
    await openRoom(house, 'kitchen');
    await expect(bar(house).getByRole('heading', {level: 1})).toHaveText('Kitchen');
    await expect(photo(house)).toHaveCount(0);
    await expect(veil(house)).toHaveCount(0);
  });

  test('on a phone the way back is above it', async ({house}) => {
    phoneOnly();
    await openRoom(house, 'office');
    await expect(pane(house).locator('.back')).toBeVisible();
    const [back, box] = await Promise.all([pane(house).locator('.back').boundingBox(), bar(house).boundingBox()]);
    expect(back!.y + back!.height).toBeLessThanOrEqual(box!.y + 1);
  });

  test('on a tablet it is the slim bar of every dashboard', async ({house}) => {
    tabletOnly();
    await openRoom(house, 'office');
    const box = (await bar(house).boundingBox())!;
    expect(box.height).toBeLessThan(90);
  });
});

test.describe('the scrim under the text', () => {
  test.use({houseOpts: {cfg: WITH_PICTURE, time: AFTERNOON, frozen: true}});

  test('holds with Larger text', async ({house}) => {
    await openSettings(house);
    await setTextSize(house, 'larger');
    await house.page.keyboard.press('Escape');
    await openRoom(house, 'office');
    await expect(house.root().locator('#app')).toHaveCSS('--tx', '1.300');
    const [scrim, whole] = await Promise.all([veil(house).boundingBox(), bar(house).locator('.bar').boundingBox()]);
    expect(scrim).toEqual(whole);
    const name = (await bar(house).locator('h1').boundingBox())!;
    expect(name.y).toBeGreaterThanOrEqual(whole!.y);
    expect(name.y + name.height).toBeLessThanOrEqual(whole!.y + whole!.height + 0.5);
  });

  test('holds with a long name, which the bar cuts with an ellipsis inside the scrim', async ({house}) => {
    await openRoom(house, 'office');
    await bar(house)
      .locator('h1')
      .evaluate(h => (h.textContent = 'The very long name of a room that a household gave to its extension upstairs'));
    const [scrim, name] = await Promise.all([veil(house).boundingBox(), bar(house).locator('h1').boundingBox()]);
    expect(name!.x + name!.width).toBeLessThanOrEqual(scrim!.x + scrim!.width + 0.5);
    expect(name!.y).toBeGreaterThanOrEqual(scrim!.y);
  });
});

test.describe('a picture that cannot be loaded', () => {
  test.use({
    houseOpts: {cfg: {...FULL_CFG, rooms: [{climate: 'climate.office', image: '/nowhere.png'}]}, time: AFTERNOON},
  });

  test('leaves the bar as if the room had none', async ({house}) => {
    await openRoom(house, 'office');
    await expect(bar(house).getByRole('heading', {level: 1})).toHaveText('Office');
    await expect(photo(house)).toHaveCount(0);
    // the heading had the focus when the room opened, and still has it
    await expect(bar(house).locator('h1')).toBeFocused();
  });
});

test.describe('a picture that fails after the room opened', () => {
  test.use({houseOpts: {cfg: WITH_PICTURE, time: AFTERNOON, frozen: true}});

  test('keeps the focus on the heading, which is the same element', async ({house}) => {
    await openRoom(house, 'office');
    await expect(bar(house).locator('h1')).toBeFocused();
    await photo(house).dispatchEvent('error');
    await expect(photo(house)).toHaveCount(0);
    await expect(bar(house).locator('h1')).toBeFocused();
  });

  test('leaves the focus alone when it was elsewhere', async ({house}) => {
    await openRoom(house, 'office');
    await house.root().locator('#gear').focus();
    await photo(house).dispatchEvent('error');
    await expect(photo(house)).toHaveCount(0);
    await expect(house.root().locator('#gear')).toBeFocused();
  });
});

test.describe('under Material', () => {
  test.use({houseOpts: {cfg: WITH_PICTURE, time: AFTERNOON, frozen: true, design: 'material'}});

  test('the picture keeps its scrim and nothing blurs', async ({house}) => {
    await openRoom(house, 'office');
    await expect(photo(house)).toBeVisible();
    await expect(bar(house).locator('.bar')).toHaveCSS('backdrop-filter', 'none');
    await expect(bar(house).locator('.bar')).toHaveCSS('box-shadow', 'none');
    await expect(veil(house)).toHaveCSS('background-color', 'rgba(8, 9, 12, 0.55)');
    // Settings keeps its contrast on the scrim: white on the dark capsule, not on Material's card
    await expect(pane(house).locator('#gear')).toHaveCSS('background-color', 'rgba(20, 20, 24, 0.45)');
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: WITH_PICTURE, time: AFTERNOON, frozen: true, lang: 'fr'}});

  test('says the room by its French name, and its readings in French', async ({house}) => {
    await house.page.evaluate(() => localStorage.setItem('home-panel-tab', 'room:office'));
    await house.page.reload();
    await expect(bar(house).getByRole('heading', {level: 1})).toHaveText('Bureau');
    await expect(bar(house).locator('.chip .vh')).toHaveText([/^Température 20,4/, /^Humidité 38/]);
  });
});

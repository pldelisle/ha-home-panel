// A room view's header (spec 30, A13): the room's picture behind a veil with white text when the room has one, the plain pane header when it has none or the
// picture does not load. The pictures are made up (an inline SVG drawn here, never a photograph); the sections under the header are the rooms.spec's.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, tabletOnly, phoneOnly, fontsLoaded, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openRoom} from './rooms-nav';

test.beforeEach(({house}) => fontsLoaded(house));

// a made-up picture: a flat sky over a flat floor, as an SVG data URL
const PICTURE = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#e8d9b8"/><rect y="250" width="640" height="150" fill="#b98f5e"/><rect x="60" y="70" width="160" height="110" fill="#8fb6e0"/></svg>',
)}`;
// the Office has a picture in the config; the Kitchen has none
const WITH_PICTURE = {...FULL_CFG, rooms: [{climate: 'climate.office', image: PICTURE}]};

const pane = (house: House) => house.root().locator('#pane-room');
const roomhead = (house: House) => pane(house).locator('.roomhead');

test.describe('a room with a picture', () => {
  test.use({houseOpts: {cfg: WITH_PICTURE, time: AFTERNOON, frozen: true}});

  test('draws it to cover the header, as decoration, under white text on a dark veil', async ({house}) => {
    await openRoom(house, 'office');
    await expect(roomhead(house)).toBeVisible();
    await expect(pane(house).locator('hp-pane-header')).toHaveCount(0);
    const photo = roomhead(house).locator('img.photo');
    await expect(photo).toHaveAttribute('alt', '');
    await expect(photo).toHaveCSS('object-fit', 'cover');
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(640);
    await expect(roomhead(house).locator('h2')).toHaveText('Office');
    await expect(roomhead(house).locator('h2')).toHaveCSS('color', 'rgb(255, 255, 255)');
    const veil = await roomhead(house)
      .locator('.veil')
      .evaluate(v => getComputedStyle(v).backgroundImage);
    expect(veil.match(/linear-gradient/g)).toHaveLength(2); // the top and the bottom
    // the sections come under it, as they do under the plain header
    await expect(pane(house).locator('.subject > h3')).toHaveText(['Lights', 'Climate', 'Air', 'Security']);
  });

  test('says the readings the room’s subjects give, under the name', async ({house}) => {
    await openRoom(house, 'office');
    const readings = roomhead(house).locator('.readings li');
    expect(await readings.count()).toBeGreaterThanOrEqual(1);
    const [name, first] = await Promise.all([
      roomhead(house).locator('h2').boundingBox(),
      readings.first().boundingBox(),
    ]);
    expect(first!.y).toBeGreaterThan(name!.y);
  });

  test('blurs nothing: the picture is the surface', async ({house}) => {
    await openRoom(house, 'office');
    for (const selector of ['.roomhead', '.roomhead .readings'])
      await expect(pane(house).locator(selector)).toHaveCSS('backdrop-filter', 'none');
  });

  test('keeps the focus on its heading when a room opens', async ({house}) => {
    await openRoom(house, 'office');
    await expect(roomhead(house).locator('h2')).toBeFocused();
  });

  test('has no serious or critical accessibility finding', async ({house}) => {
    await openRoom(house, 'office');
    await expect(roomhead(house)).toBeVisible();
    const found = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(found.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  });

  test('a room with no picture of its own keeps the plain header', async ({house}) => {
    await openRoom(house, 'kitchen');
    await expect(pane(house).locator('hp-pane-header h2')).toHaveText('Kitchen');
    await expect(roomhead(house)).toHaveCount(0);
  });

  test('on a phone it is a little lower, with the way back over it', async ({house}) => {
    phoneOnly();
    await openRoom(house, 'office');
    await expect(pane(house).locator('.back')).toBeVisible();
    const [back, box] = await Promise.all([pane(house).locator('.back').boundingBox(), roomhead(house).boundingBox()]);
    expect(back!.y + back!.height).toBeLessThanOrEqual(box!.y + 1);
    expect(box!.height).toBeLessThan(200);
  });

  test('on a tablet it is a card’s width and at least as high as a room card', async ({house}) => {
    tabletOnly();
    await openRoom(house, 'office');
    const box = (await roomhead(house).boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(168);
  });
});

test.describe('a picture that cannot be loaded', () => {
  test.use({
    houseOpts: {cfg: {...FULL_CFG, rooms: [{climate: 'climate.office', image: '/nowhere.png'}]}, time: AFTERNOON},
  });

  test('leaves the header as if the room had none', async ({house}) => {
    await openRoom(house, 'office');
    await expect(pane(house).locator('hp-pane-header h2')).toHaveText('Office');
    await expect(roomhead(house)).toHaveCount(0);
  });
});

test.describe('under Material', () => {
  test.use({houseOpts: {cfg: WITH_PICTURE, time: AFTERNOON, frozen: true, design: 'material'}});

  test('the picture keeps its veil and nothing blurs', async ({house}) => {
    await openRoom(house, 'office');
    await expect(roomhead(house)).toBeVisible();
    await expect(roomhead(house)).toHaveCSS('backdrop-filter', 'none');
    await expect(roomhead(house)).toHaveCSS('box-shadow', 'none');
    const veil = await roomhead(house)
      .locator('.veil')
      .evaluate(v => getComputedStyle(v).backgroundImage);
    expect(veil.match(/linear-gradient/g)).toHaveLength(2);
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: WITH_PICTURE, time: AFTERNOON, frozen: true, lang: 'fr'}});

  test('says the room by its French name', async ({house}) => {
    await house.page.evaluate(() => localStorage.setItem('home-panel-tab', 'room:office'));
    await house.page.reload();
    await expect(roomhead(house).locator('h2')).toHaveText('Bureau');
  });
});

// Spec 52's playing mark on the bare room card: a music note and a TV in the corner, left of the ›, with a picture (white on the veil) and without (the page's ink), light and dark.
// The harness mounts a card as the last child of the panel's frame, as test/e2e/room-card.spec.ts does; the picture is made up, an inline SVG.
// Baselines live in test/e2e/__screenshots__/visual/room-card.spec.ts/ and are recorded only on the CI's Mac runner (the `visual (mac)` job's artifact).
import {test, expect, fontsLoaded, type House} from '../fixtures';
import {AFTERNOON, FULL_CFG} from '../houses';
import {settled} from './settle';

const PICTURE = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#e8d9b8"/><rect y="250" width="640" height="150" fill="#b98f5e"/><rect x="60" y="70" width="160" height="110" fill="#8fb6e0"/></svg>',
)}`;

const mount = (house: House, image: string | null) =>
  house.page.evaluate(image => {
    const frame = document.querySelector('home-panel')!.shadowRoot!.querySelector('.app')!;
    const card = Object.assign(document.createElement('hp-room-card'), {
      areaId: 'living_room',
      name: 'Living room',
      icon: 'sofa',
      image,
      figures: ['21°'],
      capsules: [{icon: 'bulb', label: '2 lights on'}],
      playing: {music: true, tv: true},
      playingWords: ['Music playing', 'TV on'],
    });
    card.id = 'probe-room';
    card.style.cssText = 'position:fixed;left:20px;top:20px;width:300px;height:180px;z-index:50';
    frame.append(card);
  }, image);

for (const theme of ['light', 'dark'] as const)
  for (const [kind, image] of [
    ['picture', PICTURE],
    ['plain', null],
  ] as const)
    test.describe(`the playing mark, ${kind}, ${theme}`, () => {
      test.use({houseOpts: {cfg: FULL_CFG, theme, time: AFTERNOON, frozen: true}});

      test('a note and a TV left of the ›', async ({house}) => {
        await fontsLoaded(house);
        await mount(house, image);
        const card = house.root().locator('#probe-room');
        await expect(card.locator('.rc-now svg')).toHaveCount(2);
        await settled(house);
        await expect(card).toHaveScreenshot(`room-card-playing-${kind}-${theme}.png`);
      });
    });

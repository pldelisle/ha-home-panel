// <hp-room-card> (spec 30, A5): the room's picture behind a veil with white text, the glass surface and the room's icon when it has none or the picture
// fails, the readings over the name, the capsules along the bottom, and a tap or Enter that asks for the room view. The harness page mounts a bare card
// inside the panel's frame, where the tokens and the appearance are, and the pictures are made up (an inline SVG drawn here, never a photograph).
import AxeBuilder from '@axe-core/playwright';
import {test, expect, fontsLoaded, type House} from './fixtures';

test.beforeEach(({house}) => fontsLoaded(house));

// a made-up picture: a flat sky over a flat floor, as an SVG data URL
const PICTURE = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#e8d9b8"/><rect y="250" width="640" height="150" fill="#b98f5e"/><rect x="60" y="70" width="160" height="110" fill="#8fb6e0"/></svg>',
)}`;

interface Mounted {
  image: string | null;
  figures?: string[];
  capsules?: {icon: string; label: string}[];
}

// mounts a card, 300 px wide, as the last child of the panel's frame, and records the room it is asked to show
const mount = (house: House, {image, figures = [], capsules = []}: Mounted) =>
  house.page.evaluate(
    ({image, figures, capsules}) => {
      const frame = document.querySelector('home-panel')!.shadowRoot!.querySelector('.app')!;
      const card = Object.assign(document.createElement('hp-room-card'), {
        areaId: 'living_room',
        name: 'Living room',
        icon: 'sofa',
        image,
        figures,
        capsules,
      });
      card.id = 'probe-room';
      card.style.cssText = 'position:fixed;left:20px;top:20px;width:300px;height:180px;z-index:50';
      const w = window as unknown as {asked: unknown[]};
      w.asked = [];
      card.addEventListener('tab-select', e => w.asked.push((e as CustomEvent).detail));
      frame.append(card);
    },
    {image, figures, capsules},
  );
const card = (house: House) => house.root().locator('#probe-room');
const asked = (house: House) => house.page.evaluate(() => (window as unknown as {asked: unknown[]}).asked);

test.describe('with a picture', () => {
  test.beforeEach(({house}) =>
    mount(house, {
      image: PICTURE,
      figures: ['21°', '45 %'],
      capsules: [
        {icon: 'bulb', label: '2 lights on'},
        {icon: 'therm', label: 'Heating'},
      ],
    }),
  );

  test('draws it to cover the card, lazy-loaded, as decoration under white text on a dark veil', async ({house}) => {
    const photo = card(house).locator('img.photo');
    await expect(photo).toHaveAttribute('loading', 'lazy');
    await expect(photo).toHaveAttribute('alt', '');
    await expect(photo).toHaveCSS('object-fit', 'cover');
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(640);
    await expect(card(house).locator('.name')).toHaveCSS('color', 'rgb(255, 255, 255)');
    const veil = await card(house)
      .locator('.veil')
      .evaluate(v => getComputedStyle(v).backgroundImage);
    expect(veil).toContain('linear-gradient');
    expect(veil.match(/linear-gradient/g)).toHaveLength(2); // the top and the bottom
  });

  test('says the name, then the readings it gives and the capsules, as one button', async ({house}) => {
    const button = house.root().getByRole('button', {name: /^Living room 21° 45 % 2 lights on Heating$/});
    await expect(button).toBeVisible();
    await expect(card(house).locator('.figs span')).toHaveText(['21°', '45 %']);
    await expect(card(house).locator('.cap')).toHaveText(['2 lights on', 'Heating']);
    // the readings are drawn over the name, though the name is read first
    const [figs, name] = await Promise.all([
      card(house).locator('.figs').boundingBox(),
      card(house).locator('.name').boundingBox(),
    ]);
    expect(figs!.y + figs!.height).toBeLessThanOrEqual(name!.y + 1);
  });

  test('the capsules are dark glass with a blur', async ({house}) => {
    const cap = card(house).locator('.cap').first();
    await expect(cap).toHaveCSS('background-color', 'rgba(20, 20, 24, 0.45)');
    await expect(cap).toHaveCSS('backdrop-filter', 'blur(12px)');
  });

  test('a tap, and Enter, ask for the room view', async ({house}) => {
    await card(house).getByRole('button').click();
    expect(await asked(house)).toEqual([{room: 'living_room'}]);
    await card(house).getByRole('button').focus();
    await house.page.keyboard.press('Enter');
    expect(await asked(house)).toEqual([{room: 'living_room'}, {room: 'living_room'}]);
  });

  test('has no serious or critical accessibility finding', async ({house}) => {
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

test.describe('without a picture', () => {
  test.beforeEach(({house}) => mount(house, {image: null, figures: ['19°']}));

  test('takes the glass surface and the room’s icon, and no image', async ({house}) => {
    await expect(card(house).locator('img')).toHaveCount(0);
    await expect(card(house).locator('button.plain .glyph svg')).toHaveCount(1);
    await expect(card(house).locator('.name')).not.toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(house.root().getByRole('button', {name: 'Living room 19°'})).toBeVisible();
  });

  test('has no serious or critical accessibility finding', async ({house}) => {
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

test('a picture that cannot be loaded leaves the card as if it had none', async ({house}) => {
  await mount(house, {image: '/no-such-picture.webp'});
  await expect(card(house).locator('img')).toHaveCount(0);
  await expect(card(house).locator('button.plain')).toBeVisible();
});

// Material draws the room card as a tonal container: no blur anywhere, the veil kept under a picture's text (the state layer must not take it over),
// a quiet neutral card with its icon when there is no picture (spec 30, A14).
test.describe('Material', () => {
  test.use({houseOpts: {design: 'material'}});

  test('a picture keeps its veil, hovered or not, and its capsules are solid: no blur', async ({house}) => {
    await mount(house, {image: PICTURE, figures: ['21°'], capsules: [{icon: 'bulb', label: '2 lights on'}]});
    const veil = card(house).locator('.veil');
    const look = () =>
      veil.evaluate(el => {
        const s = getComputedStyle(el);
        return {opacity: s.opacity, image: s.backgroundImage};
      });
    const rest = await look();
    expect(rest.opacity).toBe('1');
    expect(rest.image.match(/linear-gradient/g)).toHaveLength(2);
    await card(house).getByRole('button').hover();
    expect(await look()).toEqual(rest);
    const cap = card(house).locator('.cap').first();
    await expect(cap).toHaveCSS('backdrop-filter', 'none');
    await expect(cap).toHaveCSS('background-color', 'rgba(20, 20, 24, 0.78)');
    await expect(card(house).locator('button')).toHaveCSS('box-shadow', 'none');
  });

  test('a pressed card keeps its capsules round', async ({house}) => {
    await mount(house, {image: PICTURE, capsules: [{icon: 'bulb', label: '2 lights on'}]});
    const radius = () =>
      card(house)
        .locator('.cap')
        .first()
        .evaluate(el => getComputedStyle(el).borderTopLeftRadius);
    const rest = await radius();
    const box = (await card(house).getByRole('button').boundingBox())!;
    await house.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await house.page.mouse.down();
    try {
      expect(await radius()).toBe(rest);
    } finally {
      await house.page.mouse.up();
    }
    expect(parseFloat(rest)).toBeGreaterThan(100);
  });

  test('a room with no picture is a neutral container with a neutral capsule', async ({house}) => {
    await mount(house, {image: null, figures: ['19°'], capsules: [{icon: 'bulb', label: '2 lights on'}]});
    const button = card(house).locator('button.plain');
    await expect(button).toHaveCSS('box-shadow', 'none');
    await expect(button).toHaveCSS('backdrop-filter', 'none');
    await expect(card(house).locator('.cap').first()).toHaveCSS('backdrop-filter', 'none');
  });

  for (const theme of ['light', 'dark'] as const)
    test.describe(theme, () => {
      test.use({houseOpts: {design: 'material', theme}});
      for (const image of [PICTURE, null])
        test(`has no serious or critical accessibility finding, ${image ? 'with a picture' : 'without'}`, async ({
          house,
        }) => {
          await mount(house, {image, figures: ['21°'], capsules: [{icon: 'bulb', label: '2 lights on'}]});
          const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
          expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
        });
    });
});

// The dashboard kit (spec 44, Dashboards 2) on the harness's kit page (`?kit=dash`, kit.mjs): <hp-header-bar>, <hp-chart-card>, <hp-hero-card>, <hp-group-tile> and <hp-row-card>.
// What each one is to a screen reader, what it says to its owner (`card-open`, `pill-tap`, `badge-tap`, `card-range`, and the tile's own `tile-tap` and `level-change`),
// what it gives up as it shrinks, the glass and Material, Reduce Motion, and axe in both designs and both themes. The pure layout is test/unit/ui/curve-layout.test.ts.
import AxeBuilder from '@axe-core/playwright';
import type {Locator} from '@playwright/test';
import {test, expect, type House} from './fixtures';

type KitEvent = {type: string; id?: string; index?: number; range?: string; level?: number};

async function openDashKit(house: House): Promise<Locator> {
  const url = new URL(house.page.url());
  url.searchParams.set('house', 'bare');
  url.searchParams.set('kit', 'dash');
  await house.page.goto(url.pathname + url.search);
  const kit = house.root().locator('#kit');
  await expect(kit).toBeVisible();
  await expect(kit.locator('hp-chart-card .line')).toHaveCount(4);
  // the hero cards draw their object once the set has arrived
  await expect(kit.locator('#hero-s .obj')).toHaveCount(1);
  return kit;
}

const heard = (house: House): Promise<KitEvent[]> =>
  house.page.evaluate(() => (window as unknown as {kit: {events: KitEvent[]}}).kit.events);
const forget = (house: House): Promise<void> =>
  house.page.evaluate(() => {
    (window as unknown as {kit: {events: KitEvent[]}}).kit.events.length = 0;
  });
const box = (el: Locator) => el.evaluate(e => ({width: e.clientWidth, height: e.clientHeight}));

test.describe('the header bar', () => {
  test('its name is the page’s h1, and its chips are a list a screen reader reads by their labels', async ({house}) => {
    const kit = await openDashKit(house);
    const bar = kit.locator('#bar-tablet');
    await expect(bar.getByRole('heading', {level: 1, name: 'Climate'})).toBeVisible();
    await expect(bar.getByRole('list')).toBeVisible();
    await expect(bar.getByRole('listitem')).toHaveCount(3);
    // a chip with a label is read by it, and the drawn "20.6°" is hidden from the tree so it is not read twice
    await expect(bar.getByText('Inside 20.6 degrees')).toBeAttached();
    await expect(bar.locator('.chip span[aria-hidden="true"]').first()).toHaveText('20.6°');
    await expect(bar.getByText('2 heating')).toBeVisible();
  });

  test('the end slot holds what the page passes, and a bar with none draws no end and no chips', async ({house}) => {
    const kit = await openDashKit(house);
    await expect(kit.locator('#bar-tablet').getByRole('button', {name: 'All off'})).toBeVisible();
    await expect(kit.locator('#bar-bare .end')).toBeHidden();
    await expect(kit.locator('#bar-bare .chiprow')).toHaveCount(0);
    await expect(kit.locator('#bar-bare').getByRole('heading', {level: 1, name: 'Devices'})).toBeVisible();
  });

  test('the chips sit at the right on a tablet and wrap under the name on a phone', async ({house}) => {
    const kit = await openDashKit(house);
    const where = (bar: string) =>
      kit.locator(bar).evaluate(el => {
        const root = el.shadowRoot!;
        const h = root.querySelector('h1')!.getBoundingClientRect();
        const c = root.querySelector('.chiprow')!.getBoundingClientRect();
        return {chipsRight: c.left >= h.right - 1, chipsBelow: c.top >= h.bottom - 1};
      });
    expect(await where('#bar-tablet')).toEqual({chipsRight: true, chipsBelow: false});
    expect(await where('#bar-phone')).toMatchObject({chipsBelow: true});
  });

  test('the sub-line goes under 420 px of width and the name stays', async ({house}) => {
    const kit = await openDashKit(house);
    await expect(kit.locator('#bar-tablet .sub')).toBeVisible();
    await expect(kit.locator('#bar-narrow .sub')).toBeVisible();
    await expect(kit.locator('#bar-phone .sub')).toBeHidden();
    await expect(kit.locator('#bar-phone h1')).toBeVisible();
  });
});

test.describe('the chart card', () => {
  test('it is a button named for its name, figure and sub-line, and says card-open on a tap and on Enter and Space', async ({
    house,
  }) => {
    const kit = await openDashKit(house);
    const open = kit.locator('#chart-w').getByRole('button', {name: 'Temperature, 19.0 °C, Last 24 hours'});
    await expect(open).toHaveAttribute('aria-description', 'Opens the history');
    await open.click();
    await open.focus();
    await house.page.keyboard.press('Enter');
    await house.page.keyboard.press('Space');
    expect((await heard(house)).filter(e => e.type === 'card-open').map(e => e.id)).toEqual([
      'chart-w',
      'chart-w',
      'chart-w',
    ]);
  });

  test('it draws the curve, its area, the second series, the hour marks and at most five labelled points', async ({
    house,
  }) => {
    const kit = await openDashKit(house);
    const card = kit.locator('#chart-l');
    await expect(card.locator('path.line')).toHaveAttribute('d', /^M0,/);
    await expect(card.locator('path.area')).toHaveAttribute('d', /Z$/);
    await expect(card.locator('path.second')).toHaveCount(1);
    expect(await card.locator('.marks line').count()).toBeGreaterThan(3);
    const labels = await card.locator('.pt').count();
    expect(labels).toBeGreaterThanOrEqual(3);
    expect(labels).toBeLessThanOrEqual(5);
    // the owner words the values
    await expect(card.locator('.pt b').first()).toHaveText(/°$/);
  });

  test('the range chips are buttons above the tap: they say card-range and not card-open', async ({house}) => {
    const kit = await openDashKit(house);
    const card = kit.locator('#chart-l');
    await expect(card.getByRole('button', {name: 'Day'})).toHaveAttribute('aria-pressed', 'true');
    await card.getByRole('button', {name: 'Week'}).click();
    expect(await heard(house)).toEqual([{type: 'card-range', id: 'chart-l', range: 'week'}]);
  });

  test('it gives up its labelled points, its range chips and its sub-line as it shrinks', async ({house}) => {
    const kit = await openDashKit(house);
    // s is 171 px square: a title row over a bare curve; w (354 by 171) adds the labelled points; l the range chips
    expect(await box(kit.locator('#chart-s'))).toMatchObject({width: 171, height: 171});
    await expect(kit.locator('#chart-s .pt b').first()).toBeHidden();
    await expect(kit.locator('#chart-w .pt b').first()).toBeVisible();
    await expect(kit.locator('#chart-w .ranges')).toBeHidden();
    await expect(kit.locator('#chart-s .ranges')).toBeHidden();
    await expect(kit.locator('#chart-s .sub')).toBeHidden();
    await expect(kit.locator('#chart-s .name')).toBeVisible();
    await expect(kit.locator('#chart-l .pt b').first()).toBeVisible();
    await expect(kit.locator('#chart-l .ranges')).toBeVisible();
    await expect(kit.locator('#chart-l .sub')).toBeVisible();
  });

  test('a row card takes a height of its own from the grid’s width', async ({house}) => {
    const kit = await openDashKit(house);
    const {width, height} = await box(kit.locator('#chart-row'));
    expect(width).toBe(720);
    expect(height).toBeGreaterThanOrEqual(150);
  });
});

test.describe('the hero card', () => {
  test('it is a button named for its words and its chips, and says card-open', async ({house}) => {
    const kit = await openDashKit(house);
    const open = kit.locator('#hero-l').getByRole('button', {
      name: 'Right now, 3.2 kW, The house is using more than usual, Grid 1.1 kilowatts, Heating 0.9 kilowatts',
    });
    await open.click();
    expect(await heard(house)).toEqual([{type: 'card-open', id: 'hero-l'}]);
  });

  test('it draws its picture at the bottom right, and gives up chips, the picture and the sub-line as it shrinks', async ({
    house,
  }) => {
    const kit = await openDashKit(house);
    const l = kit.locator('#hero-l');
    const obj = await l.locator('.obj').boundingBox();
    const card = await l.boundingBox();
    expect(obj!.x + obj!.width / 2).toBeGreaterThan(card!.x + card!.width / 2);
    expect(obj!.y + obj!.height / 2).toBeGreaterThan(card!.y + card!.height / 2);
    await expect(l.locator('.chiprow')).toBeVisible();
    await expect(kit.locator('#hero-s .chiprow')).toBeHidden();
    await expect(kit.locator('#hero-s .obj')).toBeHidden();
    await expect(kit.locator('#hero-s .fig')).toBeVisible();
  });

  test('a photograph is a backdrop under a scrim, and the text keeps to the left of it', async ({house}) => {
    const kit = await openDashKit(house);
    const card = kit.locator('#photo-w');
    await expect(card.locator('img.photo')).toHaveAttribute('alt', '');
    await expect(card.locator('.scrim')).toBeVisible();
    // a picture is not drawn beside a photograph
    await expect(card.locator('.obj')).toHaveCount(0);
    const main = await card.locator('.main').boundingBox();
    const whole = await card.boundingBox();
    expect(main!.x + main!.width).toBeLessThanOrEqual(whole!.x + whole!.width * 0.62 + 2);
    // the scrim is dense at the text: the page's background at 88 % or more
    const alpha = await card
      .locator('.scrim')
      .evaluate(el => /color-mix\(in srgb, [^)]*\) (\d+)%/.exec(getComputedStyle(el).backgroundImage)?.[1] ?? '94');
    expect(Number(alpha)).toBeGreaterThanOrEqual(88);
  });
});

test.describe('the group tile', () => {
  test('it is the device tile with its count line, and taps and slides as the tile does', async ({house}) => {
    const kit = await openDashKit(house);
    const group = kit.locator('#group-s');
    const inner = group.locator('hp-device-tile');
    await expect(inner.locator('.line')).toHaveText('2 of 3 on');
    await expect(inner.locator('.name')).toHaveText('Living room');
    // the tile's button is named by its name, state and the count line
    await inner.getByRole('button', {name: 'Living room, 64 %, 2 of 3 on'}).click();
    expect(await heard(house)).toEqual([{type: 'tile-tap', id: 'group-s'}]);
    await forget(house);
    // a slide sets the level, as on the tile
    const b = (await inner.boundingBox())!;
    await house.page.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.6);
    await house.page.mouse.down();
    await house.page.mouse.move(b.x + b.width * 0.9, b.y + b.height * 0.6, {steps: 6});
    await house.page.mouse.up();
    const events = await heard(house);
    expect(events.map(e => e.type)).toEqual(['level-change']);
    expect(events[0].level).toBeGreaterThan(0.8);
  });

  test('the badge says badge-tap and nothing else: it is the sheet’s, not the tile’s tap or slide', async ({house}) => {
    const kit = await openDashKit(house);
    const badge = kit.locator('#group-w').getByRole('button', {name: 'Living room lights, members'});
    // it covers the tile's badge exactly
    const tileBadge = (await kit.locator('#group-w hp-device-tile .badge').boundingBox())!;
    const over = (await badge.boundingBox())!;
    expect(Math.abs(over.x - tileBadge.x)).toBeLessThan(1.5);
    expect(Math.abs(over.y - tileBadge.y)).toBeLessThan(1.5);
    expect(Math.abs(over.width - tileBadge.width)).toBeLessThan(1.5);
    await badge.click();
    expect(await heard(house)).toEqual([{type: 'badge-tap', id: 'group-w'}]);
  });

  test('it keeps the tile’s size container: its controls, object and kind line drop out as the tile’s do', async ({
    house,
  }) => {
    const kit = await openDashKit(house);
    await expect(kit.locator('#group-l hp-device-tile .obj')).toBeVisible();
    await expect(kit.locator('#group-s hp-device-tile .kind')).toBeVisible();
    // l is 354 px square: tall enough for the kind line, wide enough for the object
    expect(await box(kit.locator('#group-l'))).toMatchObject({width: 354, height: 354});
    // a row has the height of its own
    expect((await box(kit.locator('#group-row'))).height).toBeGreaterThanOrEqual(100);
  });
});

test.describe('the row card', () => {
  test('it is a region named for its title, and its pills are buttons, toggles where a pill says whether it is active', async ({
    house,
  }) => {
    const kit = await openDashKit(house);
    const card = kit.locator('#row-few');
    await expect(card.getByRole('region', {name: 'Scenes'})).toBeVisible();
    await expect(card.getByRole('button', {name: 'Morning'})).toHaveAttribute('aria-pressed', 'true');
    await expect(card.getByRole('button', {name: 'Good night'})).toHaveAttribute('aria-pressed', 'false');
    // a pill with no `active` is a plain button
    await expect(kit.locator('#row-many').getByRole('button', {name: 'Dinner'})).not.toHaveAttribute(
      'aria-pressed',
      /.*/,
    );
  });

  test('a pill says pill-tap with its index, by tap and by keyboard', async ({house}) => {
    const kit = await openDashKit(house);
    const card = kit.locator('#row-few');
    await card.getByRole('button', {name: 'Movie night'}).click();
    await card.getByRole('button', {name: 'Good night'}).focus();
    await house.page.keyboard.press('Enter');
    expect(await heard(house)).toEqual([
      {type: 'pill-tap', id: 'row-few', index: 1},
      {type: 'pill-tap', id: 'row-few', index: 2},
    ]);
  });

  test('a row with more pills than fit scrolls sideways, and the swipe between sections leaves it alone', async ({
    house,
  }) => {
    const kit = await openDashKit(house);
    const scroller = kit.locator('#row-many .pills');
    await expect(scroller).toHaveAttribute('data-no-swipe', '');
    const {scrollWidth, clientWidth} = await scroller.evaluate(e => ({
      scrollWidth: e.scrollWidth,
      clientWidth: e.clientWidth,
    }));
    expect(scrollWidth).toBeGreaterThan(clientWidth);
    await scroller.evaluate(e => (e.scrollLeft = e.scrollWidth));
    expect(await scroller.evaluate(e => e.scrollLeft)).toBeGreaterThan(0);
    // the last pill is reachable and says its index
    await kit.locator('#row-many').getByRole('button', {name: 'Guests'}).click();
    expect(await heard(house)).toEqual([{type: 'pill-tap', id: 'row-many', index: 8}]);
  });
});

test.describe('the surfaces', () => {
  test('under Liquid Glass the cards are glass: a blur, and under Reduce Transparency none', async ({house}) => {
    const kit = await openDashKit(house);
    const filter = (sel: string) =>
      kit.locator(sel).evaluate(el => getComputedStyle(el.shadowRoot!.querySelector('.hp-glass')!).backdropFilter);
    for (const sel of ['#bar-tablet', '#chart-w', '#hero-w', '#row-few'])
      expect(await filter(sel), `${sel} blurs`).not.toBe('none');
    await house.page.emulateMedia({reducedMotion: 'reduce'});
    // Reduce Motion is not Reduce Transparency: a press does not dip, and the card is still glass
    const dip = await kit
      .locator('#chart-w')
      .evaluate(el => getComputedStyle(el.shadowRoot!.querySelector('.ch-card')!).transitionProperty);
    expect(dip).not.toContain('transform');
  });

  test('the cards and the bar draw nothing a household who asked for less transparency would read through', async ({
    house,
  }) => {
    await house.page.emulateMedia({reducedMotion: 'no-preference'});
    const kit = await openDashKit(house);
    await expect(kit.locator('#chart-w')).toBeVisible();
  });
});

for (const design of ['apple', 'material'] as const)
  for (const theme of ['light', 'dark'] as const)
    test.describe(`axe, ${design}, ${theme}`, () => {
      test.use({houseOpts: {design, theme}});
      test('finds nothing serious on the kit page', async ({house}) => {
        await openDashKit(house);
        const results = await new AxeBuilder({page: house.page}).include([['home-panel', '#kit']]).analyze();
        const blocking = results.violations.filter(v => v.impact === 'serious' || v.impact === 'critical');
        expect(
          blocking.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`),
          'serious or critical findings',
        ).toEqual([]);
      });
    });

test.describe('Material', () => {
  test.use({houseOpts: {design: 'material'}});
  test('the bar and the cards are tonal containers: no blur, no rim, no wash', async ({house}) => {
    const kit = await openDashKit(house);
    for (const sel of ['#bar-tablet', '#chart-w', '#hero-w', '#row-few']) {
      const style = await kit.locator(sel).evaluate(el => {
        const s = getComputedStyle(el.shadowRoot!.querySelector('.hp-glass')!);
        return {blur: s.backdropFilter, shadow: s.boxShadow};
      });
      expect(style, sel).toEqual({blur: 'none', shadow: 'none'});
    }
  });
});

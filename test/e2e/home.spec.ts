// The Home pane as the shell's composition (spec 24, #268): the six tiles read the house, a tile shows its tab on a tablet and opens
// its sheet on a phone, the Security card and the scenes row are in place, each card listens to its own ids, and axe finds nothing.
// The test house is driven through its states, never the elements.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, phoneOnly, tabletOnly, type House} from './fixtures';
import {FULL_CFG} from './houses';

const tiles = (house: House) => house.root().locator('#hhome hp-glance-tile');
// a tile is the kit's device tile in summary mode (ADR 0044): its name, its figure and its one button
const tile = (house: House, key: string) =>
  house.root().locator(`#hhome hp-glance-tile[data-key="${key}"] hp-device-tile .tap`);
const figure = (house: House, key: string) =>
  house.root().locator(`#hhome hp-glance-tile[data-key="${key}"] hp-device-tile .state .now:not(.was)`);
// the house with every subject, so all six tiles show
test.use({houseOpts: {cfg: FULL_CFG}});

const nextFrames = (house: House) =>
  house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

test.describe('the tiles', () => {
  test('are the six subjects in order, each with its figure', async ({house}) => {
    await house.tab('home');
    await expect(tiles(house).locator('.name')).toHaveText([
      'Lights',
      'Climate',
      'Car',
      'Energy',
      'Air',
      'Water heater',
    ]);
    await house.setState('sensor.fordpass_test_soc', {state: '64'});
    await expect(figure(house, 'car')).toHaveText('64%');
  });

  test('a thermostat change draws the Climate tile again and nothing else in the pane', async ({house}) => {
    await house.tab('home');
    const before = await figure(house, 'climate').textContent();
    await house.mutations.reset();
    await house.setState('climate.living_room', {attributes: {current_temperature: 30}});
    await expect(figure(house, 'climate')).not.toHaveText(before ?? '');
    await nextFrames(house);
    expect(await house.mutations.count('hp-glance-tile[data-key="climate"]'), 'the Climate tile').toBeGreaterThan(0);
    const others =
      'hp-glance-tile:not([data-key="climate"]), hp-weather-card, hp-who-card, hp-security-card, hp-scene-tiles';
    expect(await house.mutations.count(others), 'the rest of the pane').toBe(0);
  });

  test('has no serious or critical accessibility finding', async ({house}) => {
    await house.tab('home');
    await expect(tiles(house)).toHaveCount(6);
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

test('a tile is named without the "›" read aloud', async ({house}) => {
  await house.tab('home');
  await expect(house.root().locator('#hhome hp-glance-tile[data-key="lights"] hp-device-tile .chev')).toHaveAttribute(
    'aria-hidden',
    'true',
  );
  // the Lights tile's own button: since the status sentence was split (#1102), the smart stack's status card can also read "Lights 4 on"
  await expect(
    house
      .root()
      .locator('#hhome hp-glance-tile[data-key="lights"]')
      .getByRole('button', {name: /^Lights\W*4 on/}),
  ).toBeVisible();
});

// the secondary colour since #1025: the tertiary gave 2.6:1 on a light tile, under the 3:1 of a graphic
test('a tile’s chevron is a plain trailing "›" in the secondary colour, with no box of its own', async ({house}) => {
  await house.tab('home');
  const chevron = await house
    .root()
    .locator('#hhome hp-glance-tile[data-key="lights"] hp-device-tile .chev')
    .evaluate(el => {
      const probe = document.createElement('span');
      probe.style.color = 'var(--fg2)';
      el.parentElement!.append(probe);
      const secondary = getComputedStyle(probe).color;
      probe.remove();
      const s = getComputedStyle(el);
      return {
        background: s.backgroundColor,
        shadow: s.boxShadow,
        radius: s.borderTopLeftRadius,
        color: s.color,
        secondary,
      };
    });
  expect(chevron.background).toBe('rgba(0, 0, 0, 0)');
  expect(chevron.shadow).toBe('none');
  expect(chevron.radius).toBe('0px');
  expect(chevron.color).toBe(chevron.secondary);
});

test('the Security card’s chevron is a plain trailing "›" in the tertiary colour too, with no box', async ({house}) => {
  await house.tab('home');
  const chevron = house.root().locator('#hsec hp-security-card .hh .chev');
  await expect(chevron).toBeVisible();
  await expect(chevron).toHaveText('›');
  await expect(chevron).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(chevron).toHaveCSS('box-shadow', 'none');
  await expect(chevron).toHaveCSS('border-top-left-radius', '0px');
  const [color, tertiary] = await chevron.evaluate(el => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--fg3)';
    el.parentElement!.append(probe);
    const tertiary = getComputedStyle(probe).color;
    probe.remove();
    return [getComputedStyle(el).color, tertiary];
  });
  expect(color).toBe(tertiary);
});

test.describe('on a tablet', () => {
  test.beforeEach(() => tabletOnly());

  test('a tile shows its tab', async ({house}) => {
    await house.tab('home');
    await tile(house, 'climate').click();
    await expect(house.root().locator('#pane-climate')).toBeVisible();
    await house.tab('home');
    await tile(house, 'car').click();
    await expect(house.root().locator('#pane-car')).toBeVisible();
  });

  test('each subject is its own card: the weather and the stack, with no Who’s home card (the header’s people say it); the Security card and the scenes are in place', async ({
    house,
  }) => {
    await house.tab('home');
    const weather = house.root().locator('#pane-home #hwx');
    await expect(weather.locator('hp-weather-card .hbig .num')).toBeVisible();
    await expect(
      weather.locator('hp-who-card, hp-smart-stack, #hstk'),
      'the weather card is only the weather',
    ).toHaveCount(0);
    await expect(house.root().locator('#pane-home #hwho')).toHaveCount(0);
    await expect(house.root().locator('#pane-home #hstk hp-smart-stack[mode="home"]')).toBeAttached();
    await expect(house.root().locator('#pane-home #hsec hp-security-card .seccard')).toBeVisible();
    await expect(house.root().locator('#pane-home #hscenes hp-scene-tiles')).toBeAttached();
    await expect(house.root().locator('#pane-home #hscenes')).toBeVisible();
  });

  test('the weather card is a column beside the tiles, three to a row, with the stack under it and the Security card beside the stack', async ({
    house,
  }) => {
    await house.tab('home');
    const box = async (key: string) => (await house.root().locator(`#hhome > [data-key="${key}"]`).boundingBox())!;
    const weather = await box('card:weather');
    const lights = await box('card:glance.lights');
    const car = await box('card:glance.car');
    const energy = await box('card:glance.energy');
    const stack = await box('card:stack');
    const security = await box('card:security');
    // the tiles start right of the weather card, three in its first row, and the second row ends where the card does
    expect(lights.x).toBeGreaterThan(weather.x + weather.width);
    expect(Math.abs(car.y - lights.y)).toBeLessThan(1);
    expect(Math.abs(energy.y + energy.height - (weather.y + weather.height))).toBeLessThan(1);
    // the stack is under the weather card, in its column, and the Security card in the three columns beside it
    expect(Math.abs(stack.x - weather.x)).toBeLessThan(1);
    expect(stack.y).toBeGreaterThan(weather.y + weather.height);
    expect(Math.abs(security.y - stack.y)).toBeLessThan(1);
    expect(Math.abs(security.x - lights.x)).toBeLessThan(1);
    expect(Math.abs(security.x + security.width - (car.x + car.width))).toBeLessThan(1);
  });
});

test.describe('on a phone', () => {
  test.beforeEach(() => phoneOnly());

  test('the Car tile opens the car sheet, and the tab stays Home', async ({house}) => {
    await house.tab('home');
    await tile(house, 'car').click();
    await expect(house.root().locator('hp-car-pane hp-sheet.detail hp-car-summary')).toBeVisible();
    await expect(house.root().locator('#pane-home')).toBeVisible();
  });

  test('the Lights tile, which has no sheet, shows its tab', async ({house}) => {
    await house.tab('home');
    await tile(house, 'lights').click();
    await expect(house.root().locator('#pane-lights')).toBeVisible();
  });

  test('the Home card is one button named for the weather and where it leads', async ({house}) => {
    await house.tab('home');
    await expect(
      house.root().locator('#pane-home').getByRole('button', {name: 'Weather: 4.2°, mainly sunny. Opens the forecast'}),
    ).toBeVisible();
  });

  test('the weather card opens the Weather tab, holds only the weather, and Who’s home is its own card', async ({
    house,
  }) => {
    await house.tab('home');
    const card = house.root().locator('#pane-home #hwx');
    await expect(card.locator('#hstk, hp-who-card')).toHaveCount(0);
    await expect(house.root().locator('#pane-home #hwho.card hp-who-card')).toBeAttached();
    await expect(house.root().locator('#pane-home #hstk')).toHaveCount(0);
    await card.click();
    await expect(house.root().locator('#pane-weather hp-header-bar')).toBeVisible();
  });
});

test.describe('a car that reports after the first load', () => {
  test.use({houseOpts: {house: 'bare'}});

  test('gets its tile when its sensor appears', async ({house}) => {
    await house.tab('home');
    await expect(tile(house, 'car')).toHaveCount(0);
    await house.setState('sensor.fordpass_test_soc', {state: '50'});
    await expect(figure(house, 'car')).toHaveText('50%');
  });
});

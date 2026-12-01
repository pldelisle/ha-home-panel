// The wide layout of Home (spec 40, ticket C15): from 1500 px of the panel's own inline size (not the window's: Home Assistant's sidebar may be open) Home has six columns, draws the saved `tablet`
// layout until a `wide` one is saved, and an edit made there saves `wide` only; the panes that are not arranged keep the tablet's width, centred. The no-hole check of the default is home-grid.spec.ts's.
import {test, expect, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from './houses';

test.beforeEach(() => tabletOnly());

const grid = (house: House) => house.root().locator('#hhome');
const app = (house: House) => house.root().locator('#app');
const keys = (house: House) =>
  grid(house).evaluate(host =>
    [...host.children].filter(el => !el.hasAttribute('hidden')).map(el => el.getAttribute('data-key')),
  );

/** the panel's own width, set on the element in the page as a sidebar would leave it: the window does not move */
const panelWidth = (house: House, px: number) =>
  house.page.evaluate(width => {
    (document.querySelector('home-panel') as HTMLElement).style.width = `${width}px`;
  }, px);

test.describe('the shape', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('1500 px of panel is wide and 1499 is a tablet, whatever the window is', async ({house}) => {
    await house.page.setViewportSize(VIEWPORTS.wide);
    await house.tab('home');
    await expect(grid(house)).toHaveAttribute('columns', '6');
    await expect(app(house)).toHaveClass(/\bwide\b/);
    await panelWidth(house, 1499);
    await expect(grid(house)).toHaveAttribute('columns', '4');
    await expect(app(house)).not.toHaveClass(/\bwide\b/);
    await panelWidth(house, 1500);
    await expect(grid(house)).toHaveAttribute('columns', '6');
  });

  test('a window of 1600 px with a panel of 1100 px (the sidebar is open) is a tablet', async ({house}) => {
    await house.page.setViewportSize(VIEWPORTS.wide);
    await panelWidth(house, 1100);
    await house.tab('home');
    await expect(grid(house)).toHaveAttribute('columns', '4');
  });
});

test.describe('with no wide layout saved', () => {
  const tablet = {
    items: [
      {key: 'card:people', size: 'w'},
      {key: 'card:weather', size: 'l'},
    ],
    hidden: [],
  };
  test.use({
    viewport: VIEWPORTS.wide,
    houseOpts: {cfg: FULL_CFG, time: AFTERNOON, sysdata: {home_panel: {layouts: {home: {tablet}}}}},
  });

  test('a wide screen draws the tablet’s layout, and an edit saves wide and nothing else', async ({house}) => {
    await house.tab('home');
    expect((await keys(house)).slice(0, 2)).toEqual(['card:people', 'card:weather']);
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(house.root().locator('hp-home-pane')).toHaveAttribute('editing');
    await house.root().locator('#hhome > [data-key="card:people"]').focus();
    await house.page.keyboard.press('ArrowRight');
    await expect.poll(() => house.ws.filter(m => m.type === 'frontend/set_system_data').length).toBeGreaterThan(0);
    const save = house.ws.filter(m => m.type === 'frontend/set_system_data').at(-1) as {
      value: {layouts: {home: Record<string, {items: {key: string}[]}>}};
    };
    expect(Object.keys(save.value.layouts.home).sort()).toEqual(['tablet', 'wide']);
    expect(save.value.layouts.home.tablet.items.map(i => i.key)).toEqual(['card:people', 'card:weather']);
    expect(save.value.layouts.home.wide.items.slice(0, 2).map(i => i.key)).toEqual(['card:weather', 'card:people']);
  });
});

test.describe('the panes that are not arranged', () => {
  test.use({viewport: VIEWPORTS.wide, houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('keep the tablet’s width, centred, where Home is wider than that', async ({house}) => {
    await house.tab('home');
    const home = (await grid(house).boundingBox())!;
    await house.tab('climate');
    const climate = (await house.root().locator('#pane-climate').boundingBox())!;
    expect(climate.width).toBeLessThanOrEqual(1440);
    expect(home.width).toBeGreaterThan(climate.width);
    const left = climate.x;
    const right = 1600 - (climate.x + climate.width);
    expect(Math.abs(left - right)).toBeLessThanOrEqual(2);
  });
});

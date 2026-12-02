// The wide layout of Home (spec 40, ticket C15): from 1500 px of the panel's own inline size (not the window's: Home Assistant's sidebar may be open) Home has six columns, draws the saved `tablet`
// layout until a `wide` one is saved, and an edit made there saves `wide` only; the panes that are not arranged keep the tablet's width, centred. The no-hole check of the default is home-grid.spec.ts's.
import {test, expect, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from './houses';
import {composedTab} from './composed';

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

  test('a panel is wide from 1500 px and a tablet again under 1480, whatever the window is', async ({house}) => {
    await house.page.setViewportSize(VIEWPORTS.wide);
    await house.tab('home');
    await expect(grid(house)).toHaveAttribute('columns', '6');
    await expect(app(house)).toHaveClass(/\bwide\b/);
    await panelWidth(house, 1470);
    await expect(grid(house)).toHaveAttribute('columns', '4');
    await expect(app(house)).not.toHaveClass(/\bwide\b/);
    await panelWidth(house, 1500);
    await expect(grid(house)).toHaveAttribute('columns', '6');
  });

  test('between 1480 and 1500 px the layout class stays what it was', async ({house}) => {
    await house.page.setViewportSize(VIEWPORTS.wide);
    await house.tab('home');
    await panelWidth(house, 1490);
    await expect(grid(house)).toHaveAttribute('columns', '6');
    await panelWidth(house, 1470);
    await expect(grid(house)).toHaveAttribute('columns', '4');
    await panelWidth(house, 1490);
    await expect(grid(house)).toHaveAttribute('columns', '4');
  });

  test('the class is kept while the page is edited, and read again when editing ends', async ({house}) => {
    await house.page.setViewportSize(VIEWPORTS.wide);
    await house.tab('home');
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(house.root().locator('hp-home-pane')).toHaveAttribute('editing');
    await panelWidth(house, 1100);
    await house.clock.runFor(100);
    await expect(grid(house)).toHaveAttribute('columns', '6');
    await house.root().getByRole('button', {name: 'Done'}).click();
    await expect(grid(house)).toHaveAttribute('columns', '4');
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

for (const design of ['apple', 'material'] as const) {
  test.describe(`the panes that are not arranged, ${design}`, () => {
    test.use({viewport: VIEWPORTS.wide, houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, design}});

    test('keep the tablet’s width, centred, with the header over them, where Home is wider than that', async ({
      house,
    }) => {
      await house.tab('home');
      const home = (await grid(house).boundingBox())!;
      const composed = await composedTab(house);
      test.skip(composed === null, 'every tab is a dashboard: none is drawn at the tablet’s width');
      await house.tab(composed!);
      const pane = house.root().locator(`#pane-${composed}`);
      const other = (await pane.boundingBox())!;
      const head = (await house.root().locator('header.head').boundingBox())!;
      expect(home.width).toBeGreaterThan(other.width);
      // the pane is as wide as a tablet's at its widest: the wrap's 1440 px less its padding, and under Material less the rail and its gap too
      expect(other.width).toBeCloseTo(design === 'material' ? 1304 : 1408, 0);
      // the header's edges are the pane's
      expect(head.x).toBeCloseTo(other.x, 0);
      expect(head.width).toBeCloseTo(other.width, 0);
    });

    test('are centred in the column the panes have', async ({house}) => {
      const composed = await composedTab(house);
      test.skip(composed === null, 'every tab is a dashboard: none is drawn at the tablet’s width');
      await house.tab(composed!);
      const column = (await house.root().locator('.panes').boundingBox())!;
      const other = (await house.root().locator(`#pane-${composed}`).boundingBox())!;
      expect(other.x - column.x).toBeCloseTo(column.x + column.width - (other.x + other.width), 0);
      expect(other.width).toBeLessThan(column.width);
    });
  });
}

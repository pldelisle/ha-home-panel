// Home on the page grid has no hole (spec 40 tickets C5 and C15, ADR 0045): in the default layout every row of the grid is covered from its first column to its last, on a tablet in both
// designs, on a phone and on a wide screen (1600 px, six columns), in the full house and the bare one. A hole is an empty span of columns in a row: the grid flows by row and never packs, so the defaults have to fill.
import {test, expect, tabletOnly, phoneOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from './houses';

/** Every row of the grid with the columns no child covers there, as words; none when the rows are full. */
async function emptySpans(house: House): Promise<string[]> {
  return house
    .root()
    .locator('#hhome')
    .evaluate(host => {
      const grid = host.shadowRoot!.querySelector('.grid')!;
      const style = getComputedStyle(grid);
      const columns = style.gridTemplateColumns.split(' ').length;
      const rows = style.gridTemplateRows.split(' ').map(parseFloat);
      const gap = parseFloat(style.rowGap);
      const columnGap = parseFloat(style.columnGap);
      const box = grid.getBoundingClientRect();
      const pitch = (box.width - (columns - 1) * columnGap) / columns + columnGap;
      const kids = [...host.children]
        .filter(el => !el.hasAttribute('hidden'))
        .map(el => el.getBoundingClientRect())
        .filter(rect => rect.width > 0 && rect.height > 0);
      const found: string[] = [];
      let top = box.top;
      rows.forEach((height, row) => {
        const [from, to] = [top, top + height];
        top = to + gap;
        if (height < 1) return;
        const covered = new Set<number>();
        for (const rect of kids) {
          if (rect.top >= to - 0.5 || rect.bottom <= from + 0.5) continue;
          const first = Math.round((rect.left - box.left) / pitch);
          const span = Math.round((rect.width + columnGap) / pitch);
          for (let c = first; c < first + span; c++) covered.add(c);
        }
        const empty = Array.from({length: columns}, (_, c) => c).filter(c => !covered.has(c));
        if (empty.length) found.push(`row ${row + 1}: columns ${empty.map(c => c + 1).join(', ')}`);
      });
      return found;
    });
}

for (const design of ['apple', 'material'] as const) {
  for (const which of ['full', 'bare'] as const) {
    test.describe(`${design}, the ${which} house`, () => {
      test.use({
        houseOpts: {house: which, cfg: which === 'full' ? FULL_CFG : {}, design, time: AFTERNOON, frozen: true},
      });

      test('the tablet’s Home leaves no row with an empty span of columns', async ({house}) => {
        tabletOnly();
        await house.tab('home');
        await expect(house.root().locator('#hhome [data-key="card:security"]')).toBeVisible();
        expect(await emptySpans(house)).toEqual([]);
      });

      test('the wide screen’s Home leaves no row with an empty span of columns, in six columns', async ({house}) => {
        tabletOnly();
        await house.page.setViewportSize(VIEWPORTS.wide);
        await house.tab('home');
        await expect(house.root().locator('#hhome [data-key="card:security"]')).toBeVisible();
        await expect(house.root().locator('#hhome')).toHaveAttribute('columns', '6');
        expect(await emptySpans(house)).toEqual([]);
      });

      test('the phone’s Home leaves no row with an empty span of columns', async ({house}) => {
        phoneOnly();
        await house.tab('home');
        await expect(house.root().locator('#hhome [data-key="card:security"]')).toBeVisible();
        expect(await emptySpans(house)).toEqual([]);
      });
    });
  }
}

test.describe('every child of the grid is an item', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('each carries a data-key and a data-size, once', async ({house}) => {
    await house.tab('home');
    const kids = await house
      .root()
      .locator('#hhome')
      .evaluate(host => [...host.children].map(el => [el.getAttribute('data-key'), el.getAttribute('data-size')]));
    expect(kids.length).toBeGreaterThan(5);
    for (const [key, size] of kids) {
      expect(key).toBeTruthy();
      expect(size).toBeTruthy();
    }
    const keys = kids.map(([key]) => key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

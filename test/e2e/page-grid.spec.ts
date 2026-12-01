// <hp-page-grid> (spec 40 ticket C4), on the harness's kit page (`?kit=grid`): twelve boxes of mixed sizes at 2, 4 and 6 columns. An `s` is
// square, a `w` is two columns of one row, an `l` is two of both, a `row` spans the grid, a span never passes the columns there are, the order
// of the DOM is the order of the eye, and a screen reader gets a list unless the owner says `plain`. Baselines: visual/page-grid.spec.ts.
import {test, expect} from './fixtures';
import {openGridKit, grid, box, extra} from './page-grid';

const COLUMNS = [2, 4, 6] as const;

for (const columns of COLUMNS)
  test.describe(`${columns} columns`, () => {
    test('an s box is square, and a w is two columns and the gap between wide and one row tall', async ({house}) => {
      const kit = await openGridKit(house);
      const g = grid(kit, columns);
      const s = (await box(g, 's1').boundingBox())!;
      const w = (await box(g, 'w1').boundingBox())!;
      expect(Math.abs(s.width - s.height), 's is square').toBeLessThan(1);
      expect(Math.abs(w.height - s.height), 'w is one row tall').toBeLessThan(1);
      const gap = await g.evaluate(el =>
        parseFloat(getComputedStyle(el.shadowRoot!.querySelector('.grid')!).columnGap),
      );
      expect(gap).toBeGreaterThan(0);
      expect(Math.abs(w.width - (2 * s.width + gap)), 'w is two columns and the gap between').toBeLessThan(1);
    });

    test('an l box is 2 × 2, and a row box spans every column and is as tall as its content', async ({house}) => {
      const kit = await openGridKit(house);
      const g = grid(kit, columns);
      const s = (await box(g, 's1').boundingBox())!;
      const l = (await box(g, 'l1').boundingBox())!;
      const frame = (await g.boundingBox())!;
      expect(Math.abs(l.width - l.height), 'l is square').toBeLessThan(1);
      expect(l.width, 'l is wider than two s').toBeGreaterThan(2 * s.width - 1);
      const r = (await box(g, 'row1').boundingBox())!;
      expect(Math.abs(r.width - frame.width), 'row spans the grid').toBeLessThan(1);
      expect(Math.abs(r.x - frame.x)).toBeLessThan(1);
      expect(r.height, 'row is its content tall, not a unit').toBeLessThan(s.height);
    });

    test('nothing leaves the grid, and the boxes read in the order of the DOM, never packed back into a hole', async ({
      house,
    }) => {
      const kit = await openGridKit(house);
      const g = grid(kit, columns);
      const frame = (await g.boundingBox())!;
      const keys = await g.locator('> [data-key]').evaluateAll(els => els.map(e => e.getAttribute('data-key')!));
      let last = {y: -1, x: -1};
      for (const key of keys) {
        const b = (await box(g, key).boundingBox())!;
        expect(b.x + b.width, key).toBeLessThanOrEqual(frame.x + frame.width + 1);
        expect(b.x, key).toBeGreaterThanOrEqual(frame.x - 1);
        // row-major: a box is lower, or on the same line and further right
        const after = b.y > last.y + 1 || (Math.abs(b.y - last.y) <= 1 && b.x > last.x);
        expect(after, `${key} after the one before`).toBe(true);
        last = {y: b.y, x: b.x};
      }
    });
  });

test('a w is the full width of a grid of two columns, and an s is narrower at six than at two', async ({house}) => {
  const kit = await openGridKit(house);
  const two = grid(kit, 2);
  const frame = (await two.boundingBox())!;
  const w = (await box(two, 'w1').boundingBox())!;
  expect(Math.abs(w.width - frame.width)).toBeLessThan(1);
  const s6 = (await box(grid(kit, 6), 's1').boundingBox())!;
  const s2 = (await box(two, 's1').boundingBox())!;
  expect(s6.width).toBeLessThan(s2.width);
});

test('the children stay in the light DOM of the owner, with the list roles unless the grid is plain', async ({
  house,
}) => {
  const kit = await openGridKit(house);
  const g = grid(kit, 4);
  await expect(g).toHaveAttribute('role', 'list');
  await expect(g.locator('> [data-key]').first()).toHaveAttribute('role', 'listitem');
  await expect(g.locator('> [data-key]:not([role="listitem"])')).toHaveCount(0);
  const plain = extra(kit, 'plain');
  await expect(plain).toHaveCount(1);
  await expect(plain).not.toHaveAttribute('role', /./);
  await expect(plain.locator('> [role]')).toHaveCount(0);
});

test('a child with an aspect ratio of its own is sized by the grid: a w is two columns and a row is the whole width', async ({
  house,
}) => {
  const kit = await openGridKit(house);
  const g = extra(kit, 'odd');
  const frame = (await g.boundingBox())!;
  const s = (await box(g, 'ar-s').boundingBox())!;
  const w = (await box(g, 'ar-w').boundingBox())!;
  const r = (await box(g, 'ar-row').boundingBox())!;
  const gap = await g.evaluate(el => parseFloat(getComputedStyle(el.shadowRoot!.querySelector('.grid')!).columnGap));
  expect(Math.abs(s.width - s.height), 's is square').toBeLessThan(1);
  expect(Math.abs(w.width - (2 * s.width + gap)), 'w is two columns and the gap').toBeLessThan(1);
  expect(Math.abs(w.height - s.height), 'w is one row tall').toBeLessThan(1);
  expect(Math.abs(r.width - frame.width), 'row is the whole width').toBeLessThan(1);
  expect(r.height, 'row is not as tall as it is wide').toBeLessThan(frame.width / 2);
});

test('a data-fit child keeps its span and takes the height of its content', async ({house}) => {
  const kit = await openGridKit(house);
  const g = extra(kit, 'odd');
  const s = (await box(g, 'ar-s').boundingBox())!;
  const l = (await box(g, 'fit-l').boundingBox())!;
  const w = (await box(g, 'fit-w').boundingBox())!;
  const gap = await g.evaluate(el => parseFloat(getComputedStyle(el.shadowRoot!.querySelector('.grid')!).columnGap));
  expect(Math.abs(l.width - (2 * s.width + gap)), 'l keeps its two columns').toBeLessThan(1);
  expect(l.height, 'l is not held to two units').toBeLessThan(2 * s.height);
  expect(Math.abs(l.height - 160), 'l is its content tall (120 of padding and a line)').toBeLessThan(40);
  expect(Math.abs(w.width - (2 * s.width + gap)), 'w keeps its two columns').toBeLessThan(1);
  expect(w.height, 'w is its content tall, not a unit').toBeLessThan(s.height);
  expect(await box(g, 'fit-l').evaluate(el => getComputedStyle(el).alignSelf)).toBe('start');
});

test('toggling plain at runtime takes back only the roles the grid set', async ({house}) => {
  const kit = await openGridKit(house);
  const g = extra(kit, 'odd');
  await g.evaluate(el => {
    el.children[0]!.setAttribute('role', 'group'); // the owner's own
  });
  await g.evaluate(el => ((el as HTMLElement & {plain: boolean}).plain = true));
  await expect(g).not.toHaveAttribute('role', /./);
  await expect(g.locator('> [role="listitem"]')).toHaveCount(0);
  await expect(box(g, 'ar-s')).toHaveAttribute('role', 'group');
  await g.evaluate(el => ((el as HTMLElement & {plain: boolean}).plain = false));
  await expect(box(g, 'ar-w')).toHaveAttribute('role', 'listitem');
  await expect(box(g, 'ar-s')).toHaveAttribute('role', 'group');
});

test('a grid whose children have roles of their own, or that has one itself, is not made a list', async ({house}) => {
  const kit = await openGridKit(house);
  const buttons = extra(kit, 'buttons');
  await expect(buttons).not.toHaveAttribute('role', /./);
  await expect(buttons.locator('> [role="button"]')).toHaveCount(2);
  // an owner's own role on the grid stays, with plain or without
  const own = await kit.evaluate(async el => {
    const g = document.createElement('hp-page-grid') as HTMLElement & {
      updateComplete: Promise<boolean>;
      plain: boolean;
    };
    g.setAttribute('role', 'region');
    g.append(document.createElement('div'));
    el.append(g);
    await g.updateComplete;
    const before = g.getAttribute('role');
    g.plain = true;
    await g.updateComplete;
    const plain = g.getAttribute('role');
    g.remove();
    return [before, plain];
  });
  expect(own).toEqual(['region', 'region']);
});

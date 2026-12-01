// The page grid's kit page (kit.mjs) as a spec sees it: open it over the made-up house, at a number of columns.
import type {Locator} from '@playwright/test';
import {expect, type House} from './fixtures';

/** Loads the harness with the page grid's kit page over the panel and waits until its grids have drawn their twelve boxes each. */
export async function openGridKit(house: House): Promise<Locator> {
  const url = new URL(house.page.url());
  url.searchParams.set('house', 'bare');
  url.searchParams.set('kit', 'grid');
  await house.page.goto(url.pathname + url.search);
  const kit = house.root().locator('#kit');
  await expect(kit).toBeVisible();
  await expect(kit.locator('hp-page-grid:not([plain])')).toHaveCount(3);
  await expect(kit.locator('hp-page-grid:not([plain]) > [data-size]')).toHaveCount(36);
  return kit;
}

/** the grid of the kit page that has `columns` columns (the plain one is not it) */
export const grid = (kit: Locator, columns: 2 | 4 | 6): Locator =>
  kit.locator(`hp-page-grid:not([plain])[columns="${columns}"]`);

/** the box of a grid by its key */
export const box = (g: Locator, key: string): Locator => g.locator(`> [data-key="${key}"]`);

// What's new (spec 42, Install 16): after an update, once for each person, a sheet of the changelog's own sentences for the releases they have not seen; a first visit only records the version;
// Done (or Escape) writes it; Settings has a What's new row that opens the running release's at any time. The chunk is fetched only when the sheet is about to show (chunks.spec.ts).
import {test, expect} from './fixtures';
import {AFTERNOON, FULL_CFG, KEEP_ENGLISH_NAMES} from './houses';
import {openSettings, popup} from './settings-controls';
import {
  BEHIND,
  CURRENT,
  RELEASES,
  WHATS_NEW_CHUNK,
  expectClosed,
  lastSeen,
  seen,
  userWrites,
  whatsNewDialog,
} from './whats-new';

test.describe('a person one release behind', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, userdata: seen(BEHIND)}});

  test('sees the sheet on Home with the running release’s sentences, in English, and Done writes the version', async ({
    house,
  }) => {
    const dialog = whatsNewDialog(house);
    await expect(dialog).toBeVisible();
    await expect(house.root().locator('#pane-home')).toBeVisible();
    await expect(house.root().getByRole('heading', {name: `Version ${CURRENT}`})).toBeVisible();
    // one release is news: the running one, each of its lines marked English
    await expect(house.root().locator('hp-whats-new section.release')).toHaveCount(1);
    await expect(house.root().locator('hp-whats-new section.release')).toHaveAttribute('data-version', CURRENT);
    const lines = house.root().locator('hp-whats-new li');
    expect(await lines.count()).toBeGreaterThan(0);
    for (const line of await lines.all()) await expect(line).toHaveAttribute('lang', 'en');
    // nothing is written until it is closed
    expect(userWrites(house).filter(m => (m.value as {seen_version?: string}).seen_version === CURRENT)).toEqual([]);

    await house.root().getByRole('button', {name: 'Done'}).click();
    await expectClosed(house);
    await expect.poll(() => lastSeen(house)).toBe(CURRENT);
  });

  test('does not come back: another load of the page, once it has been closed, shows nothing', async ({house}) => {
    await house.root().getByRole('button', {name: 'Done'}).click();
    await expect.poll(() => lastSeen(house)).toBe(CURRENT);
    await house.page.reload();
    await house.root().locator('#rail').first().waitFor({state: 'attached'});
    await house.clock.runFor(2_000);
    await expect(whatsNewDialog(house)).toHaveCount(0);
  });

  test('Escape closes it and writes the version as Done does', async ({house}) => {
    await expect(whatsNewDialog(house)).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expectClosed(house);
    await expect.poll(() => lastSeen(house)).toBe(CURRENT);
  });
});

test.describe('a person several releases behind', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, userdata: seen(RELEASES[4])}});

  test('sees the three newest, the newest first', async ({house}) => {
    const dialog = whatsNewDialog(house);
    await expect(dialog).toBeVisible();
    await expect(house.root().locator('hp-whats-new section.release')).toHaveCount(3);
    expect(
      await house
        .root()
        .locator('hp-whats-new section.release')
        .evaluateAll(all => all.map(s => s.getAttribute('data-version'))),
    ).toEqual(RELEASES.slice(0, 3));
  });
});

test.describe('a first visit', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test('shows nothing and records the version', async ({house}) => {
    await expect.poll(() => lastSeen(house)).toBe(CURRENT);
    await expect(whatsNewDialog(house)).toHaveCount(0);
    expect(house.chunkRequests.filter(u => WHATS_NEW_CHUNK.test(u))).toEqual([]);
  });
});

test.describe('a person who has seen the running release', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, userdata: seen(CURRENT)}});

  test('sees nothing, and the chunk is not fetched', async ({house}) => {
    await house.clock.runFor(2_000);
    await expect(whatsNewDialog(house)).toHaveCount(0);
    expect(house.chunkRequests.filter(u => WHATS_NEW_CHUNK.test(u))).toEqual([]);
    // whatever else the panel saved keeps the version as it was
    for (const write of userWrites(house)) expect((write.value as {seen_version?: string}).seen_version).toBe(CURRENT);
  });
});

// the first-run sheets share the screen (first-run.ts): the welcome comes first, and What's new waits for the next visit
test.describe('a fresh install that is also behind a release', () => {
  test.use({houseOpts: {house: 'bare', cfg: null, welcome: true, time: AFTERNOON, userdata: seen(BEHIND)}});

  test('sees the welcome first, What’s new not on the same visit, and What’s new on the next', async ({house}) => {
    const welcome = house.root().locator('hp-welcome-sheet');
    await expect(welcome.getByRole('dialog', {name: 'Welcome to Home panel'})).toBeVisible();
    await welcome.getByRole('button', {name: 'Done'}).click();
    await expect(welcome.getByRole('dialog')).toBeHidden();
    await house.clock.runFor(4_000);
    await expect(whatsNewDialog(house)).toHaveCount(0);
    expect(house.chunkRequests.filter(u => WHATS_NEW_CHUNK.test(u))).toEqual([]);

    // another load of the page, the welcome now on record: the news comes
    await expect
      .poll(() => house.ws.filter(m => m.type === 'frontend/set_system_data' && m.key === 'home_panel').length)
      .toBe(1);
    const saved = house.ws.filter(m => m.type === 'frontend/set_system_data' && m.key === 'home_panel').at(-1)?.value;
    await house.page.addInitScript(value => {
      window.SYSDATA = {home_panel: value};
    }, saved);
    await house.page.reload();
    await expect(whatsNewDialog(house)).toBeVisible();
    await expect(welcome.getByRole('dialog')).toBeHidden();
  });
});

test.describe('Settings', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, userdata: seen(CURRENT)}});

  test('What’s new opens the running release at any time, and closing it leaves the version as it was', async ({
    house,
  }) => {
    await openSettings(house);
    await popup(house).locator('[data-whats-new]').dispatchEvent('click');
    const dialog = whatsNewDialog(house);
    await expect(dialog).toBeVisible();
    await expect(house.root().locator('#setpop')).toBeHidden();
    await expect(house.root().locator('hp-whats-new section.release')).toHaveCount(1);
    await expect(house.root().getByRole('heading', {name: `Version ${CURRENT}`})).toBeVisible();
    await house.root().getByRole('button', {name: 'Done'}).click();
    await expectClosed(house);
    expect((userWrites(house).at(-1)?.value as {seen_version?: string} | undefined)?.seen_version ?? CURRENT).toBe(
      CURRENT,
    );
  });
});

test.describe('a person who reads French', () => {
  test.use({
    houseOpts: {cfg: {...FULL_CFG, names: KEEP_ENGLISH_NAMES}, lang: 'fr', time: AFTERNOON, userdata: seen(BEHIND)},
  });

  test('has the sheet’s words in French and the changelog’s sentences marked English', async ({house}) => {
    const dialog = whatsNewDialog(house, 'Nouveautés');
    await expect(dialog).toBeVisible();
    await expect(house.root().getByRole('heading', {name: `Version ${CURRENT}`})).toBeVisible();
    await expect(house.root().locator('hp-whats-new li').first()).toHaveAttribute('lang', 'en');
    await house.root().getByRole('button', {name: 'Terminé'}).click();
    await expectClosed(house, 'Nouveautés');
    await expect.poll(() => lastSeen(house)).toBe(CURRENT);
  });
});

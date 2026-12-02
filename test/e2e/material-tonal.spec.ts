// Material, pane by pane (spec 30, ticket A14, #654): every screen of the Material design that shows a device tile or a room card draws it as a tonal container, and nothing of the
// Liquid Glass look is under it. A tile is neutral at rest (the scheme's card colour), the primary container when it is on, the error container when it needs a look; it draws no
// wash, no rim, no shadow and no blur; the wallpaper is not drawn behind the page, though the house has a picture. The kit's own test (device-tile.spec.ts, room-card.spec.ts)
// shows the tile and the card in every state on a page of their own; this one walks the real panes, on the tablet and on the phone, in light and in dark, as a person does, and
// reads every tile that is on screen, through the shadow roots. Arranging (spec 40, epic #688) is walked the same way: every page that can be arranged in edit mode keeps its tiles tonal and the
// page no wallpaper, a page of the house's own filled from the library does too, and the surfaces of arranging (the edit bar, the library, the item's menu, the Removed note, the confirmations, the page's editor
// and menu, the dock on the side) blur nothing. Not here: the colours' contrast (axe, a11y.spec.ts, on every pane) and the baselines (the visual project).
import {test, expect, eachShownTab, isPhone, fontsLoaded, type House} from './fixtures';
import {AFTERNOON, PINS_CFG, PHONE_TABS} from './houses';
import {openSettings} from './settings-controls';
import {openRoom} from './rooms-nav';

const CFG = {
  ...PINS_CFG,
  // a house picture and a room's picture, so that a wallpaper or a card's picture that Material wrongly drew would be there to see
  house_image: '/wallpapers/house-day.svg',
  rooms: [{climate: 'climate.office', image: '/wallpapers/house-day.svg'}],
};

/** what a tile or a room card is drawn as, read in the page */
type Look = {
  what: string;
  /** `rest`, `on` or `attention`, as the tile's own classes say it */
  role: 'rest' | 'on' | 'attention';
  background: string;
  shadow: string;
  blur: string;
  /** the tile's wash layer, when it has one, as its `display` says */
  wash: string;
  /** every element of the surface that blurs what is behind it (a capsule, a chip) */
  blurring: string[];
};

/**
 * the tiles on screen (every shadow root), the room cards (Material draws none: Home and the rooms' lists show chips), and the three colours the tiles are measured against: the scheme's card,
 * primary container and error container
 */
const read = (house: House) =>
  house.page.evaluate(() => {
    const app = document.querySelector('home-panel')!.shadowRoot!.querySelector('.app')!;
    const colour = (name: string) => {
      const probe = document.createElement('i');
      probe.style.backgroundColor = `var(${name})`;
      app.append(probe);
      const c = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return c;
    };
    const roles = {
      card: colour('--card'),
      primary: colour('--md-primary-container'),
      error: colour('--md-error-container'),
    };
    const looks: Look[] = [];
    let cards = 0;
    const walk = (root: Document | ShadowRoot): void => {
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) walk(el.shadowRoot);
        if (el.localName === 'hp-room-card' && (el as HTMLElement).checkVisibility()) cards++;
        if (el.localName !== 'hp-device-tile') continue;
        // a tile that is not on screen (a hidden pane, a sheet that is closed) is not read
        if (!(el as HTMLElement).checkVisibility()) continue;
        const surface = el.shadowRoot?.querySelector<HTMLElement>('.dt');
        if (!surface) continue;
        const s = getComputedStyle(surface);
        const wash = el.shadowRoot!.querySelector('.wash');
        const blurring = [...el.shadowRoot!.querySelectorAll<HTMLElement>('*')]
          .filter(e => getComputedStyle(e).backdropFilter !== 'none')
          .map(e => e.className || e.localName);
        looks.push({
          what: `${el.localName}${el.getAttribute('name') ? ` "${el.getAttribute('name')}"` : ''}${el.getAttribute('kind') ? ` (${el.getAttribute('kind')})` : ''}`,
          role: surface.classList.contains('attn') ? 'attention' : surface.classList.contains('lit') ? 'on' : 'rest',
          background: s.backgroundColor,
          shadow: s.boxShadow,
          blur: s.backdropFilter,
          wash: wash ? getComputedStyle(wash).display : 'none',
          blurring,
        });
      }
    };
    walk(document);
    return {roles, looks, cards};
  });

/** the wallpaper layer of the frame and the blur of any surface that is not a tile: what Material must not draw under the page */
const frame = (house: House) =>
  house.page.evaluate(() => {
    const app = document.querySelector('home-panel')!.shadowRoot!.querySelector('.app')!;
    const wall = getComputedStyle(app, '::before');
    return {house: app.hasAttribute('data-house'), image: wall.backgroundImage, filter: wall.filter};
  });

/** a house that has arranged: a page of its own, and a section hidden from the dock so that the edit bar lists it */
const KITCHEN = {id: 'ab12cd34', name: 'Kitchen wall', icon: 'desk'};
const PAGE = `page:${KITCHEN.id}`;
const ARRANGED = {home_panel: {pages: [KITCHEN], dock: {order: [], hidden: ['air']}}};

const bar = (house: House) => house.root().getByRole('toolbar', {name: 'Edit this page'});
/** edit mode, by the way in that needs no hold: the Settings popup's "Edit this page" */
const startEditing = async (house: House) => {
  await openSettings(house);
  await house.root().locator('[data-edit]').click();
  await expect(bar(house)).toBeVisible();
};
const stopEditing = async (house: House) => {
  await house.root().getByRole('button', {name: 'Done'}).click();
  await expect(bar(house)).toBeHidden();
};

/**
 * what under the elements that match `scope` (through the shadow roots, the matches' own trees too) blurs what is behind it, itself or by its `::before` and `::after`: the surfaces of Material
 * are tonal and opaque, with a flat scrim, so nothing does. The number of matches that are on screen comes with it, so that a scope that matched nothing does not pass for the wrong reason.
 */
const blurIn = (house: House, scope: string) =>
  house.page.evaluate((scope: string) => {
    const matches: Element[] = [];
    const find = (root: Document | ShadowRoot): void => {
      for (const el of root.querySelectorAll('*')) {
        if (el.matches(scope)) matches.push(el);
        if (el.shadowRoot) find(el.shadowRoot);
      }
    };
    find(document);
    const blurring: string[] = [];
    const walk = (el: Element): void => {
      for (const pseudo of [null, '::before', '::after'])
        if (!['none', ''].includes(getComputedStyle(el, pseudo).backdropFilter))
          // a drawing's elements have none to read
          blurring.push(
            `${el.localName}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}${pseudo ?? ''}`,
          );
      for (const child of el.shadowRoot ? [...el.shadowRoot.children, ...el.children] : el.children) walk(child);
    };
    // a host that is `display: contents` has no box of its own (the sheets' hosts are): it is on screen when it is not hidden by anything above it
    const shown = matches.filter(
      el => (el as HTMLElement).checkVisibility() || getComputedStyle(el).display === 'contents',
    );
    for (const el of shown) walk(el);
    return {shown: shown.length, blurring};
  }, scope);

/** the tiles a pane shows are neutral, on or attention-coloured, and flat, and it draws no room card; returns how many were read and which roles they had */
async function expectTonal(house: House, where: string): Promise<{count: number; roles: Set<string>}> {
  let seen = 0;
  const roles = new Set<string>();
  // a tile changes colour on the effects curve when its state changes: read once it has settled
  await expect
    .poll(
      async () => {
        const {roles: scheme, looks, cards} = await read(house);
        seen = looks.length;
        roles.clear();
        for (const l of looks) roles.add(l.role);
        const rooms = cards ? [`${where}: draws ${cards} room card(s)`] : [];
        return rooms.concat(
          looks.flatMap(l => {
            const want = l.role === 'on' ? scheme.primary : l.role === 'attention' ? scheme.error : scheme.card;
            const bad: string[] = [];
            if (l.wash !== 'none') bad.push('draws a wash');
            if (l.shadow !== 'none') bad.push(`has a rim or a shadow (${l.shadow})`);
            if (l.blur !== 'none') bad.push(`blurs (${l.blur})`);
            if (l.blurring.length) bad.push(`blurs in ${l.blurring.join(', ')}`);
            if (l.background !== want) bad.push(`is ${l.background} when it is ${l.role}, not ${want}`);
            return bad.map(b => `${where}: ${l.what} ${b}`);
          }),
        );
      },
      {message: `tiles and cards of ${where} are tonal`, timeout: 5_000},
    )
    .toEqual([]);
  return {count: seen, roles};
}

for (const theme of ['light', 'dark'] as const)
  test.describe(`Material, ${theme}`, () => {
    test.use({houseOpts: {cfg: CFG, design: 'material', theme, time: AFTERNOON, frozen: true}});
    test.beforeEach(({house}) => fontsLoaded(house));

    test('every pane draws its tiles as tonal containers, and the page has no wallpaper', async ({house}) => {
      const tiles: Record<string, number> = {};
      // the roles the tiles had on the panes together: a walk that never met an active or an attention tile would pass for the wrong reason
      const roles = new Set<string>();
      const visit = async (tab: string) => {
        const read = await expectTonal(house, `the ${tab} pane`);
        tiles[tab] = read.count;
        for (const role of read.roles) roles.add(role);
        // the house has a picture, and Material draws none behind the page
        const wall = await frame(house);
        expect(wall.house, `${tab}: the frame carries the wallpaper`).toBe(false);
        expect(wall.image, `${tab}: the wallpaper layer`).toBe('none');
      };
      await eachShownTab(house, visit);
      if (isPhone(house)) {
        await house.root().locator('#moretab').click();
        const held = await house
          .root()
          .locator('#morelist hp-stat-tile')
          .evaluateAll(l => l.map(e => e.getAttribute('key')!));
        await house.page.keyboard.press('Escape');
        for (const tab of held) {
          await house.root().locator('#moretab').click();
          await house.root().locator(`#morelist hp-stat-tile[key="${tab}"] button`).click();
          await expect(house.root().locator(`#pane-${tab}`)).toBeVisible();
          await visit(tab);
        }
      }
      // a room's own view (the Lights, Climate, Media and device tiles of one room)
      await openRoom(house, 'living_room');
      await visit('room');
      // the office's view holds the pinned sensors of the room, and the Devices tab (which shows only for a device with no area) its plug and lock
      await openRoom(house, 'office');
      await visit('room (office)');
      await house.setState('switch.shed_plug', {
        state: 'on',
        attributes: {friendly_name: 'Shed plug', device_class: 'outlet'},
      });
      await house.setState('lock.shed_lock', {state: 'locked', attributes: {friendly_name: 'Shed lock'}});
      if (isPhone(house)) {
        await house.root().locator('#moretab').click();
        await house.root().locator('#morelist hp-stat-tile[key="devices"] button').click();
      } else await house.tab('devices');
      await expect(house.root().locator('#pane-devices')).toBeVisible();
      await visit('devices');
      expect(tiles['devices'], 'the Devices pane shows tiles').toBeGreaterThanOrEqual(2);
      expect([...roles].sort(), 'the tiles seen had every role: at rest, on and needing attention').toEqual([
        'attention',
        'on',
        'rest',
      ]);
      // the panes that have tiles (the tablet's Climate is a list and its detail, which the phone's grid of tiles is not): a test that read none would pass for the wrong reason
      for (const tab of isPhone(house) ? ['home', 'lights', 'climate', 'room'] : ['home', 'lights', 'room'])
        expect(tiles[tab], `the ${tab} pane shows device tiles`).toBeGreaterThanOrEqual(1);
      expect(
        Object.values(tiles).reduce((a, b) => a + b, 0),
        'tiles read in all',
      ).toBeGreaterThanOrEqual(isPhone(house) ? 12 : 20);
      expect(PHONE_TABS.length).toBe(4);
    });

    test.describe('arranging, over a house that has arranged', () => {
      test.use({houseOpts: {cfg: CFG, design: 'material', theme, time: AFTERNOON, frozen: true, sysdata: ARRANGED}});

      test('every page that can be arranged keeps its tiles tonal in edit mode, and the page no wallpaper', async ({
        house,
      }) => {
        await house.setState('switch.shed_plug', {
          state: 'on',
          attributes: {friendly_name: 'Shed plug', device_class: 'outlet'},
        });
        const toTab = async (tab: string) => {
          if (isPhone(house) && !PHONE_TABS.includes(tab)) {
            await house.root().locator('#moretab').click();
            await house.root().locator(`#morelist hp-stat-tile[key="${tab}"] button`).click();
            await expect(house.root().locator(`#pane-${tab}`)).toBeVisible();
          } else await house.tab(tab);
        };
        const pages: [string, () => Promise<void>][] = [
          ['home', () => house.tab('home')],
          ['lights', () => house.tab('lights')],
          ['devices', () => toTab('devices')],
          ['room', () => openRoom(house, 'living_room')],
        ];
        for (const [name, open] of pages) {
          await open();
          await startEditing(house);
          const read = await expectTonal(house, `the ${name} page in edit mode`);
          expect(read.count, `the ${name} page in edit mode shows device tiles`).toBeGreaterThanOrEqual(1);
          const wall = await frame(house);
          expect(wall.house, `${name}: the frame carries the wallpaper`).toBe(false);
          expect(wall.image, `${name}: the wallpaper layer`).toBe('none');
          await stopEditing(house);
        }
      });

      test('a page of the house’s own, filled from the library, draws tonal tiles, in edit mode and out of it', async ({
        house,
      }) => {
        if (isPhone(house)) {
          await house.root().locator('#moretab').click();
          await house.root().locator(`#morelist hp-stat-tile[key="${PAGE}"] button`).click();
        } else await house.root().locator(`.rtab[data-tab="${PAGE}"]`).click();
        await expect(house.root().locator('#pane-page hp-custom-page h2')).toHaveText(KITCHEN.name);
        await startEditing(house);
        await bar(house).getByRole('button', {name: 'Add'}).click();
        const library = house.root().locator('hp-library-sheet');
        await expect(library.getByRole('dialog', {name: 'Add to this page'})).toBeVisible();
        // a few devices: the rows of the Devices groups, each a tile on the page once added
        const devices = library.locator('button.arow[data-key^="device:"]');
        for (let i = 0; i < 4; i++) await devices.nth(i).click();
        await house.page.keyboard.press('Escape');
        await expect(library.getByRole('dialog')).toBeHidden();
        const editing = await expectTonal(house, 'the page of its own in edit mode');
        expect(editing.count, 'the page of its own shows its tiles').toBeGreaterThanOrEqual(4);
        await stopEditing(house);
        const done = await expectTonal(house, 'the page of its own');
        expect(done.count).toBe(editing.count);
        expect((await frame(house)).image, 'the wallpaper layer').toBe('none');
      });

      test('the edit bar, the library, the menus, the notes, the dialogs and the editor blur nothing', async ({
        house,
      }) => {
        const root = house.root();
        const flat = async (scope: string) => {
          const {shown, blurring} = await blurIn(house, scope);
          expect(shown, `${scope} is on screen`).toBeGreaterThanOrEqual(1);
          expect(blurring, `what blurs in ${scope}`).toEqual([]);
        };
        await house.tab('home');
        await startEditing(house);
        await flat('.editbar');
        await flat('.edithidden');
        await flat('#rail');
        // the library, and the scrim behind it
        await bar(house).getByRole('button', {name: 'Add'}).click();
        await expect(root.locator('hp-library-sheet').getByRole('dialog', {name: 'Add to this page'})).toBeVisible();
        await flat('hp-library-sheet');
        await house.page.keyboard.press('Escape');
        await expect(root.locator('hp-library-sheet').getByRole('dialog')).toBeHidden();
        // an item's menu, the note a Remove leaves, the question Reset asks
        const box = root.locator('hp-item-controls .box[data-key="card:people"]');
        await box.locator('.menu-btn').click();
        await expect(box.getByRole('menu')).toBeVisible();
        await flat('hp-item-controls');
        await box.getByRole('menuitem', {name: 'Remove'}).click();
        await expect(root.locator('hp-toast #toast').getByRole('button', {name: 'Undo'})).toBeVisible();
        await flat('hp-toast');
        await bar(house).getByRole('button', {name: 'Reset this page'}).click();
        await expect(root.locator('hp-dialog dialog[open]')).toBeVisible();
        await flat('hp-dialog');
        await root.locator('hp-dialog dialog[open]').getByRole('button', {name: 'Cancel'}).click();
        // the page's editor and menu
        await root.locator('#addtab').click();
        await expect(root.locator('hp-page-editor').getByRole('dialog')).toBeVisible();
        await flat('hp-page-editor');
        await root.locator('hp-page-editor').getByRole('dialog').getByRole('button', {name: 'Cancel'}).click();
        if (isPhone(house)) {
          await root.locator('#moretab').click();
          await root.locator(`hp-more-sheet .morecell[data-key="${PAGE}"] .moremenu`).click();
        } else await root.locator(`.rtab[data-tab="${PAGE}"] .dockmenu`).click();
        await expect(root.locator('hp-page-menu').getByRole('menu')).toBeVisible();
        await flat('hp-page-menu');
      });
    });

    test('Home shows the rooms as chips, not as cards, so no card of a picture is there', async ({house}) => {
      await house.tab('home');
      await expect(house.root().locator('hp-room-card')).toHaveCount(0);
      await expect(house.root().locator('#hrooms .hroom').first()).toBeVisible();
    });
  });

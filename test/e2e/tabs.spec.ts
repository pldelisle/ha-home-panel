// Every tab opens, on a tablet and a phone, in the full and the bare house; nothing covers the Home button; no page error.
// Test titles start with the check's number in docs/specs/01-playwright-test.md.
import {test, expect, tabletOnly, phoneOnly, eachShownTab, isPhone, type House} from './fixtures';
import type {Locator} from '@playwright/test';
import {FULL_CFG} from './houses';
import {openOfficeSheet} from './lights';

// what the bare house lacks, wherever it shows: the Climate and Car tabs (rail buttons, Home tiles), the water heater and Hilo cards
// of the Energy pane, the tiles that open them and Home's Water heater tile
const LACKING =
  '[data-tab="climate"], [data-tab="car"], [data-pane="climate"], [data-pane="car"], hp-water-card, hp-hilo-card, hp-stat-tile[key="water"], hp-stat-tile[key="hilo"], [data-opens="energy.water"]';

// records each of them the panel leaves shown at the end of a task that changes it (window.lackingShown): a MutationObserver's
// callback runs before the browser may paint the next frame, so what it sees is what a frame can show, whatever the timing
const recordedTest = test.extend({
  page: async ({page}, use) => {
    await page.addInitScript(sel => {
      const seen: string[] = [];
      (window as unknown as {lackingShown: string[]}).lackingShown = seen;
      const attach = Object.getOwnPropertyDescriptor(Element.prototype, 'attachShadow')!
        .value as Element['attachShadow'];
      Element.prototype.attachShadow = function (this: Element, init: ShadowRootInit) {
        const root = attach.call(this, init);
        new MutationObserver(() =>
          root.querySelectorAll<HTMLElement>(sel).forEach(e => {
            if (!e.hidden)
              seen.push(
                `${e.id ? '#' + e.id : e.className} ${e.dataset.card ?? e.dataset.tab ?? e.dataset.pane ?? ''}`,
              );
          }),
        ).observe(root, {childList: true, subtree: true, attributes: true, attributeFilter: ['hidden']});
        return root;
      };
    }, LACKING);
    await use(page);
  },
});

// a browser that remembers the Car tab, opened on a house with no car
const rememberedCar = test.extend({
  page: async ({page}, use) => {
    await page.addInitScript(() => localStorage.setItem('home-panel-tab', 'car'));
    await use(page);
  },
});

// the title each pane but Home's opens with (Home's is the header's greeting, #426), in the order of the rail: `<hp-pane-header>`'s heading, from the catalog (the Car's bar names the page "Car" and has the car's own name under it)
const TITLES = {
  en: {
    lights: 'Lights',
    climate: 'Climate',
    weather: 'Weather',
    car: 'Car',
    energy: 'Energy',
    air: 'Air',
    media: 'Media',
    cams: 'Security',
    network: 'Network',
    auto: 'Automations',
    review: 'Review',
  },
  fr: {
    lights: 'Lumières',
    climate: 'Climat',
    weather: 'Météo',
    car: 'Voiture',
    energy: 'Énergie',
    air: 'Air',
    media: 'Médias',
    cams: 'Sécurité',
    network: 'Réseau',
    auto: 'Automatisations',
    review: 'Bilan',
  },
} as const;
// every shown tab's pane opens with one heading, in the header's shadow root (or slotted), whatever the language
const headings = (lang: keyof typeof TITLES) => async (house: House) => {
  await eachShownTab(house, async (tab, pane) => {
    // Home has no header of its own: the greeting is its one title
    if (tab === 'home') return await expect(pane.locator('hp-pane-header')).toHaveCount(0);
    // Climate, Lights, Energy, Car, Media, Air, Weather, Security, the Review and Network are dashboards (spec 44, spec 45): no pane header, the bar's name is the page's one h1
    if (
      tab === 'climate' ||
      tab === 'lights' ||
      tab === 'energy' ||
      tab === 'car' ||
      tab === 'media' ||
      tab === 'air' ||
      tab === 'weather' ||
      tab === 'cams' ||
      tab === 'review' ||
      tab === 'network'
    ) {
      await expect(pane.locator('hp-pane-header')).toHaveCount(0);
      return await expect(pane.getByRole('heading', {level: 1})).toHaveText(TITLES[lang][tab]);
    }
    // any other pane's own header is the first
    await expect(pane.locator('hp-pane-header h2').first(), tab).toHaveText(
      TITLES[lang][tab as keyof (typeof TITLES)['en']],
    );
  });
};

// whether the element itself is shown: not `hidden` and not display:none (its pane may be closed, that is not the question)
const shown = (loc: Locator) =>
  expect.poll(() => loc.evaluate(e => !(e as HTMLElement).hidden && getComputedStyle(e).display !== 'none'));
// the pane is at least 50 px tall; in a house with automations the Automations pane has drawn its flow first
const tallEnough = (withFlows: boolean) => async (tab: string, pane: Locator) => {
  if (tab === 'auto' && withFlows)
    await expect(pane.locator('svg:not([aria-hidden])').first()).toBeVisible({timeout: 10_000});
  expect((await pane.boundingBox())!.height, `${tab} pane height`).toBeGreaterThan(50);
};
// nothing invisible may sit on top of the panel and swallow taps (the v1.19.6 idle overlay did); checked in every house
const homeButtonUncovered = async (house: House) => {
  const covered = await house.root().evaluate(el => {
    const root = el.shadowRoot!,
      b = root.querySelector('[data-tab="home"]')!;
    // the tablet's dock scrolls sideways past eight buttons, and the walk of the tabs leaves it at the last: bring Home back before asking what lies over it
    b.scrollIntoView({block: 'nearest', inline: 'nearest'});
    const x = b.getBoundingClientRect();
    const top = root.elementFromPoint(x.x + x.width / 2, x.y + x.height / 2);
    return !top || !(top === b || b.contains(top));
  });
  expect(covered, 'the Home tab button is covered by another element').toBe(false);
};

test.describe('full house', () => {
  test.use({houseOpts: {cfg: FULL_CFG}});

  test('1 every tab that is shown opens a pane', async ({house}) => {
    await eachShownTab(house, tallEnough(true));
  });

  test('2 the Home tab button is the topmost element at its centre', async ({house}) => {
    await homeButtonUncovered(house);
  });

  test('3 shows who is home, the water heater and the Car tab; Hilo stays out', async ({house}) => {
    tabletOnly();
    await expect(house.root()).toContainText('Alex');
    await house.tab('energy');
    // the water heater is a tile of the page, which opens its card in a sheet; the house has no Hilo, so it has no tile
    await expect(house.root().locator('hp-energy-item[data-key="energy:load:wh"] hp-device-tile')).toBeVisible();
    await expect(house.root().locator('hp-energy-item[data-key="energy:grid"]')).toHaveCount(0);
    await shown(house.root().locator('#rail [data-tab="car"]')).toBe(true);
  });

  // The Weather page's Radar card is an item with a root of its own. It mounts its radar map when the page opens, and the container is written once;
  // a second mount would write it again (and start the radar twice). The roots are watched from the moment they are made.
  test('49 opening the Weather tab draws its Radar card once', async ({house}) => {
    tabletOnly();
    // the page's items exist from the start (a page that is not shown mounts nothing), so the card's root is watched where it is
    const radar = house.root().locator('#hdash-weather > [data-key="weather:radar"]');
    await radar.evaluate(el => {
      const w = window as unknown as {rnotes: number};
      w.rnotes = 0;
      new MutationObserver(records => {
        for (const r of records)
          for (const n of r.addedNodes) if (n instanceof Element && n.classList.contains('rnote')) w.rnotes++;
      }).observe(el.shadowRoot!, {subtree: true, childList: true});
    });
    await house.tab('weather');
    await expect(radar.locator('.rmap .rnote')).toBeVisible();
    // one frame more, in case a second draw was queued behind the first
    await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(await house.page.evaluate(() => (window as unknown as {rnotes: number}).rnotes)).toBe(1);
  });

  // every project sets Reduce Motion; under it a tap changes the tab bar in one step. A highlight that still faded redrew the glass
  // rail for a fifth of a second after the tap, and a screenshot that ended the fade at whatever frame it had reached came out one
  // of two images (#94). A transition or animation reports itself (transitionrun, animationstart) in the frame after it starts.
  test('47 under Reduce Motion, tapping a tab starts no transition or animation in the tab bar', async ({house}) => {
    await house.root().evaluate(el => {
      const started: string[] = [];
      (window as unknown as {started: string[]}).started = started;
      for (const type of ['transitionrun', 'animationstart'])
        el.shadowRoot!.addEventListener(type, e => {
          const t = e.target as HTMLElement,
            what = e instanceof TransitionEvent ? e.propertyName : (e as AnimationEvent).animationName;
          // the rail on a tablet, the bar on a phone; a chart drawing in the pane is not the question here
          if (t.closest('#rail')) started.push(`${t.dataset.tab ?? t.localName} ${type} ${what}`);
        });
    });
    // an animation with a delay reports animationstart only after the delay, so each tap also asks the tab bar for what is queued or running now
    await eachShownTab(house, async tab => {
      const running = await house
        .root()
        .locator('#rail')
        .evaluate(el =>
          el.getAnimations({subtree: true}).map(a => {
            const t = a as CSSAnimation & CSSTransition;
            return `${a.constructor.name} ${t.animationName ?? t.transitionProperty}`;
          }),
        );
      expect(running, `${tab}: animations and transitions in the tab bar after the tap`).toEqual([]);
    });
    // one frame more, so the last tap's events have arrived
    await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(await house.page.evaluate(() => (window as unknown as {started: string[]}).started)).toEqual([]);
  });

  // the glass sheet is captured right after the tap that opens it; under Reduce Motion it appears at once, on a tablet (the pop in) and
  // on a phone (the spring up, and the spring back after a short drag, which is a transition on the same panel) (#101)
  test('48 under Reduce Motion, opening the light sheet starts no transition or animation on the sheet', async ({
    house,
  }) => {
    await openOfficeSheet(house);
    // the sheet is in its element's root, which the locator reaches through the shadow roots
    const left = await house
      .root()
      .locator('#sh-light')
      .evaluate(sheet => {
        const panel = sheet.querySelector(':scope > .panel')!;
        return [sheet, panel].flatMap(e => {
          const c = getComputedStyle(e),
            running = e
              .getAnimations()
              .map(
                a =>
                  `${a.constructor.name} ${(a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty}`,
              ),
            // a transition starts only when a property changes, so what the panel would run on a drag's release counts too
            set =
              c.animationName !== 'none' || c.transitionDuration.split(', ').some(d => parseFloat(d) > 0)
                ? [`${e.className || e.id}: ${c.animationName} ${c.transitionProperty} ${c.transitionDuration}`]
                : [];
          return [...running, ...set];
        });
      });
    expect(left).toEqual([]);
  });

  // The pane's header is <hp-pane-header> (#167): the heading is in its shadow root and comes from the catalog, and the line under
  // it is the guest's, a child of the header in the shell's root that its slot shows.
  test("52 every pane opens with its title as the one heading of its header, and the guest's line under it", async ({
    house,
  }) => {
    await headings('en')(house);
    await eachShownTab(house, async (tab, pane) => {
      // the Climate, Lights, Energy, Car, Media, Air, Weather, Security, Review and Network dashboards have none (the bar is the heading, and their sheets are drawn only
      // while open)
      const headers =
        tab === 'climate' ||
        tab === 'lights' ||
        tab === 'energy' ||
        tab === 'car' ||
        tab === 'media' ||
        tab === 'air' ||
        tab === 'weather' ||
        tab === 'cams' ||
        tab === 'review' ||
        tab === 'network'
          ? 0
          : 1;
      if (tab === 'home') return; // Home's one title is the greeting
      await expect(pane.locator('hp-pane-header > [slot="sub"]'), tab).toHaveCount(headers);
    });
  });

  test('53 the Lights chip stays in its bar and follows the lights: a light going off changes it', async ({house}) => {
    await house.tab('lights');
    const line = house.root().locator('#pane-lights hp-header-bar .chip', {hasText: / on$/});
    await expect(line).toBeVisible();
    const lit = async () => Number(/^(\d+) on/.exec((await line.textContent())?.trim() ?? '')?.[1]);
    const before = await lit();
    expect(before, 'lights on before').toBeGreaterThan(1);
    await house.setState('light.office_1', {state: 'off'});
    await expect.poll(lit).toBe(before - 1);
  });

  test('54 the Car heading is the catalog\'s "Car" where neither the config nor Ford names the car', async ({
    house,
  }) => {
    await house.tab('car');
    const bar = house.root().locator('#pane-car hp-header-bar');
    await expect(bar.getByRole('heading', {level: 1})).toHaveText('Car');
    await expect(bar.locator('.sub')).toHaveCount(0);
  });
});

test.describe('a named car', () => {
  test.use({houseOpts: {cfg: {...FULL_CFG, car: {...FULL_CFG.car, name: 'Roadster'}}}});

  test('55 the Car bar has the name the config gives the car under it', async ({house}) => {
    await house.tab('car');
    const bar = house.root().locator('#pane-car hp-header-bar');
    await expect(bar.getByRole('heading', {level: 1})).toHaveText('Car');
    await expect(bar.locator('.sub')).toHaveText('Roadster');
  });
});

test.describe('bare house', () => {
  test.use({houseOpts: {house: 'bare'}});

  test('4 optional sections stay hidden without their entities', async ({house}) => {
    for (const sel of ['#rail [data-tab="car"]', '#rail [data-tab="climate"]']) {
      await shown(house.root().locator(sel)).toBe(false);
    }
  });

  test('4c the Energy pane draws no card and no tile for what the bare house lacks', async ({house}) => {
    if (isPhone(house)) {
      await house.root().locator('#moretab').click();
      await house.root().locator('#morelist hp-stat-tile[key="energy"] button').click();
      await expect(house.root().locator('#pane-energy')).toBeVisible();
    } else await house.tab('energy');
    await expect(house.root().locator('hp-energy-pane')).toBeAttached();
    await expect(house.root().locator('hp-water-card, hp-hilo-card, hp-stat-tile')).toHaveCount(0);
  });

  // the Home tiles are redrawn whole when their text changes; a hide that ran before the redraw let these show on load and come
  // back after every change, and the glass tiles that moved for them broke the bare-house screenshot
  recordedTest(
    '41 what the bare house lacks never shows, on load or when a change redraws its tiles',
    async ({house}) => {
      await house.tab('home');
      await house.setState('light.living_room_1', {attributes: {brightness: 100}});
      await expect(house.root().locator('#hhome [data-pane="lights"]')).toContainText('39%');
      if (test.info().project.name.startsWith('phone')) {
        // Energy is under More on a phone; its page draws an item for what the house has, and the bare house has none
        await house.root().locator('#moretab').click();
        await house.root().locator('#morelist hp-stat-tile[key="energy"] button').click();
        await expect(house.root().locator('#pane-energy')).toBeVisible();
        await expect(house.root().locator('#pane-energy hp-header-bar')).toBeVisible();
      }
      const shown = await house.page.evaluate(() => (window as unknown as {lackingShown: string[]}).lackingShown);
      expect([...new Set(shown)], 'shown at the end of a task').toEqual([]);
    },
  );

  rememberedCar('4b a remembered tab the house lacks opens Home', async ({house}) => {
    await expect(house.root().locator('#pane-home')).toBeVisible();
    await expect(house.root().locator('#pane-car')).toBeHidden();
    await expect(house.root().locator('#rail [data-tab="home"]')).toHaveAttribute('aria-selected', 'true');
  });

  test('1b every tab that is shown opens a pane', async ({house}) => {
    await eachShownTab(house, tallEnough(false)); // no automations here, so no flow to wait for
  });

  test('2b the Home tab button is the topmost element at its centre', async ({house}) => {
    await homeButtonUncovered(house);
  });
});

// a house with a heat pump and no thermostat: the tab is the Climate descriptor's `available`, which the shell asks at every change (`onAvailability`,
// since #268), so a unit that reports after the first hass shows the tab, as Home's tile
test.describe('a heat pump whose state arrives after the first load', () => {
  test.use({houseOpts: {house: 'bare', cfg: {entities: {heat_pump: 'climate.heat_pump'}}}});

  test('the Climate tab appears when the unit reports', async ({house}) => {
    const tab = house.root().locator('#rail [data-tab="climate"]');
    await shown(tab).toBe(false);
    await house.setState('climate.heat_pump', {
      state: 'heat',
      attributes: {current_temperature: 19.5, temperature: 22},
    });
    await shown(tab).toBe(true);
    await house.tab('climate');
  });
});

// a house whose car reports after the first load: the tab is the Car descriptor's `available` (`findCar`), which the shell asks at every change
// (`onAvailability`, since #268), so the car's tab and Home's tile appear when its sensor does
test.describe('a car whose sensor appears after the first load', () => {
  test.use({houseOpts: {house: 'bare'}});

  test('the Car tab appears when the sensor does', async ({house}) => {
    const tab = house.root().locator('#rail [data-tab="car"]');
    await shown(tab).toBe(false);
    await house.setState('sensor.fordpass_test_soc', {state: '50'});
    await shown(tab).toBe(true);
    await house.tab('car');
    await expect(house.root().locator('#pane-car')).toBeVisible();
  });
});

test.describe('French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr'}});

  test('5 the rail is in French for a French-language user', async ({house}) => {
    tabletOnly();
    await expect(house.root().locator('#rail')).toContainText(/Accueil|Lumières|Climat/);
    await homeButtonUncovered(house);
  });

  // The test house has a closed door, a hall sensor that sees motion and no camera. The line is English fragments joined with
  // " · " and translated as one text node: a part without its own entry stayed English, and the sensor-row form put a colon in
  // it. The whole line is compared, so an English word or a colon left in it fails the test.
  test('42 the Security card on Home reads in French, with no English word and no colon', async ({house}) => {
    await house.tab('home');
    await expect(house.root().locator('#hsec .hh .right')).toHaveText('toutes les portes fermées · mouvement en cours');
  });

  test('42b the Security card on Home reads a wet leak sensor in French, with no colon', async ({house}) => {
    await house.setState('binary_sensor.kitchen_sink_leak', {state: 'on'});
    await house.tab('home');
    await expect(house.root().locator('#hsec .hh .right')).toHaveText('Fuite d’eau · Kitchen sink leak sensor');
  });

  test('43 the Security pane reads in French, with no English word and no colon', async ({house}) => {
    tabletOnly();
    await house.tab('cams');
    const chips = house.root().locator('#pane-cams hp-header-bar .chiprow .chip');
    await expect(chips.first()).toHaveText('Tout est fermé');
    await expect(chips.last()).toHaveText('Mouvement en cours');
  });

  test('56 every pane opens with its title in French, from the catalog', async ({house}) => {
    await headings('fr')(house);
  });

  test('44 the Security line under More on a phone reads in French, with no English word and no colon', async ({
    house,
  }) => {
    phoneOnly();
    await house.root().locator('#moretab').click();
    await expect(house.root().locator('#morelist hp-stat-tile[key="cams"] small')).toHaveText('Fermées · mouv.');
  });
});

test.describe('dark theme', () => {
  test.use({houseOpts: {cfg: FULL_CFG, theme: 'dark'}});

  test('6 every tab opens with no page error', async ({house}) => {
    tabletOnly();
    await expect(house.root().locator('.app'), 'the theme option reached the panel').toHaveAttribute(
      'data-theme',
      'dark',
    );
    await eachShownTab(house, tallEnough(true));
    await homeButtonUncovered(house);
  });
});

test.describe('the Climate detail', () => {
  test.use({houseOpts: {cfg: FULL_CFG}});

  // a thermostat that heats and reports no setpoint: the missing number reads as a dash, as everywhere else in the panel
  test('a room heating with no setpoint says "Heating to –°"', async ({house}) => {
    tabletOnly();
    await house.tab('climate');
    await house.setState('climate.living_room', {attributes: {hvac_action: 'heating', temperature: null}});
    await house.root().locator('#pane-climate hp-climate-item[data-key="thermostat:living_room"] button.tap').click();
    await expect(house.root().locator('#pane-climate hp-climate-detail .big .status')).toHaveText('Heating to –°');
  });
});

// A filled capsule always means a button (#1018): on every tab the screen shows, whatever the header bar, a hero card or the Status popup draws with the capsule's
// style (a fill or an edge and a round end) is a button or a link, or holds one; a fact is plain text with a dot or an icon and no fill and no edge.
// Walks the composed tree (through every shadow root and slot), so a chip drawn by the kit and one a feature slots in the bar are both measured.
import {test, expect, eachShownTab, type House} from './fixtures';
import {FULL_CFG} from './houses';
import {openPopup} from './live';

test.use({houseOpts: {cfg: FULL_CFG}});

/** The capsule-styled elements in the three places that are not controls themselves, each as a line for a report (where, tag and class, its words). */
const capsules = (house: House): Promise<string[]> =>
  house.page.evaluate(() => {
    const HOMES = 'hp-header-bar, hp-hero-card, #attpop';
    const CONTROL =
      'button, a[href], input, select, textarea, [role=button], [role=link], [role=tab], [role=radio], [role=switch], [role=slider], [role=checkbox], [role=tablist], [role=radiogroup]';
    const parentOf = (e: Element): Element | null => {
      if (e.assignedSlot) return e.assignedSlot;
      return e.parentElement ?? (e.getRootNode() as ShadowRoot).host ?? null;
    };
    const within = (e: Element, selector: string): Element | null => {
      for (let up: Element | null = e; up; up = parentOf(up)) if (up.matches(selector)) return up;
      return null;
    };
    const holdsControl = (e: Element): boolean => {
      const walk = (root: ParentNode): boolean => {
        for (const c of root.querySelectorAll('*')) {
          if (c.matches(CONTROL)) return true;
          if (c.shadowRoot && walk(c.shadowRoot)) return true;
        }
        return false;
      };
      return walk(e) || (!!e.shadowRoot && walk(e.shadowRoot));
    };
    const found: string[] = [];
    const visit = (root: Document | ShadowRoot) => {
      for (const e of root.querySelectorAll('*')) {
        if (e.shadowRoot) visit(e.shadowRoot);
        const home = within(e, HOMES);
        if (!home || e === home) continue;
        const r = e.getBoundingClientRect();
        if (r.width < 20 || r.height < 20) continue; // a dot is not a capsule
        const s = getComputedStyle(e);
        const alpha = (c: string) =>
          c.startsWith('rgba') ? Number(c.split(',')[3].replace(')', '')) : c === 'transparent' ? 0 : 1;
        const filled = alpha(s.backgroundColor) > 0 || s.backgroundImage !== 'none';
        const edged = ['Top', 'Right', 'Bottom', 'Left'].every(
          side =>
            parseFloat(s.getPropertyValue(`border-${side.toLowerCase()}-width`)) > 0 &&
            s.getPropertyValue(`border-${side.toLowerCase()}-style`) !== 'none',
        );
        if (!filled && !edged) continue;
        const radius = parseFloat(s.borderTopLeftRadius);
        const round = s.borderTopLeftRadius.endsWith('%') ? radius >= 40 : radius >= r.height / 2 - 1;
        if (!round) continue;
        if (within(e, CONTROL) || holdsControl(e)) continue;
        const where =
          home.localName === 'hp-header-bar' ? 'bar' : home.localName === 'hp-hero-card' ? 'hero' : 'status popup';
        found.push(
          `${where}: ${e.localName}.${e.className} "${(e.textContent ?? '').trim().slice(0, 30)}" ${s.display} ${s.borderTopLeftRadius}`,
        );
      }
    };
    visit(document);
    return found;
  });

test('every filled or bordered capsule in a header bar or a hero card is a button', async ({house}) => {
  const seen: string[] = [];
  const tabs = await eachShownTab(house, async tab => {
    for (const line of await capsules(house)) seen.push(`${tab} ${line}`);
  });
  expect(tabs.length).toBeGreaterThan(2);
  expect(seen).toEqual([]);
});

test('every filled or bordered capsule in the Status popup is a button', async ({house}) => {
  await openPopup(house);
  expect(await capsules(house)).toEqual([]);
});

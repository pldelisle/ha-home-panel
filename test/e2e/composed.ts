// The tabs still drawn as composed panes (spec 44): a subject whose descriptor declares no `dashboard` keeps the shell's header row (the slim row, a hidden h1
// naming the panel) and cannot be arranged. One by one the subjects become dashboards (spec 44's tickets), so the specs that read what such a pane keeps ask the
// page which tab is still one instead of naming it, and have nothing left to check once every tab is a dashboard. Room views, custom pages and the phone's More page are not tabs and are left out.
import type {House} from './fixtures';

/** The key of the first tab, in rail order, whose pane is composed (not Home, not a dashboard), or null when every tab is a dashboard. */
export async function composedTab(house: House): Promise<string | null> {
  const ids = await house
    .root()
    .locator('.panes > section.pane:not(.pane-home):not(.pane-dash):not(#pane-room):not(#pane-page):not(#pane-more)')
    .evaluateAll(panes => panes.map(pane => pane.id));
  const id = ids.find(one => one.startsWith('pane-'));
  return id ? id.slice('pane-'.length) : null;
}

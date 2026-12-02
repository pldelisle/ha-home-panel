// automationsHeader: the header bar of the Automations dashboard (spec 44, Dashboards 12): the badge and the name, the line under it (what runs now, how many are on and off) and two chips, "3 runs today" and "Next 6:00 pm".
// Pattern: a descriptor's `dashboard.header` over the model's `automationsBar` (the words and the figures are the model's) and the page's hub (hub.ts), whose records the chips count: the bar is asked again when they arrive (`BarChangeEvent`).
// Until the runs are read the line is the count of automations and there is no chip: a chip that would say "0 runs" before Home Assistant has answered would be false.
// Must not: read an entity or Home Assistant's records itself (the hub's `data` and the provider are what it reads), word anything (the model does), or hold state.
import type {HeaderBarView, FeatureEnv} from '../../ui/feature.ts';
import {hubFor} from './hub.ts';
import {AUTOMATIONS_COLOR, AUTOMATIONS_ICON} from './identity.ts';
import {automationsBar} from './model.ts';

export function automationsHeader({store}: FeatureEnv): HeaderBarView {
  const {hass, t, fmt, names} = store;
  const hub = hubFor(store);
  const bar = automationsBar({automations: hub.automations(), states: hass?.states ?? {}, now: Date.now()}, hub.data, {
    t,
    fmt,
    names,
  });
  return {icon: AUTOMATIONS_ICON, color: AUTOMATIONS_COLOR, heading: t('auto.title'), ...bar};
}

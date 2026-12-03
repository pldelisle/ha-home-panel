// mountRadar: puts the HACS Weather Radar Card in a container and gives back the two things a caller does with it, update and destroy.
// Pattern: a mount function returning a disposable handle (the shape of a Lit directive's disconnect, Lit docs, Custom directives): the card is a
// third party's element loaded from the household's own Lovelace resource, so it is created and removed by hand in a container Lit binds nothing in (ADR 0016).
// The load waits for the card as it is (a definition already there, one on its way, then the resource's own script with a timeout) and reports it missing only when it never defines its element.
// Must not: draw anything of its own but the failure note, import a card at build time (it may not be installed), or touch the container after destroy.
import type {PanelApi} from '../../core/api.ts';
import type {PanelHass} from '../../core/hass.ts';

const CARD = 'weather-radar-card';
/** Where HACS puts the card when no Lovelace resource names it. */
const FALLBACK_URL = '/hacsfiles/weather-radar-card/weather-radar-card.js';

export interface RadarOptions {
  /** The map's colours follow the theme. */
  dark: boolean;
  /** A narrow window: a shorter map, and a drag on it scrolls the sheet. */
  phone: boolean;
  /** What the card reads at once; `update` gives it the later ones. */
  hass: PanelHass | null;
  /** The one line shown when the card did not load, in the panel's language. */
  failed: string;
}

export interface RadarMount {
  update(hass: PanelHass): void;
  destroy(): void;
}

interface RadarCard extends HTMLElement {
  setConfig(config: object): void;
  hass: PanelHass | null;
}

/** How long a card that is on its way is waited for, in milliseconds: its script is a download, and the household's dashboard may be loading it as well. */
export const LOAD_TIMEOUT_MS = 15_000;
/** Resolves when the element is defined, false after `ms`. */
const defined = (ms: number): Promise<boolean> =>
  new Promise<boolean>(resolve => {
    const timer = setTimeout(() => resolve(false), ms);
    void customElements.whenDefined(CARD).then(() => {
      clearTimeout(timer);
      resolve(true);
    });
  });

/**
 * Loads the card, and waits until it has defined its element. A card is the household's own Lovelace resource: Home Assistant loads it when a
 * dashboard opens, which a custom panel opened first does not trigger, and the dashboard's loader may be running at the same moment. So the panel
 * asks in order: an element already defined is used; otherwise it imports the resource's own URL (then HACS's path) and waits for the definition,
 * with a timeout, since a script that has loaded may define its element a moment later. An import that fails because the element was defined meanwhile
 * (a second definition of one name throws) is not a failure. Only a card that is still not defined after all of it is reported as missing.
 */
export async function loadCard(
  api: Pick<PanelApi, 'lovelaceResources'>,
  timeoutMs: number = LOAD_TIMEOUT_MS,
): Promise<void> {
  if (customElements.get(CARD)) return;
  const resources = await api.lovelaceResources().catch(() => []);
  const urls = [
    ...resources.filter(resource => /\/weather-radar-card[^/]*\.js/.test(resource.url)).map(resource => resource.url),
    FALLBACK_URL,
  ];
  for (const url of [...new Set(urls)]) {
    try {
      await import(/* @vite-ignore */ url);
    } catch (error) {
      // a card defined while the import was running throws on its second definition, and is there all the same
      if (customElements.get(CARD)) return;
      console.warn('home-panel radar', url, error);
      continue;
    }
    if (await defined(timeoutMs)) return;
  }
  throw new Error(`${CARD} did not define its element`);
}

/** The card's configuration: RainViewer, the last two hours, the map's size and what a gesture does, as the legacy panel set it. */
const config = ({dark, phone}: Pick<RadarOptions, 'dark' | 'phone'>) => ({
  type: 'custom:weather-radar-card',
  data_source: 'RainViewer',
  map_style: dark ? 'GreyDark' : 'Grey',
  past_minutes: 120,
  zoom_level: 7,
  height: phone ? '340px' : '440px',
  show_zoom: true,
  show_playback: true,
  show_recenter: true,
  show_scale: true,
  show_snow: true,
  // wheel and (on phones) drag stay with the sheet, so it still scrolls over the map
  disable_wheel_zoom: true,
  disable_scroll: phone,
});

/** Mounts the card in `host` once it has loaded; the handle works at once, and `destroy` before the load finishes mounts nothing. */
export function mountRadar(host: HTMLElement, api: PanelApi, options: RadarOptions): RadarMount {
  let card: RadarCard | null = null;
  let hass = options.hass;
  let gone = false;
  loadCard(api).then(
    () => {
      if (gone) return;
      card = document.createElement(CARD) as RadarCard;
      card.setConfig(config(options));
      card.hass = hass;
      host.replaceChildren(card);
    },
    () => {
      if (gone) return;
      const note = document.createElement('p');
      note.className = 'muted rnote';
      note.textContent = options.failed;
      host.replaceChildren(note);
    },
  );
  return {
    update(next) {
      hass = next;
      if (card) card.hass = next;
    },
    destroy() {
      gone = true;
      card?.remove();
      card = null;
    },
  };
}

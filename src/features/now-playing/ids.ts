// sceneIds: the entity ids the Now Playing scene reads, so the store tells its elements only when one changes.
// Pattern: the provider's id list over the store's public members, after the store's per-element subscription (ADR 0012).
// Must not: read a state's value or the clock, import another feature or the shell, or name an entity id (the house does).
import type {PanelStore} from '../../core/store.ts';
import {nowPlayingIds} from '../../providers/now-playing.ts';

/** Every media player, where the speaker that plays and the television it leaves out are found; none before Home Assistant's first states. */
export function sceneIds({hass}: Pick<PanelStore, 'hass'>): string[] {
  return hass ? nowPlayingIds(hass.states) : [];
}

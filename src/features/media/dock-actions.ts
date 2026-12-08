// mediaDockActions: what a hold on the Media dock button offers (spec 50, ADR 0071): Pause for what plays, then Play for what is paused, at most four.
// Pattern: a pure function over the page's inputs, returning `DockAction` data built from the feature's own commands (ADR 0023); the shell's menu runs them.
// A television that reports only `on` offers nothing: its button cannot say what a press does.
// Must not: send a command, read the store, the clock or the DOM, or draw.
import type {Names} from '../../core/i18n/names.ts';
import type {Messages} from '../../core/i18n/messages.ts';
import type {DockAction} from '../../ui/feature.ts';
import {speakerPlayPause, tvPlayPause} from './commands.ts';
import type {MediaInputs} from './inputs.ts';

/** How many entries the menu lists, the ones that play first. */
export const DOCK_MEDIA = 4;

/** The action's stable id (`media.pause.<entity_id>`), joined and not templated so that it is no computed catalog key. */
const idOf = (play: boolean, entityId: string): string => ['media', play ? 'play' : 'pause', entityId].join('.');

export function mediaDockActions(inputs: MediaInputs, names: Names, t: Messages['t']): DockAction[] {
  const {tv, speakers} = inputs;
  const room = (speaker: MediaInputs['speakers'][number]) => names.name(speaker.areaId, speaker.name);
  const speakerAction = (speaker: MediaInputs['speakers'][number], play: boolean): DockAction => {
    const name = room(speaker);
    return {
      id: idOf(play, speaker.id),
      label: t(play ? 'media.dock.play' : 'media.dock.pause', {name}),
      icon: play ? 'play' : 'pause',
      commands: [speakerPlayPause({id: speaker.id, room: name}, play)],
    };
  };
  const tvAction = (play: boolean): DockAction[] => {
    if (!tv) return [];
    const name = tv.name ?? t(tv.defaultName);
    return [
      {
        id: idOf(play, tv.id),
        label: t(play ? 'media.dock.play' : 'media.dock.pause', {name}),
        icon: play ? 'play' : 'pause',
        commands: [tvPlayPause(tv)],
      },
    ];
  };
  return [
    ...speakers.filter(s => s.state === 'playing').map(s => speakerAction(s, false)),
    ...(tv?.playback === 'playing' ? tvAction(false) : []),
    ...speakers.filter(s => s.state === 'paused').map(s => speakerAction(s, true)),
    ...(tv?.playback === 'paused' ? tvAction(true) : []),
  ].slice(0, DOCK_MEDIA);
}

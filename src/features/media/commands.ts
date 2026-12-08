// The Media commands: what a tap asks Home Assistant for, as `Command` data, and the typed names of the values it holds meanwhile.
// Pattern: Command (Gamma et al.) built by pure functions; the kit's `CommandRunner` sends them, an element holds the value
// each `holds` key names in the panel's overlay store (ADR 0023). The rules are the legacy `tvCmd`, `mpVol` and `phoneCmd`'s Media
// branch, which #218 deleted, and `runScene`, which #220 deleted.
// Must not: send anything, read the store or the clock, or word a string (`done` is a catalog key, the runner words it).
import type {Speaker} from '../../providers/media-players.ts';
import type {Command} from '../../core/commands.ts';
import {overlayKey} from '../../core/overlay-key.ts';
import {sceneOn} from '../../providers/scenes.ts';
import type {TvInputs} from '../../providers/tv-source.ts';

/** The overlay keys, one function per held value: a typo is a compile error, and two kinds of value never share a key. */
export const K = {
  /** The television's, a routine's: on or off. */
  on: overlayKey('on'),
  mute: overlayKey('mute'),
  /** A speaker's state: `playing` or `paused`. */
  state: overlayKey('st'),
  /** A speaker's volume, from 0 to 1. */
  volume: overlayKey('vol'),
  /** A scene that was just run. */
  ran: overlayKey('ran'),
  /** A speaker's shuffle: true or false. */
  shuffle: overlayKey('shuf'),
  /** A speaker's repeat: `off`, `all` or `one`. */
  repeat: overlayKey('rep'),
  /** A speaker's group: the ids it plays with, itself first. */
  group: overlayKey('grp'),
  /** The television's input or app. */
  source: overlayKey('src'),
} as const;

/** How long a scene shows as run: the legacy panel's "Done" for four seconds. */
export const SCENE_RAN_MS = 4000;

/** How long a tap on the television holds its value: the legacy `tvCmd`'s fifteen seconds (other controls hold twenty). */
export const TV_HOLD_MS = 15_000;

const player = (service: string, id: string, data: Record<string, unknown> = {}): Command => ({
  domain: 'media_player',
  service,
  data: {entity_id: id, ...data},
});

/** Turns the television on, with a second try by its wake-on-LAN button when the house has one, or off. */
export function tvPower(tv: Pick<TvInputs, 'id' | 'wakeButton'>, on: boolean): Command {
  const held = [K.on(tv.id)];
  if (!on) return {...player('turn_off', tv.id), holds: held, done: {key: 'media.tvTurnedOff'}};
  const turnOn: Command = {...player('turn_on', tv.id), holds: held, done: {key: 'media.tvTurningOn'}};
  return tv.wakeButton
    ? {...turnOn, fallback: {domain: 'button', service: 'press', data: {entity_id: tv.wakeButton}}}
    : turnOn;
}

export const tvVolume = (tv: Pick<TvInputs, 'id'>, direction: 'up' | 'down'): Command =>
  player(direction === 'up' ? 'volume_up' : 'volume_down', tv.id);

export const tvMute = (tv: Pick<TvInputs, 'id'>, muted: boolean): Command => ({
  ...player('volume_mute', tv.id, {is_volume_muted: muted}),
  holds: [K.mute(tv.id)],
});

export const tvPlayPause = (tv: Pick<TvInputs, 'id'>): Command => player('media_play_pause', tv.id);

/** Plays or pauses a speaker, and says which one by the room its card shows (`SpeakerView.room`, which model.ts imports this module for, so the shape is written here), not the entity's own name. */
export const speakerPlayPause = (speaker: Pick<Speaker, 'id'> & {room: string}, play: boolean): Command => ({
  ...player(play ? 'media_play' : 'media_pause', speaker.id),
  holds: [K.state(speaker.id)],
  done: {key: play ? 'media.speakerPlaying' : 'media.speakerPaused', values: {name: speaker.room}},
});

export const speakerSkip = (speaker: Pick<Speaker, 'id'>, direction: 'next' | 'previous'): Command =>
  player(direction === 'next' ? 'media_next_track' : 'media_previous_track', speaker.id);

/** A volume as a player takes it: kept in 0 to 1 and to two decimals, as the legacy `mpVol` did; Math.max(0, …) turns a -0 into 0. The command boundary's own guard: the stepper rounds and clamps too (`stepBy`), but a command may be built from any level. */
const volumeLevel = (level: number): number => Math.min(1, Math.max(0, Math.round(level * 100) / 100));

/** Sets a speaker's volume at `volumeLevel(level)`; silent, the element debounces it. */
export const speakerVolume = (speaker: Pick<Speaker, 'id'>, level: number): Command => ({
  ...player('volume_set', speaker.id, {volume_level: volumeLevel(level)}),
  holds: [K.volume(speaker.id)],
});

export const runScene = (id: string, name: string): Command => ({...sceneOn(id, name), holds: [K.ran(id)]});

/** Turns a routine (a mode of the config) on or off. */
export const setMode = (id: string, on: boolean, name: string): Command => ({
  domain: 'input_boolean',
  service: on ? 'turn_on' : 'turn_off',
  data: {entity_id: id},
  holds: [K.on(id)],
  done: {key: on ? 'media.modeOn' : 'media.modeOff', values: {name}},
});

// The player's and the remote's commands (spec 53).

/** Turns a speaker's shuffle on or off. */
export const speakerShuffle = (speaker: Pick<Speaker, 'id'>, on: boolean): Command => ({
  ...player('shuffle_set', speaker.id, {shuffle: on}),
  holds: [K.shuffle(speaker.id)],
});

/** Sets a speaker's repeat: `off`, `all` or `one`. */
export const speakerRepeat = (speaker: Pick<Speaker, 'id'>, repeat: 'off' | 'all' | 'one'): Command => ({
  ...player('repeat_set', speaker.id, {repeat}),
  holds: [K.repeat(speaker.id)],
});

/** Adds speakers to what this speaker plays (`media_player.join`). */
export const speakerJoin = (speaker: Pick<Speaker, 'id'>, members: readonly string[]): Command => ({
  ...player('join', speaker.id, {group_members: [...members]}),
  holds: [K.group(speaker.id)],
});

/** Takes speakers out of the group they play in (`media_player.unjoin`); the leader's held group is released with them. */
export const speakerUnjoin = (leader: Pick<Speaker, 'id'>, members: readonly string[]): Command => ({
  domain: 'media_player',
  service: 'unjoin',
  data: {entity_id: [...members]},
  holds: [K.group(leader.id)],
});

/** Plays a speaker from one of its sources. */
export const speakerSource = (speaker: Pick<Speaker, 'id'>, source: string): Command =>
  player('select_source', speaker.id, {source});

/** Turns a speaker off. */
export const speakerOff = (speaker: Pick<Speaker, 'id'>): Command => ({
  ...player('turn_off', speaker.id),
  holds: [K.state(speaker.id)],
});

/** Switches the television to an input or an app its source list names. */
export const tvSource = (tv: Pick<TvInputs, 'id'>, source: string): Command => ({
  ...player('select_source', tv.id, {source}),
  holds: [K.source(tv.id)],
});

/** Opens an app on the television by its id, for a set whose source list does not name its apps. */
export const tvApp = (tv: Pick<TvInputs, 'id'>, app: {name: string; id: string}): Command => ({
  ...player('play_media', tv.id, {media_content_type: 'app', media_content_id: app.id}),
  holds: [K.source(tv.id)],
});

/** Presses one key of the television's remote (`remote.send_command`). */
export const tvKey = (remote: string, key: string): Command => ({
  domain: 'remote',
  service: 'send_command',
  data: {entity_id: remote, command: key},
});

/** Sets the television's volume, from 0 to 1. */
export const tvVolumeSet = (tv: Pick<TvInputs, 'id'>, level: number): Command => ({
  ...player('volume_set', tv.id, {volume_level: volumeLevel(level)}),
  holds: [K.volume(tv.id)],
});

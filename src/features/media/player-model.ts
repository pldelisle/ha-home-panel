// playerView and remoteView: a speaker's player and the television's remote (spec 53), as the strings and flags `<hp-player>` and `<hp-tv-remote>` draw; groupLevel and shiftGroup, the group volume's rules.
// Pattern: a pure view-model function, a humble object's other half (Meszaros, Fowler), beside `mediaModel`: it reads no clock, no `hass` and no store, words every message through `deps.t`, and reads a held
// value through `deps.overlay`. A control is in the view only when the player says it supports it (`supported_features`, Home Assistant's `MediaPlayerEntityFeature`), so the elements draw no button that does nothing.
// Must not: import the DOM, the kit or the shell, send a command, or hold text the household reads (a catalog key says it).
import type {Overlay} from '../../ui/overlay-store.ts';
import {K} from './commands.ts';
import type {MediaInputs, SpeakerInputs} from './inputs.ts';
import {
  speakerIcon,
  speakerView,
  tvView,
  type MediaModelDeps,
  type SpeakerIcon,
  type SpeakerView,
  type TvView,
} from './model.ts';
import type {RemoteKey, TvInputs} from '../../providers/tv-source.ts';

// Home Assistant's `MediaPlayerEntityFeature` bits the player and the remote read
const VOLUME_SET = 4;
const VOLUME_MUTE = 8;
const TURN_OFF = 256;
const VOLUME_STEP = 1024;
const SELECT_SOURCE = 2048;
const SHUFFLE_SET = 32768;
const REPEAT_SET = 262144;
const GROUPING = 524288;

/** A speaker of the switch or the group menu: its id and the room it goes by. */
export interface PlayerPeer {
  id: string;
  room: string;
}

/** A speaker of the group's volume list, with its own level. */
export interface PlayerMember extends PlayerPeer {
  /** 0 to 1, or null when it reports none. */
  level: number | null;
  label: string;
}

/** A speaker the group menu offers: checked while it plays with this one. */
export interface PlayerJoinable extends PlayerPeer {
  checked: boolean;
}

export interface PlayerView {
  speaker: SpeakerView;
  /** The sheet's heading: the speaker's room. */
  room: string;
  /** The other speakers, for the switch menu; empty when the house has one. */
  /** The other speakers the switch menu offers, each with its device's icon. */
  others: (PlayerPeer & {icon: SpeakerIcon})[];
  /** The chip beside the heading while it plays in a group ("Office", "Office + 1"), else null; `groupWith` names every room for a screen reader. */
  groupChip: string | null;
  groupWith: string;
  /** It plays with others. */
  grouped: boolean;
  /** Every speaker of its group, itself first: the volume's expanded list. */
  members: PlayerMember[];
  /** The group menu's speakers, or null when this player cannot group. */
  joinable: PlayerJoinable[] | null;
  /** The More menu: its sources and Turn off, or null when it has neither. */
  more: {sources: Array<{name: string; chosen: boolean}>; turnOff: boolean} | null;
  shuffle: {on: boolean; label: string} | null;
  repeat: {mode: 'off' | 'all' | 'one'; next: 'off' | 'all' | 'one'; label: string} | null;
  /** The slider's level (the group's average when grouped), its text, or null when it has no volume to set. */
  volume: {level: number; text: string; label: string} | null;
  labels: {
    switch: string;
    group: string;
    more: string;
    turnOff: string;
    sources: string;
    nothing: string;
    eachVolume: string;
    ungroup: string;
  };
}

/** The group's level: the average of its members' levels, those that report one; null when none does. */
export function groupLevel(levels: ReadonlyArray<number | null>): number | null {
  const known = levels.filter((level): level is number => level !== null);
  return known.length ? known.reduce((sum, level) => sum + level, 0) / known.length : null;
}

/**
 * The members' levels after the group's slider moved to `target`: each moves by the same amount, kept in 0 to 1, so their
 * balance stays as it was until one reaches an end. A member that reports no level takes the target.
 */
export function shiftGroup(
  members: ReadonlyArray<{id: string; level: number | null}>,
  target: number,
): Array<{id: string; level: number}> {
  const from = groupLevel(members.map(member => member.level)) ?? target;
  const delta = target - from;
  return members.map(({id, level}) => ({
    id,
    level: Math.min(1, Math.max(0, Math.round(((level ?? from) + delta) * 100) / 100)),
  }));
}

const NEXT_REPEAT = {off: 'all', all: 'one', one: 'off'} as const;

/** The ids a speaker plays with, itself first, a held group before what the player says. */
const groupOf = (speaker: SpeakerInputs, overlay: Overlay): string[] => {
  const ids = overlay(K.group(speaker.id), speaker.groupMembers);
  return ids.length > 1 ? [speaker.id, ...ids.filter(id => id !== speaker.id)] : [speaker.id];
};

/** The player of the speaker `id`, or null when the house has no such speaker. */
export function playerView(inputs: MediaInputs, id: string, deps: MediaModelDeps): PlayerView | null {
  const speaker = inputs.speakers.find(candidate => candidate.id === id);
  if (!speaker) return null;
  const {t, overlay, names} = deps;
  const view = speakerView(speaker, deps);
  const can = (bit: number) => view.available && (speaker.features & bit) === bit;
  const roomOf = (other: string): string => {
    const known = inputs.speakers.find(candidate => candidate.id === other);
    return known ? names.name(known.areaId, known.name) : names.name(other);
  };
  const group = groupOf(speaker, overlay);
  const grouped = group.length > 1;
  const otherRooms = group.slice(1).map(roomOf);
  const levelOf = (member: string): number | null => {
    const known = inputs.speakers.find(candidate => candidate.id === member);
    return overlay(K.volume(member), known?.volume ?? null);
  };
  const members = group.map(member => ({
    id: member,
    room: roomOf(member),
    level: levelOf(member),
    label: t('media.volumeOf', {room: roomOf(member)}),
  }));
  const shuffle = overlay(K.shuffle(speaker.id), speaker.shuffle);
  const repeat = overlay(K.repeat(speaker.id), speaker.repeat) ?? 'off';
  const level = grouped ? groupLevel(members.map(member => member.level)) : view.volume ? view.volume.level : null;
  const percent = Math.round((level ?? 0) * 100) + 0;
  const sources = can(SELECT_SOURCE) ? speaker.sources.map(name => ({name, chosen: name === speaker.source})) : [];
  return {
    speaker: view,
    room: view.room,
    others: inputs.speakers
      .filter(candidate => candidate.id !== speaker.id)
      .map(candidate => ({
        id: candidate.id,
        room: names.name(candidate.areaId, candidate.name),
        icon: speakerIcon(candidate.device),
      })),
    groupChip: grouped ? t('media.player.groupChip', {first: otherRooms[0], more: otherRooms.length - 1}) : null,
    groupWith: grouped ? t('media.player.groupWith', {rooms: otherRooms.join(', ')}) : '',
    grouped,
    members,
    joinable: can(GROUPING)
      ? inputs.speakers
          .filter(
            candidate =>
              candidate.id !== speaker.id && candidate.available && (candidate.features & GROUPING) === GROUPING,
          )
          .map(candidate => ({
            id: candidate.id,
            room: names.name(candidate.areaId, candidate.name),
            checked: group.includes(candidate.id),
          }))
      : null,
    more: sources.length || can(TURN_OFF) ? {sources, turnOff: can(TURN_OFF)} : null,
    shuffle: can(SHUFFLE_SET) ? {on: shuffle === true, label: t('media.player.shuffle')} : null,
    repeat: can(REPEAT_SET)
      ? {
          mode: repeat,
          next: NEXT_REPEAT[repeat],
          label: t(repeat === 'one' ? 'media.player.repeatOne' : 'media.player.repeat'),
        }
      : null,
    volume:
      can(VOLUME_SET) && level !== null
        ? {
            level,
            text: grouped ? t('media.player.volumeGroup', {percent}) : t('media.percent', {percent}),
            label: grouped ? t('media.player.groupVolume') : t('media.volumeOf', {room: view.room}),
          }
        : null,
    labels: {
      switch: t('media.player.switch'),
      group: t('media.player.group'),
      more: t('media.player.more'),
      turnOff: t('media.player.turnOff'),
      sources: t('media.player.sources'),
      nothing: t('media.player.nothing'),
      eachVolume: t('media.player.eachVolume'),
      ungroup: t('media.player.ungroup'),
    },
  };
}

/** A chip of the remote's apps: what it opens, by a name of the source list or by an app id. */
export interface RemoteApp {
  name: string;
  chosen: boolean;
  open: {kind: 'source'; source: string} | {kind: 'app'; id: string};
}

export interface RemoteView {
  tv: TvView;
  /** What is on: the title, else the input, else the status. */
  line: string;
  picture: string | null;
  /** The card's slider, while the set is on and can set a level it reports; else null. */
  slider: {level: number; label: string} | null;
  /** The `−  level  +` stepper, when the set steps or sets its volume (else null): the percent when the set reports one, else a Mute toggle between the buttons. */
  stepper: {
    text: string | null;
    muteShown: boolean;
    label: string;
    down: string;
    up: string;
    mute: string;
    muted: string;
  } | null;
  /** The inputs (two or more) as a segmented control, else empty. */
  inputs: Array<{name: string; chosen: boolean}>;
  apps: RemoteApp[];
  /** The remote's keys, each with its name for a screen reader and the key name to send; null when the set has no remote the panel can drive. */
  keys: {remote: string; names: Record<RemoteKey, string>; send: Record<RemoteKey, string>} | null;
  labels: {input: string; apps: string; navigation: string};
}

/** The entries of a source list that are inputs (the TV's tuner, HDMI, AV…); the rest are apps. */
const INPUT = /^(tv|live\s*tv|hdmi|av|component|composite|usb|antenna|cable|dtv|atv|pc|dvi|vga|scart|input)\b/i;
export const isInput = (source: string): boolean => INPUT.test(source.trim());

/** The television's remote, or null when the house has no television. */
export function remoteView(inputs: MediaInputs, deps: MediaModelDeps): RemoteView | null {
  const tv: TvInputs | null = inputs.tv;
  if (!tv) return null;
  const {t, overlay} = deps;
  const view = tvView(tv, deps);
  const can = (bit: number) => (tv.features & bit) === bit;
  const source = overlay(K.source(tv.id), tv.rawSource);
  const level = overlay(K.volume(tv.id), tv.volume);
  const percent = Math.round((level ?? 0) * 100) + 0;
  const listed = tv.sources.filter(entry => !isInput(entry));
  const apps: RemoteApp[] = listed.length
    ? listed.map(name => ({name, chosen: view.on && name === source, open: {kind: 'source', source: name}}))
    : tv.apps.map(app => ({
        name: app.name,
        chosen: view.on && (source === app.name || source === app.id),
        open: {kind: 'app', id: app.id},
      }));
  const inputs_ = tv.sources.filter(isInput);
  return {
    tv: view,
    line: (view.on && (tv.title ?? (view.sourceLabel || null))) || view.status,
    picture: view.on ? tv.picture : null,
    slider: view.on && can(VOLUME_SET) && level !== null ? {level, label: t('media.remote.volume')} : null,
    stepper: !(can(VOLUME_STEP) || can(VOLUME_SET))
      ? null
      : {
          text: level !== null && view.on ? t('media.percent', {percent}) : null,
          muteShown: level === null && can(VOLUME_MUTE),
          label: t('media.remote.volume'),
          down: t('media.volumeDown'),
          up: t('media.volumeUp'),
          mute: t('media.mute'),
          muted: t('media.remote.muted'),
        },
    inputs:
      can(SELECT_SOURCE) && inputs_.length > 1 ? inputs_.map(name => ({name, chosen: view.on && name === source})) : [],
    apps,
    keys:
      tv.remote && tv.keys
        ? {
            remote: tv.remote,
            send: {...tv.keys},
            names: {
              up: t('media.remote.up'),
              down: t('media.remote.down'),
              left: t('media.remote.left'),
              right: t('media.remote.right'),
              ok: t('media.remote.ok'),
              back: t('media.remote.back'),
              home: t('media.remote.home'),
            },
          }
        : null,
    labels: {input: t('media.remote.input'), apps: t('media.remote.apps'), navigation: t('media.remote.navigation')},
  };
}

// The header's twenty-six Status checks: one named pure rule each over `LiveInputs`: an alarm going off first (spec 31, the panel's strongest
// attention), a leak sensor that is wet, the legacy `attention()`'s fourteen in its order, then the network's five (the four areas of the home health bridge, and the
// UniFi equipment that is offline where there is no bridge, spec 28), then the house's own monitoring (its alerts and its security digest), then Home Assistant's own health for an admin (repairs, updates to install and the automatic backup, spec 49), and the fold.
// Pattern: Chain of Responsibility in its collecting form (Gamma et al.): `CHECKS` is the chain and `runChecks` asks every link,
// keeping each item and each "all is well" phrase in chain order; a link that returns null does not apply to this house.
// The four health areas map the rules' phases (spec 28, "The checks"): Problem is a red item per issue, Warning an amber one, Unknown one amber item for the area,
// Checking and Maintenance nothing, Recovering and Healthy a clear phrase; an area the house's rules lack is null. The rules decide what is a fault: the panel re-derives no threshold.
// Must not: import a feature, read the clock or the states (everything comes through `readLive`), change a threshold (the
// thresholds are copies of the legacy `attention()`'s, which #256 deleted), word an issue but through `issueWords`, show the home server (nothing about the NAS is shown), list a device twice (the bridge's scope silences `unifiDeviceOffline`), show Upkeep to anyone but an admin, or count a device's firmware as an update of Home Assistant's own.
import {HOUR_MS, MINUTE_MS} from '../../core/figures.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import type {MessageKey} from '../../core/i18n/en.ts';
import {heatPumpName} from '../../core/i18n/heat-pump-name.ts';
import {issueWords} from '../../core/i18n/issue-words.ts';
import {roomName, type RoomNameDeps} from '../../core/i18n/room-name.ts';
import {wetLeaks} from '../../devices/leaks.ts';
import type {HealthIssue, ScopeKey} from '../../providers/home-health.ts';
import {backupLate} from '../../providers/upkeep.ts';
import type {FeatureKey} from '../../ui/feature.ts';
import type {LiveInputs} from './inputs.ts';

export interface CheckItem {
  level: 'crit' | 'warn';
  title: string;
  line: string;
  /** Unique in the popup's list: the check's key, with the sensor's id for a check that names one sensor per item. */
  key: string;
  /** A page of Home Assistant's own (`/config/repairs`): the row is a link to it, opened in the top window (spec 49). Absent: the row leads nowhere. */
  href?: string;
  /** Where a tap on the item goes (spec 28, #299): the tab it asks the shell for. Absent, the item is words only. */
  go?: {tab: FeatureKey};
}

/** What one link says: an item, several (one per sensor), and the phrase it says when all is well; any of them may be absent. */
export interface CheckResult {
  item?: CheckItem;
  items?: CheckItem[];
  clear?: string;
}

/** The catalog, the formats and, for the thermostats' names, the names and the language. */
export interface CheckDeps extends RoomNameDeps {
  fmt: Formatters;
}

export interface Check {
  key: string;
  /** Null: this check does not apply to this house (its integration is absent), so it shows no item and no phrase. */
  run(inputs: LiveInputs, deps: CheckDeps): CheckResult | null;
}

/** The pages of Home Assistant's Settings the Upkeep items lead to: its frontend's config panel routes `repairs`, `updates` and `backup`. */
export const HA_REPAIRS_PATH = '/config/repairs';
export const HA_UPDATES_PATH = '/config/updates';
export const HA_BACKUPS_PATH = '/config/backup';

/** The Hydro-Québec balance is stale after this long without an update. */
export const HYDRO_QUEBEC_STALE_MS = 36 * HOUR_MS;
/** A door open for longer than this is a warning. */
export const DOOR_OPEN_MS = 10 * MINUTE_MS;

/** An alarm panel going off: a red item per alarm, first in the pill and the popup (spec 31). A house with no alarm has no such check. */
export const alarmTriggered: Check = {
  key: 'alarmTriggered',
  run: ({alarms}, {t}) => {
    if (!alarms.length) return null;
    return {
      items: alarms
        .filter(alarm => alarm.state === 'triggered')
        .map(alarm => ({
          level: 'crit',
          key: `alarmTriggered:${alarm.id}`,
          title: t('live.alarmTriggered', {name: alarm.name}),
          line: t('live.alarmTriggeredLine'),
        })),
    };
  },
};

/** A leak sensor that is wet: a red item per sensor, second in the pill and the popup, until it is dry (spec 31). A house with no leak sensor has no such check. */
export const leakWet: Check = {
  key: 'leakWet',
  run: ({leaks}, {t}) => {
    if (!leaks.length) return null;
    return {
      items: wetLeaks(leaks).map(leak => ({
        level: 'crit',
        key: `leakWet:${leak.id}`,
        title: t('live.leakWet', {name: leak.name}),
        line: t('live.leakWetLine'),
      })),
    };
  },
};

export const hydroQuebecStale: Check = {
  key: 'hydroQuebecStale',
  run: ({hydroQuebec, now}, {t}) => {
    if (!hydroQuebec?.balancePresent) return null;
    const {balanceUpdated} = hydroQuebec;
    if (balanceUpdated === null || now - balanceUpdated > HYDRO_QUEBEC_STALE_MS)
      return {item: {level: 'warn', key: 'hydroQuebecStale', title: t('live.hqStale'), line: t('live.hqStaleLine')}};
    return {clear: t('live.hqUpdating')};
  },
};

/** A heat pump that is unavailable: a red item per unit. */
export const heatPumpOffline: Check = {
  key: 'heatPumpOffline',
  run: ({heatPumps}, deps) => {
    const {t} = deps;
    const pumps = heatPumps.filter(pump => pump.present);
    if (!pumps.length) return null;
    const offline = pumps.filter(pump => !pump.available);
    if (!offline.length) return {clear: t('live.heatPumpOnline', {n: pumps.length})};
    return {
      items: offline.map(pump => ({
        level: 'crit',
        key: `heatPumpOffline:${pump.id}`,
        title: t('live.heatPumpOffline', {name: heatPumpName(pump, heatPumps, deps)}),
        line:
          pump.brand === null
            ? t('live.heatPumpOfflineLineNoMaker')
            : t('live.heatPumpOfflineLine', {brand: pump.brand}),
      })),
    };
  },
};

export const hiloGatewayOffline: Check = {
  key: 'hiloGatewayOffline',
  run: ({hilo: {gateway}}, {t}) => {
    if (!gateway) return null;
    if (gateway.on && !gateway.disconnected) return {clear: t('live.gatewayOnline')};
    return {
      item: {
        level: 'crit',
        key: 'hiloGatewayOffline',
        title: t('live.gatewayOffline'),
        line: t('live.gatewayOfflineLine'),
      },
    };
  },
};

export const thermostatsNotReporting: Check = {
  key: 'thermostatsNotReporting',
  run: ({power}, deps) => {
    const present = power.rooms.filter(room => room.present);
    if (!present.length) return null;
    const down = present.filter(room => !room.available).map(room => roomName(room, deps));
    if (!down.length) return {};
    return {
      item: {
        level: 'warn',
        key: 'thermostatsNotReporting',
        title: deps.t('live.thermostatsNotReporting', {n: down.length}),
        line: down.join(', '),
      },
    };
  },
};

export const criticalPeak: Check = {
  key: 'criticalPeak',
  run: ({hydroQuebec}, {t}) => {
    if (!hydroQuebec) return null;
    if (hydroQuebec.peakNow)
      return {
        item: {level: 'crit', key: 'criticalPeak', title: t('live.peakInProgress'), line: t('live.peakInProgressLine')},
      };
    if (hydroQuebec.peakUpcoming)
      return {item: {level: 'warn', key: 'criticalPeak', title: t('live.peakComing'), line: t('live.peakComingLine')}};
    return hydroQuebec.peakReporting ? {clear: t('live.noPeak')} : {};
  },
};

export const weatherWarnings: Check = {
  key: 'weatherWarnings',
  run: ({weatherWarnings: n}, {t}) => {
    if (n === null) return null;
    if (n === 0) return {clear: t('live.noWeatherAlerts')};
    return {
      item: {
        level: 'warn',
        key: 'weatherWarnings',
        title: t('live.weatherWarning'),
        line: t('live.weatherWarningLine', {n}),
      },
    };
  },
};

export const tirePressureLow: Check = {
  key: 'tirePressureLow',
  run: ({car}, {t}) => {
    if (!car) return null;
    if (!car.tiresLow) return {};
    return {
      item: {
        level: 'warn',
        key: 'tirePressureLow',
        title: t('live.tirePressureLow'),
        line: t('live.tirePressureLowLine'),
      },
    };
  },
};

export const carUnlocked: Check = {
  key: 'carUnlocked',
  run: ({car}, {t}) => {
    if (!car) return null;
    if (car.lockState === null) return {};
    if (car.lockState !== 'unlocked') return {clear: t('live.carLocked')};
    return {item: {level: 'warn', key: 'carUnlocked', title: t('live.carUnlocked'), line: t('live.carUnlockedLine')}};
  },
};

export const carNotReporting: Check = {
  key: 'carNotReporting',
  run: ({car}, {t}) => {
    if (!car) return null;
    if (car.socReporting) return {};
    return {
      item: {
        level: 'warn',
        key: 'carNotReporting',
        title: t('live.carNotReporting'),
        line: t('live.carNotReportingLine'),
      },
    };
  },
};

export const doorOpenTenMinutes: Check = {
  key: 'doorOpenTenMinutes',
  run: ({sensors, now}, {t, fmt}) => {
    const doors = sensors.filter(sensor => sensor.kind === 'door');
    if (!doors.length) return null;
    return {
      items: doors
        .filter(door => door.on && now - door.since > DOOR_OPEN_MS)
        .map(door => ({
          level: 'warn',
          key: `door:${door.id}`,
          title: t('live.doorOpen', {name: door.name}),
          line: t('live.openFor', fmt.ago(door.since, now)),
        })),
    };
  },
};

export const sensorOffline: Check = {
  key: 'sensorOffline',
  run: ({sensors}, {t}) => {
    if (!sensors.length) return null;
    return {
      items: sensors
        .filter(sensor => !sensor.available)
        .map(sensor => ({
          level: 'warn',
          key: `offline:${sensor.id}`,
          title: t('live.sensorOffline', {name: sensor.name}),
          line: t('live.sensorOfflineLine'),
        })),
    };
  },
};

export const sensorBatteryLow: Check = {
  key: 'sensorBatteryLow',
  run: ({sensors, batteryLow}, {t}) => {
    if (!sensors.length) return null;
    return {
      items: sensors.flatMap(sensor =>
        sensor.battery !== null && sensor.battery <= batteryLow
          ? [
              {
                level: 'warn' as const,
                key: `battery:${sensor.id}`,
                title: t('live.batteryLow', {name: sensor.name}),
                line: t('live.batteryLeft', {n: Math.round(sensor.battery)}),
              },
            ]
          : [],
      ),
    };
  },
};

export const doorsClosed: Check = {
  key: 'doorsClosed',
  run: ({sensors}, {t}) => {
    const doors = sensors.filter(sensor => sensor.kind === 'door');
    if (!doors.length) return null;
    return doors.some(door => door.on) ? {} : {clear: t('live.doorsClosed')};
  },
};

export const wallboxOffline: Check = {
  key: 'wallboxOffline',
  run: ({wallbox}, {t}) => {
    if (!wallbox.statusPresent) return null;
    if (wallbox.status !== null) return {};
    return {
      item: {level: 'warn', key: 'wallboxOffline', title: t('live.wallboxOffline'), line: t('live.wallboxOfflineLine')},
    };
  },
};

/** The four areas the bridge's rules judge, with the scope each reads, the word that names it and the part it plays in "Can't check ... right now". */
const AREAS = {
  internet: {scope: 'internet', word: 'live.check.health.internet'},
  dns: {scope: 'dns', word: 'live.check.health.dns'},
  network: {scope: 'unifi', word: 'live.check.health.network'},
  adBlocking: {scope: 'pihole', word: 'live.check.health.adBlocking'},
} as const satisfies Record<string, {scope: ScopeKey; word: MessageKey}>;
type Area = keyof typeof AREAS;

/** Where the network's items lead: the Network tab, where the equipment, the internet and the rules' issues are told in full. */
const NETWORK_TAB = {tab: 'network'} as const satisfies NonNullable<CheckItem['go']>;

/** An issue's line: its words and how long it has stood. The rules' age when it is a number, else how long the area has been where it is; no age when neither is known. */
function issueLine(issue: HealthIssue, area: string, since: number | null, now: number, {t, fmt}: CheckDeps): string {
  const words = issueWords(issue.issue, issue.component || area, t);
  const ageMs = issue.ageS !== null ? issue.ageS * 1000 : since !== null ? Math.max(0, now - since) : null;
  if (ageMs === null) return words;
  return t(issue.phase === 'problem' ? 'live.check.health.problemFor' : 'live.check.health.warningFor', {
    line: words,
    d: fmt.durationShort(ageMs),
  });
}

/**
 * One area of the house's health as a link of the chain. Null where the bridge or the area's scope is absent. The scope's number says Healthy, Checking, Warning,
 * Unknown or Problem; Recovering and Maintenance come only from an issue's phase, so a quiet scope with a recovering issue says "recovering".
 */
function healthCheck(key: string, area: Area): Check {
  const {scope, word} = AREAS[area];
  return {
    key,
    run: (inputs, deps) => {
      const reading = inputs.health?.scopes[scope];
      if (!inputs.health || !reading) return null;
      const {t} = deps;
      const name = t(word);
      const issues = inputs.health.issues.filter(issue => issue.scope === scope);
      const item = (level: CheckItem['level'], itemKey: string, line: string): CheckItem => ({
        level,
        key: itemKey,
        title: name,
        line,
        go: NETWORK_TAB,
      });
      const cantCheck = () => item('warn', `health:unknown:${scope}`, t('live.check.health.cantCheck', {area}));
      if (reading.state === 'unknown') return {items: [cantCheck()]};
      const items: CheckItem[] = [];
      for (const issue of issues) {
        if (issue.phase !== 'problem' && issue.phase !== 'warning') continue;
        items.push(
          item(
            issue.phase === 'problem' ? 'crit' : 'warn',
            `health:${issue.issue}:${issue.component}`,
            issueLine(issue, name, reading.since, inputs.now, deps),
          ),
        );
      }
      // Unknown is one item for the whole area, however many issues are unknown
      if (issues.some(issue => issue.phase === 'unknown')) items.push(cantCheck());
      // a scope whose number says Problem or Warning with no issue to say why (the two polls disagree for a moment) still counts, as an area that needs a look
      if (!items.length && (reading.state === 'problem' || reading.state === 'warning'))
        items.push(
          item(reading.state === 'problem' ? 'crit' : 'warn', `health:other:${scope}`, issueWords('other', name, t)),
        );
      if (items.length) return {items};
      if (issues.some(issue => issue.phase === 'recovering'))
        return {clear: t('live.check.health.recovering', {area: name})};
      // the rules are still confirming, or a routine job runs: nothing to say
      if (
        reading.state === 'checking' ||
        issues.some(issue => issue.phase === 'checking' || issue.phase === 'maintenance')
      )
        return {};
      return {clear: t('live.check.health.ok', {area: name})};
    },
  };
}

export const internetHealth = healthCheck('internetHealth', 'internet');
export const dnsHealth = healthCheck('dnsHealth', 'dns');
export const networkHealth = healthCheck('networkHealth', 'network');
export const adBlockingHealth = healthCheck('adBlockingHealth', 'adBlocking');

/**
 * A UniFi gateway or switch that is offline is red and an access point amber, from the integration, for a house with no bridge. The bridge's `unifi` scope covers the same
 * devices with the rules' own `unifi_devices` issue, so whenever that scope exists, even Healthy, this yields nothing: one source, no duplicate. Null without the integration.
 */
export const unifiDeviceOffline: Check = {
  key: 'unifiDeviceOffline',
  run: ({unifi, health}, {t}) => {
    if (!unifi || health?.scopes.unifi) return null;
    return {
      items: unifi.devices
        .filter(device => device.state === 'offline')
        .map(device => ({
          level: device.kind === 'ap' ? 'warn' : 'crit',
          key: `unifiOffline:${device.id}`,
          title: t('live.check.unifiOffline', {name: device.name}),
          line: t('live.check.unifiOfflineLine', {kind: device.kind}),
          go: NETWORK_TAB,
        })),
    };
  },
};

export const infraAlerts: Check = {
  key: 'infraAlerts',
  run: ({infraAlerts: monitoring, now}, {t, fmt}) => {
    if (!monitoring) return null;
    if (!monitoring.answering)
      return {
        item: {level: 'warn', key: 'infraSilent', title: t('live.infraSilent'), line: t('live.infraSilentLine')},
      };
    if (!monitoring.firing.length) return {clear: t('live.infraClear')};
    return {
      items: monitoring.firing.map(alert => ({
        level: alert.critical ? 'crit' : 'warn',
        key: `infra:${alert.identity}`,
        title: alert.summary ?? alert.name,
        line:
          alert.since === null
            ? t('live.infraAlertLine')
            : t('live.infraAlertFor', {d: fmt.durationShort(Math.max(0, now - alert.since))}),
      })),
    };
  },
};

export const securityDigest: Check = {
  key: 'securityDigest',
  run: ({securityDigest: digest}, {t}) => {
    if (!digest) return null;
    if (digest.level === 'ok') return {clear: t('live.securityClear')};
    if (digest.level === 'unknown') return {};
    return {
      item: {
        level: digest.level === 'act' ? 'crit' : 'warn',
        key: 'securityDigest',
        title: t(digest.level === 'act' ? 'live.securityAct' : 'live.securityWatch'),
        line: digest.summary ?? t('live.securityLine'),
      },
    };
  },
};

/** Repairs Home Assistant has waiting, for an admin: one item, red when one is critical; no phrase when there is none (spec 49). */
export const upkeepRepairs: Check = {
  key: 'upkeepRepairs',
  run: ({upkeep, now}, {t, fmt}) => {
    if (!upkeep?.admin || upkeep.repairs === null) return null;
    const {repairs} = upkeep;
    if (!repairs.length) return {};
    const dated = repairs.map(repair => repair.created).filter(created => created > 0);
    return {
      item: {
        level: repairs.some(repair => repair.severity === 'critical') ? 'crit' : 'warn',
        key: 'upkeep:repairs',
        href: HA_REPAIRS_PATH,
        title: t('live.upkeep.repairs', {n: repairs.length}),
        line: dated.length
          ? t('live.upkeep.repairsLine', fmt.ago(Math.min(...dated), now))
          : t('live.upkeep.repairsUndated'),
      },
    };
  },
};

/** How many updates the line names before it says how many more. */
const UPDATES_NAMED = 3;

/** Home Assistant's own updates, for an admin: one amber item naming up to three; "Home Assistant up to date" when none waits (spec 49). */
export const upkeepUpdates: Check = {
  key: 'upkeepUpdates',
  run: ({upkeep}, {t, fmt}) => {
    if (!upkeep?.admin || upkeep.updates === null) return null;
    const {updates} = upkeep;
    if (!updates.length) return {clear: t('live.upkeep.updatesClear')};
    const named = updates
      .slice(0, UPDATES_NAMED)
      .map(({title, version}) => (version === null ? title : t('live.upkeep.updateLine', {title, version})));
    return {
      item: {
        level: 'warn',
        key: 'upkeep:updates',
        href: HA_UPDATES_PATH,
        title: t('live.upkeep.updates', {n: updates.length}),
        line: fmt.list(
          updates.length > UPDATES_NAMED
            ? [...named, t('live.upkeep.more', {n: updates.length - UPDATES_NAMED})]
            : named,
        ),
      },
    };
  },
};

/** The automatic backup, for an admin: overdue or failed is one amber item; "Backups up to date" otherwise; nothing when automatic backups are not set up (spec 49). */
export const upkeepBackup: Check = {
  key: 'upkeepBackup',
  run: ({upkeep, now}, {t, fmt}) => {
    if (!upkeep?.admin || upkeep.backup === null) return null;
    const {backup} = upkeep;
    const late = backupLate(backup, now, upkeep.overdueDays);
    if (late === null)
      return backup.lastSuccess === null && backup.next === null ? {} : {clear: t('live.upkeep.backupClear')};
    return {
      item: {
        level: 'warn',
        key: 'upkeep:backup',
        href: HA_BACKUPS_PATH,
        title: t(late === 'failed' ? 'live.upkeep.backupFailed' : 'live.upkeep.backupOverdue'),
        line:
          backup.lastSuccess === null
            ? t('live.upkeep.backupNever')
            : t('live.upkeep.backupLast', fmt.ago(backup.lastSuccess, now)),
      },
    };
  },
};

/** The chain, in the legacy `attention()`'s order, then the network's, then the monitoring's, then Home Assistant's own health's (spec 49), which is the popup's list order. */
export const CHECKS: readonly Check[] = [
  alarmTriggered,
  leakWet,
  hydroQuebecStale,
  heatPumpOffline,
  hiloGatewayOffline,
  thermostatsNotReporting,
  criticalPeak,
  weatherWarnings,
  tirePressureLow,
  carUnlocked,
  carNotReporting,
  doorOpenTenMinutes,
  sensorOffline,
  sensorBatteryLow,
  doorsClosed,
  wallboxOffline,
  internetHealth,
  dnsHealth,
  networkHealth,
  adBlockingHealth,
  unifiDeviceOffline,
  infraAlerts,
  securityDigest,
  upkeepRepairs,
  upkeepUpdates,
  upkeepBackup,
];

/** Every link of the chain asked in order: the items and the phrases, each in chain order. */
export function runChecks(inputs: LiveInputs, deps: CheckDeps): {items: CheckItem[]; clear: string[]} {
  const items: CheckItem[] = [];
  const clear: string[] = [];
  for (const check of CHECKS) {
    const result = check.run(inputs, deps);
    if (!result) continue;
    if (result.item) items.push(result.item);
    if (result.items) items.push(...result.items);
    if (result.clear) clear.push(result.clear);
  }
  return {items, clear};
}

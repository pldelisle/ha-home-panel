// The header's eighteen Status checks: one named pure rule each over `LiveInputs`: an alarm going off first (spec 31, the panel's strongest
// attention), a leak sensor that is wet, the legacy `attention()`'s fourteen in its order, then the house's own monitoring (its alerts and its security digest), and the fold.
// Pattern: Chain of Responsibility in its collecting form (Gamma et al.): `CHECKS` is the chain and `runChecks` asks every link,
// keeping each item and each "all is well" phrase in chain order; a link that returns null does not apply to this house.
// Must not: import a feature, read the clock or the states (everything comes through `readLive`), or change a threshold: the
// thresholds are copies of the legacy `attention()`'s, which #256 deleted.
import {HOUR_MS, MINUTE_MS} from '../../core/figures.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import {roomName, type RoomNameDeps} from '../../core/i18n/room-name.ts';
import {wetLeaks} from '../../devices/leaks.ts';
import type {LiveInputs} from './inputs.ts';

export interface CheckItem {
  level: 'crit' | 'warn';
  title: string;
  line: string;
  /** Unique in the popup's list: the check's key, with the sensor's id for a check that names one sensor per item. */
  key: string;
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

/** The Hydro-Québec balance is stale after this long without an update. */
export const HYDRO_QUEBEC_STALE_MS = 36 * HOUR_MS;
/** A door open for longer than this is a warning. */
export const DOOR_OPEN_MS = 10 * MINUTE_MS;
/** A sensor's battery under this percent is a warning. */
export const BATTERY_LOW_PERCENT = 15;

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

export const heatPumpOffline: Check = {
  key: 'heatPumpOffline',
  run: ({heatPump}, {t}) => {
    if (!heatPump?.present) return null;
    if (heatPump.available) return {clear: t('live.heatPumpOnline')};
    const {brand} = heatPump;
    return {
      item: {
        level: 'crit',
        key: 'heatPumpOffline',
        title: t('live.heatPumpOffline'),
        line: brand === null ? t('live.heatPumpOfflineLineNoMaker') : t('live.heatPumpOfflineLine', {brand}),
      },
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
  run: ({sensors}, {t}) => {
    if (!sensors.length) return null;
    return {
      items: sensors.flatMap(sensor =>
        sensor.battery !== null && sensor.battery < BATTERY_LOW_PERCENT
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

/** The chain, in the legacy `attention()`'s order then the monitoring's, which is the popup's list order. */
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
  infraAlerts,
  securityDigest,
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

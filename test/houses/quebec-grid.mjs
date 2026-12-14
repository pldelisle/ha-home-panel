// The Québec grid's test house (spec 55): the bare house plus the package's fifteen sensors (examples/packages/quebec-grid.yaml), with the three feeds of two real days of Hydro-Québec open data, 2026-12-12 00:00 to 2026-12-13 23:15 Québec time.
// Pattern: Object Mother (Fowler, ObjectMother) written with a Test Data Builder (Meszaros; Freeman and Pryce), exported as plain data, the bare house extended as the connection map's house extends it. The demand is every 15 minutes (189 published rows and the three not yet published), the production
// every hour at :30 as hydro, wind, solar, thermal and other (44 published hours and four not yet), the exchanges every hour as New England, New York, Ontario and New Brunswick (46 published hours and two not yet); the shapes of `details` are the package's.
// Must not: hold behaviour or read a clock (the feeds' dates are the offset-less local times the package writes, so a test that wants them in "now" fixes the clock at 2026-12-13 23:20 Québec time); nothing in it belongs to a real house.
import * as bare from './bare.mjs';
import {builder} from './build.mjs';

const b = builder(bare);

/** The demand in MW every 15 minutes from 2026-12-12 00:00. */
const DEMAND = [
  23084, 22821, 22619, 22630, 22570, 22450, 22190, 22254, 22323, 22314, 22092, 21954, 22193, 22079, 22181, 22237, 22426,
  22579, 22297, 22552, 22665, 22938, 22968, 22990, 23485, 23660, 23740, 23941, 24245, 24659, 24881, 24996, 25196, 25380,
  25287, 25186, 25091, 25156, 24940, 24894, 24669, 24825, 24718, 24548, 24562, 24501, 24612, 24470, 24330, 24472, 24364,
  24003, 23732, 23757, 23716, 23516, 23601, 23771, 23954, 24082, 23969, 24274, 24629, 25020, 25343, 25461, 26058, 26143,
  26390, 26392, 26300, 26298, 26275, 26147, 26244, 26128, 26185, 25969, 25886, 25958, 25762, 25584, 25374, 25311, 25501,
  25398, 25360, 24999, 25069, 24997, 24927, 24557, 24428, 24473, 24438, 24422, 24318, 24201, 24265, 24082, 24389, 24273,
  23950, 23857, 23821, 23923, 23982, 23936, 23571, 23797, 23898, 23895, 23809, 23731, 24007, 24199, 24215, 24300, 24486,
  24785, 24783, 25209, 25096, 25536, 25566, 25694, 25691, 26180, 26212, 26146, 26070, 25972, 25687, 25567, 25449, 25450,
  25424, 25244, 25228, 24950, 24888, 24819, 24580, 24274, 24448, 24589, 24480, 24430, 24255, 24263, 24219, 24339, 24060,
  24282, 24302, 24423, 24598, 24434, 24419, 24674, 25009, 25434, 25775, 25700, 25960, 25904, 25890, 25794, 25570, 25572,
  25356, 25020, 24963, 24833, 24687, 24587, 24219, 23996, 23874, 23704, 23302, 23197, 23071, 22807, 22246, 22181, 21843,
  21573, 21271,
];
/** The production in MW by hour at :30 from 2026-12-12 00:30: hydro, wind, solar, thermal, other. */
const PRODUCTION = [
  [18756, 1135, 0, 0, 349],
  [18465, 1090, 0, 0, 350],
  [18161, 1169, 0, 0, 350],
  [17983, 1224, 0, 0, 351],
  [18149, 1272, 0, 0, 352],
  [18940, 1406, 0, 0, 353],
  [19819, 1454, 0, 0, 349],
  [20758, 1479, 0, 0, 349],
  [21276, 1568, 0, 0, 344],
  [20266, 1499, 2, 0, 348],
  [20137, 1400, 1, 0, 347],
  [19911, 1414, 2, 0, 348],
  [19646, 1446, 2, 0, 354],
  [18984, 1606, 2, 0, 357],
  [19831, 1665, 3, 0, 359],
  [21045, 1681, 0, 0, 358],
  [22621, 1799, 0, 0, 359],
  [23222, 1825, 0, 0, 363],
  [23075, 1598, 0, 0, 364],
  [22545, 1533, 0, 0, 362],
  [22282, 1374, 0, 0, 362],
  [22346, 1230, 0, 0, 362],
  [22106, 980, 0, 0, 363],
  [21768, 851, 0, 0, 363],
  [21430, 726, 0, 0, 361],
  [21197, 680, 0, 0, 362],
  [21211, 703, 0, 0, 363],
  [21159, 688, 0, 0, 362],
  [21277, 813, 0, 0, 362],
  [21604, 887, 0, 0, 362],
  [22228, 992, 0, 0, 362],
  [23147, 1049, 0, 0, 363],
  [23195, 1094, 1, 0, 363],
  [22339, 1128, 2, 0, 362],
  [20886, 1024, 3, 0, 360],
  [20183, 1204, 1, 0, 360],
  [19920, 1223, 1, 0, 364],
  [19434, 1454, 2, 0, 366],
  [20806, 1653, 0, 0, 365],
  [20765, 2011, 0, 0, 367],
  [21926, 2390, 0, 0, 366],
  [21867, 2725, 0, 0, 364],
  [20952, 2926, 0, 0, 367],
  [20164, 2902, 0, 0, 367],
];
/** The exchanges in MW by hour from 2026-12-12 00:00: New England, New York, Ontario, New Brunswick (+ is out of Québec, - is into it). */
const EXCHANGE = [
  [-386.5, -1000, -1285.6, 0],
  [-386.5, -1000, -1284, 0],
  [-417.2, -1000, -1283.6, 0],
  [-557, -1000, -1283.8, 0],
  [-498.6, -1000, -1284.1, 0],
  [-194.9, -1000, -1284.3, 0],
  [-234.4, -1000, -1286.5, 0],
  [-235.7, -1000, -1285.9, 0],
  [-96.6, -1000, -1286.9, 0],
  [-1007.5, -1000, -1287.4, 0],
  [-1007.8, -1000, -1281.5, 0],
  [-995.1, -1000, -1280.1, 0],
  [-1007.1, -1000, -1279.2, 0],
  [-1006.5, -1000, -1279.1, 0],
  [-120, -1000, -1282.9, 0],
  [148.5, -1000, -1283.7, 0],
  [332.7, -1000, -1284.7, 0],
  [332.3, -1000, -1285.2, 0],
  [336.8, -1000, -1279.7, 0],
  [160.8, -1000, -1282.3, 0],
  [186.1, -1000, -1281.1, 0],
  [112.2, -1000, -1281.8, 0],
  [99.1, -1000, -1279.4, 0],
  [99.1, -1000, -1277.3, 0],
  [99.1, -1000, -1277.3, 0],
  [99.1, -1000, -1276.7, 0],
  [149.5, -1000, -1276.4, 0],
  [150.5, -1000, -1277.2, 0],
  [150.5, -1000, -1276.4, 0],
  [149.5, -1000, -1276.1, 0],
  [150.5, -1000, -1276.9, 0],
  [144.5, -1000, -1276.8, 0],
  [142.4, -1000, -1276.9, 0],
  [148.5, -1000, -1279.9, 0],
  [-1007.2, -1000, -1279.7, 0],
  [-1007.6, -1000, -1281.6, 0],
  [-1007.5, -1000, -1279.5, 0],
  [-1007.1, -1000, -1276.1, 0],
  [148.5, -1000, -1279.6, 0],
  [148.4, -1000, -1280, 0],
  [335.5, -1000, -1282.2, 0],
  [335.1, -1000, -1284.4, 0],
  [334.8, -1000, -1280.1, 0],
  [133.4, -1000, -1280.5, 0],
  [133.4, -1000, -1280.4, 0],
  [136.3, -1000, -1279, 0],
];

const pad = n => String(n).padStart(2, '0');
/** The local time `minutes` after 2026-12-12 00:00, as the package writes it: no offset. */
const at = minutes => {
  const day = 12 + Math.floor(minutes / 1440);
  const rest = minutes % 1440;
  return `2026-12-${pad(day)}T${pad(Math.floor(rest / 60))}:${pad(rest % 60)}:00`;
};
const round = n => Math.round(n * 10) / 10;

const demandDetails = [
  ...DEMAND.map((mw, i) => ({date: at(i * 15), valeurs: {demandeTotal: mw}})),
  // the quarter hours not yet published
  ...[0, 1, 2].map(i => ({date: at((DEMAND.length + i) * 15), valeurs: {}})),
];

const productionDetails = [
  ...PRODUCTION.map(([hydro, wind, solar, thermal, other], i) => ({
    date: at(i * 60 + 30),
    valeurs: {
      total: hydro + wind + solar + thermal + other,
      hydraulique: hydro,
      eolien: wind,
      solaire: solar,
      thermique: thermal,
      autres: other,
    },
  })),
  // the hours not yet published carry a total of 0 and nothing else
  ...[0, 1, 2, 3].map(i => ({date: at((PRODUCTION.length + i) * 60 + 30), valeurs: {total: 0}})),
];

// what an import is made of, as shares of a neighbour's total: gas, nuclear, hydro, wind and other
const SHARES = {gas: 0.356, nuclear: 0.291, hydro: 0.259, wind: 0.075, other: 0.019};
const mixOf = total => Object.fromEntries(Object.entries(SHARES).map(([name, share]) => [name, round(total * share)]));
const exchangeDetails = [
  ...EXCHANGE.map(([newEngland, newYork, ontario, newBrunswick], i) => {
    const row = {NewEngland: newEngland, NewYork: newYork, Ontario: ontario, NewBrunswick: newBrunswick};
    return {
      date: at(i * 60),
      Exportations: {...row, solde_net_total: round(newEngland + newYork + ontario + newBrunswick)},
      // only a neighbour that sends power in has a mix
      Importations_Sources: Object.fromEntries(
        Object.entries(row)
          .filter(([, mw]) => mw < 0)
          .map(([name, mw]) => [name, {total: -mw, ...mixOf(-mw)}]),
      ),
    };
  }),
  // the hours not yet published have no number
  ...[0, 1].map(i => ({
    date: at((EXCHANGE.length + i) * 60),
    Exportations: {NewEngland: null, NewYork: null, Ontario: null, NewBrunswick: null, solde_net_total: null},
    Importations_Sources: {},
  })),
];

const MW = {unit_of_measurement: 'MW', state_class: 'measurement'};
const [hydro, wind, solar, thermal, other] = PRODUCTION[PRODUCTION.length - 1];
const [newEngland, newYork, ontario] = EXCHANGE[EXCHANGE.length - 1];

b.add('sensor.quebec_grid_demand', DEMAND[DEMAND.length - 1], {...MW, friendly_name: 'Québec grid demand'});
b.add('sensor.quebec_grid_production', hydro + wind + solar + thermal + other, {
  ...MW,
  friendly_name: 'Québec grid production',
});
Object.entries({hydro, wind, solar, thermal, other}).forEach(([name, mw]) =>
  b.add(`sensor.quebec_grid_production_${name}`, mw, {...MW, friendly_name: `Québec grid production ${name}`}),
);
b.add('sensor.quebec_grid_exchange_net', round(newEngland + newYork + ontario), {
  ...MW,
  friendly_name: 'Québec grid exchange net',
});
b.add('sensor.quebec_grid_exchange_new_england', newEngland, {
  ...MW,
  friendly_name: 'Québec grid exchange New England',
});
b.add('sensor.quebec_grid_exchange_new_york', newYork, {...MW, friendly_name: 'Québec grid exchange New York'});
b.add('sensor.quebec_grid_exchange_ontario', ontario, {...MW, friendly_name: 'Québec grid exchange Ontario'});
// New Brunswick often has nothing to say
b.add('sensor.quebec_grid_exchange_new_brunswick', 'unavailable', {
  friendly_name: 'Québec grid exchange New Brunswick',
});
b.add(
  'sensor.quebec_grid_demand_feed',
  demandDetails.filter(row => row.valeurs.demandeTotal !== undefined).at(-1).date,
  {
    details: demandDetails,
    friendly_name: 'Québec grid demand feed',
  },
);
b.add('sensor.quebec_grid_production_feed', productionDetails[PRODUCTION.length - 1].date, {
  details: productionDetails,
  friendly_name: 'Québec grid production feed',
});
b.add('sensor.quebec_grid_exchange_feed', exchangeDetails[EXCHANGE.length - 1].date, {
  details: exchangeDetails,
  friendly_name: 'Québec grid exchange feed',
});

export const {states, entities, devices, areas} = b.data;
export const {config, user, users, services, automations, calendars, todos, repairs} = bare;
export const house = {
  states,
  entities,
  devices,
  areas,
  automations,
  calendars,
  todos,
  repairs,
  config,
  user,
  users,
  services,
};

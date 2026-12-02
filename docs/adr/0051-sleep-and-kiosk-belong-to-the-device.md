# 0051: Sleep and kiosk belong to the device, never to a person

Status: accepted (2026-12-02); takes effect with the idle timer's ticket of [spec 41](../specs/41-yours-and-wall-tablet.md) (D11). Supersedes the fixed five minutes of [spec 26](../specs/26-idle-clock.md).

## Context

The idle clock arms after a fixed five minutes on a tablet and never on a phone (spec 26). A wall tablet needs more: a delay of its own or none, a dim or black screen instead of the clock, a night window, a wake on presence, a start page and a kiosk mode that hides Home Assistant's sidebar and keeps the screen awake. ADR 0050 makes the look follow the person, and the obvious next step would be to move these with it. But a person carries one sign-in to the hall tablet and to their own phone, and the two must behave differently: the phone must never go black at 22:00 because the bedroom tablet does.

## Decision

- **`sleepAfter`, `asleep`, `nightFrom`, `nightTo`, `wakeOn`, `openOn` and `kiosk` are settings of the browser**, read by the settings module like `tab` and `dock`, each parsed at the edge with a default that is today's behaviour (five minutes, the clock, no night, no presence, the last tab, no kiosk). They are never part of `Look`, never written to a person's user data or to the house's system data, and "Only on this screen" has no bearing on them.
- **The sleep rules stay one table** in the idle timer (`src/shell/idle-timer.ts`): the delay comes from the environment instead of a constant, `night` joins the environment, and `presence` joins the events. The rules are tested as rows, without a clock.
- **The fixed five minutes of spec 26 are superseded**: five minutes is now the default of `sleepAfter`, and `never` leaves the timer unarmed. A phone still never goes idle by itself.
- **Presence never comes from a camera.** The sensors offered are the house's motion, occupancy and presence binary sensors, leaving out any whose device also has a camera entity, by construction and not by a default.

## Consequences

- Each wall tablet is set up once, on the tablet, and a person's other devices are untouched.
- Clearing a tablet's browser storage returns it to today's behaviour; there is no copy anywhere else to restore from.
- An admin cannot set a tablet's sleep from another device. Spec 42's on-screen settings may later offer it; this record does not.
- With every default, the panel behaves exactly as before, which keeps the promise that v3 suits a house with no wall tablet.

## Read

[Spec 41](../specs/41-yours-and-wall-tablet.md), "This screen"; [spec 26](../specs/26-idle-clock.md) (the idle timer's table); ADR 0050 (a look is resolved from three owners).

# 0052: Look-only is a courtesy, enforced at the API client

Status: accepted (2026-12-02); takes effect with the look-only ticket of [spec 41](../specs/41-yours-and-wall-tablet.md) (D15)

## Context

A household wants the guest's and the children's screens to look and not touch, and the locks, the garage, the alarm and the cameras out of sight for people who are not admins. Home Assistant gives every signed-in user every entity: a frontend panel cannot take that away, and anyone can still reach a device through Home Assistant's own pages or its API. Whatever the panel does is a courtesy of the interface, and it has to be honest about that. It also has to be impossible for a new control to forget: the panel has dozens of controls and gains more with each subject.

## Decision

- **One guard, at the one choke point.** The API client is the only module that sends a service call (ADR 0014), so `runService` checks whether the signed-in user is look-only and, if so, rejects with a `LookOnly` error (a sibling of `StaleReply`) and sends nothing. No control, present or future, can send a command around it.
- **Who is look-only** is the system data's `look_only` list of user ids, written by an admin. An admin is never look-only. `lookOnly(user, data)` is a pure function.
- **The interface follows the guard, it does not replace it.** The command runner turns `LookOnly` into one toast ("This screen only looks"), at most once every ten seconds; the kit's controls read `lookOnly` from the appearance and draw themselves as wells, and a tile that opens a sheet still opens it.
- **Hiding sensitive kinds** (`hide_sensitive`) is the same courtesy: the kinds are not drawn for people who are not admins, and their attention states still reach the live pill by name.
- **It is not access control, and the panel says so** where an admin sets it, and the README says so: "This changes what the panel shows. It is not a lock: anyone signed in can still reach these devices through Home Assistant."

## Consequences

- A look-only screen can still open every sheet and read every history; only commands are refused.
- A check in a control is redundant and is not added; the test is that no call reaches the mock server, per kind of control.
- True access control per person stays out of scope (the parity plan's "Not planned"); a house that needs it needs Home Assistant's own users and permissions.
- One more value in the system data and one more error type the command runner handles.

## Read

[Spec 41](../specs/41-yours-and-wall-tablet.md), "Look, don't touch"; ADR 0014 (the API client); ADR 0023 (commands and their compensating action).

# 0054: Saved options live in the frontend system data; one source at a time

Status: accepted (2026-12-02); takes effect with the saved-config ticket of [spec 42](../specs/42-install-and-settings.md)

## Context

The panel's options are the `config:` of its `panel_custom:` block, checked by `checkConfig` and resolved by `resolveConfig` (ADR 0015). Spec 42 lets an admin edit them on screen, so they need a place to be saved that every screen of the house reads. Two places were open: the integration's own storage (the production-grade plan's choice), or Home Assistant's frontend system data, which the panel already reads and writes for its layouts and look (ADR 0046). And once there are two places options can come from, the panel needs a rule for which one wins.

## Decision

- **The saved options are a second system-data key, `home_panel_config`,** holding `{version: 1, config}` with `config` as the schema types it. It is separate from `home_panel` so that a large config is not rewritten on every drag of a layout. Admins write it; everyone reads it.
- **Not the integration's storage**, for three reasons: it works for a zip install too, which has no integration; the integration needs no WebSocket API of its own (ADR 0053 keeps it to registering the panel); and the option schema stays in one language, TypeScript, with no second copy in Python.
- **One source at a time.** A pure `configSource(yamlConfig, saved)` returns `saved` when the key holds a version the panel knows, else `yaml` when the YAML block has options, else `none`. The store resolves from that one config exactly as today; `checkConfig` and `resolveConfig` do not change. A saved value of an unknown version is ignored and reported once.
- **No merge.** The saved options and the YAML block are never combined key by key. **Import** copies the YAML options into the key once; **Return to YAML** deletes the key; **Copy as YAML** gives the saved options back as text. Under the YAML source the editor is read-only.
- **A house with saved options never draws its YAML ones first:** the shell holds the first draw until the key is read or a short timeout passes; a failed read falls back to YAML and is tried again when the panel is shown again.

## Consequences

- On-screen settings work for every install, and the integration stays without a server part.
- The rule is simple to state and to test, and a household always knows which options are in force: the editor's banner names the source.
- Without a merge, a household that keeps editing its YAML after importing sees no effect until it returns to YAML. The banner and the README say so; a merge would make every value's origin ambiguous, which is worse.
- Nothing on the server validates a saved config. The panel's `checkConfig` is the only validator, as it is for YAML; if server-side validation is ever needed, the key can move behind the same `configSource`.
- Two admins saving at once is handled by re-reading the key before a save and refusing when it changed, not by a lock.
- The first draw can wait up to the timeout on a slow connection, in exchange for never flashing the wrong options.

## Read

[Spec 42](../specs/42-install-and-settings.md), "Where the options are saved, and the source rule"; ADR 0015 (parse, don't validate); ADR 0046 (the house's system data); ADR 0053.

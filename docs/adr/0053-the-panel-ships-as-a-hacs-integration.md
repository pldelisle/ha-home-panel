# 0053: The panel ships as a HACS integration that registers it and serves its bundle, and does nothing else

Status: accepted (2026-12-02); supersedes [0007](0007-hacs-integration-deferred.md); takes effect with the integration ticket of [spec 42](../specs/42-install-and-settings.md)

## Context

ADR 0007 deferred the HACS integration until another house adopted the panel or the `?v=` edit became a chore. On 2026-11-30 the owner decided that v3 is for other houses too, which is the condition 0007 set. For someone in another house, the install today is a zip unpacked over a file share, a `panel_custom:` block pasted into `configuration.yaml`, a restart, and a `?v=` number edited at every update. Home Assistant's own way to put something in the sidebar without YAML is an integration added from Settings, and HACS's way to announce and install its updates is a custom repository with a release asset.

## Decision

- **The repository is also a custom integration, `home_panel`,** under `custom_components/home_panel/`, installable from HACS as a custom repository.
- **The integration registers the panel and serves the bundle, and does nothing else.** On setup it serves its `frontend/` folder at a static path and registers the custom panel (web component `home-panel`, URL path `home-panel`, the entry module's URL carrying the integration's version as its query, `require_admin` false, an empty `config`); on unload it removes the panel. A config flow with no fields and a single instance; an options flow with only the sidebar title and icon.
- **No option of the panel's is known to Python.** The integration reads, validates and stores nothing of the panel's config; it has no entities, no services and no WebSocket API of its own.
- **Both installs at once is an error the household is told about,** never silently resolved: if a panel is already registered at `home-panel` (the YAML block), setup overwrites nothing, raises a repair issue that says which block to delete, and retries later.
- **The zip install stays supported.** The release publishes `home-panel.zip` as today and the integration as a second asset, both from the same build, with one version number everywhere.
- **The exact Home Assistant calls are checked against its developer documentation** at the minimum version the integration declares, never written from memory; that version is the oldest with every call used.

## Consequences

- An install is three taps and a restart, and an update is HACS's own; the `?v=` edit disappears for an integration install, because the version is in the module URL the integration writes.
- Python enters the repository: a manifest, about a hundred lines of code, ruff, pytest with Home Assistant's custom-component test plugin, hassfest and HACS's validation. It is kept apart from the Node tooling, in one CI job that runs only when the integration changes.
- Each release now has two assets to keep in step, and the version is synced into the integration's manifest.
- A household that moves from the zip to the integration has to delete its YAML block; the repair issue says so, and the options move with Import (ADR 0054).
- The integration's surface stays small enough that a change in Home Assistant's frontend API is the main thing that can break it; the nightly run of ADR 0056 is what sees that.

## Read

[Spec 42](../specs/42-install-and-settings.md), "The integration" and "Packaging and release"; ADR 0007 (what this reopens); Home Assistant's developer documentation for the integration manifest, config flows and `panel_custom`; HACS's publisher documentation for integrations.

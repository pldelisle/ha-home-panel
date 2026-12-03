# 0056: A third seam, a real Home Assistant, crossed nightly and never gating a pull request

Status: accepted (2026-12-02); amends [0005](0005-two-seams-for-tests.md); takes effect with the nightly ticket of [spec 42](../specs/42-install-and-settings.md)

## Context

ADR 0005 has the tests cross the panel at two seams: the `hass` object a test house builds, and pure functions. Its last consequence says that behaviour which only appears with a real Home Assistant is not covered until a real instance stands behind the same seam, and ADR 0007 deferred that instance with the integration. ADR 0053 brings the integration back, and with it code that only a real Home Assistant can run: registering a panel, serving a static path, a config flow. A change in Home Assistant's frontend or in its panel API today reaches the house before any test sees it.

## Decision

- **A third seam: a real Home Assistant, started in Docker by a scheduled workflow,** once on `stable` and once on `beta`, with the integration installed, a config entry seeded, a made-up house of template and demo entities, and a long-lived token.
- **It asserts little, on purpose:** Playwright signs in, opens the panel, and sees Home drawn, one service call reach Home Assistant and the system data round-trip.
- **It runs nightly only and never gates a pull request.** A failure opens or updates one issue labelled `needs-triage`.
- **The two seams of ADR 0005 stay the tests' seams.** Nothing that can be tested through the fake `hass` or a pure function moves to the nightly run.

## Consequences

- A breaking change in Home Assistant's stable or beta is seen within a day, before a household updates.
- A pull request stays fast and deterministic; the real Home Assistant's start-up time and its occasional flakiness never block a merge.
- A failure can land on `main` and be found only the next morning; the issue is the signal, and someone has to read it.
- The made-up house has to be kept free of real names, addresses and devices, like the test houses.

## Where it lives

`.github/workflows/nightly.yml` runs it; `scripts/real-ha.mjs` starts and seeds Home Assistant (onboarding through its HTTP API, not `.storage`); the made-up house is `test/real-ha/house/configuration.yaml`; the tests are the Playwright project `real-ha` (`playwright.real-ha.config.ts`, `test/real-ha/`). The README's Develop section says how to run it locally with Docker.

## Read

[Spec 42](../specs/42-install-and-settings.md), "The nightly job" and "Testing Decisions"; ADR 0005; ADR 0053.

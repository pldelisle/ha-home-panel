# 0055: The editor is drawn from field descriptors beside the schema

Status: accepted (2026-12-02); takes effect with the field-descriptor ticket of [spec 42](../specs/42-install-and-settings.md)

## Context

House settings (spec 42) puts every option of the config on screen. The config is one closed shape described by a superstruct schema (ADR 0015, [spec 13](../specs/13-config-schema.md)), with dozens of keys that grow with every spec. A form written by hand per section falls behind the schema the first time someone adds an option and forgets the field; a form generated from the schema alone cannot know that a key is a power sensor, that its label is "Grid power", or that it belongs in the Energy group.

## Decision

- **One table of field descriptors** in the core (`src/core/config-fields.ts`), pure data: for each leaf or list of the schema a `{path, section, kind, label, help, ...}`. The kinds are closed: `text`, `number`, `yesno`, `choice`, `entity`, `entities`, `color`, `url`, `time`, `list` and `custom`. A `choice` takes its options from the schema's own enum; an `entity` names the domains and device classes it accepts; labels and help are message keys.
- **A completeness test walks the schema** and fails, naming the path, for any key with no descriptor and for any descriptor whose path the schema lacks. `_panel_custom` is the one exemption.
- **A pure `formModel(fields, draft, problems, t)`** turns the table, a draft and `checkConfig`'s problems into what a form draws, so the editor shows the same sentences as the config card. Edits are pure functions on the draft.
- **The kit draws it:** `<hp-config-form>` is a humble object that draws one section of the model with the kit's field elements and fires one change event; it holds no draft and validates nothing.
- **A section may replace the generic form with its own element** when the generic one would be poor (Rooms, the smart stack's reminders). The descriptors still list its keys, through a `custom` kind, so the completeness test still covers them.

## Consequences

- A pull request that adds an option fails until it adds the option's field, its label and its help in both languages. That is the cost, on purpose: the editor never falls behind the schema.
- The table is a second description of the config beside the schema. It does not repeat the types or the enums, which it reads from the schema, but it does repeat the paths, and the completeness test is what keeps the two in step.
- The editor is tested without a DOM for everything but drawing; the elements are tested in the kit.
- A `custom` section is an escape hatch with its own tests; it should stay rare, or the generic form stops being the editor.

## Read

[Spec 42](../specs/42-install-and-settings.md), "The editor"; ADR 0015; [spec 13](../specs/13-config-schema.md); Michael Feathers, _The Humble Dialog Box_.

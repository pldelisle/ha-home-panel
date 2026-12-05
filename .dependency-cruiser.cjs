// The layer table of docs/specs/09-architecture-foundations.md as `forbidden` rules: dependencies point inward, toward
// the core (Martin's Dependency Rule, 2017). One rule per row, each with the reason it exists. The shell (src/shell/)
// is the composition root and has no row of its own: it may import everything, and the rows below are what keep every
// other layer from importing it. The entry, src/main.js, imports the shell and the kit's switch, nothing else.
const CORE = '^src/core/';
const PROVIDERS = '^src/providers/';
const UI = '^src/ui/';
const ENTRY = '^src/main\\.js$';
const FEATURES = '^src/features/';
const DEVICES = '^src/devices/';

module.exports = {
  forbidden: [
    {
      name: 'core-only-imports-core',
      severity: 'error',
      comment:
        'The core is the functional core: it imports itself and npm packages, so it can be tested in Node with nothing else running.',
      from: {path: CORE},
      to: {path: '^src/', pathNot: CORE},
    },
    {
      name: 'providers-import-core-only',
      severity: 'error',
      comment:
        'A provider adapts one source of data to the core. It must not know the screens, the UI kit or the shell that consume it.',
      from: {path: PROVIDERS},
      to: {path: '^src/', pathNot: [PROVIDERS, CORE]},
    },
    {
      name: 'ui-kit-imports-core-only',
      severity: 'error',
      comment:
        'The UI kit is shared by every feature, so it may not depend on one of them, on a provider or on the shell.',
      from: {path: UI},
      to: {path: '^src/', pathNot: [UI, CORE]},
    },
    {
      name: 'devices-import-inward-only',
      severity: 'error',
      comment:
        'The device layer is what several features place (a lock in Security and in Devices, spec 31): it may use the core, the UI kit and the providers, and never a feature or the shell, so any feature can import it.',
      from: {path: DEVICES},
      to: {path: '^src/', pathNot: [DEVICES, CORE, UI, PROVIDERS]},
    },
    {
      name: 'features-import-inward-only',
      severity: 'error',
      comment:
        'A feature may use the core, the UI kit, the providers and the device layer. It must not reach the shell that composes it.',
      from: {path: FEATURES},
      to: {path: '^src/', pathNot: [FEATURES, CORE, UI, PROVIDERS, DEVICES]},
    },
    {
      name: 'features-not-each-other',
      severity: 'error',
      comment:
        'A feature folder can be moved or deleted on its own only if no other feature imports it. Shared code goes down to the device layer, the UI kit or the core.',
      from: {path: '^src/features/([^/]+)/'},
      to: {path: FEATURES, pathNot: '^src/features/$1/'},
    },
    {
      name: 'entry-imports-shell-only',
      severity: 'error',
      comment:
        'The entry only defines the custom element: it imports the shell alone, so the shell stays the one place that composes the layers.',
      from: {path: ENTRY},
      to: {path: '^src/', pathNot: '^src/shell/'},
    },
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'A cycle cannot be loaded, tested or moved one module at a time.',
      from: {},
      to: {circular: true},
    },
    {
      name: 'no-orphans',
      severity: 'error',
      comment:
        'A module nothing imports is dead code. The entry and declaration files are the exceptions, and the French rewrite layer, which only the equivalence tests import: phase 4 (spec 27) deletes it.',
      from: {orphan: true, pathNot: [ENTRY, '\\.d\\.ts$', '^src/i18n/fr\\.js$']},
      to: {},
    },
    {
      name: 'not-to-unresolvable',
      severity: 'error',
      comment:
        "An import that points nowhere breaks the build. Vite `?inline` CSS imports and the build's one virtual module (`virtual:changelog-releases`, vite.config.ts) are resolved by Vite.",
      from: {},
      to: {couldNotResolve: true, pathNot: ['\\?inline$', '^virtual:changelog-releases$']},
    },
  ],
  options: {
    tsConfig: {fileName: 'tsconfig.json'},
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      extensions: ['.js', '.mjs', '.ts', '.d.ts'],
      exportsFields: ['exports'],
      conditionNames: ['import', 'module', 'default'],
    },
    doNotFollow: {path: 'node_modules'},
  },
};

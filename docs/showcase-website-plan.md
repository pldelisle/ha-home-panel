# Showcase website plan

2026-11-30. A plan for a static website that presents the panel, the way [glasshome.app](https://glasshome.app) presents
GlassHome: a landing page, a live demo, and install and configuration docs. Nothing is built yet. Each phase below is its own
pull request.

## Summary

| Question         | Answer                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Where it lives   | A `site/` folder in this repository, with its own `package.json` and lockfile                                             |
| Stack            | Astro for the landing page, with Starlight for the docs section                                                           |
| Hosting          | GitHub Pages, deployed by a GitHub Actions workflow; a custom domain can be added later without moving anything           |
| Live demo        | The built panel running in the browser against the made-up test house, served as static files under `/demo/`              |
| Screenshots      | Taken by Playwright from that same made-up house on every release, never from a real house and never by hand              |
| Docs             | The README's Install, Configure and Develop sections become pages; the README keeps a short version and links to the site |
| Cost             | Nothing, unless a domain name is bought                                                                                   |
| What it must not | Show a real house, a real name or a private address; add a dependency, a build step or a byte to the panel itself         |

The main advantage we have is that the hard parts exist already. The end-to-end tests run the built panel against a made-up
house that is a complete fake Home Assistant in one HTML page (`test/e2e/harness.html`, `test/houses/`), on a tablet and a
phone, in both themes, in English and French, with 236 pixel-exact baselines. A live demo and a screenshot pipeline are that
harness pointed at a different audience.

## What the reference site does

Read on 2026-11-30 (the home page only). It is one long page, built with Astro, dark first, written in the first person by a
solo developer.

| Their section                                        | What it shows                                                 | For us                                                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Hero: one-line promise, "Install" and "Try the demo" | A grid of light and dark screenshot pairs                     | Keep the two buttons. Our hero is the live panel itself in a tablet frame (see Identity)          |
| "Build it from widgets", 299 widgets, a marketplace  | Scrolling widget thumbnails, creator counts                   | Skip. We have subjects (Climate, Energy, Car...), not a marketplace: a section per subject        |
| "Hang a tablet by the front door"                    | Wall-tablet story with guide screenshots                      | Keep the idea: "On the wall and in your pocket", tablet and phone side by side                    |
| "A dashboard for everyone in the house"              | Tabbed phone and tablet mock, family invitations, permissions | Skip the accounts part (Home Assistant's own users do this). Keep "speaks French to French users" |
| "Nine looks. Or your own."                           | Theme swatches that restyle the page                          | Keep, as ours: two design languages (Liquid Glass, Material), light and dark, wallpapers          |
| Testimonials and community stats                     | Discord quotes, download counts                               | Skip until there is a community. A link to GitHub Discussions is enough                           |
| Founder card and ethos                               | Who builds it and why                                         | Keep, short: one paragraph, why it exists, MIT, the Origami credit                                |
| Open-source repositories                             | Repository cards                                              | One line: everything is in one MIT repository                                                     |
| Roadmap                                              | Three release cards                                           | Keep, generated from the changelog and the open milestones                                        |
| "Two minutes to install"                             | Add-on button, Umbrel, Docker snippet                         | Keep: the release zip, the update script, and HACS once the panel is listed there                 |
| PRO pricing                                          | One-time licence                                              | Skip. Say plainly: free, MIT, no account, no cloud                                                |
| "What do you want to do?"                            | Task cards that link into the manual                          | Keep: "Show my thermostats", "Add my car", "Put it on a wall tablet", "Switch to French"          |
| FAQ                                                  | Setup, privacy, pricing                                       | Keep: setup, privacy, browsers, "why not Lovelace cards?"                                         |
| Manual (`/docs`), blog, changelog                    | Guides with step counts, comparison posts                     | Docs and changelog yes. Blog later, if ever                                                       |
| Live demo on its own subdomain                       | No account, no setup                                          | Keep, under `/demo/`                                                                              |

## Decisions and why

### The site lives in `site/` in this repository

The demo and the screenshots are built from the panel's own source and test house, so the site has to build next to them. A
second repository would need to fetch a release, a test house and a harness that all move together.

`site/` has its own `package.json` and lockfile and is not an npm workspace of the root. The panel's `npm ci`, its bundle, its
generated `LICENSES.md` and its size report then stay exactly as they are, and the dependency-cruiser rules for `src/` have
nothing new to look at. Renovate finds a nested `package.json` by itself. The root `prettier --check .` does cover `site/`, so
the site either adds the Astro plugin for Prettier to the root config or lists `*.astro` in `.prettierignore`; phase 1 decides.

### Astro, with Starlight for the docs

| Option                | For                                                                                                                                                                                                 | Against                                                                            |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **Astro + Starlight** | Ships plain HTML and CSS with no framework at runtime; Markdown content; Starlight gives search, a sidebar, light and dark, and translated pages (French) for free; Vite underneath, like the panel | One more toolchain to keep current                                                 |
| VitePress             | Very fast to set up; good docs                                                                                                                                                                      | The landing page would be a Vue app; a custom marketing page fights the docs theme |
| Docusaurus            | Mature docs, versioning                                                                                                                                                                             | React at runtime, heavy for one landing page                                       |
| Hand-written HTML     | No dependency at all                                                                                                                                                                                | No search, no docs navigation, translations by hand                                |
| Lit, like the panel   | One technology                                                                                                                                                                                      | Lit is for components, not for a content site; no docs tooling                     |

Astro is the pick. The landing page is a handful of `.astro` components and one stylesheet built on the panel's own design
tokens (`src/ui/styles/tokens.css`), so the site and the panel cannot drift apart in colour, radius or type. The docs are
Markdown files under Starlight. No UI framework is added: the only interactive parts are the theme switcher, a screenshot
carousel and the demo frame, and each is a few lines of script.

### GitHub Pages, deployed from Actions

| Option            | For                                                                                       | Against                                                  |
| ----------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| **GitHub Pages**  | Free for a public repository; no new account; same permissions and logs as the rest of CI | No preview per pull request                              |
| Cloudflare Pages  | A preview address per pull request; fast                                                  | A second account and a second place where deploys happen |
| Netlify or Vercel | Same as Cloudflare                                                                        | Same, with tighter free limits                           |

GitHub Pages is the pick. Pull requests that touch `site/` upload the built site as a workflow artifact instead of a preview
address. If previews turn out to matter, moving to Cloudflare Pages later changes one workflow, not the site.

The address is the default `https://<owner>.github.io/ha-home-panel/`. Every link and asset path goes through Astro's `base`
setting, so a custom domain later is a `CNAME` file and one config line.

One manual step, once: in the repository settings, Pages, set the source to "GitHub Actions".

### The demo is the test harness, published

`test/e2e/harness.html` builds a fake `hass` object from a house described as data (`test/houses/full.mjs`), answers the
WebSocket calls the panel makes (history, statistics, traces, forecasts) and accepts service calls. The server behind it only
serves files. So the demo is three folders of static files:

```
/demo/index.html     a demo page derived from the harness, without the test-only switches
/demo/panel/         the release build of the panel (the content of home-panel.zip)
/demo/houses/        the made-up house modules
```

This is the piece no screenshot can match: a visitor drags a real dimmer, opens a real Climate chart, and switches to French,
with no account and no Home Assistant.

## Identity

The reference site sells a finished product to a household. Ours presents a careful open-source project. What sets the panel
apart, and what the site should say in its own voice:

- **It is a page inside Home Assistant.** No add-on, no container, no extra port, no account. One folder and five lines of YAML.
- **It finds your house.** A section shows only when its entities exist. No card stitching.
- **The hero is the real thing.** The top of the page is the live panel in a tablet frame, loaded on demand over a screenshot,
  not a picture of it.
- **Two design languages.** Liquid Glass and Material, each in light and dark, following the device. The page's own theme
  switcher changes the site and the embedded panel together.
- **It answers questions.** "How warm was the office yesterday?" drawn as a chart (Ask), and automations drawn as flow charts.
- **English and Québec French**, in the panel and on the site.
- **Built to be trusted.** Pixel-exact visual tests, accessibility checks, architecture decision records, all public. A short
  "How it is built" section links to `docs/architecture.md` and the ADRs; few dashboards can show this.
- **Free.** MIT, no paid tier, nothing leaves your network.

Look: the panel's own. Manrope (already bundled), the cream and near-black palettes from the tokens, 22 px cards, glass for the
navigation bar only, the same rule the panel follows (`docs/design.md`). Tone: plain sentences, sentence-case headings, no
superlatives, numbers where we have them.

The project is called "Home panel", which is hard to search for. Whether the site keeps that name or takes a distinctive one
is an open decision (below); the plan works either way.

## Site map

```
/                     landing page
/demo/                live demo, full screen
/docs/                Starlight
  getting-started/    install (zip, update script, HACS when listed), first config, update
  configuration/      one page per config block: people, entities, rooms, scenes, car, ask, appearance
  sections/           one page per subject: Home, Climate, Lights, Energy, Car, Air, Security, Media, Weather, Automations
  guides/             wall tablet (kiosk, idle clock), phone, French, Adaptive Lighting, theming and wallpapers
  reference/          browser support, troubleshooting, FAQ
  develop/            build, tests, architecture (links to docs/architecture.md and the ADRs in the repository)
/changelog/           generated from CHANGELOG.md
/fr/...               French pages (phase 5)
```

### Landing page, top to bottom

1. **Header.** Name, Docs, Demo, Changelog, GitHub, theme switcher, EN/FR.
2. **Hero.** One line ("Your house on one page, on the wall and in your pocket", to be refined), one sentence, two buttons:
   Install, Try the demo. Below, the tablet frame with the Home tab; a tap loads the live panel in place.
3. **Subjects.** One block per subject, alternating sides, each with a tablet or phone screenshot in light and dark and three
   short facts. Order: Home, Climate, Lights, Energy, Car, Security, Air, Media, Weather, Automations, Ask.
4. **Tablet and phone.** The same house on both, side by side.
5. **Looks.** Liquid Glass and Material, light and dark, wallpapers; swatches restyle the page.
6. **It finds your house.** The "works with" table from the README, as cards: what each section needs.
7. **Install.** The three steps and the YAML snippet with a copy button, the version filled in from `package.json`.
8. **What do you want to do?** Task cards into the docs.
9. **How it is built.** Tests, accessibility, ADRs, bundle size, in four figures taken from CI.
10. **FAQ.**
11. **Footer.** GitHub, Discussions, changelog, licence, credits (Origami's palette, the libraries from `LICENSES.md`).

## Screenshot pipeline

Screenshots are an output of the build, not files someone keeps up to date.

- A script, `site/scripts/shots.ts`, starts the same static server the tests use and drives Playwright through a shot list: a
  small data file naming each shot's tab or sheet, viewport (tablet, phone), theme, design language, language and any state to
  set up first (a sheet open, a light dimmed, the car charging).
- It reuses the test helpers (`test/e2e/fixtures.ts`, `houses.ts`) so a shot opens a sheet the same way a test does.
- Shots are taken at device scale factor 2 with motion reduced and the clock fixed (`test/houses/clock.mjs`), so two runs of the
  same release give the same files.
- Output is WebP and AVIF at two widths, written to `site/src/assets/shots/` at build time and not committed. Astro's image
  component produces the `srcset`.
- Device frames are drawn in CSS around the image (a rounded bezel, no brand marks), so one screenshot serves both themes of
  the frame and nothing has to be composited.
- The three images in the README (`docs/tablet-home.png` and the two beside it) are produced by the same script with a
  `--readme` flag, so they stop going stale too.
- It runs in the Playwright container CI already uses, which is what makes fonts and rendering identical to the baselines.

Short loops (a dimmer being dragged, the idle clock, the live pill) can be recorded by Playwright as video and converted to
muted, looping WebM and MP4. That is phase 5; the live demo covers most of the need.

## Live demo

What phase 3 has to do beyond copying files:

| Item                         | Work                                                                                                                                                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Paths                        | The harness imports `/panel/...` and `/houses/...` from the root. The demo page uses relative paths so it works under `/ha-home-panel/demo/`. Check that the panel's lazy chunks and fonts resolve from the module's own address           |
| A house that reacts          | A tap must visibly do something. Go through the service calls the panel makes (lights, scenes, thermostats, media, charger, modes) and make the demo house apply each one to its state. Calls it does not model show the panel's own toast |
| A house that lives           | A slow timer nudges power, temperatures and the charging percentage so charts and the live pill move                                                                                                                                       |
| A demo house of its own      | `test/houses/demo.mjs`, built on `full.mjs` with the builder: more rooms, a fuller week of history, both people home. The test house stays small and stable for the baselines                                                              |
| What cannot run in a browser | Cameras show still images drawn for the demo; the radar is left out (it needs a separate card); Ask answers a fixed set of questions with canned replies (`test/houses/ai-task.mjs` does this already) and says so                         |
| Controls around it           | A thin bar above the panel: tablet or phone size, theme, design language, language, "Reset the house", and a link back. On a phone the panel takes the whole screen                                                                        |
| House illustration           | A drawn house for the Home card, made for the demo and licensed with the repository. Not a photo of a real house                                                                                                                           |
| Honesty                      | A small "Demo house, nothing here is real" label, and the version shown                                                                                                                                                                    |
| Tests                        | One Playwright spec opens `/demo/`, toggles a light and checks the tile changed, so a release cannot ship a dead demo                                                                                                                      |

The demo always runs the latest release, never `main`, so what a visitor tries is what they would install.

## Docs

- Move the README's Install, Configure and Develop sections into `site/src/content/docs/` as the source of truth. The README
  keeps the pitch, one screenshot, the short install and a link.
- The configuration reference is the part most likely to rot. The config schema is code (`src/core/config.ts`); a small script
  can list its keys so a test fails when a key has no docs page entry. Writing the prose stays manual.
- The version in install snippets comes from `package.json` at build time (the same job `scripts/sync-version.mjs` does for the
  README today).
- `/changelog/` renders `CHANGELOG.md` as is.
- The reports, plans and ADRs in this `docs/` folder stay where they are; the site links to them on GitHub. They are working
  documents, not user docs.

## Build and deploy

One new workflow, `site.yml`:

- **When.** After the Release workflow publishes a release; on a push to `main` that touches `site/`; and by hand. The release
  is created with the workflow token, which does not start other workflows, so the site workflow listens for the Release
  workflow finishing (`workflow_run`) and not for the release event.
- **What.** Check out `main` for the site and the latest release tag for the panel. Build the panel at that tag, take the
  screenshots in the Playwright container, build the site, assemble `/demo/`, upload the Pages artifact, deploy.
- **Permissions.** `pages: write` and `id-token: write` on the deploy job only. The build job reads.
- **Checks on pull requests that touch `site/`.** Build, internal link check, `axe` on the landing page in both themes, a
  Lighthouse budget (performance and accessibility at 95 or more on a phone profile), and the personal-data scan. The built
  site is uploaded as an artifact.
- **Budgets.** The landing page loads no panel code until the visitor asks for the demo. Target: under 200 kB transferred
  before images, hero image under 120 kB.

Also worth doing in phase 1, since they cost nothing: the repository has no description, no topics and no homepage link today.
Set all three, and add a social preview image from the pipeline.

## Privacy

This repository is public and already enforces a rule: no tracked text may contain a real name, place or private address
(`test/personal-data.mjs`, run by the unit tests).

- `site/` is scanned by the same test. Phase 1 confirms the scan reaches it and adds the built output of the site to the scan.
- Every image comes from the made-up house. The screenshot script has no option to point at a real Home Assistant.
- The demo house uses the made-up people and town the tests use.
- No analytics, no cookies, no third-party fonts or scripts. Fonts are served from the site itself. If visitor counts are ever
  wanted, a cookieless counter is a later, separate decision.
- The owner's name is one of the scan's banned words, so no tracked file may spell out the repository's address. The site reads it from the build environment (`GITHUB_REPOSITORY`), the way the README uses relative links today.

## Phases

Each phase is one pull request, shippable by itself, in this order.

| Phase | What ships                                                                                                                                                                                     | Done when                                                                         |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 0     | Decisions below answered; Pages source set to GitHub Actions; repository description, topics and homepage                                                                                      | The settings are in place                                                         |
| 1     | `site/` skeleton, Astro and Starlight, tokens shared with the panel, landing page with hero, subjects, install and footer using the three screenshots the README has today; `site.yml` deploys | The address serves the page in light and dark; pull-request checks run            |
| 2     | Screenshot pipeline and shot list; landing page uses generated shots in device frames; README images come from it                                                                              | A release republishes every image with no manual step                             |
| 3     | Live demo under `/demo/`, the demo house, the reacting state, the control bar; hero loads it in place                                                                                          | A visitor can dim a light, open a chart and switch language; the demo spec passes |
| 4     | Docs: getting started, configuration reference, a page per subject, guides, FAQ, changelog; README shortened                                                                                   | Every config key has an entry; the README links to the site                       |
| 5     | French pages, theme and design swatches that restyle the page, short video loops, Open Graph images, sitemap, roadmap                                                                          | `/fr/` mirrors the landing page and getting started                               |
| Later | Custom domain; a HACS install button once the panel is listed; blog or comparison pages; Discussions as the community link                                                                     | As decided                                                                        |

Phases 1 and 2 give a presentable site. Phase 3 is the one that makes it stand out and is the largest. Phase 4 can run in
parallel with 3 because it touches different files.

## Open decisions

1. **Name.** Keep "Home panel", or give the project a distinctive, searchable name before the site goes up? A rename touches
   the repository, the custom element and the install path, so it is cheaper before the site than after.
2. **Domain.** Start on the GitHub Pages address (recommended), or buy a domain now?
3. **HACS.** The README installs from a release zip today. The site should promise a HACS button only once the panel is in
   HACS; is that planned before or after the site?
4. **French.** Phase 5 as planned, or from phase 1?
5. **Community link.** GitHub Discussions (needs enabling) or issues only?

## Risks

| Risk                                            | Answer                                                                                            |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| The demo house drifts from what the panel needs | It is built from the test house's builder and covered by a spec; a missing answer fails CI        |
| The site slows the panel's CI                   | `site.yml` is separate and runs on `site/` changes and releases only                              |
| Docs go stale                                   | Version and changelog are generated; config keys are checked against the schema                   |
| A real detail leaks                             | Same scan as the rest of the repository, over the source and the built site                       |
| Looking like a copy of the reference            | Our hero is the live panel, our sections are subjects, our look is the panel's own tokens         |
| Starlight's styling fights the landing page     | The landing page does not use Starlight's layout; only `/docs/` does, themed with the same tokens |

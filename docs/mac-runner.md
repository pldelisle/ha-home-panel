# The Mac runners

The slow half of CI (the end-to-end suite and the screenshots) can run on the maintainer's Macs instead of GitHub's runners. GitHub gives this repository six arm jobs at a time and one CI run is nine jobs, so with several pull requests open, runs wait in a queue for hours. On an Apple silicon Mac the screenshots take about 3 minutes (7 to 15 on GitHub) and the end-to-end suite about 10 to 15 (about 55 on GitHub).

## What runs there

`ci.yml` has three jobs for them: `e2e (mac 1/2)`, `e2e (mac 2/2)` (the end-to-end suite in two Playwright shards) and `visual (mac)`. They run on self-hosted runners that all carry the single label `home-panel` (registered with `--no-default-labels`, so no job asking for `self-hosted` lands on them), and they run the tests inside the same Playwright image as CI (`mcr.microsoft.com/playwright:v1.63.0-noble`) with Docker, served by Colima under the runner's own user. The browser and the fonts are CI's. (Apple's `container` serves only the user logged in at the screen, so it cannot be the runner user's engine.)

Any number of Macs can carry the label. Each runner takes one job at a time, and GitHub hands a queued job to whichever is free:

- **Two Macs:** one pull request's two shards run side by side and the screenshots go to whichever Mac finishes first; two pull requests share the Macs.
- **One Mac:** the three jobs run one after the other, as before.

Each Mac runs one Playwright worker per CPU of its Colima VM (`--workers=100%`), so the VM's size sets how much a Mac takes on at once. Give Colima the Mac's cores minus two, and leave macOS about 5 GB of memory.

They run only:

- for a push to `main`, or a pull request whose branch is in this repository. A pull request from a fork never runs on the Mac.
- while the repository variable `MAC_RUNNER` is `on`. With any other value, or none, the GitHub jobs (`e2e` shards and `visual`) run as before.

The merge check `test` passes when `unit` succeeded and either all `e2e` shards or both `e2e (mac)` shards succeeded, the others being skipped.

## Why the guards

The repository is public. A self-hosted runner runs whatever a workflow tells it to, so a pull request from a stranger's fork must never reach it. The workflow's condition keeps forks off it; three settings make that hold even if a workflow is edited by mistake:

1. **A separate macOS user** runs the runner. It is a Standard user (not an administrator) with no access to the maintainer's files, network shares or keychain.
2. **Fork pull requests need approval.** Repository Settings → Actions → General → "Fork pull request workflows from outside collaborators": choose **Require approval for all outside collaborators**.
3. **The runner belongs to this repository only** (not to an organization or other repositories).

## Setting up a Mac (once per Mac, about 15 minutes)

The maintainer's infrastructure repository has a script that does steps 1 to 4 on a new Mac. By hand:

1. **Create the user.** System Settings → Users & Groups → Add User. Account type Standard, name for example `ghrunner`. Log in to it once.
2. **Install Docker through Colima.** As the maintainer: `brew install colima docker docker-buildx`. As `ghrunner`: `colima start --cpu <cores minus 2> --memory <GB> --vm-type vz` (the Mac jobs run one test worker per Colima CPU) and `docker run --rm hello-world`. Start Colima at boot with a LaunchDaemon that runs as `ghrunner` (the infrastructure repository's runner guide has the file).
3. **Register the runner.** On GitHub: repository Settings → Actions → Runners → New self-hosted runner → macOS, ARM64. As `ghrunner`, in Terminal, run the download and `./config.sh` commands the page shows, register it with `--labels home-panel --no-default-labels` and a name that says which Mac it is. Then point it at Colima's socket, so jobs never fall back to `/var/run/docker.sock` while Colima restarts: `echo DOCKER_HOST=unix:///Users/ghrunner/.colima/default/docker.sock >> .env` in the runner folder. Start it at boot with a LaunchDaemon that runs as `ghrunner` (the infrastructure repository's runner guide has the file); `./svc.sh install` would only run while `ghrunner` is logged in.
4. **Keep the Mac awake.** System Settings → Energy (or Battery → Options): turn on "Prevent automatic sleeping when the display is off". A laptop also sleeps when its lid closes: keep it open, or `sudo pmset -a disablesleep 1`.
5. **Require approval for fork pull requests** (see above, once for the repository).
6. **Turn it on** (once for the repository). Repository Settings → Secrets and variables → Actions → Variables → New repository variable: name `MAC_RUNNER`, value `on`.

## Turning it off

Set `MAC_RUNNER` to `off` (or delete it) before all the Macs are away for a while. A job sent to a label with no runner online waits up to a day before it fails, so sleeping Macs block merges. With the variable off, CI is back on GitHub's runners at the next push.

One Mac away is fine while another is online: its jobs wait for the other. To take one out for good, remove its runner in Settings → Actions → Runners.

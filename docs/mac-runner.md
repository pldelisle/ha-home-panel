# The Mac runner

The slow half of CI (the end-to-end suite and the screenshots) can run on the maintainer's Mac instead of GitHub's runners. GitHub gives this repository six arm jobs at a time and one CI run is nine jobs, so with several pull requests open, runs wait in a queue for hours. On an Apple silicon Mac the screenshots take about 3 minutes (7 to 15 on GitHub) and the end-to-end suite about 10 to 15 (about 55 on GitHub).

## What runs there

`ci.yml` has two jobs for it, `e2e (mac)` and `visual (mac)`. They run on a self-hosted runner with the single label `home-panel` (registered with `--no-default-labels`, so no job asking for `self-hosted` lands on it), and they run the tests inside the same Playwright image as CI (`mcr.microsoft.com/playwright:v1.63.0-noble`) with Docker, served by Colima under the runner's own user. The browser and the fonts are CI's. (Apple's `container` serves only the user logged in at the screen, so it cannot be the runner user's engine.)

They run only:

- for a push to `main`, or a pull request whose branch is in this repository. A pull request from a fork never runs on the Mac.
- while the repository variable `MAC_RUNNER` is `on`. With any other value, or none, the GitHub jobs (`e2e` shards and `visual`) run as before.

The merge check `test` passes when `unit` succeeded and one of `e2e` or `e2e (mac)` succeeded, the other being skipped.

## Why the guards

The repository is public. A self-hosted runner runs whatever a workflow tells it to, so a pull request from a stranger's fork must never reach it. The workflow's condition keeps forks off it; three settings make that hold even if a workflow is edited by mistake:

1. **A separate macOS user** runs the runner. It is a Standard user (not an administrator) with no access to the maintainer's files, network shares or keychain.
2. **Fork pull requests need approval.** Repository Settings → Actions → General → "Fork pull request workflows from outside collaborators": choose **Require approval for all outside collaborators**.
3. **The runner belongs to this repository only** (not to an organization or other repositories).

## Setting it up (once, about 15 minutes)

1. **Create the user.** System Settings → Users & Groups → Add User. Account type Standard, name for example `ghrunner`. Log in to it once.
2. **Install Docker through Colima.** As the maintainer: `brew install colima docker docker-buildx`. As `ghrunner`: `colima start --cpu 8 --memory 12 --vm-type vz` (the Mac jobs run 8 test workers) and `docker run --rm hello-world`. Start Colima at boot with a LaunchDaemon that runs as `ghrunner` (the infrastructure repository's runner guide has the file).
3. **Register the runner.** On GitHub: repository Settings → Actions → Runners → New self-hosted runner → macOS, ARM64. As `ghrunner`, in Terminal, run the download and `./config.sh` commands the page shows, register it with `--labels home-panel --no-default-labels`. Then point it at Colima's socket, so jobs never fall back to `/var/run/docker.sock` while Colima restarts: `echo DOCKER_HOST=unix:///Users/ghrunner/.colima/default/docker.sock >> .env` in the runner folder. Start it at boot with a LaunchDaemon that runs as `ghrunner` (the infrastructure repository's runner guide has the file); `./svc.sh install` would only run while `ghrunner` is logged in.
4. **Keep the Mac awake.** System Settings → Energy (or Battery → Options): turn on "Prevent automatic sleeping when the display is off".
5. **Require approval for fork pull requests** (see above).
6. **Turn it on.** Repository Settings → Secrets and variables → Actions → Variables → New repository variable: name `MAC_RUNNER`, value `on`.

## Turning it off

Set `MAC_RUNNER` to `off` (or delete it) before the Mac is away for a while. A job sent to a runner that is offline waits up to a day before it fails, so a sleeping Mac blocks merges. With the variable off, CI is back on GitHub's runners at the next push.

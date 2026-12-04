# The Mac runner

The slow half of CI (the end-to-end suite and the screenshots) can run on the maintainer's Mac instead of GitHub's runners. GitHub gives this repository six arm jobs at a time and one CI run is nine jobs, so with several pull requests open, runs wait in a queue for hours. On an Apple silicon Mac the screenshots take about 3 minutes (7 to 15 on GitHub) and the end-to-end suite about 20 to 30 (about 55 on GitHub).

## What runs there

`ci.yml` has two jobs for the Mac, `e2e (mac)` and `visual (mac)`. They run on the self-hosted runner that carries the single label `home-panel` (registered with `--no-default-labels`, so no job asking for `self-hosted` lands on it), and they run the tests inside the same Playwright image as CI (`mcr.microsoft.com/playwright:v1.63.0-noble`) with Docker, served by Colima under the runner's own user. The browser and the fonts are CI's. (Apple's `container` serves only the user logged in at the screen, so it cannot be the runner user's engine.)

The Mac runs one Playwright worker per CPU of its Colima VM (`--workers=100%`), so the VM's size sets how much it takes on at once.

### One fast Mac, not two

Only a Mac that runs the whole suite in about the time of the fastest one should carry `home-panel`. GitHub hands a queued job to whichever runner with the label is free, and nothing lets a workflow prefer one, so a slower Mac under the same label takes jobs a merge waits on.

This was tried on 2026-12-04 with a second Mac, a fanless M1 laptop (8 cores, a 6 GB VM), and the suite split in two shards, one per Mac:

|              | Mac mini (M2 Pro)           | Laptop (M1)                 |
| ------------ | --------------------------- | --------------------------- |
| Its half     | the heavier one, 19 minutes | the lighter one, 41 minutes |
| Workers      | 12                          | 8                           |
| Failed tests | 4 (failing on `main` too)   | 43, almost all timeouts     |

The laptop was about four times slower and its timeouts turned the merge check red, so the suite is one job again and the laptop's runner carries its own label, `mac-air`, which no job of `ci.yml` asks for. Shards are equal in number of tests, not in time, so a smaller share for a slow Mac cannot be chosen either: it may get the heaviest shard.

The workflow `air-trial.yml` measures that Mac without gating anything: started by hand (Actions → Air trial → Run workflow), it runs one shard there with a chosen number of workers.

They run only:

- for a push to `main`, or a pull request whose branch is in this repository. A pull request from a fork never runs on the Mac.
- while the repository variable `MAC_RUNNER` is `on`. With any other value, or none, the GitHub jobs (`e2e` shards and `visual`) run as before.

The merge check `test` passes when `unit` succeeded and one of `e2e` (all its shards) or `e2e (mac)` succeeded, the other being skipped.

## Why the guards

The repository is public. A self-hosted runner runs whatever a workflow tells it to, so a pull request from a stranger's fork must never reach it. The workflow's condition keeps forks off it; three settings make that hold even if a workflow is edited by mistake:

1. **A separate macOS user** runs the runner. It is a Standard user (not an administrator) with no access to the maintainer's files, network shares or keychain.
2. **Fork pull requests need approval.** Repository Settings → Actions → General → "Fork pull request workflows from outside collaborators": choose **Require approval for all outside collaborators**.
3. **The runner belongs to this repository only** (not to an organization or other repositories).

## Setting up a Mac (once per Mac, about 15 minutes)

The maintainer's infrastructure repository has a script that does steps 1 to 4 on a new Mac. By hand:

1. **Create the user.** System Settings → Users & Groups → Add User. Account type Standard, name for example `ghrunner`. Log in to it once.
2. **Install Docker through Colima.** As the maintainer: `brew install colima docker docker-buildx`. As `ghrunner`: `colima start --cpu <cores minus 2> --memory <GB> --vm-type vz` (the Mac jobs run one test worker per Colima CPU) and `docker run --rm hello-world`. Start Colima at boot with a LaunchDaemon that runs as `ghrunner` (the infrastructure repository's runner guide has the file).
3. **Register the runner.** On GitHub: repository Settings → Actions → Runners → New self-hosted runner → macOS, ARM64. As `ghrunner`, in Terminal, run the download and `./config.sh` commands the page shows, register it with `--labels home-panel --no-default-labels` and a name that says which Mac it is (a slower, second Mac gets a label of its own instead, see above). Then point it at Colima's socket, so jobs never fall back to `/var/run/docker.sock` while Colima restarts: `echo DOCKER_HOST=unix:///Users/ghrunner/.colima/default/docker.sock >> .env` in the runner folder. Start it at boot with a LaunchDaemon that runs as `ghrunner` (the infrastructure repository's runner guide has the file); `./svc.sh install` would only run while `ghrunner` is logged in.
4. **Keep the Mac awake.** System Settings → Energy (or Battery → Options): turn on "Prevent automatic sleeping when the display is off". A laptop also sleeps when its lid closes: keep it open, or `sudo pmset -a disablesleep 1`.
5. **Require approval for fork pull requests** (see above, once for the repository).
6. **Turn it on** (once for the repository). Repository Settings → Secrets and variables → Actions → Variables → New repository variable: name `MAC_RUNNER`, value `on`.

## Turning it off

Set `MAC_RUNNER` to `off` (or delete it) before the Mac is away for a while. A job sent to a label with no runner online waits up to a day before it fails, so a sleeping Mac blocks merges. With the variable off, CI is back on GitHub's runners at the next push.

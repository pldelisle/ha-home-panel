# The Mac runner

The slow half of CI (the end-to-end suite and the screenshots) can run on the maintainer's Mac instead of GitHub's runners. GitHub gives this repository six arm jobs at a time and one CI run is nine jobs, so with several pull requests open, runs wait in a queue for hours. On an Apple silicon Mac the screenshots take about 3 minutes (7 to 15 on GitHub) and the end-to-end suite about 20 to 30 (about 55 on GitHub).

## What runs there

`ci.yml` has two jobs for the Macs, `e2e (mac)` and `visual (mac)`. They run on a self-hosted runner that carries a single label, `home-panel` or `mac-air` (registered with `--no-default-labels`, so no job asking for `self-hosted` lands on it), and they run the tests inside the same Playwright image as CI (`mcr.microsoft.com/playwright:v1.63.0-noble`) with Docker, served by Colima under the runner's own user. The browser and the fonts are CI's. (Apple's `container` serves only the user logged in at the screen, so it cannot be the runner user's engine.)

The fast Mac runs one Playwright worker per CPU of its Colima VM (`--workers=100%`), so the VM's size sets how much it takes on at once. The slower one runs four.

### Two Macs and GitHub's runners

There are two Macs. The fast one (an M2 Pro, label `home-panel`) runs the whole suite in about 17 minutes with twelve workers. The slower one (a fanless M1 laptop, label `mac-air`) runs it in about 54 with four. Each runs one job at a time, so several pull requests pushed together wait in line: on 2026-12-04, with the fast Mac alone, the typical wait was an hour, more than GitHub's runners took for the whole run before.

GitHub hands a queued job to whichever runner with its label is free. Nothing lets a workflow prefer a runner, and a job cannot move once it is queued. So the two Macs carry different labels, and the `route` job of `ci.yml` chooses where the suite goes when a run starts (`scripts/route-mac.mjs`):

- It counts the end-to-end suites already running or waiting in each place, from the other unfinished runs of the workflow. A run's suite job exists only once its lint has passed, about two minutes in; until then its choice is read from the log of its own `route` job, so that runs started together do not all take the same free place.
- The suite goes where it would finish first: `(suites ahead + 1) × the minutes one run takes there`, which is 20 on the fast Mac, 54 on the slower one and 30 on GitHub's runners (four shards side by side). The numbers are in the `route` job of `ci.yml`, with where each was measured.
- So a lone pull request always takes the fast Mac. With one run ahead on it, the next goes to GitHub's runners. The slower Mac takes a run when the fast Mac and GitHub are both busy.
- When the count cannot be read, the fast Mac.

| Ahead on the fast Mac | Ahead on the slower Mac | Ahead on GitHub | The suite goes to |
| --------------------- | ----------------------- | --------------- | ----------------- |
| 0                     | any                     | any             | the fast Mac      |
| 1                     | any                     | 0               | GitHub            |
| 1                     | any                     | 1               | the fast Mac      |
| 2                     | 0                       | 1               | the slower Mac    |
| 2                     | 1                       | 1               | the fast Mac      |
| 3                     | 1                       | 1               | GitHub            |

Two repository variables set what may be chosen:

- `AIR_RUNNER`: the slower Mac is used only while it is `on`. The `route` job cannot see whether a runner is online (that needs an administrator's token), so **set it to `off` before that Mac is away**: a suite sent to a label with no runner online waits up to a day.
- `HOSTED_OVERFLOW`: GitHub's runners are used unless it is `off`.

The line the `route` job writes in the run's summary says where the suite went and what was waiting.

The screenshots (`visual (mac)`) always run on the fast Mac: they take 3 minutes, and the slower Mac's screenshots have not been compared with the baselines.

#### Why not one label, or shards

Both were measured on 2026-12-04, on the same half of the suite (shard 2 of 2):

|              | Mac mini (M2 Pro), 12 workers | Laptop (M1), 8 workers  | Laptop (M1), 4 workers |
| ------------ | ----------------------------- | ----------------------- | ---------------------- |
| Time         | 7.5 minutes                   | 41 minutes              | 18 minutes             |
| Failed tests | 0                             | 43, almost all timeouts | 0                      |

- **One shared label** let the laptop take jobs a merge waited on, at any time, and with one worker per core its timeouts turned the merge check red. Four workers, one per performance core, are 2.3 times faster than eight and pass.
- The slower Mac's first whole suite in CI, with four workers, took 54 minutes: 3,344 tests passed, one retried, none failed.
- **Shards** cost the fast Mac time: the two halves take 13 and 7.5 minutes there, 21 in all, against 16 for the suite in one job (each piece installs and builds again). Shards are also equal in number of tests, not in time, so a smaller share for the slow Mac cannot be chosen.

So a single pull request gains nothing from the second Mac. The gain is in a burst: GitHub's runners and the slower Mac take whole runs off the fast Mac's queue.

The workflow `air-trial.yml` measures the slower Mac without gating anything: started by hand (Actions → Air trial → Run workflow), it runs one shard there with a chosen number of workers.

They run only:

- for a push to `main`, or a pull request whose branch is in this repository. A pull request from a fork never runs on the Mac.
- while the repository variable `MAC_RUNNER` is `on`. With any other value, or none, the GitHub jobs (`e2e` shards and `visual`) run as before.

A run the `route` job sends to GitHub runs the `e2e` shards there and its screenshots on the fast Mac.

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
6. **Turn it on** (once for the repository). Repository Settings → Secrets and variables → Actions → Variables → New repository variable: name `MAC_RUNNER`, value `on`. For the slower, second Mac, add `AIR_RUNNER` with the value `on` the same way.

## Turning it off

The slower Mac alone: set `AIR_RUNNER` to `off`. Runs then take the fast Mac, or GitHub's runners when one or more are ahead on it.

Both Macs: set `MAC_RUNNER` to `off` (or delete it) before the Mac is away for a while. A job sent to a label with no runner online waits up to a day before it fails, so a sleeping Mac blocks merges. With the variable off, CI is back on GitHub's runners at the next push.

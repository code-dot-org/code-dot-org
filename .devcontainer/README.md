# Devcontainer

Open the repository in VS Code or Codespaces, or run `devcontainer up` from
the repository root. Open <http://localhost:9000> when the apps server starts.
It proxies pages to Rails on port 3000 and hot reloads edits under `apps/src`.

Host requirements: 4 CPUs, 16 GB of memory, 64 GB of storage.

| When | What runs |
| --- | --- |
| Container creation | `on-create.sh` installs Yarn dependencies in `apps/` and `frontend/`, then installs Git hooks. |
| Each devcontainer start | `post-start.sh` runs `rake build` with seeding and the apps and studio builds disabled. |
| Each attach | `postAttachCommand` starts Rails with `bin/dashboard-server` and the apps server with `yarn start --rspack` in `apps/`. |

Compose starts MySQL, Redis, and local S3 (`silo`). MySQL defaults to
`ghcr.io/code-dot-org/cdo-devdb:latest`. On first use, its data is copied
into the `devdb-data` volume; later starts reuse it, even if the image changes.

Plain `docker compose start` does not run the devcontainer hooks. A linked
Git worktree needs its common Git directory mounted. A
`docker/dev/compose.override.yaml` mount is ignored because `devcontainer.json`
lists its Compose files explicitly.

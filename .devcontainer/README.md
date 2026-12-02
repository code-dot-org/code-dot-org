# Devcontainer

A devcontainer is a development environment defined in the repository. The
editor starts it from `devcontainer.json` and works inside it, so nothing
needs to be installed on the host beyond Docker.

Open the repository in VS Code or Codespaces, or run `devcontainer up` from
the repository root. Open <http://localhost-studio.code.org:9000> when the
apps server starts. Edits under `apps/src` hot reload.

| When | What runs |
| --- | --- |
| Container creation | `on-create.sh` installs Yarn dependencies in `apps/` and `frontend/`, then installs Git hooks. |
| Each devcontainer start | `post-start.sh` runs `rake build` with seeding and the apps and studio builds disabled. |
| Each attach | `postAttachCommand` starts Rails with `bin/dashboard-server` and the apps server with `yarn start --rspack` in `apps/`. |

Compose starts MySQL, Redis, and Silo. Silo emulates AWS S3 since
devcontainers do not have access to AWS and CodeAI secrets. MySQL defaults
to `ghcr.io/code-dot-org/cdo-devdb:latest`. On first use, its data is copied
into the `devdb-data` volume; later starts reuse it, even if the image changes.

Plain `docker compose start` does not run the devcontainer hooks. A linked
Git worktree needs its common Git directory mounted. A
`docker/dev/compose.override.yaml` mount is ignored because `devcontainer.json`
lists its Compose files explicitly.

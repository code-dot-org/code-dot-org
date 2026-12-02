# Devcontainer

This configuration runs the checkout in the `cdo-dev` image as user `cdo`,
with MySQL, Redis, and a local S3 emulator. It layers
[`docker-compose.yml`](docker-compose.yml) over
[`docker/dev/compose.yaml`](../docker/dev/compose.yaml) and mounts the
checkout at `/code-dot-org`. The configuration declares host requirements
of 4 CPUs, 16 GB of memory, and 64 GB of storage.

## Start

Open the checkout in VS Code or a Codespace, or run `devcontainer up`. On container creation,
`onCreateCommand` runs `on-create.sh` to install the `apps` and `frontend`
Yarn dependencies and the repository's Git hooks. On each start through
one of these, `postStartCommand` runs `post-start.sh`. It runs `rake build`
with database seeding and the apps and studio builds disabled. The build
still runs the package tasks and migrates the database. The hook fails if
the build fails. A direct `docker compose start` does not run these hooks.

The app service runs `sleep infinity`. When the editor connects,
or at the end of `devcontainer up`, `postAttachCommand` starts Rails with `bin/dashboard-server` and the apps
dev server with `yarn start` in `apps/`. Open <http://localhost:9000>. The
apps server proxies page requests to Rails on port 3000 and hot-reloads
edits under `apps/src`. Port 3000 reaches Rails directly.

The app service inherits `CDO_USE_MY_APPS=true` and
`CDO_OPTIMIZE_WEBPACK_ASSETS=false` from `docker/dev/dev.env`, so Dashboard
uses the local, unoptimized apps build. The configuration also forwards
ports 3036 (Vite), 9001 and 6006 (Storybook), and MySQL port 3306. It does
not start Vite or Storybook. Compose publishes 3000, 9000, and 3036 on the
host loopback address. See [`docker/dev/README.md`](../docker/dev/README.md)
and [`apps/README.md`](../apps/README.md) for manual server commands.

## Data and images

By default, MySQL uses `ghcr.io/code-dot-org/cdo-devdb:latest`. Its data
includes seeded dashboard development and test databases and a Pegasus
development database. The default time zone is UTC. On first use, Compose
copies the data into the `devdb-data` volume. Later starts use that volume,
including after the image changes. `post-start.sh` skips seeding, so it
does not refresh curriculum content in an existing volume.

The `silo` service supplies local S3; `silo-buckets` creates its buckets
before the app starts. The inherited `docker/dev/dev.env` supplies local
database, Redis, AWS, and placeholder secret settings. This configuration
does not require a `locals.yml` for those settings.

The [cdo-dev image workflow](../.github/workflows/cdo-dev-image.yml)
publishes the development image from `staging`. The
[cdo-devdb image workflow](../.github/workflows/cdo-devdb-image.yml)
preseeds, smoke-tests, and publishes the MySQL image from `staging`; it
also runs daily. Both default image references use the `latest` tag.

## Linked worktrees

The linked-worktree Git mount described in `docker/dev/README.md` is not
loaded here: `devcontainer.json` lists two Compose files explicitly, so
`docker/dev/compose.override.yaml` is ignored. A linked worktree needs
its Git common directory mounted through a listed Compose file.

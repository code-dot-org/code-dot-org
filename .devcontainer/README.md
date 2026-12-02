# Devcontainer

This configuration runs the checkout in the `cdo-dev` image as user `cdo`,
with MySQL, Redis, and a local S3 emulator. It layers
[`docker-compose.yml`](docker-compose.yml) over
[`docker/dev/compose.yaml`](../docker/dev/compose.yaml) and mounts the
checkout at `/code-dot-org`. The configuration declares host requirements
of 8 CPUs, 32 GB of memory, and 64 GB of storage.

## Start

Open the checkout in a Dev Containers client. On container creation,
`on-create.sh` installs the `apps` and `frontend` Yarn dependencies and the
repository's Git hooks. On each start through that client, `post-start.sh`
updates the apps package for this checkout, downloading it from S3 when
needed. If the update fails, it builds and unpacks the package locally.
It then runs `rake build` with database seeding and the apps and studio
builds disabled. The build still updates packages and migrates the
database. The hook fails if a command fails. Its local package fallback
covers apps only, not studio. A direct `docker compose start` does not run
the Dev Containers hook.

The app service runs `sleep infinity`, so start Rails in the container:

```sh
cd /code-dot-org
bin/dashboard-server
```

Open <http://localhost:3000>. The configuration also forwards ports 9000
(apps), 3036 (Vite), 9001 and 6006 (Storybook), and MySQL port 3306. It
does not start those development servers. Compose publishes 3000, 9000,
and 3036 on the host loopback address.

The devcontainer serves an optimized apps package by default. Edits in
`apps/src` therefore do not reach Rails through the apps dev server until
the app service uses a local apps build. See
[`docker/dev/README.md`](../docker/dev/README.md) and
[`apps/README.md`](../apps/README.md) for the local build and dev server
commands. The devcontainer's `CDO_USE_MY_APPS=false` and
`CDO_OPTIMIZE_WEBPACK_ASSETS=true` settings override `docker/dev/dev.env`.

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

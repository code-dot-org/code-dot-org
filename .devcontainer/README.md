# Devcontainer

A devcontainer is a development environment defined in the repository. The
editor starts it from `devcontainer.json` and works inside it, so nothing
needs to be installed on the host beyond Docker.

Open the repository in VS Code or Codespaces, or run `devcontainer up` from
the repository root. Start the servers as in `SETUP.md`:
`bin/dashboard-server`, `yarn start --rspack` in `apps/`, and `yarn dev` in
`frontend/` for the studio app. Open <http://localhost-studio.code.org:9000>
when the apps server has compiled.
Edits under `apps/src` hot reload. The studio app in
`frontend/` is at <http://localhost-studio.code.org:3000/frontend-studio>
and hot reloads too.

In a Codespace, open forwarded port 9000 from the Ports panel instead.
`config/development.yml.erb` sets the studio hostname to that port's address,
so links and redirects stay on it.

## Adhoc mode

Adhoc mode is for viewing a branch, not editing it. Set `DEVCONTAINER_MODE`
to `adhoc`: in a Codespace, in the field on the "New with options" page or
as a personal Codespaces secret. The start hook then starts Rails, and
no apps server or Vite is needed. Rails serves the apps and studio packages
that staging built for the same `apps/` and `frontend/` files. A branch that
changed either has no package, and the hook builds both instead. In a
Codespace the site is at forwarded port 3000.

| When | What runs |
| --- | --- |
| Container creation | `on-create.sh` installs Git hooks. `update-content.sh` then pulls the Git LFS files, installs Yarn dependencies in `apps/` and `frontend/`, and runs the builds the dev servers repeat at start, so their caches are full. It also downloads the apps and studio packages for adhoc mode. A Codespaces prebuild caches both, and a codespace made from one reruns `update-content.sh` for newer commits. |
| Each devcontainer start | `post-start.sh` runs `rake build` with seeding and the apps and studio builds disabled. In adhoc mode it also starts Rails; its log is `/tmp/dashboard-server.log`. |

Compose starts MySQL, Redis, and Silo. Silo emulates AWS S3 since
devcontainers do not have access to AWS and CodeAI secrets. MySQL defaults
to `ghcr.io/code-dot-org/cdo-devdb:latest`. On first use, its data is copied
into the `devdb-data` volume; later starts reuse it, even if the image changes.

Plain `docker compose start` does not run the devcontainer hooks. In a
linked Git worktree the servers run, but Git does not work inside the
container: its common Git directory is not mounted, and a
`docker/dev/compose.override.yaml` mount is ignored because `devcontainer.json`
lists its Compose files explicitly.

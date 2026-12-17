# Devcontainer

A devcontainer represents the encapsulation of the CodeAI development environment in the form of a container image. All necessary developer tooling and operating system requirements are provided out of the box allowing for standardized development across a variety of host environments (including MacOS, Windows, and Linux).

## Getting Started

Open the repository in VS Code or [Codespaces](https://github.com/codespaces/new), or run `devcontainer up` from
the repository root to start locally.

Then, start the development servers of your choice (refer to README.md).

## Codespace

To view your running application, use the `Ports` tab in the Codespace VSCode interface. This will provide you with a URL to access your instance. By default, ports are private but may be changed to private to organization or public depending on your use case.

## Hooks

| When                    | What runs                                                                                                                                                                                                                                                                                                                                 |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Container creation      | `on-create.sh` installs Git hooks. `update-content.sh` then pulls the Git LFS files, installs Yarn dependencies in `apps/` and `frontend/`, and runs the builds the dev servers repeat at start, so their caches are warm. A Codespaces prebuild caches both, and a codespace made from one reruns `update-content.sh` for newer commits. |
| Each devcontainer start | `post-start.sh` runs `rake build` with seeding.                                                                                                                                                                                                                                                                                           |

## Stack

Compose starts MySQL, Redis, and Silo. Silo emulates AWS S3 since
devcontainers do not have access to AWS and CodeAI secrets. MySQL defaults
to `ghcr.io/code-dot-org/cdo-devdb:latest`. On first use, its data is copied
into the `devdb-data` volume; later starts reuse it, even if the image changes.

Plain `docker compose start` does not run the devcontainer hooks. In a
linked Git worktree the servers run, but Git does not work inside the
container: its common Git directory is not mounted, and a
`docker/dev/compose.override.yaml` mount is ignored because `devcontainer.json`
lists its Compose files explicitly.

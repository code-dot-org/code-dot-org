# Infrastructure: environments, branches, deploys

What runs where, and how code and curriculum move between environments.
Everything here was derived from this repository; each section names the
files that are authoritative, so check them when a detail matters. Facts
that live only outside the repo (Slack, Google Docs, AWS consoles) are
marked as such.

## Environments

Each long-lived environment is a git branch, a `RACK_ENV`/`RAILS_ENV`, and
a hostname. Non-production hostnames are `<env>-studio.code.org` because
the TLS certificate is a `*.code.org` wildcard (see `CDO.canonical_hostname`
in `lib/cdo.rb`).

| Env | Branch | Dashboard URL | Public? | Purpose |
|---|---|---|---|---|
| development | any | `localhost-studio.code.org:3000`, or `localhost:9000` via the webpack proxy | no | local dev |
| staging | `staging` | https://staging-studio.code.org | yes | head of `staging`; integration point for PRs and curriculum |
| test | `test` | https://test-studio.code.org | yes | runs the UI test suite against a DTT candidate |
| production | `production` | https://studio.code.org (CMS at https://code.org) | yes | live site |
| levelbuilder | `levelbuilder` | https://levelbuilder-studio.code.org | yes, sign-in required | curriculum authoring; see below |
| adhoc | any feature branch | per-stack hostname | yes | throwaway full-stack copy of a branch |

Treat every deployed environment, levelbuilder included, as public: anyone
can create an account, and much content is readable without one. Never put
credentials, student data or other sensitive content into any of them. An
environment check (`rack_env?`, `levelbuilder_mode`) is never an access check;
use `Ability` and user permissions. Only the
dashboard (`*-studio`) hostnames exist for non-production environments;
`staging.code.org`, `test.code.org` and `levelbuilder.code.org` do not
resolve.

Per-environment configuration: `config.yml.erb` (defaults) overridden by
`config/<env>.yml.erb`, then `globals.yml` (written by Chef), then
`locals.yml`, then `CDO_*` environment variables. See `config/README.md`.
Rails environment files are in `dashboard/config/environments/`.

## Levelbuilder

levelbuilder-studio.code.org is the live curriculum authoring server.
Curriculum writers edit levels, units, lessons and courses there in the
browser. It differs from production in these ways:

- `levelbuilder_mode` is on (`dashboard/config/environments/levelbuilder.rb`),
  which enables the level editing controllers
  (`require_levelbuilder_mode` in `application_controller.rb`).
- Edits write to levelbuilder's own database and are serialized to files
  under `dashboard/config/` (`.level`, `.script_json`, `.course`, ...).
- `bin/cron/commit_content` commits those files to the `levelbuilder`
  branch, normally twice each morning (07:30 and 09:18 server time).
  `bin/content-push` does the same by hand.
- It refuses edits to UI-test and standalone-project levels; those
  partitions are owned by engineers (`dashboard/config/PARTITIONS.md`).

Consequences for an agent:

- The current authored state of a level or unit can be inspected on
  levelbuilder-studio.code.org, or in the files on the `levelbuilder` branch,
  before it has reached `staging`. The `staging` branch can lag levelbuilder
  by a day or more.
- Code reaches levelbuilder only from a green DTT (see DTL below). A feature
  merged to `staging` today is not on levelbuilder until a DTT containing it
  passes UI tests and the next DTL runs.
- Saving anything on levelbuilder changes real curriculum that ships to
  production. Do not create or edit content there without the user's
  explicit request.
- Curriculum changes made in a PR (editing files under `dashboard/config/`
  directly) can conflict with the next content commit from levelbuilder.

Operational notes for engineers: `docs/update-levelbuilder.md`.

## How code and content move

```
           PR merges                      DTT                  DTP
 feature ───────────▶ staging ───────────────▶ test ───────────────▶ production
                        ▲                        │
                    DTS │                        │ DTL
                        │                        ▼
                    levelbuilder ◀───────────────┘
                (content commits land here)
```

- **DTS** (deploy to staging): merge `levelbuilder` into `staging`.
  `bin/cron/merge_lb_to_staging`.
- **DTT** (deploy to test): merge `staging` into `test`; the test server then
  builds and runs UI tests. `bin/cron/deploy_to_test`, polled every two
  minutes when Slack permits.
- **DTP** (deploy to production): merge the most recent green DTT commit into
  `production`. Driven by the Developer of the Day with `bin/dotd`.
- **DTL** (deploy to levelbuilder): merge the most recent green DTT commit into
  `levelbuilder`. `bin/cron/deploy_to_levelbuilder`, once each morning.
- Whether each robo-deploy may run is controlled by the topic of the Slack
  `#deploy-status` channel ("DTT: yes", etc.), parsed by
  `lib/cdo/developers_topic.rb`. That state is outside the repo.
- Cron schedules are in `cookbooks/cdo-apps/templates/default/crontab.erb`.
  Jobs are sometimes commented out during code freezes (for example around
  Hour of Code / Hour of AI); read that file rather than assuming they run.
- Each long-lived server polls its own branch: `aws/ci_build` runs every
  minute, pulls new commits, and runs `rake infra:ci` to rebuild. `touch
  build-started` (or `bin/start-build`) forces a rebuild.
- `bin/seed-curriculum-content-from-staging-branch` (STP) seeds production
  from a `staging` worktree and refreshes the web servers, outside the normal
  DTP path.

The DOTD (Developer of the Day) owns the deploy each day; their identity is in
the Slack `#developers` topic.

## CI

- PR CI runs on Drone: https://drone.cdn-code.org/code-dot-org/code-dot-org/,
  configured by `.drone.yml` (which must be re-signed after edits; see its
  header). A run takes 30 to 60 minutes.
- GitHub Actions (`.github/workflows/`) builds Docker images, validates the
  k8s config, runs frontend CI for `frontend/`, and hosts some manually
  dispatched pipelines.

## Hosting

- AWS, region `us-east-1`. Production is the CloudFormation stack
  `autoscale-prod` (`config/production.yml.erb`); templates are in
  `aws/cloudformation/` and managed by `lib/rake/stack.rake`.
- Servers are configured by Chef cookbooks in `cookbooks/`; chef environment
  names match the rack environments.
- MySQL is Aurora behind RDS Proxy, with separate writer, reader and reporting
  endpoints (`db_endpoint_*` in the env configs). `bin/mysql-client-*` connect
  to them; the reader and reporting clients are the safe ones.
- Containers are replacing Chef (Tenet 8 in `ARCHITECTURE.md`). Today `k8s/`
  runs the ActiveJob worker only, not the web frontend; see `k8s/README.md`
  and `docker/README.md`.
- Adhoc environments are per-branch CloudFormation stacks created by
  `bin/deploy-adhoc` (`lib/rake/adhoc.rake`). Running adhocs are stopped
  weekly (Saturday) by `bin/cron/stop_inactive_adhoc_instances`.

## Access, secrets, flags, logs

- Shell access to servers goes through AWS SSM: `bin/ssm`, `bin/ssm-ssh`.
  AWS credentials for a developer come from `bin/aws_access`.
- Secrets are `!Secret` values in config, stored in AWS Secrets Manager
  (`config/secrets.md`). `test` and `adhoc` clear most secrets and use stubs.
- Runtime flags: DCDO and Gatekeeper (`lib/dynamic_config/`), editable through
  the admin UI on each environment without a deploy; Statsig for experiments
  (`lib/cdo/statsig.rb`). Flag values differ per environment.
- Errors and traces: Sentry and Honeybadger. Production server stdout/stderr
  goes to CloudWatch. Per-environment log locations: `docs/where-are-the-logs.md`
  (partly dated).
- Build notifications go to Slack rooms named after the environment
  (`#infra-staging`, `#infra-test`, `#infra-production`, `#levelbuilder`) and to
  `#deploy-status` (`lib/cdo/slack.rb`).

## Not covered by this repository

The following are known to exist but are documented elsewhere, if at all:
the Drone setup doc linked from `.drone.yml`, the levelbuilder wiki
(https://github.com/code-dot-org/code-dot-org/wiki/For-Levelbuilders), live
Slack channel topics, and AWS account layout and IAM.

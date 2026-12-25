# Run the Code.org backend under Kubernetes with Skaffold

Skaffold builds and runs the ActiveJob worker with cluster-local MySQL, Redis,
and MinIO. It does not run the dashboard web frontend. Add that workload only
after the root `docker/` family defines and tests an image containing the
frontend assets.

Local Kubernetes and the deployed clusters use the same image family:

```text
cdo-base -> cdo-build -> cdo-deps -> cdo-rails
```

The Dockerfiles and their contracts live under [`docker/`](../docker/README.md).
Skaffold only describes how to build that family and deploy `cdo-rails`.
Before building, it fetches any missing Git LFS locale files required by that
image.

## Status

Kubernetes is replacing the long-running EC2 instances that Chef provisions
([`cookbooks/`](../cookbooks/README.md)). It is past the experimental stage
but does not yet carry production workloads; production still runs on EC2.

## Prerequisites

Docker Desktop is the supported local Kubernetes provider.

1. Install Docker Desktop and enable Kubernetes.
2. For Docker Desktop installations from before 2025, enable the containerd
   image store.
3. Give Docker at least 100 GB of disk space.
4. Optionally install Headlamp, k9s, or the VS Code Kubernetes extension.

Set `SKAFFOLD_CACHE_ARTIFACTS=false` in your shell environment, or pass
`--cache-artifacts=false` to each command. Skaffold's artifact cache adds more
filesystem scanning than it saves for this repository; Docker's layer cache
still applies.

## Initialize local services

From the repository root:

```sh
skaffold dev --trigger=manual -p setup-db-minimal -p setup-s3
```

This builds the image family, initializes a new database from
`dashboard/db/schema.rb`, and creates the standard MinIO buckets. On later runs,
the database setup skips a database that already matches that schema. It fails
without changing a nonempty database in any other state. The command stays
attached after both jobs finish. Stop it with Ctrl-C after `setup-db-minimal
COMPLETE` and the MinIO setup job both complete. Skaffold replaces these
one-shot Jobs before each deployment because Kubernetes does not permit
changing an existing Job's pod template.

`cdo-rails` does not contain migration history or curriculum seed inputs. The
setup profile therefore initializes a fresh database; it cannot migrate or
seed an existing one. Recreate the local MySQL volume when the checked-in schema
changes. A future migration or seed job must be a separate member of the root
Docker image family.

The MySQL volume and its Kubernetes password survive Skaffold cleanup. Helm
reuses that password even when another worktree has a different generated
`cdo-local-secrets.env`. To discard the local database and start over, stop
Skaffold and run:

```sh
kubectl delete pvc mysql-data-cdo-mysql-0
kubectl delete secret cdo-local-secrets
rm cdo-local-secrets.env
```

The next `skaffold dev` generates one password for the new Secret and volume.
These commands permanently delete the local Kubernetes database.

## Run the worker

```sh
skaffold dev
```

Skaffold tails logs and removes its resources when interrupted. It syncs
matching source changes into the worker container and restarts the process.

Useful commands:

- `skaffold build` builds the root image family without deploying it.
- `skaffold run` deploys the backend without attaching a development loop.
- `k8s/bin/shell` opens `/bin/sh` in the ActiveJob worker.
- `k8s/bin/bundle_exec irb` runs a command through the locked bundle.
- `k8s/bin/rake TASK` runs the locked Rake executable.

The root [`skaffold.yaml`](../skaffold.yaml) deploys the Helm chart in
[`k8s/helm`](helm/).

### Select job priorities

Set `activeJobWorker.priorityMode` in the environment's Helm values:

```yaml
activeJobWorker:
  priorityMode: low
```

| Mode | Eligible Delayed Job priorities | Worker flags |
| --- | --- | --- |
| `both` (default) | All | None |
| `high` | Less than 10 | `--max-priority 9` |
| `low` | 10 or greater | `--min-priority 10` |

Lower numbers run first. The boundary matches `config.yml.erb`: `default`,
`mailers`, and `mailjet` use 0; `low_priority` uses 10. These filters apply to
the priority stored on each job, regardless of its queue name. Keep that
boundary in mind when changing queue priorities.

Changing the mode rolls the Deployment's pods. Running jobs are not reclassified
or interrupted by the filter. Custom `activeJobWorker.command` and `args` are
supported only in `both` mode; filtered modes require the generated command.

`activeJobWorker.terminationGracePeriodSeconds` sets how long a pod being
replaced or drained waits for its current job before Kubernetes kills the
worker. A killed job's row stays locked for `Delayed::Worker.max_run_time`
(4 hours). The chart default is 60; production and staging set 2100 to cover
the 30 minute `AnonymousGeoBackfillingJob` cap. An idle worker exits within
seconds regardless.

During migration, Kubernetes can start with `low` while existing workers
continue consuming both priorities. To move all low-priority work to Kubernetes,
the existing workers must also be configured to consume only high priorities:
set `active_job_worker_max_priority: 9` for them (`config/<env>.yml.erb`,
`globals.yml`, or `CDO_ACTIVE_JOB_WORKER_MAX_PRIORITY`) and restart them with
`bin/restart-active-job-workers`.

Run `bundle exec ruby k8s/bin/verify-worker-priorities` to check Helm modes,
generated worker commands, and invalid values without a cluster or database.

## Active Job autoscaling

The chart can create a KEDA `ScaledObject` and `TriggerAuthentication` for the
worker Deployment. KEDA owns the resulting HPA. Dashboard autoscaling remains
independent. Autoscaling is disabled by default. The shared KEDA installation
is deployed separately by `k8s-gitops`; this chart only supplies workload
resources.

Example autoscaling config for the Active Job worker deployment:

```yaml
activeJobWorker:
  priorityMode: low
  terminationGracePeriodSeconds: 2100
  autoscaling:
    enabled: true
    minReplicas: 1
    maxReplicas: 4
    jobsPerReplica: 1
    pollingInterval: 30
    awsRegion: us-east-1
```

### Generate test work

`AutoscalingTestJob` occupies one worker by sleeping for a requested integer
duration from 0 to 1800 seconds. It defaults to the low-priority queue and
inherits the normal Active Job metrics. It exercises queue scaling and job
draining; it does not simulate CPU or database load.

Deploy the class to every worker that can consume the test database, including
legacy workers, before enqueueing. In a Rails console connected to the isolated
test environment, enqueue a bounded batch:

```ruby
run_id = "keda-#{SecureRandom.uuid}"
jobs = Array.new(12) do
  AutoscalingTestJob.perform_later(run_id: run_id, duration_seconds: 180)
end
puts({run_id: run_id, job_ids: jobs.map(&:job_id)}.to_json)
```

Use `duration_seconds: 1800` for the long-job drain test. Use
`AutoscalingTestJob.set(priority: 9)` or `.set(priority: 10)` before
`perform_later` to test the priority boundary.

The job emits JSON `started` and `completed` events through `CDO.log` to stdout.
Each includes the run ID, Active Job ID, hostname (normally the pod name), PID,
requested duration, and UTC timestamp. Filter on `namespace=autoscaling_test_job`
and the run ID. Completion is logged only after the sleep returns; it does not
prove the queue row was deleted. Check the queue as well when verifying drain.
The job installs no signal handlers, so Delayed Job retains its normal
finish-current-job behavior on SIGTERM.

Pass `fail: true` to make the job raise after the sleep, in place of logging
`completed`. The `started` event is still logged, so a failing job records which
worker took it. Use one job of each kind as a smoke test of a worker's metrics,
logs and error reports:

```ruby
AutoscalingTestJob.perform_later(run_id: 'smoke-success', duration_seconds: 0)
AutoscalingTestJob.perform_later(run_id: 'smoke-failure', duration_seconds: 0, fail: true)
```

Each should add one to the `PerformCount` metric in the `code-dot-org/ActiveJob`
CloudWatch namespace, with `Outcome` of `success` or `failure`, and the `Host`
and `Platform` of the worker that ran it. The failing job also leaves one failed
`delayed_jobs` row and one error report.

## Non-local clusters

Argo CD and Kargo configuration lives in the
[`k8s-gitops`](https://github.com/code-dot-org/k8s-gitops) repository, normally
checked out beside this one. Kargo watches `ghcr.io/code-dot-org/cdo-rails` and
writes immutable image digests into the deployment values files.

See the
[`k8s-gitops` bootstrap guide](https://github.com/code-dot-org/k8s-gitops/blob/main/bootstrap/codeai-k8s/README.md)
for cluster creation and the
[`k8s-gitops` README](https://github.com/code-dot-org/k8s-gitops/blob/main/README.md)
for Argo CD deployment structure.

### AWS identity

Every pod the chart runs (worker, dashboard, one-shot jobs) uses the
ServiceAccount named by `serviceAccount.name`, `cdo-app` by default. The chart
creates it unless `serviceAccount.create` is false. The name is fixed rather
than derived from the release because the IAM trust policy spells it out as
`system:serviceaccount:<namespace>:cdo-app`; the chart assumes one release per
namespace.

On EKS the pods get AWS credentials through IAM Roles for Service Accounts
(IRSA). `k8s-gitops` creates one role per envType, `codeai-k8s-app-<envType>`,
with Crossplane, and sets `serviceAccount.annotations` in the envType values to
`eks.amazonaws.com/role-arn: <that role>`. The EKS pod identity webhook then
injects `AWS_ROLE_ARN`, `AWS_WEB_IDENTITY_TOKEN_FILE`, and `AWS_REGION` into
each container at admission, and the AWS SDK's default credential chain
assumes the role. IMDS stays disabled (`AWS_EC2_METADATA_DISABLED`), so a pod
without the annotation has no AWS credentials at all rather than the node's.

The annotation is read only when a pod is admitted, so the chart hashes
`serviceAccount.annotations` into the pod template; changing the role ARN rolls
the pods. The Kubernetes API token is not mounted (`automountServiceAccountToken:
false`); the webhook adds its own token volume for STS, independent of that
setting.

The role's policy lives in `k8s-gitops`
(`apps/infra/standard-envtypes/chart/templates/aws/`). It is the legacy
CloudFormation `CDOPolicy` minus what a worker never does, with S3 scoped to
named buckets. Jobs that need a new AWS permission change that policy, not the
chart.

require 'cdo/aws/rds'
require 'cdo/aws/rds/rolling_maintenance'
require lib_dir 'cdo/data/logging/rake_task_event_logger'
include TimedTaskWithLogging

namespace :rds do
  # Provide all 3 arguments:
  #   bundle exec rake rds:clone_cluster SOURCE_CLUSTER_ID=my-favorite-cluster CLONE_CLUSTER_ID=my-second-fav INSTANCE_TYPE=db.r7i.large
  # Use default 'db.r7i.xlarge' instance type, which is likely the smallest that can operate on a clone of the
  # production cluster, which is the most common usage of this task:
  #   bundle exec rake rds:clone_cluster SOURCE_CLUSTER_ID=my-favorite-cluster CLONE_CLUSTER_ID=my-second-fav
  # Use default clone id (suffix source cluster id with '-clone'):
  #   bundle exec rake rds:clone_cluster SOURCE_CLUSTER_ID=my-favorite-cluster
  desc 'Clone SOURCE_CLUSTER_ID to optional CLONE_CLUSTER_ID with optional INSTANCE_TYPE.'
  timed_task_with_logging :clone_cluster do
    options = {
      source_cluster_id: ENV.fetch('SOURCE_CLUSTER_ID'),
      clone_cluster_id: ENV.fetch('CLONE_CLUSTER_ID', nil),
      instance_type: ENV.fetch('INSTANCE_TYPE', nil)
    }
    Cdo::RDS.clone_cluster(**options.compact)
  end

  desc 'Delete CLUSTER_ID'
  timed_task_with_logging :delete_cluster do
    raise StandardError.new("CLUSTER_ID environment variable is required.") unless ENV['CLUSTER_ID'].present?
    Cdo::RDS.delete_cluster(ENV.fetch('CLUSTER_ID'))
  end

  #   bundle exec rake rds:scale_cluster CLUSTER_ID=my-production-cluster INSTANCE_TYPE=db.r7i.12xlarge DRY_RUN=1
  desc 'Change every instance in CLUSTER_ID to INSTANCE_TYPE, one at a time, behind a temporary reader.'
  timed_task_with_logging :scale_cluster do
    Cdo::RDS::RollingMaintenance.new(
      cluster_id: ENV.fetch('CLUSTER_ID'),
      change: Cdo::RDS::RollingMaintenance::InstanceClassChange.new(ENV.fetch('INSTANCE_TYPE'))
    ).run(dry_run: ENV['DRY_RUN'].present?)
  end
end

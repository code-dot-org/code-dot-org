require 'cdo/aws/metrics'
require 'cdo/honeybadger'
require 'cdo/active_job_backend'

module ActiveJobMetrics
  extend ActiveSupport::Concern

  METRICS_NAMESPACE = 'code-dot-org/ActiveJob'.freeze

  included do
    # Parent class callbacks are called in addition to any callbacks defined in the job subclass
    # Callback functions are executed in the following order:
    #   before_enqueue and around_enqueue(before) in any order
    #   Job is added to database or other queue store
    #   after_enqueue and around_enqueue(after) in any order
    #   before_perform and around_perform(before) in any order
    #   job is performed
    #   after_perform and around_perform(after) in any order
    # When both the Parent and Child class define the same callback, they may be called in any order.
    # Also note that jobs executed via `.perform_now` will not trigger the `enqueue` callbacks.
    # https://guides.rubyonrails.org/v6.0/active_job_basics.html#available-callbacks
    after_enqueue :report_job_count
    before_perform :report_wait_time
    after_perform :report_performance
    around_perform :report_outcome
  end

  protected def common_dimensions
    [
      {name: 'Environment', value: CDO.rack_env},
      {name: 'JobName', value: self.class.name},
    ]
  end

  protected def mine(jobs)
    jobs.where('handler LIKE ?', "%job_class: #{self.class.name}%")
  end

  # Failed jobs are those that have failed at least once.
  def self.failed_jobs
    Delayed::Job.where.not(failed_at: nil)
  end

  def failed_jobs
    mine(ActiveJobMetrics.failed_jobs)
  end

  # Queued jobs includes all jobs that aren't yet complete, including those scheduled
  # to run in the future, those currently running, and those that are waiting to run
  def self.queued_jobs
    Delayed::Job.where(failed_at: nil)
  end

  def queued_jobs
    mine(ActiveJobMetrics.queued_jobs)
  end

  # Workable jobs are queued jobs that are eligible to run now (run_at is not in the future)
  def self.workable_queued_jobs
    queued_jobs.where('run_at <= ?', _now_utc)
  end

  def workable_queued_jobs
    mine(ActiveJobMetrics.workable_queued_jobs)
  end

  # Overridable for testing
  def self._now_utc
    Time.now.utc
  end

  # Pending jobs are those that could be run/running schedule-wise, but have either not yet started
  # or have not yet run to completion (success/failure)
  def self.pending_jobs
    queued_jobs.where('run_at <= ?', _now_utc)
  end

  def pending_jobs
    mine(ActiveJobMetrics.pending_jobs)
  end

  # Waiting To Start Jobs are those that would be valid to run but are not currently being run (="not locked")
  def self.waiting_to_start_jobs
    pending_jobs.where(locked_at: nil)
  end

  def waiting_to_start_jobs
    mine(ActiveJobMetrics.waiting_to_start_jobs)
  end

  def self.running_jobs
    Delayed::Job.where.not(locked_at: nil)
  end

  def running_jobs
    mine(ActiveJobMetrics.running_jobs)
  end

  def self.oldest_job_age_s(jobs)
    oldest_job = jobs.order(:run_at).first
    oldest_job ? _now_utc - oldest_job.run_at : 0
  end

  def self.oldest_pending_job_age_s
    oldest_job_age_s(pending_jobs)
  end

  def oldest_pending_job_age_s
    ActiveJobMetrics.oldest_job_age_s(pending_jobs)
  end

  def self.oldest_waiting_to_start_job_age_s
    oldest_job_age_s(waiting_to_start_jobs)
  end

  def oldest_waiting_to_start_job_age_s
    ActiveJobMetrics.oldest_job_age_s(waiting_to_start_jobs)
  end

  def self.report_metrics(job_class, dimensions:, report_overall_metrics: false)
    metrics = [
      {
        metric_name: 'QueuedJobCount',
        value: job_class.queued_jobs.count,
        unit: 'Count',
        timestamp: Time.now,
        dimensions: dimensions,
      },
      {
        metric_name: 'WorkableQueuedJobCount',
        value: job_class.workable_queued_jobs.count,
        unit: 'Count',
        timestamp: Time.now,
        dimensions: dimensions,
      },
      {
        metric_name: 'PendingJobCount',
        value: job_class.pending_jobs.count,
        unit: 'Count',
        timestamp: Time.now,
        dimensions: dimensions
      },
      {
        metric_name: 'FailedJobCount',
        value: job_class.failed_jobs.count,
        unit: 'Count',
        timestamp: Time.now,
        dimensions: dimensions,
      },
      {
        metric_name: 'WaitingToStartJobCount',
        value: job_class.waiting_to_start_jobs.count,
        unit: 'Count',
        timestamp: Time.now,
        dimensions: dimensions,
      },
      {
        metric_name: 'RunningJobCount',
        value: job_class.running_jobs.count,
        unit: 'Count',
        timestamp: Time.now,
        dimensions: dimensions,
      },
      {
        metric_name: 'OldestPendingJobAge',
        value: job_class.oldest_pending_job_age_s,
        unit: 'Seconds',
        timestamp: Time.now,
        dimensions: dimensions,
      },
      {
        metric_name: 'OldestWaitingToStartJobAge',
        value: job_class.oldest_waiting_to_start_job_age_s,
        unit: 'Seconds',
        timestamp: Time.now,
        dimensions: dimensions,
      },
    ]

    if report_overall_metrics
      current_worker_count = ActiveJobMetrics.worker_count
      current_running_jobs_count = ActiveJobMetrics.running_jobs.count

      overall_metrics = [
        {
          metric_name: 'WorkerCount',
          value: current_worker_count,
          unit: 'Count',
          timestamp: Time.now,
          dimensions: dimensions,
        },
        {
          metric_name: 'PercentWorkersIdle',
          value: current_worker_count > 0 ? ((current_worker_count - current_running_jobs_count) / current_worker_count.to_f) * 100 : 0,
          unit: 'Percent',
          timestamp: Time.now,
          dimensions: dimensions,
        }
      ]
      metrics.concat(overall_metrics)

      jobs = job_class.pending_jobs
      priorities = {
        'high' => jobs.where('priority < 10'),
        'low' => jobs.where('priority >= 10'),
      }
      timestamp = Time.now
      priorities.each do |priority, priority_jobs|
        metrics << {
          metric_name: 'PendingJobCount',
          value: priority_jobs.count,
          unit: 'Count',
          timestamp: timestamp,
          dimensions: dimensions + [{name: 'Priority', value: priority}],
        }
      end
    end

    Cdo::Metrics.push(METRICS_NAMESPACE, metrics)
  end

  def self.report_overall_queue_metrics
    ActiveJobMetrics.report_metrics(ActiveJobMetrics, dimensions: [{name: 'Environment', value: CDO.rack_env}], report_overall_metrics: true)
  end

  def self.worker_count
    Cdo::ActiveJobBackend::ExistingWorkers.get_workers_from_ps.size
  end

  protected def report_job_count
    ActiveJobMetrics.report_overall_queue_metrics
    ActiveJobMetrics.report_metrics(self, dimensions: common_dimensions)
  rescue => exception
    Observability::Errors.report(exception, error_message: 'Error reporting ActiveJob metrics')
  end

  protected def report_wait_time
    # Record the time the job started
    @perform_started_at = Time.now
    @enqueued_or_started_at = Time.now

    # Log wait times only for jobs that were enqueued
    return if enqueued_at.nil?

    @enqueued_or_started_at = enqueued_at
    wait_time = @perform_started_at - @enqueued_or_started_at

    Cdo::Metrics.push(
      METRICS_NAMESPACE, [
        {
          metric_name: 'WaitTime',
          value: wait_time,
          unit: 'Seconds',
          timestamp: Time.now,
          dimensions: common_dimensions,
        },
      ]
    )
  rescue => exception
    Observability::Errors.report(exception, error_message: 'Error reporting ActiveJob metrics')
  end

  protected def report_performance
    perform_complete_at = Time.now

    Cdo::Metrics.push(
      METRICS_NAMESPACE, [
        {
          metric_name: 'ExecutionTime',
          value: perform_complete_at - @perform_started_at,
          unit: 'Seconds',
          timestamp: Time.now,
          dimensions: common_dimensions,
        },
        {
          metric_name: 'TotalTime',
          value: perform_complete_at - @enqueued_or_started_at,
          unit: 'Seconds',
          timestamp: Time.now,
          dimensions: common_dimensions,
        },
      ]
    )
  rescue => exception
    Observability::Errors.report(exception, error_message: 'Error reporting ActiveJob metrics')
  end

  # Counts each perform attempt once, as "success" or "failure".
  #
  # "success" means only that the attempt finished without raising. That
  # includes an attempt the job's own callbacks abort or skip, so that perform
  # never runs. "failure" means it raised, including an exception that
  # rescue_from, retry_on or discard_on handles afterwards.
  #
  # Nothing but the yield and the flag belongs here: the exception has to
  # propagate untouched, and the push helper must not raise out of ensure.
  protected def report_outcome
    succeeded = false
    yield
    succeeded = true
  ensure
    push_perform_count(succeeded ? 'success' : 'failure')
  end

  # Pushes one PerformCount datum, from ActiveJob worker processes only, so
  # that the metric means "a queue worker ran this job".
  #
  # Host is the deployment's site hostname. It tells apart deployments that
  # share an Environment.
  #
  # Host and Platform are added here and not to common_dimensions: CloudWatch
  # matches dimension sets exactly, so adding them there would rename every
  # existing series.
  #
  # This runs from an ensure, so it must never raise. An error here would fail
  # a successful job, or replace the exception of a failed one.
  protected def push_perform_count(outcome)
    return unless CDO.running_active_job_worker?

    Cdo::Metrics.push(
      METRICS_NAMESPACE, [
        {
          metric_name: 'PerformCount',
          value: 1,
          unit: 'Count',
          timestamp: Time.now,
          dimensions: [
            {name: 'Environment', value: CDO.rack_env},
            {name: 'Host', value: CDO.dashboard_hostname},
            {name: 'JobName', value: self.class.name},
            {name: 'Outcome', value: outcome},
            {name: 'Platform', value: CDO.compute_platform},
          ],
        },
      ]
    )
  rescue => exception
    begin
      Observability::Errors.report(exception, error_message: 'Error reporting ActiveJob metrics')
    rescue
      # Reporting failed too. Nothing here may change the job's result.
    end
  end
end

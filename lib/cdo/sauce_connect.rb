require 'open3'
require 'timeout'

# Starts the Sauce Connect Proxy

module Cdo
  module SauceConnect
    # How many seconds to wait for the "you may start your tests" message
    SC_START_TIMEOUT_S = 120
    SC_START_MESSAGE = "you may start your tests"
    SC_STDOUT_PREFIX = "Sauce Connect Proxy"
    LOG_FILE_PATH = deploy_dir('log/sc.log')

    @pid = nil

    class << self
      # Starts the Sauce Connect Proxy, which allows tunneling connections from our local server to Sauce Labs
      # This method blocks until sc prints the "you may start your tests" message to log/sc.log.
      # sc will continue running in the bg even when ruby exits.
      def start_sauce_connect(dump_logs: false, verbose: false, pilot_host: nil, tunnel_name: CDO.saucelabs_tunnel_name)
        log_file = open_log_file

        # Verify that required parameters are set in locals.yml
        raise "saucelabs_username must be set in locals.yml" unless CDO.saucelabs_username
        raise "saucelabs_authkey must be set in locals.yml, use 'Access Key' from https://app.saucelabs.com/user-settings" unless CDO.saucelabs_authkey
        raise "saucelabs_tunnel_name must be set in locals.yml, 'cdo-tunnel' is a good default choice" if tunnel_name.to_s.empty?

        # Regexes defining the localhost domains we want to tunnel:
        tunnel_domains = [
          %q(.*\.code.org),
          %q(.*\.csedweek.org),
          %q(.*\.hourofcode.com),
          %q(.*\.codeprojects.org),
        ].join(',')

        if pilot_host
          unless /\Aadhoc-[a-z0-9-]+-studio\.cdn-code\.org\z/.match?(pilot_host)
            raise ArgumentError, 'Expected a disposable Studio adhoc hostname'
          end
          raise ArgumentError, 'Research environment is excluded' if pilot_host == 'adhoc-bugcrowd-studio.cdn-code.org'
          tunnel_domains = "^#{Regexp.escape(pilot_host)}$"
        end

        cmd = [
          "sc", "run",
          "--region", "us-west-1",
          "--tunnel-domains", tunnel_domains,
          "--tunnel-name", tunnel_name,
        ]

        cmd += ["--log-level", "info"] if verbose

        env = {
          "SAUCE_USERNAME" => CDO.saucelabs_username,
          "SAUCE_ACCESS_KEY" => CDO.saucelabs_authkey
        }

        @pid = Process.spawn(env, *cmd, out: log_file.path, err: log_file.path)
        log "starting sc, pid = #{@pid}, see log at #{log_file.path}"

        # Block waiting for `sc` to print "you may start your tests"
        tests_started, log_lines = tests_started?(log_file)

        if tests_started == :success
          log "SUCCESS, sc is running in the background, you can stop it with `killall sc`"

          at_exit {dump_log_file} if dump_logs

          return @pid
        else
          puts
          puts "Log:"
          puts log_lines.map {|line| "  #{line}"}.join
          puts
          msg = tests_started == :timeout ?
            "ERROR: timed out waiting #{SC_START_TIMEOUT_S} seconds for '#{SC_START_MESSAGE}', stopping sc" :
            "ERROR: couldn't start sc, stopping sc"
          stop_sauce_connect
          log msg
          raise "#{msg}, see log at #{log_file.path}"
        end
      ensure
        log_file.close
      end

      def stop_sauce_connect
        Process.kill("TERM", @pid) # kill sc process
      rescue Errno::ESRCH
      end

      private def open_log_file
        FileUtils.mkdir_p File.dirname(LOG_FILE_PATH) # create log dir if it doesn't exist
        File.open(LOG_FILE_PATH, 'a+') # open log file, create if it doesn't exist, seek to the end
      end

      # make log file contents visible in drone output
      private def dump_log_file
        puts File.read(LOG_FILE_PATH)
      end

      private def process_exited?
        Process.waitpid(@pid, Process::WNOHANG)
      end

      # Scan the log output of sc looking for the "you may start your tests" message
      # timeout if more than SC_START_TIMEOUT_S seconds pass without seeing the message
      private def tests_started?(log_file)
        lines = []
        Timeout.timeout(SC_START_TIMEOUT_S) do
          # Keep reading from the end of log_file unless the process exits
          until process_exited?
            sleep 0.1
            while (line = log_file.gets)
              lines << line
              if line.strip.include?(SC_START_MESSAGE)
                return :success, lines
              end
            end
          end
          lines << log_file.readlines # read any remaining lines
        end
        return :failure, lines
      rescue Timeout::Error
        return :timeout, lines
      end

      private def log(message)
        puts "#{SC_STDOUT_PREFIX}: #{message}"
      end
    end
  end
end

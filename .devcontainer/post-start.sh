#!/bin/bash
# devcontainer.json's postStartCommand: SETUP.md's `rake build` with the
# slow legs off. It fails rather than handing over a half-migrated schema.
set -euo pipefail
cd "$(dirname "$0")/.."

# S3 holds an apps package only for a tree the staging server has built.
# For any other tree, build the package here, as an adhoc does.
if ! bundle exec rake package:apps:update; then
  bundle exec rake build:apps
  bundle exec ruby -r ./deployment -r cdo/rake_utils -r cdo/aws/s3_packaging -e '
    packager = S3Packaging.new("apps", apps_dir, apps_build_trigger_paths, dashboard_dir("public/apps-package"))
    packager.decompress_package(packager.create_package("/build/package"))'
fi

CDO_SKIP_SEED=true CDO_BUILD_APPS=false CDO_BUILD_STUDIO=false bundle exec rake build

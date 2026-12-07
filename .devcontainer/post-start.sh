#!/bin/bash
# devcontainer.json's postStartCommand: SETUP.md's `rake build` with the
# slow legs off. It fails rather than handing over a half-migrated schema.
set -euo pipefail
cd "$(dirname "$0")/.."

CDO_SKIP_SEED=true CDO_BUILD_APPS=false CDO_BUILD_STUDIO=false bundle exec rake build

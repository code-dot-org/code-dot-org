# Cognito viewer authorization

Copy sites.example.json to sites.json. Fill in the real pool, HTTPS Cognito domain, browser client and exact protected hosts. Add the Cognito-created Workspace provider group only for environments accessible to staff assigned to the SAML app. Assign invited partners to explicit site groups. Register each exact HTTPS callback ending in /_edge/callback on the browser client.

Machine grants take this form inside one site's jobs list:

    {"clientId":"ACTUAL_SLACKBOT_CLIENT_ID","scope":"studio-edge/test-status","paths":["/ui_test/test_status_Eyes.html"],"directories":["/api/v1/test_logs/"]}

List all required status pages individually. Directory grants authorize all descendants; use only reviewed read-only routes. An HTTP job sends its Cognito access token in X-Studio-Edge-Token. The PDF browser uses a host-only, Secure, HttpOnly __Host-edge-job cookie so external redirects and assets cannot receive the token. Both credentials use the same workload grant checks. Unknown hosts, unlisted routes, noncanonical machine paths and wrong clients are denied. Verify that each origin accepts the intended distribution. A security group that accepts every CloudFront origin-facing address only identifies AWS infrastructure. Where the origin is shared, confirm the protected host is bound to the intended distribution before enabling it. Exclude credential headers, cookies and callback query strings from access logs and telemetry.

Run npm ci and npm test with Node 22. Run ./package.sh sites.json /absolute/path/edge.zip, upload the zip under an immutable object key in us-east-1, then use the edge versions template in infrastructure. Keep the host policy with the reviewed release configuration. It contains public client identifiers and entitlements, never client secrets. Update the distribution and check the actual associated version after publishing. A valid browser access token can remain usable until expiry. Account for the upstream SSO and Cognito login sessions when testing offboarding. Revert to the prior reviewed versions if a new release fails.

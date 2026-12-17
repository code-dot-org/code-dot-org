# Verify Workspace and invited guest sign-in

Run this combined sign-in check from a reviewed revision containing both the [Studio sign-in change](https://github.com/code-dot-org/code-dot-org/pull/67705) and the private-origin change. Use the [shared infrastructure](https://github.com/code-dot-org/infrastructure/pull/80) for this rehearsal and later rollouts. Only the Studio site is disposable. Use synthetic content while its legacy origin is reachable.

## Prepare shared sign-in

Follow the [infrastructure deployment instructions](https://github.com/code-dot-org/infrastructure/blob/dave2-edge-auth/README.md#edge-auth-for-nonproduction-studio) to preview and deploy `studio-edge-auth-identity` with Make. Use the identity stack's WorkspaceEntityId and WorkspaceAcsUrl outputs for the Google Workspace SAML app. Assign the app to the authorized employee group, map primary email to email, and apply Google's metadata to the same identity stack. Confirm the browser client offers Workspace and Cognito sign-in.

Use the [viewer release instructions](https://github.com/code-dot-org/code-dot-org/blob/dave2-edge-auth/aws/cloudformation/edge-session/README.md) to package the reviewed site policy, publish the archive and deploy `studio-edge-auth-viewer`. Check that the registered callback and policy hostname match the disposable site. Record the two published viewer versions before enabling the site.

## Launch the disposable site

From that combined revision, preview the adhoc with CloudFront, frontends and a load balancer. Keep the current origin route for the first sign-in. Review the target environment and change set before confirming.

```sh
RACK_ENV=adhoc RAILS_ENV=adhoc STACK_NAME=adhoc-edge-auth \
  BRANCH="${STUDIO_REVIEWED_BRANCH:?Set the branch containing both reviewed changes}" FRONTENDS=1 DATABASE=1 CDN_ENABLED=1 \
  EDGE_AUTH=1 ORIGIN_MIGRATION_PHASE=public bundle exec rake adhoc:start
```

Use the reviewed application revision when launching after merge. The shared viewer version parameters are under `/studio/edge-auth`.

## Check both paths

1. Open a protected Studio page in a fresh browser. Sign in through Workspace as an assigned employee and confirm the original page opens. Repeat with an unassigned employee and verify access is denied.
2. Invite a named guest in the Studio Edge Auth user pool and add the account to `studio-edge-partners`. In a separate browser profile, open the same page. Use the temporary password, choose a new password, enroll an authenticator and confirm the browser returns to Studio.
3. Check that an invited account outside the site's allowed groups is denied and public self-signup is disabled. Record outcomes without passwords, tokens or MFA enrollment codes.
4. Continue with the [private-origin rehearsal](private-origin.md). Retire the disposable site and revoke temporary guest access after testing. Keep the shared identity service, Google app and viewer stacks for subsequent rollouts.

# /cloudformation

This directory contains CloudFormation stack templates, associated Custom Resource Lambda functions, and some other related scripts and configuration.

- [`cloud_formation_stack.yml.erb`](cloud_formation_stack.yml.erb) - Stack template for the monolithic Code.org application.
- `*.yml`, `*.yml.erb` (e.g., [vpc.yml.erb](vpc.yml.erb), [iam.yml.erb](iam.yml.erb), [data.yml.erb](data.yml.erb), [lambda.yml.erb](lambda.yml.erb), [alerting.yml.erb](alerting.yml.erb), [`geocoder.yml`](geocoder.yml), [`drone-stack.yml`](drone-stack.yml)) - Various other standalone or service-oriented stack templates.
- `*.js, *.rb` (e.g., [`ami-manager.js`](ami-manager.js), [`count_asg.js`](count_asg.js), [`fast_snapshot_restore.rb`](fast_snapshot_restore.rb)) - Custom Resource Lambda function code.
- `package.json`, `yarn.lock`, `test/*` -  Package definitions and test files related to Custom Resource Lambda functions.

## Edge auth

Level Builder, test, staging and adhoc stacks put one shared Basic Auth
credential in front of the studio host (`<stack>-studio.code.org`, or
`adhoc-<name>-studio.cdn-code.org`), checked at CloudFront before the
application's own login. Main hosts such as `test.code.org` are not served by
this template's distribution and are not gated. It keeps scanners and casual
traffic off internal hosts; it is not access control, and it fixes no
vulnerability behind it. Production never has it:
`AWS::CloudFront.distribution_config` refuses.

Pieces:

- [`edge-auth.js.erb`](edge-auth.js.erb), deployed by
  [`edge-auth.yml.erb`](edge-auth.yml.erb) (`rake stack:edge-auth:start`) as
  two account-wide CloudFront Functions: `EdgeAuth`, and
  `EdgeAuthAcceptLanguage`, which also does what `AcceptLanguage` does. A
  cache behavior takes one viewer-request function, so a gated behavior gets
  `EdgeAuthAcceptLanguage` exactly where it would have had `AcceptLanguage`.
  Its language tags ([`partials/accept_language_tags.json`](partials/accept_language_tags.json))
  are the deployed `AcceptLanguage` function's, and a test holds the two equal.
- The credential lives in a CloudFront KeyValueStore owned by the
  infrastructure repository (`aws/common/edge-auth-kvs.yml`), which also
  holds `bin/edge_auth_rotate` and the rotation and rollback procedure.
- `Cdo::CloudFormation::CdoApp#edge_auth?` decides per stack.

Behavior:

- The current credential and, until retired, the previous one are accepted,
  as an `Authorization: Basic` header or as the `cdo_edge_auth` cookie
  (the base64 token; for automated browsers that cannot answer a prompt).
  The gate removes whichever it consumed before the request reaches the origin.
- No credential or a wrong one gets 401 with a Basic challenge. A missing,
  empty or malformed current credential, or an unreadable store, gets 503:
  the gate fails closed.
- Unauthenticated: `GET`/`HEAD /health_check` (external uptime monitors) and
  CORS preflights (`OPTIONS` with `Origin` and `Access-Control-Request-Method`),
  which browsers never send credentials on.

Coverage:

- Adhocs default to CloudFront (`CDN_ENABLED`), since the gate runs there.
  Creating a new adhoc without it fails unless `EDGE_AUTH=off`. An existing
  non-CDN adhoc keeps working ungated, with a warning, until
  `rake adhoc:cdn:start` converts it.
- `EDGE_AUTH=off` is the only exception, is refused outside adhoc, and is
  kept in the stack's `Op:EdgeAuth` tag. Whether the Bugcrowd adhoc uses it,
  or researchers receive the shared credential (which also opens Level
  Builder), is undecided.
- A gated stack's load balancer (or, without one, its daemon) uses
  `VPC-ALBSecurityGroup`, which admits only CloudFront on 443, so the
  `origin-*` hostname is not a way around the gate. `vpc.yml.erb` lets that
  group reach the web servers.
- Not covered: the Web Lab preview hosts (`*.preview.<stack>.codeprojects.org`,
  `*.preview.<stack>.codeaiprojects.org`) reach the same origin through their
  own distributions. Routing confines them to the preview controllers, but
  Rack middleware ahead of routing (the Files API, `/v3/...`) still answers there.

Automated callers read `CDO.edge_auth_credential` ("username:password"; an
AWS Secret on test, staging, levelbuilder and adhoc) through `Cdo::EdgeAuth`,
which hands it out only for https requests to the gated studio hosts and
never in production. Callers: the UI test runner and Playwright suites,
lesson-plan and curriculum PDF generation, the `/xhr` and `/media` proxies,
image moderation, the rubric job's stub AI proxy (as the cookie, since its
Authorization header carries the proxy key) and `test:wait_for_test_server`.
Java Builder cannot hold the credential, so behind the gate dashboard gives
it presigned S3 links for assets. In the browser, Python Lab and Web Lab 2
load assets through `apps/src/util/edgeAuth.ts`.

## See also

- [`stack.rake`](../../lib/rake/stack.rake), [`adhoc.rake`](../../lib/rake/adhoc.rake) - Rakefiles implementing `stack:*` / `adhoc:*` commands for managing various CloudFormation stacks.
- [`AWS::CloudFormation`](../../lib/cdo/aws/cloud_formation.rb) - Class managing configuration and deployment of AWS CloudFormation stacks.
- [`Cdo::CloudFormation::StackTemplate`](../../lib/cdo/cloud_formation/stack_template.rb) - Controller class providing the ERB binding context for CloudFormation stack templates.
- [`Cdo::CloudFormation::CdoApp`](../../lib/cdo/cloud_formation/cdo_app.rb) - Stack-template controller specific to the monolithic Code.org application stack.

## Testing Out CloudFormation Templates Old and New

So you've changed a cloudformation template, call it 'template.yml', or created a new one. How do you test your changes without affecting production services?

First, consult [Specific Template/Stack Notes](#specific-template-stack-notes) to see if there are any for your stack of interest.

### If you have a .yml.erb file

If you're dealing with a .yml.erb file, you'll need to search for the right ruby/rake code to either render it to a template .yml, or directly deploy it. Good places to start your search would be the `lib/rake/stack.rake` file, or there may be a ruby script nearby the file.

### If you have a .yml file

Most .yml files (see Exceptions below) are straight forward to deploy and test :

- Login to the __codeorg-dev__ AWS account
- Select your region, Oregon suggested
- Go to CloudFormation->Stacks
- Click Create Stack->With New Resources
- Select the "Upload a template file" option
- Upload a template file: click "Choose File" button and select your template.yml file
- Click the Next button to go to the Parameters page
- Set "Stack name" to a unique descriptive name for your deploy (a branch?)
- Fill in any other parameters as appropriate and specific to your particular template which defines them. Some of the params may require research to figure out.
- Add the tag "created_by" with your email as the value
- Click "Next" a few times then "Submit" to start your stack creating
- Remember to come back and delete the stack when you're finished testing

#### Exceptions

Incomplete list of .yml files may require a script to regenerate or test:

- access_logs.yml

## Specific Template/Stack Notes

### IAM

The IAM stack is deployed manually by an AWS Admin. Best practice is to create a PR, obtain approval, then attempt the deployment before merging. If there are issues, fix them in the PR and only merge the PR after the code is known to be good.

To validate the "iam.yml.erb" template:

```
export AWS_PROFILE=codeorg-admin
# optionally prefix the following with VERBOSE=1
bundle exec rake stack:iam:validate RAILS_ENV=production
unset AWS_PROFILE
```

To update the stack, you will need to set the `ADMIN` environment variable to [change the role](https://github.com/code-dot-org/code-dot-org/blob/staging/lib/cdo/aws/cloud_formation.rb#L207) executing the change.

```
export AWS_PROFILE=codeorg-admin
ADMIN=1 bundle exec rake stack:iam:start RAILS_ENV=production
unset AWS_PROFILE
```

### domain_redirect

"domain_redirect.yml.erb" describes a generic domain redirect stack, and is used with "domain_redirect_deploy.sh"

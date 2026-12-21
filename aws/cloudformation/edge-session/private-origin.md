# Private origin rollout

Use a disposable adhoc with a CDN, frontends and a load balancer for the first rehearsal. Check each subnet's AWS zone ID against the supported VPC origin zones and confirm it has free addresses. Inventory every distribution and direct caller of the current origin. Check the certificate on the new HTTPS listener covers the private origin hostname. Keep the application revision and any viewer authorization fixed during the cutover.

The stack parameter `OriginMigrationPhase` defaults to `public`. The stack tasks accept it as `ORIGIN_MIGRATION_PHASE` and preserve the previous value on subsequent updates. Preview each change set separately.

| Phase | Expected change |
| --- | --- |
| `prepare` | Add the internal load balancer, a separate target group and the VPC origin. The current load balancer continues serving. Wait for healthy targets in every selected zone and the VPC origin to finish deploying. |
| `switch` | Route Studio and both project-preview distributions through the private origin. Wait for all three distributions to finish deploying. Use uncached requests and the new load balancer's access logs to confirm traffic moved. |
| `locked` | Replace the old load balancer's security groups with an empty-ingress group. Its DNS record, listeners and targets remain in place for rollback. Confirm the old hostname and any public EC2 address cannot serve Studio. |

Before locking, return to `prepare`, verify the previous route, and repeat the switch. After locking, rollback needs two updates. Return to `switch` to restore the previous load balancer's ingress, confirm it can serve traffic, then return to `prepare` to move traffic back. Preserve the frontend and CDN topology during all phase changes. Stop on an unexpected replacement, unhealthy target, failed sign-in, or a preview serving content from another host. Record availability from uncached checks throughout. Treat the retained public load balancer as a temporary rollback resource with an owner and a retirement date.

The phase is available for load-balanced, CDN-enabled staging, test, Levelbuilder and ordinary adhocs. Standalone EC2 adhocs need a separate migration design. Review the externally managed preview records and other callers before each shared environment cutover. [AWS VPC origin requirements and restrictions](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-vpc-origins.html)

[Verify Workspace and invited guest sign-in](guest-pilot.md) on a disposable site once the Studio sign-in feature is available. The origin migration can be reviewed and exercised independently.

# Security and production operations

Dwello enforces security checks in the Convex backend, including for callers that use the API directly. This document describes the controls in the repository and the checks required on a hosted deployment.

## Application controls

- **Authentication and isolation.** Convex Auth manages password hashing, password verification limits, access tokens, refresh rotation, and sign-out. The app uses five-minute access tokens and a 12-hour maximum session lifetime, with a two-hour refresh inactivity limit. Mutations derive the workspace ID from the authenticated session and check the ownership of all referenced records.
- **Request validation.** Convex validators enforce the argument shape and typed document IDs. Zod enforces field lengths, valid dates and emails, allowed categories and image paths, integer money amounts, and numeric bounds. Lease overlap, payment balances, and currency changes are checked against stored data.
- **Output handling.** The UI renders stored content as React text. CSV export quotes each cell and prefixes formula-like values, including values with leading whitespace. The browser displays deliberate application errors and a generic message for unexpected failures.
- **Browser policy.** The production build restricts scripts to the app origin and network connections to the app and its configured Convex origin. The build emits `dist/_headers` with the HTTP policy, frame protection, HSTS, MIME-sniffing protection, referrer policy, and restrictions on unused browser permissions. An HTML policy provides a fallback for resource loading. Frame protection and HSTS require HTTP response headers on the deployed site.
- **Dependency checks.** CI scans the locked dependency tree with `npm audit --audit-level=high` and runs the tests and build.

## Abuse limits

The [rate policy](convex/lib/rateLimits.ts) uses Convex's transactional rate-limiter component. Limits are token buckets, so bursts and refill rates differ.

| Operation            | Scope                                                 | Burst and refill                         |
| -------------------- | ----------------------------------------------------- | ---------------------------------------- |
| New password account | Per address, when available                           | 6 initially, refilling at 12 per hour    |
| **Test login**       | Per address, when available                           | 30 initially, refilling at 12 per minute |
| Sign-in              | Per address, when available                           | 15 initially, refilling at 30 per minute |
| App writes           | Per workspace                                         | 20 initially, refilling at 60 per minute |
| Invoice generation   | Per workspace, in addition to the general write limit | 3 initially, refilling at 10 per minute  |
| Password changes     | Per account                                           | 3 initially, refilling at 5 per hour     |

Auth routes also have deployment-wide limits for signup, demo entry, sign-in, and refresh. Test login seeds a fresh workspace and issues a session in one mutation. The backend uses Convex request metadata and hashes available IP addresses before using them as limiter keys. Successful app writes and handled authentication failures consume tokens. Mutations that throw roll back their writes, including any rate-limit state written in that transaction.

Workspaces have [record limits](convex/lib/capacity.ts) for properties, units, tenants, leases, invoices, payments, and maintenance tickets. Convex enforces these limits when writing, and the reactive workspace query checks its bounds before returning data. Larger portfolios need paginated views before those limits are raised.

## Before accepting real tenant data

1. **Separate review from real use.** Keep the public **Test login** demo on its own Convex deployment with sample data. Provision real accounts separately, then set the Convex environment variable `DWELLO_REGISTRATION=closed` to disable new accounts and demo sign-ins on that deployment. Existing accounts can still sign in.
2. **Verify hosting controls.** Use HTTPS and inspect the response headers on the actual domain. Hosts such as [Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/headers/) and [Netlify](https://docs.netlify.com/manage/routing/headers/) read `_headers`; other hosts need an equivalent header configuration. Test direct links and browser sign-in on the deployed site.
3. **Set up monitoring and recovery.** Configure usage alerts and log review on the production Convex project. Set retention for demo data, back up production data, and test restoration. Keep development and production deploy keys separate.
4. **Review account and deployment controls.** Set access permissions for the hosting and Convex accounts, protect the main branch with required checks, and arrange an independent security review before a real-data launch. If the operating environment requires MFA, self-service recovery, or organization roles, extend authentication and authorization before rollout.

The app has automated checks for abuse and isolation. It has not been independently penetration-tested or operated under production load.

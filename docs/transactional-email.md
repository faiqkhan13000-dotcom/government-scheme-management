# Resend transactional email

## Access policy

Public registration collects the user’s name, normalized email and password. The browser presents a six-digit code for five minutes in the registration tab. Only verified accounts can sign in. The operator invitation flow remains available for pre-provisioned accounts. Use the authenticated scheduler for retries and the post-response worker for immediate local delivery.

1. Use Node 22. Run `npm ci` and `npm run db:generate`.
2. Set the server variables below in the deployment secret store. For local development edit the ignored `.env.local`. Use one staging origin per database. The CLI reads exported variables before files. Use an explicit DATABASE_URL and the same mail settings as the target deployment. Do not use staging credentials against production.
3. In Resend verify your sending domain, publish the supplied DNS records and confirm verification. Create a **Sending access** key scoped to that domain. Disable click and open tracking for authentication messages. Links carry the credential in a URL fragment so it stays out of request URLs. Email scanners opening the page cannot consume links without submitting the form.
4. Back up the release database. Review `npm run db:production:status`, run `npm run db:production:deploy`, then `npm run db:production:check` with the production template's pooler settings. For standard PostgreSQL use `npm run db:deploy`. Apply before deploying the new code. The migration trusts previously operator-enabled accounts and records their prior update time as the verification marker. For those accounts this is administrative trust, not evidence of a past email challenge. Review legacy addresses before activating password recovery. The trusted `account:enable` command also confirms an address and revokes outstanding links.
5. Run `npm run build` and deploy. Use a platform supporting minute-level schedules with the supplied vercel.json or run `npm run email:work` every minute in a trusted environment. Choose one scheduler. For an external scheduler call GET /api/cron/email with the Authorization header set to Bearer followed by a space and CRON_SECRET. Monitor non-200 responses, pending job age and terminal failures. At the default pacing one scheduled run processes up to 20 jobs. Test load and size the worker against your provider quota.
6. In Resend create an HTTPS webhook at APP_URL/api/webhooks/resend for sent, delivered, delayed, bounced, complained, failed and suppressed events. Save the endpoint signing secret and redeploy. The webhook verifies the exact request body and deduplicates by signed event ID. For unsupported events the handler returns 204. A database failure returns 503 for provider retry.
7. In staging run the live checks below. After sign-off repeat the deployment steps with production secrets. Invite an approved user with `npm run email:invite -- "address" "Full name"`. The worker sends a 24-hour invitation. Completing registration queues welcome and verification emails together. Verification and resend links last 24 hours. Password resets last 30 minutes. Password changes revoke existing sessions and queue a notification. For an expired invitation the operator runs the invitation command again.

### New portal messages

Verify a sending domain before sending to addresses outside the Resend account. Set the sender on that domain. The sandbox sender only permits delivery to the account address and Resend test mailboxes. The portal does not require end users to join Resend. A sender restriction (HTTP 403) stops that job. After correcting the sender, request a new code or reset link.

The code itself lives only in the registration email and the short-lived verification request. The database holds a keyed digest, a browser challenge hash and an attempt counter. Code lifetime starts at issue time. Verification consumes outstanding verification and recovery tokens. The worker must use the same private secret as the server. Disable request body logging on account routes and restrict provider log access. Rotate secrets only after planning for outstanding registrations and reset links.

The account API schedules a short post-response delivery pass. The cron worker is still required for retries, backlog and retention. Set EMAIL_CRON_ONLY=1 to disable immediate delivery in isolated test environments. Jobs for TASK, SCHEME and REVIEW are committed with user notifications inside the same transaction. Acceptance, delivery, bounce, suppression and complaint outcomes are visible on the admin account detail screen when the webhook is configured.

## Server variables

| Variable | Value |
| --- | --- |
| RESEND_API_KEY | Private Resend sending key scoped to the verified domain |
| EMAIL_FROM | Verified mailbox or `Scheme Management System <sender@your-verified-domain>` |
| APP_URL | Exact HTTPS origin of your site, with no path, query or fragment. Development accepts HTTP localhost and 127.0.0.1. |
| EMAIL_TOKEN_SECRET | Independent high-entropy secret shared by web, invitation CLI and worker. Generate with `openssl rand -hex 32`. |
| CRON_SECRET | Independent random bearer value of at least 32 characters. Generate separately. |
| RESEND_WEBHOOK_SECRET | Signing secret for this endpoint from Resend |
| EMAIL_TEST_TO | Local QA only, explicitly authorized inbox for the live smoke test |

Keep secrets out of public environment variables, browser bundles, test reports and logs. Keep Resend debug logging disabled. Disable request body capture for /api/account and webhook routes at proxies, tracing tools and error trackers. Rotating EMAIL_TOKEN_SECRET invalidates pending unsent links. To invalidate all issued links during incident response, mark outstanding link jobs consumed and clear their nextAttempt before rotating the secret. Rotate the sender key independently.

## Monitoring and verification

A database transaction queues each job. The worker sends after commit, takes a 60-second lease, uses a stable Resend idempotency key, and retries transient errors with exponential backoff and jitter up to eight attempts. It stops expired or consumed links and jobs older than 23 hours. Check EmailJob.failure with nextAttempt null for terminal failures. Use EmailJob.acceptedAt for API acceptance and EmailEvent for subsequent provider reports. An email.delivered event indicates recipient mail server acceptance. Confirm actual inbox placement in the authorized mailbox. Monitor bounces, complaints, suppressions and failed jobs. Review Resend suppression settings for the sending domain. The worker deletes counters older than one day and jobs and events after 90 days.

```sql
SELECT j.kind, j."acceptedAt", j.failure, j."nextAttempt", e.type, e."occurredAt"
FROM "EmailJob" j LEFT JOIN "EmailEvent" e ON e."providerId" = j."providerId"
ORDER BY j."createdAt" DESC, e."occurredAt" DESC LIMIT 50;
```

Password recovery and verification resends have a one-minute cooldown and three requests per hour per normalized address and purpose. The account API allows 30 requests a minute per trusted Vercel source. In production, other hosts share a fallback counter of 120 per minute. Apply a per-client edge limit at the trusted reverse proxy for other hosts. The portal uses the existing eight-hour session and bcrypt cost 12. New passwords must meet the registration policy in the [portal guide](portal.md).

## Pre-deployment audit results

**Decision — hold production email release.** The Resend log supplied by the operator shows HTTP 403 for a signup OTP from the testing domain. The private local configuration also selects the sandbox sender. A website hosted on Vercel can use a different domain for mail. Keep the HTTPS website in APP_URL and set EMAIL_FROM to an address under a domain whose DNS you control. DNS verification and provider authorization require independent confirmation.

### What was checked

The audit traced registration, invitations, existing-account sign-in, password recovery, admin actions, template generation, database jobs, delivery, retries, webhooks, cron, CLI tools and the account UI. Resend uses an HTTPS API here. There is no SMTP password or inbound mailbox in this flow. Tests used an isolated PostgreSQL 17 instance and synthetic accounts. Provider requests used mock responses. Browser links and OTPs came from captured messages. The local production build used test overrides. The audit sent no live messages and ran no production database mutations or deployments.

| Check | Result | Evidence |
| --- | --- | --- |
| Unit tests | PASS | 12 total, including link lifetimes, keyed OTP verification, sender and origin checks, template escaping, passwords including long Unicode input, PDF and Office validation. |
| PostgreSQL email integration | PASS | 13 tests including nested cases. OTP cooldown, expiry, failed checks, concurrent verification, duplicate signup, reset expiry and replay, session revocation and transaction rollback. |
| Worker and provider failure handling | PASS locally | 12 senders competed for one slot. The worker prioritized OTP, honored 429 with 120 seconds of shared backoff, retried disconnects and server errors, stopped on 401 and retry exhaustion, and recovered a stale lease. A simulated hung provider aborted at 8,046 ms and scheduled a retry before OTP expiry. |
| HTTP and security | PASS locally | Rejected wrong origins, invalid and oversized requests, unauthorized admin and cron calls. Authenticated empty cron returned 200. A disconnected database returned a generic 503. Verified signed webhook events, tamper rejection and duplicate handling. |
| Chromium | PASS | All five browser tests including invitation and password setup, OTP sign-up, sign-in, recovery, mobile preview, private dashboards, admin actions, assignments, document review and session revocation. Captured scheme, task and review mail contained expected details for the owner. A different member's inbox excluded the private task. |
| Build and tooling | PASS | Production build, TypeScript, ESLint and schema validation. Nine migrations reported current on the isolated test database. npm audit reported zero known vulnerabilities after the lockfile update. |
| Exposure checks | PASS within scope | No tracked private environment files. No matches in 54 client assets or 12 test logs for the selected local secrets. This scan covers the checked artifacts and direct string matches. Check external logging and tracing separately. |
| Production configuration | BLOCKED | Eight checks passed with synthetic values. The local production file lacks the six required mail settings listed below. Hosted secret settings are unconfirmed. The Resend key returned 401 on read-only domain and webhook listings because its access is restricted to sending. Check both in the dashboard. |
| Real delivery | OPEN | Test inbox placement, real provider acceptance, bounce handling, DNS authentication and real webhook delivery in authorized staging. |

### Performance and changes

Post-response and cron workers now share a PostgreSQL send window across instances. Short-lived codes sort ahead of ordinary mail. Rate-limit responses pause the sender and transient errors reuse the job identifier. Expired retries stop. Account requests schedule a worker only when they queue a message. Background scheduling failures leave the committed job available for cron. Retention work is bounded per invocation. The configuration check reports setting names without their contents.

A local Next.js production server ran against the test database. A simulated provider took two seconds to return HTTP 503. The same local workload ran before and after moving password hashing from JavaScript to native asynchronous bcrypt. Existing password formats and work factor are preserved. Repeat requests to the same address hit the cooldown. These samples measure HTTP response times, not arrival in the mailbox.

| Local measurement | Result |
| --- | --- |
| Four parallel signups, slow provider | Before 1,141 ms. After 307 ms. |
| 20 database health checks during those signups, p95 | Before 460 ms. After 34 ms. |
| 18 password recovery requests alongside 20 health and 12 sign-in requests | Reset p95 51 ms, health p95 56 ms, sign-in p95 103 ms. A further 12 same-address requests created no duplicate jobs. |
| Failure persistence in that run | 22 jobs for 18 resets and four signups. Three jobs scheduled for retry and 19 awaiting first attempt at observation. The worker needs reliable scheduled execution to clear this backlog. |
| Separate mixed run with 12 authenticated user dashboards | Dashboard p95 108 ms baseline and 143 ms under mixed load. Reset p95 119 ms. |
| 10 simultaneous admin renders | 1,027 ms total in the final development-server browser suite. |
| Local stability run | 8,640 requests in 87.18 seconds, 24 concurrent per batch, p95 74 ms and maximum 213 ms. Database health, login page and unknown-address recovery requests. Sampled process RSS peaked at 217 MiB and ended at 183 MiB. |

The short runs exercised local PostgreSQL and mocked mail. Repeat with staging connection limits, deployment timeouts, peak signup volumes and a longer soak. Track aged jobs and OTP arrival latency under backlog. Inbox delivery, DNS propagation, hosted cron reliability, database pool capacity and sustained memory behavior remain release checks.

### Open release checks

1. Set APP_URL, RESEND_API_KEY, EMAIL_FROM, EMAIL_TOKEN_SECRET, CRON_SECRET and RESEND_WEBHOOK_SECRET privately for the intended environment. Keep debug and custom API endpoint overrides disabled. Run the configuration gate below.
2. Confirm a verified custom sender in Resend and a matching domain-scoped sending key. Disable email link rewriting for account links. An accepted API response alone cannot establish inbox delivery.
3. Verify database migration status and connectivity in staging, one authenticated scheduler every minute and the signed webhook. Confirm alerts for missing jobs, queue age and terminal failures.
4. Complete the authorized live checks at the end of this guide and confirm recovery after an outage. Record actual mailbox timestamps and delivery events before production approval.

### Release gate and worker capacity

Run `npm run email:check` with the intended production environment in a trusted shell. It reports configuration names only and exits nonzero on failure. Process settings take precedence over the optional local production file. It checks syntax and common unsafe defaults. The provider dashboard and staging tests below establish actual sending permissions, DNS verification, inbox placement and event delivery. Keep the website URL in APP_URL. The email sender can use a different, verified domain.

The scheduled worker takes up to 20 jobs per invocation with a 40-second dispatch budget and an eight-second HTTP timeout. The post-response path tries up to three jobs with a 10-second dispatch budget. All workers sharing a database reserve a send slot at least 550 milliseconds apart. A provider 429 pauses the shared sender using a numeric Retry-After. Expiring credentials take priority. Review the actual account quota and size the schedule against peak load. Each cron invocation prunes up to 1,000 old records per table.

Alert on missing minute-level invocations, recurring 401/403 or 429, and stopped authentication jobs. Monitor oldest due job age and time to OTP delivery, especially during a provider outage. An HTTP 200 cron response describes work processed. Check acceptance and signed events separately. Use this aggregate query to flag queued jobs before a five-minute code expires.

```sql
SELECT kind, COUNT(*) AS due,
       MIN("nextAttempt") AS oldest_due, MIN("expiresAt") AS first_expiry
FROM "EmailJob"
WHERE "nextAttempt" <= NOW() AT TIME ZONE 'UTC'
GROUP BY kind;
```

### Automated checks

Use a fresh local PostgreSQL database named sms_email_test with a loopback host and no URL parameters. Export its DATABASE_URL in the test shell. The integration and browser tests process the isolated queue and intercept Resend SDK requests. Never point this suite at a shared system. Run these in order:

```sh
npm ci
npm run db:validate
npm run db:deploy
npm run db:status
npm test
npm run test:email
npx playwright install chromium
npm run test:e2e
npm run lint
npm run build
npm run typecheck
npm audit
```

### Authorized live checks

Use a separate staging database and a staging webhook. Set secrets privately on the staging server and in the smoke-test environment. Use a verified domain. Keep any real test inbox restricted to QA staff.

1. Run `npm run email:smoke -- provider` to target Resend's delivered and bounced test addresses. Match both provider IDs with the Resend dashboard and signed EmailEvent rows. Run `npm run email:smoke -- inbox` only with the authorized EMAIL_TEST_TO set. Check the From display name, address, inbox arrival, text fallback, mobile and desktop layout, and the sign-in link. Smoke tests send directly through the SDK without creating user records.
2. In staging, invite the same approved test address with the invitation command. Run the worker or wait for its schedule. Use the email links to register, confirm that login is blocked before verification, request a new verification email and verify the address. Test password recovery, old session revocation, old-password rejection, new-password sign-in and the change alert. Open each single-use link again and check rejection. Check each message in the actual mail client. Keep message bodies and link fragments out of the report.
3. Record delivery observations independently of API responses. Confirm the webhook has no signature or retry errors. Remove staging-only keys and mailbox settings after QA.

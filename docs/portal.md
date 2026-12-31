# Portal operations and implementation report

## Audit and scope

The original site used Next.js App Router, PostgreSQL with Prisma, server actions, cookie sessions, a shared scheme register and scheme detail pages. Access depended on four role names and membership. The original task and document queries inherited scheme-level visibility. The register fetched every scheme before searching in the browser. Self-registration sent an invitation link before collecting a password. The queue, signed delivery webhook, reset links, login attempt counters and password hashing already existed.

The implementation reuses those services, the typed register, audit history, signed private storage, file versions, streaming downloads, responsive navigation and management forms. Public signup now uses a password plus a one-time email code. Department invitations, existing reset and verification links, archived schemes, financial records, milestones, activity, approvals and procurement are retained. The outdated role branches, second local scheme filter and duplicate register pagination were removed. Review search and pagination on upgraded data.

## Database and roles

Run the portal and dashboard index migrations after the transactional email migration, using PostgreSQL and the existing Prisma client. Test the release on a restored copy first. The role conversion retains administrators, converts each former non-admin role to USER and signs out the affected sessions. Export the old role mapping from the backup for access review. Migrations retain user IDs, password hashes, existing memberships, active and archived records, file keys, document versions and audit history. Previously assigned tasks create missing scheme memberships. Legacy schemes retain a nullable owner because an original submitter cannot always be inferred. Existing files without a known uploader remain visible to administrators. A pending self-registration using the previous marker may restart signup when unprivileged and unassigned.

New scheme owners are set from the authenticated session. Scheme membership shares a scheme with a verified user. A draft with an owner stays private until submission. The owner can edit a draft or rejected submission. A user can submit files, update their own task progress and read their own documents. Admins control reviews, feedback, roles, access, tasks, deletion and archiving. Active accounts can still be unverified. The dashboard shows both flags independently. Deactivation, role changes and password resets revoke sessions. A verified admin cannot edit their own access through user management. Existing administrator accounts work after migration.

The migration extends User, Scheme, Task, Document and EmailJob. Notification stores private updates. OTP verification and reset token state use the existing mail job lifecycle. Document review decisions are version-checked and audited. Task status OK represents completed and scheme status ONGOING represents in progress, preserving older database values. Owner, assignee, document, review, account, job and activity indexes support scoped reads. Back up PostgreSQL and private file storage together. If a rollback is required, stop traffic and the scheduler, restore the matching backup and previous application revision on a separate instance, verify counts and permissions, then switch traffic. Avoid resetting a populated database.

## Initial administrator

Use a trusted operator console on the intended database. Existing verified administrators can manage additional accounts through User management. For a fresh database, set DATABASE_URL, ADMIN_EMAIL and ADMIN_NAME privately. Choose an operator-controlled verified mailbox. Supply the password only via standard input. For example, in zsh:

```sh
read -rs 'portal_pass?Initial administrator passphrase: '
printf '%s' "$portal_pass" | npm run account:enable -- --bootstrap
unset portal_pass
```

Bootstrap refuses a second active verified local administrator or a duplicate email. It records the provisioning action. Remove the provisioning variables after use. The existing operator command `npm run account:enable -- account@example.invalid` reads the password the same way for an existing active account and preserves its role. Operator provisioning asserts email ownership. Never use it on an untrusted email or an unverified request. Passwords must be 15–256 characters with at least five distinct characters. Existing password hashes and sign-in compatibility are retained.

## User journey

1. At /account/signup enter full name, email, password and confirmation. A public form always creates USER. The code expires five minutes after issue, allows five failed attempts and is bound to the registration challenge. Use the original tab and the latest code. A new code can be requested after 60 seconds, with three issues per hour per address including initial registration. An interrupted registration can restart through signup. Verification creates a session and opens /dashboard.
2. Sign-in sends an administrator to /admin and a user to /dashboard. The database is checked for active status, sign-in permission, inbox verification, session expiry, credential changes and current role. Sessions last eight hours. Password recovery uses a single-use 30-minute link. A successful change revokes outstanding links and sessions and returns to sign-in.
3. In /admin/users filter the directory, open Manage and grant scheme access by exact code. For removals and task assignment, open the scheme and use Administration and Tasks. Name or email search narrows assignment choices. Use the scheme form to change status and record review feedback. Users can open /tasks, save progress and attach documents in their scheme.
4. Open /documents or the PC-I category from a scheme. Review the latest version before submitting an approval or rejection. A rejected decision requires a comment. Replacement creates a new submitted version. Use /notifications and /profile for account updates and profile settings.

## Server entry points

The portal uses server components, server actions and the existing authenticated scheme file routes. Public and administrative reads select the fields they need. Administrative changes are authorized again in the server action. The role-gated activity export at GET /api/admin/activity?page=1 exposes 25 audit summaries at a time. POST /api/account accepts signup, otp, resend-otp, forgot-password, reset-password and the existing invitation flows. POST /api/schemes/[schemeId]/documents accepts category and optional taskId. The existing GET, HEAD, PUT and DELETE file routes check access again. Use the UI for account settings, membership, review, notifications and progress updates. Cron and Resend endpoints are described in the [mail runbook](transactional-email.md).

## Release configuration

- Set DATABASE_URL for the server-only Prisma connection. Use DIRECT_URL for production migrations as described in README. Use a dedicated PostgreSQL owner or an appropriately privileged private connection. Keep the public data API denied by RLS.
- Set APP_URL to the public HTTPS origin. Set DOCUMENT_APP_ORIGIN if your reverse proxy rewrites the public origin. Use a trusted edge to rate-limit sign-in, recovery, OTP and upload requests. Forward only trusted addresses. Shared fallback counters apply without trusted source information.
- Set EMAIL_TOKEN_SECRET and CRON_SECRET to independent, high-entropy values of at least 32 characters. A secret manager or `openssl rand -hex 32` can generate each value. Configure EMAIL_FROM, RESEND_API_KEY and RESEND_WEBHOOK_SECRET. The sender must be on a verified domain to reach general recipients. Keep API keys and webhook secrets server-side.
- Configure DOCUMENT_STORAGE_DIR on a private persistent disk with mode 0700, or SUPABASE_URL, SUPABASE_SECRET_KEY and SUPABASE_STORAGE_BUCKET on hosted instances. Disable public bucket access. Allow application/pdf, application/vnd.openxmlformats-officedocument.wordprocessingml.document and application/vnd.openxmlformats-officedocument.spreadsheetml.sheet. Set a 20 MiB bucket cap. Check cleanup of expired pending objects. Use an isolated staging bucket to test direct uploads above 4 MiB before launch.
- The upload path checks names, size, MIME and PDF or Office package structure. It serves Office downloads as attachments. These checks are structural. The app has no malware scanner. Add organizational scanning or quarantine at the storage boundary if required by the receiving department.
- After backup and migration review, run `npm ci`, `npm run db:validate`, `npm run db:generate`, `npm run db:deploy`, `npm run build` and `npm start` on self-hosted Next.js. For Supabase use the production deploy and check scripts in README in place of the local deploy step. Run migrations as a single release job before starting the new application. Keep deployment and runtime on the same database. Verify /api/health, login and access scopes.
- Use one scheduler invoking /api/cron/email every minute with a Bearer CRON_SECRET or run `npm run email:work` every minute. The background fast path runs after eligible requests. The worker handles retries and cleanup. Validate delivered, delayed and bounced events with the signed Resend webhook in staging.

## QA boundaries

Use a separate loopback database whose exact name is enforced by tests/email-fixture.ts and playwright.config.ts. Apply migrations first. Run npm test, npm run test:email and npm run test:e2e sequentially. Install Chromium with Playwright. The Office unit fixture uses the zip command. Playwright writes only to isolated private test storage. The Resend SDK transport is intercepted in tests. The production build requires the project fonts to be available. Do not run fixtures, seed, concurrent load tests or smoke emails on customer data.

## Local release checks

| Check | Result | Evidence |
| --- | --- | --- |
| Database | PASS | Fresh PostgreSQL deployment, upgrade of the backed-up local database, Prisma generation and schema validation. Application row totals before and after were 6 users, 6 schemes, 3 tasks and 3 documents. |
| Administrator setup | PASS | Random passwords provided over stdin on a temporary empty database. The second bootstrap request was denied. |
| Static checks | PASS | TypeScript, ESLint, git whitespace check and production build. Prisma 6 warns about its package.json configuration for a future major version. |
| Unit tests | PASS | 11 tests including email templates, OTP storage, password validation, file sizes, signatures and Office package checks. |
| Integration | PASS | 11 PostgreSQL-backed checks, including single-use verification under concurrent requests, cooldown, expiry, five wrong guesses, reset and session revocation, retry, webhook and rollback. |
| Browser | PASS | 5 Chromium tests including role isolation, scheme submission, approval, task assignment, progress, file access, download, admin decisions, disabled users and session expiry. The final complete run supersedes an earlier timeout. |
| Local performance | PASS | 1,000 synthetic directory rows. Checked pagination including the last page, 390 px and 768 px widths, and 10 concurrent local admin responses. Ten local requests completed together in about one second during the final run. This is a smoke benchmark. |
| Local application | PASS | Health, sign-in and public registration load. Anonymous protected views return a streamed sign-in redirect and the audit API rejects unauthenticated requests. |
| Live Resend, hosted database and storage | PENDING | Tests use a simulated Resend transport, isolated PostgreSQL and local storage. Verify an authorized inbox, live signed webhook, scheduler and private signed upload in staging. |
| Release verification | PENDING | Run a production-sized workload and memory soak, test required devices and complete deployment acceptance. No public release has been made. |

## Deployment checklist

1. Record the baseline counts, role mapping and latest migration. Take a restore-tested database backup and private object snapshot.
2. Apply both new migrations in staging. Check administrative access and review prior user memberships before launch. Run one-time bootstrap only on a fresh installation.
3. Confirm sender DNS and API permissions, then test a real code, reset and uploaded file. Check that private downloads fail under a different account.
4. Deploy the same revision with the production secret store. Confirm the health endpoint and provider event stream, watch latency, connection utilization, queue age and failures, and record the acceptance decision.

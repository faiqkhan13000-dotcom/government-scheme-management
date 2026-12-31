# Scheme Management System

The dashboard shows active and archived development schemes, scheme details, and associated tasks. The project uses Next.js 15, TypeScript, Tailwind CSS, shadcn/ui, PostgreSQL, and Prisma 6.

## Local setup

1. Use Node.js 22, as specified in `.nvmrc`, and run `npm ci`.
2. If `.env` does not already exist, copy `.env.example` to `.env`. Set `DATABASE_URL` to the PostgreSQL database for this checkout. Keep local credentials out of source control.
3. Run `npm run db:generate`. For an existing database, run `npm run db:status` to inspect its migration history. For a new, empty development database, run `npm run db:deploy` to apply the committed migrations. Run `npm run db:seed` only if you want sample schemes and users. New sample users receive randomly generated passwords that are neither recorded in source nor displayed.
4. Run `npm run dev` and open `http://localhost:3000`. `GET /api/health` returns HTTP 200 when the application can read the scheme table and HTTP 503 when it cannot.

## Vercel and Supabase

Use Node 22 and a dedicated production Supabase project. Copy `.env.production.example` to `.env.production` if missing. Keep this file private. Use a clean release shell because exported variables override the file.

1. In Supabase **Connect**, copy the shared transaction pooler URI (6543) for `DATABASE_URL` and the session pooler URI (5432) for `DIRECT_URL`. Use the same project and percent-encode the database password. Include the query parameters shown in the template. Prisma runs through the backend. The migration enables row-level security for all application tables, so use the table owner for these connections.
2. Create a **private** bucket named `scheme-documents` with PDF, DOCX and XLSX uploads enabled. Set `SUPABASE_URL` to the project URL and `SUPABASE_SECRET_KEY` to a server secret from Settings → API Keys. Existing local PDFs need to be copied to the private bucket with their original keys before switching storage.
3. Run `npm run db:production:status`. Pending migrations are expected on a fresh project. Review existing data and migration history before applying changes. Run `npm run db:production:deploy`, then `npm run db:production:check`. These scripts use the session pooler for migrations and the transaction pooler for the read check. A new database requires provisioning an authorized administrator before sign-in. Keep demo seed data in development.
4. In Vercel → Project → Settings → Environment Variables, set the four server variables above the release-only section of the template for **Production**. Keep `DIRECT_URL` on the release machine. Give previews their own test project. Deploy with the default Next.js build. Verify `/api/health` returns 200 and test a PDF upload and download after signing in.

The upload limit is **20 MB (20,971,520 bytes)** per document. Set the private Supabase bucket's per-file cap to 20 MiB and allow at least that size in the project settings. Above 4 MiB the browser uploads to a temporary private key using a [signed upload URL](https://supabase.com/docs/reference/javascript/storage-from-createsigneduploadurl) to stay within the [Vercel request limit](https://vercel.com/docs/functions/limitations). The server checks the actual size, format and file structure before saving a version. Remove abandoned objects under `pending/` after the signed URLs expire (allow at least 24 hours). The private disk setup below applies to installations without Supabase Storage.

## Transactional email

See [Resend setup, deployment and QA](docs/transactional-email.md). Department administrators can provision invited accounts using `npm run email:invite -- address "Full name"`. Sign-in includes password recovery and verification help. Run the email worker every minute.

## Account access

New users choose a password at signup, then enter the six-digit email code in the same tab. A verified registration opens the personal dashboard. The operator invitation workflow is retained for trusted, pre-provisioned accounts. See [Portal operations](docs/portal.md) for initial administrator setup, role migration, file storage, verification and release steps.

| Role | Scope |
| --- | --- |
| ADMIN | User access, scheme review, assignments, tasks, document decisions and audit activity |
| USER | Own submissions, assigned schemes, own tasks, uploads and notifications |

## Scheme documents

Use the Documents section of a scheme or the attachment button on an assigned task. PDF, DOCX and XLSX files up to 20 MiB are supported. Each file is private to its uploader and administrators within the applicable scheme scope. Replacing a file creates a new version for review. Approved versions are locked for users. Archive records with history.

## Checks and database commands

Run `npm run db:validate`, `npm run lint`, `npm run typecheck`, and `npm run build`. CI generates Prisma Client and runs those checks with a placeholder database URL. The build uses the existing Geist fonts via `next/font/google` and needs access to Google's font endpoints when the fonts are uncached.

Use `npm run db:migrate` to author migrations on a development database. Use `npm run db:deploy` to apply reviewed, committed migrations in a release. Follow the [migration plan](docs/phase-1-migration-plan.md) before changing an existing database. Provision at least one authorized administrator before cutting over to the signed-in dashboard.

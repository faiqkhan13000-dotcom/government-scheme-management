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
2. Create a **private** bucket named `scheme-documents` with PDF uploads enabled. Set `SUPABASE_URL` to the project URL and `SUPABASE_SECRET_KEY` to a server secret from Settings → API Keys. Existing local PDFs need to be copied to the private bucket with their original keys before switching storage.
3. Run `npm run db:production:status`. Pending migrations are expected on a fresh project. Review existing data and migration history before applying changes. Run `npm run db:production:deploy`, then `npm run db:production:check`. These scripts use the session pooler for migrations and the transaction pooler for the read check. A new database requires provisioning an authorized administrator before sign-in. Keep demo seed data in development.
4. In Vercel → Project → Settings → Environment Variables, set the four server variables above the release-only section of the template for **Production**. Keep `DIRECT_URL` on the release machine. Give previews their own test project. Deploy with the default Next.js build. Verify `/api/health` returns 200 and test a PDF upload and download after signing in.

The upload limit is **20 MB (20,971,520 bytes)** per PDF. Set the private Supabase bucket's per-file cap to 20 MiB and allow at least that size in the project settings. Above 4 MiB the browser uploads to a temporary private key using a [signed upload URL](https://supabase.com/docs/reference/javascript/storage-from-createsigneduploadurl) to stay within the [Vercel request limit](https://vercel.com/docs/functions/limitations). The server checks the actual size and PDF signature before saving a version. Remove abandoned objects under `pending/` after the signed URLs expire (allow at least 24 hours). The private disk setup below applies to installations without Supabase Storage.

## Sign-in and permissions

An operator must enable local sign-in on an existing active account after the scheme management migration. The command reads a new password through standard input and revokes previous sessions for that account. It does not create a user or change their role. For example, in zsh, with the sample administrator account in a development database:

```zsh
read -rs 'account_password?New administrator password: '
printf '\n'
printf '%s' "$account_password" | npm run account:enable -- admin@epd.gov.pk
unset account_password
```

Use a unique password of at least 15 characters and at most 72 UTF-8 bytes. Existing password hashes remain intact until an operator enables that specific account. Production sign-in requires HTTPS.

| Role | Scheme access |
|---|---|
| `ADMIN` | View, create, edit, archive, and delete active schemes. Manage tasks and scheme assignments. |
| `EXECUTIVE` | View all schemes and tasks. |
| `PROGRAM_MANAGER` | View and edit assigned schemes and manage their tasks. |
| `DATA_ENTRY` | View assigned schemes and tasks. |

Apply the scheme status migration before releasing this version. It marks active schemes **In progress** (stored as `ONGOING`) and preserves archived records. Administrators can permanently delete an active scheme after reviewing the task count. This deletes the tasks and dependent database records in one transaction. PDF objects remain private under the existing retention policy. Use Archive to retain the scheme and its records.

The **ALL** filter includes both task statuses. Marking a task **OK** records its completion time. Returning it to **PENDING** clears the current completion time and records the status change in the audit log. The existing activity records are visible separately while the department reviews their classification.

## Scheme documents

Open a scheme and select **Documents**. Upload PDFs up to **20 MB** under **PC-1**, **RFB**, **Letters**, or **Contract Agreements**. Older files with other types remain visible under **Other Documents**. Anyone with read access to the scheme can preview and download files and prior versions. Administrators and assigned program managers can upload and replace PDFs on active schemes. Administrators can delete a document, which removes access to every version and records the action in the audit log. Deleted PDFs are retained in private storage pending a department retention policy.

`DOCUMENT_STORAGE_DIR` defaults to `./storage/documents`. The application creates it on first upload. For deployments, configure a persistent directory owned by the app's service account with mode `0700`, outside all web-served directories. Multiple app instances must share the same private volume. Back up that volume along with PostgreSQL. If a trusted reverse proxy rewrites the incoming scheme or host, set `DOCUMENT_APP_ORIGIN` to the public origin such as `https://schemes.example.gov`. Allow enough request body capacity for a 20 MiB PDF.

## Checks and database commands

Run `npm run db:validate`, `npm run lint`, `npm run typecheck`, and `npm run build`. CI generates Prisma Client and runs those checks with a placeholder database URL. The build uses the existing Geist fonts via `next/font/google` and needs access to Google's font endpoints when the fonts are uncached.

Use `npm run db:migrate` to author migrations on a development database. Use `npm run db:deploy` to apply reviewed, committed migrations in a release. Follow the [migration plan](docs/phase-1-migration-plan.md) before changing an existing database. Provision at least one authorized administrator before cutting over to the signed-in dashboard.

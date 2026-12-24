# Phase 1 database inventory and migration plan

## Verified baseline

The configured local PostgreSQL database was inspected in a read-only transaction. Its `_prisma_migrations` table showed one successful migration, `20261216071652_init`, with no rollback recorded. This inventory applies to that database. Repeat it for every deployment target before a release.

| Existing Prisma model | Rows | Preservation notes |
|---|---:|---|
| `User` | 4 | One active user per existing role. Keep user IDs, role values, active flags, and password hashes. |
| `Scheme` | 5 | All five are unarchived. Keep unique codes, relationships, and approved costs. |
| `FinancialEntry` | 7 | Keep original decimal amounts, fiscal years, period labels, dates, remarks, and authors. |
| `PhysicalMilestone` | 12 | Keep plans, current values, dates, and remarks. Four schemes have three milestones each and each has weights totalling 100%. |
| `PendingActivity` | 5 | Three open, one in progress, and one blocked. Two have a blocker reason. Keep every row until it has been reviewed. |
| `ApprovalRecord` | 7 | Preserve approval types, statuses, references, and dates. |
| `ProcurementItem` | 4 | Preserve packages, procurement methods, costs, and statuses. |
| `Document` | 0 | The existing metadata model already links to schemes and optionally to approvals and procurement items. |
| `AuditLog` | 0 | Preserve the audit table and existing action enum. The application currently does not populate it. |

The initial migration creates all nine tables, their enum types, indexes, and foreign keys. Several scheme relationships cascade on physical deletion. The future archive action should update `Scheme.isArchived` and record an audit event while preserving the scheme and its children. Leave the applied migration file intact.

The seed defines five example schemes and uses the four existing roles. Earlier versions used a shared known password. This phase changes the seed for newly inserted fixtures only. Before enabling real sign-in, identify any existing demo accounts and arrange credential rotation or deactivation with the department. Sample activities include external clearance and customs follow-ups, along with report preparation and checklist sign-off.

`Document.extractionStatus`, `Document.extractedPayload`, the `ExtractionStatus` enum, and the extraction status index exist in both the schema and initial migration. There were no document rows locally. Keep those schema elements dormant. Any later removal would require a separate inventory, backup, and approval.

## Ordered migration work for approval

1. **Establish a target baseline.** Take and test a backup before any release that changes schema or data. Rehearse on a restored copy. Record the current migrations and compare the database schema to the checked-in Prisma schema. Capture aggregate counts by scheme and model, extraction population, finance totals by existing period labels, and physical weights. Investigate drift or unexpected values before deployment.
2. **Tasks and scheme archiving.** Add one `Task` model with a required `Scheme` foreign key and a `TaskStatus` enum containing `OK` and `PENDING`. Use `PENDING` for new tasks and derive **ALL** by omitting the status filter. Include title, optional description, due date and assignee, creator, and completion timestamp. Add an index for scheme, status, and due date. Use the existing archive flag for schemes and deny ordinary users a hard-delete operation. Review each legacy activity with its business owner. If a row is ordinary work, copy it into `Task` with a unique link back to the source row for a repeatable backfill. Map open, in-progress, and blocked work to `PENDING`, and resolved work to `OK` after confirming it was completed. Preserve original attribution, dates, and blocker notes in the source. Retain a separate workflow only for approved external dependencies or escalations. Switch list counts after checking for duplicates and verifying the classification.
3. **Documents.** Add `RFB` to the existing document type enum. Use `PC1` for PC-I and `OTHER` for new miscellaneous PDFs. Preserve the existing enum values and storage keys. Implement preview and download through authorized private storage access and a manual upload path. Validate scheme ownership of any linked approval or procurement item. Keep extraction-related columns untouched and omit them from the new workflows.
4. **Finance.** Keep `Scheme.approvedCost`, `FinancialEntry.releasedAmount`, and `FinancialEntry.expenditureAmount` as decimal amounts. Preserve the existing allocation and liability fields. The database has two `Annual Total`, four `Q1-Q2`, and one `Token Allocation` entry. Confirm the currency scale and whether each existing entry represents a period movement, year-to-date figure, or balance. Add nullable structured period and entry-kind fields once those rules are agreed. Backfill only reviewed rows, and flag ambiguous rows for reconciliation. Label *expenditure against approved cost* and *expenditure against releases* separately, and display an unavailable value when the relevant denominator is zero. Aggregate period movements and cumulative values according to their confirmed definitions.
5. **Physical progress.** Add an append-only milestone update model linked to the existing milestone and the recording user, with an effective date, recorded timestamp, achieved percentage, and remarks. Keep the current milestone columns so the existing dashboard remains compatible. Create one labelled **opening baseline** for each reviewed milestone using its current value and the baseline capture date. Earlier observation history cannot be inferred from those rows. For new updates, save the history event and update the current snapshot in one transaction. Verify the opening snapshots against all 12 existing milestones and check the weight total before reporting weighted progress.
6. **Identity and authorization.** The current `User` table has `ADMIN`, `EXECUTIVE`, `PROGRAM_MANAGER`, and `DATA_ENTRY`, plus `isActive`. There is no session flow, permission matrix, or user-to-scheme mapping. Confirm the department's identity provider or account-provisioning process, who can see all schemes, and who can create, edit, or archive them. If the policy requires scheme assignments, add a `SchemeMembership` join table with a unique user/scheme pair. Populate it from approved assignments. `wing` is descriptive data. The access checks should use assigned permissions and current user status.

## Release and verification

- Generate new forward migrations in development and review the SQL. Apply schema additions first. Keep backfills separate, repeatable, and explicit about which existing rows they read or update. Rehearse on both an empty database and a restored copy with data.
- Compare the before and after counts and sampled relationships. Verify task filters, scheme archiving, document access, financial reconciliation, and physical history against the restored data before deploying. Confirm that repeated backfill runs create one row per approved source record.
- Use `npm run db:deploy` for approved releases. If verification fails, pause the release and revert the application where the additive schema is compatible. Keep any new data for investigation. Use a reviewed forward correction or a tested backup restore if a database recovery is needed.

Phase 1 did not apply migrations, backfill data, or run the seed against the configured database.

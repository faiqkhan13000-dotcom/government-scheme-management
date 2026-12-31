CREATE INDEX "User_createdAt_id_idx" ON "User" ("createdAt", "id");
CREATE INDEX "User_emailVerifiedAt_createdAt_idx" ON "User" ("emailVerifiedAt", "createdAt");
CREATE INDEX "Task_assigneeId_status_dueDate_idx" ON "Task" ("assigneeId", "status", "dueDate");
CREATE INDEX "Scheme_isArchived_updatedAt_idx" ON "Scheme" ("isArchived", "updatedAt");
CREATE INDEX "EmailJob_userId_kind_consumedAt_expiresAt_idx" ON "EmailJob" ("userId", "kind", "consumedAt", "expiresAt");
CREATE INDEX "AuditLog_userId_createdAt_idx" ON "AuditLog" ("userId", "createdAt");
CREATE INDEX "Document_deletedAt_createdAt_id_idx" ON "Document" ("deletedAt", "createdAt", "id");

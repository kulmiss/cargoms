-- Alerts about the backup are only for the super admin now (SUPER_ADMIN_ONLY in src/lib/alerts.ts).
-- The old ones too, so they go out of the bell of the owner. Nothing is deleted.
UPDATE "Alert" SET "permission" = 'super_admin_only'
WHERE "key" IN ('health:backup', 'health:backup-copy', 'outside:backup', 'outside:backup-copy');

-- Add REVOKED status and soft-delete support to OpenRoles
ALTER TABLE OpenRoles
  MODIFY COLUMN status ENUM('OPEN','ON_HOLD','CLOSED','REVOKED') NOT NULL DEFAULT 'OPEN',
  ADD COLUMN deleted_at DATETIME DEFAULT NULL;

-- Index for filtering non-deleted rows (CREATE INDEX IF NOT EXISTS is MariaDB only; this works on MySQL 8 too)
SET @idx := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'OpenRoles' AND INDEX_NAME = 'idx_openroles_deleted');
SET @sql := IF(@idx = 0, 'CREATE INDEX idx_openroles_deleted ON OpenRoles (deleted_at)', 'DO 0');
PREPARE s FROM @sql;
EXECUTE s;
DEALLOCATE PREPARE s;

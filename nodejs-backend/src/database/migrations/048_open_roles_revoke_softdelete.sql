-- Add REVOKED status and soft-delete support to OpenRoles
ALTER TABLE OpenRoles
  MODIFY COLUMN status ENUM('OPEN','ON_HOLD','CLOSED','REVOKED') NOT NULL DEFAULT 'OPEN',
  ADD COLUMN deleted_at DATETIME DEFAULT NULL;

-- Index for filtering non-deleted rows
CREATE INDEX IF NOT EXISTS idx_openroles_deleted ON OpenRoles (deleted_at);

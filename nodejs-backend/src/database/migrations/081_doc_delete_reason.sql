-- Document Centre (2026-12-09): deleting a document needs a reason. Who deleted it, when and why stay on the row
-- (documents are only marked deleted), and the Master Log shows it.
ALTER TABLE HrmsDocument
  ADD COLUMN DeleteReason VARCHAR(500) NULL AFTER IsDeleted,
  ADD COLUMN DeletedBy INT NULL AFTER DeleteReason,
  ADD COLUMN DeletedAt DATETIME NULL AFTER DeletedBy;

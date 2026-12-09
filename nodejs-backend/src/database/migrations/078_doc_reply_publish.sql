-- Document Centre (2026-12-09): an approved signed copy shows on the employee portal only when the Super Admin publishes it.
-- Until then (and for copies approved before this change) it stays with the HR Team.
ALTER TABLE HrmsDocumentReply ADD COLUMN IsPublished TINYINT(1) NOT NULL DEFAULT 0 AFTER Status;

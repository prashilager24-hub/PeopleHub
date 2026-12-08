-- Document Centre: a signed copy (reply) an employee sends back is checked by HR like any upload.
--   SUBMITTED: waiting for HR · VERIFIED: approved (final; shows in the employee's profile) · REJECTED: sent back with Remarks,
--   the employee may send it once more. A reply that is SUBMITTED or VERIFIED cannot be replaced.
ALTER TABLE HrmsDocumentReply
  ADD COLUMN Status VARCHAR(12) NOT NULL DEFAULT 'SUBMITTED',
  ADD COLUMN Remarks VARCHAR(500) NULL,
  ADD COLUMN VerifiedBy INT NULL,
  ADD COLUMN VerifiedAt DATETIME NULL;

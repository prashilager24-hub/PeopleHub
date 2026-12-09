-- Document Centre (2026-12-09): the HR Team says on upload whether it needs a signed copy back. Only then does the
-- employee get "Send signed copy" and the approve / send back steps. Documents that already have a signed copy keep it.
ALTER TABLE HrmsDocument ADD COLUMN SignedCopyRequired TINYINT(1) NOT NULL DEFAULT 0 AFTER AckDeadline;
UPDATE HrmsDocument d SET SignedCopyRequired = 1 WHERE EXISTS (SELECT 1 FROM HrmsDocumentReply r WHERE r.DocumentID = d.DocumentID);

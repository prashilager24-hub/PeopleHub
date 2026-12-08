ALTER TABLE HrmsDocumentReply DROP COLUMN Status, DROP COLUMN Remarks, DROP COLUMN VerifiedBy, DROP COLUMN VerifiedAt;
DELETE FROM SchemaMigration WHERE Name = '074_reply_verification.sql';

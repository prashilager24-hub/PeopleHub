DROP TABLE IF EXISTS HrmsDocumentAck;
ALTER TABLE HrmsDocument DROP COLUMN EmployeeTypes, DROP COLUMN Instruction, DROP COLUMN AckRequired, DROP COLUMN PublishedAt, DROP COLUMN IsPublished;
DELETE FROM SchemaMigration WHERE Name = '070_document_centre_upgrade.sql';

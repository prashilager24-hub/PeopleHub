ALTER TABLE HrmsDocument DROP COLUMN Description;
DROP TABLE IF EXISTS HrmsDocCategory;
DELETE FROM SchemaMigration WHERE Name = '071_employee_document_categories.sql';

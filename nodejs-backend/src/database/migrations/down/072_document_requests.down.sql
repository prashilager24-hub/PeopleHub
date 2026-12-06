DROP TABLE IF EXISTS HrmsDocumentReply;
DROP TABLE IF EXISTS HrmsDocRequest;
DELETE FROM HrmsDocCategory WHERE Code IN ('PHOTO', 'PAN', 'AADHAAR', 'ADDRESS', 'EDUCATION', 'RELIEVING', 'PAYSLIPS', 'BANK');
ALTER TABLE HrmsDocCategory DROP COLUMN EmployeeUpload;
DELETE FROM SchemaMigration WHERE Name = '072_document_requests.sql';

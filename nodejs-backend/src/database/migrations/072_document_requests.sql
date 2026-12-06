-- Document Centre → My Documents / Employee Documents:
--   HrmsDocCategory.EmployeeUpload: HR decides which categories an employee may upload themselves (the joining documents are
--     categories now, so they appear in the employee's "Upload my document" list).
--   HrmsDocRequest: HR asks an employee for a document; the employee is told, uploads it, and the request tracks who asked,
--     when, the due date, and the document that answered it.
--   HrmsDocumentReply: an employee's reply to a document HR sent them (an attached file and a note, e.g. the signed copy).
ALTER TABLE HrmsDocCategory ADD COLUMN EmployeeUpload TINYINT(1) NOT NULL DEFAULT 0 AFTER IsActive;

INSERT IGNORE INTO HrmsDocCategory (Code, Description, EmployeeUpload, SortOrder) VALUES
  ('PHOTO', 'Passport-size photo', 1, 20), ('PAN', 'PAN card', 1, 21), ('AADHAAR', 'Aadhaar card', 1, 22), ('ADDRESS', 'Address proof', 1, 23),
  ('EDUCATION', 'Highest education certificate', 1, 24), ('RELIEVING', 'Relieving / experience letter (last job)', 1, 25),
  ('PAYSLIPS', 'Last 3 payslips (last job)', 1, 26), ('BANK', 'Bank details / cancelled cheque', 1, 27);
UPDATE HrmsDocCategory SET EmployeeUpload = 1 WHERE Code IN ('BACKGROUND_VERIFICATION', 'PREV_EMP', 'QUAL', 'REGISTRATION', 'VC', 'OTHER');

CREATE TABLE IF NOT EXISTS HrmsDocRequest (
  RequestID INT NOT NULL AUTO_INCREMENT,
  UserID INT NOT NULL,
  Category VARCHAR(40) NOT NULL,
  Title VARCHAR(200) NOT NULL,
  Note VARCHAR(1000) NULL,
  DueDate DATE NULL,
  RequestedBy INT NOT NULL,
  RequestedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  Status VARCHAR(12) NOT NULL DEFAULT 'OPEN',
  DocumentID INT NULL,
  FulfilledAt DATETIME NULL,
  PRIMARY KEY (RequestID),
  KEY IX_HrmsDocRequest_User (UserID, Status),
  KEY IX_HrmsDocRequest_Status (Status)
);

CREATE TABLE IF NOT EXISTS HrmsDocumentReply (
  DocumentID INT NOT NULL,
  UserID INT NOT NULL,
  FileID INT NOT NULL,
  Note VARCHAR(500) NULL,
  RepliedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (DocumentID, UserID)
);

-- Document Centre upgrade (HRMS → Document Centre, same access id hub_hrms_documents):
--   Company documents: four types (Policy and Process, HandBook, Holiday Calendars, Others) and an optional list of
--     employee types who can see the document (EmployeeTypes, a comma list of HrmsEmployee.EmploymentType; NULL = everyone).
--   Employee documents: HR uploads a document for a person and publishes it (IsPublished); only then it shows in that
--     person's My Documents. AckRequired + Instruction: the person must read and acknowledge it when they sign in
--     (table HrmsDocumentAck keeps who acknowledged and when). Documents that already exist stay published.
ALTER TABLE HrmsDocument
  ADD COLUMN IsPublished TINYINT(1) NOT NULL DEFAULT 1 AFTER Remarks,
  ADD COLUMN PublishedAt DATETIME NULL AFTER IsPublished,
  ADD COLUMN AckRequired TINYINT(1) NOT NULL DEFAULT 0 AFTER PublishedAt,
  ADD COLUMN Instruction VARCHAR(1000) NULL AFTER AckRequired,
  ADD COLUMN EmployeeTypes VARCHAR(120) NULL AFTER Instruction;

CREATE TABLE IF NOT EXISTS HrmsDocumentAck (
  DocumentID INT NOT NULL,
  UserID INT NOT NULL,
  AckAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (DocumentID, UserID),
  KEY IX_HrmsDocumentAck_User (UserID)
);

-- the old company categories move to the four types
UPDATE HrmsDocument SET Category = CASE Category
    WHEN 'Policy' THEN 'Policy and Process' WHEN 'Handbook' THEN 'HandBook' WHEN 'Holiday List' THEN 'Holiday Calendars' ELSE 'Others' END
  WHERE Scope = 'COMPANY' AND Category NOT IN ('Policy and Process', 'HandBook', 'Holiday Calendars', 'Others');

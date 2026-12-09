-- Document Centre v3 (2026-12-09): three pages, each its own Access Management id, managed by the Super Admin.
--   Company Documents  (hub_hrms_documents_company)  everyone reads + acknowledges; update = manage (Super Admin by default)
--   Employee Documents (hub_hrms_documents_employee) Super Admin only by default (never a role default)
--   My Documents       (hub_hrms_documents_mine)     everyone: own documents, requests, uploads (create)
-- Acknowledgement deadline with a daily reminder until done; requests can keep the employee's upload off their portal;
-- one document can hold several files.
ALTER TABLE HrmsDocument
  ADD COLUMN AckDeadline DATE NULL AFTER Instruction,
  ADD COLUMN AckRemindedOn DATE NULL AFTER AckDeadline;

ALTER TABLE HrmsDocRequest
  ADD COLUMN Publish TINYINT(1) NOT NULL DEFAULT 1 AFTER DueDate;

CREATE TABLE IF NOT EXISTS HrmsDocumentFile (
  DocumentID INT NOT NULL,
  FileID INT NOT NULL,
  SortOrder INT NOT NULL DEFAULT 0,
  PRIMARY KEY (DocumentID, FileID),
  KEY IX_HrmsDocumentFile_File (FileID)
);
INSERT IGNORE INTO HrmsDocumentFile (DocumentID, FileID, SortOrder) SELECT DocumentID, FileID, 0 FROM HrmsDocument;

UPDATE AMRole SET RolePrivileges = JSON_SET(COALESCE(NULLIF(RolePrivileges, ''), '{}'),
    '$.hubg_hrms', JSON_ARRAY('read'),
    '$.hub_hrms_documents_company', JSON_ARRAY('read'),
    '$.hub_hrms_documents_mine', JSON_ARRAY('read', 'create'))
  WHERE IsRoleArchived = 0 AND RoleID <> 1 AND COALESCE(UserType, '') <> 'SUPER_ADMIN';

UPDATE AMRole SET RolePrivileges = JSON_REMOVE(RolePrivileges, '$.hub_hrms_documents')
  WHERE RolePrivileges IS NOT NULL AND RolePrivileges <> '' AND JSON_CONTAINS_PATH(RolePrivileges, 'one', '$.hub_hrms_documents');
UPDATE DepartmentAccess SET Privileges = JSON_REMOVE(Privileges, '$.hub_hrms_documents')
  WHERE Privileges IS NOT NULL AND Privileges <> '' AND JSON_CONTAINS_PATH(Privileges, 'one', '$.hub_hrms_documents');

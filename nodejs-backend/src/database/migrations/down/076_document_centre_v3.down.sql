DROP TABLE IF EXISTS HrmsDocumentFile;
ALTER TABLE HrmsDocRequest DROP COLUMN Publish;
ALTER TABLE HrmsDocument DROP COLUMN AckDeadline, DROP COLUMN AckRemindedOn;
UPDATE AMRole SET RolePrivileges = JSON_SET(JSON_REMOVE(RolePrivileges, '$.hub_hrms_documents_company', '$.hub_hrms_documents_mine'), '$.hub_hrms_documents', JSON_ARRAY('read', 'create'))
  WHERE IsRoleArchived = 0 AND RoleID <> 1 AND JSON_CONTAINS_PATH(RolePrivileges, 'one', '$.hub_hrms_documents_mine');

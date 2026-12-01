-- Undo 055_manager_lead_change_requests.sql
UPDATE AMRole SET RolePrivileges = JSON_REMOVE(RolePrivileges, '$.appr_requests') WHERE UserType IN ('MANAGER', 'LEAD') AND RolePrivileges IS NOT NULL AND RolePrivileges <> '';
DELETE FROM SchemaMigration WHERE Name = '055_manager_lead_change_requests.sql';

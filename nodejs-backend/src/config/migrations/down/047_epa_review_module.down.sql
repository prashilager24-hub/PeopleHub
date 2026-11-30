-- Undo 047 (the EPA Review page access; the dropped Excel-upload tables are not restored)
UPDATE AMRole SET RolePrivileges = JSON_REMOVE(RolePrivileges, '$.hub_taskly_epa_review') WHERE RolePrivileges IS NOT NULL AND RolePrivileges <> '' AND JSON_CONTAINS_PATH(RolePrivileges, 'one', '$.hub_taskly_epa_review');
DELETE FROM SchemaMigration WHERE Name = '047_epa_review_module.sql';

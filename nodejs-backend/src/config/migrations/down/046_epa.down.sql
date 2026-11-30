-- Undo 046 (EPA Review tables and the EPA page access added to roles)
DROP TABLE IF EXISTS EpaQuarter;
DROP TABLE IF EXISTS EpaUpload;
UPDATE AMRole SET RolePrivileges = JSON_REMOVE(RolePrivileges, '$.hub_taskly_epa_review') WHERE RolePrivileges IS NOT NULL AND RolePrivileges <> '' AND JSON_CONTAINS_PATH(RolePrivileges, 'one', '$.hub_taskly_epa_review');
DELETE FROM SchemaMigration WHERE Name = '046_epa.sql';

-- Undo 056_daily_tasks.sql
UPDATE AMRole SET RolePrivileges = JSON_REMOVE(RolePrivileges, '$.hub_taskly_daily_tasks') WHERE RolePrivileges IS NOT NULL AND RolePrivileges <> '' AND JSON_CONTAINS_PATH(RolePrivileges, 'one', '$.hub_taskly_daily_tasks');
DELETE FROM SchemaMigration WHERE Name = '056_daily_tasks.sql';

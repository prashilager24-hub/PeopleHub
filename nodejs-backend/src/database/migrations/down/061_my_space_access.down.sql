-- Undo 061: My Space is no longer listed per role.
UPDATE AMRole SET RolePrivileges = JSON_REMOVE(COALESCE(NULLIF(RolePrivileges, ''), '{}'), '$.hub_home') WHERE IsRoleArchived = 0;

-- Undo 063: Weightage is no longer listed per role.
UPDATE AMRole SET RolePrivileges = JSON_REMOVE(COALESCE(NULLIF(RolePrivileges, ''), '{}'), '$.hub_taskly_weightage') WHERE IsRoleArchived = 0;

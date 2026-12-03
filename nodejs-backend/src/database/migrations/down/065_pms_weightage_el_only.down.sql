-- Undo 065: every role except Admin gets Weightage (read) again, as after 063.
UPDATE AMRole SET RolePrivileges = JSON_SET(COALESCE(NULLIF(RolePrivileges, ''), '{}'), '$.hub_taskly_weightage', JSON_ARRAY('read'))
  WHERE IsRoleArchived = 0 AND RoleID <> 1 AND COALESCE(UserType, '') <> 'SUPER_ADMIN';

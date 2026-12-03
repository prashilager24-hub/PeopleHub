-- PMS Weightage is for Executive Leaders only (they set their own and their team's); a Super Admin views it;
-- an Admin and every other type have no access. (The server also checks the user type.)
UPDATE AMRole SET RolePrivileges = JSON_REMOVE(COALESCE(NULLIF(RolePrivileges, ''), '{}'), '$.hub_taskly_weightage')
  WHERE IsRoleArchived = 0 AND COALESCE(UserType, '') NOT IN ('EL', 'SUPER_ADMIN');
UPDATE AMRole SET RolePrivileges = JSON_SET(COALESCE(NULLIF(RolePrivileges, ''), '{}'), '$.hub_taskly_weightage', JSON_ARRAY('read', 'update'))
  WHERE IsRoleArchived = 0 AND UserType = 'EL';

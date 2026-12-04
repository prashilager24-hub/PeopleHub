-- Undo 060: Performance Bonus is for Admins only again.
UPDATE AMRole SET RolePrivileges = JSON_REMOVE(COALESCE(NULLIF(RolePrivileges, ''), '{}'), '$.hub_pms_performance_bonus', '$.hubg_growth_rewards')
  WHERE IsRoleArchived = 0 AND RoleID <> 1 AND COALESCE(UserType, '') <> 'SUPER_ADMIN';

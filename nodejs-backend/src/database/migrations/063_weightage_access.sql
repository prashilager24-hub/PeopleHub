-- PMS -> Weightage is its own page now (it was a tab of Target & Goals). Everyone opens it (an employee sees their own
-- weightage; a leader sets their team's; an Admin anyone's), so every role except Admin gets it.
UPDATE AMRole SET RolePrivileges = JSON_SET(COALESCE(NULLIF(RolePrivileges, ''), '{}'),
    '$.hubg_pms', JSON_ARRAY('read'),
    '$.hub_taskly_weightage', JSON_ARRAY('read'))
  WHERE IsRoleArchived = 0 AND RoleID <> 1 AND COALESCE(UserType, '') <> 'SUPER_ADMIN';

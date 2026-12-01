-- PMS → Daily Tasks (the task entry of Daily Activity): everyone logs their own tasks. Entries stay in UserWorkData.
UPDATE AMRole SET RolePrivileges = JSON_SET(COALESCE(NULLIF(RolePrivileges, ''), '{}'),
    '$.hubg_pms', JSON_ARRAY('read'),
    '$.hub_taskly_daily_tasks', JSON_ARRAY('read', 'create', 'update'))
  WHERE IsRoleArchived = 0 AND RoleID <> 1 AND COALESCE(UserType, '') <> 'SUPER_ADMIN';

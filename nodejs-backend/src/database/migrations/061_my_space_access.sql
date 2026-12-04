-- My Space (People Hub home page): now an Access Management page. Every role keeps opening it (Admin and Super Admin
-- have everything); new roles are given it in Access Management like any other page.
UPDATE AMRole SET RolePrivileges = JSON_SET(COALESCE(NULLIF(RolePrivileges, ''), '{}'), '$.hub_home', JSON_ARRAY('read'))
  WHERE IsRoleArchived = 0 AND RoleID <> 1 AND COALESCE(UserType, '') <> 'SUPER_ADMIN';

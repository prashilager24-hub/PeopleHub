-- Variable Pay: an employee whose PMS score is above 120% gets an "Apply for Performance Bonus" button that opens
-- Growth & Rewards -> Performance Bonus, so every role (not Admin / Super Admin, who have everything) opens that page.
UPDATE AMRole SET RolePrivileges = JSON_SET(COALESCE(NULLIF(RolePrivileges, ''), '{}'),
    '$.hubg_growth_rewards', JSON_ARRAY('read'),
    '$.hub_pms_performance_bonus', JSON_ARRAY('read', 'create'))
  WHERE IsRoleArchived = 0 AND RoleID <> 1 AND COALESCE(UserType, '') <> 'SUPER_ADMIN';

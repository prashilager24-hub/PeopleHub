-- PMS → EPA Review is a People Hub module page (sample data for now, like the other modules).
-- The earlier Excel-upload version (046_epa.sql, removed) created EpaUpload / EpaQuarter: drop them if they exist.
DROP TABLE IF EXISTS EpaQuarter;
DROP TABLE IF EXISTS EpaUpload;
-- Every non-admin role can open the page; Admins / Super Admin always can.
UPDATE AMRole SET RolePrivileges = JSON_SET(COALESCE(NULLIF(RolePrivileges, ''), '{}'),
    '$.hubg_pms', JSON_ARRAY('read'),
    '$.hub_taskly_epa_review', JSON_ARRAY('read'))
  WHERE IsRoleArchived = 0 AND RoleID <> 1 AND COALESCE(UserType, '') NOT IN ('ADMIN', 'SUPER_ADMIN');

-- Managers and Leads already allocate their team's hikes (appr_allocation), so their team's designation / team requests
-- reach them first: give them Change Requests like Functional Leaders have. The page shows only when they have a team.
UPDATE AMRole SET RolePrivileges = JSON_SET(RolePrivileges, '$.appr_requests', JSON_ARRAY('read', 'create', 'update'))
  WHERE IsRoleArchived = 0 AND UserType IN ('MANAGER', 'LEAD') AND RolePrivileges IS NOT NULL AND RolePrivileges <> ''
    AND JSON_CONTAINS_PATH(RolePrivileges, 'one', '$.appr_allocation') AND NOT JSON_CONTAINS_PATH(RolePrivileges, 'one', '$.appr_requests');

-- Idea Box: everyone drops an idea in the box (one text, name always shown). Two pages:
--   My Ideas  (hub_ideabox_my)  the box + what I submitted; create to submit. Every role.
--   All Ideas (hub_ideabox_all) every idea from everyone, read only: the Super Admin and the HR Operations department
--             only (HR Operations gets it in access.service.ts HR_DEPT_DEFAULTS; the Admin user type is refused).
CREATE TABLE IF NOT EXISTS IdeaBoxIdea (
  IdeaID INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  UserID INT NOT NULL,
  IdeaText TEXT NOT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY IX_IdeaBoxIdea_User (UserID, CreatedAt),
  KEY IX_IdeaBoxIdea_Created (CreatedAt)
);

UPDATE AMRole SET RolePrivileges = JSON_SET(COALESCE(NULLIF(RolePrivileges, ''), '{}'),
    '$.hubg_idea_box', JSON_ARRAY('read'),
    '$.hub_ideabox_my', JSON_ARRAY('read', 'create'))
  WHERE IsRoleArchived = 0 AND RoleID <> 1 AND COALESCE(UserType, '') <> 'SUPER_ADMIN';

-- the old sample page id is replaced by the two pages above; All Ideas is never a role default
UPDATE AMRole SET RolePrivileges = JSON_REMOVE(RolePrivileges, '$.hub_ideabox')
  WHERE RolePrivileges IS NOT NULL AND RolePrivileges <> '' AND JSON_CONTAINS_PATH(RolePrivileges, 'one', '$.hub_ideabox');
UPDATE AMRole SET RolePrivileges = JSON_REMOVE(RolePrivileges, '$.hub_ideabox_all')
  WHERE RolePrivileges IS NOT NULL AND RolePrivileges <> '' AND JSON_CONTAINS_PATH(RolePrivileges, 'one', '$.hub_ideabox_all');

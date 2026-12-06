UPDATE AMRole SET RolePrivileges = JSON_REMOVE(RolePrivileges, '$.hub_ideabox_all')
  WHERE UserType = 'EL' AND RolePrivileges IS NOT NULL AND RolePrivileges <> '' AND JSON_CONTAINS_PATH(RolePrivileges, 'one', '$.hub_ideabox_all');
DELETE FROM AppSetting WHERE SettingKey = 'ideabox.monthlyLimit';
ALTER TABLE IdeaBoxIdea DROP KEY IX_IdeaBoxIdea_Status, DROP COLUMN StatusAt, DROP COLUMN StatusBy, DROP COLUMN StatusReason, DROP COLUMN Status;
DELETE FROM SchemaMigration WHERE Name = '069_idea_box_review.sql';

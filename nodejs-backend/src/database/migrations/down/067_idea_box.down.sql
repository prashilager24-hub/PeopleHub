-- Undo 067_idea_box.sql (drops every submitted idea)
UPDATE AMRole SET RolePrivileges = JSON_REMOVE(RolePrivileges, '$.hubg_idea_box') WHERE RolePrivileges IS NOT NULL AND RolePrivileges <> '' AND JSON_CONTAINS_PATH(RolePrivileges, 'one', '$.hubg_idea_box');
UPDATE AMRole SET RolePrivileges = JSON_REMOVE(RolePrivileges, '$.hub_ideabox_my') WHERE RolePrivileges IS NOT NULL AND RolePrivileges <> '' AND JSON_CONTAINS_PATH(RolePrivileges, 'one', '$.hub_ideabox_my');
UPDATE AMRole SET RolePrivileges = JSON_REMOVE(RolePrivileges, '$.hub_ideabox_all') WHERE RolePrivileges IS NOT NULL AND RolePrivileges <> '' AND JSON_CONTAINS_PATH(RolePrivileges, 'one', '$.hub_ideabox_all');
DROP TABLE IF EXISTS IdeaBoxIdea;
DELETE FROM SchemaMigration WHERE Name = '067_idea_box.sql';

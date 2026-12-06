-- Idea Box review: an idea has a status (Submitted -> In Review -> Implemented / Rejected, a reason on the last two),
-- the monthly limit per person is a setting, and a Settings page (hub_ideabox_settings) edits it.
--   EL (Executive Leader) user types: All Ideas with update = may move an idea along (In Review / Implemented / Rejected)
--   HR Operations + Super Admin: All Ideas (read) and Settings (HR_DEPT_DEFAULTS in access.service.ts)
ALTER TABLE IdeaBoxIdea
  ADD COLUMN Status VARCHAR(12) NOT NULL DEFAULT 'SUBMITTED' AFTER IdeaText,
  ADD COLUMN StatusReason VARCHAR(1000) NULL AFTER Status,
  ADD COLUMN StatusBy INT NULL AFTER StatusReason,
  ADD COLUMN StatusAt DATETIME NULL AFTER StatusBy,
  ADD KEY IX_IdeaBoxIdea_Status (Status);

INSERT IGNORE INTO AppSetting (SettingKey, SettingValue) VALUES ('ideabox.monthlyLimit', '5');

UPDATE AMRole SET RolePrivileges = JSON_SET(COALESCE(NULLIF(RolePrivileges, ''), '{}'),
    '$.hubg_idea_box', JSON_ARRAY('read'),
    '$.hub_ideabox_all', JSON_ARRAY('read', 'update'))
  WHERE IsRoleArchived = 0 AND UserType = 'EL';

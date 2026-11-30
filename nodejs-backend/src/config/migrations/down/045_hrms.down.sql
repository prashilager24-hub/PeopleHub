-- Undo 045 (HRMS tables, settings and the HRMS page access added to roles)
DROP TABLE IF EXISTS HrmsTeamChange;
DROP TABLE IF EXISTS HrmsRegularization;
DROP TABLE IF EXISTS HrmsLeaveAdjustment;
DROP TABLE IF EXISTS HrmsLeaveRequest;
DROP TABLE IF EXISTS HrmsHoliday;
DROP TABLE IF EXISTS HrmsLeaveType;
DROP TABLE IF EXISTS HrmsExitEvent;
DROP TABLE IF EXISTS HrmsExit;
DROP TABLE IF EXISTS HrmsProbationFeedback;
DROP TABLE IF EXISTS HrmsProbation;
DROP TABLE IF EXISTS HrmsDocument;
DROP TABLE IF EXISTS HrmsFile;
DROP TABLE IF EXISTS HrmsEmployee;
DELETE FROM AppSetting WHERE SettingKey IN ('hrmsNoticeDays', 'hrmsDayMinutes', 'hrmsRegularizeDays');
UPDATE AMRole SET RolePrivileges = JSON_REMOVE(RolePrivileges, '$.hub_hrms_leave', '$.hub_hrms_attendance', '$.hub_hrms_team_change', '$.hub_hrms_org_chart')
  WHERE RolePrivileges LIKE '%hub_hrms_%';
DELETE FROM SchemaMigration WHERE Name = '045_hrms.sql';

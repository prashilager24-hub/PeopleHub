-- People Hub → HRMS (real data): Onboarding (employee bio, documents, background verification, welcome email),
-- Probation (30/60/90 feedback, confirm / extend / reject, appeal), Exit (resignation + involuntary exit, F&F),
-- Leave (types, holidays, requests, adjustments), Attendance (from the Taskly worklog + regularization),
-- Team Change Request (EL approves), Document Centre (company + employee documents), Org Chart, Reports.
-- New tables only; existing tables are not changed. Written for MariaDB 10.11 and MySQL 8 (exact table-name case).

-- HR details of a person that the Users table does not hold (one row per person, made when HR first saves it)
CREATE TABLE IF NOT EXISTS HrmsEmployee (
  UserID INT NOT NULL PRIMARY KEY,
  EmploymentType VARCHAR(20) NULL,            -- INTERN, FT_PERMANENT, FT_CONTRACT, FT_CONSULTANT, PT_CONSULTANT
  PersonalEmail VARCHAR(200) NULL,
  Phone VARCHAR(30) NULL,
  DateOfBirth DATE NULL,
  Gender VARCHAR(20) NULL,
  BloodGroup VARCHAR(5) NULL,
  Address VARCHAR(500) NULL,
  EmergencyName VARCHAR(120) NULL,
  EmergencyPhone VARCHAR(30) NULL,
  WorkLocation VARCHAR(120) NULL,
  OnboardingStatus VARCHAR(20) NOT NULL DEFAULT 'IN_PROGRESS',   -- IN_PROGRESS, COMPLETED
  BgvStatus VARCHAR(20) NOT NULL DEFAULT 'NOT_STARTED',          -- NOT_STARTED, IN_PROGRESS, CLEAR, DISCREPANCY
  BgvAgency VARCHAR(120) NULL,
  BgvChecks LONGTEXT NULL,                    -- JSON {identity, address, education, employment, criminal}: PENDING / CLEAR / DISCREPANCY
  BgvRemarks VARCHAR(1000) NULL,
  WelcomeAt DATETIME NULL,                    -- when the welcome email is scheduled
  WelcomeSentAt DATETIME NULL,
  WelcomeNote VARCHAR(2000) NULL,
  ExitedOn DATE NULL,                         -- last working day once the exit is completed
  AccessUntil DATE NULL,                      -- after an exit: payslips, leave and attendance only, until this day
  UpdatedBy INT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Uploaded files (kept in the database, so the server needs no upload folder). Up to 5 MB each.
CREATE TABLE IF NOT EXISTS HrmsFile (
  FileID INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  FileName VARCHAR(255) NOT NULL,
  MimeType VARCHAR(120) NOT NULL,
  SizeBytes INT NOT NULL,
  Content MEDIUMBLOB NOT NULL,
  UploadedBy INT NOT NULL,
  UploadedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Document Centre: company documents (UserID NULL) and each person's documents (onboarding documents included)
CREATE TABLE IF NOT EXISTS HrmsDocument (
  DocumentID INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  Scope VARCHAR(10) NOT NULL,                 -- COMPANY, EMPLOYEE
  UserID INT NULL,
  Category VARCHAR(40) NOT NULL,
  Title VARCHAR(200) NOT NULL,
  FileID INT NOT NULL,
  Status VARCHAR(12) NOT NULL DEFAULT 'SUBMITTED',  -- SUBMITTED, VERIFIED, REJECTED (company documents: VERIFIED)
  Remarks VARCHAR(500) NULL,
  UploadedBy INT NOT NULL,
  UploadedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  VerifiedBy INT NULL,
  VerifiedAt DATETIME NULL,
  IsDeleted TINYINT(1) NOT NULL DEFAULT 0,
  KEY IX_HrmsDocument_User (UserID, Category)
);

-- Probation: one row per person on probation (start = date of joining unless HR sets another)
CREATE TABLE IF NOT EXISTS HrmsProbation (
  UserID INT NOT NULL PRIMARY KEY,
  StartDate DATE NOT NULL,
  EndDate DATE NOT NULL,                      -- start + 90 days, moved on by an extension
  DecisionDue DATE NOT NULL,                  -- day 105: confirm, extend or reject
  WindowEnd DATE NOT NULL,                    -- day 115: last day to confirm or reject (appeals too)
  Status VARCHAR(12) NOT NULL DEFAULT 'ON_PROBATION', -- ON_PROBATION, EXTENDED, APPEALED, CONFIRMED, REJECTED
  DecisionNote VARCHAR(2000) NULL,
  DecidedBy INT NULL,
  DecidedAt DATETIME NULL,
  AppealNote VARCHAR(2000) NULL,
  AppealedAt DATETIME NULL,
  OverrideNote VARCHAR(1000) NULL,            -- why HR moved the dates by hand
  CreatedBy INT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 30 / 60 / 90 day feedback: the manager's (with the confirmation %) and the employee's own
CREATE TABLE IF NOT EXISTS HrmsProbationFeedback (
  FeedbackID INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  UserID INT NOT NULL,
  Checkpoint SMALLINT NOT NULL,               -- 30, 60, 90
  Author VARCHAR(10) NOT NULL,                -- MANAGER, EMPLOYEE
  AuthorID INT NOT NULL,
  Ratings LONGTEXT NULL,                      -- JSON {key: 1..5}
  Strengths VARCHAR(2000) NULL,
  Improve VARCHAR(2000) NULL,
  Comments VARCHAR(2000) NULL,
  ConfirmPct SMALLINT NULL,                   -- manager only: how likely the confirmation is, 0..100
  SubmittedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY UX_HrmsProbationFeedback (UserID, Checkpoint, Author)
);

-- Exit: a resignation (VOLUNTARY, by the employee) or an involuntary exit (by HR)
CREATE TABLE IF NOT EXISTS HrmsExit (
  ExitID INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  UserID INT NOT NULL,
  ExitType VARCHAR(12) NOT NULL,              -- VOLUNTARY, INVOLUNTARY
  Reason VARCHAR(60) NOT NULL,
  SubmissionDate DATE NOT NULL,
  RequestedLwd DATE NOT NULL,
  NoticeDays SMALLINT NOT NULL,
  PolicyLwd DATE NOT NULL,
  ApprovedLwd DATE NULL,
  AltEmail VARCHAR(200) NULL,
  AltPhone VARCHAR(30) NULL,
  Remarks VARCHAR(2000) NULL,
  DiscussedWith VARCHAR(20) NULL,             -- MANAGER, HR, BOTH, NONE
  AttachmentFileID INT NULL,
  ApproverID INT NULL,                        -- accessor 1 when it was sent
  Status VARCHAR(12) NOT NULL DEFAULT 'PENDING', -- PENDING, ACCEPTED, REVOKED, WITHDRAWN, COMPLETED
  RemarksForEmployee VARCHAR(2000) NULL,
  RemarksForManager VARCHAR(2000) NULL,
  Checklist LONGTEXT NULL,                    -- JSON F&F checklist {key: true/false}
  CreatedBy INT NOT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY IX_HrmsExit_User (UserID)
);
CREATE TABLE IF NOT EXISTS HrmsExitEvent (
  EventID INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ExitID INT NOT NULL,
  ActorID INT NOT NULL,
  Action VARCHAR(20) NOT NULL,                -- SUBMITTED, COMMENT, ACCEPTED, REVOKED, WITHDRAWN, COMPLETED, INITIATED, CHECKLIST
  Comment VARCHAR(2000) NULL,
  FileID INT NULL,
  At DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY IX_HrmsExitEvent_Exit (ExitID)
);

-- Leave
CREATE TABLE IF NOT EXISTS HrmsLeaveType (
  Code VARCHAR(10) NOT NULL PRIMARY KEY,
  Name VARCHAR(60) NOT NULL,
  YearlyQuota DECIMAL(5,1) NULL,              -- NULL = no limit (Loss of Pay)
  Accrual VARCHAR(10) NOT NULL,               -- MONTHLY (quota / 12 each month), YEARLY (all on 1 Jan), MANUAL (HR grants), NONE
  IsPaid TINYINT(1) NOT NULL DEFAULT 1,
  CountsAsWorking TINYINT(1) NOT NULL DEFAULT 0, -- Work From Home: present in attendance
  Color VARCHAR(10) NOT NULL DEFAULT 'brand',
  SortOrder SMALLINT NOT NULL DEFAULT 0,
  IsActive TINYINT(1) NOT NULL DEFAULT 1
);
INSERT IGNORE INTO HrmsLeaveType (Code, Name, YearlyQuota, Accrual, IsPaid, CountsAsWorking, Color, SortOrder) VALUES
  ('CL', 'Casual Leave', 12, 'MONTHLY', 1, 0, 'brand', 1),
  ('SL', 'Sick Leave', 6, 'YEARLY', 1, 0, 'rose', 2),
  ('RH', 'Restricted Holiday', 2, 'YEARLY', 1, 0, 'violet', 3),
  ('CO', 'Comp-off', NULL, 'MANUAL', 1, 0, 'amber', 4),
  ('WFH', 'Work From Home', 24, 'YEARLY', 1, 1, 'sky', 5),
  ('LOP', 'Loss of Pay', NULL, 'NONE', 0, 0, 'ink', 6);
-- Comp-off has no yearly quota but is limited to what HR grants (its Accrual MANUAL); Loss of Pay has no limit.

CREATE TABLE IF NOT EXISTS HrmsHoliday (
  HolidayDate DATE NOT NULL PRIMARY KEY,
  Name VARCHAR(120) NOT NULL,
  IsOptional TINYINT(1) NOT NULL DEFAULT 0    -- optional = a restricted holiday (take it with RH leave)
);

CREATE TABLE IF NOT EXISTS HrmsLeaveRequest (
  RequestID INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  UserID INT NOT NULL,
  LeaveCode VARCHAR(10) NOT NULL,
  FromDate DATE NOT NULL,
  ToDate DATE NOT NULL,
  Session VARCHAR(12) NOT NULL DEFAULT 'FULL', -- FULL, FIRST_HALF, SECOND_HALF (half days: one day only)
  Days DECIMAL(5,1) NOT NULL,
  Reason VARCHAR(1000) NOT NULL,
  Status VARCHAR(10) NOT NULL DEFAULT 'PENDING', -- PENDING, APPROVED, REJECTED, CANCELLED
  ApproverID INT NULL,
  ActedBy INT NULL,
  ActedAt DATETIME NULL,
  ActionNote VARCHAR(1000) NULL,
  AppliedBy INT NOT NULL,                     -- the person, or HR applying on their behalf
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY IX_HrmsLeaveRequest_User (UserID, FromDate),
  KEY IX_HrmsLeaveRequest_Approver (ApproverID, Status)
);

-- HR's leave transactions: grants (comp-off, extra days) and deductions, per leave year
CREATE TABLE IF NOT EXISTS HrmsLeaveAdjustment (
  AdjustmentID INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  UserID INT NOT NULL,
  LeaveCode VARCHAR(10) NOT NULL,
  LeaveYear SMALLINT NOT NULL,
  Days DECIMAL(5,1) NOT NULL,                 -- + grant, - deduct
  Note VARCHAR(500) NOT NULL,
  CreatedBy INT NOT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY IX_HrmsLeaveAdjustment_User (UserID, LeaveYear)
);

-- Attendance regularization: a working day with no worklog, marked present once accessor 1 approves
CREATE TABLE IF NOT EXISTS HrmsRegularization (
  RegularizationID INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  UserID INT NOT NULL,
  WorkDate DATE NOT NULL,
  Kind VARCHAR(20) NOT NULL,                  -- FORGOT_TO_LOG, ON_DUTY, CLIENT_VISIT, SYSTEM_ISSUE, OTHER
  Minutes SMALLINT NULL,                      -- hours worked that day, if known
  Reason VARCHAR(1000) NOT NULL,
  Status VARCHAR(10) NOT NULL DEFAULT 'PENDING',
  ApproverID INT NULL,
  ActedBy INT NULL,
  ActedAt DATETIME NULL,
  ActionNote VARCHAR(1000) NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY IX_HrmsRegularization_User (UserID, WorkDate),
  KEY IX_HrmsRegularization_Approver (ApproverID, Status)
);

-- Team change request: moves the person from one (sub) department to another once that department's EL approves
CREATE TABLE IF NOT EXISTS HrmsTeamChange (
  ChangeID INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  UserID INT NOT NULL,
  FromDepartmentID INT NOT NULL,
  ToDepartmentID INT NOT NULL,
  Reason VARCHAR(1000) NOT NULL,
  EffectiveDate DATE NOT NULL,
  ApproverID INT NULL,                        -- the new department's EL
  Status VARCHAR(10) NOT NULL DEFAULT 'PENDING', -- PENDING, APPROVED, REJECTED, CANCELLED
  ActedBy INT NULL,
  ActedAt DATETIME NULL,
  ActionNote VARCHAR(1000) NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY IX_HrmsTeamChange_User (UserID),
  KEY IX_HrmsTeamChange_Approver (ApproverID, Status)
);

-- Policy values HR can change later: hrmsNoticeDays = resignation notice period (days),
-- hrmsDayMinutes = a standard working day (8 h, time beyond it is overtime), hrmsRegularizeDays = how far back a day can be regularized
INSERT IGNORE INTO AppSetting (SettingKey, SettingValue) VALUES
  ('hrmsNoticeDays', '60'),
  ('hrmsDayMinutes', '480'),
  ('hrmsRegularizeDays', '30');

-- Access: every non-admin role (not Admin / Finance / HR / Super Admin) gets the employee side of HRMS.
-- HR work (update on each page) comes from the HR role and the HR Operations department (access.service.ts).
UPDATE AMRole SET RolePrivileges = JSON_SET(COALESCE(NULLIF(RolePrivileges, ''), '{}'),
    '$.hubg_dashboard', JSON_ARRAY('read'),
    '$.hub_dashboard_hrms', JSON_ARRAY('read'),
    '$.hubg_hrms', JSON_ARRAY('read'),
    '$.hub_hrms_probation', JSON_ARRAY('read', 'create'),
    '$.hub_hrms_exit', JSON_ARRAY('read', 'create'),
    '$.hub_hrms_leave', JSON_ARRAY('read', 'create'),
    '$.hub_hrms_attendance', JSON_ARRAY('read', 'create'),
    '$.hub_hrms_team_change', JSON_ARRAY('read', 'create'),
    '$.hub_hrms_documents', JSON_ARRAY('read', 'create'),
    '$.hub_hrms_org_chart', JSON_ARRAY('read'))
  WHERE IsRoleArchived = 0 AND RoleID <> 1 AND COALESCE(UserType, '') NOT IN ('ADMIN', 'SUPER_ADMIN');

UPDATE AMRole SET RolePrivileges = JSON_SET(COALESCE(NULLIF(RolePrivileges, ''), '{}'),
    '$.hubg_dashboard', JSON_ARRAY('read'),
    '$.hub_dashboard_hrms', JSON_ARRAY('read'),
    '$.hubg_hrms', JSON_ARRAY('read'),
    '$.hub_hrms_onboarding', JSON_ARRAY('read', 'create', 'update', 'delete'),
    '$.hub_hrms_probation', JSON_ARRAY('read', 'create', 'update', 'delete'),
    '$.hub_hrms_exit', JSON_ARRAY('read', 'create', 'update', 'delete'),
    '$.hub_hrms_leave', JSON_ARRAY('read', 'create', 'update', 'delete'),
    '$.hub_hrms_attendance', JSON_ARRAY('read', 'create', 'update', 'delete'),
    '$.hub_hrms_team_change', JSON_ARRAY('read', 'create', 'update', 'delete'),
    '$.hub_hrms_documents', JSON_ARRAY('read', 'create', 'update', 'delete'),
    '$.hub_hrms_org_chart', JSON_ARRAY('read'),
    '$.hub_hrms_reports', JSON_ARRAY('read'))
  WHERE IsRoleArchived = 0 AND RoleName = 'HR';

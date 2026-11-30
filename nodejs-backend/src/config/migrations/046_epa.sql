-- PMS → EPA Review: each person uploads their EPA (Employee Performance Assessment) Excel; every quarter tab
-- (Q4-OND-2025, Q1-JFM-2026, …) becomes one EpaQuarter row. The original file is kept in EpaUpload.
CREATE TABLE IF NOT EXISTS EpaUpload (
  UploadID    INT AUTO_INCREMENT PRIMARY KEY,
  UserID      INT          NOT NULL,
  FileName    VARCHAR(255) NOT NULL,
  FileSize    INT          NOT NULL,
  Content     MEDIUMBLOB   NOT NULL,
  UploadedBy  INT          NOT NULL,
  UploadedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX IX_EpaUpload_User (UserID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QuarterKey: calendar quarter, e.g. 2025-Q4 (sorts in time order). CycleLabel: the Oct–Sep EPA year, e.g. 2025-26.
-- Scores are the final rating out of 10 (Self, Assessor 1, Assessor 2); NULL when that column is not rated yet.
-- Data: the quarter's KRAs, milestones, team outcomes, organisational questions and comments (JSON).
CREATE TABLE IF NOT EXISTS EpaQuarter (
  EpaID         INT AUTO_INCREMENT PRIMARY KEY,
  UserID        INT          NOT NULL,
  QuarterKey    CHAR(7)      NOT NULL,
  SheetName     VARCHAR(60)  NOT NULL,
  CycleLabel    VARCHAR(9)   NOT NULL,
  Template      VARCHAR(12)  NOT NULL,
  IndividualPct DECIMAL(6,2) NOT NULL DEFAULT 100,
  TeamPct       DECIMAL(6,2) NOT NULL DEFAULT 0,
  SelfScore     DECIMAL(5,2) DEFAULT NULL,
  A1Score       DECIMAL(5,2) DEFAULT NULL,
  A2Score       DECIMAL(5,2) DEFAULT NULL,
  KraCount      INT          NOT NULL DEFAULT 0,
  Data          LONGTEXT     NOT NULL,
  UploadID      INT          NOT NULL,
  UploadedBy    INT          NOT NULL,
  UploadedAt    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY UQ_EpaQuarter (UserID, QuarterKey),
  INDEX IX_EpaQuarter_Upload (UploadID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Access: every non-admin role reads and uploads its own EPA; the HR role sees everyone's (update).
-- Accessor 1 / 2 see their people's EPA through the Hierarchy; Admins / Super Admin see everything.
UPDATE AMRole SET RolePrivileges = JSON_SET(COALESCE(NULLIF(RolePrivileges, ''), '{}'),
    '$.hubg_pms', JSON_ARRAY('read'),
    '$.hub_taskly_epa_review', JSON_ARRAY('read', 'create'))
  WHERE IsRoleArchived = 0 AND RoleID <> 1 AND COALESCE(UserType, '') NOT IN ('ADMIN', 'SUPER_ADMIN');

UPDATE AMRole SET RolePrivileges = JSON_SET(COALESCE(NULLIF(RolePrivileges, ''), '{}'),
    '$.hubg_pms', JSON_ARRAY('read'),
    '$.hub_taskly_epa_review', JSON_ARRAY('read', 'create', 'update', 'delete'))
  WHERE IsRoleArchived = 0 AND RoleName = 'HR';

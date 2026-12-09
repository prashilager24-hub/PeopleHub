-- Admin → Master Log (2026-12-09): every change anyone makes (create, update, delete, approve, upload, sign-in,
-- sign-out, file opens …), written by the server for each request. Access Management id "masterLog": Super Admin
-- and Admin hold every id already; anyone else gets it from Access Management (no default grant).
CREATE TABLE IF NOT EXISTS MasterLog (
  LogID BIGINT NOT NULL AUTO_INCREMENT,
  At DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UserID INT NULL,
  Who VARCHAR(190) NULL,
  Module VARCHAR(80) NOT NULL,
  Action VARCHAR(200) NOT NULL,
  Method VARCHAR(8) NOT NULL,
  Path VARCHAR(300) NOT NULL,
  EntityID VARCHAR(64) NULL,
  Note VARCHAR(1000) NULL,
  Detail TEXT NULL,
  Status SMALLINT NOT NULL,
  Ok TINYINT(1) NOT NULL,
  Error VARCHAR(500) NULL,
  IP VARCHAR(64) NULL,
  UserAgent VARCHAR(300) NULL,
  DurationMs INT NULL,
  PRIMARY KEY (LogID),
  KEY IX_MasterLog_At (At),
  KEY IX_MasterLog_User (UserID, At),
  KEY IX_MasterLog_Module (Module, At)
);

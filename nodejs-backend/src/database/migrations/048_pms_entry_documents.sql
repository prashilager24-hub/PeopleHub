-- PMS → Target & Goals: supporting documents (PDF, Word, Excel, images, videos) attached to a target entry
-- (UserWorkData.DailyTaskLogID) or a goal entry (UserGoalData.UserGoalDataID). Files are kept on the server under
-- uploads/pms-docs (not served publicly); they are downloaded through the API, which checks who may see the entry.
CREATE TABLE IF NOT EXISTS PmsEntryDocument (
  DocumentID INT NOT NULL AUTO_INCREMENT,
  EntryType VARCHAR(10) NOT NULL,          -- TARGET or GOAL
  EntryID INT NOT NULL,                    -- DailyTaskLogID (TARGET) or UserGoalDataID (GOAL)
  UserID INT NOT NULL,                     -- whose entry it is
  FileName VARCHAR(255) NOT NULL,          -- the name it was uploaded with
  StoredName VARCHAR(100) NOT NULL,        -- random name on disk
  MimeType VARCHAR(150) NULL,
  SizeBytes INT NOT NULL,
  UploadedBy INT NOT NULL,
  UploadedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (DocumentID),
  KEY idx_pms_entry_doc_entry (EntryType, EntryID),
  KEY idx_pms_entry_doc_user (UserID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

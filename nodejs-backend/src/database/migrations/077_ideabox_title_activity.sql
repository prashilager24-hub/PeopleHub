-- Idea Box (2026-12-09): every idea has a title (required) beside its description (more than 75 characters), and every
-- step (submitted, in review, implemented, rejected) is kept in IdeaBoxEvent for the Super Admin's activity log.
ALTER TABLE IdeaBoxIdea ADD COLUMN Title VARCHAR(150) NULL AFTER UserID;
UPDATE IdeaBoxIdea SET Title = LEFT(TRIM(SUBSTRING_INDEX(REPLACE(IdeaText, '\r', ''), '\n', 1)), 150) WHERE Title IS NULL;

CREATE TABLE IF NOT EXISTS IdeaBoxEvent (
  EventID INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  IdeaID INT NOT NULL,
  Status VARCHAR(12) NOT NULL,
  Reason VARCHAR(1000) NULL,
  ActorID INT NULL,
  At DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY IX_IdeaBoxEvent_Idea (IdeaID, At)
);
-- what is already known about the ideas so far: when each was dropped, and its latest step
INSERT INTO IdeaBoxEvent (IdeaID, Status, Reason, ActorID, At) SELECT IdeaID, 'SUBMITTED', NULL, UserID, CreatedAt FROM IdeaBoxIdea;
INSERT INTO IdeaBoxEvent (IdeaID, Status, Reason, ActorID, At) SELECT IdeaID, Status, StatusReason, StatusBy, StatusAt FROM IdeaBoxIdea WHERE Status <> 'SUBMITTED' AND StatusAt IS NOT NULL;

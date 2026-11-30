-- PMS → EPA Review: one row per person per quarter with the employee's own comments (self comments, biggest
-- achievement, biggest failure), their manager's feedback and HR's feedback. The quarter's Avg Goal %, Avg Target %
-- and PMS Score are not stored: they are worked out from Target & Goals, like the PMS Dashboard.
CREATE TABLE IF NOT EXISTS EpaReview (
  EpaReviewID INT NOT NULL AUTO_INCREMENT,
  UserID INT NOT NULL,
  PeriodYear SMALLINT NOT NULL,
  Quarter TINYINT NOT NULL,                -- 1 = Jan–Mar … 4 = Oct–Dec
  SelfComments TEXT NULL,
  BiggestAchievement TEXT NULL,
  BiggestFailure TEXT NULL,
  SelfUpdatedAt DATETIME NULL,
  ManagerFeedback TEXT NULL,
  ManagerBy INT NULL,
  ManagerAt DATETIME NULL,
  HrFeedback TEXT NULL,
  HrBy INT NULL,
  HrAt DATETIME NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (EpaReviewID),
  UNIQUE KEY uq_epa_review_quarter (UserID, PeriodYear, Quarter)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

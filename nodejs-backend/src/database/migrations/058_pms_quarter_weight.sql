-- PMS weightage: the share of the PMS score that comes from Goal % (the rest comes from Target %), per person and per
-- quarter. A person-quarter without a row uses the standard 60 / 40. Set by the person's leader (or an Admin) in
-- Target & Goals -> Weightage. Replaces the +/-5% a year manager shift (PmsWeightage, left in place, no longer read).
CREATE TABLE IF NOT EXISTS PmsQuarterWeight (
  UserID        INT NOT NULL,
  PeriodYear    SMALLINT NOT NULL,
  Quarter       TINYINT NOT NULL,
  GoalWeight    DECIMAL(5,2) NOT NULL,
  Justification VARCHAR(500) NULL,
  SetBy         INT NULL,
  SetAt         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (UserID, PeriodYear, Quarter)
);

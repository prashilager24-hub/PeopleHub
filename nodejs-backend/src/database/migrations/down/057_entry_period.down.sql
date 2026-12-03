-- Undo 057: drops the entry period columns (the figures stay; only the period labels are lost).
ALTER TABLE UserWorkData DROP COLUMN EntryPeriod;
ALTER TABLE UserGoalData DROP COLUMN EntryPeriod;

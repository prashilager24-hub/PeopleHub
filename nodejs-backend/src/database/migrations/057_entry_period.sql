-- Target & Goals: each entry says what period its figure covers (Daily, Weekly, Monthly, Quarterly, Annually).
-- It replaces the date the person typed: the entry is dated the day it is saved. Older rows keep NULL (read as Daily).
-- Each column is added only when missing, so this runs again safely.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'UserWorkData' AND COLUMN_NAME = 'EntryPeriod');
SET @q := IF(@c = 0, 'ALTER TABLE UserWorkData ADD COLUMN EntryPeriod VARCHAR(12) NULL', 'DO 0');
PREPARE s FROM @q;
EXECUTE s;
DEALLOCATE PREPARE s;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'UserGoalData' AND COLUMN_NAME = 'EntryPeriod');
SET @q := IF(@c = 0, 'ALTER TABLE UserGoalData ADD COLUMN EntryPeriod VARCHAR(12) NULL', 'DO 0');
PREPARE s FROM @q;
EXECUTE s;
DEALLOCATE PREPARE s;

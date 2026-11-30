-- JobApplications.source and .internal_notes: the Talent code writes them and 038 places a column after internal_notes,
-- but no migration created them (they were added by hand on one machine). Add each only when it is missing, so this
-- runs on a fresh database and is a no-op where they already exist. Runs before 038 (name order: "037a" > "037_").
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'JobApplications' AND COLUMN_NAME = 'source');
SET @q := IF(@c = 0, 'ALTER TABLE JobApplications ADD COLUMN source VARCHAR(100) DEFAULT NULL AFTER resume_path', 'DO 0');
PREPARE s FROM @q;
EXECUTE s;
DEALLOCATE PREPARE s;
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'JobApplications' AND COLUMN_NAME = 'internal_notes');
SET @q := IF(@c = 0, 'ALTER TABLE JobApplications ADD COLUMN internal_notes TEXT DEFAULT NULL AFTER source', 'DO 0');
PREPARE s FROM @q;
EXECUTE s;
DEALLOCATE PREPARE s;

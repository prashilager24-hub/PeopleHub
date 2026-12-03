-- Profile photo: the path of the picture ('/uploads/avatars/...'); NULL = the person has none and the app shows a dummy
-- photo. Added only when missing, so this runs again safely.
SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Users' AND COLUMN_NAME = 'ProfilePhoto');
SET @q := IF(@c = 0, 'ALTER TABLE Users ADD COLUMN ProfilePhoto VARCHAR(255) NULL', 'DO 0');
PREPARE s FROM @q;
EXECUTE s;
DEALLOCATE PREPARE s;

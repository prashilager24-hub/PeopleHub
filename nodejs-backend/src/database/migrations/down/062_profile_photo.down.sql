-- Undo 062: drops the profile photo column (the picture files stay in uploads/avatars).
ALTER TABLE Users DROP COLUMN ProfilePhoto;

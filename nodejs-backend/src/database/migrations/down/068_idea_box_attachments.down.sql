-- Undo 068_idea_box_attachments.sql (the files in uploads/ideabox stay on disk; delete that folder by hand if wanted)
DROP TABLE IF EXISTS IdeaBoxAttachment;
DELETE FROM SchemaMigration WHERE Name = '068_idea_box_attachments.sql';

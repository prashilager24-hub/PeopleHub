-- Undo 049_epa_review.sql (deletes every EPA comment and feedback)
DROP TABLE IF EXISTS EpaReview;
DELETE FROM SchemaMigration WHERE Name = '049_epa_review.sql';

ALTER TABLE JobApplications
  ADD COLUMN offer_letter_path VARCHAR(1000) NULL DEFAULT NULL AFTER cover_letter_path;

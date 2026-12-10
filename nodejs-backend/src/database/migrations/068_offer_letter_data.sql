ALTER TABLE JobApplications
  ADD COLUMN offer_letter_data TEXT NULL DEFAULT NULL AFTER offer_letter_path;

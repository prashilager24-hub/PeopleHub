-- Public apply form expansion (2026-12-01): add preferred_location and github_url to job applications
ALTER TABLE JobApplications
  ADD COLUMN preferred_location VARCHAR(100) NULL AFTER current_location,
  ADD COLUMN github_url VARCHAR(500) NULL AFTER linkedin_url;

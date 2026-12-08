-- My Profile: employees only view their details until HR opens editing for them (HR can lock it again).
--   ProfileEditOpen = 1 while the employee may edit; who opened it and when, for the record. The profile photo is not covered.
ALTER TABLE HrmsEmployee
  ADD COLUMN ProfileEditOpen TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN ProfileEditOpenedBy INT NULL,
  ADD COLUMN ProfileEditOpenedAt DATETIME NULL;
